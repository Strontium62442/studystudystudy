'use strict';

const mechanicsSync = (() => {
  const dataKey = 'mechanics-sync-data-v1';
  const endpointKey = 'mechanics-transfer-endpoint';
  const encode = bytes => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  const random = size => encode(crypto.getRandomValues(new Uint8Array(size)));
  const fail = code => new Error(code);

  function endpoint(value) {
    let url;
    try { url = new URL(value.trim()); } catch { throw fail('address'); }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw fail('address');
    return url.origin;
  }

  async function pack(rows) {
    const stream = new Blob([JSON.stringify(rows)]).stream().pipeThrough(new CompressionStream('gzip'));
    return encode(new Uint8Array(await new Response(stream).arrayBuffer()));
  }

  async function unpack(payload) {
    try {
      const stream = new Blob([decode(payload)]).stream().pipeThrough(new DecompressionStream('gzip'));
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let size = 0, json = '';
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 5 * 1024 * 1024) {
          await reader.cancel();
          throw fail('data');
        }
        json += decoder.decode(value,{stream:true});
      }
      const rows = JSON.parse(json + decoder.decode());
      if (!rows || Array.isArray(rows) || typeof rows !== 'object'
        || Object.entries(rows).some(([key,row])=>!validRow(key,row))) throw fail('data');
      return rows;
    } catch { throw fail('data'); }
  }

  function validRow(key, row) {
    if (!Array.isArray(row) || row.length !== 3 || !Number.isSafeInteger(row[0])
      || row[0] < 0 || !/^[A-Za-z0-9_-]{16}$/.test(row[1])) return false;
    const value = row[2];
    if (/^draft:mechanics-(exam-draft|practice-draft:(?:[0-9]|1[0-2]))$/.test(key)) {
      if (value === null) return true;
      return validSession(value);
    }
    if (/^exam:[0-9-]+$/.test(key)) {
      return validSession(value) && key === 'exam:' + value.id && value.mode === 'exam'
        && Number.isSafeInteger(value.submittedAt) && value.submittedAt > 0 && value.submittedAt < 8.64e15
        && ['total','correct','incorrect','unanswered'].every(field=>Number.isSafeInteger(value.summary?.[field])
          && value.summary[field]>=0);
    }
    const match = /^(practice|favorite|processed|base|attempt):[A-Za-z0-9_-]+$/.exec(key);
    if (!match) return false;
    if (match[1] === 'base') return Number.isInteger(value) && value >= 0 && value < 3;
    if (match[1] === 'attempt') return Array.isArray(value) && value.length === 2
      && typeof value[0] === 'string' && typeof value[1] === 'boolean';
    return typeof value === 'boolean';
  }

  function validSession(value) {
    return value && typeof value.id === 'string' && ['practice','exam'].includes(value.mode)
      && (value.mode === 'exam' || Number.isInteger(value.chapter) && value.chapter >= 0 && value.chapter < 13)
      && Array.isArray(value.questionIds) && value.questionIds.length > 0 && Array.isArray(value.checked)
      && value.picks && typeof value.picks === 'object' && !Array.isArray(value.picks)
      && (!value.scope || Array.isArray(value.scope)) && value.orders && typeof value.orders === 'object'
      && Object.values(value.orders).every(Array.isArray);
  }

  async function request(server, operation, body) {
    let response;
    try {
      response = await fetch(server + '/v2/transfer/' + operation, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000)
      });
    } catch { throw fail('network'); }
    if (response.status === 404) throw fail('upgrade');
    if (response.status === 410) throw fail('missing');
    if (response.status === 413) throw fail('limit');
    if (response.status === 429) throw fail('rate');
    if (!response.ok) throw fail('server');
    try { return await response.json(); } catch { throw fail('server'); }
  }

  function later(a, b) {
    return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
  }

  function create({read, write, seed, apply, onStatus, configuredEndpoint}) {
    let remembered = read(dataKey);
    let server = configuredEndpoint || read(endpointKey) || read('mechanics-sync-link-v1')?.url || '';
    let sent = null;
    let status = 'idle';

    function report(next) {
      status = next;
      onStatus(next);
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
      save({actor, clock:0, rows});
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
      if (changed) save(data);
    }

    function merge(remoteRows) {
      const data = current();
      let changed = false;
      for (const [key, row] of Object.entries(remoteRows)) {
        const local = data.rows[key];
        // Old notebooks lack timestamps. Keep the higher recorded count from the two devices.
        const baseline = key.startsWith('base:') && local && !local[0] && !row[0];
        if (!local || (baseline ? row[2] > local[2] || (row[2] === local[2] && later(row,local)) : later(row,local))) {
          data.rows[key] = row;
          data.clock = Math.max(data.clock,row[0]);
          changed = true;
        }
      }
      if (changed) {
        save(data);
        apply(data.rows);
      }
    }

    async function transfer(operation, address, code) {
      if (status === 'working') return;
      report('working');
      try {
        const target = endpoint(configuredEndpoint || address || server);
        if (!globalThis.CompressionStream || !globalThis.DecompressionStream) throw fail('browser');
        if (operation === 'send') {
          if (sent?.expires > Date.now()) { report('sent'); return; }
          bootstrap();
          const payload = await pack(current().rows);
          const started = Date.now();
          const result = await request(target, 'send', {payload});
          if (!/^\d{6}$/.test(result.code) || result.ttl !== 60) throw fail('server');
          sent = {code:result.code,expires:started + result.ttl * 1000};
        } else {
          code = code.trim();
          if (!/^\d{6}$/.test(code)) throw fail('code');
          const result = await request(target, 'receive', {code});
          const rows = await unpack(result.payload);
          bootstrap();
          merge(rows);
        }
        server = target;
        write(endpointKey, server);
        report(operation === 'send'?'sent':'received');
      } catch (error) {
        const codes = ['address','browser','code','data','limit','missing','network','rate','server','upgrade'];
        report(codes.includes(error.message)?error.message:'error');
      }
    }

    return {transfer,edit,get endpoint(){return server;},get rows(){return current()?.rows;},
      get sent(){return sent;},get status(){return status;}};
  }
  return {create,random};
})();
