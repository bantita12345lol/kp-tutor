// ทดสอบ v1.6.0: YouTube Learning Tracker (Playwright + Chromium) · เครือข่ายภายนอกถูกบล็อกในชุดทดสอบ
const {chromium}=require('playwright');const {spawn}=require('child_process');const path=require('path');const fs=require('fs');
const OUT=process.env.OUT_DIR||require('os').tmpdir()+'/kp-yt'; fs.mkdirSync(OUT,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); const R=[]; const rec=(n,ok,d)=>{R.push([n,ok]);console.log((ok?'PASS':'FAIL')+' | '+n+' | '+(d||''));};
(async()=>{ const root=path.resolve(__dirname,'../..'), app=path.basename(path.resolve(__dirname,'..'));
 const srv=spawn('python3',['-m','http.server','8768','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}); await sleep(800);
 const b=await chromium.launch(); const errs=[];
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,acceptDownloads:true});
 await ctx.route(u=>!/127\.0\.0\.1/.test(u.toString()),r=>r.abort());
 const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>{errs.push('dialog '+d.message()); d.dismiss();});
 const URL='http://127.0.0.1:8768/'+app+'/'; await p.goto(URL); await p.waitForSelector('#app');
 await p.evaluate(()=>{ S.profile={eng:0,law:0,hours:3,anaStrong:false,engStart:1}; save(); go('home'); });
 // 1 nav
 const nav=await p.$$eval('#nav button',a=>a.map(x=>x.textContent)); rec('แถบล่างมีเมนู "คลิป" (6 เมนู)',nav.length===6&&nav.includes('คลิป'),nav.join(','));
 await p.click('#nav [data-nav="yt"]'); await p.waitForSelector('.yttabs');
 const tabs=await p.$$eval('.yttabs [data-yt="tab"]',a=>a.map(x=>x.textContent)); rec('เมนูย่อยครบ 9 หน้า + แผนรายวัน',tabs.length===10,tabs.join(' | '));
 // 2 default channel
 await p.click('[data-yt="tab"][data-k="ch"]'); const ch=await p.textContent('#app'); rec('ช่องเริ่มต้น The Masters (@themastergorpor)',/The Masters/.test(ch)&&/@themastergorpor/.test(ch)&&/ยังไม่ได้เชื่อมต่อ YouTube API/.test(ch));
 // add channel
 await p.click('[data-yt="addch"]'); await p.fill('#ytChUrl','https://youtube.com/@testchannel?si=abc'); await p.fill('#ytChName','ช่องทดสอบ'); await p.click('[data-yt="savech"]'); await sleep(200);
 rec('+ Add Channel ด้วย URL',await p.evaluate(()=>S.yt.channels.some(c=>c.handle==='@testchannel'&&c.name==='ช่องทดสอบ')));
 await p.click('[data-yt="addch"]'); await p.fill('#ytChUrl','https://www.youtube.com/@TestChannel'); await p.click('[data-yt="savech"]'); await sleep(200);
 rec('เพิ่มช่องซ้ำไม่ได้',await p.evaluate(()=>S.yt.channels.length===2),await p.textContent('.note.basic').catch(()=>''));
 // 3 add videos
 await p.click('[data-yt="tab"][data-k="lib"]'); await p.click('[data-yt="addvid"]'); await p.waitForSelector('#ytUrl');
 await p.fill('#ytUrl','not a url'); await p.click('[data-yt="savevid"]'); await sleep(200); rec('ลิงก์ผิดถูกปฏิเสธ',await p.evaluate(()=>S.yt.videos.length===0));
 const add=async(url,title,cat,dur)=>{ if(!await p.$('#ytUrl')) await p.click('[data-yt="addvid"]'); await p.fill('#ytUrl',url); if(title) await p.fill('#ytTitle',title); await p.selectOption('#ytCat',cat); await p.fill('#ytDur',dur); await p.click('[data-yt="savevid"]'); await p.waitForFunction(n=>S.yt.videos.length>=n,null); };
 await add('https://youtu.be/dQw4w9WgXcQ?si=x','ร้อยละและส่วนลด','ana','45:10'); await sleep(300);
 const v1=await p.evaluate(()=>S.yt.videos[0]); rec('เพิ่มคลิปด้วยลิงก์ youtu.be (เมื่อดึงชื่ออัตโนมัติไม่ได้ ใช้ชื่อที่กรอก)',v1.vid==='dQw4w9WgXcQ'&&v1.title==='ร้อยละและส่วนลด'&&v1.dur===2710&&v1.status==='todo',JSON.stringify({vid:v1.vid,dur:v1.dur,src:v1.src}));
 await add('https://www.youtube.com/watch?v=abcdefghijk&t=10','Present Perfect','eng','30:00'); await add('https://www.youtube.com/shorts/ABCDEFGHIJK','พ.ร.บ. ระเบียบบริหารฯ','lawadm','1:05:00');
 await p.click('[data-yt="addvid"]').catch(()=>{}); if(!await p.$('#ytUrl')) await p.click('[data-yt="addvid"]'); await p.fill('#ytUrl','https://youtu.be/dQw4w9WgXcQ'); await p.fill('#ytTitle','dup'); await p.click('[data-yt="savevid"]'); await sleep(300);
 rec('เพิ่มคลิปซ้ำไม่ได้ / รองรับลิงก์ watch และ shorts',await p.evaluate(()=>S.yt.videos.length===3));
 await p.click('[data-yt="addvid"]').catch(()=>{});
 const lib=await p.$$eval('.ytv',a=>a.length); rec('Video Library แสดงคลิปพร้อม thumbnail',lib===3&&await p.$$eval('.ytth img',a=>a.length)===3);
 await p.selectOption('#ytFcat','eng'); await sleep(200); rec('กรองตามหมวด',await p.$$eval('.ytv',a=>a.length)===1);
 await p.selectOption('#ytFcat','all'); await p.fill('#ytQ','ร้อยละ'); await sleep(200); rec('ค้นหาคลิป',await p.$$eval('.ytv',a=>a.length)===1); await p.fill('#ytQ',''); await sleep(100);
 // 4 to watch -> learn -> timer -> pos
 await p.click('[data-yt="tab"][data-k="todo"]'); rec('To Watch แสดง 3 คลิป',await p.$$eval('.ytv',a=>a.length)===3);
 const u1=v1.u; await p.click('[data-yt="start"][data-u="'+u1+'"]'); await p.waitForSelector('#ytDock:not([hidden])');
 const dock=await p.textContent('#ytDock'); rec('หน้าเรียน: เครื่องเล่นโหลดไม่ได้ (เน็ตถูกบล็อก) แสดงทางเลือกเปิดใน YouTube + จับเวลาเอง',/เปิดใน YouTube|กำลังโหลด/.test(dock),dock.slice(0,70));
 await p.click('[data-yt="tstart"]'); await sleep(2300); await p.evaluate(()=>{ S.yt.timer.t0-=600000; }); await p.click('[data-yt="tstop"]'); await sleep(200);
 const st=await p.evaluate(u=>{const v=S.yt.videos.find(x=>x.u===u);return [v.studySec,Object.values(v.log)[0],v.started];},u1); rec('จับเวลาเรียนเองแล้วบันทึกเวลาเรียนรายวัน',st[0]>=600&&st[1]>=600&&!!st[2],JSON.stringify(st));
 await p.fill('#ytPos','32:15'); await p.click('[data-yt="savepos"]'); await sleep(200); rec('บันทึกตำแหน่งที่หยุดไว้ของคลิปยาว',await p.evaluate(u=>S.yt.videos.find(x=>x.u===u).pos===1935,u1));
 const href=await p.getAttribute('a.btn[href*="youtube.com/watch"]','href'); rec('ปุ่มเปิดใน YouTube ไปต่อที่เวลาเดิม',/t=1935s/.test(href),href);
 // reload keeps pos
 await p.reload(); await p.waitForSelector('#app .card'); await p.evaluate(u=>{go('ytv',u);},u1); await sleep(200); rec('Refresh แล้วตำแหน่งเดิมยังอยู่',(await p.inputValue('#ytPos'))==='32:15');
 // 5 confirm watched
 await p.click('[data-yt="confirm"][data-u="'+u1+'"]'); await p.waitForSelector('#ytConfirm'); await p.click('[data-yt="dowatched"]'); await sleep(200);
 rec('ย้ายไปดูแล้วต้องยืนยันว่าดูจบจริง',await p.evaluate(u=>S.yt.videos.find(x=>x.u===u).status==='todo',u1));
 await p.check('#ytDone'); await p.click('[data-yt="self"][data-n="2"]'); await p.waitForSelector('#ytConfirm'); await p.check('#ytDone'); await p.click('[data-yt="dowatched"]'); await sleep(300);
 const w=await p.evaluate(u=>{const v=S.yt.videos.find(x=>x.u===u);return {st:v.status,c:v.complete,f:v.finished,u:Tube.understand(v),rev:v.rev};},u1);
 rec('ยืนยันแล้วย้ายเป็นดูแล้ว และยังไม่ให้คะแนนความเข้าใจจากความรู้สึกอย่างเดียว',w.st==='watched'&&w.c&&!!w.f&&w.u===null&&!!w.rev,JSON.stringify(w));
 // understanding text auto-save
 await p.waitForSelector('[data-ytf="expl.what"]'); await p.fill('[data-ytf="expl.what"]','สอนการคิดร้อยละ ส่วนลดซ้อน และร้อยละการเปลี่ยนแปลง'); await p.fill('[data-ytf="expl.key"]','ส่วนลดซ้อนห้ามบวกกันตรง ๆ ต้องคูณต่อกัน'); await sleep(200);
 rec('ประเมินความเข้าใจ: พิมพ์คำตอบแล้วบันทึกอัตโนมัติ และคิดคะแนนจากการอธิบาย',await p.evaluate(u=>{const v=S.yt.videos.find(x=>x.u===u);return v.expl.key.includes('คูณ')&&Tube.understand(v)!=null;},u1));
 // notes
 await p.click('[data-yt="vt"][data-k="notes"]'); await p.fill('[data-ytf="notes.topic"]','ร้อยละ'); await p.fill('[data-ytf="notes.summary"]','ส่วนลด 20% แล้วลดต่ออีก 10% เท่ากับจ่าย 0.8 × 0.9 = 0.72 ของราคาเดิม คือลดรวม 28% ไม่ใช่ 30%');
 await p.fill('[data-ytf="notes.stamps"]','12:30 ส่วนลดซ้อน\n25:10 ร้อยละเปลี่ยนแปลง'); await p.selectOption('#ytNlesson',{index:1}); await sleep(200);
 rec('บันทึกโน้ตจากคลิป + เชื่อมกับบทเรียน',await p.evaluate(u=>{const v=S.yt.videos.find(x=>x.u===u);return v.notes.summary.includes('28%')&&!!v.notes.lesson;},u1));
 const lesson=await p.evaluate(u=>S.yt.videos.find(x=>x.u===u).notes.lesson,u1); await p.evaluate(l=>go('lesson',l),lesson); await sleep(200);
 rec('บทเรียนที่เชื่อมแสดง "โน้ตจากคลิป YouTube"',/โน้ตจากคลิป YouTube/.test(await p.textContent('#app')));
 await p.evaluate(()=>go('search')); await p.fill('#srchBox','ส่วนลดซ้อน'); await sleep(200); rec('ค้นหาหลักของแอปเจอโน้ตคลิป',/คลิปและโน้ต YouTube/.test(await p.textContent('#srchOut')));
 // 6 quiz from bank
 await p.evaluate(u=>{ Tube.ui.vt='quiz'; go('ytv',u); },u1); await sleep(200);
 const qtxt=await p.textContent('#app'); rec('Quiz: ใน Chrome (ไม่มีครู AI) ปุ่มสร้างคำถามจากโน้ตปิดไว้ และบอกเหตุผล',/ต้องเปิดใน Claude ที่มีครู AI/.test(qtxt)&&await p.$eval('[data-yt="qai"]',e=>e.disabled));
 await p.selectOption('#ytQn','5'); await p.click('[data-yt="qbank"]'); await p.waitForSelector('[data-ans]');
 rec('ชุดข้อสอบจากคลังติดป้ายว่าไม่ได้มาจากเนื้อหาคลิป',/ไม่ได้มาจากเนื้อหาคลิป/.test(await p.textContent('.qhead,.card')));
 for(let i=0;i<5;i++){ await p.click('[data-ans="0"]'); await sleep(120); const nx=await p.$('[data-act="next"]'); if(nx) await nx.click(); else { const s2=await p.$('[data-act="submit"]'); if(s2) await s2.click(); } await sleep(150); }
 if(!await p.$('[data-yt="open"][data-vt="quiz"]')) await p.evaluate(()=>finish()); await p.waitForSelector('[data-yt="open"][data-vt="quiz"]');
 const qz=await p.evaluate(u=>S.yt.videos.find(x=>x.u===u).quiz,u1); rec('ผล Quiz จากคลังถูกบันทึกที่คลิป (src=bank)',qz.length===1&&qz[0].src==='bank',JSON.stringify(qz[0]));
 // short answer self-graded
 await p.click('[data-yt="open"][data-vt="quiz"]'); await p.click('[data-yt="qsa"]'); await p.waitForSelector('#ytSa'); await p.fill('#ytSa','คูณ 0.8 กับ 0.9 ได้ 0.72 ลด 28%'); await p.click('[data-yt="sasend"]'); await p.waitForSelector('[data-yt="saself"]');
 rec('Short Answer ในเว็บแอป: แสดงโน้ตให้เทียบแล้วให้คะแนนตนเอง (ไม่อ้างว่า AI ตรวจ)',/เทียบกับโน้ตของคุณ/.test(await p.textContent('#app')));
 await p.click('[data-yt="saself"][data-n="75"]'); await p.click('[data-yt="qnext"]'); await sleep(150); const z=await p.evaluate(u=>S.yt.videos.find(x=>x.u===u).quiz.slice(-1)[0],u1);
 rec('ผล Short Answer บันทึกเป็น "ประเมินตนเอง"',z.src==='self'&&z.score===75,JSON.stringify(z));
 await p.click('[data-yt="qclose"]');
 // own question
 await p.click('[data-yt="qadd"]'); await p.fill('#ytOq','ลด 20% แล้วลดอีก 10% ลดรวมกี่ %'); for(const [i,t] of ['28%','30%','25%','32%'].entries()) await p.fill('#ytOc'+i,t); await p.click('[data-yt="qsave"]'); await sleep(100);
 await p.click('[data-yt="qown"]'); const right=await p.evaluate(()=>Tube.ui.quiz.items[0].a); await p.click('[data-yt="qans"][data-n="'+right+'"]'); await p.click('[data-yt="qnext"]'); await sleep(100);
 rec('คำถามที่เขียนเอง: สลับตัวเลือกและตรวจถูก',await p.evaluate(u=>{const q=S.yt.videos.find(x=>x.u===u).quiz.slice(-1)[0];return q.src==='own'&&q.score===100;},u1));
 await p.click('[data-yt="qclose"]');
 // 7 rewatch
 await p.evaluate(u=>{ Tube.ui.vt='learn'; go('ytv',u); },u1); await p.click('[data-yt="torw"]'); await p.click('[data-yt="rwr"][data-r="จำสูตรไม่ได้"]'); await p.fill('#ytRwT','ร้อยละเปลี่ยนแปลง'); await p.fill('#ytRwS','25:10'); await p.click('[data-yt="dorw"]'); await sleep(200);
 const rw=await p.evaluate(u=>{const v=S.yt.videos.find(x=>x.u===u);return {st:v.status,r:v.rw.reasons,b:v.rw.before,c:v.complete};},u1); rec('ย้ายไปดูซ้ำพร้อมเหตุผล ช่วงเวลา และคะแนนก่อนดูซ้ำ',rw.st==='rewatch'&&rw.r.includes('จำสูตรไม่ได้')&&rw.b!=null&&rw.c,JSON.stringify(rw));
 await p.evaluate(()=>{Tube.ui.tab='dash'; go('yt');}); const dash=await p.evaluate(()=>Tube.stats(S.yt.videos)); rec('คลิปดูซ้ำไม่ถูกนับเป็นคลิปที่ยังไม่เคยเรียน',dash.todo===2&&dash.r===1&&dash.done===1,JSON.stringify(dash));
 await p.click('[data-yt="gotit"][data-u="'+u1+'"]'); await sleep(200); rec('"เข้าใจแล้ว" ต้องผ่าน Quiz หลังดูซ้ำก่อน',await p.evaluate(u=>S.yt.videos.find(x=>x.u===u).status==='rewatch',u1));
 await p.evaluate(u=>{ const v=S.yt.videos.find(x=>x.u===u); v.quiz.push({id:'t1',ts:Date.now()+5,score:80,src:'own'}); save(); Tube.ui.vt='learn'; go('ytv',u); },u1); await p.click('[data-yt="rwdone"]'); await p.click('[data-yt="gotit"]'); await sleep(200);
 rec('ผ่าน Quiz หลังดูซ้ำแล้วย้ายกลับไปดูแล้ว',await p.evaluate(u=>{const v=S.yt.videos.find(x=>x.u===u);return v.status==='watched'&&v.rw.n===1;},u1));
 // 8 smart rewatch suggest
 await p.evaluate(u=>{ const v=S.yt.videos.find(x=>x.u===u); v.quiz.push({id:'t2',ts:Date.now()+9,score:40,src:'own'}); save(); Tube.ui.tab='dash'; go('yt'); },u1);
 rec('Smart Rewatch แนะนำคลิปเมื่อ Quiz ต่ำกว่า 60%',/Quiz ล่าสุด 40%/.test(await p.textContent('#app')));
 // sample
 await p.click('[data-yt="sample"]'); const smp=await p.textContent('#app'); rec('ข้อมูลตัวอย่างติดป้ายชัดเจน และไม่ถูกบันทึกลงข้อมูลจริง',/ข้อมูลตัวอย่าง \(จำลอง\)/.test(smp)&&/45%/.test(smp)&&await p.evaluate(()=>S.yt.videos.length===3));
 await p.screenshot({path:OUT+'/yt-sample-390.png',fullPage:true}); await p.click('[data-yt="sample"]');
 // 9 plan
 await p.click('[data-yt="tab"][data-k="plan"]'); await p.fill('#ytTd',await p.evaluate(()=>addDays(todayStr(),-2))); await p.click('[data-yt="tadd"]'); await sleep(100); await p.fill('#ytTd',await p.evaluate(()=>addDays(todayStr(),-1))); await p.click('[data-yt="tadd"]'); await sleep(100);
 rec('เพิ่มงาน YouTube Video ในแผน และแสดงงานค้าง',/งานค้าง 2 รายการ/.test(await p.textContent('#app')));
 await p.click('[data-yt="tresched"]'); await sleep(100); const tk=await p.evaluate(()=>S.yt.tasks.map(t=>[t.d>=todayStr(),t.orig<todayStr()]));
 rec('จัดตารางใหม่: ย้ายงานค้างไปวันถัดไปและเก็บวันเดิมไว้',tk.every(x=>x[0]&&x[1]),JSON.stringify(tk));
 await p.evaluate(()=>go('plan')); rec('แผนการอ่านเดิมแสดงการ์ด "คลิป YouTube วันนี้" และส่วนเดิมยังอยู่',/คลิป YouTube วันนี้/.test(await p.textContent('#app'))&&/แผนการอ่านถึงวันสอบ/.test(await p.textContent('#app')));
 // 10 analytics
 await p.evaluate(()=>{Tube.ui.tab='ana'; go('yt');}); const an=await p.textContent('#app'); rec('Learning Analytics แยก 4 ด้าน',['A. Learning Volume','B. Learning Comprehension','C. Learning Retention','D. Exam Application'].every(s=>an.includes(s)));
 // 11 backup roundtrip + partial + merge
 const bk=await p.evaluate(()=>JSON.stringify(makeBackup())); const pr=await p.evaluate(t=>{const r=parseBackup(t);return {ok:r.ok,v:r.counts.videos};},bk); rec('Backup JSON มีข้อมูลคลิปและนำเข้ากลับได้',pr.ok&&pr.v===3,JSON.stringify(pr));
 const part=await p.evaluate(()=>{ const t=JSON.stringify(makeBackup('yt')); const r=parseBackup(t); return {ok:r.ok,partial:!!r.partial,keys:Object.keys(JSON.parse(t).data)}; }); rec('Export เฉพาะหมวด YouTube',part.ok&&part.partial&&part.keys.join()==='yt',JSON.stringify(part));
 const mg=await p.evaluate(()=>{ const a=JSON.parse(JSON.stringify(S)); const b=JSON.parse(JSON.stringify(S)); const v=b.yt.videos[1]; v.title='แก้จากเครื่อง B'; v.upd=Date.now()+1000; v.log={'2026-01-01':300}; b.yt.videos.push(Object.assign({},v,{u:'v-new',vid:'ZZZZZZZZZZZ',title:'คลิปใหม่จาก B'}));
   a.yt.videos[0].notes.summary='แก้จากเครื่อง A'; a.yt.videos[0].upd=Date.now()+2000; const m=mergeState(migrate(a),migrate(b)).state; return {n:m.yt.videos.length,t:m.yt.videos.find(x=>x.u===v.u).title,log:m.yt.videos.find(x=>x.u===v.u).log['2026-01-01'],a:m.yt.videos[0].notes.summary}; });
 rec('Merge/ซิงก์: รวมคลิปสองเครื่อง ไม่ทิ้งฝั่งใด',mg.n===4&&mg.t==='แก้จากเครื่อง B'&&mg.log===300&&mg.a==='แก้จากเครื่อง A',JSON.stringify(mg));
 const old=await p.evaluate(()=>{ const s=migrate({days:{},mistakes:[]}); return !!s.yt&&s.yt.channels[0].handle==='@themastergorpor'; }); rec('ข้อมูลเก่าที่ไม่มี yt ได้ช่องเริ่มต้นอัตโนมัติ (migrate ไม่ลบข้อมูลเดิม)',old);
 // csv
 await p.evaluate(()=>{Tube.ui.tab='lib'; go('yt');}); const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-yt="csv"]')]); const csvp=OUT+'/yt.csv'; await dl.saveAs(csvp); const csv=fs.readFileSync(csvp,'utf8'); rec('Export CSV คลิป',csv.charCodeAt(0)===0xfeff&&csv.split('\r\n').length===4,dl.suggestedFilename());
 // layout
 for(const vp of [[320,700],[390,844],[820,1180],[1280,800]]){ await p.setViewportSize({width:vp[0],height:vp[1]}); let over=[];
   for(const t of ['dash','ch','lib','todo','watched','rewatch','notes','test','plan','ana']){ await p.evaluate(k=>{Tube.ui.tab=k; go('yt');},t); await sleep(60); if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)) over.push(t); }
   for(const vt of ['learn','notes','und','quiz','rw']){ await p.evaluate(([k,u])=>{Tube.ui.vt=k; go('ytv',u);},[vt,u1]); await sleep(60); if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)) over.push('v-'+vt); }
   const navOk=await p.evaluate(()=>[...document.querySelectorAll('#nav button')].every(b=>b.scrollWidth<=b.clientWidth+1));
   rec('['+vp[0]+'px] ไม่มี Horizontal Overflow ทุกหน้า Tracker และป้ายเมนูล่างไม่ล้น',!over.length&&navOk,over.join(',')+(navOk?'':' nav overflow'));
   await p.evaluate(()=>{Tube.ui.tab='lib'; go('yt');}); await p.screenshot({path:OUT+'/yt-lib-'+vp[0]+'.png'}); }
 await p.evaluate(()=>{Tube.ui.tab='dash'; go('yt');}); await p.setViewportSize({width:390,height:844}); await p.screenshot({path:OUT+'/yt-dash-390.png',fullPage:true});
 rec('ไม่มี JavaScript error',errs.length===0,errs.slice(0,4).join(' | '));
 await b.close(); srv.kill(); console.log(R.filter(x=>x[1]).length+'/'+R.length+' PASS'); fs.writeFileSync(OUT+'/results.json',JSON.stringify(R,null,1));
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
