'use strict';

const mechanicsSync = (() => {
  const dataKey = 'mechanics-sync-data-v1';
  const linkKey = 'mechanics-sync-link-v1';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const encode = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  const random = size => encode(crypto.getRandomValues(new Uint8Array(size)));
  const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
  const fail = code => new Error(code);

  function endpoint(value) {
    let url;
    try { url = new URL(value.trim()); } catch { throw fail('address'); }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw fail('address');
    return url.origin;
  }

  function pairingCode(link) {
    return 'EM1-' + encode(encoder.encode(JSON.stringify([link.url, link.secret])));
  }

  function readPairingCode(value) {
    try {
      const match = /^EM1-([A-Za-z0-9_-]{12,1000})$/.exec(value.trim());
      const [url, secret] = JSON.parse(decoder.decode(decode(match[1])));
      if (!tokenPattern.test(secret)) throw fail('code');
      return {url: endpoint(url), secret};
    } catch { throw fail('code'); }
  }

  async function credentials(link) {
    const digest = label => crypto.subtle.digest('SHA-256', encoder.encode(label + ':' + link.secret));
    const token = encode(new Uint8Array(await digest('mechanics-auth-v1')));
    const key = await crypto.subtle.importKey('raw', await digest('mechanics-encryption-v1'), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return {url: link.url + '/v1/study', token, key};
  }

  async function streamBytes(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }

  async function encrypt(rows, key) {
    const bytes = encoder.encode(JSON.stringify(rows));
    const packed = await streamBytes(bytes, new CompressionStream('gzip'));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, packed));
    return encode(iv) + '.' + encode(cipher);
  }

  async function decrypt(payload, key) {
    try {
      const [nonce, cipher] = payload.split('.');
      const packed = await crypto.subtle.decrypt({name: 'AES-GCM', iv: decode(nonce)}, key, decode(cipher));
      const bytes = await streamBytes(packed, new DecompressionStream('gzip'));
      const rows = JSON.parse(decoder.decode(bytes));
      if (!rows || Array.isArray(rows) || typeof rows !== 'object'
        || Object.values(rows).some(row => !Array.isArray(row) || row.length !== 3
          || !Number.isSafeInteger(row[0]) || typeof row[1] !== 'string')) throw fail('data');
      return rows;
    } catch { throw fail('data'); }
  }

  async function request(remote, method, body) {
    let response;
    try {
      response = await fetch(remote.url, {
        method,
        headers: {Authorization: 'Bearer ' + remote.token, ...(body && {'Content-Type': 'application/json'})},
        body: body && JSON.stringify(body),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(12000)
      });
    } catch { throw fail('network'); }
    if (response.status === 409) return null;
    if (response.status === 413) throw fail('limit');
    if (!response.ok) throw fail('server');
    try { return await response.json(); } catch { throw fail('server'); }
  }

  function later(a, b) {
    return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
  }

  function create({read, write, seed, apply, onStatus}) {
    let link = read(linkKey);
    let busy = false;
    let timer;
    let pending = false;
    let last = link?.last ?? 0;
    let status = link ? 'waiting' : 'idle';
    let remembered = read(dataKey);

    function report(next) {
      status = next;
      onStatus(next, last);
    }

    function current() {
      return read(dataKey) ?? remembered;
    }

    function save(data) {
      write(dataKey, data);
      remembered = data;
    }

    function bootstrap() {
      if (current()) return;
      const actor = random(12);
      const rows = Object.fromEntries(seed().map(([key, value]) => [key, [0, actor, value]]));
      save({actor, clock: 0, rows});
    }

    function edit(changes) {
      const data = current();
      if (!data) return;
      let changed = false;
      for (const [key, value] of changes) {
        if (JSON.stringify(data.rows[key]?.[2]) === JSON.stringify(value)) continue;
        data.clock = Math.max(Date.now(), data.clock + 1);
        data.rows[key] = [data.clock, data.actor, value];
        changed = true;
      }
      if (changed) {
        save(data);
        queue();
      }
    }

    function merge(remoteRows) {
      const data = current();
      let changed = false;
      let push = false;
      for (const [key, row] of Object.entries(remoteRows)) {
        const local = Object.hasOwn(data.rows, key) ? data.rows[key] : null;
        // Legacy notebooks lack timestamps. Keep the higher recorded count if both devices have the question.
        const baseline = key.startsWith('base:') && local && !local[0] && !row[0];
        if (!local || (baseline ? row[2] > local[2] || (row[2] === local[2] && later(row, local)) : later(row, local))) {
          Object.defineProperty(data.rows, key, {value: row, enumerable: true, configurable: true, writable: true});
          data.clock = Math.max(data.clock, row[0]);
          changed = true;
        }
      }
      for (const [key, row] of Object.entries(data.rows)) {
        const other = Object.hasOwn(remoteRows, key) ? remoteRows[key] : null;
        if (!other || row[0] !== other[0] || row[1] !== other[1]) { push = true; break; }
      }
      if (changed) {
        save(data);
        apply(data.rows);
      }
      return {push, rows: data.rows};
    }

    async function transfer(target, operation) {
      if (busy) return;
      busy = true;
      report('working');
      try {
        if (!crypto.subtle || !globalThis.CompressionStream || !globalThis.DecompressionStream) throw fail('browser');
        const remote = await credentials(target);
        for (let attempt = 0; attempt < 6; attempt++) {
          const snapshot = await request(remote, 'GET');
          if (!snapshot || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0) throw fail('server');
          if (!snapshot.revision && operation !== 'create') throw fail('missing');
          if (snapshot.revision && operation === 'create') throw fail('server');
          const remoteRows = snapshot.revision ? await decrypt(snapshot.payload, remote.key) : {};
          bootstrap();
          const {push, rows} = merge(remoteRows);
          if (push || !snapshot.revision) {
            const payload = await encrypt(rows, remote.key);
            if (!await request(remote, 'PUT', {revision: snapshot.revision, payload})) continue;
          }
          last = Date.now();
          if (!link || operation !== 'refresh') link = target;
          link.last = last;
          write(linkKey, link);
          report('ok');
          return;
        }
        throw fail('retry');
      } catch (error) {
        const codes = ['address','code','data','network','limit','server','missing','retry','browser'];
        report(codes.includes(error.message) ? error.message : 'error');
      } finally {
        busy = false;
        if (pending) {
          pending = false;
          queue();
        }
      }
    }

    function refresh() {
      if (link) transfer(link, 'refresh');
    }

    function queue() {
      if (!link && !busy) return;
      if (busy) {
        pending = true;
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(refresh, 500);
    }

    async function connect(operation, value) {
      if (busy || link) return;
      try {
        const target = operation === 'create' ? {url: endpoint(value), secret: random(32)} : readPairingCode(value);
        await transfer(target, operation);
      } catch (error) { report(error.message); }
    }

    function disconnect() {
      if (busy) return;
      clearTimeout(timer);
      link = null;
      last = 0;
      write(linkKey, null);
      report('idle');
    }

    window.addEventListener('online', queue);
    window.addEventListener('storage', event => {
      if (event.key === dataKey) queue();
      if (event.key === linkKey) {
        link = read(linkKey);
        last = link?.last ?? 0;
        if (!busy) report(link ? 'ok' : 'idle');
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) queue();
    });
    setInterval(() => { if (!document.hidden) refresh(); }, 30000);
    queue();
    return {connect, disconnect, edit, refresh, get rows() { return current()?.rows; },
      get code() { return link && pairingCode(link); }, get status() { return status; }, get last() { return last; }};
  }
  return {create, random};
})();
