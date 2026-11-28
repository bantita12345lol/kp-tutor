/* ===== PWA: Service Worker · แจ้งเวอร์ชันใหม่ · ปุ่มติดตั้ง =====
   Service Worker เก็บเฉพาะไฟล์แอป (HTML/CSS/JS/ฟอนต์/ไอคอน) ไม่เก็บข้อมูลการเรียน
   ข้อมูลการเรียนอยู่ใน IndexedDB ซึ่ง Service Worker ไม่แตะ */
(function(){
  const PWA={canInstall:false,reg:null,waiting:null,swVersion:null};
  let deferred=null;
  window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); deferred=e; PWA.canInstall=true; if(typeof view!=='undefined'&&view==='settings') render(); });
  window.addEventListener('appinstalled',()=>{ deferred=null; PWA.canInstall=false; if(typeof toast==='function') toast('ติดตั้งแอปแล้ว'); });
  PWA.install=async()=>{ if(!deferred) return false; deferred.prompt(); const r=await deferred.userChoice.catch(()=>null); deferred=null; PWA.canInstall=false; return r&&r.outcome==='accepted'; };
  PWA.status=()=>{ if(!('serviceWorker' in navigator)) return 'เบราว์เซอร์นี้ไม่รองรับ (ใช้ออนไลน์ได้ตามปกติ)';
    if(!PWA.reg) return 'กำลังเตรียม…'; if(PWA.waiting) return 'มีเวอร์ชันใหม่รอติดตั้ง';
    return navigator.serviceWorker.controller?'พร้อมใช้ออฟไลน์'+(PWA.swVersion?' (ไฟล์ชุด '+PWA.swVersion+')':''):'ดาวน์โหลดไฟล์ออฟไลน์แล้ว จะใช้ได้ตั้งแต่การเปิดครั้งถัดไป'; };

  function banner(){ let el=document.getElementById('updBar'); if(!el){ el=document.createElement('div'); el.id='updBar'; el.className='updbar'; el.setAttribute('role','status');
      el.innerHTML='<span>มีเวอร์ชันใหม่ของแอป</span><button class="btn small" id="updLater">ภายหลัง</button><button class="btn pri small" id="updNow">อัปเดต</button>'; document.body.appendChild(el);
      el.querySelector('#updLater').onclick=()=>{ el.hidden=true; };
      el.querySelector('#updNow').onclick=applyUpdate; }
    el.hidden=false; }
  async function applyUpdate(){ const b=document.getElementById('updNow'); if(b){ b.disabled=true; b.textContent='กำลังบันทึก…'; }
    /* บันทึกข้อมูลให้เสร็จก่อนสลับเวอร์ชัน */
    try{ if(typeof flush==='function') await flush(); }catch(e){}
    if(PWA.waiting) PWA.waiting.postMessage({type:'SKIP_WAITING'}); else location.reload(); }
  function track(reg){ PWA.reg=reg;
    if(reg.waiting&&navigator.serviceWorker.controller){ PWA.waiting=reg.waiting; banner(); }
    reg.addEventListener('updatefound',()=>{ const w=reg.installing; if(!w) return;
      w.addEventListener('statechange',()=>{ if(w.state==='installed'&&navigator.serviceWorker.controller){ PWA.waiting=w; banner(); } }); }); }
  PWA.check=async()=>{ if(!PWA.reg) return 'ยังไม่พร้อม ลองใหม่อีกครั้ง'; if(!navigator.onLine) return 'ออฟไลน์อยู่ ตรวจเวอร์ชันใหม่ไม่ได้';
    try{ await PWA.reg.update(); }catch(e){ return 'ตรวจไม่สำเร็จ ('+(e&&e.message||'error')+')'; }
    await new Promise(r=>setTimeout(r,1500)); return PWA.waiting?'พบเวอร์ชันใหม่ กด "อัปเดต" ที่แถบด้านบน':'ใช้เวอร์ชันล่าสุดอยู่แล้ว'; };

  if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
    let reloading=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(reloading) return; if(!PWA.waiting) return; reloading=true; location.reload(); });
    navigator.serviceWorker.addEventListener('message',e=>{ if(e.data&&e.data.type==='VERSION') PWA.swVersion=e.data.version; });
    window.addEventListener('load',()=>{
      navigator.serviceWorker.register('./service-worker.js',{scope:'./'}).then(reg=>{ track(reg);
        if(navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({type:'GET_VERSION'});
        /* ตรวจเวอร์ชันใหม่เมื่อกลับมาเปิดแอป (ไม่เกินชั่วโมงละครั้ง) */
        let last=Date.now(); document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&Date.now()-last>3600e3&&navigator.onLine){ last=Date.now(); reg.update().catch(()=>{}); } });
      }).catch(err=>{ PWA.error=String(err); });
    });
    /* ติดตั้งเป็นแอปแล้ว: ขอเก็บข้อมูลถาวรอัตโนมัติ 1 ครั้ง */
    try{ const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
      if(standalone&&navigator.storage&&navigator.storage.persist&&!localStorage.getItem('kp-tutor-persist-asked')){ localStorage.setItem('kp-tutor-persist-asked','1'); navigator.storage.persist().catch(()=>{}); } }catch(e){}
  }
  /* สถานะออนไลน์/ออฟไลน์ */
  function net(){ document.documentElement.classList.toggle('offline',!navigator.onLine); const el=document.getElementById('netSt'); if(el) el.hidden=navigator.onLine; }
  window.addEventListener('online',net); window.addEventListener('offline',net); document.addEventListener('DOMContentLoaded',net);
  window.PWA=PWA;
})();
