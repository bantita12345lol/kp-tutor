// เซิร์ฟเวอร์จำลอง Supabase (auth + ตาราง kp_state + กติกาแบบ Row Level Security) สำหรับทดสอบ sync.js เท่านั้น
const http=require('http'); const crypto=require('crypto');
module.exports=function start(port,ANON){
  const users={}, tokens={}, refresh={}, rows={}; const log=[];
  const send=(res,code,obj)=>{ res.writeHead(code,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS'}); res.end(obj==null?'':JSON.stringify(obj)); };
  const session=u=>{ const at=crypto.randomUUID(), rt=crypto.randomUUID(); tokens[at]=u.id; refresh[rt]=u.id; return {access_token:at,refresh_token:rt,expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:u.id,email:u.email}}; };
  const srv=http.createServer((req,res)=>{ let b=''; req.on('data',c=>b+=c); req.on('end',()=>{
    if(req.method==='OPTIONS') return send(res,204);
    const u=new URL(req.url,'http://x'); log.push(req.method+' '+u.pathname);
    if(req.headers.apikey!==ANON) return send(res,401,{message:'Invalid API key'});
    const body=b?JSON.parse(b):{}; const uidOf=()=>tokens[(req.headers.authorization||'').replace('Bearer ','')];
    if(u.pathname==='/auth/v1/settings') return send(res,200,{external:{email:true}});
    if(u.pathname==='/auth/v1/signup'){ if(Object.values(users).some(x=>x.email===body.email)) return send(res,422,{msg:'User already registered'}); const x={id:crypto.randomUUID(),email:body.email,pw:body.password}; users[x.id]=x; return send(res,200,session(x)); }
    if(u.pathname==='/auth/v1/token'){ const g=u.searchParams.get('grant_type');
      if(g==='password'){ const x=Object.values(users).find(x=>x.email===body.email&&x.pw===body.password); return x?send(res,200,session(x)):send(res,400,{error:'invalid_grant',error_description:'Invalid login credentials'}); }
      if(g==='refresh_token'){ const id=refresh[body.refresh_token]; if(!id) return send(res,400,{error:'invalid_grant'}); delete refresh[body.refresh_token]; return send(res,200,session(users[id])); } }
    if(u.pathname==='/auth/v1/logout'){ delete tokens[(req.headers.authorization||'').replace('Bearer ','')]; return send(res,204); }
    if(u.pathname==='/rest/v1/kp_state'){ const me=uidOf(); if(!me) return send(res,401,{message:'JWT expired'});
      if(req.method==='GET'){ const want=(u.searchParams.get('user_id')||'').replace('eq.',''); const r=rows[me]; return send(res,200,(r&&(!want||want===me))?[r]:[]); } // RLS: เห็นเฉพาะแถวของตัวเอง
      if(req.method==='POST'){ if(body.user_id!==me) return send(res,403,{code:'42501',message:'new row violates row-level security policy'}); rows[me]={user_id:me,blob:body.blob,ts:body.ts,device:body.device,updated_at:body.updated_at}; return send(res,201); } }
    send(res,404,{message:'not found'}); }); });
  srv.listen(port,'127.0.0.1'); return {srv,users,rows,tokens,log};
};
