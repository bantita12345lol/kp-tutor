// ทดสอบ v1.5.0: ระดับ ง่าย/กลาง/ยาก · ชุดไม่ซ้ำ · ตัวกรองระดับในค้นหา
const {chromium}=require('playwright');const {spawn}=require('child_process');const path=require('path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); const R=[]; const rec=(n,ok,d)=>{R.push([n,ok]);console.log((ok?'PASS':'FAIL')+' | '+n+' | '+(d||''));};
(async()=>{ const srv=spawn('python3',['-m','http.server','8767','--bind','127.0.0.1'],{cwd:path.resolve(__dirname,'../..'),stdio:'ignore'}); await sleep(800);
 const b=await chromium.launch(); const errs=[]; for(const vp of [{width:390,height:844},{width:820,height:1180}]){
 const p=await b.newPage({viewport:vp}); p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://127.0.0.1:8767/'+path.basename(path.resolve(__dirname,'..'))+'/'); await p.waitForSelector('#app');
 await p.evaluate(()=>{ if(!S.profile) S.profile={anaStrong:false,engStart:1}; go('practice'); }); await p.waitForSelector('[data-act="level"]');
 const cells=await p.$$eval('[data-act="level"]',a=>a.map(x=>x.dataset.s+x.dataset.lv+':'+x.textContent));
 rec('['+vp.width+'] การ์ดฝึกตามระดับ 9 ปุ่ม (3 วิชา × ง่าย/กลาง/ยาก)',cells.length===9,cells.join(' '));
 const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth); rec('['+vp.width+'] หน้า "ทำข้อสอบ" ไม่ล้นแนวนอน',!ov);
 for(const s of ['eng','law','ana']) for(const lv of ['A','B','C']){
   const r=await p.evaluate(([s,lv])=>{ const ids=pickLevel(s,lv,10); const qs=ids.map(getQ); return {n:ids.length,uniq:new Set(ids).size,uniqQ:new Set(qs.map(q=>q.q)).size,lvOk:qs.every(q=>q.lv===lv),subOk:qs.every(q=>q.s===s)}; },[s,lv]);
   if(vp.width===390) rec('ชุด '+s+' ระดับ '+lv+': 10 ข้อ ไม่ซ้ำ ระดับตรง',r.n===10&&r.uniq===10&&r.uniqQ===10&&r.lvOk&&r.subOk,JSON.stringify(r)); }
 await p.click('[data-act="level"][data-s="eng"][data-lv="C"]'); await p.waitForSelector('[data-ans]');
 const pill=await p.$eval('.qhead',e=>e.textContent); rec('['+vp.width+'] หัวข้อสอบแสดงป้าย "ยาก"',/ยาก/.test(pill),pill.slice(0,80));
 if(vp.width===390){
  const r=await p.evaluate(()=>{ const t=[]; for(const s of ['eng','law']) for(const n of [15,25,80,200]){ const ids=pickStatic(s,n); t.push(s+n+':'+ids.length+'/'+new Set(ids).size); } return t; });
  rec('ชุดวันนี้/Mock (pickStatic) ไม่มีข้อซ้ำแม้ขอเกินคลัง',r.every(x=>{const [a,b]=x.split(':')[1].split('/');return a===b;}),r.join(' '));
  const unseen=await p.evaluate(()=>{ BANK.filter(q=>q.s==='law'&&q.lv==='A').slice(0,15).forEach(q=>S.seen[q.id]=[1,1,todayStr()]); const ids=pickLevel('law','A',5); return ids.every(id=>!S.seen[id]); });
  rec('เลือกข้อที่ยังไม่เคยทำก่อน (ระดับ ง่าย กฎหมาย)',unseen);
  await p.evaluate(()=>go('search')); await p.waitForSelector('[data-sf="lv"]'); await p.click('[data-sf="lv"][data-v="C"]'); await sleep(200);
  const t=await p.$eval('#srchOut',e=>e.textContent); const n=await p.$$eval('#srchOut [data-act="sq"]',a=>a.length);
  rec('ค้นหา: เลือกระดับ "ยาก" โดยไม่พิมพ์ แสดงเฉพาะข้อยาก',n>0&&!/ง่าย|กลาง/.test(t.replace(/ข้อสอบในคลัง.*?\)/,'')),n+' ข้อ');
  await p.fill('#srchBox','passive'); await sleep(200); const t2=await p.$eval('#srchOut',e=>e.textContent); rec('ค้นหา "passive" + ระดับยาก',/ข้อสอบในคลัง/.test(t2)||/ไม่พบ/.test(t2),t2.slice(0,60));
 }
 await p.close(); }
 rec('ไม่มี JavaScript error',errs.length===0,errs.join(' | '));
 await b.close(); srv.kill(); console.log(R.filter(x=>x[1]).length+'/'+R.length+' PASS');
})().catch(e=>{console.error('CRASH',e);process.exit(1)});
