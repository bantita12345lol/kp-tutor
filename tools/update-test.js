// ทดสอบการอัปเดตเวอร์ชันแบบแยก (Service Worker waiting → กดอัปเดต → โหลดเวอร์ชันใหม่) · OFF=1 = ผ่านช่วงออฟไลน์ก่อน
const {chromium}=require('playwright');const {execSync,spawn}=require('child_process');const fs=require('fs');
const SRC=require('path').resolve(__dirname,'..'); const SITE=(process.env.OUT_DIR||require('os').tmpdir()+'/kp-upd')+'/site'; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ execSync(`rm -rf ${SITE}; mkdir -p ${SITE}; cp -r ${SRC} ${SITE}/kp-tutor; rm -rf ${SITE}/kp-tutor/.git`);
 const srv=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1'],{cwd:SITE,stdio:'ignore'}); await sleep(800);
 const b=await chromium.launch(); const ctx=await b.newContext(); const p=await ctx.newPage(); const URL='http://127.0.0.1:8766/kp-tutor/';
 await p.goto(URL); await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:20000}).catch(async()=>{await p.reload();});
 await p.waitForFunction(()=>navigator.serviceWorker.controller&&PWA.reg,null,{timeout:20000});
 const ver=()=>p.evaluate(()=>new Promise(r=>{navigator.serviceWorker.addEventListener('message',e=>r(e.data.version),{once:true}); navigator.serviceWorker.controller.postMessage({type:'GET_VERSION'});}));
 const v1=await ver();
 if(process.env.OFF){ await ctx.setOffline(true); await p.reload(); await p.waitForSelector('#app .card'); await p.goto(URL+'nope.html').catch(()=>{}); await ctx.setOffline(false); await p.goto(URL); await p.waitForSelector('#app .card'); }
 fs.appendFileSync(SITE+'/kp-tutor/css/style.css','\n/*u*/\n'); execSync('python3 tools/build.py',{cwd:SITE+'/kp-tutor'});
 console.log(await p.evaluate(()=>PWA.check())); await p.waitForSelector('#updBar:not([hidden])',{timeout:10000});
 const t0=Date.now(); await Promise.all([p.waitForEvent('load',{timeout:15000}).catch(e=>'noload'),p.click('#updNow')]);
 await p.waitForSelector('#app .card'); await sleep(800); const v2=await ver(); console.log(process.env.OFF?'WITH offline phase':'NO offline phase', v1,'->',v2, v1!==v2?'PASS':'FAIL', Date.now()-t0,'ms');
 await b.close(); srv.kill(); })().catch(e=>{console.error(e);process.exit(1)});
