'use strict';
// Windows-only Notion integration. Credentials never leave the main process after setup.
const path=require('node:path'),fs=require('node:fs/promises');
const N=require('./notion_export');
const DELAY_MS=390;
class NotionService {
 constructor({app,safeStorage,fetchImpl=global.fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
  this.app=app;this.safeStorage=safeStorage;this.fetch=fetchImpl;this.sleep=sleep;
  this.config={enabled:false,parentPageId:'',encryptedToken:'',authMode:'api',profiles:{api:null,oauth:null}};
  this.progress={parentPageId:'',pages:{}};
  this.oauthProgress={parentPageId:'',pages:{}};
  this.lastError='';this.lastSyncedAt='';this.busy=false;this.lastCall=0;
 }
 get base(){return this.app.getPath('userData');}
 get configPath(){return path.join(this.base,'notion-connection.json');}
 get progressPath(){return path.join(this.base,'notion-export-progress.json');}
 get oauthProgressPath(){return path.join(this.base,'notion-export-progress-oauth.json');}
 async init(){
  try{
   this.config={...this.config,...JSON.parse(await fs.readFile(this.configPath,'utf8'))};
   this.lastSyncedAt=this.config.lastSyncedAt||'';
  }catch(e){if(e.code!=='ENOENT')this.lastError='Notion 連接設定無法讀取';}
  // Migration: v0.16.0 saved a single token. Its authMode tells us what
  // that token actually is. An earlier overwritten API token cannot be recovered.
  if(!this.config.profiles||typeof this.config.profiles!=='object')this.config.profiles={api:null,oauth:null};
  if(!this.config.profiles.api&&!this.config.profiles.oauth&&this.config.encryptedToken&&this.config.parentPageId){
   const mode=this.config.authMode==='oauth'?'oauth':'api';
   this.config.profiles[mode]={parentPageId:this.config.parentPageId,encryptedToken:this.config.encryptedToken,
    ...(mode==='oauth'&&this.config.encryptedRefreshToken?{encryptedRefreshToken:this.config.encryptedRefreshToken}:{})};
  }
  if(!['api','oauth'].includes(this.config.authMode))this.config.authMode='api';
  if(!this.config.profiles[this.config.authMode])this.config.authMode=this.config.profiles.oauth?'oauth':'api';
  try{this.progress=JSON.parse(await fs.readFile(this.progressPath,'utf8'));}catch(e){if(e.code!=='ENOENT')this.lastError='Notion API Token 同步進度無法讀取';}
  try{this.oauthProgress=JSON.parse(await fs.readFile(this.oauthProgressPath,'utf8'));}catch(e){if(e.code!=='ENOENT')this.lastError='Notion OAuth 同步進度無法讀取';}
  // OAuth never auto-uploads on startup in this developer-only build.
  if(this.config.authMode==='oauth')this.config.enabled=false;
 }
 async atomicJSON(file,data){const tmp=file+'.tmp';await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(tmp,JSON.stringify(data,null,2),'utf8');await fs.rename(tmp,file);}
 async persistConfig(){await this.atomicJSON(this.configPath,this.config);}
 async persistProgress(mode='api'){await this.atomicJSON(mode==='oauth'?this.oauthProgressPath:this.progressPath,mode==='oauth'?this.oauthProgress:this.progress);}
 profile(mode){if(!['api','oauth'].includes(mode))throw Error('不支援的 Notion 授權方式');return this.config.profiles?.[mode]||null;}
 connected(mode=this.config.authMode){const p=this.profile(mode);return Boolean(p?.encryptedToken&&p?.parentPageId);}
 status(){const mode=this.config.authMode,p=this.profile(mode);return {
  connected:this.connected(),apiConnected:this.connected('api'),oauthConnected:this.connected('oauth'),activeMode:mode,
  enabled:!!this.config.enabled&&mode==='api',parentPageId:p?.parentPageId||'',busy:this.busy,
  lastError:this.lastError,lastSyncedAt:this.lastSyncedAt};}
 async token(mode=this.config.authMode){
  const p=this.profile(mode);
  if(!this.connected(mode))throw Error(mode==='oauth'?'Notion OAuth 尚未連接':'Notion API Token 尚未連接，請在同步設定重新輸入');
  if(!(await this.safeStorage.isAsyncEncryptionAvailable()))throw Error('Windows 安全加密尚未可用');
  const decoded=await this.safeStorage.decryptStringAsync(Buffer.from(p.encryptedToken,'base64'));
  return typeof decoded==='string'?decoded:decoded.result;
 }
 async request(token,method,url,body){
   for(let attempt=0;attempt<4;attempt++){
     const delta=Date.now()-this.lastCall;if(delta<DELAY_MS)await this.sleep(DELAY_MS-delta);
     this.lastCall=Date.now();
     const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),20000);
     let response;
     try{response=await this.fetch('https://api.notion.com/v1'+url,{method,headers:{'Authorization':'Bearer '+token,'Notion-Version':N.APIVERSION,...(body instanceof FormData?{}:{'Content-Type':'application/json'})},body:body instanceof FormData?body:(body?JSON.stringify(body):undefined),signal:ac.signal});}
     finally{clearTimeout(timer);}
     if((response.status===429||response.status>=500)&&attempt<3){
       const retry=Math.min(10000,Math.max(1000,Number(response.headers?.get?.('retry-after')||0)*1000||1000*(attempt+1)));await this.sleep(retry);continue;
     }
     let data;try{data=await response.json();}catch{throw Error('Notion 返回無法解析的結果');}
     if(!response.ok){const safe=String(data?.message||'未知錯誤').slice(0,250);
       if(response.status===401)throw Error('Notion 密鑰無效或已失效 (401)');
       if(response.status===403||response.status===404)throw Error('Notion 頁面未授權給此連接，或頁面 ID 不正確 ('+response.status+')');
       throw Error('Notion 錯誤 '+response.status+': '+safe);
     }
     return data;
   }
   throw Error('Notion 暫時無法連線');
 }
 async uploadCover(token,cover){
  if(!cover||!Buffer.isBuffer(cover.bytes)||cover.bytes.length>20_000_000)throw Error('封面檔案過大或格式不正確');
  const started=await this.request(token,'POST','/file_uploads',{mode:'single_part',filename:cover.filename,content_type:cover.mime});
  if(!started.id)throw Error('Notion 未建立檔案上傳工作');
  // Single-part direct upload. FormData generates its own multipart boundary.
  const form=new FormData();
  form.append('file',new Blob([cover.bytes],{type:cover.mime}),cover.filename);
  const sent=await this.request(token,'POST','/file_uploads/'+encodeURIComponent(started.id)+'/send',form);
  if(sent.status&&sent.status!=='uploaded')throw Error('Notion 封面上傳尚未完成：'+sent.status);
  return started.id;
 }
 async connect({token,parent}){
   if(typeof token!=='string'||token.length<10||token.length>700)throw Error('請輸入有效的 Notion 連接密鑰');
   if(!(await this.safeStorage.isAsyncEncryptionAvailable()))throw Error('目前無法用 Windows 安全儲存密鑰；連接已取消');
   const parentPageId=N.pageId(parent);
   const page=await this.request(token,'GET','/pages/'+parentPageId);
   if(page.object!=='page')throw Error('這個 ID 不是 Notion 頁面');
   const encryptedToken=(await this.safeStorage.encryptStringAsync(token)).toString('base64');
   const next={...this.config,enabled:false,authMode:'api',parentPageId,encryptedToken,
     profiles:{...this.config.profiles,api:{parentPageId,encryptedToken}}};
   await this.atomicJSON(this.configPath,next);this.config=next;
   if(this.progress.parentPageId!==parentPageId){this.progress={parentPageId,pages:{}};await this.persistProgress('api');}
   this.lastError='';return this.status();
 }
 async oauthPageChoices(accessToken){
   // Called with the newly authorized token, before choosing a destination.
   // Return only page IDs and sanitized titles, NEVER any OAuth credentials.
   const result=await this.request(accessToken,'POST','/search',{page_size:100});
   if(!Array.isArray(result?.results))throw Error('Notion 未回傳可選頁面');
   return result.results.filter(x=>x?.object==='page'&&!x.in_trash&&!x.archived&&typeof x.id==='string')
    .slice(0,80).map(page=>{
      let title='';
      const name=page.properties?.title?.title || page.properties?.Name?.title ||
       Object.values(page.properties||{}).find(p=>p?.type==='title')?.title || page.title;
      if(Array.isArray(name))title=name.map(x=>String(x.plain_text||x.text?.content||'')).join('');
      const id=N.pageId(page.id);
      return {id,title:title.slice(0,80)||'未命名頁面'};
    });
 }
 async connectOAuth({access_token,refresh_token,parent}){
   if(typeof access_token!=='string'||access_token.length<15||access_token.length>2000)throw Error('無效的 OAuth Token');
   if(!(await this.safeStorage.isAsyncEncryptionAvailable()))throw Error('Windows 安全加密不可用');
   const parentPageId=N.pageId(parent);
   const page=await this.request(access_token,'GET','/pages/'+parentPageId);
   if(page.object!=='page')throw Error('Notion 頁面不存在或未授權：請在授權頁面選擇目標頁');
   const encryptedToken=(await this.safeStorage.encryptStringAsync(access_token)).toString('base64');
   const encryptedRefreshToken=typeof refresh_token==='string'&&refresh_token?(await this.safeStorage.encryptStringAsync(refresh_token)).toString('base64'):'';
   const next={...this.config,enabled:false,authMode:'oauth',parentPageId,encryptedToken,encryptedRefreshToken,
     profiles:{...this.config.profiles,oauth:{parentPageId,encryptedToken,encryptedRefreshToken}}};
   await this.atomicJSON(this.configPath,next);this.config=next;
   if(this.oauthProgress.parentPageId!==parentPageId){this.oauthProgress={parentPageId,pages:{}};await this.persistProgress('oauth');}
   this.lastError='';return this.status();
 }
 async enable(on){
  if(on&&this.config.authMode==='oauth')throw Error('OAuth 測試版暫不支援自動匯出；請使用明確的單本匯出');
  if(on&&!this.connected())throw Error('請先連接 Notion');
  this.config.enabled=!!on;await this.persistConfig();return this.status();
 }
 async disconnect(){
  // Legacy disconnect affects only the active credential. Never silently
  // remove the alternative credential or destroy remote pages/progress.
  const mode=this.config.authMode;
  const profiles={...this.config.profiles,[mode]:null};
  const other=mode==='api'?'oauth':'api';
  const newMode=profiles[other] ? other : 'api';
  const p=profiles[newMode];
  this.config={...this.config,enabled:false,authMode:newMode,profiles,
    parentPageId:p?.parentPageId||'',encryptedToken:p?.encryptedToken||'',encryptedRefreshToken:p?.encryptedRefreshToken||''};
  await this.persistConfig();this.lastError='';return this.status();
 }
 async sync(books,manual=false,mode=this.config.authMode){
  if(!['api','oauth'].includes(mode))throw Error('不支援的 Notion 授權方式');
  if(!this.connected(mode))throw Error(mode==='oauth'?'Notion OAuth 尚未連接，請先完成登入':'API Token 未連接，請在同步設定重新輸入連接密鑰');
  if(!manual){
    if(mode!=='api'||!this.config.enabled||this.config.authMode!=='api')return {skipped:true};
  }
  if(this.busy)return {busy:true};
  this.busy=true;this.lastError='';
  try{
   const token=await this.token(mode),profile=this.profile(mode);
   let progress=mode==='oauth'?this.oauthProgress:this.progress;
   if(progress.parentPageId!==profile.parentPageId){
    progress={parentPageId:profile.parentPageId,pages:{}};
    if(mode==='oauth')this.oauthProgress=progress;else this.progress=progress;
    await this.persistProgress(mode);
   }
   const result=await N.syncBooks(books,progress,(method,url,body)=>this.request(token,method,url,body),()=>this.persistProgress(mode),cover=>this.uploadCover(token,cover));
   this.lastSyncedAt=new Date().toISOString();this.config.lastSyncedAt=this.lastSyncedAt;
   await this.persistConfig();return {...result,mode};
  }catch(e){this.lastError=e.message||'同步失敗';throw e;}
  finally{this.busy=false;}
 }

}
module.exports={NotionService};
