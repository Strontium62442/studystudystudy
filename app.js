'use strict';

const titles=[
  ['静力学基本概念','Fundamentals of Statics'],
  ['平面汇交力系','Coplanar Concurrent Force Systems'],
  ['平面力偶系','Coplanar Couple Systems'],
  ['平面一般力系','General Coplanar Force Systems'],
  ['材料力学引言','Introduction to Mechanics of Materials'],
  ['轴向拉伸与压缩','Axial Tension and Compression'],
  ['剪切','Shear'],
  ['扭转','Torsion'],
  ['弯曲内力','Internal Forces in Beams'],
  ['弯曲应力','Bending Stress'],
  ['弯曲变形','Beam Deflection'],
  ['应力状态与强度理论','Stress States and Failure Criteria'],
  ['组合变形','Combined Loading']
];
const subtitles=[
  ['力与刚体、静力学公理、受力分析','Forces, rigid bodies, axioms and free-body diagrams'],
  ['几何法、解析法与平衡条件','Geometric and analytical methods and equilibrium'],
  ['力偶的等效、合成与平衡','Equivalence, reduction and equilibrium of couples'],
  ['力系简化、刚体与物体系平衡','Force-system reduction and equilibrium of rigid bodies and systems'],
  ['基本假设、失效形式与杆件变形','Model assumptions, failure modes and member deformation'],
  ['轴力、应力、变形与强度','Axial force, stress, deformation and strength'],
  ['连接件的剪切与挤压计算','Shear and bearing calculations for connections'],
  ['扭矩、圆轴扭转应力与刚度','Torque, torsional stress and stiffness of circular shafts'],
  ['剪力、弯矩与内力图','Shear forces, bending moments and internal force diagrams'],
  ['梁的正应力、惯性矩与抗弯强度','Normal stress, second moments of area and bending strength'],
  ['挠曲线、积分法、叠加法与刚度校核','Elastic curves, integration, superposition and stiffness checks'],
  ['主应力、应力圆与材料失效','Principal stresses, Mohr’s circle and material failure'],
  ['拉弯、弯扭等组合变形与强度校核','Combined axial, bending and torsional loads']
];
const icons=['↗','⊕','↻','⟂'];
const colors=['','violet','teal','amber'];
const subjects=[
  {name:['静力学','Statics'],chapters:[0,1,2,3]},
  {name:['材料力学','Mechanics of Materials'],chapters:[4,5,6,7,8,9,10,11,12]}
];
const practiceBank=bank.filter(q=>!q.duplicateOf);
const questionsById=new Map(bank.map(q=>[q.id,q]));
const questionsByChapter=titles.map((_,index)=>practiceBank.filter(q=>q.chapter===index));
const optionLetters='ABCDEF';
const types=['choice','judge'];
const typeNames={choice:['单选题','Multiple choice'],judge:['判断题','True or false']};
const navItems=[
  ['home','▤',['章节练习','Chapter practice']],
  ['setup','▣',['模拟考试','Mock exam']],
  ['archive','▥',['原题资料','Question archive']],
  ['history','◷',['学习记录','Study records']],
  ['mistakes','↻',['错题本','Mistake notebook']],
  ['sync','☁',['云端同步','Cloud sync']]
];
const app=document.querySelector('#app');
const dialog=document.querySelector('#submitDialog');
const figureDialog=document.querySelector('#figureDialog');
const config={scope:titles.map((_,index)=>index),counts:[8,12]};
let page='home', session=null, archiveChapter=0, practiceSubject=0;
let mode='both', randomOptions=true, storageIssue=false;
const tempStorage=new Map();
const practiceKey='mechanics-practice';
const mistakeKey='mechanics-mistake-notebook';
const favoriteKey='mechanics-favorite-questions';
const masteryTarget=3;
const practiceDraftKey=(chapter)=>'mechanics-practice-draft:'+chapter;
const examDraftKey='mechanics-exam-draft';
const examRecordPrefix='mechanics-exam-record:';
const examRecordKey=(id)=>examRecordPrefix+id;
const syncEndpoint=document.querySelector('meta[name="study-sync-endpoint"]')?.content??'';
let studySync, syncOpen=false;

function readStorage(key){
  if(tempStorage.has(key)) return tempStorage.get(key);
  try { return localStorage.getItem(key); }
  catch { storageIssue=true; return null; }
}

function writeStorage(key,value,track=true){
  const previous=track&&key===favoriteKey?readJson(key):null;
  try {
    if(value===null) localStorage.removeItem(key);
    else localStorage.setItem(key,value);
    tempStorage.delete(key);
  } catch {
    storageIssue=true;
    tempStorage.set(key,value);
  }
  if(track&&studySync) recordStudyChange(key,value,previous);
}

function readJson(key){
  try { return JSON.parse(readStorage(key)); } catch { return null; }
}

function writeJson(key,value){
  writeStorage(key,JSON.stringify(value));
}

function storedKeys(prefix){
  const keys=new Set(tempStorage.keys());
  try {
    for(let i=0;i<localStorage.length;i++) keys.add(localStorage.key(i));
  } catch { storageIssue=true; }
  return [...keys].filter(key=>key?.startsWith(prefix));
}

const storedLanguage=readStorage('mechanics-language');
if(['both','zh','en'].includes(storedLanguage)) mode=storedLanguage;
randomOptions=readStorage('mechanics-random-options')!=='false';
practiceSubject=readStorage('mechanics-practice-subject')==='1'?1:0;

const ui=(zh,en)=>mode==='en'?en:zh;
const label=(pair)=>ui(...pair);
function chapterName(index){
  if(index===4) return ui('引言','Introduction');
  const number=index<4?index+1:index-4;
  return ui('第 '+number+' 章','Chapter '+number);
}
const subjectName=(chapter)=>label(subjects[chapter<4?0:1].name);
const escapeText=(value)=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const safe=escapeText;

function languageText([zh='',en=''],tag='span'){
  if(!zh&&!en) return '';
  if(!zh||!en) return `<${tag}>${safe(zh||en)}</${tag}>`;
  const primary=mode==='en'?`<${tag} lang="en">${safe(en)}</${tag}>`:`<${tag} lang="zh-CN">${safe(zh)}</${tag}>`;
  return mode==='both' ? primary+`<${tag} class="translation" lang="en">${safe(en)}</${tag}>` : primary;
}

const button=(text,action,style='secondary',data='',disabled=false)=>`<button type="button" class="btn ${style}" data-action="${action}" ${data} ${disabled?'disabled':''}>${safe(text)}</button>`;
const countKinds=(list)=>types.map(kind=>list.filter(q=>q.kind===kind).length);
const filterScope=()=>practiceBank.filter(q=>config.scope.includes(q.chapter));

function shuffle(list){
  const shuffled=[...list];
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  return shuffled;
}

function heading(title,description){
  return `<div class="page-title"><h1>${safe(title)}</h1><p class="muted">${safe(description)}</p></div>`;
}

function render(){
  const active=page==='session'||page==='results'
    ? {exam:'setup',practice:'home',mistakes:'mistakes',favorites:'history'}[session.mode] : page;
  document.documentElement.lang=ui('zh-CN','en');
  document.querySelector('#brandText').innerHTML=safe(ui('工程力学','Engineering Mechanics'))+`<small>${safe(ui('双语题库','Bilingual question bank'))}</small>`;
  document.querySelector('#footText').innerHTML=safe(ui('静力学 · 材料力学','Statics · Mechanics of Materials'))+`<small>${safe(ui('2026 秋季学期','Fall 2026'))}</small>`;
  document.querySelector('#nav').ariaLabel=ui('主导航','Main navigation');
  document.querySelector('#nav').innerHTML=`<div class="nav-label">${ui('学习空间','STUDY SPACE')}</div>`+navItems.map(([id,icon,names])=>`<button type="button" data-action="nav" data-page="${id}" class="nav-button ${active===id?'active':''}" ${active===id?'aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${icon}</span>${label(names)}</button>`).join('');
  const crumb=page==='results'?ui('考试成绩','Exam results'):label(navItems.find(([id])=>id===active)[2]);
  document.querySelector('#crumb').innerHTML=`${ui('学习空间','Study space')}　/　<b>${crumb}</b>`;
  document.querySelectorAll('[data-action="language"]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.mode===mode)));
  const views={home:renderHome,setup:renderSetup,session:renderSession,results:renderResults,archive:renderArchive,history:renderHistory,mistakes:renderMistakes,sync:renderSyncPage};
  const view=views[page]();
  const notice=storageIssue?`<p class="storage-notice" role="status">${ui('当前浏览器无法保存部分记录，请勿关闭页面。','Some records could not be saved by this browser. Keep this page open to retain them.')}</p>`:'';
  app.innerHTML=notice+view;
  if(page==='home') drawHero();
  if(page==='setup') updateCounts();
  if(page==='sync') updateSyncTicket();
}
function drawHero(){
  const canvas=document.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  ctx.translate(60,12);
  function line(points,color,width=2,dash=[]){
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.stroke();
  }
  function vector(x,y,color){
    const angle=Math.atan2(y-158,x-130);
    line([[130,158],[x,y]],color,3);
    line([[x-12*Math.cos(angle-.55),y-12*Math.sin(angle-.55)],[x,y],[x-12*Math.cos(angle+.55),y-12*Math.sin(angle+.55)]],color,3);
  }
  line([[32,158],[322,158]],'#d8e6ff80');
  line([[130,206],[130,15]],'#d8e6ff80');
  line([[280,158],[280,49],[130,49]],'#e1edff9a',1.5,[5,5]);
  vector(280,49,'#f0f6ff');
  vector(280,158,'#91e8ff');
  vector(130,49,'#91e8ff');
  ctx.beginPath();ctx.setLineDash([]);ctx.strokeStyle='#c3daff';ctx.lineWidth=1.4;ctx.arc(130,158,49,-.63,0);ctx.stroke();
  ctx.beginPath();ctx.fillStyle='#fff';ctx.arc(130,158,5,0,Math.PI*2);ctx.fill();
  ctx.font='italic 17px sans-serif';
  for(const [label,x,y] of [['F',289,49],['Fₓ',265,183],['Fᵧ',103,45],['θ',187,145],['O',107,182],['y',139,24],['x',318,148]]) ctx.fillText(label,x,y);
}

function shuffleControl(){
  return `<label class="shuffle-control"><input type="checkbox" data-setting="random-options" ${randomOptions?'checked':''}><span>${ui('随机排列单选题选项','Shuffle multiple-choice options')}</span></label>`;
}

function practiceResults(){
  const history=readJson(practiceKey)??{};
  const results=new Map();
  for(const q of bank){
    const id=q.duplicateOf??q.id;
    const result=history[id]??history[q.id];
    if(typeof result==='boolean') results.set(id,result);
  }
  return results;
}

function percent(correct,total){
  return total?new Intl.NumberFormat(ui('zh-CN','en'),{style:'percent',maximumFractionDigits:1}).format(correct/total):'—';
}

function practiceAccuracy(results){
  return percent([...results.values()].filter(Boolean).length,results.size);
}

function chapterProgress(chapter,practiced){
  const questions=questionsByChapter[chapter];
  const done=questions.filter(q=>practiced.has(q.id)).length;
  const correct=questions.filter(q=>practiced.get(q.id)===true).length;
  const total=questions.length;
  return `<div class="chapter-progress"><div class="muted">${ui('已练习 '+done+' / '+total+' 题','Practiced '+done+' of '+total)} · ${ui('正确率','Accuracy')} ${percent(correct,done)}</div><progress max="${total}" value="${done}" aria-label="${ui('章节练习进度','Chapter progress')}"></progress></div>`;
}

function updateMistake(entries,id,correct){
  const question=questionsById.get(id);
  if(!question) return;
  id=question.duplicateOf??id;
  if(!correct){
    if(!Object.hasOwn(entries,id)) entries[id]=0;
    return;
  }
  if(Object.hasOwn(entries,id)){
    entries[id]++;
    if(entries[id]>=masteryTarget) delete entries[id];
  }
}

function examRecords(){
  return storedKeys(examRecordPrefix).map(readJson).filter(record=>record?.summary&&record.submittedAt)
    .sort((a,b)=>b.submittedAt-a.submittedAt);
}

function mistakeNotebook(){
  if(studySync?.rows) return syncedNotebook(studySync.rows);
  const saved=readJson(mistakeKey);
  const state=saved??{entries:{},examIds:[]};
  if(!saved){
    for(const [id,correct] of practiceResults()){
      if(!correct) updateMistake(state.entries,id,false);
    }
  }
  const processed=new Set(state.examIds);
  const pending=storedKeys(examRecordPrefix)
    .filter(key=>!processed.has(key.slice(examRecordPrefix.length)))
    .map(readJson).filter(record=>record?.summary&&record.submittedAt)
    .sort((a,b)=>a.submittedAt-b.submittedAt);
  for(const record of pending){
    for(const [id,pick] of Object.entries(record.picks)){
      updateMistake(state.entries,id,pick===(record.answerKeys?.[id]??questionsById.get(id)?.answer));
    }
    state.examIds.push(record.id);
  }
  if(!saved||pending.length) writeJson(mistakeKey,state);
  return state;
}

function legacyStudyRows(){
  const {entries,examIds}=mistakeNotebook();
  const drafts=[examDraftKey,...storedKeys('mechanics-practice-draft:')];
  return [
    ...Array.from(practiceResults(),([id,result])=>['practice:'+id,result]),
    ...Array.from(favoriteQuestions(),id=>['favorite:'+id,true]),
    ...drafts.map(key=>['draft:'+key,readJson(key)]).filter(([,draft])=>draft?.id),
    ...examRecords().map(record=>['exam:'+record.id,record]),
    ...Object.entries(entries).map(([id,count])=>['base:'+id,count]),
    ...examIds.map(id=>['processed:'+id,true])
  ];
}

function recordStudyChange(key,raw,previous){
  if(!studySync.rows) return;
  if(key===practiceKey){
    studySync.edit(Object.entries(JSON.parse(raw)??{}).map(([id,result])=>['practice:'+id,result]));
  } else if(key===favoriteKey){
    const next=new Set(JSON.parse(raw)??[]);
    studySync.edit([...new Set([...(previous??[]),...next])].map(id=>['favorite:'+id,next.has(id)]));
  } else if(key===examDraftKey||key.startsWith('mechanics-practice-draft:')){
    studySync.edit([['draft:'+key,JSON.parse(raw)]]);
  } else if(key.startsWith(examRecordPrefix)){
    studySync.edit([['exam:'+key.slice(examRecordPrefix.length),JSON.parse(raw)]]);
  }
}

function syncedNotebook(rows){
  const entries={};
  const events=[];
  const examIds=[];
  for(const [key,row] of Object.entries(rows)){
    const [kind,id]=key.split(':');
    const value=row[2];
    if(kind==='base'&&questionsById.has(id)) entries[id]=value;
    if(kind==='attempt') events.push(row);
    if(kind==='exam'&&value?.picks){
      examIds.push(id);
      if(!rows['processed:'+id]) events.push(row);
    }
  }
  events.sort((a,b)=>a[0]-b[0]||(a[1]<b[1]?-1:a[1]>b[1]?1:0));
  for(const [,,value] of events){
    if(Array.isArray(value)){
      updateMistake(entries,...value);
    } else {
      for(const [id,pick] of Object.entries(value.picks)){
        updateMistake(entries,id,pick===(value.answerKeys?.[id]??questionsById.get(id)?.answer));
      }
    }
  }
  return {entries,examIds};
}

function applyStudyRows(rows){
  const results={};
  const favorites=[];
  const stored=(key,value)=>writeStorage(key,value===null?null:JSON.stringify(value),false);
  for(const [key,row] of Object.entries(rows)){
    const split=key.indexOf(':');
    const kind=key.slice(0,split), id=key.slice(split+1);
    const value=row[2];
    if(kind==='practice'&&questionsById.has(id)) results[id]=value;
    if(kind==='favorite'&&value&&questionsById.has(id)) favorites.push([id,row[0]]);
    if(kind==='exam'&&value?.id===id&&value?.summary) stored(examRecordKey(id),value);
    if(kind==='draft'&&(id===examDraftKey||/^mechanics-practice-draft:(?:[0-9]|1[0-2])$/.test(id))) stored(id,value);
  }
  favorites.sort((a,b)=>a[1]-b[1]);
  stored(practiceKey,results);
  stored(favoriteKey,favorites.map(([id])=>id));
  if(['home','history','setup','mistakes'].includes(page)){
    render();
  } else if(page==='session'&&['practice','exam'].includes(session.mode)&&!dialog.open&&!figureDialog.open){
    const completed=session.mode==='exam'&&readJson(examRecordKey(session.id));
    const draft=session.mode==='exam'?savedExam():savedPractice(session.chapter);
    if(completed){
      session=restoreSession(completed);
      go('results');
    } else if(draft?.id===session.id&&JSON.stringify(draft)!==JSON.stringify(sessionSnapshot(session))){
      session=restoreSession(draft);
      render();
    }
  }
}

function savedPractice(chapter){
  return readJson(practiceDraftKey(chapter));
}

function savedExam(){
  const draft=readJson(examDraftKey);
  return draft?.id&&!readJson(examRecordKey(draft.id))?draft:null;
}

function examDraftCard(){
  const draft=savedExam();
  if(!draft) return '';
  const answered=Object.keys(draft.picks).length;
  const total=draft.questionIds.length;
  return `<section class="panel resume-card"><div><h2>${ui('有一份未交卷的考试','An exam is in progress')}</h2><p class="muted">${ui('已作答 '+answered+' / '+total+' 题','Answered '+answered+' of '+total)}</p></div>${button(ui('继续考试','Resume exam'),'resume-exam','primary')}</section>`;
}

function renderHome(){
  const practiced=practiceResults();
  const completed=practiced.size;
  return `<section class="hero"><div class="hero-copy"><h1>${ui('工程力学题库','Engineering Mechanics')}</h1>${mode==='both'?'<p class="hero-en" lang="en">Statics · Mechanics of Materials</p>':''}<p>${ui('按章练习，或自选章节和题量组卷。','Practice by chapter or build a mock exam with your choice of topics and question counts.')}</p>${button(ui('进入模拟考试 →','Build a mock exam →'),'nav','light','data-page="setup"')}</div><div class="art" aria-hidden="true"><canvas width="435" height="229"></canvas></div></section>
  <div class="stats">${[['▤',titles.length,ui('学习单元','Study units'),''],['✓',practiceBank.length,ui('可作答原题','Original questions'),'teal'],['◷',completed,ui('已完成练习','Practiced'),'violet'],['◎',practiceAccuracy(practiced),ui('练习正确率','Practice accuracy'),'amber']].map(([icon,value,text,color])=>`<div class="stat"><span class="stat-icon ${color}" aria-hidden="true">${icon}</span><div><strong>${value}</strong><small>${text}</small></div></div>`).join('')}</div>
  <div class="section-head"><h2>${ui('章节练习','Chapter practice')}</h2></div>
  <div class="practice-toolbar"><div class="subject-tabs" role="group" aria-label="${ui('科目','Subject')}">
    ${subjects.map(({name},index)=>button(label(name),'subject',practiceSubject===index?'primary':'secondary',`data-index="${index}" aria-pressed="${practiceSubject===index}"`)).join('')}
    </div>${shuffleControl()}</div>
  <div class="cards">${subjects[practiceSubject].chapters.map(i=>{
    const title=titles[i];
    const [choice,judge]=countKinds(questionsByChapter[i]);
    const draft=savedPractice(i);
    const finished=draft&&draft.checked.length===draft.questionIds.length;
    const start=finished?['回看本轮','Review this round']:draft?['继续练习','Resume practice']:['开始练习','Start practice'];
    const retry=finished?button(ui('再练一次','Practice again'),'restart-practice','secondary',`data-chapter="${i}"`):'';
    return `<section class="card"><div class="chapter-top"><span aria-hidden="true" class="chapter-icon ${colors[i%colors.length]}">${icons[i%icons.length]}</span><div><small>${chapterName(i)}</small><h3>${languageText(title)}</h3></div></div><p class="muted chapter-summary">${label(subtitles[i])}</p>${chapterProgress(i,practiced)}<div class="card-bottom"><span class="muted">${ui('单选 '+choice+' · 判断 '+judge,choice+' multiple choice · '+judge+' true/false')}</span><div class="chapter-actions">${retry}<button type="button" class="link" data-action="practice" data-chapter="${i}" aria-label="${safe(label(start)+ui('：',': ')+label(title))}">${label(start)} →</button></div></div></section>`;
  }).join('')}</div>`;
}

function renderSetup(){
  return heading(ui('模拟考试','Mock exam'),ui('选择一个或多个章节，设置题量后随机组卷。','Choose one or more chapters and how many questions to draw.'))+
    examDraftCard()+`<div class="two-col"><form id="examForm" novalidate>
    <section class="panel"><h2>${ui('出题范围','Chapters')}</h2>
    ${subjects.map(({name,chapters},index)=>`<fieldset class="scope-group"><legend>${label(name)}</legend>
    <label class="scope-all"><input type="checkbox" data-subject-scope="${index}"> ${ui('全选本部分','Select all in this section')}</label>
    <div class="choices">${chapters.map(i=>`<label class="chapter-check"><input type="checkbox" name="scope" value="${i}" ${config.scope.includes(i)?'checked':''}><span>${chapterName(i)} · ${label(titles[i])}</span></label>`).join('')}</div></fieldset>`).join('')}
    </section><section class="panel"><h2>${ui('题量设置','Question counts')}</h2><div class="choices counts">
    ${types.map((type,i)=>`<label>${label(typeNames[type])}<input id="count${i}" type="number" step="1" min="0" value="${safe(config.counts[i])}" aria-describedby="available${i}"><small class="muted" id="available${i}"></small></label>`).join('')}
    ${shuffleControl()}</div><p class="error" id="formError" role="status"></p><div class="actions"><button type="submit" class="btn primary">${ui('生成试卷 →','Generate exam →')}</button></div></section></form>
    <aside class="panel"><h2>${ui('试卷概览','Exam overview')}</h2><div class="score"><span id="examTotal"></span> <small class="muted" style="display:inline">${ui('题','questions')}</small></div><p class="muted">${ui('每题 1 分，交卷后查看得分、正误及解析。','Each question is worth one point. Submit to see your score and review the answers.')}</p></aside></div>`;
}

function updateCounts(){
  subjects.forEach(({chapters},index)=>{
    const input=document.querySelector(`[data-subject-scope="${index}"]`);
    const count=chapters.filter(chapter=>config.scope.includes(chapter)).length;
    input.checked=count===chapters.length;
    input.indeterminate=count>0&&count<chapters.length;
  });
  const available=countKinds(filterScope());
  const inputs=types.map((_,i)=>document.querySelector('#count'+i));
  inputs.forEach((input,i)=>{
    input.max=available[i];
    document.querySelector('#available'+i).textContent=ui('所选范围可抽取 '+available[i]+' 题',available[i]+' available in the selected chapters');
  });
  const valid=inputs.every((input,i)=>input.value!==''&&Number.isInteger(input.valueAsNumber)&&input.valueAsNumber>=0&&input.valueAsNumber<=available[i]);
  const total=valid?inputs.reduce((sum,input)=>sum+input.valueAsNumber,0):0;
  document.querySelector('#examTotal').textContent=valid?total:'—';
  const error=!config.scope.length?ui('请选择至少一个章节。','Select at least one chapter.'):!valid?ui('请输入可抽取范围内的整数题数。','Enter whole numbers within the available counts.'):!total?ui('至少需要抽取一道题。','Choose at least one question.'):'';
  document.querySelector('#formError').textContent=error;
  document.querySelector('#examForm button').disabled=Boolean(error);
  return !error;
}

function sessionSnapshot(active){
  const {id,mode,chapter,scope,questions,index,picks,checked,orders}=active;
  return {
    id,mode,chapter,scope,questionIds:questions.map(q=>q.id),currentId:questions[index].id,
    picks,checked:[...checked],
    orders:Object.fromEntries([...orders].map(([questionId,options])=>[questionId,options.map(option=>option.key)]))
  };
}

function persistSession(isNew=false){
  if(session.mode!=='practice'&&session.mode!=='exam') return;
  const key=session.mode==='practice'?practiceDraftKey(session.chapter):examDraftKey;
  const previous=readJson(key);
  if(isNew||previous?.id===session.id) writeJson(key,sessionSnapshot(session));
}

function restoreSession(saved){
  if(!saved?.questionIds?.length) return null;
  const questions=saved.questionIds.map(id=>questionsById.get(id)).filter(Boolean);
  if(!questions.length) return null;
  const orders=new Map();
  for(const q of questions){
    const keys=saved.orders?.[q.id];
    if(!keys||q.kind!=='choice') continue;
    const order=keys.map(key=>q.options.find(option=>option.key===key)).filter(Boolean);
    orders.set(q.id,[...order,...q.options.filter(option=>!order.includes(option))]);
  }
  return {
    id:saved.id,mode:saved.mode,chapter:saved.chapter,scope:saved.scope,
    title:saved.mode==='practice'?titles[saved.chapter]:navItems[1][2],questions,
    index:Math.max(0,questions.findIndex(q=>q.id===saved.currentId)),
    picks:{...saved.picks},checked:new Set(saved.checked),orders,
    summary:saved.summary,submittedAt:saved.submittedAt,answerKeys:saved.answerKeys
  };
}

function begin(mode,questions,title,chapter){
  const orders=new Map();
  if(randomOptions){
    questions.filter(question=>question.kind==='choice').forEach(question=>{
      orders.set(question.id,shuffle(question.options));
    });
  }
  const id=Date.now()+'-'+crypto.getRandomValues(new Uint32Array(2)).join('-');
  const scope=mode==='exam'?[...config.scope]:undefined;
  session={id,mode,chapter,scope,questions,title,index:0,picks:{},checked:new Set(),orders};
  if(mode==='practice'){
    const practiced=practiceResults();
    const firstUnseen=questions.findIndex(q=>!practiced.has(q.id));
    if(firstUnseen>=0) session.index=firstUnseen;
  }
  persistSession(true);
  go('session');
}

function scoreExam(active){
  const {questions,picks}=active;
  const correct=questions.filter(q=>picks[q.id]===q.answer).length;
  const answered=questions.filter(q=>Object.hasOwn(picks,q.id)).length;
  return {total:questions.length,correct,incorrect:answered-correct,unanswered:questions.length-answered};
}

function submitExam(){
  const key=examRecordKey(session.id);
  const saved=readJson(key);
  if(saved){
    session=restoreSession(saved);
  } else {
    session.summary=scoreExam(session);
    session.submittedAt=Date.now();
    session.answerKeys=Object.fromEntries(session.questions.map(q=>[q.id,q.answer]));
    session.index=0;
    writeJson(key,{
      ...sessionSnapshot(session),summary:session.summary,
      submittedAt:session.submittedAt,answerKeys:session.answerKeys
    });
  }
  mistakeNotebook();
  if(!tempStorage.has(key)&&readJson(examDraftKey)?.id===session.id){
    writeStorage(examDraftKey,null);
  }
  go('results');
}

function go(next){
  page=next;
  render();
  window.scrollTo(0,0);
}

function renderMap(review=false){
  const {questions,index,picks,checked,mode}=session;
  const done=questions.filter(q=>mode!=='exam'?checked.has(q.id):Object.hasOwn(picks,q.id)).length;
  const correct=questions.filter(q=>checked.has(q.id)&&picks[q.id]===q.answer).length;
  const roundAccuracy=mode==='exam'?'':` · ${ui('本轮正确率','Round accuracy')} ${percent(correct,done)}`;
  return `<aside class="panel sticky"><h2>${review?ui('成绩明细','Results by question'):ui('答题卡','Question navigator')}</h2><p class="muted">${mode!=='exam'?ui('已核对','Checked'):ui('已作答','Answered')} ${done} / ${questions.length}${roundAccuracy}</p><div class="progress" aria-hidden="true"><span style="width:${100*done/questions.length}%"></span></div><div class="map">${questions.map((q,i)=>{
    const mark=review?(picks[q.id]===(session.answerKeys?.[q.id]??q.answer)?'done':'bad'):(mode!=='exam'?checked.has(q.id):Object.hasOwn(picks,q.id))?'done':'';
    return `<button type="button" data-action="jump" data-index="${i}" class="${mark} ${index===i?'current':''}" aria-label="${ui('第 '+(i+1)+' 题','Question '+(i+1))}" ${index===i?'aria-current="step"':''}>${i+1}</button>`;
  }).join('')}</div>${mode==='exam'&&!review?`<div class="actions">${button(ui('提交试卷','Submit exam'),'submit','primary')}</div>`:''}</aside>`;
}

function questionOptions(q){
  return q.kind==='choice'?q.options:[{key:'T',text:['正确','True'],images:[]},{key:'F',text:['错误','False'],images:[]}];
}

function imageLabel(context,index){
  return ui(context+'图 '+(index+1),context+' figure '+(index+1));
}

function figures(images,context){
  if(!images.length) return '';
  return `<div class="figures">${images.map((file,i)=>{
    const alt=imageLabel(context,i);
    return `<button type="button" class="figure-open" data-action="zoom" data-file="${safe(file)}" data-alt="${safe(alt)}" aria-label="${safe(ui('放大 ','Enlarge ')+alt)}"><img src="figures/${safe(file)}" alt="${safe(alt)}" loading="lazy"><span class="zoom-icon" aria-hidden="true">⤢</span></button>`;
  }).join('')}</div>`;
}

function optionContent(option,letter){
  return languageText(option.text)+option.images.map((file,i)=>`<img class="option-image" src="figures/${safe(file)}" alt="${safe(imageLabel(letter,i))}">`).join('');
}

function showAnswer(q,key,options=questionOptions(q)){
  const index=options.findIndex(item=>item.key===key);
  if(index<0) return ui('未作答','Unanswered');
  const option=options[index];
  const letter=optionLetters[index];
  return q.kind==='choice'?`<b class="answer-key">${letter}</b>${optionContent(option,letter)}`:languageText(option.text);
}

function explanation(q){
  const content=q.explanation.length ? languageText(q.explanation) :
    q.explanationImages.length?'':`<small class="muted">${ui('原资料未提供解析。','The source did not include an explanation.')}</small>`;
  const source=q.supplemental?`<span class="explanation-source">${ui('补充解析','Supplemental explanation')}</span>`:'';
  const diagramNote=q.redrawnExplanation?`<span class="explanation-source redrawn-label">${ui('重绘解析图','Redrawn solution diagram')}</span>`:'';
  return source+content+diagramNote+figures(q.explanationImages,ui('解析','Explanation'));
}

function favoriteQuestions(){
  const saved=readJson(favoriteKey);
  return new Set(Array.isArray(saved)?saved.filter(id=>questionsById.has(id)):[]);
}

function favoriteLabel(saved){
  return saved?ui('已收藏','Saved'):ui('收藏','Save question');
}

function toggleFavorite(question,button){
  const favorites=favoriteQuestions();
  const saved=!favorites.delete(question.id);
  if(saved) favorites.add(question.id);
  writeJson(favoriteKey,[...favorites]);
  button.setAttribute('aria-pressed',String(saved));
  button.querySelector('.favorite-label').textContent=favoriteLabel(saved);
}

function shortcutHelp(optionCount,review){
  const keys=[['← / →',ui('切题','Previous or next')],['S',ui('收藏','Save question')]];
  if(!review){
    const lastLetter=optionLetters[optionCount-1];
    keys.unshift(['1–'+optionCount+' / A–'+lastLetter,ui('选项','Choose option')]);
    const enterAction=session.mode==='exam'?ui('下一题 / 交卷','Next or submit'):ui('确认 / 下一题','Check or advance');
    keys.splice(1,0,['Enter',enterAction]);
  } else keys.unshift(['Enter',ui('下一题','Next question')]);
  return '<p class="shortcut-help">'+keys.map(([key,meaning])=>
    '<span><kbd>'+key+'</kbd> '+meaning+'</span>').join('')+'</p>';
}

function renderQuestion(review=false){
  const {questions,index,picks,checked,mode}=session;
  const q=questions[index], pick=picks[q.id];
  const reveal=review||checked.has(q.id);
  const correctKey=review?(session.answerKeys?.[q.id]??q.answer):q.answer;
  const options=session.orders.get(q.id)??questionOptions(q);
  const mistakes=mode==='mistakes'?mistakeNotebook().entries:null;
  const mastery=mistakes&&checked.has(q.id)
    ? (Object.hasOwn(mistakes,q.id)
      ? ui('累计答对 '+mistakes[q.id]+' / '+masteryTarget+' 次',mistakes[q.id]+' / '+masteryTarget+' correct for mastery')
      : ui('已掌握，移出错题本','Mastered and removed from the notebook'))
    : '';
  const favorite=favoriteQuestions().has(q.id);
  return `<section class="panel question-panel"><div class="question-meta"><div><span class="pill">${label(typeNames[q.kind])}</span><span class="muted">${ui('第 '+(index+1)+' / '+questions.length+' 题','Question '+(index+1)+' of '+questions.length)} · ${subjectName(q.chapter)} · ${chapterName(q.chapter)}</span></div><button type="button" class="btn secondary favorite-button" data-action="favorite" aria-pressed="${favorite}" aria-keyshortcuts="S"><span class="favorite-icon" aria-hidden="true"></span><span class="favorite-label">${favoriteLabel(favorite)}</span></button></div>
  ${shortcutHelp(options.length,review)}
  <h2 class="question-title" id="questionTitle" tabindex="-1">${languageText(q.stem)}</h2>
  ${figures(q.images,ui('题干','Question'))}
  <div role="group" aria-labelledby="questionTitle">${options.map((option,index)=>{
    const {key}=option;
    const letter=optionLetters[index];
    const style=reveal&&key===correctKey?'correct':reveal&&key===pick?'wrong':pick===key?'selected':'';
    const zoom=option.images.map((file,i)=>{
      const alt=imageLabel(letter,i);
      return `<button type="button" class="option-zoom" data-action="zoom" data-file="${safe(file)}" data-alt="${safe(alt)}" aria-label="${safe(ui('放大 ','Enlarge ')+alt)}">⤢</button>`;
    }).join('');
    return `<div class="option-wrap"><button type="button" class="option ${style}" data-action="pick" data-key="${key}" aria-pressed="${pick===key}" ${reveal?'disabled':`aria-keyshortcuts="${index+1} ${letter}"`}><span class="option-key" ${q.kind==='judge'?'aria-hidden="true"':''}>${q.kind==='choice'?letter:key==='T'?'✓':'×'}</span><span class="option-content">${optionContent(option,letter)}</span></button>${zoom?`<div class="option-zoom-bar">${zoom}</div>`:''}</div>`;
  }).join('')}</div>
  ${reveal?`<div class="feedback ${pick===correctKey?'correct':'wrong'}"><strong>${pick===correctKey?ui('回答正确','Correct'):pick?ui('回答错误','Incorrect'):ui('未作答','Unanswered')}</strong>
  <div class="answer-row"><b>${ui('你的答案','Your answer')}</b><div>${showAnswer(q,pick,options)}</div></div>
  <div class="answer-row"><b>${ui('正确答案','Correct answer')}</b><div>${showAnswer(q,correctKey,options)}</div></div>
  <div class="answer-row"><b>${ui('解析','Explanation')}</b><div>${explanation(q)}</div></div>${mastery?`<p class="mastery-feedback">${mastery}</p>`:''}</div>`:''}
  <div class="actions">${button(ui('上一题','Previous'),'previous','secondary','aria-keyshortcuts="ArrowLeft"',index===0)}
  ${mode!=='exam'&&!reveal?button(ui('确认答案','Check answer'),'check','primary','aria-keyshortcuts="Enter"',!pick):''}
  ${index+1<questions.length?button(ui('下一题 →','Next →'),'next',mode!=='exam'&&!reveal?'secondary':'primary','aria-keyshortcuts="ArrowRight"'):mode==='exam'&&!review?button(ui('提交试卷','Submit exam'),'submit','primary'):''}
  ${mode==='practice'&&index+1===questions.length&&reveal?button(ui('返回章节','Back to chapters'),'nav','primary','data-page="home"'):''}
  ${mode==='mistakes'&&index+1===questions.length&&reveal?button(ui('返回错题本','Back to notebook'),'nav','primary','data-page="mistakes"'):''}
  ${mode==='favorites'&&reveal?button(ui('返回学习记录','Back to study records'),'nav','primary','data-page="history"'):''}</div>
  </section>`;
}

function renderSession(){
  return heading(label(session.title),session.mode==='exam'?ui('作答自动保存，交卷后统一评分。','Your answers are saved as you work. Submit to see your score.'):ui('选择答案后点击确认，查看正确答案和解析。','Choose an answer, then check it to see the correct answer and explanation.'))+`<div class="two-col">${renderQuestion()}${renderMap()}</div>`;
}

function scoreText({correct,incorrect,unanswered,total}){
  const accuracy=percent(correct,total);
  return ui('正确率 '+accuracy+'　·　正确 '+correct+' 题　·　错误 '+incorrect+' 题　·　未作答 '+unanswered+' 题','Accuracy '+accuracy+' · '+correct+' correct · '+incorrect+' incorrect · '+unanswered+' unanswered');
}

function dateText(timestamp){
  return new Intl.DateTimeFormat(ui('zh-CN','en'),{
    dateStyle:'medium',timeStyle:'medium'
  }).format(timestamp);
}

function renderResults(){
  const summary=session.summary;
  const {correct,total}=summary;
  return heading(ui('考试成绩','Exam results'),ui('通过答题卡查看每道题的作答结果。','Use the question navigator to review each answer.'))+`<section class="panel"><p class="muted">${dateText(session.submittedAt)}</p><div class="score">${correct} / ${total} ${ui('分','points')}</div><p class="muted">${scoreText(summary)}</p><div class="actions">${button(ui('重新组卷','Build another exam'),'nav','secondary','data-page="setup"')}${button(ui('查看考试记录','View exam history'),'nav','secondary','data-page="history"')}</div></section><div class="two-col">${renderQuestion(true)}${renderMap(true)}</div>`;
}

function renderFavorites(){
  const questions=[...favoriteQuestions()].reverse().map(id=>questionsById.get(id));
  return `<section class="panel favorites-section"><h2>${ui('收藏题目','Saved questions')} <small class="muted progress-total">${questions.length}</small></h2>
    ${questions.length?`<ul class="mistake-list">${questions.map(q=>`<li><div><p class="muted">${subjectName(q.chapter)} · ${chapterName(q.chapter)}</p><div class="mistake-stem">${languageText(q.stem)}</div></div>${button(ui('练习此题','Practice question'),'practice-favorite','secondary',`data-id="${safe(q.id)}"`)}</li>`).join('')}</ul>`:`<p class="muted">${ui('做题时按 S 或点击「收藏」保存题目。','Press S or select Save question while viewing a question.')}</p>`}</section>`;
}

function syncStatusText(status){
  const messages={
    idle:['',''],
    working:['正在传输…','Transferring…'],
    sent:['请在另一台设备的「云端同步」中输入下方同步码。','Enter this code on the other device’s Cloud sync page.'],
    received:['接收成功，学习记录已合并。','Received and merged your study records.'],
    expired:['同步码已到期，可以重新生成。','The code expired. You can generate another one.'],
    address:['请在「同步服务设置」中填写完整的 HTTPS 网址。','Enter the complete HTTPS URL in Sync service settings.'],
    code:['请输入 6 位数字同步码。','Enter a six-digit sync code.'],
    data:['同步记录无法读取，请在发送设备重新生成同步码。','The records could not be read. Generate a new code on the sending device.'],
    network:['暂时连不上同步服务，请检查网络或同步服务网址。','Could not reach the sync service. Check your connection and the service URL.'],
    limit:['学习记录超过单次传输大小上限。','The records exceed the size limit for one transfer.'],
    server:['同步服务暂时不可用，请确认 Worker 已更新且数据库已绑定。','Sync service is unavailable. Check the Worker update and database binding.'],
    missing:['同步码已过期、使用过或输入有误，请重新生成。','This code has expired, been used, or was entered incorrectly. Generate a new code.'],
    rate:['操作过于频繁，请稍后再试。','Too many attempts. Try again in a moment.'],
    upgrade:['同步服务需要更新到支持 6 位码的版本。','Update the sync service to support six-digit codes.'],
    browser:['请使用新版浏览器打开 HTTPS 版题库。','Open the HTTPS site in a recent browser.'],
    error:['传输失败，请稍后再试。','The transfer failed. Try again later.']
  };
  return ui(...(messages[status]??messages.error));
}

function renderSyncPage(){
  const available=location.protocol!=='file:'&&globalThis.isSecureContext;
  const settings=syncEndpoint?'':`<details class="sync-settings" ${studySync.endpoint?'':'open'}>
    <summary>${ui('同步服务设置','Sync service settings')}</summary>
    <label for="syncEndpoint">${ui('Worker 的 HTTPS 网址','Worker HTTPS URL')}</label>
    <input type="url" id="syncEndpoint" value="${safe(studySync.endpoint)}" placeholder="https://…workers.dev" spellcheck="false" autocomplete="off">
  </details>`;
  return heading(ui('云端同步','Cloud sync'),ui('在手机、平板和电脑之间传输学习记录。','Transfer study records between your phone, tablet and computer.'))+
    `<section id="syncPanel" class="panel sync-panel">
      <div class="sync-banner">
        <div>
          <div class="sync-title"><h2>${ui('跨设备云端同步','Cross-device cloud sync')}</h2>
            <span class="sync-badge">${ui('60 秒 · 单次领取','60 seconds · single use')}</span>
          </div>
          <p>${ui('用 6 位随机码传输练习进度、考试记录、错题和收藏。领取后立即删除云端临时副本，未领取的码在 60 秒后失效。','Transfer practice progress, exam history, mistakes and favorites with a random six-digit code. The cloud copy is removed on pickup. Unused codes expire after 60 seconds.')}</p>
        </div>
        ${available?button(syncOpen?ui('收起传输面板','Close transfer panel'):ui('打开云端同步','Open cloud sync'),'sync-toggle','primary',`aria-expanded="${syncOpen}" aria-controls="syncControls"`):''}
      </div>
      ${available?`<div id="syncControls" class="sync-controls" ${syncOpen?'':'hidden'}>
        <div class="sync-forms">
          <form class="sync-form" data-operation="send">
            <h3>${ui('从此设备发送','Send from this device')}</h3>
            <p class="muted">${ui('生成同步码后，在另一台设备上输入。','Generate a code and enter it on the other device.')}</p>
            <button type="submit" class="btn primary" id="syncSend">${ui('生成 6 位同步码','Generate six-digit code')}</button>
            <div id="syncTicket" class="sync-ticket" hidden>
              <label for="syncCode">${ui('本次同步码','Your sync code')}</label>
              <input id="syncCode" type="text" readonly aria-describedby="syncCountdown">
              <p id="syncCountdown" class="muted"></p>
              ${button(ui('复制同步码','Copy code'),'sync-copy','secondary')}
            </div>
          </form>
          <form class="sync-form" data-operation="receive">
            <h3>${ui('接收到此设备','Receive on this device')}</h3>
            <label for="syncReceiveCode">${ui('输入另一台设备上的 6 位码','Enter the code from the other device')}</label>
            <input id="syncReceiveCode" name="code" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="off" required>
            <button type="submit" class="btn secondary" id="syncReceive">${ui('接收并合并进度','Receive and merge records')}</button>
          </form>
        </div>
        ${settings}
        <p id="syncStatus" class="sync-status" role="status">${safe(syncStatusText(studySync.status))}</p>
      </div>`:`<p class="muted">${syncStatusText('browser')}</p>`}
    </section>`;
}

function updateSyncTicket(){
  const ticket=app.querySelector('#syncTicket');
  if(!ticket) return;
  const sent=studySync.sent;
  const seconds=sent?Math.max(0,Math.ceil((sent.expires-Date.now())/1000)):0;
  app.querySelector('#syncSend').disabled=seconds>0||studySync.status==='working';
  app.querySelector('#syncReceive').disabled=studySync.status==='working';
  ticket.hidden=seconds===0;
  if(seconds){
    const code=app.querySelector('#syncCode');
    if(code.value!==sent.code) code.value=sent.code;
    app.querySelector('#syncCountdown').textContent=ui(seconds+' 秒后失效','Expires in '+seconds+' s');
  } else if(studySync.status==='sent'){
    app.querySelector('#syncStatus').textContent=syncStatusText('expired');
  }
}

function updateSyncStatus(status){
  const notice=app.querySelector('#syncStatus');
  if(!notice) return;
  notice.textContent=syncStatusText(status);
  if(status==='received') app.querySelector('#syncReceiveCode').value='';
  updateSyncTicket();
}

function renderHistory(){
  const practiced=practiceResults();
  const exams=examRecords();
  return heading(ui('学习记录','Study records'),ui('练习正确率按每题最近一次作答统计。','Practice accuracy uses the most recent checked answer to each question.'))+
    examDraftCard()+`<section class="panel history-section"><h2>${ui('考试记录','Exam history')}</h2>
    ${exams.length?`<ul class="exam-history">${exams.map(record=>{
      const subjectsUsed=subjects.filter(({chapters})=>record.scope?.some(chapter=>chapters.includes(chapter))).map(subject=>label(subject.name));
      return `<li><div class="history-details"><b>${dateText(record.submittedAt)}</b>${subjectsUsed.length?`<p class="muted">${subjectsUsed.join(' · ')}</p>`:''}<p class="muted">${scoreText(record.summary)}</p></div><strong class="history-score">${record.summary.correct} / ${record.summary.total} ${ui('分','points')}</strong>${button(ui('回看试卷','Review exam'),'review-exam','secondary',`data-id="${safe(record.id)}"`)}</li>`;
    }).join('')}</ul>`:`<p class="muted">${ui('提交模拟考试后，这里会显示成绩。','Submitted mock exams will appear here.')}</p>`}</section>
    ${renderFavorites()}
    <section class="panel"><h2>${ui('章节进度','Chapter progress')} <small class="muted progress-total">${practiced.size} / ${practiceBank.length} · ${ui('练习正确率','Practice accuracy')} ${practiceAccuracy(practiced)}</small></h2>
    ${subjects.map(({name,chapters})=>`<section class="history-subject"><h3>${label(name)}</h3><ul class="chapter-history">${chapters.map(chapter=>`<li><span>${label(titles[chapter])}</span>${chapterProgress(chapter,practiced)}<button type="button" class="link" data-action="practice" data-chapter="${chapter}">${savedPractice(chapter)?ui('打开练习','Open practice'):ui('开始练习','Start practice')}</button></li>`).join('')}</ul></section>`).join('')}</section>`;
}

function renderMistakes(){
  const entries=mistakeNotebook().entries;
  const items=practiceBank.filter(q=>Object.hasOwn(entries,q.id));
  const description=ui('判错的题会自动收录。每题累计答对三次后移出。','Incorrect answers are added automatically. Each question leaves the notebook after three correct answers.');
  return heading(ui('错题本','Mistake notebook'),description)+
    `<section class="panel"><div class="notebook-toolbar"><h2>${ui('待巩固','To review')} <small class="muted progress-total">${items.length}</small></h2>${items.length?button(ui('练习全部','Practice all'),'practice-mistakes','primary'):''}</div>
    ${items.length?`<ul class="mistake-list">${items.map(q=>`<li><div><p class="muted">${subjectName(q.chapter)} · ${chapterName(q.chapter)} · ${label(typeNames[q.kind])}</p><div class="mistake-stem">${languageText(q.stem)}</div></div>
      <div class="mistake-actions"><b>${entries[q.id]} / ${masteryTarget}</b>${button(ui('重练此题','Retry question'),'practice-mistakes','secondary',`data-id="${safe(q.id)}"`)}</div></li>`).join('')}</ul>`:`<p class="muted">${ui('目前没有待巩固的错题。','There are no mistakes to review yet.')}</p>`}</section>`;
}

const topicNames=[
  'Forces and rigid bodies','Axioms of statics','Force projections','Moments of forces','Couples','Constraints and reactions','Free-body diagrams','Fundamentals of statics test','Concurrent forces: geometric method','Concurrent forces: analytical method','Coplanar concurrent forces test','Reduction of coplanar couples','Equilibrium of coplanar couples','Coplanar couples test','Engineering applications of general coplanar forces','Force translation theorem','Reduction of general coplanar force systems','Equilibrium of general coplanar force systems','Equilibrium of systems of bodies','General coplanar forces test',
  ...materialTopicNames
];

function renderArchive(){
  const list=bank.filter(q=>q.chapter===archiveChapter);
  return heading(ui('原题资料','Question archive'),ui('按章节查阅原题、选项、配图、正确答案与解析。','Browse the original questions, options, figures, answers and explanations by chapter.'))+
  `<section class="panel archive"><label class="archive-chapter">${ui('选择章节','Choose chapter')}
    <select id="archiveChapter">${subjects.map(({name,chapters})=>`<optgroup label="${label(name)}">${chapters.map(i=>`<option value="${i}" ${i===archiveChapter?'selected':''}>${chapterName(i)} · ${label(titles[i])}</option>`).join('')}</optgroup>`).join('')}</select></label>
  <div class="archive-scroll"><h2>${label(titles[archiveChapter])} <small class="muted" style="display:inline">${ui(list.length+' 道原题',list.length+' original questions')}</small></h2>
  ${list.map(q=>`<details data-id="${q.id}"><summary><span class="pill">${label(typeNames[q.kind])}</span>${safe(label(q.stem))}</summary>
    <p class="muted">${safe(ui(topics[q.topic],topicNames[q.topic]))} · ${ui('原题第 '+(q.number??q.id.split('-').at(-1))+' 题','Original question '+(q.number??q.id.split('-').at(-1)))}</p>
    ${q.duplicateOf?`<p class="muted">${ui('此题在原资料中重复出现，练习和考试只收录一次。','This question appears twice in the source and is included once in practice and exams.')}</p>`:''}
    ${mode==='both'?`<p class="translation" lang="en">${safe(q.stem[1])}</p>`:''}
    ${figures(q.images,ui('题干','Question'))}
    ${q.options.length?`<ul class="archive-options">${q.options.map(option=>`<li><b>${option.key}</b><div>${languageText(option.text)}${figures(option.images,option.key)}</div></li>`).join('')}</ul>`:''}
    <div class="answer-row"><b>${ui('正确答案','Correct answer')}</b><div>${showAnswer(q,q.answer)}</div></div>
    <div class="answer-row"><b>${ui('解析','Explanation')}</b><div>${explanation(q)}</div></div></details>`).join('')}</div></section>`;
}

function showSubmit(fromKeyboard){
  const unanswered=session.questions.length-Object.keys(session.picks).length;
  const description=unanswered?ui('还有 '+unanswered+' 题未作答，将按 0 分计入。',unanswered+' unanswered '+(unanswered===1?'question will':'questions will')+' receive zero points.'):ui('已完成全部作答。提交后将显示成绩和逐题解析。','You have answered all the questions. Submit to see your score and review the answers.');
  dialog.innerHTML=`<form method="dialog"><h2 id="submitTitle">${ui('确认交卷','Submit exam?')}</h2><p>${description}</p><div class="actions"><button value="cancel" class="btn secondary" autofocus>${ui('继续答题','Keep working')}</button><button value="submit" class="btn primary">${ui('确认交卷','Submit exam')}</button></div></form>`;
  dialog.returnValue='';
  dialog.showModal();
  if(fromKeyboard) dialog.querySelector('[value="submit"]').focus();
}

document.addEventListener('click',event=>{
  const target=event.target.closest('button[data-action]');
  if(!target) return;
  const {action,chapter,index,key}=target.dataset;
  if(action==='sync-toggle'){
    syncOpen=!syncOpen;
    target.setAttribute('aria-expanded',String(syncOpen));
    target.textContent=syncOpen?ui('收起传输面板','Close transfer panel'):ui('打开云端同步','Open cloud sync');
    app.querySelector('#syncControls').hidden=!syncOpen;
    return;
  }
  if(action==='sync-copy'){
    const field=app.querySelector('#syncCode');
    const notice=app.querySelector('#syncStatus');
    if(studySync.sent?.expires<=Date.now()) return;
    field.select();
    if(navigator.clipboard){
      navigator.clipboard.writeText(field.value).then(
        ()=>{notice.textContent=ui('同步码已复制。','Sync code copied.');},
        ()=>{notice.textContent=ui('同步码已选中，可以手动复制。','The code is selected and ready to copy.');}
      );
    }
    return;
  }
  if(action==='language'){
    const openItems=[...app.querySelectorAll('.archive details[open]')].map(details=>details.dataset.id);
    mode=target.dataset.mode;
    writeStorage('mechanics-language',mode);
    render();
    openItems.forEach(id=>{app.querySelector(`details[data-id="${id}"]`).open=true;});
    return;
  }
  if(action==='nav'){
    go(target.dataset.page);
    return;
  }
  if(action==='practice'||action==='restart-practice'){
    const selected=Number(chapter);
    const draft=action==='practice'?restoreSession(savedPractice(selected)):null;
    if(draft){
      session=draft;
      go('session');
    } else begin('practice',questionsByChapter[selected],titles[selected],selected);
    return;
  }
  if(action==='practice-favorite'){
    const question=questionsById.get(target.dataset.id);
    if(question) begin('favorites',[question],['收藏题目','Saved question']);
    return;
  }
  if(action==='practice-mistakes'){
    const entries=mistakeNotebook().entries;
    const id=target.dataset.id;
    const questions=practiceBank.filter(q=>Object.hasOwn(entries,q.id)&&(!id||q.id===id));
    if(questions.length) begin('mistakes',questions,navItems.find(([name])=>name==='mistakes')[2]);
    else render();
    return;
  }
  if(action==='resume-exam'||action==='review-exam'){
    const record=action==='resume-exam'?savedExam():readJson(examRecordKey(target.dataset.id));
    const restored=restoreSession(record);
    if(restored){
      session=restored;
      go(action==='resume-exam'?'session':'results');
    } else render();
    return;
  }
  if(action==='subject'){
    practiceSubject=Number(index);
    writeStorage('mechanics-practice-subject',String(practiceSubject));
    render();
    app.querySelector('.subject-tabs [aria-pressed="true"]').focus();
    return;
  }
  if(action==='zoom'){
    const {file,alt}=target.dataset;
    figureDialog.innerHTML=`<form method="dialog"><button class="btn secondary" autofocus>${ui('关闭','Close')}</button></form><img src="figures/${safe(file)}" alt="${safe(alt)}">`;
    figureDialog.showModal();
    return;
  }
  if(action==='submit'){
    showSubmit(event.detail===0);
    return;
  }
  const q=session.questions[session.index];
  if(action==='favorite'){
    toggleFavorite(q,target);
    return;
  }
  if(action==='pick'){
    session.picks[q.id]=key;
    persistSession();
    render();
    app.querySelector('.option.selected').focus();
  } else if(action==='check'){
    session.checked.add(q.id);
    const correct=session.picks[q.id]===q.answer;
    if(studySync?.rows){
      studySync.edit([['attempt:'+mechanicsSync.random(12),[q.id,correct]]]);
    } else {
      const notebook=mistakeNotebook();
      updateMistake(notebook.entries,q.id,correct);
      writeJson(mistakeKey,notebook);
    }
    const practiceHistory=readJson(practiceKey)??{};
    practiceHistory[q.id]=correct;
    writeJson(practiceKey,practiceHistory);
    persistSession();
    render();
    const feedback=app.querySelector('.feedback');
    feedback.tabIndex=-1;
    feedback.focus();
  } else {
    session.index=action==='jump'?Number(index):session.index+(action==='next'?1:-1);
    if(page==='session') persistSession();
    render();
    app.querySelector('#questionTitle').focus();
  }
});

document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey) return;
  if(page!=='session'&&page!=='results') return;
  if(event.repeat&&event.key==='Enter'){
    event.preventDefault();
    return;
  }
  if(dialog.open||figureDialog.open||event.repeat) return;
  const target=event.target;
  if(!(target instanceof Element)||target.closest('input, textarea, select, [contenteditable]')) return;
  if(target!==document.body&&!app.contains(target)) return;
  const panel=app.querySelector('.question-panel');
  if(!panel) return;

  const key=event.key.toUpperCase();
  let control;
  if(key==='S') control=panel.querySelector('[data-action="favorite"]');
  else if(key==='ARROWLEFT') control=panel.querySelector('[data-action="previous"]');
  else if(key==='ARROWRIGHT') control=panel.querySelector('[data-action="next"]');
  else if(key==='ENTER'){
    // Keep native Enter behavior on controls reached by Tab.
    if(target.closest('a, summary, button:not([data-action="pick"])')) return;
    control=panel.querySelector('[data-action="check"]')
      ??panel.querySelector('[data-action="next"], [data-action="submit"], [data-action="nav"]');
  } else {
    const index=/^[1-6]$/.test(key)?Number(key)-1:optionLetters.indexOf(key);
    if(index>=0) control=panel.querySelectorAll('[data-action="pick"]')[index];
  }
  if(!control||control.disabled) return;
  event.preventDefault();
  control.click();
});

app.addEventListener('change',event=>{
  if(event.target.id==='archiveChapter'){
    archiveChapter=Number(event.target.value);
    render();
    app.querySelector('#archiveChapter').focus();
  }
});
app.addEventListener('input',event=>{
  const input=event.target;
  if(input.dataset.setting==='random-options'){
    randomOptions=input.checked;
    writeStorage('mechanics-random-options',String(randomOptions));
    return;
  }
  if(page!=='setup') return;
  const form=input.form;
  if(input.dataset.subjectScope!==undefined){
    const {chapters}=subjects[Number(input.dataset.subjectScope)];
    form.querySelectorAll('input[name=scope]').forEach(item=>{
      if(chapters.includes(Number(item.value))) item.checked=input.checked;
    });
  }
  config.scope=[...form.querySelectorAll('input[name=scope]:checked')].map(input=>Number(input.value));
  config.counts=types.map((_,i)=>form.querySelector('#count'+i).value);
  updateCounts();
});
app.addEventListener('submit',event=>{
  if(event.target.classList.contains('sync-form')){
    event.preventDefault();
    studySync.transfer(event.target.dataset.operation,app.querySelector('#syncEndpoint')?.value,
      new FormData(event.target).get('code')??'');
    return;
  }
  if(event.target.id!=='examForm') return;
  event.preventDefault();
  if(!updateCounts()) return;
  if(savedExam()&&!window.confirm(ui('生成新试卷会替换当前未交卷的考试。继续组卷吗？','Generating a new exam will replace your current unfinished exam. Continue?'))) return;
  const pool=filterScope();
  const questions=types.flatMap((type,i)=>shuffle(pool.filter(q=>q.kind===type)).slice(0,Number(config.counts[i])));
  begin('exam',questions,navItems[1][2]);
});
dialog.addEventListener('close',()=>{
  if(dialog.returnValue==='submit'&&page==='session'&&session.mode==='exam') submitExam();
});
window.addEventListener('storage',event=>{
  if(event.key?.startsWith('mechanics-sync-')) return;
  if(['home','history','setup','mistakes'].includes(page)) render();
});
studySync=mechanicsSync.create({
  read:readJson,
  write:(key,value)=>writeStorage(key,value===null?null:JSON.stringify(value),false),
  seed:legacyStudyRows,
  apply:applyStudyRows,
  onStatus:updateSyncStatus,
  configuredEndpoint:syncEndpoint
});
setInterval(()=>{if(page==='sync') updateSyncTicket();},250);
render();
