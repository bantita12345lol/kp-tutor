/* Service Worker · ครู ก.พ. ส่วนตัว
   - เก็บเฉพาะไฟล์แอป (precache) เพื่อใช้ออฟไลน์
   - ไม่เก็บข้อมูลการเรียน (ข้อมูลอยู่ใน IndexedDB ของหน้าเว็บ SW ไม่แตะ)
   - เวอร์ชันใหม่: ติดตั้งรอไว้ (waiting) จนผู้ใช้กด "อัปเดต" ในแอป
   ไฟล์นี้สร้างจาก service-worker.tmpl.js ด้วย tools/build.py อย่าแก้ VERSION/FILES ด้วยมือ */
const VERSION='1.7.0-fc9d4288';
const CACHE='kp-tutor-'+VERSION;
const FILES=[
 "./",
 "./index.html",
 "./offline.html",
 "./manifest.json",
 "./css/fonts.css",
 "./css/style.css",
 "./js/pwa.js",
 "./js/sync-config.js",
 "./js/sync.js",
 "./js/content.js",
 "./js/extra.js",
 "./js/youtube.js",
 "./js/skill.js",
 "./js/script.js",
 "./icons/apple-touch-icon.png",
 "./icons/favicon-32.png",
 "./icons/icon-192.png",
 "./icons/icon-512.png",
 "./icons/icon-maskable-512.png",
 "./assets/fonts/bai-jamjuree-latin-500-normal.woff2",
 "./assets/fonts/bai-jamjuree-latin-600-normal.woff2",
 "./assets/fonts/bai-jamjuree-latin-700-normal.woff2",
 "./assets/fonts/bai-jamjuree-thai-500-normal.woff2",
 "./assets/fonts/bai-jamjuree-thai-600-normal.woff2",
 "./assets/fonts/bai-jamjuree-thai-700-normal.woff2",
 "./assets/fonts/ibm-plex-mono-latin-500-normal.woff2",
 "./assets/fonts/ibm-plex-mono-latin-600-normal.woff2",
 "./assets/fonts/ibm-plex-sans-thai-latin-400-normal.woff2",
 "./assets/fonts/ibm-plex-sans-thai-latin-500-normal.woff2",
 "./assets/fonts/ibm-plex-sans-thai-latin-600-normal.woff2",
 "./assets/fonts/ibm-plex-sans-thai-thai-400-normal.woff2",
 "./assets/fonts/ibm-plex-sans-thai-thai-500-normal.woff2",
 "./assets/fonts/ibm-plex-sans-thai-thai-600-normal.woff2"
];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kp-tutor-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('message',e=>{
  if(!e.data) return;
  if(e.data.type==='SKIP_WAITING') self.skipWaiting();
  if(e.data.type==='GET_VERSION'&&e.source) e.source.postMessage({type:'VERSION',version:VERSION});
});
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url); if(url.origin!==location.origin) return;
  if(req.mode==='navigate'){
    /* หน้าแอปเป็นหน้าเดียว: ใช้ index.html จาก cache (เร็วและใช้ออฟไลน์ได้) */
    e.respondWith(caches.open(CACHE).then(async c=>{
      const scopePath=new URL(self.registration.scope).pathname;
      const isApp=url.pathname===scopePath||url.pathname===scopePath+'index.html';
      if(isApp){ const hit=await c.match('./index.html'); if(hit) return hit; }
      try{ return await fetch(req); }catch(err){ return (await c.match('./offline.html'))||Response.error(); }
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(req,{ignoreSearch:true}); if(hit) return hit;
    try{ return await fetch(req); }catch(err){ return Response.error(); }
  }));
});
