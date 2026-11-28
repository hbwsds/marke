'use strict';
const crypto=require('node:crypto');
const BASE='https://marke-notion-oauth-staging.hbwsds3018.workers.dev';
const sessions=new Map();
const TIMEOUT=20_000;
async function post(fetchImpl,route,value){
 const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),TIMEOUT);
 try{
  const r=await fetchImpl(BASE+route,{method:'POST',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify(value),signal:abort.signal});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){
   // The staging Worker returns a safe stage identifier, never a token or code.
   // Preserve it so a failed OAuth handoff can be diagnosed without screenshots of secrets.
   const message=String(data.error||'OAuth 服務無法使用').slice(0,120);
   const stage=typeof data.stage==='string'&&/^[a-z_]{2,40}$/.test(data.stage)?data.stage:'';
   const code=Number.isInteger(data.status)&&data.status>=400&&data.status<=599?` / Notion HTTP ${data.status}`:'';
   throw Error(`${message}${stage?' [階段: '+stage+']':''}${code} [HTTP ${r.status}]`);
  }
  return data;
 }finally{clearTimeout(timer);}
}
function makeClient({fetchImpl,shell}){
 return {
 async start(){
  const verifier=crypto.randomBytes(32).toString('base64url');
  const data=await post(fetchImpl,'/v1/start',{verifier});
  if(!/^[A-Za-z0-9_-]{42,50}$/.test(data.state||''))throw Error('OAuth 回傳的 state 無效');
  const url=new URL(data.authorization_url);
  if(url.protocol!=='https:'||url.hostname!=='api.notion.com'||url.pathname!=='/v1/oauth/authorize')throw Error('不安全的 Notion 授權網址');
  sessions.clear();sessions.set('pending',{verifier,state:data.state,created:Date.now()});
  try{await shell.openExternal(url.toString());}catch(e){sessions.clear();throw e;}
  return {opened:true};
 },
 async finish(){
  const s=sessions.get('pending');
  if(!s||Date.now()-s.created>9*60*1000){sessions.clear();throw Error('授權階段已逾時，請重新登入');}
  const status=await post(fetchImpl,'/v1/status',{state:s.state,verifier:s.verifier});
  if(status.status==='pending')return {status:'pending'};
  if(status.status==='denied'){sessions.clear();throw Error('你取消了 Notion 授權');}
  if(status.status!=='authorized')throw Error('未知的 OAuth 狀態');
  sessions.clear();
  const result=await post(fetchImpl,'/v1/claim',{state:s.state,verifier:s.verifier});
  if(typeof result.access_token!=='string'||!result.access_token)throw Error('Notion 沒有回傳 Token');
  return {status:'authorized',...result};
 },
 cancel(){sessions.clear();return {cancelled:true};}
 };
}
module.exports={makeClient};
