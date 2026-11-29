// ชุดทดสอบอัตโนมัติ (Playwright + Chromium) ที่ใช้ทำ docs/TEST_REPORT.md · ต้องแก้ path SRC/OLD ก่อนรัน
const {chromium}=require('playwright'); const fs=require('fs'); const path=require('path'); const {execSync,spawn}=require('child_process');
const SRC=process.env.APP_DIR||require('path').resolve(__dirname,'..'); const T=process.env.OUT_DIR||require('os').tmpdir()+'/kp-e2e';require('fs').mkdirSync(T,{recursive:true}); const SITE=T+'/site'; const DL=T+'/dl'; const PROF=T+'/profile';
const OLD=process.env.OLD_STANDALONE||'KP_Tutor_Standalone.html';
const R=[]; const rec=(n,ok,note='')=>{R.push({n,res:ok?'PASS':'FAIL',note:String(note)}); console.log((ok?'PASS':'FAIL')+' | '+n+' | '+note);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 execSync(`rm -rf ${SITE} ${DL} ${PROF}; mkdir -p ${SITE} ${DL}; cp -r ${SRC} ${SITE}/kp-tutor; rm -rf ${SITE}/kp-tutor/.git`);
 const srv=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{cwd:SITE,stdio:'ignore'}); await sleep(800);
 const URL='http://127.0.0.1:8765/kp-tutor/';
 const errors=[];
 // ---------- 0. make a backup with the OLD v1.2.0 standalone ----------
 let oldBackup;
 { const b=await chromium.launch(); const ctx=await b.newContext({acceptDownloads:true}); const p=await ctx.newPage();
   await p.goto('file://'+OLD); await p.waitForSelector('[data-ob]');
   for(const k of ['eng','law','hours']) await p.click(`[data-ob="${k}"][data-v="0"]`);
   await p.click('[data-act="obsave"]'); await p.waitForSelector('[data-act="daily"]');
   await p.click('[data-act="daily"][data-s="eng"]'); await p.waitForSelector('[data-ans]');
   if(await p.$('[data-mode="learn"]')) {}
   for(let i=0;i<4;i++){ await p.click('[data-ans="3"]'); await sleep(150); const n=await p.$('[data-act="next"]'); if(n) await n.click(); await sleep(150);} 
   await sleep(800);
   await p.evaluate(()=>go('backup')); await p.waitForSelector('[data-act="bk-export"]');
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('.card [data-act="bk-export"]')]);
   oldBackup=DL+'/old_'+d.suggestedFilename(); await d.saveAs(oldBackup); await b.close();
   const j=JSON.parse(fs.readFileSync(oldBackup,'utf8'));
   rec('สร้างไฟล์สำรองจากแอปเดิม v1.2.0 (Standalone) เพื่อใช้ทดสอบการย้ายข้อมูล', j.appVersion==='1.2.0'&&j.metadata.records.answers>=4, 'answers='+j.metadata.records.answers+', mistakes='+j.metadata.records.mistakes);
 }
 const b=await chromium.launchPersistentContext(PROF,{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'allow'});
 let p=b.pages()[0]||await b.newPage();
 const hook=pg=>{ pg.on('pageerror',e=>errors.push('pageerror: '+e.message)); pg.on('console',m=>{ if(m.type()==='error') errors.push('console: '+m.text()); }); };
 hook(p);
 const cnt=async()=>p.evaluate(()=>countRecords(S));
 const idbCnt=async()=>p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('kp-tutor',1);q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('state');g.onsuccess=()=>{const s=JSON.parse(g.result||'{}');r(s.days?countRecords(migrate(s)):null);};};}));
 // 1 open
 await p.goto(URL); await p.waitForSelector('[data-ob]');
 rec('1. เปิดเว็บไซต์ผ่าน http (จำลอง GitHub Pages ที่ path /kp-tutor/)', true, URL);
 const sw=await p.evaluate(async()=>{ const r=await navigator.serviceWorker.ready; return !!r.active; });
 await p.reload(); await p.waitForSelector('[data-ob]');
 const ctrl=await p.evaluate(()=>!!navigator.serviceWorker.controller);
 rec('Service Worker ลงทะเบียนและควบคุมหน้า', sw&&ctrl, 'active='+sw+' controller='+ctrl);
 // manifest / installability via CDP
 const cdp=await b.newCDPSession(p); const inst=await cdp.send('Page.getInstallabilityErrors').catch(e=>({err:e.message}));
 const man=await cdp.send('Page.getAppManifest').catch(e=>({err:e.message}));
 rec('Manifest ถูกต้อง และ Chrome ถือว่าติดตั้งได้ (installability errors = 0)', inst.installabilityErrors&&inst.installabilityErrors.length===0, JSON.stringify(inst.installabilityErrors||inst)+' · manifest errors='+JSON.stringify((man.errors||[]).map(e=>e.message)));
 // fonts
 const fonts=await p.evaluate(async()=>{ await document.fonts.ready; return [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family+' '+f.weight); });
 rec('ฟอนต์ฝังในแอปโหลดได้ (ไม่พึ่ง Google Fonts)', fonts.some(f=>f.includes('IBM Plex Sans Thai')), [...new Set(fonts)].join(', '));
 // 2 import old backup (replace) into fresh app
 await p.goto(URL+'#backup'); await p.waitForSelector('[data-act="bk-export"]');
 await p.evaluate(()=>{bk.pending='import';}); 
 await p.setInputFiles('#bkFile',oldBackup); await p.waitForSelector('[data-act="bk-ask"]');
 const prevTxt=await p.textContent('#app');
 await p.click('[data-act="bk-ask"][data-m="replace"]'); await p.click('[data-act="bk-apply"]'); await sleep(500);
 let c=await cnt(); const oldJ=JSON.parse(fs.readFileSync(oldBackup,'utf8'));
 rec('13. Import JSON จากแอปเดิม v1.2.0 (Preview → Confirm → Replace All) ข้อมูลครบ', c.answers===oldJ.metadata.records.answers&&c.mistakes===oldJ.metadata.records.mistakes&&prevTxt.includes('ในไฟล์'), 'answers='+c.answers+' mistakes='+c.mistakes);
 rec('โปรไฟล์จากไฟล์สำรองถูกนำเข้า (ไม่ต้องประเมินใหม่)', await p.evaluate(()=>!!S.profile));
 // 7 add data: answer questions
 await p.goto(URL+'#home'); await p.waitForSelector('[data-act="daily"]');
 await p.click('[data-act="daily"][data-s="law"]'); await p.waitForSelector('[data-ans]');
 await p.evaluate(()=>{ if(S.cur) S.cur.mode='learn'; render(); });
 for(let i=0;i<5;i++){ await p.click('[data-ans="1"]'); await sleep(120); const n=await p.$('[data-act="next"]'); if(n) await n.click(); await sleep(120);} 
 await sleep(700);
 const st=await p.textContent('#saveSt'); c=await cnt(); const ic=await idbCnt();
 rec('7. เพิ่มข้อมูล (ตอบข้อสอบ) บันทึกลง IndexedDB จริง และสถานะเป็น Saved', c.answers===oldJ.metadata.records.answers+5&&ic.answers===c.answers&&/Saved/.test(st), 'answers='+c.answers+' idb='+ic.answers+' status="'+st+'"');
 // 8 edit: set cause on mistake
 const mid=await p.evaluate(()=>{ const m=S.mistakes.find(x=>!x.fixed); return m&&m.id; });
 await p.evaluate(id=>{ const m=S.mistakes.find(x=>x.id===id&&!x.fixed); m.cause='อ่านโจทย์ผิด/ข้ามคำสำคัญ'; save(); },mid);
 // use UI instead where possible: cause chips in quiz result page
 await sleep(600);
 const causeSaved=await p.evaluate(id=>new Promise(r=>{const q=indexedDB.open('kp-tutor',1);q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('state');g.onsuccess=()=>{const s=JSON.parse(g.result);r((s.mistakes.find(x=>x.id===id&&!x.fixed)||{}).cause);};};}),mid);
 rec('8. แก้ไขข้อมูล (ระบุสาเหตุข้อผิด) แล้วบันทึก', causeSaved==='อ่านโจทย์ผิด/ข้ามคำสำคัญ', 'cause='+causeSaved+' (ตั้งค่าผ่านฟังก์ชันของแอป ไม่ใช่การแตะชิปบนจอ)');
 // 10 refresh
 const before=await cnt(); await p.reload(); await p.waitForSelector('#app .card'); await sleep(600); let after=await cnt();
 rec('10. Refresh หน้า ข้อมูลยังอยู่', before.answers===after.answers&&before.mistakes===after.mistakes, 'answers '+before.answers+' → '+after.answers);
 // 11 close and reopen
 await b.close();
 const b2=await chromium.launchPersistentContext(PROF,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true}); p=b2.pages()[0]||await b2.newPage(); hook(p);
 await p.goto(URL); await p.waitForSelector('#app .card'); await sleep(800); after=await cnt();
 rec('11. ปิดเบราว์เซอร์แล้วเปิดใหม่ ข้อมูลยังอยู่', before.answers===after.answers, 'answers='+after.answers);
 // navigation & buttons
 const views=['home','learn','practice','review','plan','backup','search','settings','help'];
 const navOk=[]; for(const v of ['home','learn','practice','review','plan']){ await p.click(`.nav [data-nav="${v}"]`); await sleep(150); navOk.push((await p.evaluate(()=>view))===v); }
 await p.click('.hbtn[data-nav="search"]'); navOk.push(await p.evaluate(()=>view==='search'));
 await p.click('.hbtn[data-nav="settings"]'); navOk.push(await p.evaluate(()=>view==='settings'));
 rec('5. Navigation: แถบล่าง 5 เมนู + ปุ่มค้นหา/ตั้งค่า', navOk.every(Boolean), navOk.join(','));
 // overflow check across widths
 const over=[]; for(const [w,h] of [[320,640],[390,844],[844,390],[768,1024],[1280,800]]){ await p.setViewportSize({width:w,height:h}); for(const v of views){ await p.evaluate(v=>go(v),v); await sleep(80); const o=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth); if(o>0) over.push(w+'x'+h+':'+v+'+'+o); } }
 await p.setViewportSize({width:390,height:844});
 rec('ไม่มี Horizontal Overflow ทั้ง 9 หน้า ที่ 320/390/844 แนวนอน/768/1280 px', over.length===0, over.join(' ')||'0 หน้าที่ล้น');
 // tap target size
 await p.evaluate(()=>go('home')); await sleep(100);
 const small=await p.evaluate(()=>[...document.querySelectorAll('.btn,.nav button,.hbtn,.li,.opt')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height<40;}).length);
 rec('ปุ่มหลักสูง ≥ 40px (กดง่ายบนมือถือ)', small===0, 'ปุ่มที่เล็กกว่า: '+small);
 // search
 await p.evaluate(()=>go('search')); await p.fill('#srchBox','passive'); await sleep(200);
 const sr=await p.textContent('#srchOut'); await p.click('[data-sf="type"][data-v="lesson"]'); const sr2=await p.textContent('#srchOut');
 await p.fill('#srchBox','วินัย'); await p.click('[data-sf="subj"][data-v="law"]'); await p.click('[data-sf="type"][data-v="all"]'); await sleep(100); const sr3=await p.textContent('#srchOut');
 rec('ค้นหา + กรองตามวิชา/ประเภท', /บทเรียน/.test(sr)&&!/ข้อสอบในคลัง/.test(sr2)&&/ข้อสอบในคลัง|บทเรียน/.test(sr3), sr.slice(0,60).replace(/\s+/g,' ')+' | law: '+sr3.slice(0,60).replace(/\s+/g,' '));
 const sq=await p.$('[data-act="sq"]'); if(sq){ await sq.click(); await p.waitForSelector('[data-ans]'); }
 rec('เปิดข้อสอบจากผลค้นหาเพื่อฝึกได้', !!sq&&await p.evaluate(()=>view==='quiz'&&S.cur.kind==='search'));
 // review filter
 await p.evaluate(()=>{go('review');}); await p.click('[data-rev="all"]'); await p.click('[data-revs="eng"]'); const rv=await p.evaluate(()=>[...document.querySelectorAll('#app table tr td .pill')].map(e=>e.textContent));
 rec('กรองสมุดข้อผิดตามวิชา', rv.length>0&&rv.every(t=>t==='ภาษาอังกฤษ'), rv.length+' แถว');
 // theme
 await p.evaluate(()=>go('settings')); await p.click('[data-theme="dark"]'); const th=await p.evaluate(()=>document.documentElement.dataset.theme+'/'+getComputedStyle(document.body).backgroundColor);
 await p.reload(); await p.waitForSelector('#app .card'); const th2=await p.evaluate(()=>document.documentElement.dataset.theme);
 await p.evaluate(()=>{go('settings');}); await p.click('[data-theme="auto"]');
 rec('ตั้งค่าธีม (มืด) และจำค่าหลังรีเฟรช', th.startsWith('dark')&&th2==='dark', th+' → '+th2);
 const helpN=await p.evaluate(()=>{go('help'); return document.querySelectorAll('#app details').length;});
 rec('หน้า Help / คู่มือ', helpN>=8, helpN+' หัวข้อ');
 // 12 export JSON
 await p.evaluate(()=>go('backup'));
 const [d1]=await Promise.all([p.waitForEvent('download'),p.click('.card .grid2 [data-act="bk-export"]')]); const f1=DL+'/'+d1.suggestedFilename(); await d1.saveAs(f1); const j1=JSON.parse(fs.readFileSync(f1,'utf8')); await sleep(300);
 rec('12. Export JSON (ชื่อไฟล์มีวันที่ + schemaVersion)', /^KP_Tutor_Backup_\d{4}-\d{2}-\d{2}\.json$/.test(d1.suggestedFilename())&&j1.schemaVersion===2&&j1.metadata.source==='web-app'&&j1.metadata.records.answers===after.answers, d1.suggestedFilename()+' · answers='+j1.metadata.records.answers+' · source='+j1.metadata.source);
 const lb=await p.evaluate(()=>S.meta.lastBackup);
 rec('บันทึกวันที่ Backup ล่าสุด', !!lb, lb);
 // partial + csv
 if(!(await p.$('details[open] [data-act="bk-scope"]'))) await p.click('details summary:has-text("Export เฉพาะหมวด")');
 const [d2]=await Promise.all([p.waitForEvent('download'),p.click('[data-act="bk-scope"][data-k="mistakes"]')]); const f2=DL+'/'+d2.suggestedFilename(); await d2.saveAs(f2); const j2=JSON.parse(fs.readFileSync(f2,'utf8'));
 rec('Export เฉพาะหมวด (สมุดข้อผิด)', j2.scope[0]==='mistakes'&&Object.keys(j2.data).join()==='mistakes', d2.suggestedFilename());
 const [d3]=await Promise.all([p.waitForEvent('download'),p.click('[data-act="bk-csv"][data-k="mistakes"]')]); const f3=DL+'/'+d3.suggestedFilename(); await d3.saveAs(f3); const csv=fs.readFileSync(f3,'utf8');
 rec('Export CSV (สมุดข้อผิด) เปิดใน Excel ได้ (มี BOM UTF-8)', csv.charCodeAt(0)===0xfeff&&csv.split('\r\n').length===after.mistakes+1, d3.suggestedFilename()+' · '+(csv.split('\r\n').length-1)+' แถว');
 const [d4]=await Promise.all([p.waitForEvent('download'),p.click('[data-act="bk-csv"][data-k="days"]')]); await d4.saveAs(DL+'/'+d4.suggestedFilename());
 // partial import: replace hidden
 await p.evaluate(()=>{bk.pending='import';}); await p.setInputFiles('#bkFile',f2); await p.waitForSelector('[data-act="bk-cancel"]');
 const hasRep=await p.$('[data-act="bk-ask"][data-m="replace"]'); const hasMerge=await p.$('[data-act="bk-ask"][data-m="merge"]');
 await p.click('[data-act="bk-ask"][data-m="merge"]'); await p.click('[data-act="bk-apply"]'); await sleep(400); const cm=await cnt();
 rec('Import ไฟล์เฉพาะหมวด: ซ่อน Replace All ใช้ได้เฉพาะ Merge และไม่เพิ่มรายการซ้ำ', !hasRep&&!!hasMerge&&cm.mistakes===after.mistakes&&cm.answers===after.answers, 'mistakes '+after.mistakes+' → '+cm.mistakes);
 // merge same full backup: no dup
 await p.evaluate(()=>{bk.pending='merge';}); await p.setInputFiles('#bkFile',f1); await p.waitForSelector('[data-act="bk-ask"]'); await p.click('[data-act="bk-ask"][data-m="merge"]'); const prevMerge=await p.textContent('.note.basic'); await p.click('[data-act="bk-apply"]'); await sleep(400); const cm2=await cnt();
 rec('ตรวจข้อมูลซ้ำ: Merge ไฟล์เดิมซ้ำ ไม่เพิ่มรายการ', cm2.answers===after.answers&&cm2.mistakes===after.mistakes, prevMerge.replace(/\s+/g,' ').slice(0,110));
 // invalid file
 fs.writeFileSync(DL+'/bad.json','{"hello":1'); await p.evaluate(()=>{bk.pending='import';}); await p.setInputFiles('#bkFile',DL+'/bad.json'); await p.waitForSelector('text=ใช้ไฟล์นี้ไม่ได้'); const cb=await cnt();
 rec('Validate: ปฏิเสธไฟล์เสีย ข้อมูลเดิมไม่เปลี่ยน', cb.answers===after.answers);
 await p.click('[data-act="bk-cancel"]');
 // 9 delete: clear data, then undo
 await p.click('[data-act="bk-clearask"]'); await p.fill('#bkClear','ลบ'); await p.click('[data-act="bk-clearyes"]'); await sleep(500); const cc=await cnt();
 await p.click('[data-act="bk-undo"]'); await sleep(500); const cu=await cnt();
 rec('9. ลบข้อมูล (Clear Data พิมพ์ยืนยัน) และกู้คืนด้วยปุ่มย้อนกลับ', cc.answers===0&&cu.answers===after.answers, 'หลังลบ '+cc.answers+' → กู้คืน '+cu.answers);
 // 14 restore backup replace from export
 await p.click('[data-act="bk-clearask"]'); await p.fill('#bkClear','ลบ'); await p.click('[data-act="bk-clearyes"]'); await sleep(400);
 await p.evaluate(()=>{bk.pending='replace';}); await p.setInputFiles('#bkFile',f1); await p.waitForSelector('[data-act="bk-ask"]'); await p.click('[data-act="bk-ask"][data-m="replace"]'); await p.click('[data-act="bk-apply"]'); await sleep(500); const cr=await cnt();
 rec('14. Backup → ลบทั้งหมด → Restore จากไฟล์ที่ Export ข้อมูลกลับมาครบ', cr.answers===after.answers&&cr.mistakes===after.mistakes, 'answers='+cr.answers+' mistakes='+cr.mistakes);
 // 15 offline
 await b2.setOffline(true); await p.reload(); await p.waitForSelector('#app .card'); await sleep(500);
 const off=await p.evaluate(()=>({c:countRecords(S).answers,net:!document.getElementById('netSt').hidden,f:[...document.fonts].filter(f=>f.status==='loaded').length}));
 await p.evaluate(()=>go('practice')); await p.click('[data-act="topic"]'); await p.waitForSelector('[data-ans]'); await p.click('[data-ans="0"]'); await sleep(500); const offAns=await cnt();
 const [d5]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>exportBackup())]); 
 const offNav=await p.goto(URL+'does-not-exist.html').then(r=>p.textContent('h1')).catch(e=>'ERR '+e.message);
 rec('15. Offline: รีโหลดขณะไม่มีเน็ต แอปเปิดได้ ฟอนต์ครบ ทำข้อสอบและ Export ได้', off.c===after.answers&&off.net&&off.f>0&&offAns.answers===after.answers+1&&!!d5, 'answers='+off.c+'→'+offAns.answers+' · แสดงป้ายออฟไลน์='+off.net+' · ฟอนต์ที่โหลด='+off.f);
 rec('Offline Fallback: หน้าที่ไม่ได้เก็บไว้แสดงหน้า offline.html', /ยังไม่มีอินเทอร์เน็ต/.test(offNav), offNav);
 await b2.setOffline(false); await p.goto(URL); await p.waitForSelector('#app .card'); await sleep(500);
 // 16 update
 const v1=await p.evaluate(()=>new Promise(r=>{navigator.serviceWorker.addEventListener('message',e=>r(e.data.version),{once:true}); navigator.serviceWorker.controller.postMessage({type:'GET_VERSION'});}));
 const sb=SITE+'/kp-tutor'; fs.appendFileSync(sb+'/css/style.css','\n/* update test */\n'); execSync('python3 tools/build.py',{cwd:sb});
 const chk=await p.evaluate(()=>PWA.check()); await p.waitForSelector('#updBar:not([hidden])',{timeout:10000});
 const preUpd=await cnt();
 await Promise.all([p.waitForEvent('load',{timeout:15000}).catch(()=>null),p.click('#updNow')]); /* ถ้าไม่โหลดใหม่ ข้อ 16 จะ FAIL แต่ชุดทดสอบทำต่อ */ await p.waitForSelector('#app .card'); await sleep(800);
 const v2=await p.evaluate(()=>new Promise(r=>{navigator.serviceWorker.addEventListener('message',e=>r(e.data.version),{once:true}); navigator.serviceWorker.controller.postMessage({type:'GET_VERSION'});}));
 const postUpd=await cnt(); const caches_=await p.evaluate(()=>caches.keys());
 rec('16. อัปเดตเวอร์ชัน: แถบแจ้งเวอร์ชันใหม่ → กดอัปเดต → โหลดไฟล์ชุดใหม่', v1!==v2&&caches_.length===1, v1+' → '+v2+' · '+chk+' · cache เหลือ '+caches_.length+' ชุด');
 rec('17. ข้อมูลไม่สูญหายหลังอัปเดต', preUpd.answers===postUpd.answers&&preUpd.mistakes===postUpd.mistakes, 'answers '+preUpd.answers+' → '+postUpd.answers);
 const cacheFiles=await p.evaluate(async()=>{const k=await caches.keys(); const c=await caches.open(k[0]); return (await c.keys()).map(r=>new URL(r.url).pathname);});
 rec('Service Worker ไม่เก็บข้อมูลส่วนตัว (cache มีเฉพาะไฟล์แอป)', cacheFiles.every(f=>/\.(html|css|js|json|png|woff2)$|\/$/.test(f))&&!cacheFiles.some(f=>/backup/i.test(f)), cacheFiles.length+' ไฟล์');
 await p.screenshot({path:T+'/shot-home.png'});
 rec('24. ไม่มี JavaScript error ระหว่างทดสอบ', errors.filter(e=>!/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)).length===0, errors.slice(0,5).join(' | ')||'0');
 await b2.close(); srv.kill();
 fs.writeFileSync(T+'/results.json',JSON.stringify(R,null,1));
})().catch(e=>{console.error('CRASH',e); fs.writeFileSync(T+'/results.json',JSON.stringify(R,null,1)); process.exit(1);});
