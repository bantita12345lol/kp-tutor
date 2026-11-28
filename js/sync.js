/* ===== ซิงก์ข้ามเครื่องด้วย Supabase (ไม่บังคับ) =====
   - ข้อมูลหลักยังอยู่ใน IndexedDB ของเครื่องเสมอ ซิงก์เป็นชั้นเสริม ใช้ออฟไลน์ได้ตามเดิม
   - ใช้เฉพาะ Project URL + anon/publishable key (เปิดเผยได้) ความปลอดภัยมาจาก Row Level Security
   - ห้ามใส่ service_role / secret key แอปจะปฏิเสธ
   - 1 ผู้ใช้ = 1 แถวในตาราง kp_state (blob = ข้อมูลทั้งหมด, ts = เวลาแก้ล่าสุด)
   - ชนกัน (แก้ทั้งสองเครื่องก่อนซิงก์) = รวมด้วย mergeState() แบบเดียวกับ Import › Merge ไม่ทิ้งข้อมูลฝั่งใด
   - ก่อนเขียนทับข้อมูลในเครื่องด้วยข้อมูลจากคลาวด์ จะเก็บสำเนา 1 ชุด (ย้อนกลับได้)
   เรียก REST API ของ Supabase โดยตรง ไม่ต้องโหลดไลบรารีภายนอก */
(function(){
  const CFG_KEY='kp-tutor-sync-config', AUTH_KEY='kp-tutor-sync-auth', ST_KEY='kp-tutor-sync-state';
  const LS={ get(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } },
             set(k,v){ try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,JSON.stringify(v)); }catch(e){} } };
  const Sync={status:'off',msg:'',busy:false,again:false,timer:null,applying:false};
  const ui={err:'',info:'',edit:false};

  /* ---------- config ---------- */
  function cfg(){ const c=LS.get(CFG_KEY)||{}; const d=window.KP_SYNC_CONFIG||{};
    const url=(c.url||d.url||'').trim().replace(/\/+$/,''); const key=(c.key||d.anonKey||'').trim();
    return {url,key,fromFile:!c.url&&!!d.url}; }
  Sync.configured=()=>{ const c=cfg(); return !!(c.url&&c.key); };
  function keyProblem(key){
    if(!key) return 'ยังไม่ได้ใส่ key';
    if(/^sb_secret_/i.test(key)) return 'นี่คือ secret key ห้ามใช้ในแอป ให้ใช้ publishable key (sb_publishable_…) หรือ anon key';
    if(/^eyJ/.test(key)){ try{ const p=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); if(p.role==='service_role') return 'นี่คือ service_role key ห้ามใช้ในแอป ให้ใช้ anon public key'; if(p.role!=='anon') return 'key นี้ไม่ใช่ anon key'; }catch(e){ return 'รูปแบบ key ไม่ถูกต้อง'; } return ''; }
    if(/^sb_publishable_/.test(key)) return '';
    return 'รูปแบบ key ไม่ถูกต้อง (ควรขึ้นต้นด้วย sb_publishable_ หรือ eyJ)'; }
  function urlProblem(url){ if(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) return 'Project URL ต้องเป็นแบบ https://xxxx.supabase.co'; return ''; }

  /* ---------- state ---------- */
  function st(){ return Object.assign({lastSynced:null,remoteTs:0,localTsAtSync:0,userId:null,lastError:''},LS.get(ST_KEY)||{}); }
  function setSt(p){ LS.set(ST_KEY,Object.assign(st(),p)); }
  function auth(){ return LS.get(AUTH_KEY); }
  Sync.user=()=>{ const a=auth(); return a&&a.user&&a.user.id?a.user:null; };
  Sync.active=()=>Sync.configured()&&!!Sync.user();

  /* ---------- REST ---------- */
  async function api(path,opt,useAuth){ opt=opt||{}; const c=cfg();
    const h=Object.assign({apikey:c.key,'Content-Type':'application/json'},opt.headers||{});
    if(useAuth!==false){ const t=await token(); if(!t){ const e=new Error('ยังไม่ได้เข้าสู่ระบบ'); e.status=401; throw e; } h.Authorization='Bearer '+t; }
    let r; try{ r=await fetch(c.url+path,{method:opt.method||'GET',headers:h,body:opt.body!=null?JSON.stringify(opt.body):undefined,cache:'no-store'}); }
    catch(e){ const x=new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'); x.network=true; throw x; }
    const txt=await r.text(); let j=null; try{ j=txt?JSON.parse(txt):null; }catch(e){}
    if(!r.ok){ const e=new Error((j&&(j.msg||j.message||j.error_description||j.error_code||j.error))||('HTTP '+r.status)); e.status=r.status; e.code=j&&(j.error_code||j.code); throw e; }
    return j; }
  function saveAuth(j){ const a={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),user:{id:j.user&&j.user.id,email:j.user&&j.user.email}}; LS.set(AUTH_KEY,a); return a; }
  async function token(){ let a=auth(); if(!a) return null;
    if((a.expires_at||0)*1000-Date.now()<60000){
      try{ a=saveAuth(await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:a.refresh_token}},false)); }
      catch(e){ if(e.status===400||e.status===401){ LS.set(AUTH_KEY,null); Sync.status='auth'; } throw e; } }
    return a.access_token; }

  /* ---------- helpers ---------- */
  const hasData=s=>{ const c=countRecords(s); return c.answers>0||c.mistakes>0||c.mocks>0||c.flashcards>0||!!s.profile; };
  function blobOf(s){ const o=JSON.parse(JSON.stringify(s)); delete o.cur; return o; } /* ชุดข้อสอบที่ทำค้างเป็นของเครื่องนั้น */
  async function applyLocal(next,label){ /* เขียนข้อมูลจากคลาวด์ลงเครื่อง โดยเก็บสำเนาเดิมไว้ก่อน */
    Sync.applying=true;
    try{ await flush(); await snapPut('pre-sync',JSON.stringify({ts:Date.now(),label,state:JSON.stringify(S)}));
      const cur=S.cur, dev=S.meta.device; S=next; S.cur=cur; S.meta.device=dev; store.lastStr=''; await flush(); render(); }
    finally{ Sync.applying=false; } }
  function hm(iso){ return iso?new Date(iso).toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'}):''; }
  function dt(iso){ return iso?new Date(iso).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'}):'ยังไม่เคย'; }

  /* ---------- sync cycle ---------- */
  Sync.now=async function(reason){
    if(!Sync.active()){ Sync.status=Sync.configured()?'signedout':'off'; paint(); return; }
    if(Sync.busy){ Sync.again=true; return; }
    if(!navigator.onLine){ Sync.status='pending'; Sync.msg='ออฟไลน์ จะซิงก์เมื่อกลับมาออนไลน์'; paint(); return; }
    Sync.busy=true; Sync.status='syncing'; paint();
    try{
      await flush();
      const u=Sync.user(); let s=st();
      if(s.userId!==u.id){ setSt({remoteTs:0,localTsAtSync:0,userId:u.id,lastSynced:null}); s=st(); }
      const rows=await api('/rest/v1/kp_state?select=ts,device,blob,updated_at&user_id=eq.'+encodeURIComponent(u.id));
      const remote=rows&&rows[0]||null;
      const localChanged=(S.ts||0)!==s.localTsAtSync;
      let push=false, note='';
      if(!remote){ push=true; note='อัปโหลดข้อมูลชุดแรกขึ้นคลาวด์แล้ว'; }
      else{
        const R=migrate(remote.blob);
        const remoteChanged=remote.ts!==s.remoteTs;
        if(!s.remoteTs){ /* ซิงก์ครั้งแรกในเครื่องนี้ */
          if(hasData(S)&&localChanged){ const m=mergeState(S,R).state; m.ts=Date.now(); await applyLocal(m,'merge'); push=true; note='รวมข้อมูลในเครื่องนี้กับคลาวด์แล้ว (ไม่มีข้อมูลหาย)'; }
          else{ R.ts=remote.ts; await applyLocal(R,'replace'); note='โหลดข้อมูลจากคลาวด์มาที่เครื่องนี้แล้ว'; } }
        else if(remoteChanged&&localChanged){ const m=mergeState(S,R).state; m.ts=Date.now(); await applyLocal(m,'merge'); push=true; note='มีการแก้ทั้งสองเครื่อง ระบบรวมข้อมูลให้แล้ว'; }
        else if(remoteChanged){ R.ts=remote.ts; await applyLocal(R,'replace'); note='อัปเดตจากเครื่องอื่นแล้ว'; }
        else if(localChanged){ push=true; }
      }
      let remoteTs=remote?remote.ts:0;
      if(push){
        await api('/rest/v1/kp_state?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
          body:{user_id:u.id,blob:blobOf(S),ts:S.ts,device:S.meta.device,updated_at:new Date().toISOString()}});
        remoteTs=S.ts; }
      setSt({lastSynced:new Date().toISOString(),remoteTs,localTsAtSync:S.ts,userId:u.id,lastError:''});
      Sync.status='ok'; Sync.msg=note;
    }catch(e){
      Sync.status=(e.status===401||Sync.status==='auth')?'auth':e.network?'pending':'error';
      Sync.msg=e.status===404||e.code==='42P01'||e.code==='PGRST205'?'ไม่พบตาราง kp_state ใน Supabase ให้รัน SQL ตามคู่มือก่อน':e.message;
      setSt({lastError:Sync.msg});
    }finally{ Sync.busy=false; paint(); if(Sync.again){ Sync.again=false; Sync.schedule(1000); } }
  };
  Sync.schedule=function(ms){ if(!Sync.active()) return; clearTimeout(Sync.timer); if(Sync.status!=='syncing'){ Sync.status='pending'; Sync.msg=''; paint(); } Sync.timer=setTimeout(()=>Sync.now('save'),ms==null?6000:ms); };
  Sync.onLocalSave=function(){ if(Sync.applying||!Sync.active()) return; if((S.ts||0)===st().localTsAtSync) return; Sync.schedule(); };

  /* ---------- auth actions ---------- */
  async function signIn(email,pw){ const j=await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password:pw}},false); saveAuth(j); }
  async function signUp(email,pw){ const j=await api('/auth/v1/signup',{method:'POST',body:{email,password:pw}},false);
    if(j&&j.access_token){ saveAuth(j); return 'in'; } return 'confirm'; }
  async function signOut(){ try{ await api('/auth/v1/logout',{method:'POST'}); }catch(e){} LS.set(AUTH_KEY,null); LS.set(ST_KEY,null); Sync.status='signedout'; Sync.msg=''; }

  /* ---------- UI ---------- */
  Sync.label=function(){ const s=st();
    switch(Sync.status){ case 'ok': return 'ซิงก์แล้ว · '+hm(s.lastSynced); case 'syncing': return 'กำลังซิงก์…'; case 'pending': return 'รอซิงก์';
      case 'error': return 'ซิงก์ไม่สำเร็จ'; case 'auth': return 'ต้องเข้าสู่ระบบใหม่'; default: return ''; } };
  function paint(){ const el=document.getElementById('syncHdr'); if(el){ const l=Sync.active()||Sync.status==='auth'?Sync.label():''; el.hidden=!l; el.textContent=l?'☁ '+l:''; el.dataset.st=Sync.status; }
    const b=document.getElementById('syncBox'); const ae=document.activeElement; if(b&&!(ae&&b.contains(ae)&&/^(INPUT|TEXTAREA)$/.test(ae.tagName))) b.innerHTML=boxHTML(); }
  Sync.paint=paint;
  function boxHTML(){ const c=cfg(), u=Sync.user(), s=st();
    const err=ui.err?'<div class="note" style="background:var(--bad-soft)">'+esc(ui.err)+'</div>':''; const info=ui.info?'<div class="note ref">'+esc(ui.info)+'</div>':'';
    if(!Sync.configured()||ui.edit) return '<p class="small" style="margin:0">ใส่ค่าจากโปรเจกต์ Supabase ของคุณ (Project Settings › API) ทำครั้งเดียวต่อเครื่อง ดูขั้นตอนใน <button class="linkbtn" data-nav="help">คู่มือ</button></p>'+
      '<label class="small" for="syUrl">Project URL</label><input type="url" id="syUrl" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://xxxx.supabase.co" value="'+esc(ui.draft?ui.draft.url:c.url)+'">'+
      '<label class="small" for="syKey">anon public key / publishable key</label><input type="text" id="syKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sb_publishable_… หรือ eyJ…" value="'+esc(ui.draft?ui.draft.key:c.key)+'">'+
      '<p class="small muted" style="margin:0">ห้ามใช้ service_role / secret key · key แบบ anon เปิดเผยได้ ข้อมูลถูกป้องกันด้วย Row Level Security</p>'+err+info+
      '<div class="grid2">'+(ui.edit?'<button class="btn" data-act="sy-canceledit">ยกเลิก</button>':'')+'<button class="btn pri" data-act="sy-savecfg">บันทึกและทดสอบการเชื่อมต่อ</button>'+(Sync.configured()&&!c.fromFile?'<button class="btn" data-act="sy-clearcfg">ล้างค่าเชื่อมต่อ</button>':'')+'</div>';
    if(!u) return (Sync.status==='auth'?'<div class="note basic">การเข้าสู่ระบบหมดอายุ เข้าสู่ระบบอีกครั้ง ข้อมูลในเครื่องยังอยู่ครบ</div>':'')+
      '<p class="small" style="margin:0">ใช้บัญชีเดียวกันทุกเครื่อง ข้อมูลจะซิงก์อัตโนมัติ</p>'+
      '<label class="small" for="syEmail">อีเมล</label><input type="email" id="syEmail" autocomplete="username" autocapitalize="off" spellcheck="false">'+
      '<label class="small" for="syPw">รหัสผ่าน (อย่างน้อย 6 ตัว)</label><input type="password" id="syPw" autocomplete="current-password">'+err+info+
      '<div class="grid2"><button class="btn pri" data-act="sy-in">เข้าสู่ระบบ</button><button class="btn" data-act="sy-up">สมัครบัญชีใหม่</button></div>'+
      '<button class="btn ghost small" data-act="sy-edit" style="align-self:flex-start">เปลี่ยนค่าเชื่อมต่อ Supabase</button>';
    const pill={ok:'ok',syncing:'',pending:'warn',error:'bad',auth:'bad'}[Sync.status]||'';
    return '<div class="tblw"><table><tr><td>บัญชี</td><td>'+esc(u.email||'')+'</td></tr><tr><td>สถานะ</td><td><span class="pill '+pill+'">'+esc(Sync.label()||'ยังไม่ได้ซิงก์')+'</span></td></tr><tr><td>ซิงก์ล่าสุด</td><td>'+esc(dt(s.lastSynced))+'</td></tr></table></div>'+
      (Sync.msg?'<div class="note '+(Sync.status==='error'||Sync.status==='auth'?'" style="background:var(--bad-soft)':'ref')+'">'+esc(Sync.msg)+'</div>':'')+err+info+
      '<div class="grid2"><button class="btn pri" data-act="sy-now">ซิงก์ตอนนี้</button><button class="btn" data-act="sy-out">ออกจากระบบ</button></div>'+
      '<button class="btn ghost small" data-act="sy-undo" style="align-self:flex-start">ย้อนกลับข้อมูลก่อนรับจากคลาวด์ครั้งล่าสุด</button>'+
      '<p class="small muted" style="margin:0">ซิงก์อัตโนมัติหลังบันทึก และเมื่อเปิดแอป · ออฟไลน์ใช้งานได้ปกติ จะส่งเมื่อออนไลน์ · ถ้าแก้ทั้งสองเครื่องก่อนซิงก์ ระบบรวมข้อมูลแบบเดียวกับ Merge</p>'; }
  Sync.card=function(){ return '<div class="card"><h3>ซิงก์ข้ามเครื่อง (Supabase)</h3><div id="syncBox" style="display:flex;flex-direction:column;gap:10px">'+boxHTML()+'</div></div>'; };
  Sync.line=function(){ if(!Sync.configured()) return 'ซิงก์คลาวด์: ยังไม่ได้ตั้งค่า (ใช้ Export/Import)'; if(!Sync.user()) return 'ซิงก์คลาวด์: ยังไม่ได้เข้าสู่ระบบ'; return 'ซิงก์คลาวด์: '+(Sync.label()||'พร้อม')+' · '+(Sync.user().email||''); };

  const val=id=>((document.getElementById(id)||{}).value||'').trim();
  async function act(a){ ui.err=''; ui.info='';
    try{
      if(a==='sy-savecfg'){ const url=val('syUrl').replace(/\/+$/,''), key=val('syKey'); ui.draft={url,key}; const p=urlProblem(url)||keyProblem(key); if(p){ ui.err=p; return; }
        const r=await fetch(url+'/auth/v1/settings',{headers:{apikey:key}}).catch(()=>null);
        if(!r){ ui.err='เชื่อมต่อ '+url+' ไม่ได้ ตรวจ URL และอินเทอร์เน็ต'; return; } if(!r.ok){ ui.err='Supabase ตอบ HTTP '+r.status+' ตรวจว่า key ถูกต้อง'; return; }
        LS.set(CFG_KEY,{url,key}); ui.edit=false; ui.draft=null; ui.info='เชื่อมต่อ Supabase สำเร็จ ต่อไปสมัครบัญชีหรือเข้าสู่ระบบ'; return; }
      if(a==='sy-clearcfg'){ LS.set(CFG_KEY,null); ui.info='ล้างค่าเชื่อมต่อแล้ว'; return; }
      if(a==='sy-edit'){ ui.edit=true; return; } if(a==='sy-canceledit'){ ui.edit=false; return; }
      if(a==='sy-in'||a==='sy-up'){ const em=val('syEmail'), pw=(document.getElementById('syPw')||{}).value||'';
        if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){ ui.err='ใส่อีเมลให้ถูกต้อง'; return; } if(pw.length<6){ ui.err='รหัสผ่านอย่างน้อย 6 ตัวอักษร'; return; }
        if(a==='sy-up'){ const r=await signUp(em,pw); if(r==='confirm'){ ui.info='สมัครแล้ว เปิดอีเมลแล้วกดลิงก์ยืนยัน จากนั้นกลับมากด "เข้าสู่ระบบ" ที่นี่ (ลิงก์อาจเปิดใน Safari ไม่เป็นไร)'; return; } }
        else await signIn(em,pw);
        setSt({remoteTs:0,localTsAtSync:0,userId:null}); ui.info='เข้าสู่ระบบแล้ว กำลังซิงก์…'; paint(); await Sync.now('login'); ui.info=''; return; }
      if(a==='sy-now'){ await Sync.now('manual'); return; }
      if(a==='sy-out'){ await signOut(); ui.info='ออกจากระบบแล้ว ข้อมูลในเครื่องนี้ยังอยู่ครบ'; return; }
      if(a==='sy-undo'){ const raw=await snapGet('pre-sync'); if(!raw){ ui.err='ยังไม่มีสำเนาก่อนรับข้อมูลจากคลาวด์'; return; }
        const o=JSON.parse(raw); const ok=await applyState(migrate(JSON.parse(o.state)),'undo-sync'); ui.info=ok?'ย้อนกลับไปข้อมูลก่อนรับจากคลาวด์ ('+new Date(o.ts).toLocaleString('th-TH')+') แล้ว · กด "ซิงก์ตอนนี้" เพื่อส่งข้อมูลนี้ขึ้นคลาวด์':'ย้อนกลับไม่สำเร็จ'; return; }
    }catch(e){ ui.err=(a==='sy-in'&&e.status===400)?(/confirm/i.test(e.message)?'ยังไม่ได้ยืนยันอีเมล เปิดอีเมลแล้วกดลิงก์ยืนยันก่อน':'อีเมลหรือรหัสผ่านไม่ถูกต้อง'):(e.message||'เกิดข้อผิดพลาด'); }
    finally{ paint(); } }
  document.addEventListener('click',e=>{ const b=e.target.closest('button[data-act^="sy-"]'); if(!b) return; b.disabled=true; act(b.dataset.act).finally(()=>{ b.disabled=false; paint(); }); });

  /* ---------- triggers ---------- */
  window.addEventListener('online',()=>Sync.schedule(500));
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') Sync.schedule(800); });
  window.addEventListener('load',()=>{ if(Sync.active()) Sync.schedule(1500); else { Sync.status=Sync.configured()?'signedout':'off'; paint(); } });
  setInterval(()=>{ if(document.visibilityState==='visible'&&Sync.active()&&Sync.status!=='syncing') Sync.now('poll'); },120000);
  window.KPSync=Sync;
})();
