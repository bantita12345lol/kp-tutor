/* ===== เว็บแอป: ค้นหา · ตั้งค่า · คู่มือ =====
   โหลดก่อน script.js · ใช้ตัวแปรของ script.js เฉพาะตอนถูกเรียก (หลังโหลดครบ) */

/* ---------- ธีม (เก็บใน localStorage เพราะเป็นค่าตั้งค่าเล็ก ๆ ไม่ใช่ข้อมูลการเรียน) ---------- */
const THEME_KEY='kp-tutor-theme';
/* ค่าเริ่มต้น = สว่าง (อ่านง่ายบนมือถือ แม้เครื่องตั้งโหมดมืด) */
function getTheme(){ try{ return localStorage.getItem(THEME_KEY)||'light'; }catch(e){ return 'light'; } }
function setTheme(t){ try{ localStorage.setItem(THEME_KEY,t); }catch(e){} applyTheme(); }
function applyTheme(){ const t=getTheme(); const r=document.documentElement; if(t==='auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme',t);
  const dark=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
  const m=document.querySelector('meta[name="theme-color"]:not([media])'); if(m) m.setAttribute('content',dark?'#16211F':'#0E6E62'); }

/* ---------- ค้นหา ---------- */
let srch={q:'',subj:'all',type:'all',lv:'all'};
const normQ=s=>String(s||'').toLowerCase().normalize('NFC');
let LESSON_TEXT=null;
function lessonText(l){ if(!LESSON_TEXT){ LESSON_TEXT={}; LESSONS.forEach(x=>LESSON_TEXT[x.id]=normQ(JSON.stringify(x))); } return LESSON_TEXT[l.id]; }
function hl(text,q){ const t=String(text||''); if(!q) return esc(t); const i=normQ(t).indexOf(q); if(i<0) return esc(t); return esc(t.slice(0,i))+'<mark>'+esc(t.slice(i,i+q.length))+'</mark>'+esc(t.slice(i+q.length)); }
function snippet(text,q,n){ const t=String(text||'').replace(/\s+/g,' '); const i=normQ(t).indexOf(q); if(i<0) return t.slice(0,n); const a=Math.max(0,i-30); return (a?'…':'')+t.slice(a,a+n); }
function searchResults(){
  const q=normQ(srch.q.trim()); const lvOnly=q.length<2&&srch.lv!=='all'; if(q.length<2&&!lvOnly) return '<p class="small muted" style="margin:0">พิมพ์อย่างน้อย 2 ตัวอักษร เช่น <i>passive</i>, <i>วินัย</i>, <i>ร้อยละ</i></p>';
  const okS=s=>srch.subj==='all'||s===srch.subj; const out=[]; let total=0;
  if(!lvOnly&&srch.lv==='all'&&(srch.type==='all'||srch.type==='lesson')){
    const ls=LESSONS.filter(l=>okS(l.subj)&&lessonText(l).includes(q)); total+=ls.length;
    if(ls.length) out.push('<h3>บทเรียน ('+ls.length+')</h3><div class="list">'+ls.slice(0,30).map(l=>'<button class="li" data-act="lesson" data-id="'+l.id+'"><span class="pill '+l.subj+'">'+SUBJ[l.subj]+'</span><div class="t"><b>'+hl(l.title,q)+'</b><span>'+hl(l.th,q)+'</span></div><span class="muted">›</span></button>').join('')+'</div>');
  }
  if(lvOnly||srch.type==='all'||srch.type==='q'){
    const mis=new Set(S.mistakes.filter(m=>!m.fixed).map(m=>m.id));
    const qs=BANK.filter(x=>okS(x.s)&&(srch.lv==='all'||x.lv===srch.lv)&&(lvOnly||normQ(x.q).includes(q)||normQ(x.t).includes(q)||x.ch.some(c=>normQ(c).includes(q)))); total+=qs.length;
    if(qs.length) out.push('<h3>ข้อสอบในคลัง ('+qs.length+')</h3><div class="list">'+qs.slice(0,40).map(x=>{ const sn=S.seen[x.id];
      return '<button class="li" data-act="sq" data-id="'+x.id+'"><span class="pill '+x.s+'">'+SUBJ[x.s]+'</span><div class="t"><b>'+hl(snippet(x.q,q,90),q)+'</b><span>'+esc(x.t)+' · '+(LV_TH[x.lv]||x.lv)+(sn?' · ทำแล้ว '+sn[0]+' ครั้ง ถูก '+sn[1]:' · ยังไม่เคยทำ')+(mis.has(x.id)?' · อยู่ในสมุดข้อผิด':'')+'</span></div><span class="muted">›</span></button>'; }).join('')+'</div>'+(qs.length>40?'<p class="small muted" style="margin:0">แสดง 40 ข้อแรก พิมพ์คำให้เจาะจงขึ้นเพื่อกรอง</p>':''));
  }
  if(!lvOnly&&srch.lv==='all'&&(srch.type==='all'||srch.type==='card')){
    const cs=[]; [['eng',CARDS_ENG],['law',CARDS_LAW]].forEach(([k,deck])=>{ if(!okS(k)) return; deck.forEach((c,i)=>{ if(c.slice(0,3).some(v=>normQ(v).includes(q))) cs.push([k,i,c]); }); }); total+=cs.length;
    if(cs.length) out.push('<h3>Flashcards ('+cs.length+')</h3><div class="list">'+cs.slice(0,30).map(([k,i,c])=>'<button class="li" data-act="scard" data-id="'+k+i+'"><span class="pill '+k+'">'+(k==='eng'?'คำศัพท์':'กฎหมาย')+'</span><div class="t"><b>'+hl(c[0],q)+'</b><span id="sc-'+k+i+'" hidden>'+hl(c[2],q)+(k==='eng'&&c[3]?' · <i>'+esc(c[3])+'</i>':'')+(k==='law'&&c[3]==='check'?' · ควรเปิดตัวบทยืนยัน':'')+'</span></div><span class="small muted">แตะดู</span></button>').join('')+'</div>');
  }
  if(!lvOnly&&srch.lv==='all'&&srch.type==='all'&&(srch.subj==='all')){ const y=Tube.searchHTML(q); total+=y.n; if(y.n) out.push(y.html); }
  if(!total) return '<p class="small muted" style="margin:0">ไม่พบ "'+esc(srch.q)+'" ลองคำอื่น หรือเปลี่ยนตัวกรอง</p>';
  return out.join('');
}
function paintSearch(){ const el=document.getElementById('srchOut'); if(el) el.innerHTML=searchResults(); }
function vSearch(){
  const chip=(f,v,l)=>'<button class="chip" data-sf="'+f+'" data-v="'+v+'" aria-pressed="'+(srch[f]===v)+'">'+l+'</button>';
  return '<div class="card"><h2>ค้นหา</h2><label class="small" for="srchBox">ค้นบทเรียน ข้อสอบ และ Flashcards</label><input type="search" id="srchBox" enterkeyhint="search" autocomplete="off" placeholder="เช่น present perfect, ระเบียบบริหาร, อนุกรม" value="'+esc(srch.q)+'">'+
   '<div class="chips" role="group" aria-label="วิชา">'+chip('subj','all','ทุกวิชา')+chip('subj','eng',SUBJ.eng)+chip('subj','law',SUBJ.law)+chip('subj','ana',SUBJ.ana)+'</div>'+
   '<div class="chips" role="group" aria-label="ประเภท">'+chip('type','all','ทุกประเภท')+chip('type','lesson','บทเรียน')+chip('type','q','ข้อสอบ')+chip('type','card','Flashcards')+'</div>'+
   '<div class="chips" role="group" aria-label="ระดับความยาก">'+chip('lv','all','ทุกระดับ')+chip('lv','A','ง่าย')+chip('lv','B','กลาง')+chip('lv','C','ยาก')+'</div>'+
   '<p class="small muted" style="margin:0">เลือกระดับแล้วไม่ต้องพิมพ์ก็ได้ จะแสดงรายการข้อสอบระดับนั้น</p></div>'+
   '<div class="card" id="srchOut" aria-live="polite">'+searchResults()+'</div>'+
   '<p class="small muted" style="margin:0">โจทย์คิดวิเคราะห์ส่วนใหญ่สร้างใหม่ทุกครั้งจากสูตร จึงค้นได้เฉพาะข้อในคลังคงที่ ฝึกรายหัวข้อได้ที่แท็บ "ทำข้อสอบ"</p>';
}
document.addEventListener('input',e=>{ if(e.target&&e.target.id==='srchBox'){ srch.q=e.target.value; paintSearch(); } });

/* ---------- ตั้งค่า ---------- */
function vSettings(){
  const th=getTheme(); const P=window.PWA||{}; const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const installed=typeof IS_STANDALONE==='function'&&IS_STANDALONE();
  const seg=(v,l)=>'<button data-theme="'+v+'" aria-pressed="'+(th===v)+'">'+l+'</button>';
  return '<div class="card"><h2>ตั้งค่า</h2>'+
   '<div class="row"><b style="flex:1">ธีม</b><div class="seg" role="group" aria-label="ธีม">'+seg('light','สว่าง')+seg('dark','มืด')+seg('auto','ตามเครื่อง')+'</div></div>'+
   '<div class="row"><b style="flex:1">โหมดทำข้อสอบเริ่มต้น</b>'+modeSeg()+'</div>'+
   '<div class="row"><div style="flex:1"><b>โปรไฟล์และเวลาเรียน</b><div class="small muted">'+(S.profile?'เรียนวันละ '+S.profile.hours+' ชม.':'ยังไม่ได้ประเมิน')+'</div></div><button class="btn" data-act="reprofile">ประเมินใหม่</button></div>'+
   '<p class="small muted" style="margin:0">ประเมินใหม่จะเปลี่ยนเฉพาะโปรไฟล์ คะแนนและสมุดข้อผิดยังอยู่ครบ</p></div>'+
   (window.KPSync&&!IN_CLAUDE?KPSync.card():'')+
   '<div class="card"><h3>ติดตั้งเป็นแอป</h3>'+
   (installed?'<p class="small" style="margin:0"><span class="pill ok">ติดตั้งแล้ว</span> กำลังเปิดจากหน้าจอหลัก</p>':
    P.canInstall?'<p class="small" style="margin:0">ติดตั้งลงหน้าจอหลัก เปิดเต็มจอเหมือนแอป และใช้ได้แม้ไม่มีอินเทอร์เน็ต</p><button class="btn pri" data-act="install">ติดตั้งแอป</button>':
    ios?'<ol class="small" style="margin:0;padding-left:1.2em"><li>เปิดหน้านี้ใน <b>Safari</b></li><li>แตะปุ่ม <b>แชร์</b> (สี่เหลี่ยมมีลูกศรขึ้น)</li><li>เลือก <b>เพิ่มไปยังหน้าจอโฮม</b> แล้วแตะ <b>เพิ่ม</b></li><li>เปิดแอปจากไอคอน แล้ว <b>Import ไฟล์สำรอง</b> ในแอปนั้น (ข้อมูลใน Safari กับแอปบนหน้าจอหลักแยกกัน)</li></ol>':
    '<p class="small" style="margin:0">Android Chrome: เมนู ⋮ › <b>ติดตั้งแอป</b> หรือ <b>เพิ่มลงในหน้าจอหลัก</b> · คอมพิวเตอร์ (Chrome/Edge): ไอคอนติดตั้งในแถบที่อยู่</p>')+'</div>'+
   '<div class="card"><h3>เวอร์ชันและการอัปเดต</h3><div class="tblw"><table><tr><td>แอป</td><td class="num">'+APP.version+'</td></tr><tr><td>Schema ข้อมูล</td><td class="num">'+APP.schema+'</td></tr><tr><td>ไฟล์ออฟไลน์</td><td class="small">'+(P.status?esc(P.status()):'ไม่มี (เปิดแบบไฟล์ หรือเบราว์เซอร์ไม่รองรับ)')+'</td></tr></table></div>'+
   (P.check?'<button class="btn" data-act="chkupd">ตรวจหาเวอร์ชันใหม่</button>':'')+
   '<p class="small muted" style="margin:0">เมื่อมีเวอร์ชันใหม่ จะมีแถบแจ้งด้านบน กด "อัปเดต" แล้วแอปจะบันทึกข้อมูลก่อนโหลดใหม่ การอัปเดตเปลี่ยนเฉพาะไฟล์แอป ไม่แตะข้อมูลการเรียนใน IndexedDB</p></div>'+
   '<div class="card"><h3>พื้นที่เก็บข้อมูล</h3><p class="small" style="margin:0" id="quota">'+storageLine()+'</p>'+
   (navigator.storage&&navigator.storage.persist?'<button class="btn" data-act="persist">ขอให้เบราว์เซอร์เก็บข้อมูลถาวร</button>'+(bk.persist!=null?'<p class="small" style="margin:0">'+(bk.persist?'<span class="pill ok">เบราว์เซอร์อนุญาตแล้ว</span>':'<span class="pill warn">เบราว์เซอร์ยังไม่อนุญาต</span> สำรองไฟล์สม่ำเสมอ')+'</p>':''):'')+
   '<div class="grid2"><button class="btn" data-nav="backup">Backup Center</button><button class="btn" data-nav="help">คู่มือการใช้งาน</button></div></div>';
}
async function paintQuota(){ try{ if(view!=='settings'||!navigator.storage||!navigator.storage.estimate) return; const e=await navigator.storage.estimate(); const p=navigator.storage.persisted?await navigator.storage.persisted():null; const el=document.getElementById('quota'); if(el) el.innerHTML=esc(storageLine())+'<br>ใช้ไป '+(e.usage/1048576).toFixed(1)+' MB จาก '+(e.quota/1048576).toFixed(0)+' MB'+(p!=null?' · '+(p?'เก็บถาวรแล้ว':'ยังไม่ได้เก็บถาวร'):''); }catch(e){} }

/* ---------- คู่มือ ---------- */
function vHelp(){
  const sec=(t,b)=>'<details class="card"><summary>'+t+'</summary><div class="small" style="margin-top:8px">'+b+'</div></details>';
  return '<div class="card"><h2>คู่มือการใช้งาน</h2><p class="small muted" style="margin:0">แตะหัวข้อเพื่ออ่าน · คู่มือฉบับเต็มอยู่ใน README ของโปรเจกต์</p></div>'+
   sec('ฝึกทักษะการเรียน (Learning Loop)','<ol style="margin:0;padding-left:1.2em"><li>เปิดจาก บทเรียน › ฝึกทักษะการเรียน หรือปุ่ม "เริ่มลูป" ในหน้าบทเรียน/คลิป</li><li><b>เรียน:</b> ตั้งคำถามในใจก่อนอ่าน แล้วกด "อ่าน/ดูจบแล้ว"</li><li><b>ทวนจำ:</b> ปิดบทเรียน เขียนสิ่งที่จำได้ แล้วติ๊กเทียบกับประเด็นสำคัญ ระบบนัดทวนครั้งต่อไป 1 → 3 → 7 → 14 → 30 วัน</li><li><b>อธิบาย:</b> เขียนอธิบายให้มือใหม่ฟัง และจดจุดที่ติด แล้วกลับไปอ่านจุดนั้น</li><li><b>ฝึก:</b> แบบฝึกท้ายบท / Quiz คลิป ผ่านที่ 70%</li><li><b>จำลองสอบ:</b> จับเวลาเท่าสอบจริง ไม่ดูเฉลย ผ่านเมื่อถึงเป้าวิชา</li><li><b>สะท้อนผล:</b> ตอบ 3 คำถาม แล้วเริ่มรอบใหม่</li></ol><p style="margin:6px 0 0">ระดับ 1–5 คิดจากหลักฐานในแอป ไม่ใช่การให้คะแนนตัวเอง "ติดตัวแล้ว" = ผ่านครบ 5 ระดับ และทวนจำได้ ≥ 70% หลังเรียนอย่างน้อย 7 วัน การติ๊กตอนทวนจำเป็นการตรวจเอง ระบบไม่ได้อ่านคำตอบ</p>')+
   sec('YouTube Learning Tracker (เมนู "คลิป")','<ol style="margin:0;padding-left:1.2em"><li>Video Library › + เพิ่มคลิป แล้ววางลิงก์จาก YouTube เลือกหมวดหมู่</li><li>To Watch › เริ่มเรียน: ในเว็บแอปดูในหน้าแอปได้ ระบบนับเวลาและจำตำแหน่งที่หยุดไว้ ถ้าดูในแอป YouTube ให้กด "เริ่มจับเวลาเรียน" และกรอกนาทีที่หยุดไว้เอง</li><li>ดูจบแล้วกด "ย้ายไปดูแล้ว" ยืนยันว่าดูจบจริง และเลือกระดับความเข้าใจ</li><li>ตอบคำถามอธิบายด้วยภาษาตัวเอง เขียนโน้ต และทำ Quiz คะแนนความเข้าใจ = Quiz 50% + อธิบายเอง 30% + ประเมินตนเอง 20%</li><li>ไม่เข้าใจ/ลืม → ย้ายไปดูซ้ำ ใส่เหตุผลและ Timestamp เมื่อผ่าน Quiz ≥ 60% แล้วกด "เข้าใจแล้ว"</li></ol><p style="margin:6px 0 0">แอปตรวจไม่ได้ว่าดูคลิปใน YouTube ไปแล้ว · Quiz จากคลังแอปไม่ได้สร้างจากเนื้อหาคลิป · ข้อมูลคลิปอยู่ในไฟล์สำรองและซิงก์ไปเครื่องอื่นด้วย</p>')+
   sec('เริ่มต้นใช้งาน','<ol style="margin:0;padding-left:1.2em"><li>ตอบแบบประเมิน 3 ข้อ (พื้นอังกฤษ กฎหมาย เวลาเรียน)</li><li>ทำแบบวัดพื้นฐาน 14 ข้อ ระบบจะจัดลำดับบทเรียนให้</li><li>ทุกวัน: หน้า "วันนี้" › ทำชุดวันนี้ 3 วิชา › ทบทวนข้อผิดที่ถึงนัด</li><li>Learning Mode เฉลย A–H ทันที · Exam Mode จับเวลาและเฉลยตอนส่ง</li></ol>')+
   sec('ติดตั้งบน iPhone / iPad','<ol style="margin:0;padding-left:1.2em"><li>เปิดลิงก์ด้วย <b>Safari</b> (Chrome บน iPhone เพิ่มลงหน้าจอได้ใน iOS ใหม่ ๆ แต่ Safari แน่นอนที่สุด)</li><li>แตะ <b>แชร์</b> › <b>เพิ่มไปยังหน้าจอโฮม</b> › <b>เพิ่ม</b></li><li>เปิดจากไอคอน "ครู ก.พ." บนหน้าจอหลัก</li><li><b>สำคัญ:</b> ข้อมูลในแอปบนหน้าจอหลักแยกจาก Safari ให้ Import ไฟล์สำรองในแอปที่ติดตั้งแล้ว และใช้แอปนั้นเป็นหลัก</li></ol>')+
   sec('ติดตั้งบน Android / คอมพิวเตอร์','<p style="margin:0">Android Chrome: เมนู ⋮ › ติดตั้งแอป · Chrome/Edge บนคอมพิวเตอร์: ไอคอนติดตั้งท้ายแถบที่อยู่ หรือปุ่ม "ติดตั้งแอป" ในหน้าตั้งค่า</p>')+
   sec('ข้อมูลเก็บที่ไหน ปลอดภัยไหม','<p style="margin:0">ข้อมูลการเรียนเก็บใน IndexedDB ของเบราว์เซอร์บนเครื่องนี้ (สำรองซ้ำใน LocalStorage) ไม่ถูกส่งไปที่เซิร์ฟเวอร์ใด เว็บไซต์มีแค่ไฟล์แอป ไม่มีข้อมูลของคุณ<br>สถานะบันทึกที่หัวจอ: <b>Saving…</b> กำลังเขียน · <b>Saved</b> เขียนสำเร็จจริง · <b>Save failed</b> เขียนไม่ได้ (ให้ Export ทันที) · <b>Last saved</b> เวลาที่บันทึกล่าสุด</p>')+
   sec('สำรองและย้ายเครื่อง','<ol style="margin:0;padding-left:1.2em"><li>เครื่องเดิม: แผน › Backup Center › <b>Export Full Backup</b> ได้ไฟล์ KP_Tutor_Backup_วันที่.json</li><li>ส่งไฟล์ไปเครื่องใหม่ (AirDrop, LINE Keep, Google Drive, อีเมล)</li><li>เครื่องใหม่: Backup Center › <b>Import Backup</b> › ตรวจตัวอย่าง › เลือก <b>Merge</b> (รวม) หรือ <b>Replace All</b> (แทนที่)</li><li>ถ้าพลาด กด "ย้อนกลับไปก่อนการนำเข้า" ได้ 1 ครั้ง</li></ol><p style="margin:6px 0 0">ไฟล์สำรองจาก Artifact ใน Claude และไฟล์ Standalone เวอร์ชันก่อน นำเข้าได้ทันที (schema เดียวกัน)</p>')+
   sec('ซิงก์ข้ามเครื่องอัตโนมัติ (Supabase)','<p style="margin:0">ทำครั้งเดียว: สร้างโปรเจกต์ Supabase ฟรี › รัน SQL สร้างตาราง › นำ Project URL และ publishable/anon key มาใส่ที่ <b>ตั้งค่า › ซิงก์ข้ามเครื่อง</b> › สมัครบัญชีด้วยอีเมล แล้วเข้าสู่ระบบด้วยบัญชีเดียวกันทุกเครื่อง (ขั้นตอนละเอียดอยู่ใน docs/SUPABASE_SETUP.md)</p><ul style="margin:6px 0 0;padding-left:1.2em"><li>สถานะที่หัวจอ: ☁ ซิงก์แล้ว · รอซิงก์ · ซิงก์ไม่สำเร็จ</li><li>ออฟไลน์ใช้ได้ปกติ ข้อมูลจะส่งเมื่อกลับมาออนไลน์</li><li>แก้ทั้งสองเครื่องก่อนซิงก์: ระบบรวมข้อมูลให้ ไม่ทิ้งฝั่งใด</li><li>ก่อนรับข้อมูลจากคลาวด์ ระบบเก็บสำเนาไว้ 1 ชุด ย้อนกลับได้</li><li>ล้างข้อมูล (Clear Data) ในเครื่องหนึ่ง จะซิงก์ไปเครื่องอื่นด้วย</li><li>ยังควร Export ไฟล์สำรองเป็นระยะ</li></ul>')+
   sec('ใช้งานแบบออฟไลน์','<p style="margin:0">หลังเปิดแอปครั้งแรกขณะมีเน็ต ไฟล์แอป บทเรียน คลังข้อสอบ และฟอนต์จะถูกเก็บไว้ในเครื่อง ทำข้อสอบ ทบทวน และ Export ได้โดยไม่ต้องมีเน็ต · ที่ต้องใช้เน็ต: ดาวน์โหลดเวอร์ชันใหม่ · ครู AI ใช้ได้เฉพาะเมื่อเปิดใน Claude</p>')+
   sec('อัปเดตเวอร์ชัน','<p style="margin:0">เมื่อมีเวอร์ชันใหม่ แถบด้านบนจะบอก "มีเวอร์ชันใหม่" กด <b>อัปเดต</b> แอปจะบันทึกข้อมูลก่อนแล้วโหลดใหม่ ข้อมูลการเรียนไม่หาย ถ้าไม่เห็นแถบ ไปที่ ตั้งค่า › ตรวจหาเวอร์ชันใหม่</p>')+
   sec('ข้อจำกัดที่ควรรู้','<ul style="margin:0;padding-left:1.2em"><li>ซิงก์อัตโนมัติต้องตั้งค่า Supabase ก่อน ถ้าไม่ตั้ง ใช้ Export/Import</li><li>iPhone: ถ้าไม่เปิดเว็บใน Safari นานหลายสัปดาห์ Safari อาจล้างข้อมูลเว็บ แอปบนหน้าจอหลักปลอดภัยกว่า แต่ควร Export ทุกสัปดาห์</li><li>ล้างประวัติเบราว์เซอร์ / ลบแอปจากหน้าจอหลัก = ข้อมูลในเครื่องหาย</li><li>ครู AI ("อธิบายอีกแบบ", "ถามครู") ไม่มีในเว็บแอป ใช้เฉลย A–H และบทเรียนแทน</li></ul>')+
   '<button class="btn ghost" data-nav="settings" style="align-self:flex-start">‹ ตั้งค่า</button>';
}
