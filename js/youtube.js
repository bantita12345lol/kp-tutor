/* ===== YouTube Learning Tracker (v1.6.0, ใช้ร่วมกับ Learning Loop v1.7.0) =====
   เมนูในแอปเดิม ข้อมูลอยู่ใน S.yt จึงไปกับ Backup / Export / Import / ซิงก์ Supabase เหมือนข้อมูลอื่น
   ข้อจำกัดที่บอกผู้ใช้ตรง ๆ:
   - ระบบตรวจไม่ได้ว่าดูคลิปในแอป YouTube หรือเว็บ YouTube ไปแล้ว นับได้เฉพาะเวลาที่เล่นในเครื่องเล่นของแอปนี้ หรือจับเวลาเอง
   - Quiz ที่ไม่มี Transcript/โน้ต ไม่ได้มาจากเนื้อหาคลิป และติดป้ายบอกเสมอ
   - ตัวเลขตัวอย่างแสดงเฉพาะเมื่อกด "ดูตัวอย่าง" และติดป้าย "ข้อมูลตัวอย่าง" */
const Tube=(function(){
  const DEF_CH={id:'ch-themasters',name:'พี่ก็อต พี่นัท The Masters ติวสอบราชการ',handle:'@themastergorpor',url:'https://www.youtube.com/@themastergorpor',avatar:'',banner:'',added:'2026-11-29',def:true,upd:0,api:null};
  const CATS=[['ana','ความสามารถในการคิดวิเคราะห์','ana'],['eng','ภาษาอังกฤษ','eng'],['lawkp','กฎหมาย ก.พ.','law'],['lawadm','พ.ร.บ. ระเบียบบริหารราชการแผ่นดิน','law'],['lawoth','กฎหมายอื่น ๆ','law'],['gen','วิชาความรู้ทั่วไป',null],['tech','เทคนิคการทำข้อสอบ',null],['old','แนวข้อสอบเก่า',null],['mock','Mock Exam',null],['other','อื่น ๆ',null]];
  const CAT={}; CATS.forEach(c=>CAT[c[0]]={id:c[0],name:c[1],s:c[2]});
  const ST={todo:'รอดู',watched:'ดูแล้ว',rewatch:'ดูซ้ำ'};
  const REASONS=['ไม่เข้าใจเนื้อหา','จำสูตรไม่ได้','ทำข้อสอบผิด','คะแนน Quiz ต่ำ','ต้องการทบทวนก่อนสอบ','ต้องการกลับไปดูเฉพาะบางช่วง'];
  const SELF=['ไม่เข้าใจเลย','เข้าใจเล็กน้อย','เข้าใจพื้นฐาน แต่ยังทำโจทย์ไม่ได้','เข้าใจและทำโจทย์ได้','เข้าใจ อธิบายเองได้ และประยุกต์ใช้ได้'];
  const EXPL=[['what','คลิปนี้สอนเรื่องอะไร?'],['key','สิ่งสำคัญที่สุดที่ได้เรียนรู้คืออะไร?'],['rule','มีสูตรหรือหลักการอะไรที่ต้องจำ?'],['unclear','มีเรื่องไหนที่ยังไม่เข้าใจ?'],['teach','ถ้าต้องอธิบายให้คนอื่นฟัง จะอธิบายอย่างไร?'],['apply','สามารถนำไปทำข้อสอบได้หรือไม่? (อย่างไร)']];
  const NOTEF=[['topic','หัวข้อที่เรียน',0],['summary','สรุปเนื้อหาด้วยภาษาตัวเอง',1],['formula','สูตรหรือหลักการสำคัญ',1],['vocab','คำศัพท์ที่ต้องจำ',1],['example','ตัวอย่างข้อสอบ',1],['unclear','สิ่งที่ยังไม่เข้าใจ',1],['stamps','Timestamp ที่ต้องการกลับไปดู (เช่น 12:30 สูตรร้อยละ)',1],['review','สิ่งที่ต้องทบทวนก่อนสอบ',1]];
  const LEVELS=[['basic','Basic','A'],['inter','Intermediate','B'],['adv','Advanced','C'],['exam','Exam Level','X']];
  const TABS=[['dash','Dashboard'],['ch','My Channels'],['lib','Video Library'],['todo','To Watch'],['watched','Watched'],['rewatch','Rewatch'],['notes','My Notes'],['test','Knowledge Test'],['plan','แผนรายวัน'],['ana','Learning Analytics']];
  const KEYNAME='kp-yt-apikey';
  const ui={tab:'dash',vt:'learn',f:{q:'',ch:'all',cat:'all',st:'all',date:'all'},add:false,addCh:false,sample:false,confirm:null,del:null,msg:'',quiz:null,rw:null,busy:false,nq:5,lv:'basic',nsearch:''};

  /* ---------- data ---------- */
  function blank(){ return {v:1,channels:[Object.assign({},DEF_CH)],videos:[],tasks:[],goals:{perDay:2,hoursWeek:7,ana:0,eng:0,law:0,beforeExam:0,upd:0},timer:null}; }
  function migrate(y){
    const b=blank(); if(!y||typeof y!=='object'||Array.isArray(y)) return b;
    const o=Object.assign(b,y); ['channels','videos','tasks'].forEach(k=>{ if(!Array.isArray(o[k])) o[k]=[]; });
    if(!o.channels.some(c=>c.id===DEF_CH.id)) o.channels.unshift(Object.assign({},DEF_CH));
    o.goals=Object.assign(blank().goals,o.goals||{});
    o.videos.forEach(v=>{ if(!ST[v.status]) v.status='todo'; if(!v.notes||typeof v.notes!=='object') v.notes={}; if(!v.expl||typeof v.expl!=='object') v.expl={}; if(!Array.isArray(v.quiz)) v.quiz=[]; if(!v.log||typeof v.log!=='object') v.log={}; if(!Array.isArray(v.myq)) v.myq=[];
      if(!v.rw||typeof v.rw!=='object') v.rw={n:0,last:null,reasons:[],stamps:'',topics:'',since:null}; v.studySec=+v.studySec||0; v.pos=+v.pos||0; v.dur=+v.dur||0; if(!v.u) v.u='v-'+(v.vid||uid()); });
    o.v=1; return o; }
  function newer(a,b){ return (b.upd||0)>(a.upd||0)?b:a; }
  function merge(a,b){ /* รวมแบบไม่ทิ้งฝั่งใด: รายการเดียวกันใช้ฉบับที่แก้ล่าสุด แต่เวลาเรียนรายวันและผล Quiz รวมกัน */
    a=migrate(a&&JSON.parse(JSON.stringify(a))); b=migrate(b); const rep={videos:0};
    const ch={}; a.channels.forEach(c=>ch[c.id]=c); b.channels.forEach(c=>{ ch[c.id]=ch[c.id]?newer(ch[c.id],c):c; }); a.channels=Object.values(ch);
    const vs={}; a.videos.forEach(v=>vs[v.u]=v);
    b.videos.forEach(v=>{ const x=vs[v.u]; if(!x){ vs[v.u]=JSON.parse(JSON.stringify(v)); rep.videos++; return; }
      const w=JSON.parse(JSON.stringify(newer(x,v))), o=w===x?v:x; const log=Object.assign({},o.log);
      for(const [d,s] of Object.entries(w.log)) log[d]=Math.max(log[d]||0,s); w.log=log; w.studySec=Math.max(w.studySec,o.studySec,Object.values(log).reduce((p,q)=>p+q,0));
      const qs={}; o.quiz.concat(w.quiz).forEach(q=>qs[q.id||JSON.stringify(q)]=q); w.quiz=Object.values(qs).sort((p,q)=>(p.ts||0)-(q.ts||0));
      vs[v.u]=w; });
    a.videos=Object.values(vs);
    const ts={}; a.tasks.forEach(t=>ts[t.id]=t); b.tasks.forEach(t=>{ ts[t.id]=ts[t.id]?newer(ts[t.id],t):t; }); a.tasks=Object.values(ts);
    a.goals=newer(a.goals,b.goals);
    return a; }
  function validate(y){ const e=[],w=[]; if(!y) return {errors:e,warnings:w};
    const seen=new Set(); (y.videos||[]).forEach(v=>{ if(!v||typeof v.u!=='string'){ e.push('รายการคลิปไม่สมบูรณ์'); return; } if(seen.has(v.u)) w.push('คลิปซ้ำในไฟล์: '+(v.title||v.u)); seen.add(v.u); });
    return {errors:e,warnings:w}; }
  function count(y){ y=y||{}; return (y.videos||[]).length; }
  const Y=()=>S.yt;
  const V=u=>Y().videos.find(v=>v.u===u);
  const chOf=v=>Y().channels.find(c=>c.id===v.ch)||{name:'(ไม่ระบุช่อง)',id:''};
  function touch(v){ v.upd=Date.now(); save(); }
  function addLog(v,sec){ if(!(sec>0)) return; const t=todayStr(); v.log[t]=Math.round((v.log[t]||0)+sec); v.studySec=Math.round(v.studySec+sec); if(!v.started) v.started=t; }

  /* ---------- parsing ---------- */
  function vidOf(url){ const s=String(url||'').trim(); let m=/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/)([A-Za-z0-9_-]{11})/.exec(s); if(m) return m[1]; if(/^[A-Za-z0-9_-]{11}$/.test(s)) return s; return null; }
  function chOfUrl(url){ const s=String(url||'').trim(); let m=/youtube\.com\/(@[A-Za-z0-9._-]+)/i.exec(s)||/^(@[A-Za-z0-9._-]+)$/.exec(s); if(m) return {handle:m[1],url:'https://www.youtube.com/'+m[1]};
    m=/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/.exec(s); if(m) return {cid:m[1],url:'https://www.youtube.com/channel/'+m[1]};
    m=/youtube\.com\/(c|user)\/([^/?#]+)/.exec(s); if(m) return {legacy:m[2],url:'https://www.youtube.com/'+m[1]+'/'+m[2]}; return null; }
  function parseT(s){ s=String(s||'').trim(); if(!s) return 0; if(/^\d+(\.\d+)?$/.test(s)) return Math.round(parseFloat(s)*60); const p=s.split(':').map(Number); if(p.some(isNaN)) return 0; return p.reduce((a,x)=>a*60+x,0); }
  function isoDur(s){ const m=/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s||''); if(!m) return 0; return (+m[1]||0)*86400+(+m[2]||0)*3600+(+m[3]||0)*60+(+m[4]||0); }
  const hm=sec=>{ sec=Math.round(sec||0); if(sec<60) return sec?sec+' วินาที':'0 นาที'; const h=Math.floor(sec/3600), m=Math.round(sec%3600/60); return (h?h+' ชม. ':'')+(m?m+' นาที':''); };
  const ytUrl=(v,at)=>'https://www.youtube.com/watch?v='+v.vid+(at>5?'&t='+Math.floor(at)+'s':'');
  const thumb=v=>v.thumb||('https://i.ytimg.com/vi/'+v.vid+'/mqdefault.jpg');

  /* ---------- scoring ---------- */
  function lastQuiz(v,since){ const q=v.quiz.filter(x=>!since||x.ts>=since); return q.length?q[q.length-1]:null; }
  function quizAvg(v){ return v.quiz.length?Math.round(v.quiz.reduce((a,q)=>a+q.score,0)/v.quiz.length):null; }
  function explScore(v){ if(v.explAI!=null) return v.explAI; const n=EXPL.filter(([k])=>(v.expl[k]||'').trim().length>=15).length; return n?Math.round(n/EXPL.length*100):null; }
  /* ความเข้าใจ = Quiz 50% + อธิบายด้วยภาษาตัวเอง 30% + ประเมินตนเอง 20% · ไม่มี Quiz และไม่มีคำอธิบาย = ยังประเมินไม่ได้ (ไม่ใช้ความรู้สึกอย่างเดียว) */
  function understand(v){ const q=quizAvg(v), e=explScore(v), s=v.self?Math.round((v.self-1)/4*100):null;
    if(q==null&&e==null) return null; let w=0,t=0; if(q!=null){w+=.5;t+=q*.5;} if(e!=null){w+=.3;t+=e*.3;} if(s!=null){w+=.2;t+=s*.2;} return Math.round(t/w); }
  function suggest(v){ const r=[]; if(v.status==='todo') return r; const t=todayStr();
    if(v.self&&v.self<=2) r.push('ประเมินตนเอง '+v.self+'/5');
    const lq=lastQuiz(v); if(lq&&lq.score<60) r.push('Quiz ล่าสุด '+lq.score+'%');
    if(v.status==='watched'&&(explScore(v)||0)<34) r.push('ยังอธิบายด้วยภาษาตัวเองไม่ได้ (ส่งเข้ารายการทบทวน)');
    if(v.rev&&v.rev<=t) r.push('ถึงกำหนดทบทวน ('+thDate(v.rev)+')');
    const s=CAT[v.cat]&&CAT[v.cat].s; if(s){ const n=S.mistakes.filter(m=>!m.fixed&&m.s===s).length; const u=understand(v); if(n>=3&&(u==null||u<80)) r.push('ทำข้อสอบ'+SUBJ[s]+'ผิดค้าง '+n+' ข้อ'); }
    return r; }
  function reviewGap(v){ const u=understand(v); return u==null?2:u<50?1:u<70?3:u<85?7:14; }

  /* ---------- player (เว็บแอป: YouTube IFrame Player API) ---------- */
  const P={api:null,loading:false,failed:false,player:null,u:null,last:0,iv:null};
  function loadApi(){ if(P.api||P.loading) return; P.loading=true;
    const s=document.createElement('script'); s.src='https://www.youtube.com/iframe_api'; s.async=true;
    s.onerror=()=>{ P.loading=false; P.failed=true; paintDock(); };
    window.onYouTubeIframeAPIReady=()=>{ P.api=window.YT; P.loading=false; paintDock(); };
    document.head.appendChild(s); setTimeout(()=>{ if(!P.api){ P.loading=false; P.failed=true; paintDock(); } },12000); }
  function dockEl(){ let d=document.getElementById('ytDock'); if(!d){ d=document.createElement('div'); d.id='ytDock'; d.className='ytdock'; d.hidden=true; const m=document.getElementById('app'); m.parentNode.insertBefore(d,m); } return d; }
  function stopPlayer(){ if(P.player){ try{ const t=P.player.getCurrentTime(); const v=V(P.u); if(v&&t>0){ v.pos=Math.floor(t); touch(v); } }catch(e){} try{ P.player.destroy(); }catch(e){} } P.player=null; P.u=null; clearInterval(P.iv); }
  function accrue(){ const v=V(P.u); if(!v||!P.player||!P.player.getPlayerState) return; const st=P.player.getPlayerState(); const now=Date.now();
    if(st===1){ const dt=Math.min(10,(now-P.last)/1000); if(P.last) addLog(v,dt); try{ v.pos=Math.floor(P.player.getCurrentTime()); }catch(e){} if(!v.dur){ try{ v.dur=Math.round(P.player.getDuration())||0; }catch(e){} } v.upd=now; save(); const el=document.getElementById('ytLive'); if(el) el.textContent='กำลังเล่น · หยุดไว้ที่ '+fmtT(v.pos)+' · เวลาเรียนรวม '+hm(v.studySec); }
    P.last=st===1?now:0; }
  function paintDock(){ const d=dockEl(); const on=view==='ytv'&&V(viewArg)&&ui.vt==='learn';
    if(!on){ if(P.player) stopPlayer(); d.hidden=true; d.innerHTML=''; return; }
    const v=V(viewArg); d.hidden=false;
    if(!IS_WEBAPP||!navigator.onLine||P.failed){ if(P.player) stopPlayer();
      d.innerHTML='<div class="card"><p class="small muted" style="margin:0">'+(navigator.onLine?'เปิดเครื่องเล่นวิดีโอในหน้านี้ไม่ได้':'ออฟไลน์อยู่ ดูวิดีโอไม่ได้')+' ใช้ปุ่ม "เปิดใน YouTube" แล้วกด "เริ่มจับเวลาเรียน" ด้านล่าง และกรอกนาทีที่หยุดไว้เอง</p></div>'; return; }
    if(P.player&&P.u===v.u) return;
    if(P.player) stopPlayer();
    if(!P.api){ d.innerHTML='<div class="card"><p class="small muted" style="margin:0">กำลังโหลดเครื่องเล่น YouTube…</p></div>'; loadApi(); return; }
    d.innerHTML='<div class="card" style="padding:8px"><div class="ytframe"><div id="ytFrame"></div></div><p class="small muted" id="ytLive" style="margin:6px 4px 0">นับเวลาเรียนเฉพาะตอนที่วิดีโอเล่นอยู่ในหน้านี้ และจำตำแหน่งที่หยุดไว้ให้อัตโนมัติ</p></div>';
    P.u=v.u; P.last=0;
    try{ P.player=new P.api.Player('ytFrame',{videoId:v.vid,host:'https://www.youtube-nocookie.com',playerVars:{start:Math.max(0,Math.floor(v.pos||0)-3),playsinline:1,rel:0,modestbranding:1},
      events:{onStateChange:e=>{ accrue(); const x=V(P.u); if(!x) return;
        if(e.data===2){ try{ x.pos=Math.floor(P.player.getCurrentTime()); }catch(er){} touch(x); const el=document.getElementById('ytLive'); if(el) el.textContent='หยุดไว้ที่ '+fmtT(x.pos)+' · บันทึกแล้ว · เวลาเรียนรวม '+hm(x.studySec); }
        if(e.data===0){ x.pos=x.dur||x.pos; touch(x); if(x.status!=='watched'){ ui.confirm=x.u; toast('วิดีโอจบแล้ว ยืนยันว่าเรียนจบจริงด้านล่าง'); render(); } } },
        onError:()=>{ P.failed=true; paintDock(); }}});
      clearInterval(P.iv); P.iv=setInterval(accrue,5000);
    }catch(e){ P.failed=true; paintDock(); } }
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden'&&P.player){ accrue(); try{ const v=V(P.u); if(v){ v.pos=Math.floor(P.player.getCurrentTime()); touch(v); flush(); } }catch(e){} } });
  /* จับเวลาเอง (ใช้เมื่อดูในแอป YouTube) */
  function timerStart(u){ const y=Y(); if(y.timer) timerStop(); y.timer={u,t0:Date.now()}; const v=V(u); if(v&&!v.started) v.started=todayStr(); save(); }
  function timerStop(){ const y=Y(); const t=y.timer; if(!t) return 0; const v=V(t.u); const sec=Math.min(4*3600,(Date.now()-t.t0)/1000); if(v){ addLog(v,sec); v.upd=Date.now(); } y.timer=null; save(); return sec; }
  setInterval(()=>{ const el=document.getElementById('ytTimer'); const t=S.yt&&S.yt.timer; if(el&&t) el.textContent=fmtT((Date.now()-t.t0)/1000); },1000);

  /* ---------- YouTube Data API (ไม่บังคับ ต้องใช้ API key ของผู้ใช้) ---------- */
  const getKey=()=>{ try{ return localStorage.getItem(KEYNAME)||''; }catch(e){ return ''; } };
  async function api(path,params){ const k=getKey(); if(!k) throw new Error('ยังไม่ได้ใส่ API key');
    const u='https://www.googleapis.com/youtube/v3/'+path+'?'+new URLSearchParams(Object.assign({},params,{key:k}));
    const r=await fetch(u); const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error((j.error&&j.error.message)||('HTTP '+r.status)); return j; }
  async function apiChannel(c){ const p={part:'snippet,contentDetails,brandingSettings'}; if(c.cid) p.id=c.cid; else if(c.handle) p.forHandle=c.handle; else throw new Error('ช่องนี้ไม่มี handle หรือ channel id');
    const j=await api('channels',p); const it=j.items&&j.items[0]; if(!it) throw new Error('ไม่พบช่องนี้');
    c.cid=it.id; c.name=it.snippet.title||c.name; c.avatar=(it.snippet.thumbnails&&(it.snippet.thumbnails.medium||it.snippet.thumbnails.default)||{}).url||''; c.banner=(it.brandingSettings&&it.brandingSettings.image&&it.brandingSettings.image.bannerExternalUrl)||''; c.uploads=it.contentDetails&&it.contentDetails.relatedPlaylists&&it.contentDetails.relatedPlaylists.uploads; c.api={ok:true,at:new Date().toISOString()}; c.upd=Date.now(); return c; }
  async function apiVideos(c,max){ if(!c.uploads) await apiChannel(c); const ids=[]; let tok='';
    while(ids.length<max){ const j=await api('playlistItems',{part:'contentDetails',playlistId:c.uploads,maxResults:50,...(tok?{pageToken:tok}:{})}); (j.items||[]).forEach(i=>ids.push(i.contentDetails.videoId)); tok=j.nextPageToken; if(!tok) break; }
    let added=0; for(let i=0;i<Math.min(ids.length,max);i+=50){ const j=await api('videos',{part:'snippet,contentDetails',id:ids.slice(i,i+50).join(',')});
      (j.items||[]).forEach(it=>{ if(Y().videos.some(v=>v.vid===it.id)) return; Y().videos.push(newVideo({vid:it.id,title:it.snippet.title,ch:c.id,dur:isoDur(it.contentDetails.duration),thumb:(it.snippet.thumbnails&&(it.snippet.thumbnails.medium||{}).url)||'',published:(it.snippet.publishedAt||'').slice(0,10),src:'api'})); added++; }); }
    c.api={ok:true,at:new Date().toISOString(),count:added}; c.upd=Date.now(); save(); return added; }
  async function oembed(url){ try{ const r=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(url)); if(!r.ok) return null; return await r.json(); }catch(e){ return null; } }
  function newVideo(o){ return Object.assign({u:'v-'+o.vid+'-'+uid().slice(-4),vid:'',title:'',ch:DEF_CH.id,dur:0,cat:'other',prio:2,plan:'',added:todayStr(),started:null,finished:null,status:'todo',studySec:0,pos:0,complete:false,self:0,notes:{},expl:{},quiz:[],myq:[],log:{},rw:{n:0,last:null,reasons:[],stamps:'',topics:'',since:null},rev:null,upd:Date.now()},o); }

  /* ---------- small UI helpers ---------- */
  const opt=(v,l,cur)=>'<option value="'+esc(v)+'"'+(String(cur)===String(v)?' selected':'')+'>'+esc(l)+'</option>';
  const catSel=(id,cur)=>'<select id="'+id+'">'+CATS.map(c=>opt(c[0],c[1],cur)).join('')+'</select>';
  const chSel=(id,cur,all)=>'<select id="'+id+'">'+(all?opt('all','ทุกช่อง',cur):'')+Y().channels.map(c=>opt(c.id,c.name,cur)).join('')+'</select>';
  const stPill=v=>'<span class="pill '+(v.status==='watched'?'ok':v.status==='rewatch'?'warn':'')+'">'+ST[v.status]+'</span>';
  const bar=(p,c)=>'<div class="bar"><i style="width:'+Math.max(0,Math.min(100,p||0))+'%'+(c?';background:'+c:'')+'"></i></div>';
  const val=id=>{ const e=document.getElementById(id); return e?e.value:''; };
  const SUBJ_OF=v=>(CAT[v.cat]&&CAT[v.cat].s)||'oth';
  const SNAME={ana:'คิดวิเคราะห์',eng:'ภาษาอังกฤษ',law:'กฎหมาย',oth:'อื่น ๆ'};
  function tabs(){ return '<div class="chips yttabs" role="tablist">'+TABS.map(([k,l])=>'<button class="chip" data-yt="tab" data-k="'+k+'" aria-pressed="'+(ui.tab===k)+'">'+l+'</button>').join('')+'</div>'; }
  function honest(){ return '<p class="small muted" style="margin:0">แอปตรวจไม่ได้ว่าคุณดูคลิปในแอปหรือเว็บ YouTube ไปแล้ว นับเวลาได้เฉพาะตอนเล่นในเครื่องเล่นของแอปนี้ หรือเมื่อกดจับเวลาเอง สถานะ "ดูแล้ว" ต้องยืนยันเองทุกครั้ง</p>'; }

  function vcard(v,btns){ const u=understand(v), q=quizAvg(v), c=chOf(v);
    return '<div class="ytv"><button class="ytth" data-yt="open" data-u="'+v.u+'" aria-label="เปิด '+esc(v.title)+'"><img loading="lazy" alt="" src="'+esc(thumb(v))+'" onerror="this.style.visibility=\'hidden\'">'+(v.dur?'<span class="ytdur num">'+fmtT(v.dur)+'</span>':'')+(v.pos&&v.dur?'<span class="ytpos" style="width:'+Math.min(100,v.pos/v.dur*100)+'%"></span>':'')+'</button>'+
      '<div class="ytmeta"><button class="linkbtn ytt" data-yt="open" data-u="'+v.u+'">'+esc(v.title||'(ไม่มีชื่อคลิป)')+'</button>'+
      '<div class="small muted">'+esc(c.name)+' · '+esc((CAT[v.cat]||CAT.other).name)+'</div>'+
      '<div class="row small" style="gap:6px">'+stPill(v)+(v.prio===1?'<span class="pill bad">สำคัญมาก</span>':'')+(v.sample?'<span class="pill warn">ตัวอย่าง</span>':'')+
      '<span class="muted">เรียน '+hm(v.studySec)+(v.pos?' · หยุดที่ '+fmtT(v.pos):'')+'</span></div>'+
      '<div class="small muted">เพิ่ม '+thDate(v.added)+(v.plan?' · วางแผนดู '+thDate(v.plan):'')+(v.started?' · เริ่ม '+thDate(v.started):'')+(v.finished?' · จบ '+thDate(v.finished):'')+'</div>'+
      '<div class="small">ความเข้าใจ <b class="num">'+(u==null?'—':u+'%')+'</b> · Quiz <b class="num">'+(q==null?'—':q+'%')+'</b></div>'+
      (btns?'<div class="row" style="gap:6px">'+btns+'</div>':'')+'</div></div>'; }
  const B=(act,u,l,cls,extra)=>'<button class="btn small'+(cls?' '+cls:'')+'" data-yt="'+act+'" data-u="'+u+'"'+(extra||'')+'>'+l+'</button>';
  const ytLink=(v,l)=>'<a class="btn small" href="'+esc(ytUrl(v,v.pos))+'" target="_blank" rel="noopener">'+(l||'เปิดดู YouTube')+'</a>';

  /* ---------- views ---------- */
  function stats(vs){ const n=vs.length, todo=vs.filter(v=>v.status==='todo').length, w=vs.filter(v=>v.status==='watched').length, r=vs.filter(v=>v.status==='rewatch').length, done=vs.filter(v=>v.complete).length;
    const sec=vs.reduce((a,v)=>a+v.studySec,0); const us=vs.map(understand).filter(x=>x!=null); const qs=vs.map(quizAvg).filter(x=>x!=null);
    return {n,todo,w,r,done,sec,u:us.length?Math.round(us.reduce((a,b)=>a+b,0)/us.length):null,q:qs.length?Math.round(qs.reduce((a,b)=>a+b,0)/qs.length):null}; }
  function sampleVideos(){ const out=[]; const cats=['eng','ana','lawkp','lawadm','eng','law'];
    for(let i=0;i<100;i++){ const st=i<40?'todo':i<85?'watched':'rewatch'; const c=['eng','ana','lawkp','lawadm','lawoth'][i%5]; const d=addDays(todayStr(),-(i%28));
      out.push(newVideo({vid:'SAMPLE'+String(i).padStart(5,'0'),title:'ตัวอย่าง '+(i+1),cat:c,status:st,complete:st!=='todo',studySec:st==='todo'?0:900+(i*37)%1500,finished:st!=='todo'?d:null,started:st!=='todo'?d:null,log:st==='todo'?{}:{[d]:900+(i*37)%1500},self:st==='todo'?0:2+(i%4),quiz:st==='todo'?[]:[{id:'s'+i,ts:0,score:40+(i*13)%60,src:'sample'}],sample:true})); }
    return out; }
  function vDash(){ const real=Y().videos; const vs=ui.sample?sampleVideos():real; const s=stats(vs);
    const sampleBanner=ui.sample?'<div class="note basic"><b>ข้อมูลตัวอย่าง (จำลอง) ไม่ใช่ข้อมูลของคุณ</b> · 100 คลิป: รอดู 40 · ดูแล้ว 45 · ดูซ้ำ 15 <button class="btn small" data-yt="sample">กลับไปข้อมูลจริง</button></div>':'';
    const by={}; vs.forEach(v=>{ const k=SUBJ_OF(v); const o=by[k]||(by[k]={n:0,w:0,sec:0}); o.n++; if(v.status==='watched') o.w++; o.sec+=v.studySec; });
    const days=[]; for(let i=13;i>=0;i--){ const d=addDays(todayStr(),-i); days.push([d,vs.filter(v=>v.finished===d).length]); }
    const weeks=[]; for(let i=7;i>=0;i--){ const a=addDays(todayStr(),-i*7-6), b=addDays(todayStr(),-i*7); weeks.push([a,vs.filter(v=>v.finished&&v.finished>=a&&v.finished<=b).length]); }
    const sug=ui.sample?[]:real.map(v=>[v,suggest(v)]).filter(x=>x[1].length).slice(0,6);
    const t=todayStr(); const todayTasks=Y().tasks.filter(x=>x.d===t);
    return sampleBanner+
     '<div class="card"><div class="row"><h2 style="flex:1">ภาพรวมการเรียนจาก YouTube</h2>'+(ui.sample?'':'<button class="btn small ghost" data-yt="sample">ดูตัวอย่าง</button>')+'</div>'+
     '<div class="grid3 ytstats"><div class="stat"><b>'+s.n+'</b><span>คลิปทั้งหมด</span></div><div class="stat"><b>'+s.todo+'</b><span>รอดู</span></div><div class="stat"><b>'+s.w+'</b><span>ดูแล้ว</span></div><div class="stat"><b>'+s.r+'</b><span>ดูซ้ำ</span></div><div class="stat"><b>'+s.done+'</b><span>เรียนจบจริง (ดูจบอย่างน้อย 1 รอบ)</span></div><div class="stat"><b>'+(s.sec/3600).toFixed(1)+'</b><span>ชั่วโมงเรียนจาก YouTube</span></div><div class="stat"><b>'+(s.u==null?'—':s.u+'%')+'</b><span>ความเข้าใจเฉลี่ย</span></div><div class="stat"><b>'+(s.q==null?'—':s.q+'%')+'</b><span>Quiz เฉลี่ย</span></div><div class="stat"><b>'+hm(s.sec)+'</b><span>เวลาเรียนทั้งหมด</span></div></div>'+
     '<div class="small">ความคืบหน้า <b class="num">'+pct(s.w,s.n)+'%</b> (นับเฉพาะคลิปสถานะ "ดูแล้ว" · คลิป "ดูซ้ำ" ไม่นับเป็นคลิปที่ยังไม่เคยเรียน)</div>'+bar(pct(s.w,s.n))+
     (ui.sample?'':honest())+'</div>'+
     '<div class="card"><h3>ความคืบหน้าแยกตามวิชา</h3>'+['eng','ana','law','oth'].filter(k=>by[k]).map(k=>'<div class="subjrow"><span>'+SNAME[k]+'</span>'+bar(pct(by[k].w,by[k].n))+'<span class="num small">'+by[k].w+'/'+by[k].n+'</span></div>').join('')+(Object.keys(by).length?'':'<p class="small muted" style="margin:0">ยังไม่มีคลิป เพิ่มคลิปได้ที่ Video Library</p>')+
     '<h3>ชั่วโมงเรียนสะสมแยกตามวิชา</h3>'+(function(){ const mx=Math.max(1,...Object.values(by).map(o=>o.sec)); return ['eng','ana','law','oth'].filter(k=>by[k]).map(k=>'<div class="subjrow"><span>'+SNAME[k]+'</span>'+bar(by[k].sec/mx*100,'var(--pencil)')+'<span class="num small">'+(by[k].sec/3600).toFixed(1)+'</span></div>').join(''); })()+'</div>'+
     '<div class="card"><h3>คลิปที่เรียนจบรายวัน (14 วัน)</h3>'+chart(days,d=>thDate(d).split(' ')[0])+'<h3>รายสัปดาห์ (8 สัปดาห์)</h3>'+chart(weeks,d=>thDate(d).replace(/ \d+$/,''))+'</div>'+
     (ui.sample?'':'<div class="card"><h3>Smart Rewatch: คลิปที่ควรกลับไปดู</h3>'+(sug.length?sug.map(([v,r])=>'<div class="li" style="flex-wrap:wrap"><div class="t"><b>'+esc(v.title)+'</b><span>'+r.map(esc).join(' · ')+'</span></div><div class="row" style="gap:6px">'+B('rwnow',v.u,'ดูซ้ำตอนนี้','pri')+B('rwpart',v.u,'ทบทวนเฉพาะช่วง')+B('quizagain',v.u,'ทำ Quiz อีกครั้ง')+B('gotit',v.u,'เข้าใจแล้ว')+'</div></div>').join(''):'<p class="small muted" style="margin:0">ยังไม่มีคลิปที่ต้องดูซ้ำ (ระบบดูจากระดับความเข้าใจ คะแนน Quiz การอธิบาย ข้อผิดในวิชาเดียวกัน และวันครบกำหนดทบทวน)</p>')+'</div>')+
     (ui.sample?'':'<div class="card"><div class="row"><h3 style="flex:1">งานคลิปวันนี้</h3><button class="btn small" data-yt="tab" data-k="plan">แผนรายวัน</button></div>'+(todayTasks.length?todayTasks.map(taskRow).join(''):'<p class="small muted" style="margin:0">ยังไม่มีงานวันนี้</p>')+'</div>'); }
  function chart(rows,lab){ const mx=Math.max(1,...rows.map(r=>r[1])); const w=100/rows.length;
    return '<svg class="chart" viewBox="0 0 100 46" preserveAspectRatio="none" role="img" aria-label="กราฟจำนวนคลิป">'+rows.map((r,i)=>'<rect x="'+(i*w+w*.15)+'" y="'+(36-r[1]/mx*32)+'" width="'+(w*.7)+'" height="'+(r[1]/mx*32)+'" rx="1" fill="var(--accent)"><title>'+esc(lab(r[0]))+': '+r[1]+'</title></rect>').join('')+'<line x1="0" y1="36" x2="100" y2="36" stroke="var(--line)" stroke-width=".4"/></svg>'+
      '<div class="row small muted" style="justify-content:space-between"><span>'+esc(lab(rows[0][0]))+'</span><span>สูงสุด '+mx+' คลิป</span><span>'+esc(lab(rows[rows.length-1][0]))+'</span></div>'; }
  function vChannels(){ const y=Y();
    return '<div class="card"><div class="row"><h2 style="flex:1">ช่องติวที่ติดตาม</h2><button class="btn pri small" data-yt="addch">+ Add Channel</button></div>'+
     (ui.addCh?'<div class="note ref"><label class="small" for="ytChUrl">URL ช่อง YouTube (เช่น https://youtube.com/@ชื่อช่อง)</label><input type="text" id="ytChUrl" inputmode="url" autocomplete="off"><label class="small" for="ytChName">ชื่อช่อง (ถ้าเว้นว่างจะใช้ handle)</label><input type="text" id="ytChName"><div class="row"><button class="btn pri small" data-yt="savech">บันทึกช่อง</button><button class="btn small" data-yt="addch">ยกเลิก</button></div></div>':'')+
     (ui.msg?'<div class="note basic small">'+esc(ui.msg)+'</div>':'')+
     y.channels.map(c=>{ const vs=y.videos.filter(v=>v.ch===c.id); const s=stats(vs);
      return '<div class="ytch">'+(c.banner?'<img class="ytbanner" alt="" loading="lazy" src="'+esc(c.banner)+'=w1060-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj" onerror="this.remove()">':'')+
       '<div class="row">'+(c.avatar?'<img class="ytav" alt="" src="'+esc(c.avatar)+'" onerror="this.remove()">':'<span class="ytav ph" aria-hidden="true">'+esc((c.name||'?').replace(/^พี่ก็อต พี่นัท /,'').slice(0,1))+'</span>')+
       '<div style="flex:1;min-width:0"><b>'+esc(c.name)+'</b><div class="small muted">'+esc(c.handle||c.url)+(c.def?' · ช่องเริ่มต้น':'')+'</div></div><a class="btn small" href="'+esc(c.url)+'" target="_blank" rel="noopener">YouTube</a></div>'+
       '<div class="grid3 ytstats small"><div class="stat"><b>'+s.n+'</b><span>คลิปในระบบ</span></div><div class="stat"><b>'+s.w+'</b><span>ดูแล้ว</span></div><div class="stat"><b>'+s.todo+'</b><span>รอดู</span></div><div class="stat"><b>'+s.r+'</b><span>ต้องดูซ้ำ</span></div><div class="stat"><b>'+pct(s.w,s.n)+'%</b><span>ความคืบหน้า</span></div></div>'+bar(pct(s.w,s.n))+
       '<p class="small muted" style="margin:0">'+(c.api&&c.api.ok?'ดึงข้อมูลจาก YouTube API ล่าสุด '+new Date(c.api.at).toLocaleString('th-TH')+(c.api.count!=null?' (เพิ่ม '+c.api.count+' คลิป)':''):'ยังไม่ได้เชื่อมต่อ YouTube API กับช่องนี้ รูปโปรไฟล์ ภาพปก และรายการคลิปจึงยังไม่ถูกดึงมา เพิ่มคลิปได้ด้วยการวางลิงก์')+'</p>'+
       '<div class="row" style="gap:6px"><button class="btn small" data-yt="addvid" data-ch="'+c.id+'">+ เพิ่มคลิปด้วยลิงก์</button>'+(getKey()?'<button class="btn small" data-yt="fetch" data-ch="'+c.id+'"'+(ui.busy?' disabled':'')+'>ดึงคลิปจาก API</button>':'')+(c.def?'':'<button class="btn small ghost" data-yt="delch" data-ch="'+c.id+'">'+(ui.del===c.id?'ยืนยันลบช่อง (คลิปยังอยู่)':'ลบช่อง')+'</button>')+'</div></div>'; }).join('')+'</div>'+
     '<div class="card"><h3>YouTube Data API (ไม่บังคับ)</h3><p class="small muted" style="margin:0">ใส่ API key ของคุณเอง (สร้างที่ Google Cloud Console และจำกัดให้ใช้กับเว็บนี้เท่านั้น) เพื่อดึงชื่อคลิป ภาพตัวอย่าง ความยาว รูปโปรไฟล์และภาพปกช่อง key เก็บเฉพาะในเบราว์เซอร์เครื่องนี้ ไม่อยู่ในไฟล์สำรองและไม่ถูกซิงก์ ถ้าไม่ใส่ แอปยังใช้งานได้ทุกอย่างด้วยการวางลิงก์คลิป</p>'+
     '<label class="small" for="ytKey">API key</label><input type="password" id="ytKey" autocomplete="off" value="'+esc(getKey())+'"><div class="row"><button class="btn small" data-yt="savekey">บันทึก key</button>'+(getKey()?'<button class="btn small ghost" data-yt="delkey">ลบ key</button>':'')+'</div>'+(IN_CLAUDE?'<p class="small muted" style="margin:0">ใน Claude อาจเรียก API ภายนอกไม่ได้ ใช้ในเว็บแอปจะได้ผลกว่า</p>':'')+'</div>'; }
  function addForm(){ return '<div class="card" id="ytAdd"><h3>+ เพิ่มคลิป</h3><label class="small" for="ytUrl">ลิงก์ YouTube</label><input type="text" id="ytUrl" inputmode="url" autocomplete="off" placeholder="https://youtu.be/...">'+
     '<label class="small" for="ytTitle">ชื่อคลิป (เว้นว่างได้ ระบบจะลองดึงชื่อให้)</label><input type="text" id="ytTitle">'+
     '<div class="grid2"><div><label class="small" for="ytCh">ช่อง</label>'+chSel('ytCh',ui.addCh2||DEF_CH.id)+'</div><div><label class="small" for="ytCat">หมวดหมู่</label>'+catSel('ytCat','other')+'</div>'+
     '<div><label class="small" for="ytDur">ความยาว (เช่น 45:10 หรือ 1:20:00)</label><input type="text" id="ytDur" inputmode="numeric"></div><div><label class="small" for="ytPrio">ลำดับความสำคัญ</label><select id="ytPrio">'+opt(1,'สำคัญมาก',2)+opt(2,'ปกติ',2)+opt(3,'ไว้ทีหลัง',2)+'</select></div>'+
     '<div><label class="small" for="ytPlan">วันที่วางแผนจะดู</label><input type="date" id="ytPlan"></div></div>'+
     '<div class="row"><button class="btn pri" data-yt="savevid"'+(ui.busy?' disabled':'')+'>บันทึกคลิป</button><button class="btn" data-yt="addvid">ยกเลิก</button></div>'+(ui.msg?'<div class="note basic small">'+esc(ui.msg)+'</div>':'')+'</div>'; }
  function filtered(st){ const f=ui.f; const q=normQ(f.q.trim()); const t=todayStr();
    return Y().videos.filter(v=>(!st||v.status===st)&&(st||f.st==='all'||v.status===f.st)&&(f.ch==='all'||v.ch===f.ch)&&(f.cat==='all'||v.cat===f.cat)&&
      (f.date==='all'||(v.added>=addDays(t,-(+f.date))))&&(!q||normQ(v.title+' '+JSON.stringify(v.notes)).includes(q)))
      .sort((a,b)=>st==='todo'?((a.prio-b.prio)||(a.plan||'9').localeCompare(b.plan||'9')):(b.upd||0)-(a.upd||0)); }
  function filterBar(withSt){ const f=ui.f; return '<div class="ytfilter"><input type="search" id="ytQ" placeholder="ค้นหาคลิปหรือโน้ต" value="'+esc(f.q)+'" aria-label="ค้นหาคลิป">'+
     chSel('ytFch',f.ch,true)+'<select id="ytFcat">'+opt('all','ทุกหมวด',f.cat)+CATS.map(c=>opt(c[0],c[1],f.cat)).join('')+'</select>'+
     (withSt?'<select id="ytFst">'+opt('all','ทุกสถานะ',f.st)+Object.entries(ST).map(([k,l])=>opt(k,l,f.st)).join('')+'</select>':'')+
     '<select id="ytFdate">'+opt('all','เพิ่มเมื่อไรก็ได้',f.date)+opt('7','เพิ่มใน 7 วัน',f.date)+opt('30','เพิ่มใน 30 วัน',f.date)+opt('90','เพิ่มใน 90 วัน',f.date)+'</select></div>'; }
  function vLib(){ const vs=filtered(null);
    return (ui.add?addForm():'')+'<div class="card"><div class="row"><h2 style="flex:1">คลังคลิปทั้งหมด</h2><button class="btn pri small" data-yt="addvid">+ เพิ่มคลิป</button></div>'+filterBar(true)+
     '<p class="small muted" style="margin:0">'+vs.length+' คลิป · <button class="linkbtn" data-yt="csv">Export CSV</button></p><div id="ytList">'+(vs.length?vs.map(v=>vcard(v,'')).join(''):'<p class="muted" style="margin:0">ยังไม่มีคลิป กด "+ เพิ่มคลิป" แล้ววางลิงก์จาก YouTube</p>')+'</div></div>'; }
  function vList(st){ const vs=filtered(st); const title={todo:'คลิปที่รอดู',watched:'คลิปที่ดูแล้ว',rewatch:'คลิปที่ต้องดูซ้ำ'}[st];
    const btn=v=>st==='todo'?B('start',v.u,'เริ่มเรียน','pri')+ytLink(v)+B('confirm',v.u,'ย้ายไปดูแล้ว')+B('del',v.u,ui.del===v.u?'ยืนยันลบ':'ลบออกจากรายการ','ghost'):
      st==='watched'?B('notes',v.u,'ดูเนื้อหาที่บันทึก')+B('quiz',v.u,'ทำแบบทดสอบ')+B('start',v.u,'ทบทวนอีกครั้ง')+B('torw',v.u,'ย้ายไปดูซ้ำ'):
      B('rwnow',v.u,'ดูซ้ำตอนนี้','pri')+B('rwpart',v.u,'ทบทวนเฉพาะช่วง')+B('quizagain',v.u,'ทำ Quiz อีกครั้ง')+B('gotit',v.u,'เข้าใจแล้ว');
    const extra=v=>st==='todo'?'':st==='watched'?'<div class="small muted">ดูเมื่อ '+(v.finished?thDate(v.finished):'—')+' · ดูจบ '+(v.complete?'ใช่':'ไม่')+' · ทบทวน '+(v.rev?thDate(v.rev):'—')+(v.notes.unclear?' · ยังไม่เข้าใจ: '+esc(v.notes.unclear.slice(0,80)):'')+'</div>':
      '<div class="small muted">ดูซ้ำแล้ว '+v.rw.n+' ครั้ง'+(v.rw.last?' · ล่าสุด '+thDate(v.rw.last):'')+(v.rw.reasons.length?' · เหตุผล: '+esc(v.rw.reasons.join(', ')):'')+(v.rw.topics?' · หัวข้อ: '+esc(v.rw.topics.slice(0,80)):'')+(v.rw.stamps?' · ช่วง: '+esc(v.rw.stamps.slice(0,60)):'')+' · คะแนนก่อน '+(v.rw.before==null?'—':v.rw.before+'%')+' → หลัง '+(function(){ const l=lastQuiz(v,v.rw.since); return l?l.score+'%':'—'; })()+'</div>';
    return '<div class="card"><h2>'+title+' ('+vs.length+')</h2>'+filterBar(false)+(st==='todo'?honest():'')+
     (vs.length?vs.map(v=>vcard(v,btn(v))+extra(v)+(ui.confirm===v.u?confirmForm(v):'')+(ui.rw===v.u?rwForm(v):'')).join(''):'<p class="muted" style="margin:0">ยังไม่มีคลิปในสถานะนี้</p>')+'</div>'; }
  function confirmForm(v){ const mins=Math.round(v.studySec/60);
    return '<div class="note ref" id="ytConfirm"><b>ยืนยันว่าเรียนจบจริง</b><label class="row small"><input type="checkbox" id="ytDone"> ฉันดูคลิปนี้จบแล้วจริง (ไม่ใช่แค่เปิดผ่าน)</label>'+
     '<div class="grid2"><div><label class="small" for="ytFin">วันที่ดูจบ</label><input type="date" id="ytFin" value="'+todayStr()+'"></div><div><label class="small" for="ytMin">เวลาที่ใช้เรียนจริง (นาที)</label><input type="number" id="ytMin" min="0" value="'+mins+'"></div></div>'+
     '<div class="small">คุณเข้าใจเนื้อหาคลิปนี้มากแค่ไหน?</div><div class="chips">'+SELF.map((l,i)=>'<button class="chip" data-yt="self" data-u="'+v.u+'" data-n="'+(i+1)+'" aria-pressed="'+(v.self===i+1)+'">'+(i+1)+'/5 '+l+'</button>').join('')+'</div>'+
     '<p class="small muted" style="margin:0">ระดับนี้เป็นแค่ส่วนหนึ่ง (20%) ของคะแนนความเข้าใจ ที่เหลือมาจาก Quiz และการอธิบายด้วยภาษาตัวเอง</p>'+
     '<div class="row">'+B('dowatched',v.u,'ยืนยัน ย้ายไปดูแล้ว','pri')+B('confirm',v.u,'ยกเลิก')+'</div></div>'; }
  function rwForm(v){ return '<div class="note ref"><b>ย้ายไปดูซ้ำ</b><div class="small">เหตุผล (เลือกได้หลายข้อ)</div><div class="chips">'+REASONS.map(r=>'<button class="chip" data-yt="rwr" data-u="'+v.u+'" data-r="'+esc(r)+'" aria-pressed="'+v.rw.reasons.includes(r)+'">'+esc(r)+'</button>').join('')+'</div>'+
     '<label class="small" for="ytRwT">หัวข้อที่ยังไม่เข้าใจ</label><textarea id="ytRwT" rows="2">'+esc(v.rw.topics)+'</textarea><label class="small" for="ytRwS">Timestamp ที่ต้องกลับไปดู (เช่น 12:30, 25:10)</label><input type="text" id="ytRwS" value="'+esc(v.rw.stamps)+'">'+
     '<div class="row">'+B('dorw',v.u,'บันทึกและย้ายไปดูซ้ำ','pri')+B('torw',v.u,'ยกเลิก')+'</div></div>'; }
  function vNotes(){ const q=normQ(ui.nsearch.trim()); const vs=Y().videos.filter(v=>Object.values(v.notes).some(x=>x&&String(x).trim())).filter(v=>!q||normQ(v.title+' '+JSON.stringify(v.notes)).includes(q));
    return '<div class="card"><h2>บันทึกความรู้จากคลิป</h2><input type="search" id="ytNq" placeholder="ค้นหาในโน้ต" value="'+esc(ui.nsearch)+'" aria-label="ค้นหาโน้ต">'+
     (vs.length?vs.map(v=>'<div class="li" style="flex-wrap:wrap;align-items:flex-start"><div class="t"><b>'+esc(v.title)+'</b><span>'+esc((CAT[v.cat]||CAT.other).name)+(v.notes.topic?' · '+esc(v.notes.topic):'')+(v.notes.lesson&&LMAP[v.notes.lesson]?' · เชื่อมกับบทเรียน "'+esc(LMAP[v.notes.lesson].title)+'"':'')+'</span><div class="small" style="white-space:pre-wrap">'+esc((v.notes.summary||'').slice(0,220))+'</div></div>'+B('notes',v.u,'เปิด/แก้ไข')+'</div>').join(''):'<p class="muted" style="margin:0">ยังไม่มีโน้ต เปิดคลิปแล้วกดแท็บ "โน้ต" เพื่อ + Add Notes</p>')+'</div>'; }
  function vTest(){ const vs=Y().videos.filter(v=>v.status!=='todo');
    return '<div class="card"><h2>Knowledge Test</h2><p class="small muted" style="margin:0">เลือกคลิปที่เรียนแล้วเพื่อทำแบบทดสอบ ข้อสอบมาจาก 3 แหล่ง และทุกชุดบอกแหล่งที่มาเสมอ: (1) คำถามที่สร้างจากโน้ต/Transcript ที่คุณบันทึก (ต้องเปิดใน Claude ที่มีครู AI) (2) คำถามที่คุณเขียนเอง (3) ข้อสอบจากคลังของแอปในวิชาเดียวกัน ซึ่ง<b>ไม่ได้</b>สร้างจากเนื้อหาคลิป</p>'+
     (vs.length?vs.map(v=>'<div class="li" style="flex-wrap:wrap"><div class="t"><b>'+esc(v.title)+'</b><span>'+v.quiz.length+' ครั้ง · ล่าสุด '+(lastQuiz(v)?lastQuiz(v).score+'% ('+srcName(lastQuiz(v).src)+')':'—')+' · ความเข้าใจ '+(understand(v)==null?'—':understand(v)+'%')+'</span></div>'+B('quiz',v.u,'ทำแบบทดสอบ','pri')+'</div>').join(''):'<p class="muted" style="margin:0">ยังไม่มีคลิปที่เรียนแล้ว</p>')+'</div>'; }
  const srcName=s=>({ai:'สร้างจากโน้ต/Transcript',own:'คำถามที่เขียนเอง',bank:'คลังแอป ไม่ได้มาจากคลิป',sa:'ตอบสั้น',self:'ตอบสั้น ประเมินตนเอง',sample:'ตัวอย่าง'}[s]||s);
  function taskRow(t){ const v=V(t.vid); return '<div class="li yttask"><span class="num small">'+esc(t.from||'')+(t.to?'–'+esc(t.to):'')+'</span><div class="t"><b>'+esc(t.act)+'</b><span>'+(v?esc(v.title):'(คลิปถูกลบ)')+(t.orig&&t.orig!==t.d?' · ย้ายมาจาก '+thDate(t.orig):'')+'</span></div><button class="btn small'+(t.done?' pri':'')+'" data-yt="tdone" data-id="'+t.id+'" aria-pressed="'+!!t.done+'">'+(t.done?'✓ เสร็จ':'ทำเสร็จ')+'</button>'+(v?B('open',v.u,'เปิด'):'')+'<button class="btn small ghost" data-yt="tdel" data-id="'+t.id+'" aria-label="ลบงาน">✕</button></div>'; }
  function vPlanTab(){ const y=Y(), g=y.goals, t=todayStr(); const over=y.tasks.filter(x=>x.d<t&&!x.done).sort((a,b)=>a.d.localeCompare(b.d)); const up=y.tasks.filter(x=>x.d>=t).sort((a,b)=>(a.d+a.from).localeCompare(b.d+b.from));
    const left=Math.max(1,dayDiff(t,EXAM_START)); const watched=y.videos.filter(v=>v.status==='watched').length; const need=g.beforeExam?Math.max(0,g.beforeExam-watched):0;
    const wkSec=y.videos.reduce((a,v)=>a+Object.entries(v.log).filter(([d])=>d>addDays(t,-7)).reduce((p,[,s])=>p+s,0),0);
    const todayDone=y.videos.filter(v=>v.finished===t).length; const vs=y.videos.filter(v=>v.status!=='watched');
    return '<div class="card"><h2>แผนดูคลิปรายวัน</h2><p class="small muted" style="margin:0">งานคลิปแยกจากแผนการอ่านเดิมในแท็บ "แผน" แผนเดิมไม่ถูกแก้ไข และงานที่ค้างถูกย้ายวันได้โดยยังเก็บวันเดิมไว้</p>'+
     '<div class="grid2"><div><label class="small" for="ytTd">วันที่</label><input type="date" id="ytTd" value="'+t+'"></div><div><label class="small" for="ytTv">คลิป</label><select id="ytTv">'+vs.map(v=>opt(v.u,v.title.slice(0,60),'')).join('')+'</select></div>'+
     '<div><label class="small" for="ytTf">เริ่ม</label><input type="time" id="ytTf" value="06:00"></div><div><label class="small" for="ytTt">ถึง</label><input type="time" id="ytTt" value="06:30"></div>'+
     '<div><label class="small" for="ytTa">กิจกรรม</label><select id="ytTa">'+['ดูคลิป','สรุปเนื้อหา','ทำ Quiz','ดูซ้ำ','ทบทวนโน้ต'].map(a=>opt(a,a,'')).join('')+'</select></div></div>'+
     '<button class="btn pri" data-yt="tadd"'+(vs.length?'':' disabled')+'>+ เพิ่มงาน YouTube Video</button>'+(vs.length?'':'<p class="small muted" style="margin:0">เพิ่มคลิปใน Video Library ก่อน</p>')+'</div>'+
     (over.length?'<div class="card" style="border-color:var(--bad)"><div class="row"><h3 style="flex:1">งานค้าง '+over.length+' รายการ</h3><button class="btn small pri" data-yt="tresched">จัดตารางใหม่อัตโนมัติ</button></div><p class="small muted" style="margin:0">กระจายงานค้างไปวันถัดไป วันละไม่เกิน '+g.perDay+' คลิปตามเป้าหมาย</p>'+over.map(x=>taskRow(x).replace('</div><button','</div><button class="btn small" data-yt="ttoday" data-id="'+x.id+'">ย้ายมาวันนี้</button><button')).join('')+'</div>':'')+
     '<div class="card"><h3>ตารางงานคลิป</h3>'+(up.length?groupBy(up).map(([d,ts])=>'<div class="small muted" style="margin-top:6px">'+thDay(d)+' '+thDate(d)+(d===t?' · วันนี้':'')+'</div>'+ts.map(taskRow).join('')).join(''):'<p class="small muted" style="margin:0">ยังไม่มีงานที่วางแผนไว้</p>')+'</div>'+
     '<div class="card"><h3>เป้าหมาย</h3><div class="grid2">'+[['perDay','คลิปต่อวัน'],['hoursWeek','ชั่วโมงต่อสัปดาห์'],['beforeExam','คลิปที่ต้องเรียนครบก่อนสอบ'],['eng','คลิปภาษาอังกฤษ'],['ana','คลิปคิดวิเคราะห์'],['law','คลิปกฎหมาย']].map(([k,l])=>'<div><label class="small" for="ytG'+k+'">'+l+'</label><input type="number" min="0" id="ytG'+k+'" value="'+(g[k]||0)+'"></div>').join('')+'</div><button class="btn small" data-yt="goals">บันทึกเป้าหมาย</button>'+
     '<div class="subjrow"><span>วันนี้</span>'+bar(pct(todayDone,g.perDay||1))+'<span class="num small">'+todayDone+'/'+g.perDay+'</span></div>'+
     '<div class="subjrow"><span>7 วันล่าสุด</span>'+bar(wkSec/36/(g.hoursWeek||1))+'<span class="num small">'+(wkSec/3600).toFixed(1)+'/'+g.hoursWeek+' ชม.</span></div>'+
     ['eng','ana','law'].filter(k=>g[k]).map(k=>{ const n=y.videos.filter(v=>v.status==='watched'&&SUBJ_OF(v)===k).length; return '<div class="subjrow"><span>'+SNAME[k]+'</span>'+bar(pct(n,g[k]))+'<span class="num small">'+n+'/'+g[k]+'</span></div>'; }).join('')+
     (g.beforeExam?'<p class="small" style="margin:0">ต้องเรียนอีก <b>'+need+'</b> คลิปใน '+left+' วัน = ประมาณ <b>'+(need/left).toFixed(1)+'</b> คลิป/วัน'+(need/left>g.perDay?' <span class="pill bad">เกินเป้าคลิปต่อวัน ควรเพิ่มเป้าหรือลดจำนวนคลิป</span>':'')+'</p>':'')+'</div>'; }
  function groupBy(ts){ const m={}; ts.forEach(x=>(m[x.d]=m[x.d]||[]).push(x)); return Object.entries(m); }
  function vAnalytics(){ const y=Y(), t=todayStr(); const vs=y.videos; const fin=vs.filter(v=>v.complete);
    const days=new Set(); vs.forEach(v=>Object.keys(v.log).forEach(d=>days.add(d))); let d14=0; for(let i=0;i<14;i++) if(days.has(addDays(t,-i))) d14++;
    const sec=vs.reduce((a,v)=>a+v.studySec,0); const volume=Math.round(d14/14*100);
    const us=fin.map(understand).filter(x=>x!=null); const comp=us.length?Math.round(us.reduce((a,b)=>a+b,0)/us.length):null; const qs=fin.map(quizAvg).filter(x=>x!=null);
    const expl=fin.map(explScore).filter(x=>x!=null); const unclear=vs.filter(v=>(v.notes.unclear||v.expl.unclear||'').trim()).length;
    const late=[]; vs.forEach(v=>{ if(!v.finished) return; v.quiz.forEach(q=>{ if(q.ts&&new Date(q.ts).toLocaleDateString('en-CA')>=addDays(v.finished,3)) late.push(q.score); }); });
    const ret=late.length?Math.round(late.reduce((a,b)=>a+b,0)/late.length):null; const rwN=vs.reduce((a,v)=>a+v.rw.n,0);
    const forgot=vs.filter(v=>v.status==='rewatch').map(v=>v.rw.topics||v.title).filter(Boolean);
    const subs=[...new Set(vs.map(SUBJ_OF).filter(s=>s!=='oth'))]; const T=totals(); let c=0,n=0; subs.forEach(s=>{ c+=T.by[s][1]; n+=T.by[s][0]; });
    const exam=n?pct(c,n):null; const weak=weakTopics(20).filter(w=>subs.includes(w.s)).slice(0,5);
    const dims=[['A. Learning Volume (ความสม่ำเสมอ 14 วัน)',volume],['B. Learning Comprehension',comp],['C. Learning Retention',ret],['D. Exam Application',exam]];
    const ins=[]; if(!fin.length) ins.push('ข้อมูลยังน้อย เรียนคลิปให้จบและทำ Quiz อย่างน้อย 3 คลิป ระบบจึงจะวิเคราะห์ได้ชัดเจน');
    else { if(fin.length>=5&&comp!=null&&comp<60) ins.push('คุณมีปริมาณการเรียนสูง ('+fin.length+' คลิป) แต่ความเข้าใจยังไม่ดีพอ ('+comp+'%) ควรลดคลิปใหม่ แล้วสรุปโน้ต อธิบายด้วยภาษาตัวเอง และทำ Quiz ให้มากขึ้น');
      if(comp!=null&&comp>=70&&exam!=null&&exam<60) ins.push('เข้าใจเนื้อหาจากคลิป แต่ยังนำไปทำข้อสอบได้ไม่ดี ('+exam+'%) ฝึกโจทย์วิชาเดียวกันในแท็บ "ทำข้อสอบ" เพิ่ม');
      if(ret!=null&&comp!=null&&ret<comp-15) ins.push('คะแนนหลังผ่านไปหลายวันลดลงชัดเจน ('+ret+'%) ควรทบทวนตามวันที่ระบบกำหนด');
      if(volume<40) ins.push('เรียนจากคลิปไม่สม่ำเสมอ (เรียน '+d14+' วันจาก 14 วัน) ลองตั้งงานคลิปวันละน้อย ๆ ทุกวัน');
      if(!qs.length) ins.push('ยังไม่มีผล Quiz จึงยังวัดความเข้าใจจริงไม่ได้ ระบบไม่ใช้การประเมินตนเองอย่างเดียว');
      if(!ins.length) ins.push('สมดุลดี ทั้งปริมาณ ความเข้าใจ การจำ และการทำข้อสอบ รักษาจังหวะนี้ไว้'); }
    return '<div class="card"><h2>วิเคราะห์คุณภาพการเรียน</h2>'+dims.map(([l,v])=>'<div class="small"><b>'+l+'</b> <span class="num">'+(v==null?'ยังไม่มีข้อมูล':v+'%')+'</span></div>'+bar(v||0,v==null?'var(--line)':v<60?'var(--bad)':v<75?'var(--pencil)':'var(--good)')).join('')+
     ins.map(s=>'<div class="note '+(s.startsWith('สมดุล')?'ref':'basic')+' small">'+esc(s)+'</div>').join('')+'</div>'+
     '<div class="card"><h3>A. Learning Volume</h3><div class="grid3 ytstats small"><div class="stat"><b>'+fin.length+'</b><span>คลิปที่ดูจบ</span></div><div class="stat"><b>'+(sec/3600).toFixed(1)+'</b><span>ชั่วโมงเรียน</span></div><div class="stat"><b>'+days.size+'</b><span>วันที่เรียน</span></div><div class="stat"><b>'+d14+'/14</b><span>ความสม่ำเสมอ</span></div></div></div>'+
     '<div class="card"><h3>B. Learning Comprehension</h3><div class="grid3 ytstats small"><div class="stat"><b>'+(comp==null?'—':comp+'%')+'</b><span>คะแนนความเข้าใจ</span></div><div class="stat"><b>'+(qs.length?Math.round(qs.reduce((a,b)=>a+b,0)/qs.length)+'%':'—')+'</b><span>คะแนน Quiz</span></div><div class="stat"><b>'+(expl.length?Math.round(expl.reduce((a,b)=>a+b,0)/expl.length)+'%':'—')+'</b><span>อธิบายด้วยภาษาตัวเอง</span></div><div class="stat"><b>'+unclear+'</b><span>คลิปที่ยังมีหัวข้อไม่เข้าใจ</span></div></div></div>'+
     '<div class="card"><h3>C. Learning Retention</h3><div class="grid3 ytstats small"><div class="stat"><b>'+(ret==null?'—':ret+'%')+'</b><span>Quiz หลังดูจบ ≥ 3 วัน</span></div><div class="stat"><b>'+rwN+'</b><span>ครั้งที่ดูซ้ำ</span></div><div class="stat"><b>'+forgot.length+'</b><span>หัวข้อที่ยังลืม/ต้องดูซ้ำ</span></div></div>'+(forgot.length?'<p class="small" style="margin:0">'+forgot.slice(0,6).map(esc).join(' · ')+'</p>':'')+'</div>'+
     '<div class="card"><h3>D. Exam Application</h3><p class="small muted" style="margin:0">จากข้อสอบในแอปวิชาเดียวกับคลิปที่คุณเรียน ('+(subs.map(s=>SUBJ[s]).join(', ')||'ยังไม่มี')+')</p><div class="grid3 ytstats small"><div class="stat"><b>'+(exam==null?'—':exam+'%')+'</b><span>ความแม่นยำ</span></div><div class="stat"><b>'+c+'</b><span>ตอบถูก</span></div><div class="stat"><b>'+(n-c)+'</b><span>ตอบผิด</span></div></div>'+(weak.length?'<p class="small" style="margin:0">หัวข้อที่ยังทำข้อสอบไม่ได้: '+weak.map(w=>esc(w.t)+' '+w.p+'%').join(' · ')+'</p>':'')+'</div>'; }

  /* ---------- video detail ---------- */
  function vVideo(){ const v=V(viewArg); if(!v){ return '<div class="card"><p>ไม่พบคลิปนี้</p><button class="btn" data-nav="yt">กลับ</button></div>'; }
    const vt=ui.vt; const T=[['learn','เรียน'],['notes','โน้ต'],['und','ความเข้าใจ'],['quiz','Quiz'],['rw','ดูซ้ำ']];
    const tm=Y().timer&&Y().timer.u===v.u;
    let body='';
    if(vt==='learn') body='<div class="card">'+'<div class="row" style="gap:6px">'+stPill(v)+'<span class="small muted">เรียนแล้ว '+hm(v.studySec)+(v.dur?' · ยาว '+fmtT(v.dur):'')+'</span></div>'+
      '<div class="row" style="gap:6px">'+ytLink(v,v.pos?'เปิดใน YouTube ที่ '+fmtT(v.pos):'เปิดใน YouTube')+(tm?'<button class="btn small pri" data-yt="tstop" data-u="'+v.u+'">หยุดจับเวลา <span class="num" id="ytTimer">0:00</span></button>':B('tstart',v.u,'เริ่มจับเวลาเรียน'))+'</div>'+
      '<div class="grid2"><div><label class="small" for="ytPos">หยุดไว้ที่ (นาที:วินาที)</label><input type="text" id="ytPos" value="'+(v.pos?fmtT(v.pos):'')+'" inputmode="numeric"></div><div><label class="small" for="ytDur2">ความยาวคลิป</label><input type="text" id="ytDur2" value="'+(v.dur?fmtT(v.dur):'')+'"></div></div>'+
      '<button class="btn small" data-yt="savepos" data-u="'+v.u+'">บันทึกตำแหน่ง/ความยาว</button>'+honest()+
      '<div class="grid2"><div><label class="small" for="ytECat">หมวดหมู่</label>'+catSel('ytECat',v.cat)+'</div><div><label class="small" for="ytECh">ช่อง</label>'+chSel('ytECh',v.ch)+'</div><div><label class="small" for="ytEPrio">ความสำคัญ</label><select id="ytEPrio">'+opt(1,'สำคัญมาก',v.prio)+opt(2,'ปกติ',v.prio)+opt(3,'ไว้ทีหลัง',v.prio)+'</select></div><div><label class="small" for="ytEPlan">วันที่วางแผนจะดู</label><input type="date" id="ytEPlan" value="'+esc(v.plan||'')+'"></div></div>'+
      '<label class="small" for="ytETitle">ชื่อคลิป</label><input type="text" id="ytETitle" value="'+esc(v.title)+'"><button class="btn small" data-yt="saveinfo" data-u="'+v.u+'">บันทึกข้อมูลคลิป</button>'+
      '<div class="row" style="gap:6px">'+(v.status!=='watched'?B('confirm',v.u,'ย้ายไปดูแล้ว','pri'):'')+(v.status!=='rewatch'&&v.status!=='todo'?B('torw',v.u,'ย้ายไปดูซ้ำ'):'')+(v.status==='rewatch'?B('rwdone',v.u,'บันทึกว่าดูซ้ำแล้ว 1 รอบ')+B('gotit',v.u,'เข้าใจแล้ว'):'')+B('del',v.u,ui.del===v.u?'ยืนยันลบคลิป':'ลบคลิป','ghost')+'</div>'+
      (ui.confirm===v.u?confirmForm(v):'')+(ui.rw===v.u?rwForm(v):'')+'</div>';
    if(vt==='notes') body='<div class="card"><h3>+ Add Notes</h3><p class="small muted" style="margin:0">พิมพ์แล้วบันทึกอัตโนมัติ · ชื่อคลิป: '+esc(v.title)+' · วิชา: '+esc((CAT[v.cat]||CAT.other).name)+'</p>'+
      NOTEF.map(([k,l,ta])=>'<label class="small" for="ytN'+k+'">'+l+'</label>'+(ta?'<textarea id="ytN'+k+'" rows="3" data-ytf="notes.'+k+'" data-u="'+v.u+'">'+esc(v.notes[k]||'')+'</textarea>':'<input type="text" id="ytN'+k+'" data-ytf="notes.'+k+'" data-u="'+v.u+'" value="'+esc(v.notes[k]||'')+'">')).join('')+
      '<label class="small" for="ytNlesson">เชื่อมกับบทเรียนในแอป (Knowledge Library)</label><select id="ytNlesson" data-ytf="notes.lesson" data-u="'+v.u+'">'+opt('','— ไม่เชื่อม —',v.notes.lesson||'')+LESSONS.filter(l=>!CAT[v.cat]||!CAT[v.cat].s||l.subj===CAT[v.cat].s).map(l=>opt(l.id,SUBJ[l.subj]+' · '+l.title,v.notes.lesson||'')).join('')+'</select>'+
      '<details><summary class="small">Transcript (ไม่บังคับ)</summary><p class="small muted">วาง Transcript ของคลิป (จาก YouTube › … › แสดงข้อความถอดเสียง) เพื่อให้ครู AI สร้างคำถามจากเนื้อหาจริงได้</p><textarea id="ytNtr" rows="5" data-ytf="transcript" data-u="'+v.u+'">'+esc(v.transcript||'')+'</textarea></details><p class="small muted" id="ytSaved" style="margin:0"></p></div>';
    if(vt==='und'){ const u=understand(v), q=quizAvg(v), e=explScore(v);
      body='<div class="card"><h3>ประเมินความเข้าใจ</h3><div class="grid3 ytstats small"><div class="stat"><b>'+(u==null?'—':u+'%')+'</b><span>ความเข้าใจรวม</span></div><div class="stat"><b>'+(q==null?'—':q+'%')+'</b><span>Quiz (50%)</span></div><div class="stat"><b>'+(e==null?'—':e+'%')+'</b><span>อธิบายเอง (30%)'+(v.explAI!=null?' · AI ประเมิน':'')+'</span></div><div class="stat"><b>'+(v.self?v.self+'/5':'—')+'</b><span>ประเมินตนเอง (20%)</span></div></div>'+
      (u==null?'<p class="small muted" style="margin:0">ยังสรุปความเข้าใจไม่ได้ ต้องมีผล Quiz หรือคำอธิบายด้วยภาษาตัวเองก่อน ระบบไม่ใช้ความรู้สึกอย่างเดียว</p>':'')+
      '<div class="small">คุณเข้าใจเนื้อหาคลิปนี้มากแค่ไหน?</div><div class="chips">'+SELF.map((l,i)=>'<button class="chip" data-yt="self" data-u="'+v.u+'" data-n="'+(i+1)+'" aria-pressed="'+(v.self===i+1)+'">'+(i+1)+'/5 '+l+'</button>').join('')+'</div>'+
      EXPL.map(([k,l])=>'<label class="small" for="ytX'+k+'">'+l+'</label><textarea id="ytX'+k+'" rows="2" data-ytf="expl.'+k+'" data-u="'+v.u+'">'+esc(v.expl[k]||'')+'</textarea>').join('')+'<p class="small muted" id="ytSaved" style="margin:0">พิมพ์แล้วบันทึกอัตโนมัติ · คำตอบที่ยาวอย่างน้อย 15 ตัวอักษรนับเป็นการอธิบาย</p>'+
      (sampleFn?B('aiexpl',v.u,'ให้ครู AI ประเมินคำอธิบาย','')+'<div class="note ai small" id="ytAi" hidden></div>':'<p class="small muted" style="margin:0">ครู AI ใช้ได้เมื่อเปิดใน Claude ในเว็บแอปใช้การนับคำตอบที่เขียนครบแทน</p>')+'</div>'; }
    if(vt==='quiz') body=quizPanel(v);
    if(vt==='rw') body='<div class="card"><h3>ประวัติการดูซ้ำ</h3><div class="grid3 ytstats small"><div class="stat"><b>'+v.rw.n+'</b><span>จำนวนครั้งที่ดูซ้ำ</span></div><div class="stat"><b>'+(v.rw.last?thDate(v.rw.last):'—')+'</b><span>ดูซ้ำล่าสุด</span></div><div class="stat"><b>'+(v.rw.before==null?'—':v.rw.before+'%')+' → '+(function(){ const l=lastQuiz(v,v.rw.since); return l?l.score+'%':'—'; })()+'</b><span>คะแนนก่อน → หลังดูซ้ำ</span></div></div>'+
      '<p class="small" style="margin:0">เหตุผล: '+(v.rw.reasons.length?esc(v.rw.reasons.join(', ')):'—')+'<br>หัวข้อที่ยังไม่เข้าใจ: '+esc(v.rw.topics||'—')+'</p>'+
      (stamps(v).length?'<div class="small">ช่วงที่ต้องกลับไปดู</div><div class="chips">'+stamps(v).map(s=>'<a class="chip" target="_blank" rel="noopener" href="'+esc(ytUrl(v,s[0]))+'">'+esc(s[1])+'</a>').join('')+'</div>':'')+
      '<div class="row" style="gap:6px">'+(v.status!=='rewatch'?B('torw',v.u,'ย้ายไปดูซ้ำ'):B('rwdone',v.u,'บันทึกว่าดูซ้ำแล้ว 1 รอบ')+B('gotit',v.u,'เข้าใจแล้ว','pri'))+'</div>'+(ui.rw===v.u?rwForm(v):'')+'</div>';
    return '<button class="btn ghost" data-nav="yt" style="align-self:flex-start">‹ YouTube Tracker</button>'+
     '<div class="card"><h2>'+esc(v.title||'(ไม่มีชื่อคลิป)')+'</h2><div class="small muted">'+esc(chOf(v).name)+' · '+esc((CAT[v.cat]||CAT.other).name)+' · <a href="'+esc(ytUrl(v))+'" target="_blank" rel="noopener">'+esc(ytUrl(v))+'</a></div>'+
     '<div class="chips" role="tablist">'+T.map(([k,l])=>'<button class="chip" data-yt="vt" data-k="'+k+'" aria-pressed="'+(vt===k)+'">'+l+'</button>').join('')+'</div></div>'+body+(typeof Skill!=='undefined'&&v.status!=='todo'?Skill.videoCard(v.u):''); }
  function stamps(v){ const out=[]; const txt=[v.notes.stamps,v.rw.stamps].filter(Boolean).join('\n'); const re=/(\d{1,2}:\d{2}(?::\d{2})?)\s*([^,\n]*)/g; let m; while((m=re.exec(txt))) out.push([parseT(m[1]),m[1]+(m[2].trim()?' '+m[2].trim().slice(0,24):'')]); return out.slice(0,12); }

  /* ---------- quiz ---------- */
  function material(v){ const n=v.notes; const t=[n.topic,n.summary,n.formula,n.vocab,n.example,n.review].filter(Boolean).join('\n'); return {text:(t+'\n'+(v.transcript||'')).trim(),hasTr:!!(v.transcript||'').trim()}; }
  function quizPanel(v){ const z=ui.quiz&&ui.quiz.u===v.u?ui.quiz:null; const m=material(v);
    if(z&&z.items) return runQuiz(v,z);
    return '<div class="card"><h3>สร้างแบบทดสอบ</h3><div class="grid2"><div><label class="small" for="ytQn">จำนวนข้อ</label><select id="ytQn">'+[5,6,7,8,9,10,15,20].map(n=>opt(n,n+' ข้อ',ui.nq)).join('')+'</select></div><div><label class="small" for="ytQl">ระดับความยาก</label><select id="ytQl">'+LEVELS.map(l=>opt(l[0],l[1],ui.lv)).join('')+'</select></div></div>'+
     '<div class="list">'+
     '<div class="li" style="flex-wrap:wrap"><div class="t"><b>A. Multiple Choice จากโน้ต/Transcript ของคุณ</b><span>'+(m.text.length<80?'ต้องมีโน้ตหรือ Transcript อย่างน้อย 80 ตัวอักษรก่อน (ตอนนี้ '+m.text.length+') เพื่อไม่ให้สร้างคำถามแล้วอ้างว่ามาจากคลิป':sampleFn?'ครู AI สร้างคำถาม 4 ตัวเลือกพร้อมเฉลยจาก'+(m.hasTr?'โน้ตและ Transcript':'โน้ตของคุณเท่านั้น (ไม่มี Transcript)'):'ต้องเปิดใน Claude ที่มีครู AI')+'</span></div>'+B('qai',v.u,'สร้าง','pri',(m.text.length<80||!sampleFn||ui.busy)?' disabled':'')+'</div>'+
     '<div class="li" style="flex-wrap:wrap"><div class="t"><b>B. Short Answer</b><span>'+(m.text.length<80?'ต้องมีโน้ตก่อน':sampleFn?'พิมพ์คำตอบเอง ครู AI ให้คะแนนตามประเด็นสำคัญในโน้ต':'พิมพ์คำตอบเอง แล้วเทียบกับโน้ตของคุณและให้คะแนนตนเอง (เว็บแอปไม่มี AI)')+'</span></div>'+B('qsa',v.u,'เริ่ม','',(m.text.length<80||ui.busy)?' disabled':'')+'</div>'+
     '<div class="li" style="flex-wrap:wrap"><div class="t"><b>คำถามที่เขียนเอง ('+v.myq.length+' ข้อ)</b><span>เขียนคำถามจากสิ่งที่เรียนในคลิปไว้ทำซ้ำ</span></div>'+B('qown',v.u,'ทำ','',v.myq.length?'':' disabled')+B('qadd',v.u,'+ เขียนคำถาม')+'</div>'+
     '<div class="li" style="flex-wrap:wrap"><div class="t"><b>ข้อสอบจากคลังแอปวิชาเดียวกัน</b><span><b>ไม่ได้สร้างจากเนื้อหาคลิป</b> ใช้วัดว่านำความรู้วิชานี้ไปทำข้อสอบได้แค่ไหน มีเฉลยละเอียดทุกตัวเลือก</span></div>'+B('qbank',v.u,'เริ่ม')+'</div></div>'+
     (ui.addQ===v.u?ownForm(v):'')+(ui.msg?'<div class="note basic small">'+esc(ui.msg)+'</div>':'')+'</div>'+
     (v.quiz.length?'<div class="card"><h3>ผลที่ผ่านมา</h3><div class="tblw"><table><tr><th>วันที่</th><th>แหล่งข้อสอบ</th><th>ระดับ</th><th>คะแนน</th></tr>'+v.quiz.slice().reverse().map(q=>'<tr><td>'+(q.ts?new Date(q.ts).toLocaleDateString('th-TH'):'—')+'</td><td class="small">'+esc(srcName(q.src))+'</td><td class="small">'+esc(q.lv||'')+'</td><td class="n">'+q.score+'%</td></tr>').join('')+'</table></div></div>':''); }
  function ownForm(v){ return '<div class="note ref"><label class="small" for="ytOq">คำถาม</label><textarea id="ytOq" rows="2"></textarea>'+[0,1,2,3].map(i=>'<label class="small" for="ytOc'+i+'">ตัวเลือก '+LET[i]+(i===0?' (คำตอบที่ถูก ระบบจะสลับตำแหน่งให้)':'')+'</label><input type="text" id="ytOc'+i+'">').join('')+'<label class="small" for="ytOw">ทำไมถึงถูก</label><input type="text" id="ytOw"><div class="row">'+B('qsave',v.u,'บันทึกคำถาม','pri')+B('qadd',v.u,'ปิด')+'</div></div>'; }
  function runQuiz(v,z){ const it=z.items[z.i]; const a=z.ans[z.i]; const tot=z.items.length;
    if(z.done){ return '<div class="card"><h3>ผลแบบทดสอบ: '+z.score+'%</h3><p class="small muted" style="margin:0">แหล่ง: '+esc(srcName(z.src))+(z.note?' · '+esc(z.note):'')+'</p>'+
      z.items.map((x,i)=>'<div class="li" style="flex-wrap:wrap;align-items:flex-start"><div class="t"><b>'+(i+1)+'. '+esc(x.q)+'</b><span>'+(x.kind==='sa'?'คะแนน '+(z.ans[i]&&z.ans[i].score!=null?z.ans[i].score:'—')+'%':(z.ans[i]&&z.ans[i].c===x.a?'✓ ถูก':'✗ ผิด · ที่ถูกคือ '+esc(x.ch[x.a])))+'</span></div></div>').join('')+
      '<div class="row">'+B('qclose',v.u,'เสร็จสิ้น','pri')+'</div></div>'; }
    let h='<div class="card"><div class="row small"><span class="pill">'+esc(srcName(z.src))+'</span><span class="sp" style="flex:1"></span><span class="num">ข้อ '+(z.i+1)+'/'+tot+'</span></div>'+(z.note?'<p class="small muted" style="margin:0">'+esc(z.note)+'</p>':'')+'<div class="qtext">'+esc(it.q)+'</div>';
    if(it.kind==='sa'){ h+='<textarea id="ytSa" rows="4" aria-label="คำตอบของคุณ"'+(a?' disabled':'')+'>'+esc(a?a.text:'')+'</textarea>';
      if(!a) h+=B('sasend',v.u,sampleFn?'ส่งให้ครู AI ตรวจ':'ส่งคำตอบ','pri');
      else { h+=(a.fb?'<div class="note ai small">'+esc(a.fb)+'</div>':'')+(a.score==null?'<div class="note ref small"><b>เทียบกับโน้ตของคุณ</b><br>'+esc(it.ref||'')+'</div><div class="small">ให้คะแนนตนเอง</div><div class="chips">'+[0,25,50,75,100].map(s=>'<button class="chip" data-yt="saself" data-u="'+v.u+'" data-n="'+s+'">'+s+'%</button>').join('')+'</div>':'<div class="small">คะแนน <b>'+a.score+'%</b></div>'+B('qnext',v.u,z.i<tot-1?'ข้อถัดไป':'ดูผล','pri')); } }
    else { h+='<div class="opts">'+it.ch.map((c,i)=>'<button class="opt'+(a?(i===it.a?' right':i===a.c?' wrong':''):'')+'" data-yt="qans" data-u="'+v.u+'" data-n="'+i+'"'+(a?' disabled':'')+'><span class="bub">'+LET[i]+'</span><span class="ot">'+esc(c)+'</span></button>').join('')+'</div>';
      if(a) h+='<div class="note ref small"><b>'+(a.c===it.a?'ถูก':'ยังไม่ถูก')+'</b> · คำตอบ '+LET[it.a]+'<br>'+esc(it.why||'')+(it.wrong&&it.wrong.length?'<br><b>ตัวเลือกอื่นผิดเพราะ</b><br>'+it.wrong.map((w,i)=>i===it.a||!w?'':LET[i]+': '+esc(w)).filter(Boolean).join('<br>'):'')+'</div>'+B('qnext',v.u,z.i<tot-1?'ข้อถัดไป':'ดูผล','pri'); }
    return h+'</div>'; }
  function finishQuiz(v,z){ const tot=z.items.length; let s=0; z.items.forEach((x,i)=>{ const a=z.ans[i]; if(!a) return; s+=x.kind==='sa'?(a.score||0)/100:(a.c===x.a?1:0); });
    z.score=Math.round(s/tot*100); z.done=true; v.quiz.push({id:'q-'+uid(),ts:Date.now(),score:z.score,n:tot,src:z.src,lv:z.lvName||''}); afterQuiz(v); touch(v); }
  function afterQuiz(v){ if(v.status==='watched'||v.status==='rewatch'){ v.rev=addDays(todayStr(),reviewGap(v)); } }
  const LVTXT={basic:'ระดับพื้นฐาน ถามความจำและความเข้าใจตรง ๆ',inter:'ระดับกลาง ให้ประยุกต์ใช้กับตัวอย่างใหม่',adv:'ระดับยาก หลายขั้นตอน มีตัวลวงที่ใกล้เคียง',exam:'ระดับข้อสอบ ก.พ. จริง รูปแบบและความยากเหมือนข้อสอบ'};
  async function aiQuiz(v){ const m=material(v); const n=ui.nq; ui.busy=true; ui.msg='ครู AI กำลังสร้างคำถามจากโน้ต'+(m.hasTr?'และ Transcript':'')+'…'; render();
    const prompt='สร้างข้อสอบปรนัย 4 ตัวเลือกภาษาไทย '+n+' ข้อ '+LVTXT[ui.lv]+' จาก "เนื้อหาที่ผู้เรียนบันทึก" ด้านล่างเท่านั้น ห้ามเพิ่มข้อเท็จจริงที่ไม่มีในเนื้อหา ถ้าเนื้อหาไม่พอให้สร้างน้อยกว่าที่ขอ ถ้าเป็นกฎหมายห้ามแต่งเลขมาตราที่ไม่มีในเนื้อหา\n'+
      'ตอบเป็น JSON array เท่านั้น ไม่มีข้อความอื่น รูปแบบ [{"q":"คำถาม","ch":["ก","ข","ค","ง"],"a":0,"why":"ทำไมข้อที่ถูกจึงถูก","wrong":["เหตุผลที่ตัวเลือก 1 ผิด (ว่างถ้าเป็นข้อถูก)","...","...","..."]}]\n\nชื่อคลิป: '+v.title+'\nเนื้อหาที่ผู้เรียนบันทึก:\n'+m.text.slice(0,9000);
    try{ const r=await sampleFn(prompt,{modelTier:'default'}); const j=JSON.parse((r.text.match(/\[[\s\S]*\]/)||['[]'])[0]);
      const items=j.filter(x=>x&&x.q&&Array.isArray(x.ch)&&x.ch.length===4&&x.a>=0&&x.a<4).map(x=>({q:String(x.q),ch:x.ch.map(String),a:+x.a,why:String(x.why||''),wrong:Array.isArray(x.wrong)?x.wrong.map(String):[]}));
      if(!items.length) throw new Error('ไม่ได้คำถามที่ใช้ได้');
      ui.quiz={u:v.u,items,i:0,ans:{},src:'ai',lvName:LEVELS.find(l=>l[0]===ui.lv)[1],note:'สร้างจากโน้ต'+(m.hasTr?'และ Transcript':'')+'ที่คุณบันทึก ไม่ใช่จากวิดีโอโดยตรง ความถูกต้องขึ้นกับโน้ตของคุณ'}; ui.msg=''; }
    catch(e){ ui.msg='สร้างคำถามไม่สำเร็จ: '+(e&&e.message||e)+' ลองใหม่ หรือใช้ข้อสอบจากคลังแอปแทน'; }
    ui.busy=false; render(); }
  function saQuiz(v){ const n=v.notes; const pairs=[];
    if(n.summary) pairs.push(['สรุปเนื้อหาหลักของคลิป "'+v.title+'" ด้วยภาษาของคุณเอง',n.summary]);
    if(n.formula) pairs.push(['สูตรหรือหลักการสำคัญที่ต้องจำจากคลิปนี้คืออะไร ใช้อย่างไร',n.formula]);
    if(n.vocab) pairs.push(['บอกความหมายของคำศัพท์/คำสำคัญจากคลิปนี้',n.vocab]);
    if(n.example) pairs.push(['อธิบายวิธีทำตัวอย่างข้อสอบที่บันทึกไว้ทีละขั้น',n.example]);
    if(n.review) pairs.push(['ก่อนสอบต้องทบทวนเรื่องอะไรจากคลิปนี้ เพราะอะไร',n.review]);
    if(!pairs.length&&v.transcript) pairs.push(['สรุปใจความสำคัญของคลิปนี้',v.transcript.slice(0,1500)]);
    ui.quiz={u:v.u,items:pairs.slice(0,Math.max(1,Math.min(ui.nq,pairs.length))).map(([q,ref])=>({kind:'sa',q,ref})),i:0,ans:{},src:sampleFn?'sa':'self',lvName:'Short Answer',note:sampleFn?'คำถามมาจากหัวข้อในโน้ตของคุณ ครู AI ตรวจเทียบกับโน้ต':'คำถามมาจากหัวข้อในโน้ตของคุณ ให้คะแนนตนเองเทียบกับโน้ต (ไม่มี AI ในเว็บแอป)'}; render(); }
  async function saSend(v){ const z=ui.quiz; const it=z.items[z.i]; const text=val('ytSa').trim(); if(!text){ toast('พิมพ์คำตอบก่อน'); return; }
    z.ans[z.i]={text}; if(!sampleFn){ render(); return; } ui.busy=true; render();
    try{ const r=await sampleFn('ตรวจคำตอบสั้นของผู้เรียนเตรียมสอบ ก.พ. เทียบกับ "ประเด็นสำคัญจากโน้ต" เท่านั้น ให้คะแนน 0-100 ตามจำนวนประเด็นที่ตอบได้ถูก ตอบ JSON เท่านั้น {"score":0,"missing":"ประเด็นที่ยังขาด","model":"คำตอบตัวอย่างสั้น ๆ"}\n\nคำถาม: '+it.q+'\nประเด็นสำคัญจากโน้ต: '+it.ref.slice(0,3000)+'\nคำตอบผู้เรียน: '+text.slice(0,2000),{modelTier:'default'});
      const j=JSON.parse((r.text.match(/\{[\s\S]*\}/)||['{}'])[0]); const sc=Math.max(0,Math.min(100,Math.round(+j.score)));
      if(isNaN(sc)) throw new Error('bad'); z.ans[z.i]={text,score:sc,fb:'ยังขาด: '+(j.missing||'—')+'\nคำตอบตัวอย่าง: '+(j.model||'—')}; }
    catch(e){ z.ans[z.i]={text,fb:'ครู AI ตรวจไม่สำเร็จ ให้คะแนนตนเองเทียบกับโน้ตแทน'}; z.src='self'; }
    ui.busy=false; render(); }
  function bankQuiz(v){ const s=CAT[v.cat]&&CAT[v.cat].s; const n=ui.nq; const lvCode=LEVELS.find(l=>l[0]===ui.lv)[2]; let ids=[];
    const subs=s?[s]:['eng','law','ana'];
    subs.forEach((sb,i)=>{ const k=Math.round(n/subs.length)+(i===0?n-Math.round(n/subs.length)*subs.length:0); if(lvCode==='X'){ ids=ids.concat(pickLevel(sb,'B',Math.ceil(k/2)),pickLevel(sb,'C',Math.floor(k/2))); } else ids=ids.concat(pickLevel(sb,lvCode,k)); });
    ids=[...new Set(ids)].slice(0,n); if(!ids.length){ toast('ยังไม่มีข้อในคลังสำหรับวิชานี้'); return; }
    startSession({kind:'yt',title:'Quiz วิชาเดียวกับคลิป (ไม่ได้มาจากเนื้อหาคลิป)',ids,mode:'learn'}); S.cur.ytu=v.u; S.cur.ytlv=LEVELS.find(l=>l[0]===ui.lv)[1]; save(); }
  function onSessionDone(c){ if(c.kind!=='yt'||!c.ytu) return; const v=V(c.ytu); if(!v) return; const tot=c.ids.length, ok=Object.values(c.ans).filter(a=>a.ok).length;
    v.quiz.push({id:'q-'+uid(),ts:Date.now(),score:pct(ok,tot),n:tot,src:'bank',lv:c.ytlv||''}); afterQuiz(v); v.upd=Date.now(); }
  function resultCard(c){ if(c.kind!=='yt'||!c.ytu||!V(c.ytu)) return ''; return '<div class="card"><p class="small muted" style="margin:0">บันทึกคะแนนนี้ไว้ที่คลิป "'+esc(V(c.ytu).title)+'" แล้ว (แหล่ง: คลังแอป ไม่ได้มาจากเนื้อหาคลิป)</p><button class="btn" data-yt="open" data-u="'+c.ytu+'" data-vt="quiz">กลับไปที่คลิป</button></div>'; }

  /* ---------- integrations ---------- */
  function lessonCard(id){ const vs=(S.yt?Y().videos:[]).filter(v=>v.notes.lesson===id); if(!vs.length) return '';
    return '<div class="card"><h3>โน้ตจากคลิป YouTube</h3>'+vs.map(v=>'<div class="li" style="align-items:flex-start"><div class="t"><b>'+esc(v.title)+'</b><div class="small" style="white-space:pre-wrap">'+esc((v.notes.summary||v.notes.formula||'').slice(0,300))+'</div></div>'+B('notes',v.u,'เปิด')+'</div>').join('')+'</div>'; }
  function planCard(){ const y=Y(), t=todayStr(); const td=y.tasks.filter(x=>x.d===t), over=y.tasks.filter(x=>x.d<t&&!x.done).length;
    return '<div class="card"><div class="row"><h3 style="flex:1">คลิป YouTube วันนี้</h3><button class="btn small" data-yt="go" data-k="plan">จัดการ</button></div>'+(td.length?td.map(taskRow).join(''):'<p class="small muted" style="margin:0">ยังไม่มีงานคลิปวันนี้</p>')+(over?'<p class="small" style="margin:0;color:var(--bad)">มีงานคลิปค้าง '+over+' รายการ</p>':'')+'</div>'; }
  function searchHTML(q){ if(!S.yt) return {n:0,html:''}; const vs=Y().videos.filter(v=>normQ(v.title+' '+JSON.stringify(v.notes)).includes(q)); if(!vs.length) return {n:0,html:''};
    return {n:vs.length,html:'<h3>คลิปและโน้ต YouTube ('+vs.length+')</h3><div class="list">'+vs.slice(0,20).map(v=>'<button class="li" data-yt="open" data-u="'+v.u+'"><span class="pill">'+ST[v.status]+'</span><div class="t"><b>'+hl(v.title,q)+'</b><span>'+esc((CAT[v.cat]||CAT.other).name)+(v.notes.summary?' · '+hl(snippet(v.notes.summary,q,80),q):'')+'</span></div><span class="muted">›</span></button>').join('')+'</div>'}; }
  function csv(){ const rows=[['uid','video_id','title','channel','url','duration_sec','category','status','priority','added','planned','started','finished','study_minutes','paused_at_sec','completed','self_1_5','understanding_pct','quiz_avg_pct','quiz_count','rewatch_count','next_review']];
    Y().videos.forEach(v=>rows.push([v.u,v.vid,v.title,chOf(v).name,ytUrl(v),v.dur,(CAT[v.cat]||CAT.other).name,ST[v.status],v.prio,v.added,v.plan||'',v.started||'',v.finished||'',Math.round(v.studySec/60),v.pos,v.complete?'yes':'no',v.self||'',understand(v)==null?'':understand(v),quizAvg(v)==null?'':quizAvg(v),v.quiz.length,v.rw.n,v.rev||'']));
    downloadText('KP_Tutor_YouTube_'+todayStr()+'.csv','﻿'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8'); }

  function view_(){ const y=Y(); const tv={dash:vDash,ch:vChannels,lib:vLib,todo:()=>vList('todo'),watched:()=>vList('watched'),rewatch:()=>vList('rewatch'),notes:vNotes,test:vTest,plan:vPlanTab,ana:vAnalytics}[ui.tab]||vDash;
    return '<div class="card"><div class="row"><h1 style="flex:1;font-size:1.25rem">YouTube Learning Tracker</h1><span class="small muted">'+y.videos.length+' คลิป</span></div>'+tabs()+'</div>'+tv(); }

  /* ---------- events ---------- */
  async function click(b,d){ const a=d.yt; const v=d.u?V(d.u):null; ui.msg=a==='tab'||a==='go'?'':ui.msg;
    if(a==='tab'){ ui.tab=d.k; ui.del=null; render(); window.scrollTo(0,0); return; }
    if(a==='go'){ ui.tab=d.k; go('yt'); return; }
    if(a==='sample'){ ui.sample=!ui.sample; render(); return; }
    if(a==='open'){ ui.vt=d.vt||'learn'; ui.quiz=null; ui.confirm=null; ui.rw=null; go('ytv',d.u); return; }
    if(a==='notes'){ ui.vt='notes'; go('ytv',d.u); return; }
    if(a==='quiz'||a==='quizagain'){ ui.vt='quiz'; ui.quiz=null; go('ytv',d.u); return; }
    if(a==='vt'){ ui.vt=d.k; render(); return; }
    if(a==='addvid'){ ui.add=!ui.add; ui.addCh2=d.ch||null; ui.msg=''; if(ui.tab!=='lib'){ ui.tab='lib'; ui.add=true; } if(view!=='yt') go('yt'); else render(); setTimeout(()=>{ const e=document.getElementById('ytUrl'); if(e) e.focus(); },60); return; }
    if(a==='savevid'){ const url=val('ytUrl'); const id=vidOf(url); if(!id){ ui.msg='ลิงก์นี้ไม่ใช่ลิงก์คลิป YouTube (ตัวอย่าง: https://youtu.be/xxxxxxxxxxx หรือ https://www.youtube.com/watch?v=...)'; render(); return; }
      const dup=Y().videos.find(x=>x.vid===id); if(dup){ ui.msg='คลิปนี้มีอยู่แล้ว: '+dup.title; render(); return; }
      const keep={title:val('ytTitle').trim(),ch:val('ytCh'),cat:val('ytCat'),dur:parseT(val('ytDur')),prio:+val('ytPrio')||2,plan:val('ytPlan')};
      ui.busy=true; let title=keep.title, src='manual', thumbU='';
      if(!title||!keep.dur){ if(getKey()){ try{ const j=await api('videos',{part:'snippet,contentDetails',id}); const it=j.items&&j.items[0]; if(it){ title=title||it.snippet.title; keep.dur=keep.dur||isoDur(it.contentDetails.duration); thumbU=(it.snippet.thumbnails&&(it.snippet.thumbnails.medium||{}).url)||''; src='api'; } }catch(e){} }
        if(!title){ const o=await oembed('https://www.youtube.com/watch?v='+id); if(o&&o.title){ title=o.title; src='oembed'; } } }
      ui.busy=false; if(!title) title='คลิป '+id+' (แก้ชื่อได้ในหน้าคลิป)';
      Y().videos.push(newVideo({vid:id,title,ch:keep.ch||DEF_CH.id,cat:keep.cat,dur:keep.dur,prio:keep.prio,plan:keep.plan,thumb:thumbU,src})); save(); ui.add=false; ui.msg=''; toast('เพิ่มคลิปแล้ว'+(src==='manual'?' (ดึงชื่อคลิปอัตโนมัติไม่ได้)':'')); render(); return; }
    if(a==='addch'){ ui.addCh=!ui.addCh; ui.msg=''; render(); return; }
    if(a==='savech'){ const p=chOfUrl(val('ytChUrl')); if(!p){ ui.msg='URL ช่องไม่ถูกต้อง ใช้รูปแบบ https://youtube.com/@ชื่อช่อง'; render(); return; }
      if(Y().channels.some(c=>(p.handle&&c.handle&&c.handle.toLowerCase()===p.handle.toLowerCase())||(p.cid&&c.cid===p.cid))){ ui.msg='มีช่องนี้อยู่แล้ว'; render(); return; }
      const c={id:'ch-'+uid(),name:val('ytChName').trim()||p.handle||p.legacy||p.cid,handle:p.handle||'',cid:p.cid||'',url:p.url,avatar:'',banner:'',added:todayStr(),upd:Date.now(),api:null};
      if(getKey()){ try{ await apiChannel(c); }catch(e){ ui.msg='บันทึกช่องแล้ว แต่ดึงข้อมูลจาก API ไม่สำเร็จ: '+e.message; } }
      Y().channels.push(c); save(); ui.addCh=false; render(); return; }
    if(a==='delch'){ if(ui.del!==d.ch){ ui.del=d.ch; render(); return; } Y().channels=Y().channels.filter(c=>c.id!==d.ch||c.def); ui.del=null; save(); render(); return; }
    if(a==='fetch'){ const c=Y().channels.find(x=>x.id===d.ch); if(!c) return; ui.busy=true; ui.msg='กำลังดึงรายการคลิปจาก YouTube API…'; render();
      try{ const n=await apiVideos(c,100); ui.msg='ดึงสำเร็จ เพิ่ม '+n+' คลิปใหม่ (คลิปที่มีอยู่แล้วไม่ถูกเพิ่มซ้ำ)'; }catch(e){ ui.msg='ดึงข้อมูลไม่สำเร็จ: '+e.message+' · ยังไม่ได้ซิงก์กับ YouTube'; }
      ui.busy=false; render(); return; }
    if(a==='savekey'){ const k=val('ytKey').trim(); try{ if(k) localStorage.setItem(KEYNAME,k); else localStorage.removeItem(KEYNAME); }catch(e){}
      ui.msg=k?'บันทึก key แล้ว กำลังทดสอบการเชื่อมต่อ…':'ลบ key แล้ว'; render(); if(k){ try{ await apiChannel(Y().channels.find(c=>c.def)); save(); ui.msg='เชื่อมต่อ YouTube API สำเร็จ ดึงรูปโปรไฟล์และภาพปกช่องแล้ว'; }catch(e){ ui.msg='ทดสอบ key ไม่สำเร็จ: '+e.message; } render(); } return; }
    if(a==='delkey'){ try{ localStorage.removeItem(KEYNAME); }catch(e){} ui.msg='ลบ key แล้ว'; render(); return; }
    if(a==='csv'){ csv(); toast('เริ่มดาวน์โหลด CSV แล้ว'); return; }
    if(!v&&['start','confirm','dowatched','self','torw','dorw','rwr','rwnow','rwpart','gotit','rwdone','del','tstart','tstop','savepos','saveinfo','qai','qsa','qown','qadd','qsave','qbank','qans','qnext','sasend','saself','qclose','aiexpl'].includes(a)) return;
    if(a==='start'){ if(!v.started) v.started=todayStr(); touch(v); ui.vt='learn'; go('ytv',v.u); return; }
    if(a==='confirm'){ ui.confirm=ui.confirm===v.u?null:v.u; ui.rw=null; render(); setTimeout(()=>{ const e=document.getElementById('ytConfirm'); if(e) e.scrollIntoView({block:'center'}); },50); return; }
    if(a==='self'){ v.self=+d.n; touch(v); render(); return; }
    if(a==='dowatched'){ const ok=document.getElementById('ytDone'); if(!ok||!ok.checked){ toast('ติ๊กยืนยันว่าดูจบจริงก่อน'); return; } if(!v.self){ toast('เลือกระดับความเข้าใจก่อน'); return; }
      if(Y().timer&&Y().timer.u===v.u) timerStop();
      const mins=+val('ytMin'); if(mins>=0&&Math.abs(mins*60-v.studySec)>=60){ const diff=mins*60-v.studySec; if(diff>0) addLog(v,diff); else v.studySec=Math.round(mins*60); }
      v.finished=val('ytFin')||todayStr(); if(!v.started) v.started=v.finished; v.complete=true; v.status='watched'; if(v.dur) v.pos=0; v.rev=addDays(todayStr(),reviewGap(v)); ui.confirm=null; touch(v);
      toast('ย้ายไปดูแล้ว ต่อด้วยประเมินความเข้าใจ'); ui.vt='und'; go('ytv',v.u); return; }
    if(a==='torw'){ ui.rw=ui.rw===v.u?null:v.u; ui.confirm=null; render(); return; }
    if(a==='rwr'){ const r=d.r; v.rw.reasons=v.rw.reasons.includes(r)?v.rw.reasons.filter(x=>x!==r):v.rw.reasons.concat(r); touch(v); render(); return; }
    if(a==='dorw'){ v.rw.topics=val('ytRwT'); v.rw.stamps=val('ytRwS'); const lq=lastQuiz(v); v.rw.before=lq?lq.score:(understand(v));
      v.rw.since=Date.now(); v.status='rewatch'; ui.rw=null; touch(v); toast('ย้ายไปดูซ้ำแล้ว'); render(); return; }
    if(a==='rwnow'){ if(v.status!=='rewatch'){ const lq=lastQuiz(v); v.rw.before=lq?lq.score:understand(v); v.rw.since=Date.now(); v.status='rewatch'; touch(v); } ui.vt='learn'; go('ytv',v.u); return; }
    if(a==='rwpart'){ const st=stamps(v); if(!st.length){ toast('ยังไม่มี Timestamp ที่บันทึกไว้ เพิ่มในโน้ตหรือฟอร์มดูซ้ำ'); ui.vt='rw'; go('ytv',v.u); return; } window.open(ytUrl(v,st[0][0]),'_blank','noopener'); return; }
    if(a==='rwdone'){ v.rw.n++; v.rw.last=todayStr(); touch(v); toast('บันทึกการดูซ้ำครั้งที่ '+v.rw.n+' แล้ว ทำ Quiz เพื่อวัดผลหลังดูซ้ำ'); render(); return; }
    if(a==='gotit'){ const l=lastQuiz(v,v.status==='rewatch'?v.rw.since:0);
      if(!l||l.score<60){ toast('ต้องผ่าน Quiz อย่างน้อย 60% '+(v.status==='rewatch'?'หลังดูซ้ำ ':'')+'ก่อน'); ui.vt='quiz'; go('ytv',v.u); return; }
      v.status='watched'; v.complete=true; if(!v.finished) v.finished=todayStr(); v.rev=addDays(todayStr(),reviewGap(v)); touch(v); toast('ย้ายกลับไปดูแล้ว'); render(); return; }
    if(a==='del'){ if(ui.del!==v.u){ ui.del=v.u; render(); return; } Y().videos=Y().videos.filter(x=>x.u!==v.u); Y().tasks=Y().tasks.filter(t=>t.vid!==v.u); if(Y().timer&&Y().timer.u===v.u) Y().timer=null; ui.del=null; save(); toast('ลบคลิปแล้ว'); if(view==='ytv') go('yt'); else render(); return; }
    if(a==='tstart'){ timerStart(v.u); render(); return; }
    if(a==='tstop'){ const s=timerStop(); toast('บันทึกเวลาเรียน '+hm(s)); render(); return; }
    if(a==='savepos'){ const p=val('ytPos'), du=val('ytDur2'); if(p) v.pos=parseT(p.includes(':')?p:p+':00'); if(du) v.dur=parseT(du); touch(v); toast('บันทึกแล้ว'); render(); return; }
    if(a==='saveinfo'){ v.cat=val('ytECat'); v.ch=val('ytECh'); v.prio=+val('ytEPrio')||2; v.plan=val('ytEPlan'); const t=val('ytETitle').trim(); if(t) v.title=t; touch(v); toast('บันทึกแล้ว'); render(); return; }
    if(a==='qai'){ ui.nq=+val('ytQn')||5; ui.lv=val('ytQl')||'basic'; aiQuiz(v); return; }
    if(a==='qsa'){ ui.nq=+val('ytQn')||5; saQuiz(v); return; }
    if(a==='qbank'){ ui.nq=+val('ytQn')||5; ui.lv=val('ytQl')||'basic'; bankQuiz(v); return; }
    if(a==='qadd'){ ui.addQ=ui.addQ===v.u?null:v.u; render(); return; }
    if(a==='qsave'){ const q=val('ytOq').trim(), ch=[0,1,2,3].map(i=>val('ytOc'+i).trim()); if(!q||ch.some(c=>!c)||new Set(ch).size<4){ toast('กรอกคำถามและตัวเลือกให้ครบ 4 ตัว ไม่ซ้ำกัน'); return; }
      v.myq.push({q,ch,why:val('ytOw').trim()}); ui.addQ=null; touch(v); toast('บันทึกคำถามแล้ว'); render(); return; }
    if(a==='qown'){ const items=shuffle(v.myq).slice(0,ui.nq).map(x=>{ const k=Math.floor(Math.random()*4); const ch=x.ch.slice(); const ans=ch[0]; const rot=ch.map((_,i)=>ch[(i-k+4)%4]); return {q:x.q,ch:rot,a:rot.indexOf(ans),why:x.why}; });
      ui.quiz={u:v.u,items,i:0,ans:{},src:'own',lvName:'เขียนเอง'}; render(); return; }
    if(a==='qans'){ const z=ui.quiz; if(!z||z.ans[z.i]) return; z.ans[z.i]={c:+d.n}; render(); return; }
    if(a==='qnext'){ const z=ui.quiz; if(z.i<z.items.length-1){ z.i++; render(); } else { finishQuiz(v,z); render(); } window.scrollTo(0,0); return; }
    if(a==='sasend'){ saSend(v); return; }
    if(a==='saself'){ const z=ui.quiz; z.ans[z.i].score=+d.n; render(); return; }
    if(a==='qclose'){ ui.quiz=null; render(); return; }
    if(a==='aiexpl'){ const el=document.getElementById('ytAi'); const txt=EXPL.map(([k,l])=>l+'\n'+(v.expl[k]||'(ไม่ได้ตอบ)')).join('\n\n'); const m=material(v);
      if(el){ el.hidden=false; el.textContent='ครู AI กำลังอ่านคำอธิบาย…'; }
      try{ const r=await sampleFn('ประเมินว่าผู้เรียนเข้าใจเนื้อหาคลิปจริงแค่ไหนจากคำอธิบายด้วยภาษาของตัวเอง เทียบกับโน้ต (ถ้ามี) ให้คะแนน 0-100 และบอกจุดที่ยังขาดเป็นภาษาไทยง่าย ๆ ตอบ JSON {"score":0,"feedback":"..."} เท่านั้น\n\nชื่อคลิป: '+v.title+'\nโน้ต: '+m.text.slice(0,4000)+'\n\nคำอธิบายของผู้เรียน:\n'+txt.slice(0,4000),{modelTier:'default'});
        const j=JSON.parse((r.text.match(/\{[\s\S]*\}/)||['{}'])[0]); const sc=Math.round(+j.score); if(isNaN(sc)) throw 0; v.explAI=Math.max(0,Math.min(100,sc)); v.explFb=String(j.feedback||''); touch(v); render(); const e2=document.getElementById('ytAi'); if(e2){ e2.hidden=false; e2.textContent='คะแนนการอธิบาย '+v.explAI+'% · '+v.explFb; } }
      catch(e){ if(el) el.textContent='ครู AI ประเมินไม่สำเร็จ ใช้การนับคำตอบที่เขียนครบแทน'; } return; }
    if(a==='tadd'){ const id=val('ytTv'); if(!V(id)) return; Y().tasks.push({id:'t-'+uid(),d:val('ytTd')||todayStr(),orig:val('ytTd')||todayStr(),from:val('ytTf'),to:val('ytTt'),vid:id,act:val('ytTa'),done:false,upd:Date.now()}); save(); toast('เพิ่มงานแล้ว'); render(); return; }
    if(a==='tdone'){ const t=Y().tasks.find(x=>x.id===d.id); if(t){ t.done=!t.done; t.upd=Date.now(); save(); render(); } return; }
    if(a==='tdel'){ Y().tasks=Y().tasks.filter(x=>x.id!==d.id); save(); render(); return; }
    if(a==='ttoday'){ const t=Y().tasks.find(x=>x.id===d.id); if(t){ t.d=todayStr(); t.upd=Date.now(); save(); render(); } return; }
    if(a==='tresched'){ const t=todayStr(); const per=Math.max(1,Y().goals.perDay||1); const over=Y().tasks.filter(x=>x.d<t&&!x.done).sort((p,q)=>p.d.localeCompare(q.d)); let day=t;
      const load=dd=>Y().tasks.filter(x=>x.d===dd&&!x.done).length; over.forEach(x=>{ while(load(day)>=per) day=addDays(day,1); x.d=day; x.upd=Date.now(); });
      save(); toast('จัดงานค้าง '+over.length+' รายการไปวันถัดไปแล้ว (วันเดิมยังบันทึกไว้)'); render(); return; }
    if(a==='goals'){ const g=Y().goals; ['perDay','hoursWeek','beforeExam','eng','ana','law'].forEach(k=>{ const n=+val('ytG'+k); g[k]=n>=0?Math.round(n):0; }); g.upd=Date.now(); save(); toast('บันทึกเป้าหมายแล้ว'); render(); return; }
  }
  function input(e){ const t=e.target; if(!t) return;
    if(t.id==='ytQ'){ ui.f.q=t.value; const l=document.getElementById('ytList'); if(view==='yt'){ render(); const n=document.getElementById('ytQ'); if(n){ n.focus(); n.setSelectionRange(n.value.length,n.value.length); } } return; }
    if(t.id==='ytNq'){ ui.nsearch=t.value; render(); const n=document.getElementById('ytNq'); if(n){ n.focus(); n.setSelectionRange(n.value.length,n.value.length); } return; }
    const f=t.dataset&&t.dataset.ytf; if(!f) return; const v=V(t.dataset.u); if(!v) return; const [a,b]=f.split('.');
    const value=t.value.slice(0,a==='transcript'?20000:4000); if(b){ v[a][b]=value; } else v[a]=value; if(a==='expl') v.explAI=null; touch(v); const s=document.getElementById('ytSaved'); if(s) s.textContent='บันทึกอัตโนมัติแล้ว · '+new Date().toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'}); }
  function change(e){ const t=e.target; if(!t||!t.id) return; const m={ytFch:'ch',ytFcat:'cat',ytFst:'st',ytFdate:'date'}[t.id]; if(m){ ui.f[m]=t.value; render(); return; } if(t.dataset&&t.dataset.ytf) input(e); }
  document.addEventListener('input',e=>{ if(e.target&&e.target.tagName!=='SELECT') input(e); });
  document.addEventListener('change',change);
  window.addEventListener('pagehide',()=>{ if(P.player){ accrue(); try{ const v=V(P.u); if(v){ v.pos=Math.floor(P.player.getCurrentTime()); v.upd=Date.now(); S.ts=Date.now(); syncLS(); flush(); } }catch(e){} } });

  return {blank,migrate,merge,validate,count,view:view_,video:vVideo,click,afterRender:paintDock,onSessionDone,resultCard,lessonCard,planCard,searchHTML,ui,CATS,DEF_CH,vidOf,chOfUrl,parseT,understand,suggest,stats};
})();
