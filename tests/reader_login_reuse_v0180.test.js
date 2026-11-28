'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {CloudBackupService}=require('../cloud_backup_service');
const GOOGLE_ID='123456789012-abcdef012345abcdef.apps.googleusercontent.com';
const GOOGLE_SECRET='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-secret';
const MS_ID='01234567-89ab-cdef-0123-456789abcdef';
const safeStorage={isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async text=>Buffer.from(text,'utf8'),decryptStringAsync:async blob=>({result:Buffer.from(blob).toString('utf8')})};
const mockApp=dir=>({getPath:()=>dir});
async function writeLegacy(dir,account){
 const file=path.join(dir,'marke-cloud-credentials.json');
 const encrypted=Buffer.from(JSON.stringify(account)).toString('base64');
 await fs.writeFile(file,JSON.stringify({version:1,encrypted}));return file;
}
test('reuses Google authorization from explicitly selected encrypted file without copying books or exposing secrets',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-rc-reuse-'));
 const legacy=path.join(dir,'old');const fresh=path.join(dir,'new');await fs.mkdir(legacy);await fs.mkdir(fresh);
 const file=await writeLegacy(legacy,{google:{clientId:GOOGLE_ID,clientSecret:GOOGLE_SECRET,refreshToken:'refresh-legacy'},onedrive:null});
 const untouched=await fs.readFile(file,'utf8');let observed=null;
 const fetchImpl=async(url,options)=>{
   assert.equal(url,'https://oauth2.googleapis.com/token');
   observed=new URLSearchParams(options.body);
   return new Response(JSON.stringify({access_token:'valid-token'}),{status:200});
 };
 const service=new CloudBackupService({app:mockApp(fresh),safeStorage,shell:{},fetchImpl});
 try{
   await service.init();assert.equal(service.status().google.connected,false);
   const result=await service.reuseExistingConnection('google',file);
   assert.equal(result.google.connected,true);assert.equal(result.onedrive.connected,false);
   assert.equal(observed.get('refresh_token'),'refresh-legacy');
   assert.equal(observed.get('client_secret'),GOOGLE_SECRET);
   assert.equal('clientSecret' in result.google,false);
   const newFile=await fs.readFile(path.join(fresh,'marke-cloud-credentials.json'),'utf8');
   assert.doesNotMatch(newFile,/refresh-legacy|GOCSPX/);
   assert.equal(await fs.readFile(file,'utf8'),untouched);
   const reloaded=new CloudBackupService({app:mockApp(fresh),safeStorage,shell:{},fetchImpl});
   await reloaded.init();assert.equal(reloaded.status().google.connected,true);
   await assert.rejects(service.reuseExistingConnection('google',file),/已連接/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('supports OneDrive migration and rejects revoked tokens without modifying current profile',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-reuse-ms-'));
 const legacy=path.join(dir,'legacy');const fresh=path.join(dir,'fresh');await fs.mkdir(legacy);await fs.mkdir(fresh);
 const file=await writeLegacy(legacy,{google:null,onedrive:{clientId:MS_ID,refreshToken:'ms-old'}});
 let rejectIt=true;
 const fetchImpl=async(url,options)=>{
   assert.match(url,/login\.microsoftonline\.com/);
   const fields=new URLSearchParams(options.body);assert.equal(fields.get('client_id'),MS_ID);
   return new Response(JSON.stringify(rejectIt?{error:'invalid_grant'}:{access_token:'valid-access'}),{status:rejectIt?400:200});
 };
 const service=new CloudBackupService({app:mockApp(fresh),safeStorage,shell:{},fetchImpl});
 try{
   await service.init();
   await assert.rejects(service.reuseExistingConnection('onedrive',file),/雲端服務回應 400/);
   assert.equal(service.status().onedrive.connected,false);
   await assert.rejects(fs.stat(path.join(fresh,'marke-cloud-credentials.json')),{code:'ENOENT'});
   rejectIt=false;
   const result=await service.reuseExistingConnection('onedrive',file);
   assert.equal(result.onedrive.connected,true);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('rejects wrong files, invalid base64 and missing target provider',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-reuse-guard-'));
 const service=new CloudBackupService({app:mockApp(dir),safeStorage,shell:{},fetchImpl:async()=>{throw Error('unexpected')}});
 try{
   await service.init();
   await assert.rejects(service.reuseExistingConnection('google','/tmp/book.json'),/marke-cloud-credentials/);
   const file=path.join(dir,'marke-cloud-credentials.json');
   await fs.writeFile(file,JSON.stringify({version:1,encrypted:'@@@'}));
   await assert.rejects(service.reuseExistingConnection('google',file),/支援的 Marke/);
   await writeLegacy(dir,{google:null,onedrive:{clientId:MS_ID,refreshToken:'ms'}});
   await assert.rejects(service.reuseExistingConnection('google',file),/沒有這個平台/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('reader login modal and transient success banners are wired; no credentials reach renderer',async()=>{
 const fsSync=require('node:fs');
 const read=f=>fsSync.readFileSync(path.join(__dirname,'..',f),'utf8');
 const renderer=read('renderer.js'),main=read('main.js'),preload=read('preload.js');
 assert.match(renderer,/function showReaderCloudLogin\(provider\)/);
 assert.match(renderer,/reader-login-overlay/);
 assert.match(renderer,/window\.markeCloud\.reuseExisting\(provider\)/);
 assert.match(renderer,/function setStatus\(msg,isError=false,autoDismissMs=isError\?0:5500\)/);
 assert.match(renderer,/Math\.min\(autoDismissMs,6500\)/);
 assert.match(main,/cloud\.reuseExistingConnection\(provider,selected\)/);
 assert.match(preload,/reuseExisting: provider => ipcRenderer\.invoke\('cloud:reuse-existing', provider\)/);
 assert.match(renderer,/JSON 尚未端對端加密/);
});
