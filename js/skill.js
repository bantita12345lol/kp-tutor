/* ===== Learning Loop: ฝึกทักษะการเรียน (v1.7.0) =====
   เปลี่ยน "ข้อมูลที่อ่าน/ดู" ให้เป็นทักษะที่ใช้ได้จริง ด้วยลูป 6 ขั้น
   1 เรียน (อ่าน/ดูโดยมีคำถามในใจ) → 2 ทวนจากความจำ (เว้นระยะ) → 3 อธิบายด้วยคำของตัวเอง
   → 4 ฝึกทำ → 5 จำลองสถานการณ์สอบ (จับเวลา) → 6 สะท้อนผลและแก้จุดอ่อน แล้ววนใหม่
   ข้อมูลอยู่ใน S.sk จึงไปกับ Backup / Export / Import / ซิงก์ Supabase
   ระดับทักษะคิดจากหลักฐาน (คะแนนทวนจำ แบบฝึก และการจำลองสอบ) ไม่ใช่จากการให้คะแนนตัวเองอย่างเดียว */
const Skill=(function(){
  const STEPS=[['learn','1 เรียน','Learn'],['recall','2 ทวนจำ','Recall'],['explain','3 อธิบาย','Explain'],['practice','4 ฝึกทำ','Practice'],['sim','5 จำลองสอบ','Simulate'],['reflect','6 สะท้อนผล','Reflect']];
  const LV=[['ยังไม่เริ่ม',''],['เรียนแล้ว','Consume'],['จำได้','Recall'],['อธิบายได้','Explain'],['ทำได้','Practice'],['ใช้ได้ในสถานการณ์สอบ','Simulate']];
  const GAPS=[1,3,7,14,30];
  const ui={step:null,rc:null,msg:'',newOpen:false,newSrc:'lesson',filter:'all'};
  const K=()=>S.sk;
  const L_=id=>K().loops.find(x=>x.id===id);
  const now=()=>Date.now();

  /* ---------- data ---------- */
  function blank(){ return {v:1,loops:[]}; }
  function fixLoop(L){
    if(!L.explain||typeof L.explain!=='object') L.explain={text:'',gaps:'',gapsFixed:null,d:null,ai:''};
    ['recalls','prac','sim','reflects'].forEach(k=>{ if(!Array.isArray(L[k])) L[k]=[]; });
    if(typeof L.q!=='string') L.q=''; if(typeof L.keys!=='string') L.keys='';
    L.box=+L.box||0; L.cycles=+L.cycles||0; if(!L.upd) L.upd=0; return L; }
  function migrate(k){ const b=blank(); if(!k||typeof k!=='object'||Array.isArray(k)) return b;
    const o=Object.assign(b,k); if(!Array.isArray(o.loops)) o.loops=[]; o.loops=o.loops.filter(L=>L&&typeof L.id==='string').map(fixLoop); o.v=1; return o; }
  function union(a,b){ const m=new Map(); (a||[]).concat(b||[]).forEach(x=>{ if(x) m.set((x.d||'')+'|'+(x.ts||0),x); }); return [...m.values()].sort((p,q)=>(p.ts||0)-(q.ts||0)); }
  function merge(a,b){ a=migrate(a); b=migrate(b); const out=JSON.parse(JSON.stringify(a));
    b.loops.forEach(L=>{ const x=out.loops.find(y=>y.id===L.id);
      if(!x){ out.loops.push(JSON.parse(JSON.stringify(L))); return; }
      const keep=(L.upd||0)>(x.upd||0)?JSON.parse(JSON.stringify(L)):x;
      ['recalls','prac','sim','reflects'].forEach(k=>keep[k]=union(x[k],L[k]));
      keep.cycles=Math.max(x.cycles||0,L.cycles||0);
      Object.assign(x,keep); });
    return migrate(out); }
  function validate(k){ const e=[],w=[]; if(!k) return {errors:e,warnings:w};
    if(!Array.isArray(k.loops)) e.push('ข้อมูล Learning Loop ไม่ถูกต้อง (loops ไม่ใช่รายการ)');
    else { const ids=new Set(); k.loops.forEach(L=>{ if(ids.has(L.id)) w.push('พบ Learning Loop ซ้ำ: '+L.id); ids.add(L.id); if(L.src==='lesson'&&!LMAP[L.ref]) w.push('Learning Loop อ้างถึงบทเรียนที่ไม่มีแล้ว: '+L.ref); }); }
    return {errors:e,warnings:w}; }
  function count(k){ return k&&Array.isArray(k.loops)?k.loops.length:0; }
  function touch(L){ L.upd=now(); save(); }

  /* ---------- links to lessons / videos ---------- */
  const vid=u=>(S.yt&&S.yt.videos||[]).find(v=>v.u===u);
  function lessonOf(L){ if(L.src==='lesson') return LMAP[L.ref]?L.ref:null; if(L.src==='video'){ const v=vid(L.ref); return v&&v.notes.lesson&&LMAP[v.notes.lesson]?v.notes.lesson:null; } return L.lesson&&LMAP[L.lesson]?L.lesson:null; }
  function subjOf(L){ const lid=lessonOf(L); if(lid) return LMAP[lid].subj; if(L.src==='video'){ const v=vid(L.ref); const c=v&&Tube.CATS.find(x=>x[0]===v.cat); if(c&&['ana','eng','law'].includes(c[2])) return c[2]; } return ['ana','eng','law'].includes(L.subj)?L.subj:null; }
  function titleOf(L){ if(L.src==='lesson'&&LMAP[L.ref]) return LMAP[L.ref].title; if(L.src==='video'){ const v=vid(L.ref); if(v) return v.title||'(คลิปไม่มีชื่อ)'; } return L.title||'(ไม่มีชื่อ)'; }
  function clip(s,n){ s=String(s||'').replace(/\s+/g,' ').trim(); return s.length>n?s.slice(0,n-1)+'…':s; }
  /* ประเด็นสำคัญสำหรับตรวจการทวนจำ: ใช้ของผู้เรียนก่อน ถ้าไม่มีดึงจากบทเรียน/โน้ตคลิป */
  function keysOf(L){
    const own=L.keys.split('\n').map(x=>x.trim()).filter(x=>x.length>1);
    if(own.length) return {list:own.slice(0,8).map(x=>clip(x,160)),from:'ประเด็นที่คุณเขียนเอง'};
    const lid=L.src==='video'?null:lessonOf(L); let out=[], from='';
    if(lid){ const l=LMAP[lid]; from='บทเรียน '+l.title;
      if(l.subj==='eng') out=String(l.formula||'').split('\n').concat(l.mistakes||[]).slice(0,6);
      else if(l.subj==='law') out=(l.principles||[]).slice(0,6);
      else out=(l.steps||[]).slice(0,6); }
    else if(L.src==='video'){ const v=vid(L.ref); if(v){ from='โน้ตของคุณในคลิปนี้'; ['formula','summary','vocab','example'].forEach(k=>String(v.notes[k]||'').split('\n').forEach(x=>out.push(x))); } }
    out=out.map(x=>String(x).trim()).filter(x=>x.length>1).slice(0,6).map(x=>clip(x,160));
    return {list:out,from}; }

  /* ---------- evidence ---------- */
  function learned(L){ if(L.learnDone) return L.learnDone; const lid=L.src==='lesson'?L.ref:null; if(lid&&S.lessons[lid]&&S.lessons[lid].read) return S.lessons[lid].read;
    if(L.src==='video'){ const v=vid(L.ref); if(v&&(v.complete||v.status!=='todo')) return v.finished||v.started||v.added||todayStr(); } return null; }
  const lastOf=a=>a.length?a[a.length-1]:null;
  function practiceList(L){ let a=L.prac.slice(); if(L.src==='video'){ const v=vid(L.ref); if(v) a=a.concat(v.quiz.map(q=>({d:q.d||(q.ts?new Date(q.ts).toLocaleDateString('en-CA'):''),ts:q.ts||0,score:q.score,n:q.n||0,kind:'ytquiz'}))); }
    return a.filter(x=>typeof x.score==='number').sort((p,q)=>(p.ts||0)-(q.ts||0)); }
  function explained(L){ const e=L.explain; return (e.text||'').trim().length>=80&&(!(e.gaps||'').trim()||!!e.gapsFixed); }
  function checks(L){ const t=todayStr(); const r=lastOf(L.recalls), p=lastOf(practiceList(L)), s=lastOf(L.sim); const subj=subjOf(L); const tgt=subj?TARGETS[subj]:75;
    return [!!learned(L), !!(r&&r.score>=70), explained(L), !!(p&&p.score>=70), !!(s&&s.score>=tgt)]; }
  function level(L){ const c=checks(L); let n=0; while(n<5&&c[n]) n++; return n; }
  /* ติดตัว: ผ่านครบ 5 ระดับ และทวนจำได้ ≥70% อีกครั้งหลังเรียนอย่างน้อย 7 วัน */
  function sticky(L){ if(level(L)<5) return false; const l=learned(L); if(!l) return false; return L.recalls.some(r=>r.score>=70&&dayDiff(l,r.d)>=7); }
  function due(L){ return !!L.next&&L.next<=todayStr(); }
  function nextStep(L){ const c=checks(L); if(due(L)) return 'recall'; const i=c.indexOf(false); if(i>=0) return STEPS[i][0];
    const lr=lastOf(L.reflects), ls=lastOf(L.sim); if(!lr||(ls&&ls.ts>lr.ts)) return 'reflect'; return 'recall'; }

  /* ---------- actions ---------- */
  function create(src,ref,o){ o=o||{}; if(src!=='own'){ const ex=K().loops.find(L=>L.src===src&&L.ref===ref); if(ex) return ex; }
    const L=fixLoop({id:'k'+uid(),src,ref:ref||null,title:o.title||'',subj:o.subj||null,lesson:o.lesson||null,created:todayStr(),learnDone:null,next:null,upd:now()});
    K().loops.unshift(L); save(); return L; }
  function scoreRecall(L,checked,text){ const t=todayStr(); const n=checked.length; const ok=checked.filter(Boolean).length; const score=n?Math.round(ok/n*100):0;
    L.recalls.push({d:t,ts:now(),score,n,ok,text:String(text||'').slice(0,3000)});
    if(score>=70){ L.box=Math.min(L.box+1,GAPS.length-1); } else L.box=0;
    L.next=addDays(t,score>=70?GAPS[L.box]:1); if(!L.learnDone) L.learnDone=learned(L)||t; touch(L); return score; }
  function onSessionDone(c){ if(!S.sk) return; const tot=c.ids.length; if(!tot) return; const ok=Object.values(c.ans).filter(a=>a&&a.ok).length; const score=pct(ok,tot); const t=todayStr();
    const sec=Math.round(((c.t1||now())-c.t0)/1000); const rec={d:t,ts:now(),score,n:tot,ok,sec,kind:c.kind};
    if(c.kind==='sksim'&&c.skid){ const L=L_(c.skid); if(L){ L.sim.push(rec); touch(L); } return; }
    if(c.kind==='skprac'&&c.skid){ const L=L_(c.skid); if(L){ L.prac.push(rec); touch(L); } return; }
    if(c.kind==='lesson'&&c.lesson){ K().loops.filter(L=>lessonOf(L)===c.lesson).forEach(L=>{ L.prac.push(rec); L.upd=now(); }); } }
  function simIds(L){ const lid=lessonOf(L), subj=subjOf(L); let ids=[], src='';
    if(lid&&LESSON_GEN[lid]){ for(let i=0;i<8;i++){ const k=LESSON_GEN[lid][i%LESSON_GEN[lid].length]; ids.push('g:'+k+':'+newSeed()+':'+(i<4?'B':'C')); } src='โจทย์คำนวณใหม่ของบท '+LMAP[lid].title; }
    else if(lid){ const qs=BANK.filter(q=>q.l===lid); const hard=shuffle(qs.filter(q=>q.lv!=='A')).concat(shuffle(qs.filter(q=>q.lv==='A'))); ids=hard.slice(0,10).map(q=>q.id); src='คลังข้อสอบของบท '+LMAP[lid].title; }
    if(ids.length<8&&subj){ const more=pickLevel(subj,'B',10).concat(pickLevel(subj,'C',6)).filter(id=>!ids.includes(id)); ids=ids.concat(more).slice(0,10); src+=(src?' + ':'')+'ข้อระดับกลาง/ยากของวิชา'+SUBJ[subj]; }
    return {ids:shuffle([...new Set(ids)]),src}; }
  function pracIds(L){ const subj=subjOf(L); if(!subj) return []; return pickLevel(subj,'A',4).concat(pickLevel(subj,'B',4)).slice(0,8); }

  /* ---------- AI (เฉพาะใน Claude) ---------- */
  async function aiExplain(L){ const el=document.getElementById('skAi'); if(!sampleFn||!el) return; el.hidden=false; el.textContent='ครูกำลังอ่านคำอธิบายของคุณ…';
    const kp=keysOf(L); const lid=lessonOf(L);
    const prompt='คุณเป็นครูติวสอบ ก.พ. ผู้เรียนพยายาม "อธิบายเรื่องนี้ให้มือใหม่ฟัง" ด้วยภาษาตัวเอง ช่วยตรวจเป็นภาษาไทยง่าย ๆ ไม่เกิน 200 คำ ข้อความธรรมดา\n'+
      'ตอบ 3 ส่วน: 1) ส่วนที่อธิบายถูกและชัด 2) ส่วนที่คลุมเครือ ผิด หรือขาด (ระบุเป็นข้อ) 3) คำถาม 1 ข้อให้ผู้เรียนลองตอบเพื่อปิดช่องว่าง\n'+
      'ยึดเฉพาะเนื้อหาอ้างอิงด้านล่าง ห้ามอ้างกฎหมายหรือมาตรานอกเนื้อหานี้ ถ้าไม่แน่ใจให้บอกว่าควรตรวจตัวบท\n\n'+
      'หัวข้อ: '+titleOf(L)+'\nเนื้อหาอ้างอิง: '+(kp.list.join(' / ')||'(ไม่มี)')+(lid?'\nบทเรียน: '+JSON.stringify(LMAP[lid]).slice(0,2500):'')+'\n\nคำอธิบายของผู้เรียน: '+L.explain.text.slice(0,2500);
    try{ const r=await sampleFn(prompt,{modelTier:'default',onText:({text})=>{ el.textContent=text; }}); el.textContent=r.text; L.explain.ai=String(r.text).slice(0,3000); touch(L); }
    catch(e){ el.textContent=e&&e.code==='not_granted'?'ยังไม่ได้อนุญาตให้ใช้ครู AI':'ครู AI ตอบไม่ได้ตอนนี้ ลองใหม่ภายหลัง'; } }

  /* ---------- views ---------- */
  const Bt=(act,id,l,cls,extra)=>'<button class="btn'+(cls?' '+cls:'')+'" data-sk="'+act+'" data-id="'+(id||'')+'"'+(extra||'')+'>'+l+'</button>';
  function lvPill(L){ const n=level(L); return sticky(L)?'<span class="pill ok">ติดตัวแล้ว</span>':'<span class="pill '+(n>=5?'ok':n>=3?'warn':'')+'">ระดับ '+n+'/5 · '+LV[n][0]+'</span>'; }
  function srcPill(L){ const s=subjOf(L); return (s?'<span class="pill '+s+'">'+SUBJ[s]+'</span>':'')+'<span class="pill">'+(L.src==='lesson'?'บทเรียน':L.src==='video'?'คลิป':'หัวข้อของฉัน')+'</span>'; }
  function loopMeter(L){ const c=checks(L); return '<div class="skmeter" aria-label="ความคืบหน้า 5 ระดับ">'+c.map((ok,i)=>'<i class="'+(ok?'on':'')+'" title="'+LV[i+1][0]+'"></i>').join('')+'</div>'; }
  function loopRow(L){ const ns=nextStep(L); const st=STEPS.find(s=>s[0]===ns);
    return '<button class="li skrow" data-sk="open" data-id="'+L.id+'"><div class="t"><b>'+esc(titleOf(L))+'</b><span>'+(due(L)?'<b style="color:var(--pencil)">ถึงนัดทวนจำวันนี้</b> · ':'')+'ขั้นต่อไป: '+st[1]+(L.next&&!due(L)?' · ทวนจำครั้งหน้า '+thDate(L.next):'')+'</span>'+loopMeter(L)+'</div><span class="muted">›</span></button>'; }
  function loopDiagram(){ return '<div class="skloop" aria-label="ลูปการเรียน 6 ขั้น">'+STEPS.map((s,i)=>'<span class="skstep"><b>'+s[1]+'</b><small>'+s[2]+'</small></span>'+(i<5?'<span class="skarr" aria-hidden="true">→</span>':'')).join('')+'<span class="skarr" aria-hidden="true">↺</span></div>'; }
  function activity(){ const t=todayStr(), from=addDays(t,-6); const inR=d=>d&&d>=from&&d<=t; let a={recall:0,explain:0,prac:0,sim:0,reflect:0};
    K().loops.forEach(L=>{ a.recall+=L.recalls.filter(r=>inR(r.d)).length; if(inR(L.explain.d)) a.explain++; a.sim+=L.sim.filter(r=>inR(r.d)).length; a.reflect+=L.reflects.filter(r=>inR(r.d)).length; });
    let ans=0; for(const [d,v] of Object.entries(S.days)) if(inR(d)) for(const x of Object.values(v)) ans+=x[0]||0; a.prac=ans;
    let vidSec=0; (S.yt&&S.yt.videos||[]).forEach(v=>{ for(const [d,s] of Object.entries(v.log||{})) if(inR(d)) vidSec+=s; });
    let reads=0; for(const L of Object.values(S.lessons)) if(inR(L.read)) reads++;
    return {a,vidMin:Math.round(vidSec/60),reads}; }

  function vDash(){ const ls=K().loops; const dueL=ls.filter(due); const t=todayStr();
    const by=[0,0,0,0,0,0]; ls.forEach(L=>by[level(L)]++); const st=ls.filter(sticky).length;
    const act=activity(); const A=act.a; const active=A.recall+A.explain+A.sim+A.reflect;
    const trap=(act.vidMin>=60||act.reads>=3)&&active<2;
    const list=ui.filter==='due'?dueL:ui.filter==='sticky'?ls.filter(sticky):ui.filter==='weak'?ls.filter(L=>level(L)<3):ls;
    return '<div class="card"><h1 style="font-size:1.25rem">ฝึกทักษะการเรียน</h1><p class="small" style="margin:0">อ่านหรือดูคลิปจบ ไม่ได้แปลว่าทำข้อสอบได้ ลูปนี้พาเปลี่ยนสิ่งที่เรียนเป็นทักษะที่ใช้ได้จริง ทีละหัวข้อ แล้ววนซ้ำจนติดตัว</p>'+loopDiagram()+
      '<details><summary class="small">ทำไมต้องเรียนแบบนี้</summary><ul class="small" style="margin:6px 0 0;padding-left:1.2em"><li><b>ทวนจากความจำ</b> (ปิดบทเรียนแล้วเขียนสิ่งที่จำได้) และ<b>เว้นระยะทบทวน</b> 1 → 3 → 7 → 14 → 30 วัน เป็นวิธีที่มีงานวิจัยรองรับชัดว่าช่วยให้จำได้นานกว่าการอ่านซ้ำ</li><li><b>อธิบายให้มือใหม่ฟัง</b> ช่วยให้เห็นจุดที่ตัวเองยังไม่เข้าใจจริง</li><li><b>ฝึกในสภาพคล้ายสอบจริง</b> (จับเวลา ไม่ดูเฉลย) ช่วยให้ทำได้ในวันสอบ ไม่ใช่แค่ตอนฝึก</li><li>หมายเหตุ: ตัวเลข "จำได้ 10% จากการอ่าน 90% จากการลงมือ" ในภาพพีระมิดการเรียนรู้เป็นตัวเลขที่แชร์กันแพร่หลาย แต่ไม่มีงานวิจัยรองรับตัวเลขนั้น ใช้เป็นแนวคิดได้ แต่อย่ายึดเป็นตัวเลขจริง</li></ul></details></div>'+
      '<div class="grid3 ytstats"><div class="stat"><b>'+dueL.length+'</b><span>ถึงนัดทวนจำวันนี้</span></div><div class="stat"><b>'+ls.length+'</b><span>หัวข้อที่กำลังฝึก</span></div><div class="stat"><b>'+st+'</b><span>ทักษะที่ติดตัวแล้ว</span></div></div>'+
      '<div class="card"><h3>7 วันที่ผ่านมา: รับข้อมูล vs ลงมือทำ</h3><div class="grid2 small"><div><b>รับข้อมูล</b><br>ดูคลิป '+act.vidMin+' นาที · เปิดอ่านบทเรียน '+act.reads+' บท</div><div><b>ลงมือทำ</b><br>ทวนจำ '+A.recall+' · อธิบาย '+A.explain+' · ทำโจทย์ '+A.prac+' ข้อ · จำลองสอบ '+A.sim+' · สะท้อนผล '+A.reflect+'</div></div>'+
      (trap?'<div class="note basic small"><b>ระวังกับดักการเรียน:</b> สัปดาห์นี้รับข้อมูลเยอะ แต่ยังแทบไม่ได้ทวนจำหรืออธิบายเลย ลองเลือก 1 หัวข้อที่เพิ่งเรียน แล้วทำขั้น "ทวนจำ" วันนี้</div>':'')+
      '<p class="small muted" style="margin:0">นับจากที่บันทึกในแอปนี้เท่านั้น (เวลาดูคลิปนับเฉพาะตอนเล่นในแอปหรือจับเวลาเอง)</p></div>'+
      '<div class="card"><div class="row"><h3 style="flex:1">หัวข้อที่กำลังฝึก</h3>'+Bt('new','','+ เริ่มหัวข้อใหม่','small pri')+'</div>'+(ui.newOpen?newForm():'')+
      (ls.length?'<div class="chips">'+[['all','ทั้งหมด'],['due','ถึงนัด'],['weak','ระดับต่ำกว่า 3'],['sticky','ติดตัวแล้ว']].map(([k,l])=>'<button class="chip" data-sk="filter" data-id="'+k+'" aria-pressed="'+(ui.filter===k)+'">'+l+'</button>').join('')+'</div>'+
        '<div class="small muted">ระดับ: '+LV.slice(1).map((x,i)=>(i+1)+' '+x[0]+' ('+by[i+1]+')').join(' · ')+'</div><div class="list">'+(list.map(loopRow).join('')||'<p class="small muted" style="margin:0">ไม่มีรายการในตัวกรองนี้</p>')+'</div>'
       :'<p class="small muted" style="margin:0">ยังไม่มีหัวข้อ เริ่มจากบทเรียนที่ครูแนะนำ หรือคลิปที่เพิ่งดูจบ ทำทีละ 1–2 หัวข้อต่อวันก็พอ</p>'+suggestStart())+'</div>'; }
  function suggestStart(){ const recs=[]; for(const s of ['eng','law','ana']){ const l=LESSONS.find(l=>l.subj===s&&!lessonMastered(l.id)&&lessonUnlocked(l.id)); if(l) recs.push(l); }
    return recs.length?'<div class="list">'+recs.map(l=>'<button class="li" data-sk="start" data-src="lesson" data-id="'+l.id+'"><span class="pill '+l.subj+'">'+SUBJ[l.subj]+'</span><div class="t"><b>'+esc(l.title)+'</b><span>เริ่มลูปจากบทนี้</span></div><span class="muted">›</span></button>').join('')+'</div>':''; }
  function newForm(){ const s=ui.newSrc; const vs=(S.yt&&S.yt.videos||[]);
    const lsel='<select id="skNewLesson">'+['eng','law','ana'].map(sj=>'<optgroup label="'+SUBJ[sj]+'">'+LESSONS.filter(l=>l.subj===sj).map(l=>'<option value="'+l.id+'">'+esc(l.title)+'</option>').join('')+'</optgroup>').join('')+'</select>';
    return '<div class="note ref"><div class="chips">'+[['lesson','จากบทเรียน'],['video','จากคลิป YouTube'],['own','หัวข้อของฉันเอง']].map(([k,l])=>'<button class="chip" data-sk="newsrc" data-id="'+k+'" aria-pressed="'+(s===k)+'">'+l+'</button>').join('')+'</div>'+
      (s==='lesson'?'<label class="small" for="skNewLesson">บทเรียน</label>'+lsel:
       s==='video'?(vs.length?'<label class="small" for="skNewVid">คลิป</label><select id="skNewVid">'+vs.map(v=>'<option value="'+v.u+'">'+esc(clip(v.title||v.vid,70))+'</option>').join('')+'</select>':'<p class="small muted" style="margin:0">ยังไม่มีคลิปในเมนู "คลิป" เพิ่มคลิปก่อน</p>'):
       '<label class="small" for="skNewTitle">ชื่อหัวข้อ</label><input type="text" id="skNewTitle" placeholder="เช่น หลักไล่เบี้ย มาตรา 8"><label class="small" for="skNewSubj">วิชา</label><select id="skNewSubj">'+['eng','law','ana'].map(x=>'<option value="'+x+'">'+SUBJ[x]+'</option>').join('')+'</select><label class="small" for="skNewLink">เชื่อมกับบทเรียน (เพื่อใช้ข้อสอบของบทในขั้นฝึกและจำลองสอบ)</label><select id="skNewLink"><option value="">— ไม่เชื่อม —</option>'+LESSONS.map(l=>'<option value="'+l.id+'">'+esc(SUBJ[l.subj]+' · '+l.title)+'</option>').join('')+'</select>')+
      '<div class="row">'+Bt('create','','เริ่มลูป','pri small')+Bt('new','','ยกเลิก','small')+'</div></div>'; }

  function vLoop(){ const L=L_(viewArg); if(!L) return '<div class="card"><p>ไม่พบหัวข้อนี้</p><button class="btn" data-nav="skill">กลับ</button></div>';
    const step=ui.step||nextStep(L); const c=checks(L); const lid=lessonOf(L);
    const head='<button class="btn ghost" data-nav="skill" style="align-self:flex-start">‹ ฝึกทักษะการเรียน</button><div class="card"><div class="row" style="gap:6px">'+srcPill(L)+lvPill(L)+'</div><h2>'+esc(titleOf(L))+'</h2>'+loopMeter(L)+
      '<p class="small muted" style="margin:0">'+(L.next?'ทวนจำครั้งหน้า '+thDate(L.next)+(due(L)?' (ถึงนัดแล้ว)':''):'ยังไม่ได้ทวนจำ')+' · วนครบแล้ว '+L.cycles+' รอบ'+(lid&&L.src!=='lesson'?' · เชื่อมกับบท '+esc(LMAP[lid].title):'')+'</p>'+
      '<div class="chips sktabs" role="tablist">'+STEPS.map(([k,l],i)=>'<button class="chip" data-sk="step" data-id="'+k+'" aria-pressed="'+(step===k)+'">'+(i<5&&c[i]?'✓ ':'')+l+'</button>').join('')+'</div></div>';
    const P={learn:pLearn,recall:pRecall,explain:pExplain,practice:pPractice,sim:pSim,reflect:pReflect}[step]||pLearn;
    return head+P(L)+(ui.msg?'<div class="note ref small">'+esc(ui.msg)+'</div>':'')+
      '<details class="card"'+(ui.del===L.id?' open':'')+'><summary class="small">จัดการหัวข้อนี้</summary><p class="small muted">ลบเฉพาะบันทึกของลูปนี้ (ทวนจำ อธิบาย สะท้อนผล) ไม่ลบสถิติข้อสอบ บทเรียน หรือคลิป</p>'+(ui.del===L.id?'<div class="row">'+Bt('delno',L.id,'ยกเลิก','small')+Bt('delyes',L.id,'ยืนยันลบ','small','')+'</div>':Bt('delask',L.id,'ลบหัวข้อนี้','small ghost'))+'</details>'; }
  const box=(h,b)=>'<div class="card"><h3>'+h+'</h3>'+b+'</div>';
  function pLearn(L){ const kp=keysOf(L); const lid=L.src==='lesson'?L.ref:lessonOf(L); const v=L.src==='video'?vid(L.ref):null; const ld=learned(L);
    return box('ขั้น 1 · เรียนโดยมีคำถามในใจ','<p class="small" style="margin:0">ก่อนอ่านหรือดู ตั้งคำถาม 1 ข้อที่อยากตอบให้ได้ แล้วหยุดพักหลังแต่ละประเด็นสำคัญ</p>'+
      '<label class="small" for="skQ">คำถามที่อยากตอบให้ได้หลังเรียน</label><input type="text" id="skQ" data-skf="q" data-id="'+L.id+'" value="'+esc(L.q)+'" placeholder="เช่น เมื่อไหร่ใช้ had + V3 แทน V2">'+
      '<div class="row">'+(lid?'<button class="btn small" data-act="lesson" data-id="'+lid+'">เปิดบทเรียน</button>':'')+(v?'<button class="btn small" data-yt="open" data-u="'+v.u+'">เปิดคลิป</button><button class="btn small" data-yt="notes" data-u="'+v.u+'">เขียนโน้ตคลิป</button>':'')+
        (ld?'<span class="pill ok">เรียนแล้ว '+thDate(ld)+'</span>':Bt('learned',L.id,'อ่าน/ดูจบแล้ว','small pri'))+'</div>'+
      '<h4 style="margin:8px 0 0">ประเด็นสำคัญที่ต้องจำได้ (ใช้ตรวจตอนทวนจำ)</h4>'+(kp.list.length?'<ol class="small" style="margin:0;padding-left:1.2em">'+kp.list.map(k=>'<li>'+esc(k)+'</li>').join('')+'</ol><p class="small muted" style="margin:0">ที่มา: '+esc(kp.from)+'</p>':'<p class="small" style="margin:0;color:var(--bad)">ยังไม่มีประเด็นสำคัญ เขียนเองด้านล่างอย่างน้อย 2 ข้อ'+(L.src==='video'?' หรือเขียนโน้ตคลิป (สรุป/สูตร/คำศัพท์) ก่อน':'')+'</p>')+
      '<details'+(kp.list.length?'':' open')+'><summary class="small">เขียนประเด็นสำคัญเอง (บรรทัดละ 1 ข้อ ใช้แทนของระบบ)</summary><textarea id="skKeys" rows="4" data-skf="keys" data-id="'+L.id+'">'+esc(L.keys)+'</textarea><p class="small muted" style="margin:0" id="skSaved">พิมพ์แล้วบันทึกอัตโนมัติ</p></details>'); }
  function pRecall(L){ const kp=keysOf(L); const rc=ui.rc&&ui.rc.id===L.id?ui.rc:null; const hist=L.recalls.slice(-5).reverse();
    const intro='<p class="small" style="margin:0"><b>ปิดบทเรียนและโน้ตก่อน</b> แล้วเขียนทุกอย่างที่จำได้ด้วยคำของตัวเอง ไม่ต้องสวย จากนั้นค่อยเปิดดูประเด็นสำคัญแล้วติ๊กว่าข้อไหนเขียนถึงแล้ว</p>';
    let body;
    if(!kp.list.length) body='<p class="small" style="color:var(--bad);margin:0">ต้องมีประเด็นสำคัญก่อน ไปที่ขั้น 1 แล้วเขียนประเด็นสำคัญ</p><button class="btn small" data-sk="step" data-id="learn">ไปขั้น 1</button>';
    else if(!rc||rc.phase==='write') body=intro+(L.q?'<p class="small" style="margin:0">คำถามของคุณ: <b>'+esc(L.q)+'</b></p>':'')+'<label class="small" for="skRc">สิ่งที่จำได้ (โดยไม่เปิดดู)</label><textarea id="skRc" rows="6" placeholder="เขียนทุกอย่างที่นึกออก">'+esc(rc?rc.text:'')+'</textarea>'+Bt('rccheck',L.id,'ตรวจกับประเด็นสำคัญ','pri');
    else body='<div class="note small" style="white-space:pre-wrap">'+esc(rc.text)+'</div><p class="small" style="margin:0">เทียบกับที่เขียนไว้ ติ๊กเฉพาะข้อที่คุณเขียนถึงแล้วจริง (ความหมายตรง ไม่ต้องตรงคำ)</p><div class="list">'+kp.list.map((k,i)=>'<button class="li" data-sk="rctoggle" data-id="'+L.id+'" data-n="'+i+'" aria-pressed="'+!!rc.chk[i]+'"><span class="dot '+(rc.chk[i]?'ok':'')+'"></span><div class="t"><span style="color:var(--ink)">'+esc(k)+'</span></div><span class="small">'+(rc.chk[i]?'จำได้':'ยังไม่ได้')+'</span></button>').join('')+'</div>'+
      '<div class="row">'+Bt('rcback',L.id,'กลับไปเขียนต่อ','small')+Bt('rcsave',L.id,'บันทึกผลทวนจำ','pri')+'</div><p class="small muted" style="margin:0">คุณเป็นคนติ๊กเอง ระบบไม่ได้อ่านตรวจคำตอบ ให้ซื่อตรงกับตัวเอง เพราะผลนี้ใช้นัดวันทวนครั้งต่อไป</p>';
    return box('ขั้น 2 · ทวนจากความจำ (Active Recall)',body)+
      (hist.length?box('ประวัติการทวนจำ','<div class="tblw"><table><tr><th>วันที่</th><th>จำได้</th><th>หลังเรียน</th></tr>'+hist.map(r=>'<tr><td>'+thDate(r.d)+'</td><td class="n">'+r.ok+'/'+r.n+' ('+r.score+'%)</td><td class="n">'+(learned(L)?dayDiff(learned(L),r.d)+' วัน':'—')+'</td></tr>').join('')+'</table></div><p class="small muted" style="margin:0">จำได้ ≥ 70% → เว้นระยะนานขึ้น (1 → 3 → 7 → 14 → 30 วัน) · ต่ำกว่านั้น → ทวนใหม่พรุ่งนี้</p>'):''); }
  function pExplain(L){ const e=L.explain; const n=(e.text||'').trim().length;
    return box('ขั้น 3 · อธิบายให้มือใหม่ฟัง','<ol class="small" style="margin:0;padding-left:1.2em"><li>เลือกแนวคิดเดียวจากหัวข้อนี้</li><li>อธิบายเหมือนสอนเพื่อนที่ไม่เคยเรียน ใช้ภาษาง่าย มีตัวอย่าง 1 ข้อ</li><li>สังเกตตรงที่อธิบายแล้วติด หรือต้องใช้คำกว้าง ๆ</li><li>กลับไปอ่านเฉพาะจุดนั้น แล้วอธิบายใหม่</li></ol>'+
      '<label class="small" for="skEx">คำอธิบายของฉัน</label><textarea id="skEx" rows="7" data-skf="explain.text" data-id="'+L.id+'" placeholder="สมมติว่ากำลังสอนเพื่อนที่ไม่รู้เรื่องนี้เลย">'+esc(e.text)+'</textarea>'+
      '<p class="small muted" style="margin:0" id="skCount">'+n+' ตัวอักษร '+(n<80?'(ต้องอย่างน้อย 80 ตัวอักษรจึงนับว่าผ่านขั้นนี้)':'')+'</p>'+
      '<label class="small" for="skGap">จุดที่อธิบายแล้วติด / ยังไม่ชัด (บรรทัดละ 1 จุด)</label><textarea id="skGap" rows="3" data-skf="explain.gaps" data-id="'+L.id+'" placeholder="เช่น ยังแยกไม่ออกว่าเมื่อไหร่ใช้ for กับ since">'+esc(e.gaps)+'</textarea>'+
      '<div id="skGapFix">'+gapFix(L)+'</div>'+
      '<p class="small muted" style="margin:0" id="skSaved">พิมพ์แล้วบันทึกอัตโนมัติ</p>'+
      (sampleFn?Bt('ai',L.id,'ให้ครู AI ช่วยหาจุดที่ยังไม่ชัด','small')+'<div class="note ai small" id="skAi"'+(e.ai?'':' hidden')+'>'+esc(e.ai||'')+'</div><p class="small muted" style="margin:0">คำติชมจาก AI ใช้ประกอบ ตรวจกับบทเรียนเสมอ และไม่ได้ใช้คิดระดับทักษะ</p>':'<p class="small muted" style="margin:0">ครู AI ช่วยตรวจคำอธิบายได้เมื่อเปิดแอปใน Claude ในเว็บแอปให้ตรวจเองกับประเด็นสำคัญในขั้น 1</p>')); }
  function gapFix(L){ const e=L.explain; return (e.gaps||'').trim()?(e.gapsFixed?'<span class="pill ok">อ่านจุดที่ติดใหม่แล้ว '+thDate(e.gapsFixed)+'</span>':Bt('gapfix',L.id,'กลับไปอ่านจุดที่ติดแล้ว และอธิบายใหม่ได้','small')):''; }
  function pPractice(L){ const lid=lessonOf(L); const v=L.src==='video'?vid(L.ref):null; const list=practiceList(L).slice(-6).reverse(); const subj=subjOf(L);
    return box('ขั้น 4 · ฝึกทำโจทย์','<p class="small" style="margin:0">เริ่มจากโจทย์ง่าย ดูเฉลยละเอียดทันที แล้วค่อยเพิ่มความยาก ผ่านขั้นนี้เมื่อแบบฝึกล่าสุดได้ 70% ขึ้นไป</p><div class="row">'+
      (lid?'<button class="btn pri small" data-act="lessonq" data-id="'+lid+'">ทำแบบฝึกท้ายบท ('+esc(LMAP[lid].title)+')</button>':'')+
      (v?'<button class="btn small" data-yt="quiz" data-u="'+v.u+'">ทำ Quiz ของคลิปนี้</button>':'')+
      (!lid&&subj?Bt('prac',L.id,'ฝึก 8 ข้อ ง่าย→กลาง วิชา'+SUBJ[subj],'small pri'):'')+'</div>'+
      (!lid&&!v&&!subj?'<p class="small muted" style="margin:0">หัวข้อนี้ยังไม่ได้เชื่อมกับบทเรียนหรือวิชา จึงยังไม่มีโจทย์ให้ฝึก</p>':'')+
      (!lid&&subj?'<p class="small muted" style="margin:0">ยังไม่ได้เชื่อมกับบทเรียน โจทย์จึงมาจากคลังทั้งวิชา ไม่ได้ตรงหัวข้อนี้ทั้งหมด'+(v?' (เชื่อมบทได้ที่โน้ตคลิป › เชื่อมกับบทเรียน)':'')+'</p>':'')+
      (list.length?'<div class="tblw"><table><tr><th>วันที่</th><th>แบบฝึก</th><th>คะแนน</th></tr>'+list.map(r=>'<tr><td>'+esc(r.d?thDate(r.d):'')+'</td><td class="small">'+({lesson:'แบบฝึกท้ายบท',skprac:'ฝึกรายวิชา',ytquiz:'Quiz คลิป'}[r.kind]||r.kind)+'</td><td class="n">'+r.score+'%</td></tr>').join('')+'</table></div>':'<p class="small muted" style="margin:0">ยังไม่มีผลฝึก</p>')); }
  function pSim(L){ const subj=subjOf(L); const tgt=subj?TARGETS[subj]:75; const list=L.sim.slice(-5).reverse(); const sp=simIds(L);
    const mk=subj?S.mocks.slice().reverse().find(m=>m[subj]&&m[subj][1]):null;
    return box('ขั้น 5 · จำลองสถานการณ์สอบ','<p class="small" style="margin:0">ทำแบบสอบจริง: จับเวลา '+Math.round(SEC_PER_Q/60*10)/10+' นาที/ข้อ (เท่ากับสอบจริง 100 ข้อ 3 ชม.) ไม่ดูเฉลยจนส่ง เน้นโจทย์ระดับกลาง–ยาก ผ่านเมื่อได้ถึงเป้า '+tgt+'%</p>'+
      (sp.ids.length?Bt('sim',L.id,'เริ่มจำลองสอบ '+sp.ids.length+' ข้อ · '+fmtT(sp.ids.length*SEC_PER_Q),'pri')+'<p class="small muted" style="margin:0">โจทย์จาก: '+esc(sp.src)+'</p>':'<p class="small muted" style="margin:0">ยังไม่มีโจทย์สำหรับหัวข้อนี้ เชื่อมกับบทเรียนหรือเลือกวิชาก่อน</p>')+
      (list.length?'<div class="tblw"><table><tr><th>วันที่</th><th>คะแนน</th><th>เวลา</th><th>เป้า</th></tr>'+list.map(r=>'<tr><td>'+thDate(r.d)+'</td><td class="n">'+r.ok+'/'+r.n+' ('+r.score+'%)</td><td class="n">'+fmtT(r.sec||0)+'</td><td>'+(r.score>=tgt?'<span class="pill ok">ถึงเป้า</span>':'<span class="pill warn">ต่ำกว่า '+(tgt-r.score)+'%</span>')+'</td></tr>').join('')+'</table></div>':'')+
      (mk?'<p class="small muted" style="margin:0">Mock ล่าสุด ('+thDate(mk.d)+') วิชา'+SUBJ[subj]+' ได้ '+pct(mk[subj][0],mk[subj][1])+'% · Mock คือการจำลองสอบเต็มรูปแบบทุกหัวข้อ ทำได้ที่แท็บ "ทำข้อสอบ"</p>':'<p class="small muted" style="margin:0">เมื่อพร้อมหลายหัวข้อแล้ว ทำ Mock 100 ข้อที่แท็บ "ทำข้อสอบ" เพื่อจำลองสอบเต็มรูปแบบ</p>')); }
  function pReflect(L){ const r=lastOf(L.recalls), p=lastOf(practiceList(L)), s=lastOf(L.sim); const lid=lessonOf(L);
    const mis=lid?S.mistakes.filter(m=>!m.fixed&&m.l===lid):[]; const hist=L.reflects.slice(-3).reverse();
    return box('ขั้น 6 · สะท้อนผลและแก้จุดอ่อน','<div class="small">หลักฐานรอบนี้: ทวนจำ '+(r?r.score+'%':'—')+' · ฝึก '+(p?p.score+'%':'—')+' · จำลองสอบ '+(s?s.score+'%':'—')+(lid?' · ข้อผิดที่ยังไม่แก้ในบทนี้ '+mis.length+' ข้อ':'')+'</div>'+
      (mis.length?'<button class="btn small" data-nav="review">เปิดสมุดข้อผิด</button>':'')+
      '<label class="small" for="skR1">1. วันนี้ได้เรียนรู้อะไร</label><textarea id="skR1" rows="2"></textarea>'+
      '<div class="small">2. อธิบายเรื่องนี้ได้โดยไม่เปิดดูไหม</div><div class="chips">'+[['yes','ได้'],['part','ได้บางส่วน'],['no','ยังไม่ได้']].map(([k,l])=>'<button class="chip" data-sk="rfx" data-id="'+L.id+'" data-n="'+k+'" aria-pressed="'+(ui.rfx===k)+'">'+l+'</button>').join('')+'</div>'+
      '<label class="small" for="skR3">3. จะนำไปใช้วันนี้อย่างไร (เช่น ทำโจทย์ 10 ข้อ / สอนเพื่อน / ทำ Mock)</label><textarea id="skR3" rows="2"></textarea>'+
      '<label class="small" for="skR4">ผิดตรงไหน และครั้งหน้าจะทำต่างจากเดิมอย่างไร</label><textarea id="skR4" rows="2"></textarea>'+
      Bt('rsave',L.id,'บันทึกและเริ่มรอบใหม่','pri')+
      (hist.length?'<details><summary class="small">บันทึกที่ผ่านมา ('+L.reflects.length+')</summary>'+hist.map(x=>'<div class="note small"><b>'+thDate(x.d)+'</b> · อธิบายเองได้: '+({yes:'ได้',part:'บางส่วน',no:'ยังไม่ได้'}[x.self]||'—')+'\n'+esc(x.learned||'')+(x.apply?'\nนำไปใช้: '+esc(x.apply):'')+(x.fix?'\nแก้: '+esc(x.fix):'')+'</div>').join('')+'</details>':'')); }

  /* ---------- cards for other screens ---------- */
  function homeCard(){ if(!S.sk) return ''; const ls=K().loops; const d=ls.filter(due);
    if(!ls.length) return '<div class="card"><h3>ฝึกทักษะการเรียน</h3><p class="small" style="margin:0">อ่านจบไม่เท่ากับทำได้ ลองวนลูป เรียน → ทวนจำ → อธิบาย → ฝึก → จำลองสอบ → สะท้อนผล กับ 1 หัวข้อ</p><button class="btn" data-nav="skill">เริ่มฝึก</button></div>';
    return '<div class="card"><div class="row"><h3 style="flex:1">ฝึกทักษะการเรียน</h3><span class="small muted">ติดตัวแล้ว '+ls.filter(sticky).length+'/'+ls.length+'</span></div>'+
      (d.length?'<div class="list">'+d.slice(0,3).map(loopRow).join('')+'</div>':'<p class="small muted" style="margin:0">วันนี้ไม่มีหัวข้อที่ถึงนัดทวนจำ</p>')+'<button class="btn" data-nav="skill">เปิดลูปการเรียน</button></div>'; }
  function lessonCard(id){ if(!S.sk) return ''; const L=K().loops.find(x=>x.src==='lesson'&&x.ref===id);
    return '<div class="card"><h3>เปลี่ยนบทนี้ให้เป็นทักษะ</h3>'+(L?'<div class="row" style="gap:6px">'+lvPill(L)+'</div>'+loopMeter(L)+'<button class="btn" data-sk="open" data-id="'+L.id+'">เปิดลูปของบทนี้ · ขั้นต่อไป: '+STEPS.find(s=>s[0]===nextStep(L))[1]+'</button>':
      '<p class="small" style="margin:0">อ่านจบแล้วลองปิดบทเรียน แล้วเขียนสิ่งที่จำได้ อธิบายให้มือใหม่ฟัง ฝึก และจำลองสอบ</p><button class="btn" data-sk="start" data-src="lesson" data-id="'+id+'">เริ่มลูปการเรียนบทนี้</button>')+'</div>'; }
  function videoCard(u){ if(!S.sk) return ''; const L=K().loops.find(x=>x.src==='video'&&x.ref===u);
    return '<div class="card"><h3>ดูจบแล้ว ทำให้ติดตัว</h3>'+(L?'<div class="row" style="gap:6px">'+lvPill(L)+'</div>'+loopMeter(L)+'<button class="btn" data-sk="open" data-id="'+L.id+'">เปิดลูปของคลิปนี้</button>':
      '<p class="small" style="margin:0">ดูคลิปอย่างเดียวจำได้ไม่นาน เริ่มลูปเพื่อทวนจำจากโน้ต อธิบายเอง ฝึก และจำลองสอบ</p><button class="btn" data-sk="start" data-src="video" data-id="'+u+'">เริ่มลูปจากคลิปนี้</button>')+'</div>'; }
  function resultCard(c){ if(!S.sk||!c) return ''; let L=null;
    if((c.kind==='sksim'||c.kind==='skprac')&&c.skid) L=L_(c.skid); else if(c.kind==='lesson'&&c.lesson) L=K().loops.find(x=>lessonOf(x)===c.lesson);
    if(!L) return ''; return '<div class="card"><p class="small" style="margin:0">บันทึกผลนี้ไว้ในลูป "'+esc(titleOf(L))+'" แล้ว · '+(c.kind==='sksim'?'ขั้นต่อไปคือสะท้อนผล: ผิดตรงไหน จะแก้อย่างไร':'')+'</p><div class="row" style="gap:6px">'+lvPill(L)+'</div><button class="btn pri" data-sk="open" data-id="'+L.id+'"'+(c.kind==='sksim'?' data-step="reflect"':'')+'>กลับไปที่ลูป</button></div>'; }

  /* ---------- events ---------- */
  function val(id){ const e=document.getElementById(id); return e?e.value:''; }
  function click(b,d){ const a=d.sk; const L=d.id?L_(d.id):null; if(a!=='rctoggle') ui.msg='';
    if(a==='open'){ ui.step=d.step||null; ui.rc=null; ui.rfx=null; ui.del=null; go('skl',d.id); return; }
    if(a==='step'){ ui.step=d.id; render(); window.scrollTo(0,0); return; }
    if(a==='filter'){ ui.filter=d.id; render(); return; }
    if(a==='new'){ ui.newOpen=!ui.newOpen; render(); return; }
    if(a==='newsrc'){ ui.newSrc=d.id; render(); return; }
    if(a==='start'){ const L2=create(d.src,d.id); ui.step=null; ui.rc=null; go('skl',L2.id); return; }
    if(a==='create'){ let L2=null; if(ui.newSrc==='lesson'){ const id=val('skNewLesson'); if(id) L2=create('lesson',id); }
      else if(ui.newSrc==='video'){ const u=val('skNewVid'); if(u) L2=create('video',u); }
      else { const t=val('skNewTitle').trim(); if(!t){ toast('ตั้งชื่อหัวข้อก่อน'); return; } L2=create('own',null,{title:t.slice(0,120),subj:val('skNewSubj'),lesson:val('skNewLink')||null}); }
      if(!L2){ toast('เลือกรายการก่อน'); return; } ui.newOpen=false; ui.step='learn'; go('skl',L2.id); return; }
    if(!L) return;
    if(a==='learned'){ L.learnDone=todayStr(); if(!L.next) L.next=addDays(todayStr(),1); touch(L); toast('บันทึกแล้ว พรุ่งนี้ลองทวนจากความจำ (หรือทำขั้นทวนจำทันทีก็ได้)'); ui.step='recall'; render(); return; }
    if(a==='rccheck'){ const t=val('skRc').trim(); if(t.length<10){ toast('เขียนสิ่งที่จำได้ก่อน อย่างน้อยสั้น ๆ 1–2 ประโยค'); return; } ui.rc={id:L.id,phase:'check',text:t,chk:[]}; render(); return; }
    if(a==='rcback'){ if(ui.rc) ui.rc.phase='write'; render(); return; }
    if(a==='rctoggle'){ if(ui.rc){ const n=+d.n; ui.rc.chk[n]=!ui.rc.chk[n]; } render(); return; }
    if(a==='rcsave'){ const kp=keysOf(L); const chk=kp.list.map((_,i)=>!!(ui.rc&&ui.rc.chk[i])); const sc=scoreRecall(L,chk,ui.rc?ui.rc.text:''); ui.rc=null;
      ui.msg='ทวนจำได้ '+sc+'% · ทวนครั้งหน้า '+thDate(L.next)+(sc<70?' · ข้อที่ยังจำไม่ได้ ให้กลับไปอ่านเฉพาะจุดนั้น แล้วลองอธิบายในขั้น 3':' · ต่อไปลองอธิบายให้มือใหม่ฟังในขั้น 3'); ui.step=sc>=70&&!explained(L)?'explain':'recall'; render(); return; }
    if(a==='gapfix'){ L.explain.gapsFixed=todayStr(); L.explain.d=todayStr(); touch(L); render(); return; }
    if(a==='ai'){ if((L.explain.text||'').trim().length<30){ toast('เขียนคำอธิบายก่อน'); return; } aiExplain(L); return; }
    if(a==='prac'){ const ids=pracIds(L); if(!ids.length){ toast('ยังไม่มีโจทย์สำหรับหัวข้อนี้'); return; } startSession({kind:'skprac',title:'ฝึก: '+titleOf(L),ids,mode:'learn',skid:L.id}); return; }
    if(a==='sim'){ const sp=simIds(L); if(!sp.ids.length){ toast('ยังไม่มีโจทย์สำหรับหัวข้อนี้'); return; } startSession({kind:'sksim',title:'จำลองสอบ: '+titleOf(L),ids:sp.ids,mode:'exam',limit:sp.ids.length*SEC_PER_Q,lesson:lessonOf(L),skid:L.id}); return; }
    if(a==='rfx'){ ui.rfx=d.n; render(); return; }
    if(a==='rsave'){ const r1=val('skR1').trim(), r3=val('skR3').trim(), r4=val('skR4').trim(); if(!r1&&!r4){ toast('เขียนอย่างน้อยข้อ 1 หรือสิ่งที่จะแก้'); return; }
      L.reflects.push({d:todayStr(),ts:now(),learned:r1.slice(0,1500),self:ui.rfx||null,apply:r3.slice(0,1000),fix:r4.slice(0,1500)}); L.cycles++;
      if(ui.rfx==='no'||ui.rfx==='part'){ L.next=todayStr(); }
      ui.rfx=null; touch(L); ui.step=null; ui.msg='บันทึกแล้ว เริ่มรอบที่ '+(L.cycles+1)+(L.next&&L.next<=todayStr()?' · ลองทวนจำอีกครั้งวันนี้':' · ทวนจำครั้งหน้า '+thDate(L.next||addDays(todayStr(),1))); render(); return; }
    if(a==='delask'){ ui.del=L.id; render(); return; }
    if(a==='delno'){ ui.del=null; render(); return; }
    if(a==='delyes'){ K().loops=K().loops.filter(x=>x.id!==L.id); ui.del=null; save(); go('skill'); toast('ลบหัวข้อแล้ว'); return; }
  }
  document.addEventListener('input',e=>{ const t=e.target; if(!t||!t.dataset||!t.dataset.skf) return; const L=L_(t.dataset.id); if(!L) return; const f=t.dataset.skf; const v=t.value.slice(0,4000);
    if(f==='explain.text'){ L.explain.text=v; L.explain.d=todayStr(); const c=document.getElementById('skCount'); if(c){ const n=v.trim().length; c.textContent=n+' ตัวอักษร '+(n<80?'(ต้องอย่างน้อย 80 ตัวอักษรจึงนับว่าผ่านขั้นนี้)':''); } }
    else if(f==='explain.gaps'){ L.explain.gaps=v; L.explain.gapsFixed=null; const g=document.getElementById('skGapFix'); if(g) g.innerHTML=gapFix(L); }
    else if(f==='q'||f==='keys') L[f]=v;
    touch(L); const s=document.getElementById('skSaved'); if(s) s.textContent='บันทึกอัตโนมัติแล้ว · '+new Date().toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'}); });

  return {blank,migrate,merge,validate,count,view:vDash,loop:vLoop,click,onSessionDone,homeCard,lessonCard,videoCard,resultCard,level,sticky,checks,keysOf,ui,create};
})();
