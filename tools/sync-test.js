// ทดสอบซิงก์ข้ามเครื่อง: 3 "เครื่อง" (browser context แยกกัน) กับ mock-supabase.js
const {chromium}=require('playwright'); const fs=require('fs'); const {execSync,spawn}=require('child_process');
const APP=require('path').resolve(__dirname,'..'); const T=process.env.OUT_DIR||require('os').tmpdir()+'/kp-sync'; fs.mkdirSync(T,{recursive:true});
const OLD_BACKUP=process.env.OLD_BACKUP; // ไฟล์สำรองจากแอปเดิม (ไม่บังคับ)
const ANON='sb_publishable_testkey123'; const B64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const SERVICE='eyJhbGciOiJIUzI1NiJ9.'+B64({role:'service_role'})+'.x';
const R=[]; const rec=(n,ok,note='')=>{R.push({n,res:ok?'PASS':'FAIL',note:String(note)}); console.log((ok?'PASS':'FAIL')+' | '+n+' | '+note);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const mock=require('./mock-supabase')(8766,ANON); const MOCK='http://127.0.0.1:8766';
 const srv=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{cwd:require('path').dirname(APP),stdio:'ignore'}); await sleep(700);
 const URL='http://127.0.0.1:8765/'+require('path').basename(APP)+'/';
 const errors=[]; const br=await chromium.launch();
 const dev=async name=>{ const ctx=await br.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true}); const p=await ctx.newPage();
   p.on('pageerror',e=>errors.push(name+': '+e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(name+': '+m.text()); });
   await p.goto(URL); await p.waitForSelector('#app .card'); return {ctx,p,name}; };
 const cnt=d=>d.p.evaluate(()=>countRecords(S));
 const setup=async(d,email,pw,signup)=>{ await d.p.evaluate(()=>go('settings'));
   if(await d.p.$('#syUrl')){ await d.p.fill('#syUrl',MOCK); await d.p.fill('#syKey',ANON); await d.p.click('[data-act="sy-savecfg"]'); await d.p.waitForSelector('#syEmail'); }
   await d.p.fill('#syEmail',email); await d.p.fill('#syPw',pw); await d.p.click(signup?'[data-act="sy-up"]':'[data-act="sy-in"]');
   await d.p.waitForFunction(()=>KPSync.status==='ok'||KPSync.status==='error',null,{timeout:15000}); };
 const answer=async(d,subj,n)=>{ await d.p.evaluate(s=>{ ensureDaily(); startSession({kind:'daily',sub:s,title:'t',ids:S.daily.ids[s].slice(0,6),mode:'learn'}); },subj); await d.p.waitForSelector('[data-ans]');
   for(let i=0;i<n;i++){ await d.p.click('[data-ans="2"]'); await sleep(100); const nx=await d.p.$('[data-act="next"]'); if(nx) await nx.click(); await sleep(100);} };
 const waitSynced=(d,ms=15000)=>d.p.waitForFunction(()=>KPSync.status==='ok'&&S.ts===JSON.parse(localStorage.getItem('kp-tutor-sync-state')).localTsAtSync,null,{timeout:ms});

 const A=await dev('A');
 // 1 key validation
 await A.p.evaluate(()=>go('settings')); await A.p.fill('#syUrl',MOCK); await A.p.fill('#syKey',SERVICE); await A.p.click('[data-act="sy-savecfg"]'); await sleep(200);
 const e1=await A.p.textContent('#syncBox'); await A.p.fill('#syKey','sb_secret_abc'); await A.p.click('[data-act="sy-savecfg"]'); await sleep(200); const e2=await A.p.textContent('#syncBox');
 rec('ปฏิเสธ service_role key และ secret key (กันใส่ key ลับใน frontend)', /service_role key ห้ามใช้/.test(e1)&&/secret key ห้ามใช้/.test(e2)&&!await A.p.evaluate(()=>KPSync.configured()));
 await A.p.fill('#syKey','sb_publishable_wrong'); await A.p.click('[data-act="sy-savecfg"]'); await sleep(400);
 rec('ทดสอบการเชื่อมต่อก่อนบันทึก: key ผิดถูกปฏิเสธ', /HTTP 401/.test(await A.p.textContent('#syncBox'))&&!await A.p.evaluate(()=>KPSync.configured()));
 // 2 A has local data first
 if(OLD_BACKUP){ await A.p.evaluate(()=>{go('backup');bk.pending='import';}); await A.p.setInputFiles('#bkFile',OLD_BACKUP); await A.p.click('[data-act="bk-ask"][data-m="replace"]'); await A.p.click('[data-act="bk-apply"]'); await sleep(400); }
 else { await A.p.evaluate(()=>{ S.profile={eng:0,law:0,hours:4,engStart:1,date:todayStr()}; save(); }); }
 await answer(A,'law',3); const a0=await cnt(A);
 await setup(A,'me@example.com','secret123',true);
 const row=Object.values(mock.rows)[0];
 rec('สมัครบัญชี + ซิงก์ครั้งแรก: อัปโหลดข้อมูลในเครื่องขึ้นคลาวด์', !!row&&countRecordsNode(row.blob).answers===a0.answers, 'answers='+a0.answers+' · สถานะ: '+await A.p.evaluate(()=>KPSync.label()));
 rec('แถวในคลาวด์ไม่มีชุดข้อสอบที่ทำค้าง (cur) ของเครื่อง', row&&!('cur' in row.blob));
 // 3 B new device
 const B=await dev('B'); await setup(B,'me@example.com','secret123',false); await sleep(300); const b0=await cnt(B);
 rec('เครื่องใหม่ (B) เข้าสู่ระบบบัญชีเดียวกัน แล้วได้ข้อมูลจาก A ครบ', b0.answers===a0.answers&&b0.mistakes===a0.mistakes&&await B.p.evaluate(()=>!!S.profile), 'B answers='+b0.answers+' mistakes='+b0.mistakes);
 // 4 B adds → auto push, A pulls
 await answer(B,'eng',2); const t0=Date.now(); await waitSynced(B,20000); const autoMs=Date.now()-t0; const b1=await cnt(B);
 await A.p.evaluate(()=>KPSync.now('test')); await A.p.waitForFunction(()=>KPSync.status==='ok'); const a1=await cnt(A);
 rec('B ทำข้อสอบเพิ่ม → ซิงก์อัตโนมัติ → A ได้ข้อมูลใหม่', a1.answers===b1.answers&&b1.answers===b0.answers+2, 'answers '+b0.answers+' → '+b1.answers+' · ซิงก์อัตโนมัติภายใน '+Math.round(autoMs/1000)+' วินาที · A='+a1.answers);
 const hdr=await A.p.textContent('#syncHdr');
 rec('แสดงสถานะซิงก์และเวลาที่หัวจอ', /ซิงก์แล้ว · \d\d:\d\d/.test(hdr), hdr);
 // 5 offline queue
 await A.ctx.setOffline(true); await answer(A,'law',1); await sleep(7000); const offSt=await A.p.evaluate(()=>KPSync.status+' / '+KPSync.label()); const offSaved=await A.p.textContent('#saveSt');
 await A.ctx.setOffline(false); await waitSynced(A,20000); const a2=await cnt(A);
 await B.p.evaluate(()=>KPSync.now('test')); await B.p.waitForFunction(()=>KPSync.status==='ok'); const b2=await cnt(B);
 rec('Offline Queue: ออฟไลน์ยังบันทึกในเครื่อง สถานะ "รอซิงก์" กลับมาออนไลน์แล้วส่งเอง', /pending/.test(offSt)&&/Saved/.test(offSaved)&&b2.answers===a2.answers&&a2.answers===a1.answers+1, offSt+' · บันทึกในเครื่อง: '+offSaved+' · หลังออนไลน์ B='+b2.answers);
 // 6 conflict
 await B.ctx.setOffline(true); await answer(B,'eng',2); await B.p.evaluate(()=>{ const m=S.mistakes.find(x=>!x.fixed); if(m){ m.cause='รีบเกินไป'; save(); } });
 await answer(A,'ana',1); await waitSynced(A,20000); const aC=await cnt(A);
 const bBefore=await cnt(B); await B.ctx.setOffline(false); await waitSynced(B,20000); const bC=await cnt(B);
 await A.p.evaluate(()=>KPSync.now('test')); await A.p.waitForFunction(()=>KPSync.status==='ok'); const aC2=await cnt(A);
 const msgB=await B.p.evaluate(()=>KPSync.msg);
 rec('Conflict Resolution: แก้ทั้งสองเครื่องก่อนซิงก์ → รวมข้อมูล ไม่ทิ้งฝั่งใด', bC.answers===bBefore.answers+1&&aC2.answers===bC.answers&&aC2.mistakes===bC.mistakes, 'A มี '+aC.answers+' · B ออฟไลน์มี '+bBefore.answers+' → รวมได้ '+bC.answers+' ทั้งสองเครื่อง · "'+msgB+'"');
 const causeA=await A.p.evaluate(()=>S.mistakes.some(m=>m.cause==='รีบเกินไป'));
 rec('การแก้ไขข้อมูลเดิม (สาเหตุข้อผิด) ในเครื่องหนึ่งไปถึงอีกเครื่องหลังรวม', causeA);
 // 7 other user isolation
 const C=await dev('C'); await setup(C,'other@example.com','pass9999',true); const c0=await cnt(C);
 rec('ผู้ใช้อื่น (C) ไม่เห็นข้อมูลของบัญชีนี้ และเขียนทับแถวของคนอื่นไม่ได้', c0.answers===0&&Object.keys(mock.rows).length===2&&countRecordsNode(mock.rows[Object.keys(mock.users).find(k=>mock.users[k].email==='me@example.com')].blob).answers===aC2.answers, 'C answers='+c0.answers+' · แถวในตาราง='+Object.keys(mock.rows).length+' (กติกา RLS จำลองใน mock)');
 const forged=await C.p.evaluate(async()=>{ const a=JSON.parse(localStorage.getItem('kp-tutor-sync-auth')); const c=JSON.parse(localStorage.getItem('kp-tutor-sync-config')); const r=await fetch(c.url+'/rest/v1/kp_state',{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+a.access_token,'Content-Type':'application/json'},body:JSON.stringify({user_id:'someone-else',blob:{},ts:1})}); return r.status; });
 rec('ส่ง user_id ของคนอื่นถูกปฏิเสธ (403)', forged===403, 'HTTP '+forged+' (จาก mock)');
 // 8 token refresh
 await A.p.evaluate(()=>{ const a=JSON.parse(localStorage.getItem('kp-tutor-sync-auth')); a.expires_at=Math.floor(Date.now()/1000)-10; localStorage.setItem('kp-tutor-sync-auth',JSON.stringify(a)); });
 const oldTok=await A.p.evaluate(()=>JSON.parse(localStorage.getItem('kp-tutor-sync-auth')).access_token);
 await answer(A,'law',1); await waitSynced(A,20000); const newTok=await A.p.evaluate(()=>JSON.parse(localStorage.getItem('kp-tutor-sync-auth')).access_token);
 rec('Token หมดอายุ → ต่ออายุอัตโนมัติแล้วซิงก์ต่อ', oldTok!==newTok);
 // 9 refresh page keeps login and pulls
 await B.p.reload(); await B.p.waitForSelector('#app .card'); await B.p.waitForFunction(()=>KPSync.status==='ok',null,{timeout:15000}); const bR=await cnt(B); const aR=await cnt(A);
 rec('รีเฟรช/เปิดแอปใหม่: ยังล็อกอินอยู่ และดึงข้อมูลล่าสุดอัตโนมัติ', bR.answers===aR.answers, 'B='+bR.answers+' A='+aR.answers);
 // 10 undo pre-sync
 await B.p.evaluate(()=>go('settings')); await B.p.click('[data-act="sy-undo"]'); await sleep(600); const bU=await cnt(B);
 rec('ย้อนกลับข้อมูลก่อนรับจากคลาวด์ได้', bU.answers<bR.answers, bR.answers+' → '+bU.answers);
 // 11 sign out keeps local data
 const bBeforeOut=await cnt(B); await B.p.click('[data-act="sy-out"]'); await sleep(400); const bOut=await cnt(B);
 rec('ออกจากระบบ: ข้อมูลในเครื่องยังอยู่ครบ', bOut.answers===bBeforeOut.answers&&!await B.p.evaluate(()=>KPSync.active()));
 // 12 wrong password
 await B.p.fill('#syEmail','me@example.com'); await B.p.fill('#syPw','wrongpass'); await B.p.click('[data-act="sy-in"]'); await sleep(400);
 rec('รหัสผ่านผิด แสดงข้อความชัดเจน', /อีเมลหรือรหัสผ่านไม่ถูกต้อง/.test(await B.p.textContent('#syncBox')));
 // 13 server down
 mock.srv.close(); await answer(A,'eng',1); await sleep(7500); const down=await A.p.evaluate(()=>KPSync.status+' · '+KPSync.msg); const aDown=await A.p.textContent('#saveSt');
 rec('เซิร์ฟเวอร์ล่ม: แอปใช้ต่อได้ บันทึกในเครื่องปกติ และแสดงว่ารอซิงก์', /pending/.test(down)&&/Saved/.test(aDown), down+' · '+aDown);
 await A.p.evaluate(()=>go('backup')); const bkLine=await A.p.textContent('#app');
 rec('Backup Center แสดงสถานะซิงก์', /ซิงก์คลาวด์:/.test(bkLine));
 rec('ไม่มี JavaScript error ระหว่างทดสอบซิงก์', errors.length===0, errors.slice(0,4).join(' | ')||'0');
 await br.close(); srv.kill();
 fs.writeFileSync(T+'/sync-results.json',JSON.stringify(R,null,1)); process.exit(0);
})().catch(e=>{ console.error('CRASH',e); fs.writeFileSync(T+'/sync-results.json',JSON.stringify(R,null,1)); process.exit(1); });
function countRecordsNode(s){ let a=0; for(const d of Object.values(s.days||{})) for(const v of Object.values(d||{})) a+=(v&&v[0])||0; return {answers:a,mistakes:(s.mistakes||[]).length}; }
