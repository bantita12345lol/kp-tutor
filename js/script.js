/* ===== App ===== */
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SUBJ={ana:'คิดวิเคราะห์',eng:'ภาษาอังกฤษ',law:'ข้าราชการที่ดี'};
const SUBJ_LONG={ana:'ความสามารถในการคิดวิเคราะห์',eng:'ภาษาอังกฤษ',law:'ความรู้และลักษณะการเป็นข้าราชการที่ดี'};
const LET=['ก','ข','ค','ง'];
const DAILY={ana:25,eng:15,law:20};
const SEC_PER_Q=108; /* 3 ชม. / 100 ข้อ */
const BANKMAP={}; BANK.forEach(q=>BANKMAP[q.id]=q);
const LMAP={}; LESSONS.forEach(l=>LMAP[l.id]=l);
const LESSON_GEN={'ana-pct':['discount','pctchange'],'ana-ratio':['ratio','ratioscale'],'ana-avg':['avg','avgmiss'],'ana-series':['arith','geo','diff2','alt'],'ana-table':['table']};

/* ---------- dates ---------- */
const todayStr=()=>new Date().toLocaleDateString('en-CA');
const parseD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);};
const addDays=(s,n)=>{const d=parseD(s);d.setDate(d.getDate()+n);return d.toLocaleDateString('en-CA');};
const dayDiff=(a,b)=>Math.round((parseD(b)-parseD(a))/86400000);
const thDate=s=>parseD(s).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit'});
const thDay=s=>parseD(s).toLocaleDateString('th-TH',{weekday:'short'});
const pct=(c,n)=>n?Math.round(c/n*100):0;
const fmtT=sec=>{sec=Math.max(0,Math.round(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0');};

/* ---------- state & storage (IndexedDB หลัก + LocalStorage สำรอง + บัญชี Claude เมื่อเปิดใน Claude) ---------- */
const APP={id:'kp-civil-exam-tutor',name:'ครู ก.พ. ส่วนตัว',version:'1.7.0',schema:2};
const KEY='kp-tutor-v1', KEY_SET='kp-tutor-settings', IDB_NAME='kp-tutor', IDB_STORE='kv';
const IN_CLAUDE=!!(window.claude&&window.claude.use);
/* เว็บแอป (PWA) = เปิดผ่าน http(s) นอก Claude */
const IS_WEBAPP=!IN_CLAUDE&&/^https?:$/.test(location.protocol);
const IS_STANDALONE=()=>{ try{ return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true; }catch(e){ return false; } };
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
function blank(){return {v:2,ts:0,profile:null,mode:'learn',days:{},topics:{},seen:{},ls:{},lessons:{},mistakes:[],cards:{},mocks:[],daily:null,cur:null,diag:null,yt:Tube.blank(),sk:Skill.blank(),
  meta:{created:new Date().toISOString(),lastBackup:null,answersAtBackup:0,device:uid()}};}
/* migrate: เติมฟิลด์ที่ขาด ไม่ลบข้อมูลเดิม */
function migrate(o){
  const s=Object.assign(blank(),o||{});
  s.meta=Object.assign(blank().meta,(o&&o.meta)||{});
  ['days','topics','seen','ls','lessons','cards'].forEach(k=>{ if(!s[k]||typeof s[k]!=='object'||Array.isArray(s[k])) s[k]={}; });
  ['mistakes','mocks'].forEach(k=>{ if(!Array.isArray(s[k])) s[k]=[]; });
  s.mistakes.forEach(m=>{ if(!m.uid) m.uid='m-'+m.id+'-'+(m.d||''); });
  s.mocks.forEach(m=>{ if(!m.uid) m.uid='k-'+(m.d||'')+'-'+uid(); });
  if(s.mode!=='exam') s.mode='learn';
  s.yt=Tube.migrate(s.yt);
  s.sk=Skill.migrate(s.sk);
  s.v=APP.schema; return s;
}
const store={idb:null,idbOk:null,lsOk:null,status:'idle',last:null,err:'',lastStr:'',cloud:'off',cloudLast:null};
let S=blank();
try{ const raw=localStorage.getItem(KEY); if(raw){ S=migrate(JSON.parse(raw)); store.lastStr=JSON.stringify(S); store.lsOk=true; } }catch(e){ store.lsOk=false; }
function idbOpen(){ return new Promise(res=>{ try{ if(!window.indexedDB) return res(null); const r=indexedDB.open(IDB_NAME,1); r.onupgradeneeded=()=>{ r.result.createObjectStore(IDB_STORE); }; r.onsuccess=()=>res(r.result); r.onerror=()=>res(null); r.onblocked=()=>res(null); setTimeout(()=>res(null),4000); }catch(e){ res(null); } }); }
function idbGet(k){ return new Promise((res,rej)=>{ try{ const q=store.idb.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(k); q.onsuccess=()=>res(q.result); q.onerror=()=>rej(q.error); }catch(e){ rej(e); } }); }
function idbPut(k,v){ return new Promise((res,rej)=>{ try{ const tx=store.idb.transaction(IDB_STORE,'readwrite'); tx.objectStore(IDB_STORE).put(v,k); tx.oncomplete=()=>res(); tx.onerror=()=>rej(tx.error); tx.onabort=()=>rej(tx.error); }catch(e){ rej(e); } }); }
async function snapPut(k,str){ if(store.idb){ try{ await idbPut(k,str); return true; }catch(e){} } try{ localStorage.setItem(KEY+'-'+k,str); return true; }catch(e){ return false; } }
async function snapGet(k){ if(store.idb){ try{ const v=await idbGet(k); if(v) return v; }catch(e){} } try{ return localStorage.getItem(KEY+'-'+k); }catch(e){ return null; } }

let saveTimer=null, writeChain=Promise.resolve();
function setStatus(st){ store.status=st; paintSave(); }
function save(){ S.ts=Date.now(); setStatus('saving'); clearTimeout(saveTimer); saveTimer=setTimeout(flush,350); }
function flush(){ clearTimeout(saveTimer);
  writeChain=writeChain.then(async()=>{
    const str=JSON.stringify(S);
    if(str===store.lastStr&&store.last){ setStatus('saved'); return true; }
    let ok=false; const errs=[];
    if(store.idb){ try{ await idbPut('state',str); store.idbOk=true; ok=true; }catch(e){ store.idbOk=false; errs.push('IndexedDB '+((e&&e.name)||'error')); } }
    try{ localStorage.setItem(KEY,str); localStorage.setItem(KEY_SET,JSON.stringify({mode:S.mode,schema:APP.schema})); store.lsOk=true; ok=true; }catch(e){ store.lsOk=false; errs.push('LocalStorage '+((e&&e.name)||'error')); }
    if(ok){ store.lastStr=str; store.last=new Date(); store.err=errs.join(', '); setStatus('saved'); cloudPush(str); }
    else { store.err=errs.join(', ')||'ไม่มีที่เก็บข้อมูลในเบราว์เซอร์นี้'; setStatus('failed'); }
    return ok;
  }); return writeChain; }
/* v1.6.0: ปิด/รีเฟรชหน้าระหว่างรอบันทึก → เขียน LocalStorage ทันทีแบบ sync ก่อน แล้วค่อย flush (IndexedDB เป็น async อาจไม่ทันก่อนหน้าปิด) */
function syncLS(){ try{ localStorage.setItem(KEY,JSON.stringify(S)); }catch(e){} }
window.addEventListener('pagehide',()=>{ if(store.status==='saving'){ syncLS(); flush(); } });
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden'&&store.status==='saving'){ syncLS(); flush(); } });
function paintSave(){ const el=document.getElementById('saveSt'); if(!el) return; const t=store.last?store.last.toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'}):'';
  el.textContent=store.status==='saving'?'Saving…':store.status==='saved'?'Saved · '+t:store.status==='failed'?'Save failed':(store.last?'Last saved: '+t:(S.ts?'Last saved: '+new Date(S.ts).toLocaleString('th-TH',{dateStyle:'short',timeStyle:'short'}):'ยังไม่มีข้อมูล'));
  el.dataset.st=store.status; }
async function initStorage(){
  store.idb=await idbOpen(); store.idbOk=!!store.idb;
  if(store.idb){ try{ const raw=await idbGet('state'); if(raw){ const o=migrate(JSON.parse(raw)); if((o.ts||0)>(S.ts||0)){ S=o; store.lastStr=raw; render(); } }
      if(S.ts&&!raw) await flush(); }catch(e){ store.idbOk=false; } }
  if(S.ts){ store.last=new Date(S.ts); } setStatus(S.ts?'loaded':'idle');
  initCloud(); if(window.KPSync&&KPSync.active()) KPSync.schedule(800);
}
/* --- บัญชี Claude (มีเฉพาะเมื่อเปิดใน Claude) --- */
let docRef=null, cloudChain=Promise.resolve(), cloudTimer=null;
function cloudPush(str){ if(window.KPSync) KPSync.onLocalSave(); if(!docRef) return; clearTimeout(cloudTimer); cloudTimer=setTimeout(()=>{ const body={blob:str,ts:S.ts}; cloudChain=cloudChain.then(()=>docRef.set(body)).then(()=>{store.cloud='ok';store.cloudLast=new Date();paintSync();}).catch(()=>{store.cloud='error';paintSync();}); },1500); }
async function initCloud(){
  try{ if(!IN_CLAUDE) return;
    const [d,u]=await Promise.all([claude.use('db'),claude.use('user')]); if(!d||!u) return; const id=await u.id(); if(!id) return;
    docRef=d.doc('data/users/'+id+'/state'); const snap=await docRef.get();
    if(snap.exists){ const b=snap.data(); if(b&&b.blob&&b.ts>(S.ts||0)){ try{ S=migrate(JSON.parse(b.blob)); await flush(); render(); }catch(e){} } else if(S.ts) cloudPush(JSON.stringify(S)); }
    else if(S.ts) cloudPush(JSON.stringify(S));
    store.cloud='ok'; paintSync();
  }catch(e){ store.cloud='error'; paintSync(); } }
function paintSync(){ const el=document.getElementById('syncTxt'); if(el) el.textContent=storageLine(); }
function storageLine(){ const loc=store.idbOk?'IndexedDB':store.lsOk?'LocalStorage':'ไม่มีที่เก็บในเครื่อง';
  return 'เก็บในเครื่องนี้: '+loc+(store.cloud==='ok'?' · สำรองในบัญชี Claude ด้วย':store.cloud==='error'?' · สำรองในบัญชี Claude ไม่สำเร็จ':'')+(IN_CLAUDE?'':window.KPSync&&KPSync.active()?' · '+KPSync.line():' · ไม่ซิงก์ข้ามเครื่องอัตโนมัติ')+' · Export ไฟล์สำรองเพื่อย้ายเครื่อง'; }

/* ---------- Backup / Import / Integrity ---------- */
function countRecords(s){ let answers=0; for(const d of Object.values(s.days||{})) for(const v of Object.values(d||{})) answers+=(v&&v[0])||0;
  return {answers,days:Object.keys(s.days||{}).length,mistakes:(s.mistakes||[]).length,mocks:(s.mocks||[]).length,flashcards:Object.keys(s.cards||{}).length,lessons:Object.keys(s.lessons||{}).length,topics:Object.keys(s.topics||{}).length,questionsSeen:Object.keys(s.seen||{}).length,videos:Tube.count(s.yt),skillLoops:Skill.count(s.sk)}; }
function fnv(str){ let h=0x811c9dc5; for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,0x01000193); } return (h>>>0).toString(16).padStart(8,'0'); }
const DATA_KEYS=['days','topics','seen','ls','lessons','mistakes','cards','mocks','diag','daily','cur','yt','sk'];
const SCOPES={mistakes:{label:'สมุดข้อผิด',keys:['mistakes']},mocks:{label:'ผล Mock Exam',keys:['mocks']},cards:{label:'Flashcards',keys:['cards']},progress:{label:'สถิติและความคืบหน้า',keys:['days','topics','seen','ls','lessons','diag']},yt:{label:'YouTube Learning Tracker',keys:['yt']},sk:{label:'ฝึกทักษะการเรียน (Learning Loop)',keys:['sk']}};
function makeBackup(scope){ const keys=scope&&SCOPES[scope]?SCOPES[scope].keys:DATA_KEYS; const data={}; keys.forEach(k=>data[k]=S[k]); const dstr=JSON.stringify(data);
  return {app:APP.id,appName:APP.name,appVersion:APP.version,schemaVersion:APP.schema,backupDate:new Date().toISOString(),...(scope&&SCOPES[scope]?{scope:[scope],scopeNote:'ไฟล์นี้มีเฉพาะ '+SCOPES[scope].label+' ใช้ได้เฉพาะ Merge ห้ามใช้ Replace All'}:{}),
    data,settings:{mode:S.mode,profile:S.profile},
    metadata:{created:S.meta.created,device:S.meta.device,source:IN_CLAUDE?'claude-artifact':IS_WEBAPP?'web-app':'standalone',lastSaved:S.ts?new Date(S.ts).toISOString():null,records:countRecords(S),checksum:'fnv1a-'+fnv(dstr),
      description:'Backup ของ ครู ก.พ. ส่วนตัว · days = สถิติรายวัน [จำนวนข้อ, ถูก, มิลลิวินาที] · topics/ls = [ทำ, ถูก] ต่อหัวข้อ/บท · seen = [ทำ, ถูก, วันล่าสุด] ต่อข้อ · mistakes = สมุดข้อผิด · cards = [กล่อง, วันทบทวน] · mocks = ผล Mock'}}; }
function backupName(scope){ return 'KP_Tutor_'+(scope?'Partial_'+scope:'Backup')+'_'+todayStr()+'.json'; }
function parseBackup(text){
  const r={ok:false,errors:[],warnings:[],state:null,counts:null,info:null};
  let o; try{ o=JSON.parse(text); }catch(e){ r.errors.push('ไฟล์ไม่ใช่ JSON ที่ถูกต้อง ('+e.message+')'); return r; }
  if(!o||typeof o!=='object'||Array.isArray(o)){ r.errors.push('โครงสร้างไฟล์ไม่ถูกต้อง'); return r; }
  let raw;
  if(o.app===APP.id){
    if(typeof o.schemaVersion!=='number') r.errors.push('ไม่มี schemaVersion');
    else if(o.schemaVersion>APP.schema) r.errors.push('ไฟล์มาจากเวอร์ชันใหม่กว่า (schema '+o.schemaVersion+') กรุณาใช้แอปเวอร์ชันล่าสุด');
    if(!o.data||typeof o.data!=='object') r.errors.push('ไม่มีส่วน data');
    if(r.errors.length) return r;
    if(o.metadata&&o.metadata.checksum){ const c='fnv1a-'+fnv(JSON.stringify(o.data)); if(c!==o.metadata.checksum) r.warnings.push('checksum ไม่ตรง ไฟล์อาจถูกแก้ไขหลังสำรอง ตรวจข้อมูลก่อนนำเข้า'); }
    raw=Object.assign({},o.data,{mode:o.settings&&o.settings.mode,profile:o.settings?o.settings.profile:null,meta:{created:o.metadata&&o.metadata.created,device:o.metadata&&o.metadata.device}});
    r.info={date:o.backupDate,version:o.appVersion,schema:o.schemaVersion,source:o.metadata&&o.metadata.source};
    if(Array.isArray(o.scope)&&o.scope.length){ r.partial=o.scope.map(k=>SCOPES[k]?SCOPES[k].label:k).join(', '); r.warnings.push('ไฟล์นี้มีเฉพาะบางส่วน ('+r.partial+') ใช้ได้เฉพาะ Merge เพื่อไม่ให้ข้อมูลส่วนอื่นหาย'); }
  } else if(o.days&&typeof o.days==='object'&&('mistakes' in o)){ raw=o; r.warnings.push('เป็นไฟล์ข้อมูลรูปแบบเก่า (ไม่มีหัวไฟล์) ระบบจะแปลงให้'); r.info={date:o.ts?new Date(o.ts).toISOString():null,version:'?',schema:o.v||1}; }
  else { r.errors.push('ไม่ใช่ไฟล์สำรองของ '+APP.name+' (ไม่พบ app = '+APP.id+')'); return r; }
  const s=migrate(raw); const v=validateState(s); r.errors.push(...v.errors); r.warnings.push(...v.warnings);
  r.state=s; r.counts=countRecords(s); r.ok=!r.errors.length; return r; }
function validateState(s){ const errors=[],warnings=[]; const isArr2=v=>Array.isArray(v)&&v.length>=2&&v.every((x,i)=>i>1||(typeof x==='number'&&x>=0));
  for(const [d,v] of Object.entries(s.days)){ if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) errors.push('วันที่ผิดรูปแบบใน days: '+d); for(const [k,a] of Object.entries(v||{})){ if(!['ana','eng','law'].includes(k)) warnings.push('วิชาที่ไม่รู้จักใน days '+d+': '+k); else if(!isArr2(a)||a[1]>a[0]) errors.push('ตัวเลขผิดใน days '+d+' '+k); } }
  for(const k of ['topics','ls','seen']) for(const [id,a] of Object.entries(s[k])){ if(!isArr2(a)||a[1]>a[0]) errors.push('ตัวเลขผิดใน '+k+': '+id); }
  const ids=new Set(); let dup=0; s.mistakes.forEach(m=>{ if(!m||typeof m.id!=='string'){errors.push('รายการสมุดข้อผิดไม่สมบูรณ์');return;} if(ids.has(m.uid)) dup++; ids.add(m.uid); if(!getQSafe(m.id)) warnings.push('สมุดข้อผิดอ้างถึงข้อที่ไม่มีในคลังปัจจุบัน: '+m.id); });
  if(dup) warnings.push('พบรายการซ้ำในสมุดข้อผิด '+dup+' รายการ');
  { const y=Tube.validate(s.yt); errors.push(...y.errors); warnings.push(...y.warnings); }
  { const k=Skill.validate(s.sk); errors.push(...k.errors); warnings.push(...k.warnings); }
  const mk=new Set(); let mdup=0; s.mocks.forEach(m=>{ if(mk.has(m.uid)) mdup++; mk.add(m.uid); }); if(mdup) warnings.push('พบผล Mock ซ้ำ '+mdup+' รายการ');
  return {errors:errors.slice(0,20),warnings:warnings.slice(0,20),dupMistakes:dup,dupMocks:mdup}; }
function getQSafe(id){ try{ return getQ(id); }catch(e){ return null; } }
function mergeState(a,b){
  const o=JSON.parse(JSON.stringify(a)); const rep={days:0,mistakesAdded:0,mistakesSame:0,mocksAdded:0,mocksSame:0,cards:0};
  for(const [d,v] of Object.entries(b.days)){ if(!o.days[d]){ o.days[d]=JSON.parse(JSON.stringify(v)); rep.days++; continue; } const t=o.days[d]; for(const [s,arr] of Object.entries(v)){ t[s]=t[s]?t[s].map((n,i)=>Math.max(n,arr[i]||0)):arr.slice(); } }
  for(const k of ['topics','ls','seen']) for(const [id,v] of Object.entries(b[k])){ const x=o[k][id]; o[k][id]=!x?v.slice():x.map((n,i)=>typeof n==='string'?((v[i]||'')>n?v[i]:n):Math.max(n,v[i]||0)); }
  for(const [id,v] of Object.entries(b.lessons)){ const x=o.lessons[id]||{}; o.lessons[id]={best:Math.max(x.best||0,v.best||0),read:[x.read,v.read].filter(Boolean).sort().pop(),last:[x.last,v.last].filter(Boolean).sort().pop()}; }
  for(const [id,v] of Object.entries(b.cards)){ const x=o.cards[id]; if(!x){o.cards[id]=v.slice();rep.cards++;} else if((v[1]||'')>(x[1]||'')) o.cards[id]=v.slice(); }
  const byU={}; o.mistakes.forEach(m=>byU[m.uid]=m);
  b.mistakes.forEach(m=>{ const x=byU[m.uid]; if(!x){ o.mistakes.push(JSON.parse(JSON.stringify(m))); byU[m.uid]=m; rep.mistakesAdded++; } else { rep.mistakesSame++; const score=z=>(z.fixed?100:0)+(z.box||0)*10+(z.after||0); if(score(m)>score(x)) Object.assign(x,JSON.parse(JSON.stringify(m))); if(!x.cause&&m.cause) x.cause=m.cause; } });
  o.mistakes.sort((p,q)=>(q.d||'').localeCompare(p.d||''));
  const mk=new Set(o.mocks.map(m=>m.uid)); b.mocks.forEach(m=>{ if(mk.has(m.uid)) rep.mocksSame++; else { o.mocks.push(m); mk.add(m.uid); rep.mocksAdded++; } }); o.mocks.sort((p,q)=>(p.d||'').localeCompare(q.d||''));
  if(!o.profile&&b.profile) o.profile=b.profile;
  o.yt=Tube.merge(o.yt,b.yt);
  o.sk=Skill.merge(o.sk,b.sk);
  if(b.diag&&(!o.diag||(b.diag.d||'')>(o.diag.d||''))) o.diag=b.diag;
  o.meta.lastBackup=[o.meta.lastBackup,b.meta.lastBackup].filter(Boolean).sort().pop()||null;
  return {state:migrate(o),rep}; }
/* นำเข้าแบบปลอดภัย: เก็บสำเนาก่อน → เขียน → อ่านกลับมาตรวจ → ถ้าพังให้ย้อนกลับ */
async function applyState(next,label){
  await flush(); const before=JSON.stringify(S); await snapPut('pre-import',JSON.stringify({ts:Date.now(),label,state:before}));
  const prev=S; S=next; S.ts=Date.now(); const ok=await flush();
  let verified=false; try{ const back=store.idb?await idbGet('state'):localStorage.getItem(KEY); verified=!!back&&JSON.parse(back).ts===S.ts; }catch(e){}
  if(!ok||!verified){ S=prev; store.lastStr=''; await flush(); return false; }
  return true; }
function integrityReport(){ const v=validateState(S); const c=countRecords(S); return {v,c}; }
function repairDuplicates(){ const seen=new Set(); const before=S.mistakes.length; S.mistakes=S.mistakes.filter(m=>{ if(seen.has(m.uid)) return false; seen.add(m.uid); return true; });
  const mk=new Set(); const mb=S.mocks.length; S.mocks=S.mocks.filter(m=>{ if(mk.has(m.uid)) return false; mk.add(m.uid); return true; }); save(); return (before-S.mistakes.length)+(mb-S.mocks.length); }
let dlCap=undefined; async function getDownloads(){ if(dlCap!==undefined) return dlCap; dlCap=null; try{ if(IN_CLAUDE) dlCap=await claude.use('downloads'); }catch(e){ dlCap=null; } return dlCap; }
function downloadText(name,text,type){ const url=URL.createObjectURL(new Blob([text],{type})); const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000); }
const csvCell=v=>{ v=v==null?'':String(v); return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
function makeCSV(kind){ const rows=[];
  if(kind==='days'){ rows.push(['date','subject','answered','correct','accuracy_pct','avg_seconds']); Object.keys(S.days).sort().forEach(d=>{ for(const s of ['ana','eng','law']){ const v=S.days[d][s]; if(v) rows.push([d,SUBJ[s],v[0],v[1],pct(v[1],v[0]),v[0]?Math.round((v[2]||0)/v[0]/1000):'']); } }); }
  else if(kind==='mistakes'){ rows.push(['uid','question_id','subject','topic','first_wrong','next_review','status','cause','times_wrong','correct_after','question']); S.mistakes.forEach(m=>{ const q=getQSafe(m.id); rows.push([m.uid,m.id,SUBJ[m.s]||m.s,m.t,m.d,m.rev,m.fixed?'แก้ได้แล้ว':'ยังต้องแก้',m.cause||'',m.miss||1,m.after||0,q?q.q.split('\n')[0]:'']); }); }
  else if(kind==='mocks'){ rows.push(['uid','date','kind','ana','eng','law','total_pct','seconds']); S.mocks.forEach(m=>{ const c=m.ana[0]+m.eng[0]+m.law[0], n=m.ana[1]+m.eng[1]+m.law[1]; rows.push([m.uid,m.d,m.kind,m.ana[0]+'/'+m.ana[1],m.eng[0]+'/'+m.eng[1],m.law[0]+'/'+m.law[1],pct(c,n),m.sec||'']); }); }
  return '\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'); }
function exportCSV(kind){ const n={days:'Stats',mistakes:'Mistakes',mocks:'Mocks'}[kind]; try{ downloadText('KP_Tutor_'+n+'_'+todayStr()+'.csv',makeCSV(kind),'text/csv;charset=utf-8'); bk.msg='เริ่มดาวน์โหลด CSV แล้ว (เปิดด้วย Excel / Google Sheets ได้) · CSV ใช้ดูข้อมูลเท่านั้น นำเข้ากลับไม่ได้ ใช้ JSON สำหรับสำรอง'; }catch(e){ bk.msg='ดาวน์โหลด CSV ไม่สำเร็จ'; } render(); }
async function exportBackup(scope){
  await flush(); const b=makeBackup(scope); const text=JSON.stringify(b,null,1); const name=backupName(scope);
  const markDone=async()=>{ if(scope) return; S.meta.lastBackup=new Date().toISOString(); S.meta.answersAtBackup=countRecords(S).answers; save(); await flush(); };
  if(IN_CLAUDE){ const dl=await getDownloads();
    if(dl){ try{ await dl.save({filename:name,data:new Blob([text],{type:'application/json'})}); await markDone(); bk.msg='บันทึกไฟล์ '+name+' แล้ว'; }catch(e){ bk.msg=e&&e.code==='declined'?'ยกเลิกการบันทึกไฟล์':'บันทึกไฟล์ไม่สำเร็จ ('+((e&&e.code)||'error')+') ใช้วิธีคัดลอกข้อความด้านล่างแทน'; if(!(e&&e.code==='declined')) bk.text=text; } }
    else { bk.text=text; bk.msg='หน้าจอนี้ดาวน์โหลดไฟล์ไม่ได้ คัดลอกข้อความ JSON ด้านล่างไปเก็บเป็นไฟล์ .json แทน'; }
  } else { try{ downloadText(name,text,'application/json'); await markDone(); bk.msg='เริ่มดาวน์โหลด '+name+' แล้ว ตรวจในโฟลเดอร์ดาวน์โหลด (iPhone: แอป Files › ดาวน์โหลด)'; }catch(e){ bk.text=text; bk.msg='ดาวน์โหลดไม่สำเร็จ คัดลอกข้อความด้านล่างแทน'; } }
  render(); }
const bk={msg:'',text:'',parsed:null,mode:null,confirm:null,result:null,clearAsk:false,clearTyped:'',integ:null,preImport:null};

/* ---------- questions ---------- */
function getQ(id){ if(id.startsWith('g:')){const [,k,seed,lv]=id.split(':');return genQuestion(k,+seed,lv);} return BANKMAP[id]; }
const newSeed=()=>Math.floor(Math.random()*2147483647);
function topicKey(q){return q.s+'|'+q.t;}
function genLevel(key){ const g=GEN[key]; const st=S.topics['ana|'+g.t]; if(!st||st[0]<5) return (S.profile&&S.profile.anaStrong)?'B':'A'; const a=st[1]/st[0]; return a>=0.85&&st[0]>=8?'C':a>=0.7?'B':'A'; }
function lessonMastered(id){ const L=S.lessons[id]; if(L&&L.best>=70) return true; const st=S.ls[id]; if(st&&st[0]>=4&&st[1]/st[0]>=0.7) return true;
  const l=LMAP[id]; if(l&&l.subj==='eng'&&S.profile&&l.lv<(S.profile.engStart||1)) return true; return false; }
function lessonUnlocked(id){ const l=LMAP[id]; return !l.prereq.length||l.prereq.every(lessonMastered); }
function lessonQs(id){ return BANK.filter(q=>q.l===id).map(q=>q.id); }

function scoreStatic(id){ /* lower = higher priority */
  const sn=S.seen[id]; const t=todayStr();
  const m=S.mistakes.find(x=>x.id===id&&!x.fixed);
  if(m&&m.rev<=t) return 0+Math.random()*.1;
  if(!sn) return 1+Math.random()*.5;
  const acc=sn[1]/sn[0]; const age=dayDiff(sn[2],t);
  return 2+acc*2-Math.min(age,14)/14+Math.random()*.3;
}
function pickStatic(subj,n){
  let order=LESSONS.filter(l=>l.subj===subj).map(l=>l.id);
  let pool=BANK.filter(q=>q.s===subj&&lessonUnlocked(q.l));
  const frontier=order.filter(id=>!lessonUnlocked(id));
  for(const id of frontier){ if(pool.length>=n) break; pool=pool.concat(BANK.filter(q=>q.s===subj&&q.l===id)); }
  const rank=arr=>[...new Set(arr)].map(q=>[q.id,scoreStatic(q.id)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
  const out=rank(pool).slice(0,n);
  /* v1.5.0: ไม่เติมข้อซ้ำในชุดเดียวกัน — ถ้าไม่พอ ดึงข้ออื่นของวิชาเดียวกันที่ยังไม่อยู่ในชุด */
  if(out.length<n){ const have=new Set(out); for(const id of rank(BANK.filter(q=>q.s===subj&&!have.has(q.id)))){ if(out.length>=n) break; out.push(id); } }
  return out;
}
/* v1.5.0: ชุดตามระดับ ง่าย/กลาง/ยาก — ข้อที่ยังไม่เคยทำมาก่อน ไม่มีข้อซ้ำในชุด */
const LV_TH={A:'ง่าย',B:'กลาง',C:'ยาก'};
function lvCount(subj,lv){ return BANK.filter(q=>q.s===subj&&q.lv===lv).length; }
function lvSeen(subj,lv){ return BANK.filter(q=>q.s===subj&&q.lv===lv&&S.seen[q.id]).length; }
function pickLevel(subj,lv,n){
  const ids=BANK.filter(q=>q.s===subj&&q.lv===lv).map(q=>[q.id,scoreStatic(q.id)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]).slice(0,n);
  if(subj!=='ana') return shuffle(ids);
  const out=ids.slice(0,Math.min(ids.length,Math.ceil(n/2))); const used=new Set();
  while(out.length<n){ let k=GEN_KEYS[Math.floor(Math.random()*GEN_KEYS.length)]; if(used.size<GEN_KEYS.length&&used.has(k)) continue; used.add(k); out.push('g:'+k+':'+newSeed()+':'+lv); }
  return shuffle(out);
}
function pickAna(n){
  const stat=pickStatic('ana',Math.min(4,n));
  const w=GEN_KEYS.map(k=>{const st=S.topics['ana|'+GEN[k].t]; const acc=st&&st[0]?st[1]/st[0]:0.5; return [k,1.6-acc];});
  const tot=w.reduce((s,x)=>s+x[1],0); const out=[];
  GEN_KEYS.forEach(k=>out.push('g:'+k+':'+newSeed()+':'+genLevel(k)));
  while(out.length<n-stat.length){ let r=Math.random()*tot,k=w[0][0]; for(const [kk,ww] of w){ if((r-=ww)<=0){k=kk;break;} } out.push('g:'+k+':'+newSeed()+':'+genLevel(k)); }
  const all=out.slice(0,n-stat.length).concat(stat); return shuffle(all);
}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function ensureDaily(){ const t=todayStr(); if(S.daily&&S.daily.date===t) return;
  S.daily={date:t,ids:{ana:pickAna(DAILY.ana),eng:pickStatic('eng',DAILY.eng),law:pickStatic('law',DAILY.law)},done:{ana:null,eng:null,law:null}}; save(); }

/* ---------- recording ---------- */
function bump(obj,key,ok){ const v=obj[key]||[0,0]; v[0]++; if(ok) v[1]++; obj[key]=v; }
function record(q,choice,ms,ctx){
  const ok=choice===q.a, t=todayStr();
  const d=S.days[t]||(S.days[t]={}); const sd=d[q.s]||(d[q.s]=[0,0,0]); sd[0]++; if(ok) sd[1]++; sd[2]+=Math.min(ms,600000);
  bump(S.topics,topicKey(q),ok); bump(S.ls,q.l,ok);
  if(!q.gen){ const sn=S.seen[q.id]||[0,0,t]; sn[0]++; if(ok) sn[1]++; sn[2]=t; S.seen[q.id]=sn; }
  let m=S.mistakes.find(x=>x.id===q.id&&!x.fixed);
  if(ctx==='review'&&m){ if(ok){ m.box=(m.box||0)+1; m.after=(m.after||0)+1; const gaps=[1,3,7,14,30]; m.rev=addDays(t,gaps[Math.min(m.box,4)]); if(m.box>=3){m.fixed=true;m.fixedOn=t;} } else { m.box=0; m.rev=addDays(t,1); m.miss=(m.miss||1)+1; } }
  else if(!ok){ if(m){ m.box=0; m.rev=addDays(t,1); m.miss=(m.miss||1)+1; } else { S.mistakes.unshift({uid:'m-'+q.id+'-'+t,id:q.id,s:q.s,t:q.t,l:q.l,d:t,rev:addDays(t,1),box:0,cause:null,picked:choice,miss:1,after:0}); if(S.mistakes.length>300) S.mistakes.length=300; } }
  else if(m&&ctx!=='review'){ m.after=(m.after||0)+1; }
  return ok;
}

/* ---------- sessions ---------- */
function startSession(o){ /* o:{kind,title,ids,mode,limit,lesson} */
  S.cur={kind:o.kind,title:o.title,ids:o.ids,mode:o.mode||S.mode,i:0,ans:{},t0:Date.now(),qt0:Date.now(),limit:o.limit||0,lesson:o.lesson||null,sub:o.sub||null,skid:o.skid||null,done:false,confirm:false,ai:{}};
  if(S.cur.mode==='exam'&&!S.cur.limit) S.cur.limit=S.cur.ids.length*SEC_PER_Q;
  save(); go('quiz');
}
function answer(idx){ const c=S.cur; if(!c||c.done) return; const id=c.ids[c.i]; const q=getQ(id);
  if(c.mode==='learn'){ if(c.ans[c.i]) return; const ms=Date.now()-c.qt0; const ok=record(q,idx,ms,c.kind==='review'?'review':''); c.ans[c.i]={c:idx,ok,ms}; save(); render(); setTimeout(()=>{const e=$('#after');if(e)e.scrollIntoView({behavior:'smooth',block:'start'});},50); }
  else { const prev=c.ans[c.i]; const ms=(prev?prev.ms:0)+(Date.now()-c.qt0); c.qt0=Date.now(); c.ans[c.i]={c:idx,ms}; save(); render(); }
}
function move(n){ const c=S.cur; if(c.mode==='exam'&&c.ans[c.i]){} c.i=Math.max(0,Math.min(c.ids.length-1,n)); c.qt0=Date.now(); c.confirm=false; save(); render(); window.scrollTo(0,0); }
function nextQ(){ const c=S.cur; if(c.i<c.ids.length-1) move(c.i+1); else finish(); }
function addTwin(){ const c=S.cur; const q=getQ(c.ids[c.i]); let nid=null;
  if(q.gen){ const k=q.id.split(':')[1]; nid='g:'+k+':'+newSeed()+':'+q.lv; }
  else { const cand=BANK.filter(x=>x.l===q.l&&x.id!==q.id&&!c.ids.slice(c.i+1).includes(x.id)); const pref=cand.filter(x=>!S.seen[x.id]||S.seen[x.id][1]<S.seen[x.id][0]); const pool=pref.length?pref:cand; if(pool.length) nid=pool[Math.floor(Math.random()*pool.length)].id; }
  if(!nid){toast('บทนี้ยังไม่มีข้อคล้ายกันเพิ่ม ลองเปิดบทเรียนทบทวนก่อน');return;}
  c.ids.splice(c.i+1,0,nid); c.twin=(c.twin||0)+1; save(); move(c.i+1); toast('เพิ่มข้อคล้ายกันเป็นข้อถัดไปแล้ว'); }
function finish(){ const c=S.cur; if(!c) return;
  if(c.mode==='exam'&&!c.done){ c.ids.forEach((id,i)=>{ const a=c.ans[i]; const q=getQ(id); if(a){ a.ok=record(q,a.c,a.ms||0,c.kind==='review'?'review':''); } else { c.ans[i]={c:-1,ok:false,ms:0}; record(q,-1,0,''); } }); }
  c.done=true; c.t1=Date.now();
  const by={ana:[0,0],eng:[0,0],law:[0,0]}; c.ids.forEach((id,i)=>{const q=getQ(id);by[q.s][1]++; if(c.ans[i]&&c.ans[i].ok) by[q.s][0]++;});
  c.by=by;
  if(c.kind==='mock'||c.kind==='mini') S.mocks.push({uid:'k-'+todayStr()+'-'+uid(),d:todayStr(),kind:c.kind,ana:by.ana,eng:by.eng,law:by.law,sec:Math.round((c.t1-c.t0)/1000)});
  if(c.kind==='daily'&&S.daily&&c.sub) S.daily.done[c.sub]=[by[c.sub][0],by[c.sub][1]];
  if(c.kind==='lesson'&&c.lesson){ const tot=c.ids.length, ok=Object.values(c.ans).filter(a=>a.ok).length; const L=S.lessons[c.lesson]||(S.lessons[c.lesson]={}); L.best=Math.max(L.best||0,pct(ok,tot)); L.last=todayStr(); }
  Tube.onSessionDone(c);
  Skill.onSessionDone(c);
  if(c.kind==='diag'){ S.diag={d:todayStr(),ana:pct(by.ana[0],by.ana[1]),eng:pct(by.eng[0],by.eng[1]),law:pct(by.law[0],by.law[1])}; }
  save(); go('result');
}
let tick=null;
function startTick(){ clearInterval(tick); tick=setInterval(()=>{ const c=S.cur; if(!c||c.done||view!=='quiz'){return;} const el=$('#timer'); if(!el) return;
  if(c.mode==='exam'){ const left=c.limit-(Date.now()-c.t0)/1000; el.textContent='เหลือ '+fmtT(left); el.classList.toggle('low',left<300); if(left<=0){ toast('หมดเวลา ระบบส่งคำตอบให้อัตโนมัติ'); finish(); } }
  else { el.textContent=fmtT((Date.now()-c.qt0)/1000); } },1000); }

/* ---------- AI tutor (optional) ---------- */
let sampleFn=null; (async()=>{ try{ if(window.claude&&claude.use){ sampleFn=await claude.use('sample'); if(view==='quiz'||view==='lesson') render(); } }catch(e){} })();
async function askAI(prompt,targetId,store){
  const el=document.getElementById(targetId); if(!sampleFn){ if(el) el.textContent='ครู AI ใช้ไม่ได้ในหน้าจอนี้ ใช้คำอธิบายในบทเรียนแทนได้'; return; }
  if(el){ el.hidden=false; el.textContent='ครูกำลังเรียบเรียงคำอธิบาย…'; }
  try{ const res=await sampleFn(prompt,{modelTier:'default',onText:({text})=>{ if(el) el.textContent=text; }}); if(el) el.textContent=res.text; if(store) store(res.text); }
  catch(e){ if(el) el.textContent=e&&e.code==='not_granted'?'ยังไม่ได้อนุญาตให้ใช้ครู AI':e&&e.code==='rate_limited'?'ใช้ครู AI ถี่เกินไป รอสักครู่แล้วลองใหม่':'ครู AI ตอบไม่ได้ตอนนี้ ลองใหม่ภายหลัง'; }
}
function aiPromptFor(q,picked){
  const ex=q.x; const L=LMAP[q.l];
  return 'คุณเป็นครูสอนเตรียมสอบ ก.พ. ภาค ก แบบตัวต่อตัว ผู้เรียนพื้นฐานน้อยมาก ตอบเป็นภาษาไทยที่เข้าใจง่าย\n'+
  'ผู้เรียนตอบข้อนี้ผิดและยังไม่เข้าใจคำอธิบายเดิม ให้สอนใหม่ "ด้วยวิธีอื่น" เช่น เปรียบเทียบกับชีวิตจริง หรือแตกเป็นขั้นที่เล็กกว่าเดิม ห้ามข้ามขั้นตอน ห้ามใช้คำว่า "ง่าย ๆ" หรือ "ชัดเจนอยู่แล้ว"\n'+
  (q.s==='law'?'ข้อสำคัญ: อ้างอิงได้เฉพาะกฎหมายและมาตราที่ให้ไว้ด้านล่างเท่านั้น ห้ามอ้างมาตราอื่น ถ้าไม่แน่ใจรายละเอียดตัวบท ให้บอกว่าควรตรวจตัวบทจริง\n':'')+
  (q.s==='eng'?'แปลประโยคภาษาอังกฤษทุกประโยคเป็นไทย ให้คำอ่านภาษาไทยของคำสำคัญ และอธิบายหน้าที่ของคำในประโยค\n':'')+
  'โครงสร้างคำตอบ: 1) พื้นฐานที่ต้องเข้าใจก่อน 2) ทำไมตัวเลือกที่ผู้เรียนเลือกจึงผิด 3) หลักที่ถูกต้อง 4) วิธีทำทีละขั้น 5) วิธีไม่ให้ผิดซ้ำ 6) โจทย์คล้ายกัน 1 ข้อ พร้อมเฉลยสั้น\nความยาวไม่เกิน 350 คำ ใช้ข้อความธรรมดา ไม่ใช้ตาราง\n\n'+
  'หัวข้อ: '+q.t+(L?' (บทเรียน: '+L.title+')':'')+'\nโจทย์: '+q.q+'\n'+(q.tbl?'ตาราง: '+q.tbl.rows.map(r=>r.join(' = ')).join(', ')+'\n':'')+
  'ตัวเลือก: '+q.ch.map((c,i)=>LET[i]+'. '+c).join(' | ')+'\nคำตอบที่ถูก: '+LET[q.a]+'. '+q.ch[q.a]+'\nผู้เรียนเลือก: '+(picked>=0?LET[picked]+'. '+q.ch[picked]:'ไม่ได้ตอบ')+'\n'+
  (q.ref?'กฎหมายอ้างอิง: '+q.ref[0]+' '+q.ref[1]+'\n':'')+'เฉลยเดิม (ถูกต้อง ใช้เป็นข้อเท็จจริง): '+(ex.c||[]).join(' / ')+' | สรุป: '+ex.h;
}

/* ---------- rendering helpers ---------- */
const br=s=>esc(s).replace(/\n/g,'<br>');
function subjPill(s){return '<span class="pill '+s+'">'+SUBJ[s]+'</span>';}
function refBadge(ref){ if(!ref) return ''; return '<div class="note ref small"><b>แหล่งอ้างอิง:</b> '+esc(ref[0])+' · '+esc(ref[1])+' '+(ref[2]==='ok'?'<span class="pill ok">ตรวจหลักการแล้ว</span>':'<span class="pill warn">ควรเปิดตัวบทยืนยัน</span>')+'<br><span class="muted">ข้อความในเฉลยเป็นการสรุปให้เข้าใจง่าย ไม่ใช่ถ้อยคำตัวบทคำต่อคำ ก่อนสอบให้ตรวจขอบเขตกฎหมายตามประกาศรับสมัครรอบที่สมัครจริง</span></div>'; }
function explainHTML(q,picked){
  const x=q.x; const lawStep=q.s==='law';
  const sec=(k,h,b)=>'<div class="exs"><div class="k">'+k+'</div><div class="b"><h4>'+h+'</h4>'+b+'</div></div>';
  const eItems=(x.e||[]).map((t,i)=>'<li'+(i===picked&&i!==q.a?' class="picked"':'')+'><b>'+LET[i]+'.</b> '+esc(q.gen?t:(()=>{const u=t.replace(/^[✓✗]\s*/,'');return u.toLowerCase().startsWith(q.ch[i].slice(0,5).toLowerCase())?u:q.ch[i]+' — '+u;})())+(i===q.a?' <span class="pill ok">ถูก</span>':'')+(i===picked&&i!==q.a?' <span class="pill bad">คุณเลือก</span>':'')+'</li>').join('');
  return '<div class="ex">'+
   sec('A','วิเคราะห์โจทย์',br(x.a))+
   sec('B',lawStep?'INPUT · LAW':'INPUT',br(x.b))+
   sec('C',lawStep?'STEP-BY-STEP · PRINCIPLE → ANALYSIS':'STEP-BY-STEP','<ol>'+(x.c||[]).map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>')+
   sec('D','ANSWER','<b>'+esc(LET[q.a]+'. '+q.ch[q.a])+'</b><br>'+br(x.d))+
   sec('E','วิเคราะห์ตัวเลือก','<ul>'+eItems+'</ul>')+
   sec('F','EXAM TRICK',br(x.f))+
   sec('G','COMMON MISTAKES',br(x.g))+
   sec('H','REMEMBER',br(x.h))+
   (q.ref?refBadge(q.ref):'')+'</div>';
}
function basicsHTML(q){ const L=LMAP[q.l]; if(!L) return '';
  let core=L.subj==='law'?(L.about+'\n\nหลักสำคัญ: '+(L.principles||[]).join(' / ')):L.subj==='ana'?(L.what+'\n\n'+(L.steps||[]).map((s,i)=>(i+1)+') '+s).join('\n')):(L.what+'\n\nโครงสร้าง:\n'+L.structure);
  return '<div class="note basic"><b>ครูขอปูพื้นก่อน · '+esc(L.title)+'</b>\n'+esc(core)+'\n\n<button class="btn ghost small" data-act="lesson" data-id="'+L.id+'">เปิดบทเรียนเต็ม</button></div>';
}
function wrongSummary(q,picked){ const x=q.x; const L=LMAP[q.l];
  const why=picked>=0&&x.e&&x.e[picked]?x.e[picked].replace(/^[✓✗]\s*/,''):'ไม่ได้เลือกคำตอบ';
  return '<div class="card" style="border-color:var(--bad)"><h3>สรุปสิ่งที่ต้องแก้ ข้อนี้</h3><ol class="small" style="margin:0;padding-left:1.2em">'+
  '<li><b>ต้องเข้าใจอะไรก่อน:</b> '+esc(L?L.title+' — '+(L.what||L.about||''):q.t)+'</li>'+
  '<li><b>ทำไมคำตอบที่เลือกจึงผิด:</b> '+esc(why)+'</li>'+
  '<li><b>หลักที่ถูกต้อง:</b> '+br(x.h)+'</li>'+
  '<li><b>วิธีทำที่ถูก:</b> ดูขั้น C ด้านล่างทีละบรรทัด</li>'+
  '<li><b>วิธีไม่ให้ผิดซ้ำ:</b> '+br(x.g)+' · '+br(x.f)+'</li>'+
  '<li><b>ฝึกซ้ำ:</b> กด "ลองข้อคล้ายกัน" ระบบจะนัดทบทวนข้อนี้พรุ่งนี้ให้อัตโนมัติ</li></ol></div>'; }

/* ---------- views ---------- */
let view='home', viewArg=null;
const HASH_VIEWS=['home','learn','practice','review','plan','yt','skill','backup','search','settings','help'];
const NAV=[['home','วันนี้','M3 12l9-8 9 8M5 10v10h14V10'],['learn','บทเรียน','M4 5h7v15H4zM13 5h7v15h-7z'],['practice','ทำข้อสอบ','M5 4h14v16H5zM8 8h8M8 12h8M8 16h5'],['review','ทบทวน','M4 12a8 8 0 1 0 3-6.3M4 4v5h5'],['yt','คลิป','M3 6h18v12H3zM10 9.5v5l4.5-2.5z'],['plan','แผน','M4 6h16M4 12h16M4 18h10']];
function go(v,arg){ view=v; viewArg=arg==null?null:arg; try{ if(HASH_VIEWS.includes(v)) history.replaceState(null,'','#'+v); }catch(e){} render(); window.scrollTo(0,0); }
function renderNav(){ $('#nav').innerHTML=NAV.map(([k,l,p])=>'<button data-nav="'+k+'" '+(view===k||(k==='learn'&&['lesson','skill','skl'].includes(view))||(k==='practice'&&(view==='quiz'||view==='result'))||(k==='review'&&view==='cards')||(k==='yt'&&view==='ytv')||(k==='plan'&&['backup','settings','help'].includes(view))?'aria-current="page"':'')+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+p+'"/></svg>'+l+'</button>').join(''); }
function render(){
  const left=dayDiff(todayStr(),EXAM_START); $('#cdDays').textContent=left>0?left:(left>-3?'วันสอบ':'—');
  renderNav(); document.querySelectorAll('.hbtn').forEach(b=>b.setAttribute('aria-current',b.dataset.nav===view?'page':'false')); const app=$('#app');
  if(!S.profile&&!['quiz','result','backup','settings','help'].includes(view)){ app.innerHTML=vOnboard(); paintSave(); return; }
  const V={search:vSearch,settings:vSettings,help:vHelp,backup:vBackup,home:vHome,learn:vLearn,lesson:vLesson,practice:vPractice,quiz:vQuiz,result:vResult,review:vReview,cards:vCards,plan:vPlan,yt:Tube.view,ytv:Tube.video,skill:Skill.view,skl:Skill.loop}[view]||vHome;
  app.innerHTML=V(); paintSync(); paintSave(); if(view==='settings') paintQuota(); if(view==='quiz') startTick(); Tube.afterRender();
}

/* onboarding */
let ob={eng:null,law:null,hours:null};
function vOnboard(){
  const Q=[['eng','1. ภาษาอังกฤษตอนนี้อยู่ระดับไหน?',['พื้นฐานน้อยมาก อ่านประโยคยังไม่ค่อยเข้าใจ','รู้ศัพท์บ้าง แต่ Grammar อ่อน','พออ่านได้ แต่ทำข้อสอบไม่ค่อยได้']],
           ['law','2. ความรู้กฎหมาย ก.พ. ตอนนี้เป็นอย่างไร?',['ยังไม่เคยเรียนจริงจัง','เคยอ่านบ้าง แต่จำมาตราไม่ได้','เข้าใจพื้นฐาน แต่ทำโจทย์ผิดบ่อย']],
           ['hours','3. เวลาเรียนต่อวันที่ตั้งใจทำได้',['2 ชั่วโมง','3 ชั่วโมง','4 ชั่วโมง','5 ชั่วโมงขึ้นไป']]];
  return '<div class="card"><span class="pill">ประเมินพื้นฐานก่อนเริ่มเรียน</span><h1>เริ่มจากรู้ว่าเราอ่อนตรงไหนจริง ๆ</h1><p class="muted">ตอบ 3 ข้อนี้ ครูจะวางหลักสูตรอังกฤษและกฎหมายให้เริ่มจากจุดที่เหมาะกับคุณ แล้วต่อด้วยแบบวัดพื้นฐาน 12 ข้อ (ไม่บังคับ)</p></div>'+
  Q.map(([k,t,opts])=>'<div class="card"><h3>'+t+'</h3><div class="opts">'+opts.map((o,i)=>'<button class="opt" data-ob="'+k+'" data-v="'+i+'" aria-pressed="'+(ob[k]===i)+'"><span class="bub">'+LET[i]+'</span><span class="ot">'+o+'</span></button>').join('')+'</div></div>').join('')+
  '<button class="btn pri block" data-act="obsave" '+(ob.eng==null||ob.law==null||ob.hours==null?'disabled':'')+'>ส่งข้อมูลเพื่อวางหลักสูตร</button>';
}
function saveProfile(){ const hours=[2,3,4,5][ob.hours];
  S.profile={eng:ob.eng,law:ob.law,hours,engStart:ob.eng===2?2:1,date:todayStr()}; save(); go('home'); }
function diagIds(){ return ['e01','e04','e08','e13','e17','e21','l01','l05','l12','l15','l21','a03'].concat(['g:discount:'+newSeed()+':A','g:arith:'+newSeed()+':A']); }

/* home */
function totals(){ let n=0,c=0,ms=0; const by={ana:[0,0,0],eng:[0,0,0],law:[0,0,0]}; for(const d of Object.values(S.days)) for(const s of ['ana','eng','law']) if(d[s]){by[s][0]+=d[s][0];by[s][1]+=d[s][1];by[s][2]+=d[s][2];n+=d[s][0];c+=d[s][1];ms+=d[s][2];} return {n,c,ms,by}; }
function phaseNow(t){ return PHASES.find(p=>t>=p.from&&t<=p.to)||(t<PHASES[0].from?PHASES[0]:PHASES[PHASES.length-1]); }
function dayCount(t){ const d=S.days[t]||{}; let n=0,c=0; for(const s in d){n+=d[s][0];c+=d[s][1];} return [n,c]; }
function vHome(){
  ensureDaily(); const t=todayStr(); const ph=phaseNow(t); const [dn,dc]=dayCount(t); const T=totals();
  const due=S.mistakes.filter(m=>!m.fixed&&m.rev<=t).length;
  const p=S.profile; const h=p.hours;
  const secs=['ana','eng','law'].map(s=>{ const done=S.daily.done[s]; const live=S.cur&&!S.cur.done&&S.cur.kind==='daily'&&S.cur.sub===s;
    return '<div class="li"><span class="dot '+(done?'ok':live?'half':'')+'"></span><div class="t"><b>'+SUBJ_LONG[s]+' · '+DAILY[s]+' ข้อ</b><span>'+(done?'เสร็จแล้ว ได้ '+done[0]+'/'+done[1]+' ('+pct(done[0],done[1])+'%)':live?'ทำค้างไว้ ข้อ '+(S.cur.i+1)+'/'+S.cur.ids.length:{ana:'จับเวลาและเขียนวิธีคิด',eng:'Vocabulary · Grammar · Reading',law:'อ่านหลักกฎหมายและจำแนกสถานการณ์'}[s])+'</span></div><button class="btn '+(done?'ghost':'pri')+'" data-act="daily" data-s="'+s+'">'+(done?'ทำซ้ำ':live?'ทำต่อ':'เริ่ม')+'</button></div>'; }).join('');
  const weak=weakTopics(3);
  return backupBanner()+'<div class="card"><div class="row"><h2 style="flex:1">ฝึกประจำวัน · '+thDate(t)+'</h2>'+modeSeg()+'</div>'+
   '<p class="small muted" style="margin:0">ช่วงนี้: <b>'+esc(ph.name)+'</b> · เป้า '+ph.q+' ข้อ/วัน · '+esc(ph.focus)+'</p>'+
   '<div class="list">'+secs+'</div>'+
   '<div class="li"><span class="dot '+(due?'half':'ok')+'"></span><div class="t"><b>ตรวจและทบทวนข้อผิด</b><span>'+(due?'ถึงนัดทบทวน '+due+' ข้อ — สำคัญมาก อย่าข้ามขั้นตอนนี้':'วันนี้ไม่มีข้อที่ถึงนัด')+'</span></div><button class="btn" data-act="review" '+(due?'':'disabled')+'>ทบทวน</button></div>'+
   '<p class="small muted" style="margin:0">เวลาเรียน '+h+' ชม./วัน → อังกฤษ '+fmtH(h*.375)+' · กฎหมาย '+fmtH(h*.375)+' · คิดวิเคราะห์ '+fmtH(h*.25)+'</p></div>'+
   '<div class="grid3"><div class="stat"><b>'+dn+'<small class="muted" style="font-size:.8rem"> / '+(ph.q||60)+'</small></b><span>ข้อวันนี้</span></div><div class="stat"><b>'+(dn?pct(dc,dn)+'%':'—')+'</b><span>แม่นยำวันนี้</span></div><div class="stat"><b>'+T.n.toLocaleString()+'</b><span>สะสม (เป้า 5,000–6,000)</span></div></div>'+
   dashCard(T)+
   (weak.length?'<div class="card"><h3>หัวข้อที่อ่อนที่สุดตอนนี้</h3><div class="list">'+weak.map(w=>'<div class="li"><span class="pill '+w.s+'">'+SUBJ[w.s]+'</span><div class="t"><b>'+esc(w.t)+'</b><span>ถูก '+w.c+'/'+w.n+' ข้อ</span></div><span class="num">'+w.p+'%</span></div>').join('')+'</div></div>':'')+
   Skill.homeCard()+recCard()+(S.yt.videos.length?Tube.planCard():'')+
   '<p class="sync" id="syncTxt"></p>';
}
const fmtH=h=>{const m=Math.round(h*60);return (m>=60?Math.floor(m/60)+' ชม. ':'')+(m%60?m%60+' นาที':'');};
function modeSeg(){ return '<div class="seg" role="group" aria-label="โหมด"><button data-mode="learn" aria-pressed="'+(S.mode==='learn')+'">Learning</button><button data-mode="exam" aria-pressed="'+(S.mode==='exam')+'">Exam</button></div>'; }
function weakTopics(n){ return Object.entries(S.topics).filter(([k,v])=>v[0]>=3).map(([k,v])=>{const [s,t]=k.split('|');return {s,t,n:v[0],c:v[1],p:pct(v[1],v[0])};}).sort((a,b)=>a.p-b.p||b.n-a.n).slice(0,n); }
function recCard(){ /* next lessons */
  const recs=[]; for(const s of ['eng','law']){ const l=LESSONS.find(l=>l.subj===s&&!lessonMastered(l.id)); if(l) recs.push(l); }
  if(!recs.length) return '';
  return '<div class="card"><h3>บทเรียนที่ครูแนะนำต่อไป</h3><div class="list">'+recs.map(l=>'<button class="li" data-act="lesson" data-id="'+l.id+'"><span class="pill '+l.subj+'">'+SUBJ[l.subj]+'</span><div class="t"><b>'+esc(l.title)+'</b><span>'+esc(l.th)+'</span></div><span class="muted">›</span></button>').join('')+'</div></div>';
}
function dashCard(T){
  const t=todayStr(); const days=[]; for(let i=6;i>=0;i--) days.push(addDays(t,-i));
  const vals=days.map(d=>dayCount(d)); const mx=Math.max(60,...vals.map(v=>v[0]));
  const W=320,H=130,pl=26,pb=22,bw=(W-pl-8)/7;
  let svg='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="จำนวนข้อ 7 วันล่าสุด">';
  [0,.5,1].forEach(f=>{const y=H-pb-(H-pb-10)*f; svg+='<line x1="'+pl+'" x2="'+W+'" y1="'+y+'" y2="'+y+'" stroke="var(--line)" stroke-width="1"/><text x="'+(pl-4)+'" y="'+(y+3)+'" font-size="9" text-anchor="end" fill="var(--ink2)">'+Math.round(mx*f)+'</text>';});
  vals.forEach((v,i)=>{ const x=pl+i*bw+4, h=(H-pb-10)*v[0]/mx, y=H-pb-h; svg+='<rect x="'+x+'" y="'+y+'" width="'+(bw-8)+'" height="'+Math.max(h,0)+'" rx="3" fill="'+(i===6?'var(--accent)':'color-mix(in srgb,var(--accent) 45%,transparent)')+'"/>';
    if(v[0]) svg+='<text x="'+(x+(bw-8)/2)+'" y="'+(y-3)+'" font-size="9" text-anchor="middle" fill="var(--ink)">'+pct(v[1],v[0])+'%</text>';
    svg+='<text x="'+(x+(bw-8)/2)+'" y="'+(H-6)+'" font-size="9" text-anchor="middle" fill="var(--ink2)">'+thDay(days[i])+'</text>'; });
  svg+='</svg>';
  const wk=days.reduce((a,d)=>{const v=dayCount(d);a[0]+=v[0];a[1]+=v[1];return a;},[0,0]);
  const prev=[]; for(let i=13;i>=7;i--) prev.push(addDays(t,-i)); const pw=prev.reduce((a,d)=>{const v=dayCount(d);a[0]+=v[0];a[1]+=v[1];return a;},[0,0]);
  const rows=['ana','eng','law'].map(s=>{const b=T.by[s]; const p=pct(b[1],b[0]); return '<div class="subjrow"><span>'+SUBJ[s]+'</span><div class="bar"><i style="width:'+p+'%;background:var(--'+s+')"></i><span class="tgt" style="left:'+TARGETS[s]+'%"></span></div><span class="num">'+(b[0]?p+'%':'—')+'</span></div><div class="small muted" style="margin:-6px 0 0 8.2em">'+b[0]+' ข้อ · ถูก '+b[1]+' · ผิด '+(b[0]-b[1])+' · '+(b[0]?Math.round(b[2]/b[0]/1000)+' วินาที/ข้อ':'')+' · เป้า '+TARGETS[s]+(s==='eng'?'–80':s==='law'?'–85':'')+'%</div>';}).join('');
  return '<div class="card"><div class="row"><h3 style="flex:1">ความคืบหน้า</h3><span class="small muted">สัปดาห์นี้ '+wk[0]+' ข้อ '+(wk[0]?'· '+pct(wk[1],wk[0])+'%':'')+(pw[0]?' (สัปดาห์ก่อน '+pct(pw[1],pw[0])+'%)':'')+'</span></div>'+svg+
   '<div class="grid3"><div class="stat"><b>'+(T.n?pct(T.c,T.n)+'%':'—')+'</b><span>แม่นยำรวม</span></div><div class="stat"><b>'+(T.n?Math.round(T.ms/T.n/1000)+'s':'—')+'</b><span>เวลาเฉลี่ย/ข้อ</span></div><div class="stat"><b>'+S.mocks.filter(m=>m.kind==='mock').length+'<small class="muted" style="font-size:.8rem"> / 10–15</small></b><span>Mock Exam</span></div></div>'+
   rows+'<p class="small muted" style="margin:0">เส้นสีทอง = เป้าหมายส่วนตัว วัดความพร้อมจาก Mock ชุดใหม่ที่จับเวลา ไม่ใช่จากจำนวนข้อ</p></div>';
}

/* learn */
function vLearn(){
  const sec=(s,title,note)=>{ const ls=LESSONS.filter(l=>l.subj===s); return '<div class="card"><div class="row"><span class="pill '+s+'">'+SUBJ[s]+'</span><h3 style="flex:1">'+title+'</h3></div>'+(note?'<p class="small muted" style="margin:0">'+note+'</p>':'')+'<div class="list">'+ls.map(l=>{ const m=lessonMastered(l.id), u=lessonUnlocked(l.id), L=S.lessons[l.id]; const st=S.ls[l.id];
    return '<button class="li" data-act="lesson" data-id="'+l.id+'"><span class="dot '+(m?'ok':st?'half':'')+'"></span><div class="t"><b>'+(l.lv?'ระดับ '+l.lv+' · ':'')+esc(l.title)+'</b><span>'+esc(l.th)+(L&&L.best!=null?' · แบบฝึกดีที่สุด '+L.best+'%':'')+(st?' · ฝึกแล้ว '+st[0]+' ข้อ ('+pct(st[1],st[0])+'%)':'')+(!u?' · ควรผ่านบทก่อนหน้าก่อน':'')+'</span></div><span class="muted">›</span></button>'; }).join('')+'</div></div>'; };
  const p=S.profile;
  const engNote=['เริ่มจากศูนย์: ทำระดับ 1 ทีละบท ผ่านแบบฝึก 70% แล้วค่อยไปบทถัดไป','รู้ศัพท์บ้าง: ทบทวนระดับ 1 เร็ว ๆ แล้วเน้น Grammar ระดับ 2','พออ่านได้: ระดับ 1 นับว่าผ่าน เริ่มที่ Grammar และ Reading จับเวลา'][p.eng];
  const lawNote=['ยังไม่เคยเรียน: อ่านบทกฎหมายตามลำดับ เริ่มจากรัฐธรรมนูญ → ระเบียบบริหารฯ','จำมาตราไม่ได้: ใช้ Flashcards กฎหมายทุกวัน และอ่านส่วน "จุดหลอก" ของแต่ละบท','ทำโจทย์ผิดบ่อย: เน้นโจทย์สถานการณ์ และบันทึกสาเหตุทุกข้อที่ผิด'][p.law];
  return '<button class="card li" data-nav="skill" style="text-align:left"><div class="t"><b>ฝึกทักษะการเรียน (Learning Loop)</b><span>เรียน → ทวนจำ → อธิบาย → ฝึก → จำลองสอบ → สะท้อนผล · ถึงนัดทวนจำ '+S.sk.loops.filter(L=>L.next&&L.next<=todayStr()).length+' หัวข้อ</span></div><span class="muted">›</span></button>'+
   '<div class="card"><h2>บทเรียนจากศูนย์</h2><p class="small muted" style="margin:0">จุดเขียว = ผ่านแล้ว (แบบฝึก ≥ 70%) · จุดทอง = เริ่มฝึกแล้ว · ระบบจัดข้อสอบรายวันจากบทที่ปลดล็อกแล้วก่อน</p>'+(S.diag?'<p class="small" style="margin:0">ผลวัดพื้นฐาน ('+thDate(S.diag.d)+'): อังกฤษ '+S.diag.eng+'% · กฎหมาย '+S.diag.law+'% · คิดวิเคราะห์ '+S.diag.ana+'%</p>':'<button class="btn" data-act="diag">ทำแบบวัดพื้นฐาน 14 ข้อ</button>')+'</div>'+
   sec('eng','ภาษาอังกฤษ ระดับ 1–5',engNote)+sec('law','กฎหมายและจริยธรรม',lawNote)+sec('ana','คิดวิเคราะห์ (รักษาคะแนน)','')+
   '<div class="card small muted"><b>ขอบเขตที่มีในตอนนี้</b><p style="margin:0">ครอบคลุมหัวข้อที่ออกบ่อยและตรวจเฉลยแล้ว ตอนนี้มี Future, Past Continuous, Modals, Comparison, Relative Clauses, Question Tags, Reported Speech และ Phrasal Verbs แล้ว ที่ยังไม่มีคือ Parallel Structure, Idioms และมิติสัมพันธ์ ขอให้ครูเพิ่มทีละหัวข้อได้ ครูจะเพิ่มเฉพาะเนื้อหาที่ตรวจได้</p></div>';
}
function vLesson(){
  const l=LMAP[viewArg]; if(!l) return vLearn();
  const step=(n,h,b)=>'<div class="lstep"><span class="n">'+n+'</span><div class="b"><h3>'+h+'</h3>'+b+'</div></div>';
  const pre=l.prereq.filter(p=>!lessonMastered(p)).map(p=>LMAP[p]);
  let body='';
  if(l.subj==='eng'){
    const exs=l.examples.map(e=>'<div style="padding:8px 0"><div class="ex-en">'+esc(e.en)+'</div><div class="small"><b>คำอ่าน:</b> '+esc(e.read)+'</div><div class="small"><b>คำแปล:</b> '+esc(e.th)+'</div><div class="tblw"><table><tr><th>คำ</th><th>หน้าที่</th><th>ความหมาย</th></tr>'+e.words.map(w=>'<tr><td><b>'+esc(w[0])+'</b></td><td>'+esc(w[1])+'</td><td>'+esc(w[2])+'</td></tr>').join('')+'</table></div></div>').join('');
    body=step(1,'คืออะไร',br(l.what))+step(2,'ใช้ทำอะไร / ทำไมสำคัญ',br(l.why))+step(3,'ใช้เมื่อไร',br(l.when))+step(4,'หลักการและโครงสร้าง',br(l.structure))+step(5,'สูตรจำ','<b>'+br(l.formula)+'</b>')+
      step('6–9','ตัวอย่าง · คำอ่าน · คำแปล · วิเคราะห์ทีละคำ',exs)+step(10,'ตัวอย่างเพิ่มเติม','<ul style="margin:0;padding-left:1.1em">'+l.more.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul>')+
      step(11,'ข้อผิดพลาดที่พบบ่อย','<ul style="margin:0;padding-left:1.1em">'+l.mistakes.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul>')+step(12,'เทคนิคจำและเทคนิคสอบ','<b>จำ:</b> '+br(l.memory)+'<br><b>สอบ:</b> '+br(l.tip))+
      step('13–14','แบบฝึกหัด + เฉลยละเอียดทุกตัวเลือก','<p class="small muted" style="margin:0">'+lessonQs(l.id).length+' ข้อ ทำในโหมด Learning เฉลยแบบ A–H ทันทีหลังตอบ</p>');
  } else if(l.subj==='law'){
    body=step(1,'กฎหมายฉบับนี้เกี่ยวกับอะไร',br(l.about))+step(2,'มีไว้เพื่ออะไร',br(l.purpose))+step(3,'หลักการสำคัญ','<ul style="margin:0;padding-left:1.1em">'+l.principles.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul>')+
      step(4,'มาตราที่ต้องจำ (LAW → SECTION → MEANING)','<div class="tblw"><table><tr><th>มาตรา</th><th>สาระสำคัญ (สรุปเพื่อเข้าใจ)</th><th></th></tr>'+l.sections.map(s=>'<tr><td><b>'+esc(s[0])+'</b></td><td>'+esc(s[1])+'</td><td>'+(s[2]==='ok'?'<span class="pill ok">ตรวจแล้ว</span>':'<span class="pill warn">ควรเปิดตัวบท</span>')+'</td></tr>').join('')+'</table></div>')+
      step(5,'ผู้มีอำนาจ / ผู้รับผิดชอบ (AUTHORITY)',br(l.authority))+step(6,'ขั้นตอนดำเนินการ (PROCEDURE)',br(l.procedure))+step(7,'ระยะเวลาตามกฎหมาย',br(l.timeline))+step(8,'ข้อยกเว้น',br(l.exceptions))+
      step(9,'ตัวอย่างสถานการณ์จริง (EXAMPLE)',br(l.scenario))+step(10,'จุดหลอกที่ต้องระวัง (EXAM TRAP)','<ul style="margin:0;padding-left:1.1em">'+l.traps.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul>')+step(11,'เปรียบเทียบมาตราที่คล้ายกัน',br(l.compare))+
      step(12,'ข้อสอบจำลองพร้อมเฉลย (PRACTICE)','<p class="small muted" style="margin:0">'+lessonQs(l.id).length+' ข้อ</p>')+
      '<div class="note ref small">ตารางมาตราเป็น "สรุปความ" เพื่อให้เข้าใจ ไม่ใช่ตัวบทคำต่อคำ ป้าย "ควรเปิดตัวบท" คือจุดที่ครูมั่นใจในหลักการ แต่ยังไม่ยืนยันเลขมาตรา/ถ้อยคำ ให้ตรวจจากราชกิจจานุเบกษาหรือเว็บไซต์สำนักงานคณะกรรมการกฤษฎีกาก่อนท่องจำ และตรวจขอบเขตวิชาตามประกาศรับสมัครรอบที่สมัคร</div>';
  } else {
    body=step(1,'คืออะไร',br(l.what))+step(2,'หลักคิดทีละขั้น','<ol style="margin:0;padding-left:1.2em">'+l.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>')+step(3,'ตัวอย่าง',br(l.example))+step(4,'เทคนิคทำเร็ว',br(l.tip))+step(5,'จุดที่มักผิด',br(l.mistakes));
  }
  return '<button class="btn ghost" data-nav="learn" style="align-self:flex-start">‹ บทเรียนทั้งหมด</button>'+
   '<div class="card lesson"><div class="row"><span class="pill '+l.subj+'">'+SUBJ[l.subj]+'</span>'+(l.lv?'<span class="pill">ระดับ '+l.lv+'</span>':'')+'</div><h1>'+esc(l.title)+'</h1><p class="muted" style="margin:0">'+esc(l.th)+'</p>'+
   (pre.length?'<div class="note basic small">ครูแนะนำให้ผ่านบทนี้ก่อน: '+pre.map(p=>'<button class="btn ghost small" data-act="lesson" data-id="'+p.id+'">'+esc(p.title)+'</button>').join(' ')+'</div>':'')+
   body+'<button class="btn pri block" data-act="lessonq" data-id="'+l.id+'">ทำแบบฝึกหัดท้ายบท</button></div>'+
   Skill.lessonCard(l.id)+Tube.lessonCard(l.id)+(sampleFn?'<div class="card"><h3>ถามครู AI เรื่องบทนี้</h3><p class="small muted" style="margin:0">ถามส่วนที่ยังไม่เข้าใจ ครูจะอธิบายด้วยภาษาง่าย ๆ คำตอบจาก AI ใช้ประกอบการเรียน ตรวจกับบทเรียนเสมอ'+(l.subj==='law'?' และจะไม่อ้างมาตรานอกตารางด้านบน':'')+'</p><textarea id="askBox" rows="2" placeholder="เช่น ทำไม does ต้องตามด้วยกริยาไม่เติม s"></textarea><button class="btn" data-act="asklesson" data-id="'+l.id+'">ถามครู</button><div class="note ai" id="askOut" hidden></div></div>':'');
}
function lessonSession(id){ const l=LMAP[id]; let ids;
  if(LESSON_GEN[id]){ ids=[]; for(let i=0;i<8;i++){ const k=LESSON_GEN[id][i%LESSON_GEN[id].length]; ids.push('g:'+k+':'+newSeed()+':'+(i<3?'A':i<6?'B':'C')); } }
  else ids=shuffle(lessonQs(id));
  if(!ids.length){toast('บทนี้ยังไม่มีแบบฝึก');return;}
  S.lessons[id]=S.lessons[id]||{}; S.lessons[id].read=todayStr();
  startSession({kind:'lesson',title:'แบบฝึก: '+l.title,ids,mode:'learn',lesson:id}); }

/* practice */
function vPractice(){
  const t=todayStr(); ensureDaily(); const c=S.cur;
  const resume=c&&!c.done?'<div class="card" style="border-color:var(--pencil)"><h3>ทำค้างไว้: '+esc(c.title)+'</h3><p class="small muted" style="margin:0">ข้อ '+(c.i+1)+'/'+c.ids.length+' · '+(c.mode==='exam'?'Exam Mode':'Learning Mode')+'</p><button class="btn pri" data-nav="quiz">ทำต่อ</button></div>':'';
  const mocks=S.mocks.slice(-5).reverse();
  return resume+'<div class="card"><div class="row"><h2 style="flex:1">ทำข้อสอบ</h2>'+modeSeg()+'</div><p class="small muted" style="margin:0"><b>Learning</b> เฉลยละเอียดทันทีหลังตอบแต่ละข้อ · <b>Exam</b> จำลองสอบจริง จับเวลาถอยหลัง ไม่แสดงเฉลยจนกว่าจะส่ง</p>'+
   '<div class="list">'+['ana','eng','law'].map(s=>'<button class="li" data-act="daily" data-s="'+s+'"><span class="pill '+s+'">'+DAILY[s]+' ข้อ</span><div class="t"><b>ชุดวันนี้: '+SUBJ_LONG[s]+'</b><span>'+(S.daily.done[s]?'ทำแล้ว '+S.daily.done[s][0]+'/'+S.daily.done[s][1]:'ยังไม่ได้ทำ')+'</span></div><span class="muted">›</span></button>').join('')+
   '<button class="li" data-act="all60"><span class="pill">60 ข้อ</span><div class="t"><b>รวมทั้ง 3 วิชาในชุดเดียว</b><span>25 + 15 + 20 ข้อ · Exam '+fmtT(60*SEC_PER_Q)+' ชม.</span></div><span class="muted">›</span></button></div></div>'+
   '<div class="card"><h3>Mock Exam</h3><p class="small muted" style="margin:0">สุ่มโจทย์ จับเวลา ไม่แสดงเฉลยระหว่างสอบ วิเคราะห์คะแนนแยกวิชาหลังสอบ ใช้รูปแบบ 100 ข้อ 3 ชั่วโมง (50/25/25) ตามที่ใช้ในช่วงหลัง ให้ตรวจกับประกาศรอบที่สมัครอีกครั้ง</p>'+
   '<div class="grid2"><button class="btn pri" data-act="mock">Mock 100 ข้อ · 3 ชม.</button><button class="btn" data-act="mini">Mini mock 30 ข้อ · 54 นาที</button></div>'+
   (mocks.length?'<div class="tblw"><table><tr><th>วันที่</th><th>ชุด</th><th>วิเคราะห์</th><th>อังกฤษ</th><th>กฎหมาย</th></tr>'+mocks.map(m=>'<tr><td>'+thDate(m.d)+'</td><td>'+(m.kind==='mock'?'100':'30')+'</td>'+['ana','eng','law'].map(s=>'<td class="n">'+pct(m[s][0],m[s][1])+'%</td>').join('')+'</tr>').join('')+'</table></div>':'')+
   '<p class="small muted" style="margin:0">คลังที่ตรวจแล้ว: อังกฤษ '+BANK.filter(q=>q.s==='eng').length+' ข้อ · กฎหมาย '+BANK.filter(q=>q.s==='law').length+' ข้อ · คิดวิเคราะห์สร้างใหม่ได้ไม่จำกัด (คำนวณเฉลยจากสูตรทุกข้อ) เมื่อข้อใหม่หมด ระบบจะเน้นข้อที่เคยผิดและข้อที่ตอบถูกนานแล้ว Mock จึงยังไม่ใช่ "ข้อสอบชุดใหม่ที่ไม่เคยเห็น" สำหรับอังกฤษและกฎหมายจนกว่าคลังจะใหญ่ขึ้น</p></div>'+
   '<div class="card"><h3>ฝึกตามระดับ ง่าย · กลาง · ยาก</h3><p class="small muted" style="margin:0 0 8px">ชุดละ 10 ข้อ ไม่มีข้อซ้ำในชุด เลือกข้อที่ยังไม่เคยทำก่อน ตัวเลข = ทำแล้ว/ทั้งหมดในคลัง (คิดวิเคราะห์ผสมโจทย์ที่สร้างใหม่ทุกครั้ง)</p><div class="tblw"><table><tr><th>วิชา</th>'+['A','B','C'].map(l=>'<th>'+LV_TH[l]+'</th>').join('')+'</tr>'+
     ['ana','eng','law'].map(s=>'<tr><td>'+SUBJ[s]+'</td>'+['A','B','C'].map(l=>'<td><button class="chip" data-act="level" data-s="'+s+'" data-lv="'+l+'">'+LV_TH[l]+' <span class="num small">'+lvSeen(s,l)+'/'+lvCount(s,l)+'</span></button></td>').join('')+'</tr>').join('')+'</table></div></div>'+
   '<div class="card"><h3>ฝึกรายหัวข้อ</h3><div class="chips">'+GEN_KEYS.map(k=>'<button class="chip" data-act="topic" data-k="'+k+'">'+esc(GEN[k].t)+'</button>').join('')+'</div></div>';
}
function mockIds(nA,nE,nL){ const ana=[]; const st=shuffle(BANK.filter(q=>q.s==='ana').map(q=>q.id)).slice(0,Math.min(6,Math.round(nA/8)));
  for(let i=0;i<nA-st.length;i++){ const k=GEN_KEYS[i%GEN_KEYS.length]; ana.push('g:'+k+':'+newSeed()+':'+pick(Math.random,['B','B','C'])); }
  const eng=shuffle(BANK.filter(q=>q.s==='eng').map(q=>q.id)).slice(0,nE), law=shuffle(BANK.filter(q=>q.s==='law').map(q=>q.id)).slice(0,nL);
  return shuffle(ana.concat(st)).concat(eng,law); }

/* quiz */
function vQuiz(){
  const c=S.cur; if(!c) return vPractice(); if(c.done) return vResult();
  const q=getQ(c.ids[c.i]); const a=c.ans[c.i]; const learn=c.mode==='learn'; const shown=learn&&a;
  const answered=Object.keys(c.ans).length;
  let opts=q.ch.map((t,i)=>{ let cls='opt'; if(shown){ if(i===q.a) cls+=' right'; else if(i===a.c) cls+=' wrong'; }
    return '<button class="'+cls+'" data-ans="'+i+'" aria-pressed="'+(!!a&&a.c===i)+'" '+(shown?'disabled':'')+'><span class="bub">'+LET[i]+'</span><span class="ot">'+esc(t)+'</span></button>'; }).join('');
  const tbl=q.tbl?'<div class="tblw"><table><tr>'+q.tbl.head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr>'+q.tbl.rows.map(r=>'<tr><td>'+esc(r[0])+'</td><td class="n">'+esc(r[1])+'</td></tr>').join('')+'</table></div>':'';
  let after='';
  if(shown){
    after='<div id="after"></div>'+(a.ok?'<div class="note ref"><b style="color:var(--good)">ถูกต้อง</b> · อ่านเฉลยให้ครบ เพื่อให้รู้ "ทำไม" ไม่ใช่แค่จำว่าข้อไหน</div>':
      '<div class="note" style="background:var(--bad-soft)"><b style="color:var(--bad)">ยังไม่ถูก</b> · ครูจะปูพื้นก่อน แล้วค่อยเฉลยทีละขั้น</div>'+basicsHTML(q)+causeChips(q.id)+wrongSummary(q,a.c))+
      explainHTML(q,a.c)+
      (sampleFn?'<div class="row"><button class="btn" data-act="ai">ยังไม่เข้าใจ ให้ครู AI อธิบายอีกแบบ</button></div><div class="note ai" id="aiOut" '+(c.ai[c.i]?'':'hidden')+'>'+esc(c.ai[c.i]||'')+'</div>':'')+
      '<div class="grid2"><button class="btn" data-act="twin">ลองข้อคล้ายกัน</button><button class="btn pri" data-act="next">'+(c.i<c.ids.length-1?'ข้อถัดไป':'ดูสรุปผล')+'</button></div>';
  }
  const examNav=!learn?'<div class="grid2"><button class="btn" data-act="prev" '+(c.i?'':'disabled')+'>‹ ก่อนหน้า</button><button class="btn" data-act="fwd" '+(c.i<c.ids.length-1?'':'disabled')+'>ถัดไป ›</button></div>'+
    '<details><summary class="small">ไปยังข้อ (ตอบแล้ว '+answered+'/'+c.ids.length+')</summary><div class="qgrid" style="margin-top:8px">'+c.ids.map((_,i)=>'<button data-jump="'+i+'" class="'+(c.ans[i]?'done':'')+(i===c.i?' cur':'')+'">'+(i+1)+'</button>').join('')+'</div></details>'+
    (c.confirm?'<div class="note basic">ยืนยันส่งคำตอบ? ยังไม่ได้ตอบ '+(c.ids.length-answered)+' ข้อ ข้อที่ไม่ตอบนับเป็นผิด<div class="grid2" style="margin-top:8px"><button class="btn" data-act="unconfirm">กลับไปทำต่อ</button><button class="btn pri" data-act="submit">ยืนยันส่ง</button></div></div>':'<button class="btn pri block" data-act="confirm">ส่งคำตอบ</button>'):'';
  return '<div class="card"><div class="qhead"><b>'+esc(c.title)+'</b><span class="sp"></span><span class="timer" id="timer">'+(learn?fmtT((Date.now()-c.qt0)/1000):'เหลือ '+fmtT(c.limit-(Date.now()-c.t0)/1000))+'</span></div>'+
   '<div class="bar"><i style="width:'+((c.i+(shown?1:0))/c.ids.length*100)+'%"></i></div>'+
   '<div class="qhead">'+subjPill(q.s)+'<span class="pill">'+esc(q.t)+'</span><span class="pill lv'+q.lv+'">'+(LV_TH[q.lv]||q.lv)+'</span><span class="sp"></span><span class="num small">ข้อ '+(c.i+1)+'/'+c.ids.length+'</span></div>'+
   '<div class="qtext">'+esc(q.q)+'</div>'+tbl+'<div class="opts">'+opts+'</div>'+after+examNav+'</div>'+
   '<div class="row"><button class="btn ghost small" data-act="quit">พักไว้ก่อน (ทำต่อได้ภายหลัง)</button>'+(learn?'':'')+'</div>';
}
function causeChips(id){ const m=S.mistakes.find(x=>x.id===id&&!x.fixed); if(!m) return '';
  return '<div class="card"><h3>สาเหตุที่ตอบผิด (บันทึกลงสมุดข้อผิด)</h3><div class="chips">'+CAUSES.map(cz=>'<button class="chip" data-cause="'+esc(cz)+'" data-id="'+esc(id)+'" aria-pressed="'+(m.cause===cz)+'">'+esc(cz)+'</button>').join('')+'</div><p class="small muted" style="margin:0">นัดทบทวน: '+thDate(m.rev)+' · ทบทวนถูก 3 รอบติด = แก้ได้แล้ว</p></div>'; }

/* result */
function vResult(){
  const c=S.cur; if(!c||!c.done) return vPractice();
  const by=c.by; const tot=c.ids.length, ok=Object.values(c.ans).filter(a=>a.ok).length; const P=pct(ok,tot);
  const band=p=>p<60?['ต้องเร่งปูพื้นฐาน','bad']:p<70?['ยังมีจุดอ่อน','warn']:p<80?['เริ่มมีความพร้อม','warn']:p<85?['ความพร้อมดี','ok']:['ถึงเป้าหมาย ทำให้ได้สม่ำเสมอ','ok'];
  const b=band(P);
  const tps={}; c.ids.forEach((id,i)=>{const q=getQ(id); const k=q.s+'|'+q.t; tps[k]=tps[k]||[0,0]; tps[k][0]++; if(c.ans[i]&&c.ans[i].ok) tps[k][1]++;});
  const weak=Object.entries(tps).map(([k,v])=>({k,n:v[0],c:v[1],p:pct(v[1],v[0])})).filter(x=>x.p<80).sort((a,b)=>a.p-b.p).slice(0,6);
  const wrong=c.ids.map((id,i)=>({id,i,a:c.ans[i]})).filter(x=>!x.a||!x.a.ok);
  const secs=Math.round(((c.t1||Date.now())-c.t0)/1000);
  return Skill.resultCard(c)+Tube.resultCard(c)+'<div class="card"><span class="pill">'+esc(c.title)+'</span><h1><span class="num">'+ok+'/'+tot+'</span> · '+P+'%</h1><div class="row"><span class="pill '+b[1]+'">'+b[0]+'</span><span class="small muted">ใช้เวลา '+fmtT(secs)+' · เฉลี่ย '+Math.round(secs/tot)+' วินาที/ข้อ'+(c.twin?' · รวมข้อคล้ายกันที่เพิ่ม '+c.twin+' ข้อ':'')+'</span></div>'+
   ['ana','eng','law'].filter(s=>by[s][1]).map(s=>{const p=pct(by[s][0],by[s][1]);return '<div class="subjrow"><span>'+SUBJ[s]+'</span><div class="bar"><i style="width:'+p+'%;background:var(--'+s+')"></i><span class="tgt" style="left:'+TARGETS[s]+'%"></span></div><span class="num">'+p+'%</span></div><div class="small muted" style="margin:-6px 0 0 8.2em">'+by[s][0]+'/'+by[s][1]+' · เป้า '+TARGETS[s]+'% '+(p>=TARGETS[s]?'✓ ผ่านเป้า':'· ยังต่ำกว่าเป้า '+(TARGETS[s]-p)+'%')+'</div>';}).join('')+
   (c.kind==='diag'?'<div class="note basic">ครูใช้ผลนี้จัดลำดับบทเรียนให้แล้ว ไปที่แท็บ "บทเรียน" เพื่อเริ่มบทแรกที่แนะนำ</div>':'')+
   '<div class="grid2"><button class="btn" data-nav="home">กลับหน้าวันนี้</button><button class="btn pri" data-nav="'+(wrong.length?'review':'practice')+'">'+(wrong.length?'ไปสมุดข้อผิด':'ทำชุดต่อไป')+'</button></div></div>'+
   (weak.length?'<div class="card"><h3>หัวข้อที่ต้องปรับปรุง</h3><div class="list">'+weak.map(w=>{const [s,t]=w.k.split('|');return '<div class="li"><span class="pill '+s+'">'+SUBJ[s]+'</span><div class="t"><b>'+esc(t)+'</b><span>ถูก '+w.c+'/'+w.n+'</span></div><span class="num">'+w.p+'%</span></div>';}).join('')+'</div></div>':'')+
   (wrong.length?'<div class="card"><h3>ข้อที่ผิด '+wrong.length+' ข้อ · เฉลยละเอียด</h3>'+wrong.map(w=>{const q=getQ(w.id);return '<details style="border-top:1px solid var(--soft);padding-top:8px"><summary>'+(w.i+1)+'. '+esc(q.q.split('\n')[0].slice(0,70))+(q.q.length>70?'…':'')+'</summary><div class="qtext small" style="margin:8px 0">'+esc(q.q)+'</div><p class="small" style="margin:0">คุณตอบ: '+(w.a&&w.a.c>=0?esc(LET[w.a.c]+'. '+q.ch[w.a.c]):'ไม่ได้ตอบ')+' · ที่ถูก: <b>'+esc(LET[q.a]+'. '+q.ch[q.a])+'</b></p>'+causeChips(q.id)+explainHTML(q,w.a?w.a.c:-1)+'</details>';}).join('')+'</div>':'');
}

/* review */
let revTab='due', revSubj='all';
function vReview(){
  const t=todayStr(); const open=S.mistakes.filter(m=>!m.fixed); const due=open.filter(m=>m.rev<=t); const fixed=S.mistakes.filter(m=>m.fixed);
  const list=(revTab==='due'?due:revTab==='all'?open:fixed).filter(m=>revSubj==='all'||m.s===revSubj);
  const cdue=k=>{const deck=k==='eng'?CARDS_ENG:CARDS_LAW; return deck.filter((c,i)=>{const s=S.cards[k+i]; return !s||s[1]<=t;}).length;};
  const causes={}; open.forEach(m=>{ if(m.cause) causes[m.cause]=(causes[m.cause]||0)+1; });
  return '<div class="card"><h2>สมุดข้อผิด</h2><div class="grid3"><div class="stat"><b>'+due.length+'</b><span>ถึงนัดวันนี้</span></div><div class="stat"><b>'+open.length+'</b><span>ยังต้องแก้</span></div><div class="stat"><b>'+fixed.length+'</b><span>แก้ได้แล้ว</span></div></div>'+
   (Object.keys(causes).length?'<p class="small" style="margin:0"><b>สาเหตุที่พบบ่อย:</b> '+Object.entries(causes).sort((a,b)=>b[1]-a[1]).map(([k,v])=>esc(k)+' ('+v+')').join(' · ')+'</p>':'')+
   '<button class="btn pri" data-act="review" '+(due.length?'':'disabled')+'>ทบทวนข้อที่ถึงนัด ('+due.length+')</button>'+
   '<div class="seg" role="group"><button data-rev="due" aria-pressed="'+(revTab==='due')+'">ถึงนัด</button><button data-rev="all" aria-pressed="'+(revTab==='all')+'">ทั้งหมด</button><button data-rev="fixed" aria-pressed="'+(revTab==='fixed')+'">แก้ได้แล้ว</button></div>'+
   '<div class="chips" role="group" aria-label="กรองตามวิชา">'+[['all','ทุกวิชา'],['eng',SUBJ.eng],['law',SUBJ.law],['ana',SUBJ.ana]].map(([k,l])=>'<button class="chip" data-revs="'+k+'" aria-pressed="'+(revSubj===k)+'">'+l+'</button>').join('')+'</div>'+
   (list.length?'<div class="tblw"><table><tr><th>ข้อ / หัวข้อ</th><th>สาเหตุ</th><th>ทบทวน</th><th>ก่อน → หลัง</th></tr>'+list.slice(0,60).map(m=>{const q=getQ(m.id); return '<tr><td><span class="pill '+m.s+'">'+SUBJ[m.s]+'</span> '+esc(m.t)+'<br><span class="small muted">'+esc((q?q.q:'').split('\n')[0].slice(0,60))+'</span></td><td class="small">'+esc(m.cause||'ยังไม่ระบุ')+'</td><td class="small">'+(m.fixed?'แก้ได้ '+thDate(m.fixedOn||m.rev):thDate(m.rev))+'</td><td class="small num">ผิด '+(m.miss||1)+' → ถูก '+(m.after||0)+'</td></tr>';}).join('')+'</table></div>':'<p class="muted small" style="margin:0">'+(revTab==='due'?'ไม่มีข้อที่ถึงนัด':'ยังไม่มีรายการ')+'</p>')+
   '<p class="small muted" style="margin:0">วิธีแก้ของแต่ละข้อดูได้จากเฉลยส่วน G และ H ระหว่างทบทวน · ระยะทบทวน 1 → 3 → 7 → 14 วัน</p></div>'+
   '<div class="card"><h2>Flashcards</h2><div class="grid2"><button class="btn" data-act="cards" data-k="eng">คำศัพท์อังกฤษ · ถึงรอบ '+cdue('eng')+'</button><button class="btn" data-act="cards" data-k="law">กฎหมาย · ถึงรอบ '+cdue('law')+'</button></div></div>';
}
let fc={k:'eng',order:[],i:0,flip:false};
function openCards(k){ const t=todayStr(); const deck=k==='eng'?CARDS_ENG:CARDS_LAW; let ord=deck.map((_,i)=>i).filter(i=>{const s=S.cards[k+i];return !s||s[1]<=t;}); if(!ord.length) ord=deck.map((_,i)=>i); fc={k,order:shuffle(ord),i:0,flip:false}; go('cards'); }
function vCards(){ const deck=fc.k==='eng'?CARDS_ENG:CARDS_LAW; if(fc.i>=fc.order.length) return '<button class="btn ghost" data-nav="review" style="align-self:flex-start">‹ ทบทวน</button><div class="card"><h2>ครบรอบนี้แล้ว</h2><p class="muted">การ์ดที่ตอบ "ยังจำไม่ได้" จะกลับมาพรุ่งนี้</p><button class="btn pri" data-act="cards" data-k="'+fc.k+'">เริ่มรอบใหม่</button></div>';
  const ci=fc.order[fc.i], c=deck[ci]; const isEng=fc.k==='eng';
  return '<button class="btn ghost" data-nav="review" style="align-self:flex-start">‹ ทบทวน</button><div class="card"><div class="row"><span class="pill '+(isEng?'eng':'law')+'">'+(isEng?'คำศัพท์':'กฎหมาย')+'</span><span class="sp" style="flex:1"></span><span class="num small">'+(fc.i+1)+'/'+fc.order.length+'</span></div>'+
   '<button class="flash" data-act="flip">'+(!fc.flip?'<span class="w">'+esc(c[0])+'</span>'+(isEng?'<span class="muted">'+esc(c[1])+'</span>':'')+'<span class="small muted">แตะเพื่อดูคำตอบ</span>':
     '<span class="small muted">'+esc(c[0])+'</span><span style="font-size:1.08rem;font-weight:600">'+esc(c[2])+'</span>'+(isEng?'<span class="small"><i>'+esc(c[3])+'</i></span>':(c[3]==='check'?'<span class="pill warn">ควรเปิดตัวบทยืนยัน</span>':''))) +'</button>'+
   (fc.flip?'<div class="grid2"><button class="btn" data-card="0">ยังจำไม่ได้</button><button class="btn pri" data-card="1">จำได้แล้ว</button></div>':'')+'</div>'; }
function rateCard(ok){ const t=todayStr(); const ci=fc.order[fc.i]; const key=fc.k+ci; const s=S.cards[key]||[0,t]; s[0]=ok?Math.min(s[0]+1,5):0; s[1]=addDays(t,[1,2,4,7,14,30][s[0]]); S.cards[key]=s; fc.i++; fc.flip=false; save(); render(); }

/* plan */
function vPlan(){
  const t=todayStr(); const p=S.profile; const h=p.hours; const wk=Math.max(0,Math.min(16,Math.floor(dayDiff(PLAN_START,t)/7)));
  const T=totals(); const left=Math.max(0,dayDiff(t,EXAM_START));
  const ramp=i=>Math.round(60+(Math.min(i,13)/13)*20);
  return '<div class="card"><h2>แผนการอ่านถึงวันสอบ</h2><p class="small muted" style="margin:0">'+thDate(PLAN_START)+' → สอบ '+thDate(EXAM_START)+'–'+thDate(EXAM_END)+' · เหลือ '+left+' วัน (ประมาณ '+Math.ceil(left/7)+' สัปดาห์)</p>'+
   '<div class="grid3"><div class="stat"><b>'+fmtH(h*.375)+'</b><span>อังกฤษ 37.5%</span></div><div class="stat"><b>'+fmtH(h*.375)+'</b><span>ข้าราชการที่ดี 37.5%</span></div><div class="stat"><b>'+fmtH(h*.25)+'</b><span>คิดวิเคราะห์ 25%</span></div></div>'+
   '<p class="small muted" style="margin:0">คิดจากเวลา '+h+' ชม./วัน ที่ตอบไว้ตอนประเมิน <button class="btn ghost small" data-act="reprofile">ประเมินใหม่</button></p></div>'+
   '<div class="card"><h3>ช่วงเวลาและเป้าหมายรายวัน</h3>'+PHASES.map(ph=>'<div class="phase'+(t>=ph.from&&t<=ph.to?' now':'')+'"><span class="d">'+thDate(ph.from)+'<br>'+thDate(ph.to)+'</span><div><b>'+esc(ph.name)+'</b> · '+(ph.q?ph.q+' ข้อ/วัน':'สอบ')+'<div class="small muted">'+esc(ph.focus)+'</div></div></div>').join('')+'</div>'+
   '<div class="card"><h3>เป้าหมายรายสัปดาห์</h3><p class="small muted" style="margin:0">อังกฤษและกฎหมายมาก่อน เพราะเป็นวิชาที่เสี่ยงที่สุด · เป้าความแม่นยำค่อย ๆ ขยับขึ้นจนถึงเป้าส่วนตัว</p><div class="tblw"><table><tr><th>สัปดาห์</th><th>อังกฤษ</th><th>กฎหมาย</th><th>วิเคราะห์</th><th>ข้อ</th><th>แม่นยำ</th><th>วินาที/ข้อ</th></tr>'+
   WEEKS.map((w,i)=>{const d=addDays(PLAN_START,i*7); const ph=phaseNow(d); return '<tr'+(i===wk?' style="background:var(--accent-soft)"':'')+'><td class="small">'+(i+1)+'<br><span class="muted">'+thDate(d)+'</span></td><td class="small">'+esc(lessonNames(w[0]))+'</td><td class="small">'+esc(lessonNames(w[1]))+'</td><td class="small">'+esc(w[2])+'</td><td class="n">'+(ph.q*7)+'</td><td class="n">'+ramp(i)+'%</td><td class="n">'+Math.round(90-Math.min(i,13)/13*30)+'</td></tr>';}).join('')+'</table></div></div>'+
   '<div class="card"><h3>เป้าหมายส่วนตัว 3 ข้อ</h3><div class="subjrow"><span>ทำโจทย์</span><div class="bar"><i style="width:'+Math.min(100,T.n/6000*100)+'%"></i><span class="tgt" style="left:83.3%"></span></div><span class="num">'+T.n+'</span></div><div class="small muted" style="margin:-6px 0 0 8.2em">เป้า 5,000–6,000 ข้อ</div>'+
   '<div class="subjrow"><span>Mock Exam</span><div class="bar"><i style="width:'+Math.min(100,S.mocks.filter(m=>m.kind==='mock').length/15*100)+'%"></i><span class="tgt" style="left:66.7%"></span></div><span class="num">'+S.mocks.filter(m=>m.kind==='mock').length+'</span></div><div class="small muted" style="margin:-6px 0 0 8.2em">เป้า 10–15 ชุด</div>'+
   '<div class="subjrow"><span>ข้อผิดที่แก้ได้</span><div class="bar"><i style="width:'+pct(S.mistakes.filter(m=>m.fixed).length,S.mistakes.length||1)+'%"></i></div><span class="num">'+S.mistakes.filter(m=>m.fixed).length+'/'+S.mistakes.length+'</span></div></div>'+
   '<div class="card"><h3>เกณฑ์วัดความพร้อม</h3><div class="tblw"><table><tr><th>วิชา</th><th>เป้าหมายส่วนตัว</th></tr><tr><td>คิดวิเคราะห์</td><td>80% ขึ้นไป</td></tr><tr><td>ภาษาอังกฤษ</td><td>75–80% ขึ้นไป</td></tr><tr><td>ข้าราชการที่ดี</td><td>80–85% ขึ้นไป</td></tr></table></div>'+
   '<div class="tblw"><table><tr><th>คะแนน Mock</th><th>การประเมิน</th></tr><tr><td>ต่ำกว่า 60%</td><td>ต้องเร่งปูพื้นฐาน</td></tr><tr><td>60–69%</td><td>ยังมีจุดอ่อน</td></tr><tr><td>70–79%</td><td>เริ่มมีความพร้อม</td></tr><tr><td>80–84%</td><td>ความพร้อมดี</td></tr><tr><td>85% ขึ้นไป</td><td>เป้าหมายที่อยากให้ทำได้อย่างสม่ำเสมอ</td></tr></table></div>'+
   '<p class="small muted" style="margin:0">ต้องทดสอบด้วยข้อใหม่ จับเวลา และได้คะแนนสม่ำเสมอ ไม่ใช่ทำข้อเดิมซ้ำจนจำเฉลยได้ จำนวนข้อเป็นเป้าการฝึก ไม่ใช่เกณฑ์รับประกันการสอบผ่าน ให้ตรวจเกณฑ์ผ่านในประกาศรับสมัครรอบที่สมัครอีกครั้ง</p></div>'+
   Tube.planCard()+
   '<div class="card"><h3>Backup &amp; Restore Center</h3><p class="small muted" style="margin:0">สำรอง กู้คืน รวมข้อมูล ตรวจความสมบูรณ์ และล้างข้อมูล</p><button class="btn" data-nav="backup">เปิด Backup Center</button></div>';
}
function lessonNames(s){ return s.split(',').map(x=>{const id=x.trim().split(' ')[0]; const L=LMAP[id]; return L?L.title+x.trim().slice(id.length):x.trim();}).join(', '); }

/* toast */
let toastT=null; function toast(msg){ let el=$('#toast'); if(!el){el=document.createElement('div');el.id='toast';el.className='toast';el.setAttribute('role','status');document.body.appendChild(el);} el.textContent=msg; el.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>el.hidden=true,2600); }

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  const b=e.target.closest('button'); if(!b) return; const d=b.dataset;
  if(d.nav){ go(d.nav); return; }
  if(d.yt){ Tube.click(b,d); return; }
  if(d.sk){ Skill.click(b,d); return; }
  if(d.ob!=null){ ob[d.ob]=+d.v; render(); return; }
  if(d.mode){ S.mode=d.mode; save(); render(); return; }
  if(d.ans!=null){ answer(+d.ans); return; }
  if(d.jump!=null){ move(+d.jump); return; }
  if(d.rev){ revTab=d.rev; render(); return; }
  if(d.revs){ revSubj=d.revs; render(); return; }
  if(d.sf!=null){ srch[d.sf]=d.v; paintSearch(); document.querySelectorAll('[data-sf="'+d.sf+'"]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===d.v)); return; }
  if(d.theme){ setTheme(d.theme); render(); return; }
  if(d.card!=null){ rateCard(d.card==='1'); return; }
  if(d.cause){ const m=S.mistakes.find(x=>x.id===d.id&&!x.fixed); if(m){ m.cause=d.cause; save(); render(); } return; }
  const a=d.act; if(!a) return;
  if(a==='obsave'){ saveProfile(); toast('วางหลักสูตรแล้ว แนะนำให้ทำแบบวัดพื้นฐานต่อ'); return; }
  if(a==='daily'){ ensureDaily(); const s=d.s; if(S.cur&&!S.cur.done&&S.cur.kind==='daily'&&S.cur.sub===s){ go('quiz'); return; } let ids=S.daily.ids[s]; if(S.daily.done[s]) ids=s==='ana'?pickAna(DAILY.ana):pickStatic(s,DAILY[s]); startSession({kind:'daily',sub:s,title:'ชุดวันนี้ · '+SUBJ[s],ids}); return; }
  if(a==='all60'){ ensureDaily(); startSession({kind:'all',title:'ชุดรวม 60 ข้อ',ids:S.daily.ids.ana.concat(S.daily.ids.eng,S.daily.ids.law)}); return; }
  if(a==='mock'){ startSession({kind:'mock',title:'Mock Exam 100 ข้อ',ids:mockIds(50,25,25),mode:'exam',limit:3*3600}); return; }
  if(a==='mini'){ startSession({kind:'mini',title:'Mini mock 30 ข้อ',ids:mockIds(14,8,8),mode:'exam',limit:30*SEC_PER_Q}); return; }
  if(a==='level'){ const s=d.s,lv=d.lv; const ids=pickLevel(s,lv,10); if(!ids.length){ toast('ยังไม่มีข้อระดับนี้'); return; } startSession({kind:'level',sub:s,title:SUBJ[s]+' · ระดับ'+LV_TH[lv],ids}); return; }
  if(a==='topic'){ const k=d.k; const ids=[]; for(let i=0;i<10;i++) ids.push('g:'+k+':'+newSeed()+':'+genLevel(k)); startSession({kind:'topic',title:GEN[k].t,ids}); return; }
  if(a==='diag'){ startSession({kind:'diag',title:'แบบวัดพื้นฐาน',ids:diagIds(),mode:'exam',limit:14*90}); return; }
  if(a==='review'){ const t=todayStr(); const due=S.mistakes.filter(m=>!m.fixed&&m.rev<=t).slice(0,30).map(m=>m.id); if(!due.length) return; startSession({kind:'review',title:'ทบทวนข้อผิด',ids:due,mode:'learn'}); return; }
  if(a==='lesson'){ go('lesson',d.id); return; }
  if(a==='lessonq'){ lessonSession(d.id); return; }
  if(a==='asklesson'){ const l=LMAP[d.id]; const qv=($('#askBox')||{}).value||''; if(!qv.trim()){toast('พิมพ์คำถามก่อน');return;}
    askAI('คุณเป็นครูสอนเตรียมสอบ ก.พ. ผู้เรียนพื้นฐานน้อยมาก ตอบภาษาไทยง่าย ๆ ทีละขั้น ไม่ข้ามขั้นตอน ไม่เกิน 300 คำ ข้อความธรรมดา'+(l.subj==='law'?' อ้างอิงได้เฉพาะมาตราที่ให้ไว้ ถ้าไม่แน่ใจให้บอกว่าควรตรวจตัวบท':'')+(l.subj==='eng'?' แปลประโยคอังกฤษทุกประโยคและให้คำอ่านภาษาไทย':'')+'\n\nบทเรียน: '+l.title+'\nเนื้อหาบทเรียน: '+JSON.stringify(l).slice(0,3500)+'\n\nคำถามของผู้เรียน: '+qv,'askOut'); return; }
  if(a==='next'){ nextQ(); return; }
  if(a==='twin'){ addTwin(); return; }
  if(a==='ai'){ const c=S.cur; const q=getQ(c.ids[c.i]); askAI(aiPromptFor(q,c.ans[c.i]?c.ans[c.i].c:-1),'aiOut',txt=>{c.ai[c.i]=txt.slice(0,4000);save();}); return; }
  if(a==='prev'){ move(S.cur.i-1); return; }
  if(a==='fwd'){ move(S.cur.i+1); return; }
  if(a==='confirm'){ S.cur.confirm=true; render(); return; }
  if(a==='unconfirm'){ S.cur.confirm=false; render(); return; }
  if(a==='submit'){ finish(); return; }
  if(a==='quit'){ go('home'); return; }
  if(a==='cards'){ openCards(d.k); return; }
  if(a==='flip'){ fc.flip=!fc.flip; render(); return; }
  if(a&&a.startsWith('bk-')){ bkAction(a,d); return; }
  if(a==='sq'){ startSession({kind:'search',title:'ข้อจากการค้นหา',ids:[d.id],mode:'learn'}); return; }
  if(a==='scard'){ const el=document.getElementById('sc-'+d.id); if(el) el.hidden=!el.hidden; return; }
  if(a==='install'){ if(window.PWA) await PWA.install(); render(); return; }
  if(a==='chkupd'){ if(window.PWA){ toast('กำลังตรวจหาเวอร์ชันใหม่…'); const r=await PWA.check(); toast(r); } return; }
  if(a==='persist'){ try{ bk.persist=await navigator.storage.persist(); }catch(e){ bk.persist=false; } render(); return; }
  if(a==='reprofile'){ S.profile=null; ob={eng:null,law:null,hours:null}; save(); go('home'); return; }
});
/* start */
window.addEventListener('hashchange',()=>{ const h=(location.hash||'').slice(1); if(HASH_VIEWS.includes(h)&&h!==view) go(h); });
(function boot(){ const h=(location.hash||'').slice(1); if(HASH_VIEWS.includes(h)) view=h; render(); initStorage(); })();

/* ===== Backup & Restore Center UI ===== */
function daysSinceBackup(){ return S.meta.lastBackup?dayDiff(S.meta.lastBackup.slice(0,10),todayStr()):null; }
function backupBanner(){ const c=countRecords(S); if(!c.answers&&!c.mistakes) return ''; const d=daysSinceBackup();
  if(d!==null&&d<7) return '';
  const pending=c.answers-(S.meta.answersAtBackup||0);
  return '<div class="card" style="border-color:var(--pencil);background:var(--pencil-soft)"><h3>'+(d===null?'ยังไม่เคยสำรองข้อมูล':'ไม่ได้สำรองข้อมูลมา '+d+' วัน')+'</h3><p class="small" style="margin:0">'+(d===null?'':'สำรองล่าสุด '+thDate(S.meta.lastBackup.slice(0,10))+' · ')+'มีคำตอบที่ยังไม่อยู่ในไฟล์สำรอง '+Math.max(0,pending)+' ข้อ ข้อมูลในเบราว์เซอร์อาจหายได้ถ้าล้างประวัติหรือเปลี่ยนเครื่อง</p><div class="grid2"><button class="btn pri" data-act="bk-export">Export Backup</button><button class="btn" data-nav="backup">Backup Center</button></div></div>'; }
function cmpRow(label,cur,inc){ return '<tr><td>'+label+'</td><td class="n">'+cur+'</td><td class="n">'+inc+'</td></tr>'; }
function vBackup(){
  const c=countRecords(S); const d=daysSinceBackup(); const st=d===null?['ยังไม่เคยสำรอง','bad']:d>=7?['ควรสำรองแล้ว ('+d+' วัน)','warn']:['ปกติ (สำรองเมื่อ '+(d===0?'วันนี้':d+' วันก่อน')+')','ok'];
  const p=bk.parsed;
  let prev='';
  if(p){ const cur=countRecords(S);
    prev='<div class="card" style="border-color:'+(p.ok?'var(--accent)':'var(--bad)')+'"><h3>ตรวจไฟล์: '+esc(bk.fileName||'ข้อความที่วาง')+'</h3>'+
     (p.info?'<p class="small muted" style="margin:0">สำรองเมื่อ '+esc(p.info.date?new Date(p.info.date).toLocaleString('th-TH'):'ไม่ทราบ')+' · แอปเวอร์ชัน '+esc(p.info.version)+' · schema '+esc(p.info.schema)+(p.info.source?' · จาก '+esc(p.info.source):'')+'</p>':'')+
     (p.errors.length?'<div class="note" style="background:var(--bad-soft)"><b>ใช้ไฟล์นี้ไม่ได้</b>\n'+p.errors.map(esc).join('\n')+'</div>':'<div class="note ref"><b style="color:var(--good)">ไฟล์ถูกต้อง</b> โครงสร้างผ่านการตรวจ</div>')+
     (p.warnings.length?'<div class="note basic small">'+p.warnings.map(esc).join('\n')+'</div>':'')+
     (p.counts?'<div class="tblw"><table><tr><th>รายการ</th><th>ข้อมูลปัจจุบัน</th><th>ในไฟล์</th></tr>'+cmpRow('คำตอบที่บันทึก',cur.answers,p.counts.answers)+cmpRow('วันที่มีสถิติ',cur.days,p.counts.days)+cmpRow('สมุดข้อผิด',cur.mistakes,p.counts.mistakes)+cmpRow('ผล Mock',cur.mocks,p.counts.mocks)+cmpRow('Flashcards',cur.flashcards,p.counts.flashcards)+cmpRow('บทเรียน',cur.lessons,p.counts.lessons)+cmpRow('คลิป YouTube',cur.videos||0,p.counts.videos||0)+cmpRow('หัวข้อฝึกทักษะ',cur.skillLoops||0,p.counts.skillLoops||0)+'</table></div>':'')+
     (p.ok&&bk.mode!=='validate'?(bk.confirm?confirmBox(p):'<div class="grid2">'+(bk.mode!=='merge'&&!p.partial?'<button class="btn" data-act="bk-ask" data-m="replace">Replace All (แทนที่ทั้งหมด)</button>':'')+(bk.mode!=='replace'?'<button class="btn pri" data-act="bk-ask" data-m="merge">Merge (รวมข้อมูล)</button>':'')+'</div>'):'')+
     '<button class="btn ghost small" data-act="bk-cancel">ปิด</button></div>'; }
  const integ=bk.integ;
  return '<button class="btn ghost" data-nav="plan" style="align-self:flex-start">‹ แผน</button>'+
   '<div class="card"><h2>Backup &amp; Restore Center</h2><div class="tblw"><table>'+
   '<tr><td>1. Last Backup</td><td>'+(S.meta.lastBackup?esc(new Date(S.meta.lastBackup).toLocaleString('th-TH')):'ยังไม่เคย')+'</td></tr>'+
   '<tr><td>2. Backup Status</td><td><span class="pill '+st[1]+'">'+st[0]+'</span></td></tr>'+
   '<tr><td>3. Total Records</td><td class="small">คำตอบ '+c.answers+' · วันที่มีสถิติ '+c.days+' · สมุดข้อผิด '+c.mistakes+' · Mock '+c.mocks+' · Flashcards '+c.flashcards+' · บทเรียน '+c.lessons+' · คลิป '+(c.videos||0)+' · หัวข้อฝึกทักษะ '+(c.skillLoops||0)+'</td></tr>'+
   '<tr><td>4. Storage Status</td><td class="small">IndexedDB: '+(store.idbOk?'<span class="pill ok">ใช้งานได้</span>':'<span class="pill bad">ใช้ไม่ได้</span>')+' · LocalStorage: '+(store.lsOk?'<span class="pill ok">ใช้งานได้</span>':store.lsOk===false?'<span class="pill bad">ใช้ไม่ได้</span>':'<span class="pill">ยังไม่ได้ทดสอบ</span>')+'<br>สถานะบันทึก: <b id="saveSt2">'+esc(document.getElementById('saveSt')?document.getElementById('saveSt').textContent:'')+'</b>'+(store.err?'<br><span style="color:var(--bad)">'+esc(store.err)+'</span>':'')+
     (window.KPSync&&!IN_CLAUDE?'<br>'+esc(KPSync.line())+' <button class="linkbtn" data-nav="settings">ตั้งค่า</button>':'')+'<br>บัญชี Claude: '+(store.cloud==='ok'?'สำรองอยู่ด้วย (เฉพาะเมื่อเปิดใน Claude)':store.cloud==='error'?'เชื่อมต่อไม่สำเร็จ':IN_CLAUDE?'ไม่ได้เชื่อมต่อ':'ไม่มี (เวอร์ชัน Standalone ไม่ซิงก์ข้ามเครื่อง)')+(bk.persist!=null?'<br>ขอเก็บถาวร: '+(bk.persist?'เบราว์เซอร์อนุญาต':'เบราว์เซอร์ไม่อนุญาต'):'')+'</td></tr>'+
   '<tr><td>5. Application Version</td><td class="num">'+APP.version+'</td></tr><tr><td>6. Schema Version</td><td class="num">'+APP.schema+'</td></tr></table></div>'+
   (bk.msg?'<div class="note ref">'+esc(bk.msg)+'</div>':'')+
   (bk.text?'<textarea id="bkOut" rows="5" readonly>'+esc(bk.text)+'</textarea><button class="btn" data-act="bk-copy">คัดลอก JSON</button>':'')+
   '<div class="grid2"><button class="btn pri" data-act="bk-export">Export Full Backup</button><button class="btn" data-act="bk-file" data-m="import">Import Backup</button>'+
   '<button class="btn" data-act="bk-file" data-m="merge">Merge Backup</button><button class="btn" data-act="bk-file" data-m="replace">Restore Backup</button>'+
   '<button class="btn" data-act="bk-file" data-m="validate">Validate Backup</button><button class="btn" data-act="bk-integ">ตรวจความสมบูรณ์ข้อมูล</button></div>'+
   '<details'+(bk.scopeOpen?' open':'')+'><summary class="small">Export เฉพาะหมวด / CSV</summary><p class="small muted" style="margin:6px 0">JSON เฉพาะหมวด นำเข้าได้แบบ Merge เท่านั้น · CSV สำหรับเปิดใน Excel / Google Sheets (นำเข้ากลับไม่ได้)</p><div class="grid2">'+Object.entries(SCOPES).map(([k,v])=>'<button class="btn small" data-act="bk-scope" data-k="'+k+'">JSON: '+v.label+'</button>').join('')+'<button class="btn small" data-act="bk-csv" data-k="days">CSV: สถิติรายวัน</button><button class="btn small" data-act="bk-csv" data-k="mistakes">CSV: สมุดข้อผิด</button><button class="btn small" data-act="bk-csv" data-k="mocks">CSV: ผล Mock</button></div></details>'+
   '<input type="file" id="bkFile" accept=".json,application/json" hidden>'+
   '<details><summary class="small">วางข้อความ JSON แทนการเลือกไฟล์</summary><textarea id="bkPaste" rows="4" placeholder="วางเนื้อหาไฟล์สำรองที่นี่"></textarea><button class="btn" data-act="bk-paste" style="margin-top:6px">ตรวจข้อความนี้</button></details>'+
   (navigator.storage&&navigator.storage.persist?'<button class="btn ghost small" data-act="bk-persist">ขอให้เบราว์เซอร์เก็บข้อมูลถาวร (ลดโอกาสถูกลบอัตโนมัติ)</button>':'')+
   '<button class="btn ghost small" data-act="bk-undo">ย้อนกลับไปก่อนการนำเข้า/ล้างข้อมูลครั้งล่าสุด</button></div>'+
   prev+
   (integ?'<div class="card"><h3>ผลตรวจความสมบูรณ์ข้อมูล</h3>'+(integ.v.errors.length?'<div class="note" style="background:var(--bad-soft)">'+integ.v.errors.map(esc).join('\n')+'</div>':'<div class="note ref"><b style="color:var(--good)">ไม่พบข้อผิดพลาด</b> ตรวจ '+integ.c.days+' วัน · '+integ.c.mistakes+' รายการข้อผิด · '+integ.c.mocks+' ผล Mock · ID ไม่ซ้ำ</div>')+(integ.v.warnings.length?'<div class="note basic small">'+integ.v.warnings.map(esc).join('\n')+'</div>':'')+(integ.v.dupMistakes||integ.v.dupMocks?'<button class="btn" data-act="bk-repair">ลบรายการซ้ำ</button>':'')+'</div>':'')+
   '<div class="card"><h3>Clear Data</h3><p class="small" style="margin:0">ลบคะแนน สมุดข้อผิด Flashcards และความคืบหน้าทั้งหมดในเครื่องนี้'+(store.cloud==='ok'?' และในบัญชี Claude':'')+' แนะนำให้ Export Backup ก่อน ระบบจะเก็บสำเนาก่อนลบไว้ 1 ชุดในเครื่องนี้ (กู้ได้ด้วยปุ่ม "ย้อนกลับ")</p>'+
   (bk.clearAsk?'<label class="small" for="bkClear">พิมพ์คำว่า <b>ลบ</b> เพื่อยืนยัน</label><input type="text" id="bkClear" autocomplete="off"><div class="grid2"><button class="btn" data-act="bk-clearno">ยกเลิก</button><button class="btn" style="border-color:var(--bad);color:var(--bad)" data-act="bk-clearyes">ลบข้อมูลทั้งหมด</button></div>':'<button class="btn" style="border-color:var(--bad);color:var(--bad)" data-act="bk-clearask">Clear Data</button>')+'</div>'+
   '<div class="card small muted"><b>'+(IS_WEBAPP?'เว็บแอป':'Standalone')+'</b><p style="margin:0">'+(IS_WEBAPP?'ข้อมูลเก็บในเบราว์เซอร์ของเครื่องนี้ '+(window.KPSync&&KPSync.active()?'และซิงก์กับ Supabase ของคุณ':'<b>ยังไม่ได้ตั้งค่าซิงก์</b> (ตั้งได้ในหน้าตั้งค่า) หรือย้ายเครื่องด้วย Export แล้ว Import')+' · บน iPhone/iPad แอปที่เพิ่มลงหน้าจอหลักกับ Safari เก็บข้อมูล<b>แยกกัน</b> ให้ Import ไฟล์สำรองภายในแอปบนหน้าจอหลัก':'ไฟล์ <b>KP_Tutor_Standalone.html</b> เปิดได้ด้วยเบราว์เซอร์โดยไม่ต้องใช้ Claude ใช้ Import ไฟล์สำรองนี้เพื่อย้ายข้อมูลไป ข้อมูลไม่ซิงก์ข้ามเครื่องอัตโนมัติ ต้อง Export/Import เอง')+' ครู AI ใช้ได้เฉพาะใน Claude</p></div>'+
   '<p class="sync" id="syncTxt"></p>';
}
function confirmBox(p){ const m=bk.confirm; const cur=countRecords(S);
  if(m==='replace') return '<div class="note basic"><b>ยืนยัน Replace All</b>\nข้อมูลปัจจุบัน (คำตอบ '+cur.answers+' · ข้อผิด '+cur.mistakes+' · Mock '+cur.mocks+') จะถูกแทนที่ด้วยข้อมูลในไฟล์ (คำตอบ '+p.counts.answers+' · ข้อผิด '+p.counts.mistakes+' · Mock '+p.counts.mocks+')\nระบบเก็บสำเนาก่อนนำเข้าไว้ กดย้อนกลับได้<div class="grid2" style="margin-top:8px"><button class="btn" data-act="bk-noconfirm">ยกเลิก</button><button class="btn pri" data-act="bk-apply">ยืนยันแทนที่</button></div></div>';
  const r=mergeState(S,p.state).rep;
  return '<div class="note basic"><b>ยืนยัน Merge</b>\nจะเพิ่ม: วันใหม่ '+r.days+' วัน · ข้อผิดใหม่ '+r.mistakesAdded+' · Mock ใหม่ '+r.mocksAdded+' · Flashcards ใหม่ '+r.cards+'\nรายการที่มีอยู่แล้ว (ID ตรงกัน ไม่เพิ่มซ้ำ): ข้อผิด '+r.mistakesSame+' · Mock '+r.mocksSame+'\nวันที่มีทั้งสองฝั่ง ระบบใช้ค่าที่มากกว่า ไม่บวกซ้ำ\nระบบเก็บสำเนาก่อนนำเข้าไว้ กดย้อนกลับได้<div class="grid2" style="margin-top:8px"><button class="btn" data-act="bk-noconfirm">ยกเลิก</button><button class="btn pri" data-act="bk-apply">ยืนยันรวมข้อมูล</button></div></div>'; }
async function bkAction(a,d){
  if(a==='bk-export'){ bk.msg='กำลังเตรียมไฟล์…'; bk.text=''; if(view!=='backup') go('backup'); else render(); await exportBackup(); return; }
  if(a==='bk-scope'){ bk.scopeOpen=true; bk.msg='กำลังเตรียมไฟล์…'; bk.text=''; render(); await exportBackup(d.k); return; }
  if(a==='bk-csv'){ bk.scopeOpen=true; exportCSV(d.k); return; }
  if(a==='bk-copy'){ const t=$('#bkOut'); try{ await navigator.clipboard.writeText(bk.text); toast('คัดลอกแล้ว'); }catch(e){ if(t){t.focus();t.select();} toast('เลือกข้อความแล้ว กดคัดลอกเอง'); } return; }
  if(a==='bk-file'){ bk.pending=d.m; const f=$('#bkFile'); if(f){ f.value=''; f.click(); } return; }
  if(a==='bk-paste'){ const t=($('#bkPaste')||{}).value||''; if(!t.trim()){toast('วางข้อความก่อน');return;} bk.fileName='ข้อความที่วาง'; bk.mode=bk.pending||'import'; bk.parsed=parseBackup(t); bk.confirm=null; render(); return; }
  if(a==='bk-ask'){ bk.confirm=d.m; render(); return; }
  if(a==='bk-noconfirm'){ bk.confirm=null; render(); return; }
  if(a==='bk-cancel'){ bk.parsed=null; bk.confirm=null; render(); return; }
  if(a==='bk-apply'){ const p=bk.parsed; if(!p||!p.ok) return; if(p.partial&&bk.confirm==='replace') return; const next=bk.confirm==='replace'?migrate(JSON.parse(JSON.stringify(p.state))):mergeState(S,p.state).state;
    if(bk.confirm==='replace') next.meta=Object.assign({},next.meta,{device:S.meta.device,lastBackup:p.state.meta.lastBackup||S.meta.lastBackup});
    const label=bk.confirm; const ok=await applyState(next,label); bk.parsed=null; bk.confirm=null;
    bk.msg=ok?(label==='replace'?'แทนที่ข้อมูลจากไฟล์สำรองแล้ว และตรวจอ่านกลับสำเร็จ':'รวมข้อมูลแล้ว และตรวจอ่านกลับสำเร็จ'):'นำเข้าไม่สำเร็จ ข้อมูลเดิมยังอยู่ครบ'; render(); return; }
  if(a==='bk-undo'){ const raw=await snapGet('pre-import'); if(!raw){ bk.msg='ยังไม่มีสำเนาก่อนการนำเข้า/ล้างข้อมูล'; render(); return; }
    try{ const o=JSON.parse(raw); const ok=await applyState(migrate(JSON.parse(o.state)),'undo'); bk.msg=ok?'ย้อนกลับไปข้อมูลก่อน '+(o.label==='clear'?'การล้างข้อมูล':'การนำเข้า')+' ('+new Date(o.ts).toLocaleString('th-TH')+') แล้ว':'ย้อนกลับไม่สำเร็จ ข้อมูลปัจจุบันยังอยู่'; }catch(e){ bk.msg='สำเนาเสียหาย ย้อนกลับไม่ได้'; } render(); return; }
  if(a==='bk-integ'){ bk.integ=integrityReport(); render(); return; }
  if(a==='bk-repair'){ const n=repairDuplicates(); await flush(); bk.integ=integrityReport(); bk.msg='ลบรายการซ้ำ '+n+' รายการแล้ว'; render(); return; }
  if(a==='bk-persist'){ try{ bk.persist=await navigator.storage.persist(); }catch(e){ bk.persist=false; } render(); return; }
  if(a==='bk-clearask'){ bk.clearAsk=true; render(); return; }
  if(a==='bk-clearno'){ bk.clearAsk=false; render(); return; }
  if(a==='bk-clearyes'){ const v=($('#bkClear')||{}).value||''; if(v.trim()!=='ลบ'){ toast('พิมพ์คำว่า ลบ ให้ถูกต้องก่อน'); return; }
    const fresh=blank(); fresh.meta.device=S.meta.device; const ok=await applyState(fresh,'clear');
    if(ok){ try{ const raw=await snapGet('pre-import'); if(raw){ const o=JSON.parse(raw); o.label='clear'; await snapPut('pre-import',JSON.stringify(o)); } }catch(e){} ob={eng:null,law:null,hours:null}; }
    bk.clearAsk=false; bk.msg=ok?'ล้างข้อมูลแล้ว (มีสำเนาก่อนลบ 1 ชุด กดย้อนกลับได้)':'ล้างข้อมูลไม่สำเร็จ'; render(); return; }
}
document.addEventListener('change',e=>{ if(e.target&&e.target.id==='bkFile'){ const f=e.target.files&&e.target.files[0]; if(!f) return;
  if(f.size>20*1024*1024){ bk.parsed={ok:false,errors:['ไฟล์ใหญ่เกิน 20 MB ไม่น่าใช่ไฟล์สำรองของแอปนี้'],warnings:[]}; render(); return; }
  const rd=new FileReader(); rd.onload=()=>{ bk.fileName=f.name; bk.mode=bk.pending||'import'; bk.parsed=parseBackup(String(rd.result)); bk.confirm=null; render(); };
  rd.onerror=()=>{ bk.parsed={ok:false,errors:['อ่านไฟล์ไม่ได้'],warnings:[]}; render(); }; rd.readAsText(f); } });

