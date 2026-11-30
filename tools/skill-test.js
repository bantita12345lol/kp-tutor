// ทดสอบ v1.7.0: ฝึกทักษะการเรียน (Learning Loop) · Playwright + Chromium · เครือข่ายภายนอกถูกบล็อก
const {chromium}=require('playwright');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');
const OUT=process.env.OUT_DIR||require('os').tmpdir()+'/kp-skill'; fs.mkdirSync(OUT,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); const R=[]; const rec=(n,ok,d)=>{R.push([n,ok]);console.log((ok?'PASS':'FAIL')+' | '+n+' | '+(d||''));};
(async()=>{ const root=path.resolve(__dirname,'../..'), app=path.basename(path.resolve(__dirname,'..'));
 const srv=spawn('python3',['-m','http.server','8769','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}); await sleep(800);
 const b=await chromium.launch(); const errs=[];
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await ctx.route(u=>!/127\.0\.0\.1/.test(u.toString()),r=>r.abort());
 const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>{errs.push('dialog '+d.message()); d.dismiss();});
 const URL='http://127.0.0.1:8769/'+app+'/';
 // 1 ข้อมูลเดิมจาก v1.6.0 (ไม่มี sk) ต้องย้ายได้โดยไม่หาย
 await p.goto(URL); await p.waitForSelector('#app');
 await p.evaluate(()=>{ const old=JSON.parse(JSON.stringify(S)); delete old.sk; old.profile={eng:0,law:0,hours:3,engStart:1}; old.days={'2026-11-29':{eng:[10,7,60000]}}; old.mistakes=[{uid:'m-e01-x',id:'e01',s:'eng',t:'x',l:'eng-pos',d:'2026-11-29',rev:'2026-11-30',box:0}];
   old.yt.videos=[{u:'v-abc',vid:'abcdefghijk',title:'Past Perfect',cat:'eng',status:'watched',notes:{summary:'had + V3 ใช้กับเหตุการณ์ที่เกิดก่อนอีกเหตุการณ์ในอดีต\nby the time + V2 ใช้คู่กับ had V3'},quiz:[],log:{}}];
   old.ts=Date.now(); localStorage.setItem('kp-tutor-v1',JSON.stringify(old)); });
 await p.evaluate(()=>new Promise(r=>{ const q=indexedDB.deleteDatabase('kp-tutor'); q.onsuccess=q.onerror=q.onblocked=()=>r(); }));
 await p.reload(); await p.waitForSelector('#app'); await sleep(600);
 const m1=await p.evaluate(()=>({sk:S.sk&&Array.isArray(S.sk.loops)&&S.sk.loops.length===0,days:!!S.days['2026-11-29'],mis:S.mistakes.length,vid:S.yt.videos.length,ver:APP.version}));
 rec('ข้อมูล v1.6.0 ย้ายมาได้: มี S.sk ว่าง และข้อมูลเดิมครบ',m1.sk&&m1.days&&m1.mis===1&&m1.vid===1&&m1.ver==='1.7.0',JSON.stringify(m1));
 // 2 ทางเข้า + หน้าแดชบอร์ด
 await p.click('#nav [data-nav="learn"]'); await sleep(150); rec('แท็บบทเรียนมีทางเข้า "ฝึกทักษะการเรียน"',!!await p.$('button.card[data-nav="skill"]'));
 await p.click('button.card[data-nav="skill"]'); await p.waitForSelector('.skloop');
 rec('แดชบอร์ดแสดงลูป 6 ขั้น',await p.$$eval('.skstep',a=>a.length)===6);
 const dtxt=await p.textContent('#app'); rec('บอกตรง ๆ ว่าตัวเลข 10%/90% ในพีระมิดไม่มีงานวิจัยรองรับ',/ไม่มีงานวิจัยรองรับ/.test(dtxt));
 rec('แสดงรับข้อมูล vs ลงมือทำ 7 วัน',/รับข้อมูล/.test(dtxt)&&/ลงมือทำ/.test(dtxt)&&/ทำโจทย์ 10 ข้อ/.test(dtxt));
 await p.screenshot({path:OUT+'/skill-dash.png',fullPage:true});
 // 3 เริ่มลูปจากบทเรียน
 const lid=await p.evaluate(()=>LESSONS.find(l=>l.subj==='eng'&&BANK.filter(q=>q.l===l.id).length>=4).id);
 await p.evaluate(id=>go('lesson',id),lid); await sleep(150); rec('หน้าบทเรียนมีการ์ด "เปลี่ยนบทนี้ให้เป็นทักษะ"',/เปลี่ยนบทนี้ให้เป็นทักษะ/.test(await p.textContent('#app')));
 await p.click('[data-sk="start"][data-id="'+lid+'"]'); await p.waitForSelector('.sktabs');
 const L0=await p.evaluate(()=>S.sk.loops[0]); rec('สร้างลูปจากบทเรียน',L0&&L0.src==='lesson'&&L0.ref===lid&&await p.evaluate(()=>view)==='skl');
 await p.evaluate(id=>go('lesson',id),lid); await p.click('[data-sk="start"],[data-sk="open"]'); await sleep(100); rec('ไม่สร้างลูปซ้ำสำหรับบทเดียวกัน',await p.evaluate(()=>S.sk.loops.length)===1);
 // 4 ขั้นเรียน
 await p.click('[data-sk="step"][data-id="learn"]'); await p.fill('#skQ','เมื่อไหร่ใช้ had + V3'); await sleep(450);
 const keys=await p.evaluate(()=>Skill.keysOf(S.sk.loops[0]).list.length);
 rec('ขั้น 1: คำถามในใจบันทึกอัตโนมัติ และมีประเด็นสำคัญจากบทเรียน',await p.evaluate(()=>S.sk.loops[0].q)==='เมื่อไหร่ใช้ had + V3'&&keys>=2,'keys='+keys);
 await p.click('[data-sk="learned"]'); await sleep(100); rec('กด "อ่าน/ดูจบแล้ว" → ระดับ 1 และนัดทวนพรุ่งนี้',await p.evaluate(()=>{const L=S.sk.loops[0];return Skill.level(L)===1&&L.next===addDays(todayStr(),1);}));
 // 5 ทวนจำ
 await p.click('[data-sk="step"][data-id="recall"]'); await p.fill('#skRc','สั้น'); await p.click('[data-sk="rccheck"]'); await sleep(100);
 rec('ทวนจำ: ต้องเขียนก่อนจึงตรวจได้',!await p.$('[data-sk="rctoggle"]'));
 await p.fill('#skRc','Present Perfect ใช้ have/has + V3 กับเรื่องที่ต่อเนื่องถึงปัจจุบัน'); await p.click('[data-sk="rccheck"]'); await p.waitForSelector('[data-sk="rctoggle"]');
 await p.click('[data-sk="rctoggle"][data-n="0"]'); await p.click('[data-sk="rcsave"]'); await sleep(100);
 const r1=await p.evaluate(()=>{const L=S.sk.loops[0];return {n:L.recalls.length,s:L.recalls[0].score,next:L.next,t:todayStr(),box:L.box,want:Math.round(1/Skill.keysOf(L).list.length*100)};});
 rec('ทวนจำต่ำกว่า 70% → คะแนนตามที่ติ๊ก และนัดทวนพรุ่งนี้',r1.n===1&&r1.s===r1.want&&r1.next>r1.t&&r1.box===0,JSON.stringify(r1));
 await p.click('[data-sk="step"][data-id="recall"]'); await p.fill('#skRc','เขียนได้ครบทุกประเด็นจากความจำ ทั้งโครงสร้างและข้อควรระวัง'); await p.click('[data-sk="rccheck"]'); await p.waitForSelector('[data-sk="rctoggle"]');
 for(let i=0;i<keys;i++) await p.click('[data-sk="rctoggle"][data-n="'+i+'"]');
 await p.click('[data-sk="rcsave"]'); await sleep(100);
 const r2=await p.evaluate(()=>{const L=S.sk.loops[0];return {s:L.recalls[1].score,box:L.box,gap:dayDiff(todayStr(),L.next),lv:Skill.level(L),step:Skill.ui.step};});
 rec('ทวนจำ ≥ 70% → เว้นระยะนานขึ้น (3 วัน) ระดับ 2 และพาไปขั้นอธิบาย',r2.s===100&&r2.box===1&&r2.gap===3&&r2.lv===2&&r2.step==='explain',JSON.stringify(r2));
 // 6 อธิบาย
 await p.fill('#skEx','x'.repeat(50)); await sleep(100); rec('อธิบายสั้นกว่า 80 ตัวอักษรยังไม่ผ่าน',await p.evaluate(()=>Skill.level(S.sk.loops[0]))===2);
 await p.fill('#skEx','Past Perfect คือ had + V3 ใช้เมื่อมีสองเหตุการณ์ในอดีต เหตุการณ์ที่เกิดก่อนใช้ had + V3 ส่วนที่เกิดทีหลังใช้ V2 เช่น When I arrived, the train had left. รถไฟออกไปก่อนที่ฉันจะมาถึง');
 await p.fill('#skGap','ยังสับสนกับ Present Perfect'); await sleep(150);
 rec('มีจุดที่ติดค้างอยู่ → ยังไม่ผ่านขั้นอธิบาย',await p.evaluate(()=>Skill.level(S.sk.loops[0]))===2);
 await p.click('[data-sk="gapfix"]'); await sleep(100); rec('กลับไปอ่านจุดที่ติดแล้ว → ระดับ 3',await p.evaluate(()=>Skill.level(S.sk.loops[0]))===3);
 rec('นอก Claude: แจ้งว่าครู AI ใช้ได้เฉพาะใน Claude',/เมื่อเปิดแอปใน Claude/.test(await p.textContent('#app')));
 // 7 ฝึก (แบบฝึกท้ายบท) → บันทึกเข้าลูป
 await p.click('[data-sk="step"][data-id="practice"]'); await p.click('[data-act="lessonq"]'); await p.waitForSelector('.qtext');
 await p.evaluate(()=>{ const c=S.cur; c.ids.forEach((id,i)=>{ const q=getQ(id); c.ans[i]={c:q.a,ok:true,ms:1000}; }); finish(); }); await sleep(200);
 const pr=await p.evaluate(()=>{const L=S.sk.loops[0];return {n:L.prac.length,s:L.prac[0]&&L.prac[0].score,lv:Skill.level(L)};});
 rec('แบบฝึกท้ายบทบันทึกเข้าลูป → ระดับ 4',pr.n===1&&pr.s===100&&pr.lv===4,JSON.stringify(pr));
 rec('หน้าผลลัพธ์บอกว่าบันทึกเข้าลูปแล้ว',/บันทึกผลนี้ไว้ในลูป/.test(await p.textContent('#app')));
 // 8 จำลองสอบ (Exam mode จับเวลา)
 await p.click('[data-sk="open"]'); await p.waitForSelector('.sktabs'); await p.click('[data-sk="step"][data-id="sim"]'); await p.click('[data-sk="sim"]'); await p.waitForSelector('#timer');
 const sc=await p.evaluate(()=>({mode:S.cur.mode,kind:S.cur.kind,skid:S.cur.skid,limit:S.cur.limit,n:S.cur.ids.length,uniq:new Set(S.cur.ids).size}));
 rec('จำลองสอบ: Exam mode จับเวลาเท่าสอบจริง ไม่มีข้อซ้ำ',sc.mode==='exam'&&sc.kind==='sksim'&&!!sc.skid&&sc.limit===sc.n*108&&sc.uniq===sc.n&&sc.n>=8,JSON.stringify(sc)) ;
 await p.evaluate(()=>{ const c=S.cur; c.ids.forEach((id,i)=>{ const q=getQ(id); c.ans[i]={c:i===0?(q.a+1)%4:q.a,ms:1000}; }); finish(); }); await sleep(200);
 const sm=await p.evaluate(()=>{const L=S.sk.loops[0];const w=S.cur.ids[0];return {n:L.sim.length,s:L.sim[0].score,lv:Skill.level(L),mis:S.mistakes.some(m=>m.id===w&&!m.fixed)};});
 rec('ผลจำลองสอบบันทึกเข้าลูป → ระดับ 5 และข้อที่ผิดเข้าสมุดข้อผิด',sm.n===1&&sm.lv===5&&sm.mis===true,JSON.stringify(sm));
 // 9 สะท้อนผล
 await p.click('[data-sk="open"]'); await p.waitForSelector('#skR1'); rec('หลังจำลองสอบพาไปขั้นสะท้อนผล',await p.evaluate(()=>Skill.ui.step)==='reflect');
 await p.fill('#skR1','เข้าใจลำดับเหตุการณ์'); await p.click('[data-sk="rfx"][data-n="part"]'); await p.fill('#skR3','ทำโจทย์ 10 ข้อ'); await p.fill('#skR4','ผิดเพราะไม่ดู by the time'); await p.click('[data-sk="rsave"]'); await sleep(100);
 const rf=await p.evaluate(()=>{const L=S.sk.loops[0];return {c:L.cycles,n:L.reflects.length,next:L.next,t:todayStr()};});
 rec('สะท้อนผล → เริ่มรอบใหม่ และ "อธิบายได้บางส่วน" → นัดทวนจำวันนี้',rf.c===1&&rf.n===1&&rf.next===rf.t,JSON.stringify(rf));
 // 10 ติดตัว ต้องมีการทวนจำที่ผ่านหลังเรียนอย่างน้อย 7 วัน
 rec('ยังไม่ "ติดตัว" ถ้ายังไม่ได้ทวนจำหลังเรียน 7 วัน',await p.evaluate(()=>!Skill.sticky(S.sk.loops[0])));
 await p.evaluate(()=>{ const L=S.sk.loops[0]; L.learnDone=addDays(todayStr(),-9); });
 rec('ทวนจำผ่านหลังเรียน ≥ 7 วัน → "ติดตัวแล้ว"',await p.evaluate(()=>{ const L=S.sk.loops[0]; L.recalls.push({d:todayStr(),ts:Date.now(),score:80,n:5,ok:4}); return Skill.sticky(L); }));
 // 11 ลูปจากคลิป: ประเด็นสำคัญจากโน้ต
 await p.evaluate(()=>{ Tube.ui.vt='learn'; go('ytv','v-abc'); }); await sleep(150); rec('หน้าคลิปที่ดูแล้วมีการ์ด "ดูจบแล้ว ทำให้ติดตัว"',/ทำให้ติดตัว/.test(await p.textContent('#app')));
 await p.click('[data-sk="start"][data-src="video"]'); await p.waitForSelector('.sktabs');
 const vk=await p.evaluate(()=>{ const L=S.sk.loops.find(x=>x.src==='video'); const k=Skill.keysOf(L); return {n:k.list.length,from:k.from,lv:Skill.level(L)}; });
 rec('ลูปจากคลิป: ประเด็นสำคัญมาจากโน้ตคลิป และนับว่าเรียนแล้วเพราะสถานะดูแล้ว',vk.n===2&&/โน้ต/.test(vk.from)&&vk.lv===1,JSON.stringify(vk));
 // 12 หัวข้อของฉันเอง ไม่มีประเด็น → ทวนจำไม่ได้จนกว่าจะเขียนประเด็น
 await p.evaluate(()=>go('skill')); await p.click('[data-sk="new"]'); await p.click('[data-sk="newsrc"][data-id="own"]'); await p.fill('#skNewTitle','หลักไล่เบี้ย'); await p.selectOption('#skNewSubj','law'); await p.click('[data-sk="create"]'); await p.waitForSelector('.sktabs');
 await p.click('[data-sk="step"][data-id="recall"]'); rec('หัวข้อของฉันที่ยังไม่มีประเด็น → บอกให้เขียนประเด็นก่อน',/ต้องมีประเด็นสำคัญก่อน/.test(await p.textContent('#app'))&&!await p.$('#skRc'));
 await p.click('[data-sk="step"][data-id="practice"]'); rec('ไม่ได้เชื่อมบทเรียน → บอกว่าโจทย์มาจากคลังทั้งวิชา',/มาจากคลังทั้งวิชา/.test(await p.textContent('#app')));
 await p.click('[data-sk="prac"]'); await p.waitForSelector('.qtext'); rec('ฝึกรายวิชา (8 ข้อ ง่าย→กลาง)',await p.evaluate(()=>S.cur.kind==='skprac'&&S.cur.ids.length===8&&S.cur.mode==='learn'));
 await p.evaluate(()=>{ const c=S.cur; c.ids.forEach((id,i)=>{ const q=getQ(id); c.ans[i]={c:q.a,ok:true,ms:500}; }); finish(); }); await sleep(150);
 rec('ผลฝึกรายวิชาบันทึกเข้าลูปของตัวเองเท่านั้น',await p.evaluate(()=>{ const o=S.sk.loops.find(x=>x.src==='own'); const l=S.sk.loops.find(x=>x.src==='lesson'); return o.prac.length===1&&l.prac.length===1; }));
 // 13 หน้าแรก
 await p.evaluate(()=>go('home')); await sleep(100); rec('หน้าวันนี้มีการ์ดฝึกทักษะ และแสดงหัวข้อที่ถึงนัด',/ฝึกทักษะการเรียน/.test(await p.textContent('#app'))&&/ถึงนัดทวนจำวันนี้/.test(await p.textContent('#app')));
 // 14 Backup / Merge / Import ไฟล์เก่า
 const bk=await p.evaluate(()=>{ const b=makeBackup(); const r=parseBackup(JSON.stringify(b)); return {has:!!b.data.sk&&b.data.sk.loops.length===3,ok:r.ok,n:r.counts.skillLoops,scope:!!SCOPES.sk}; });
 rec('Backup มี S.sk ครบ และนำเข้ากลับได้ / Export เฉพาะหมวดได้',bk.has&&bk.ok&&bk.n===3&&bk.scope,JSON.stringify(bk));
 const mg=await p.evaluate(()=>{ const A=JSON.parse(JSON.stringify(S)), B=JSON.parse(JSON.stringify(S));
   B.sk.loops[0].recalls.push({d:todayStr(),ts:Date.now()+5,score:60,n:5,ok:3}); B.sk.loops[0].upd=Date.now()+10; B.sk.loops.push({id:'kother',src:'own',ref:null,title:'จากอีกเครื่อง',upd:1});
   A.sk.loops[0].reflects.push({d:todayStr(),ts:Date.now()+7,learned:'A'});
   const m=mergeState(migrate(A),migrate(B)).state; const L=m.sk.loops.find(x=>x.id===A.sk.loops[0].id);
   return {loops:m.sk.loops.length,rc:L.recalls.length,rf:L.reflects.length,exp:A.sk.loops[0].recalls.length+1,expf:A.sk.loops[0].reflects.length}; });
 rec('Merge/ซิงก์สองเครื่อง: รวมลูปและประวัติทวนจำ/สะท้อนผลจากทั้งสองฝั่ง ไม่หาย',mg.loops===4&&mg.rc===mg.exp&&mg.rf===mg.expf,JSON.stringify(mg));
 const oldf=await p.evaluate(()=>{ const b=makeBackup(); delete b.data.sk; b.appVersion='1.6.0'; b.metadata.checksum='fnv1a-'+fnv(JSON.stringify(b.data)); const r=parseBackup(JSON.stringify(b)); return r.ok&&r.state.sk&&r.state.sk.loops.length===0; });
 rec('ไฟล์สำรองจาก v1.6.0 (ไม่มี sk) ยังนำเข้าได้',oldf);
 // 15 โหลดใหม่ ข้อมูลยังอยู่
 await p.evaluate(()=>flush()); await sleep(400); await p.reload(); await p.waitForSelector('#app'); await sleep(700);
 rec('รีโหลดแล้วลูปยังอยู่ครบ',await p.evaluate(()=>S.sk.loops.length===3&&S.sk.loops.find(x=>x.src==='lesson').recalls.length>=3));
 // 16 ลบหัวข้อ
 const own=await p.evaluate(()=>S.sk.loops.find(x=>x.src==='own').id); await p.evaluate(id=>go('skl',id),own); await p.click('details.card summary'); await p.click('[data-sk="delask"]'); await p.click('[data-sk="delyes"]'); await sleep(100);
 rec('ลบหัวข้อได้ (ไม่ลบสถิติข้อสอบ)',await p.evaluate(()=>S.sk.loops.length===2&&Object.keys(S.days).length>=1));
 // 17 จอมือถือไม่ล้น + ภาพ
 for(const [v,a] of [['skill',null],['skl','L']]){ await p.evaluate(([v,a])=>go(v,a?S.sk.loops.find(x=>x.src==='lesson').id:null),[v,a]); await sleep(150);
   const ov=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth); rec('จอ 390px ไม่ล้นแนวนอน: '+v,ov<=0,'overflow='+ov); }
 await p.click('[data-sk="step"][data-id="recall"]'); await p.screenshot({path:OUT+'/skill-loop.png',fullPage:true});
 await p.setViewportSize({width:820,height:1180}); await p.evaluate(()=>go('skill')); await sleep(150); rec('จอ iPad 820px ไม่ล้นแนวนอน',await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)); await p.screenshot({path:OUT+'/skill-ipad.png'});
 rec('ไม่มี JavaScript error',errs.length===0,errs.slice(0,3).join(' / '));
 await b.close(); srv.kill(); const f=R.filter(r=>!r[1]).length; console.log('\nรวม '+(R.length-f)+'/'+R.length+' ผ่าน'); process.exit(f?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
