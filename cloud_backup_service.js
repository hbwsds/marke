'use strict';
// v0.15.0 — explicit cloud snapshots only. No background sync, and no token access from renderer.
// Desktop OAuth uses the system browser, loopback, state and PKCE; tokens remain DPAPI-encrypted.
const http=require('node:http');
const crypto=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const Core=require('./cloud_backup_core');
const GOOGLE_SCOPE='https://www.googleapis.com/auth/drive.appdata';
const MICROSOFT_SCOPE='offline_access Files.ReadWrite.AppFolder';
const GRAPH='https://graph.microsoft.com/v1.0';
const GOOGLE_DRIVE='https://www.googleapis.com/drive/v3';
function urlEncoded(value){return new URLSearchParams(value).toString();}
function pkce(){const verifier=crypto.randomBytes(32).toString('base64url');return {verifier,challenge:crypto.createHash('sha256').update(verifier).digest('base64url')};}
function cleanError(text){return String(text||'').replace(/(access_token|refresh_token|id_token|client_secret)\s*[=:]\s*[^\s,}\"]+/gi,'$1=[隱藏]').slice(0,240);}
async function readLimited(response,max=Core.LIMIT+1024){
 const declared=Number(response.headers.get('content-length')||0);
 if(declared>max)throw Error('雲端檔案超過大小上限');
 if(!response.body){const b=Buffer.from(await response.arrayBuffer());if(b.length>max)throw Error('檔案過大');return b;}
 const chunks=[];let length=0;const reader=response.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max)throw Error('雲端檔案超過大小上限');chunks.push(Buffer.from(value));}}
 finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(chunks,length);
}
class CloudBackupService{
 constructor({app,safeStorage,shell,fetchImpl=global.fetch,createServer=http.createServer,now=()=>new Date()}){
  this.app=app;this.safeStorage=safeStorage;this.shell=shell;this.fetch=fetchImpl;this.createServer=createServer;this.now=now;
  this.connections={google:null,onedrive:null};this.busy=false;this.lastError='';this._encryptionReady=false;
 }
 get filename(){return path.join(this.app.getPath('userData'),'marke-cloud-credentials.json');}
 encryptionReady(){return this._encryptionReady;}
 // Google issues a desktop-client secret; it is not a confidential server credential,
 // but must never be added to an open-source repository or exposed by IPC status.
 validateGoogleSecret(secret){
  if(typeof secret!=='string')throw Error('請輸入 Google 桌面 OAuth Client Secret');
  const value=secret.trim();
  if(value.length<8||value.length>512||/[^\x21-\x7E]/.test(value))throw Error('Google Client Secret 格式不正確；請從 Google Cloud 客戶端頁複製');
  return value;
 }
 async init(){
  this._encryptionReady=!!(await this.safeStorage.isAsyncEncryptionAvailable());
  try{
   const saved=JSON.parse(await fs.readFile(this.filename,'utf8'));
   if(!this.encryptionReady())return;
   const decoded=await this.safeStorage.decryptStringAsync(Buffer.from(saved.encrypted,'base64'));
   const value=JSON.parse(typeof decoded==='string'?decoded:decoded.result);
   for(const p of ['google','onedrive']){
    const item=value[p];if(item?.refreshToken&&item?.clientId){
     try{
      Core.validateClientId(p,item.clientId);
      if(p==='google' && !item.clientSecret)continue; // old sign-ins cannot refresh without this Google credential
      const account={clientId:item.clientId,refreshToken:item.refreshToken};
      if(p==='google')account.clientSecret=this.validateGoogleSecret(item.clientSecret);
      this.connections[p]=account;
     }catch{}
    }
   }
  }catch(e){if(e.code!=='ENOENT')this.lastError='原有雲端憑證無法解密；請重新授權';}
 }
 async persist(){
  if(!this.encryptionReady())throw Error('系統安全加密不可用，未儲存登入資訊');
  const encrypted=(await this.safeStorage.encryptStringAsync(JSON.stringify(this.connections))).toString('base64');
  const tmp=this.filename+'.tmp';await fs.mkdir(path.dirname(this.filename),{recursive:true});
  try{await fs.writeFile(tmp,JSON.stringify({version:1,encrypted}),'utf8');await fs.rename(tmp,this.filename);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
 }
 status(){return {busy:this.busy,encryptionReady:this.encryptionReady(),google:{connected:!!this.connections.google,clientIdEnding:this.connections.google?.clientId.slice(-16)||''},onedrive:{connected:!!this.connections.onedrive,clientIdEnding:this.connections.onedrive?.clientId.slice(-8)||''},lastError:this.lastError};}
 async locked(task){
  if(this.busy)throw Error('另一項雲端操作正在進行，請完成後再試');
  this.busy=true;this.lastError='';
  try{return await task();}catch(e){this.lastError=cleanError(e.message);throw Error(this.lastError);}finally{this.busy=false;}
 }
 async request(url,options={},maxResponse=2*1024*1024,timeout=45000){
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),timeout);
  try{
   const response=await this.fetch(url,{...options,signal:control.signal,redirect:options.redirect||'error'});
   if(!response.ok){const error=await readLimited(response,4096).catch(()=>Buffer.alloc(0));
    let extra='';try{const obj=JSON.parse(error.toString('utf8'));extra=String(obj?.error?.message||obj?.error_description||obj?.error||'').slice(0,160);}catch{}
    throw Error(`雲端服務回應 ${response.status}${extra?'：'+cleanError(extra):''}`);
   }
   const bytes=await readLimited(response,maxResponse);
   return {response,bytes};
  }catch(e){if(e.name==='AbortError')throw Error('連線逾時，請檢查網路');throw e;}
  finally{clearTimeout(timer);}
 }
 async json(url,options={},max=2*1024*1024){
  const {bytes}=await this.request(url,options,max);
  try{return JSON.parse(bytes.toString('utf8'));}catch{throw Error('雲端服務回傳的 JSON 無法解析');}
 }
 tokenEndpoint(provider){return provider==='google'?'https://oauth2.googleapis.com/token':'https://login.microsoftonline.com/common/oauth2/v2.0/token';}
 async tokenRequest(provider,form){return this.json(this.tokenEndpoint(provider),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:urlEncoded(form)},16384);}
 async authorize(provider,clientId,clientSecret){
  const {verifier,challenge}=pkce(),state=crypto.randomBytes(24).toString('base64url');
  const host=provider==='google'?'127.0.0.1':'localhost';
  const server=this.createServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});
  const redirectUri=`http://${host}:${server.address().port}/`;
  let resolveCode,rejectCode;
  const authResult=new Promise((resolve,reject)=>{resolveCode=resolve;rejectCode=reject;});
  const timer=setTimeout(()=>rejectCode(Error('登入等候逾時，請重新連接')),180000);
  let completed=false;
  server.on('request',(req,res)=>{
   const url=new URL(req.url,redirectUri);
   if(url.pathname!=='/'||req.method!=='GET'){res.writeHead(404);res.end();return;}
   if(completed){res.writeHead(409);res.end();return;}
   completed=true;
   const returned=String(url.searchParams.get('state')||'');
   const valid=returned.length===state.length&&crypto.timingSafeEqual(Buffer.from(returned),Buffer.from(state));
   const code=url.searchParams.get('code');
   const error=url.searchParams.get('error');
   const ok=valid&&!!code&&!error;
   res.writeHead(ok?200:400,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(`<html><meta charset="utf-8"><title>Märke</title><body style="font:16px sans-serif;padding:40px">${ok?'Märke 授權完成。可以關閉這個視窗，返回應用程式。':'授權未完成，請回到 Märke 重新嘗試。'}</body></html>`);
   if(!valid)rejectCode(Error('OAuth 回應狀態不一致；已拒絕登入'));
   else if(error||!code)rejectCode(Error('使用者取消授權，或授權服務沒有返回代碼'));
   else resolveCode(code);
  });
  const url=new URL(provider==='google'?'https://accounts.google.com/o/oauth2/v2/auth':'https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
  const params={client_id:clientId,response_type:'code',redirect_uri:redirectUri,scope:provider==='google'?GOOGLE_SCOPE:MICROSOFT_SCOPE,state,code_challenge:challenge,code_challenge_method:'S256'};
  if(provider==='google'){params.access_type='offline';params.prompt='consent';}
  else params.prompt='select_account';
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
  try{
   await this.shell.openExternal(url.toString());
   const code=await authResult;
   const form={client_id:clientId,code,redirect_uri:redirectUri,grant_type:'authorization_code',code_verifier:verifier};
   if(provider==='google')form.client_secret=clientSecret;
   const issued=await this.tokenRequest(provider,form);
   if(!issued.refresh_token)throw Error('授權沒有返回 refresh token；請取消授權後重新登入');
   return provider==='google'?{clientId,clientSecret,refreshToken:issued.refresh_token}:{clientId,refreshToken:issued.refresh_token};
  }finally{clearTimeout(timer);server.close();authResult.catch(()=>{});}
 }
 async connect(provider,clientId,clientSecret){return this.locked(async()=>{
  provider=Core.assertProvider(provider);clientId=Core.validateClientId(provider,clientId);
  if(provider==='google')clientSecret=this.validateGoogleSecret(clientSecret);
  else clientSecret=undefined;
  if(!this.encryptionReady())throw Error('系統安全加密不可用，為保護帳號已取消登入');
  const account=await this.authorize(provider,clientId,clientSecret);
  const old=this.connections[provider];this.connections[provider]=account;
  try{await this.persist();}catch(e){this.connections[provider]=old;throw e;}
  return this.status();
 });}
 // Explicit owner-approved transfer of a prior Marke cloud login on this same Windows account.
 // The file is encrypted by Electron safeStorage; never expose tokens or secrets to renderer IPC.
 async reuseExistingConnection(provider, credentialFile){return this.locked(async()=>{
  provider=Core.assertProvider(provider);
  if(!this.encryptionReady())throw Error('本機安全加密不可用，無法遷入既有雲端帳號');
  if(this.connections[provider])throw Error('目前已連接此雲端服務，請勿覆蓋現有授權');
  if(typeof credentialFile!=='string'||!credentialFile.endsWith('marke-cloud-credentials.json'))throw Error('請選取舊版 Marke 的 marke-cloud-credentials.json');
  const stat=await fs.stat(credentialFile);
  if(!stat.isFile()||stat.size>512*1024||stat.size<20)throw Error('舊版授權檔大小或格式不正確');
  let saved;
  try{saved=JSON.parse(await fs.readFile(credentialFile,'utf8'));}catch{throw Error('無法讀取舊版加密授權檔');}
  if(saved?.version!==1||typeof saved.encrypted!=='string'||!saved.encrypted||!/^[A-Za-z0-9+/=]+$/.test(saved.encrypted))throw Error('不是支援的 Marke 加密授權檔');
  let data;
  try{
   const decoded=await this.safeStorage.decryptStringAsync(Buffer.from(saved.encrypted,'base64'));
   data=JSON.parse(typeof decoded==='string'?decoded:decoded.result);
  }catch{throw Error(provider==='google'?'舊版加密授權無法在目前的 Windows 登入環境解開。請改用「Google OAuth 設定檔並登入」重新授權，不要刪除舊授權檔':'舊版加密授權無法在目前的 Windows 登入環境解開。請使用 OneDrive OAuth 應用重新授權，不要刪除舊授權檔');}
  const item=data?.[provider];
  if(!item?.refreshToken||!item?.clientId)throw Error('舊版檔案沒有這個平台的已授權帳號');
  const clientId=Core.validateClientId(provider,item.clientId);
  const account={clientId,refreshToken:String(item.refreshToken)};
  if(provider==='google')account.clientSecret=this.validateGoogleSecret(item.clientSecret);
  if(account.refreshToken.length>8192)throw Error('舊授權資料格式不正確');
  // Confirm the imported authorization actually works before saving it into this isolated profile.
  const form={client_id:account.clientId,refresh_token:account.refreshToken,grant_type:'refresh_token'};
  if(provider==='google')form.client_secret=account.clientSecret;
  const token=await this.tokenRequest(provider,form);
  if(!token?.access_token)throw Error('原有授權已失效，請重新使用瀏覽器登入');
  if(token.refresh_token)account.refreshToken=token.refresh_token;
  const previous=this.connections[provider];this.connections[provider]=account;
  try{await this.persist();}catch(error){this.connections[provider]=previous;throw error;}
  return this.status();
 });}
 async disconnect(provider){return this.locked(async()=>{
  provider=Core.assertProvider(provider);const old=this.connections[provider];this.connections[provider]=null;
  try{await this.persist();}catch(e){this.connections[provider]=old;throw e;}
  return this.status();
 });}
 async access(provider){
  provider=Core.assertProvider(provider);const account=this.connections[provider];
  if(!account)throw Error('請先連接雲端帳號');
  const form={client_id:account.clientId,refresh_token:account.refreshToken,grant_type:'refresh_token'};
  if(provider==='google')form.client_secret=this.validateGoogleSecret(account.clientSecret);
  const response=await this.tokenRequest(provider,form);
  if(typeof response.access_token!=='string'||!response.access_token)throw Error('登入狀態已失效，請重新連接');
  if(response.refresh_token&&response.refresh_token!==account.refreshToken){account.refreshToken=response.refresh_token;await this.persist();}
  return response.access_token;
 }
 headers(token,extra={}){return {Authorization:'Bearer '+token,...extra};}
 async graphAppFolder(token){
  const folder=await this.json(`${GRAPH}/me/drive/special/approot`,{headers:this.headers(token)},65536);
  if(!folder.id)throw Error('無法取得 OneDrive 應用程式資料夾');return folder.id;
 }
 async listFiles(provider,token){
  const results=[];
  if(provider==='google'){
   let next='';for(let page=0;page<20;page++){
    const query=new URLSearchParams({spaces:'appDataFolder',fields:'nextPageToken,files(id,name,size,createdTime,modifiedTime,mimeType)',page_size:'1000',pageSize:'1000'});
    query.delete('page_size');if(next)query.set('pageToken',next);
    const data=await this.json(`${GOOGLE_DRIVE}/files?${query}`,{headers:this.headers(token)});
    for(const f of data.files||[])if(Core.isSnapshotName(f.name)&&f.mimeType==='application/json')results.push({id:f.id,name:f.name,size:Number(f.size)||0,modifiedTime:f.modifiedTime||f.createdTime||''});
    next=data.nextPageToken||'';if(!next)break;
   }
  }else{
   const folder=await this.graphAppFolder(token);
   let next=`${GRAPH}/me/drive/items/${encodeURIComponent(folder)}/children?$top=200&$select=id,name,size,lastModifiedDateTime,file`;
   for(let page=0;page<25&&next;page++){
    const data=await this.json(next,{headers:this.headers(token)});
    for(const f of data.value||[])if(Core.isSnapshotName(f.name)&&f.file)results.push({id:f.id,name:f.name,size:Number(f.size)||0,modifiedTime:f.lastModifiedDateTime||''});
    next=data['@odata.nextLink']||null;
    if(next){const nextUrl=new URL(next);if(nextUrl.protocol!=='https:'||nextUrl.host!=='graph.microsoft.com'||!nextUrl.pathname.startsWith('/v1.0/me/drive/'))throw Error('收到不安全的 OneDrive 分頁網址');}
   }
  }
  return results.sort((a,b)=>b.name.localeCompare(a.name)).slice(0,500);
 }
 async list(provider){return this.locked(async()=>{provider=Core.assertProvider(provider);const token=await this.access(provider);return this.listFiles(provider,token);});}
 async upload(provider,text){return this.locked(async()=>{
  provider=Core.assertProvider(provider);const summary=Core.validateBackupText(text);
  const token=await this.access(provider),name=Core.snapshotName(this.now());
  const content=Buffer.from(text,'utf8');
  if(provider==='google'){
   // Resumable upload works for snapshots above the 5 MB multipart limit.
   const meta={name,mimeType:'application/json',parents:['appDataFolder']};
   const startControl=new AbortController(),startTimer=setTimeout(()=>startControl.abort(),45000);
   let start;try{start=await this.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,modifiedTime',{
    method:'POST',headers:this.headers(token,{'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':'application/json','X-Upload-Content-Length':String(content.length)}),body:JSON.stringify(meta),redirect:'error',signal:startControl.signal
   });}catch(e){throw Error('Google Drive 建立上傳工作階段失敗：'+cleanError(e.message));}finally{clearTimeout(startTimer);}
   if(!start.ok)throw Error('Google Drive 無法開始上傳（'+start.status+'）');
   const destination=start.headers.get('location'),where=new URL(destination||'');
   if(where.protocol!=='https:'||where.host!=='www.googleapis.com'||!where.pathname.startsWith('/upload/drive/v3/files'))throw Error('Google Drive 返回無效的上傳位置');
   // Electron net.fetch uses Chromium networking. It REJECTS manually-supplied
   // Content-Length (net::ERR_INVALID_ARGUMENT); it derives length from body.
   // Keep X-Upload-Content-Length in the session-init request: that header is
   // a documented Google Drive API hint, and is NOT the forbidden HTTP header.
   try{
    await this.request(where.toString(),{method:'PUT',headers:{'Content-Type':'application/json'},body:content},65536,180000);
   }catch(e){throw Error('Google Drive 傳送備份內容失敗：'+cleanError(e.message));}
  }else{
   const folder=await this.graphAppFolder(token);
   const addr=`${GRAPH}/me/drive/items/${encodeURIComponent(folder)}:/${encodeURIComponent(name)}:/content`;
   await this.request(addr,{method:'PUT',headers:this.headers(token,{'Content-Type':'application/json'}),body:content},65536,180000);
  }
  return {name,...summary};
 });}
 async readSnapshot(provider,fileId){
  provider=Core.assertProvider(provider);fileId=Core.validateFileId(provider,fileId);
  const token=await this.access(provider);
  const list=await this.listFiles(provider,token);
  const item=list.find(f=>f.id===fileId);
  if(!item)throw Error('雲端備份不在 Märke 專用資料夾，或已被刪除');
  if(item.size>Core.LIMIT)throw Error('備份檔案過大');
  let raw;
  if(provider==='google'){
   const result=await this.request(`${GOOGLE_DRIVE}/files/${encodeURIComponent(fileId)}?alt=media`,{headers:this.headers(token)},Core.LIMIT,120000);
   raw=result.bytes.toString('utf8');
  }else{
   const first=await this.fetch(`${GRAPH}/me/drive/items/${encodeURIComponent(fileId)}/content`,{headers:this.headers(token),redirect:'manual'});
   if(first.status>=300&&first.status<400){
    const target=first.headers.get('location');if(!target)throw Error('OneDrive 下載網址缺失');
    const final=new URL(target);
    if(final.protocol!=='https:')throw Error('OneDrive 回傳不安全的下載網址');
    // Pre-authorized download URL: NEVER forward Microsoft Authorization to another host.
    const content=await this.request(final.toString(),{},Core.LIMIT,120000);
    raw=content.bytes.toString('utf8');
   }else if(first.ok){raw=(await readLimited(first,Core.LIMIT)).toString('utf8');}
   else throw Error('OneDrive 無法下載這份備份（'+first.status+'）');
  }
  const details=Core.validateBackupText(raw);
  return {name:item.name,details,text:raw};
 }
 async read(provider,fileId){return this.locked(()=>this.readSnapshot(provider,fileId));}
 async saveLocal(provider,fileId,parentWindow,dialog){return this.locked(async()=>{
  const result=await this.readSnapshot(provider,fileId);
  const chosen=await dialog.showSaveDialog(parentWindow,{title:'將雲端書庫備份下載到本機',defaultPath:result.name,filters:[{name:'JSON 書庫備份',extensions:['json']}],properties:['createDirectory','showOverwriteConfirmation']});
  if(chosen.canceled||!chosen.filePath)return {canceled:true};
  const dest=chosen.filePath.toLowerCase().endsWith('.json')?chosen.filePath:chosen.filePath+'.json';
  const tmp=dest+'.marke-tmp';
  try{await fs.writeFile(tmp,result.text,{encoding:'utf8',flag:'w'});await fs.rename(tmp,dest);}
  finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
  return {saved:true,filename:path.basename(dest),...result.details};
 });}
}
module.exports={CloudBackupService,readLimited};
