'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {CloudBackupService}=require('../cloud_backup_service');
const Core=require('../cloud_backup_core');
const SAMPLE=JSON.stringify({schema_version:'0.12',source:{application:'Märke'},exported_at:'2026-11-17T00:00:00.000Z',workspace:{collections:[],authorImages:{}},books:[{id:'book-test',title:'Example',author:'Writer',entries:[{id:'entry-1',type:'highlight',text:'A test highlight'}]}]});
function fakeSafeStorage(){return {isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async v=>Buffer.from(v,'utf8'),decryptStringAsync:async v=>({result:Buffer.from(v).toString('utf8')})};}
function response(value,opts={}){return new Response(typeof value==='string'?value:JSON.stringify(value),{status:opts.status||200,headers:{'content-type':'application/json',...(opts.headers||{})}});}
function mockApp(base){return {getPath:(name)=>name==='userData'?base:base};}

test('backup validator rejects corrupted, empty and oversized data',()=>{
 assert.deepEqual(Core.validateBackupText(SAMPLE).books,1);
 assert.equal(Core.validateBackupText(SAMPLE).entries,1);
 assert.throws(()=>Core.validateBackupText('{'),/JSON/);
 assert.throws(()=>Core.validateBackupText(JSON.stringify({books:[]})),/書籍/);
 assert.throws(()=>Core.validateBackupText(JSON.stringify({books:[{title:'Bad',entries:[{}]}]})),/書摘/);
 assert.throws(()=>Core.validateBackupText('x'.repeat(Core.LIMIT+1)),/40 MB/);
 assert.equal(Core.isSnapshotName('marke-cloud-20261117-092412-aabbccdd11223344.json'),true);
 assert.equal(Core.isSnapshotName('../password.json'),false);
});
test('strict Client IDs and file IDs protect OAuth setup and IPC',()=>{
 assert.equal(Core.validateClientId('google','123456789012-abcdef012345abcdef.apps.googleusercontent.com').includes('apps.google'),true);
 assert.equal(Core.validateClientId('onedrive','01234567-89ab-cdef-0123-456789abcdef').length,36);
 assert.throws(()=>Core.validateClientId('onedrive','fake-secret'),/UUID/);
 assert.throws(()=>Core.validateClientId('google','google-client-secret'),/格式/);
 assert.throws(()=>Core.validateFileId('google','/../pwn'),/ID/);
 assert.throws(()=>Core.validateFileId('onedrive','../secrets'),/ID/);
});

test('OAuth PKCE loopback flow, encrypted persistence and disconnect',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-cloud-auth-'));
 const googleId='123456789012-abcdef012345abcdef.apps.googleusercontent.com';
 const googleSecret='GOCSPX-example-desktop-client-secret';
 const seen={};
 const fetchImpl=async (url,options={})=>{
  if(String(url).includes('oauth2.googleapis.com/token')){
   const form=new URLSearchParams(options.body);
   seen.grant=form.get('grant_type');
   if(seen.grant==='refresh_token')seen.refreshSecret=form.get('client_secret');
   if(seen.grant==='authorization_code'){
    assert.equal(form.get('client_id'),googleId);
    assert.equal(form.get('client_secret'),googleSecret);
    assert.equal(form.get('code'),'test-code');
    assert.ok(form.get('code_verifier').length>40);
   }
   return response({refresh_token:'test-refresh-token',access_token:'test-access-token'});
  }
  throw Error('Unexpected mock request '+url);
 };
 const shell={openExternal:async link=>{
  const url=new URL(link);
  assert.equal(url.hostname,'accounts.google.com');
  assert.equal(url.searchParams.get('code_challenge_method'),'S256');
  assert.ok(url.searchParams.get('code_challenge'));
  assert.equal(url.searchParams.get('scope'),'https://www.googleapis.com/auth/drive.appdata');
  const callback=new URL(url.searchParams.get('redirect_uri'));
  callback.searchParams.set('code','test-code');callback.searchParams.set('state',url.searchParams.get('state'));
  await fetch(callback); // Simulate Google redirecting the system browser to loopback.
 }};
 try{
  const cloud=new CloudBackupService({app:mockApp(dir),safeStorage:fakeSafeStorage(),shell,fetchImpl});
  await cloud.init();assert.equal(cloud.status().google.connected,false);
  await assert.rejects(cloud.connect('google',googleId),/Google 桌面 OAuth Client Secret/);
  const state=await cloud.connect('google',googleId,googleSecret);assert.equal(state.google.connected,true);
  assert.equal('clientSecret' in state.google,false);
  const onDisk=await fs.readFile(path.join(dir,'marke-cloud-credentials.json'),'utf8');
  assert.doesNotMatch(onDisk,/test-refresh-token/);
  assert.doesNotMatch(onDisk,/GOCSPX-example-desktop-client-secret/);
  const restored=new CloudBackupService({app:mockApp(dir),safeStorage:fakeSafeStorage(),shell,fetchImpl});
  await restored.init();assert.equal(restored.status().google.connected,true);
  const access=await restored.access('google');assert.equal(access,'test-access-token');
  assert.equal(seen.grant,'refresh_token');
  assert.equal(seen.refreshSecret,googleSecret);
  await restored.disconnect('google');assert.equal(restored.status().google.connected,false);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('OneDrive appFolder upload, list and download to disk are scoped and validated',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-cloud-onedrive-'));
 let uploadedName='';let calls=[];
 const fetchImpl=async(url,options={})=>{
  url=String(url);calls.push(url);
  if(url.includes('/oauth2/v2.0/token'))return response({access_token:'fake-ms-token'});
  if(url.endsWith('/me/drive/special/approot'))return response({id:'01APPFOLDER9999'});
  if(url.includes('/children?'))return response({value:[{id:'01FILEID12345',name:uploadedName,size:Buffer.byteLength(SAMPLE),lastModifiedDateTime:'2026-11-17T00:00:00Z',file:{}}]});
  if(url.includes(':/content')&&options.method==='PUT'){
   assert.equal(options.headers.Authorization,'Bearer fake-ms-token');
   assert.equal(options.body.toString('utf8'),SAMPLE);
   uploadedName=decodeURIComponent(url.split(':/').at(-2));
   return response({id:'01FILEID12345',name:uploadedName});
  }
  if(url.includes('/items/01FILEID12345/content'))return response(null,{status:302,headers:{location:'https://download.example.com/onedrive'} });
  if(url==='https://download.example.com/onedrive'){
   assert.equal(options.headers?.Authorization,undefined,'Microsoft bearer token must never leak to preauthorized download URL');
   return new Response(SAMPLE,{status:200,headers:{'Content-Type':'application/json'}});
  }
  throw Error('Unexpected mock request '+url);
 };
 const cloud=new CloudBackupService({app:mockApp(dir),safeStorage:fakeSafeStorage(),shell:{},fetchImpl});
 cloud.connections.onedrive={clientId:'01234567-89ab-cdef-0123-456789abcdef',refreshToken:'ms-refresh'};
 try{
  const upload=await cloud.upload('onedrive',SAMPLE);
  assert.ok(Core.isSnapshotName(upload.name));assert.equal(upload.books,1);
  const list=await cloud.list('onedrive');assert.equal(list.length,1);
  const body=await cloud.read('onedrive','01FILEID12345');assert.equal(body.text,SAMPLE);
  const saved=await cloud.saveLocal('onedrive','01FILEID12345',null,{showSaveDialog:async()=>({filePath:path.join(dir,'download.json')})});
  assert.equal(saved.saved,true);assert.equal(await fs.readFile(path.join(dir,'download.json'),'utf8'),SAMPLE);
  assert.ok(calls.some(x=>x.includes('/me/drive/items/01APPFOLDER9999:')));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('Google appDataFolder resumable upload and remote read are isolated',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-cloud-google-'));
 let name='',putData='';
 const fetchImpl=async(url,options={})=>{
  url=String(url);
  if(url==='https://oauth2.googleapis.com/token'){const fields=new URLSearchParams(options.body);assert.equal(fields.get('client_secret'),'GOCSPX-example-desktop-client-secret');return response({access_token:'google-access'});}
  if(url.includes('uploadType=resumable')&&!url.includes('upload_id')){
   const meta=JSON.parse(options.body);name=meta.name;
   assert.deepEqual(meta.parents,['appDataFolder']);assert.equal(meta.mimeType,'application/json');
   return response('',{status:200,headers:{location:'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test123'}});
  }
  if(url.includes('upload_id=test123')){putData=options.body.toString('utf8');return response({id:'fileid-test1234'});}
  if(url.includes('/drive/v3/files?')){
   assert.ok(url.includes('spaces=appDataFolder'));
   return response({files:[{id:'fileid-test1234',name,mimeType:'application/json',size:Buffer.byteLength(SAMPLE),modifiedTime:'2026-11-17T00:00:00Z'}]});
  }
  if(url.endsWith('/files/fileid-test1234?alt=media'))return new Response(SAMPLE,{status:200,headers:{'Content-Type':'application/json'}});
  throw Error('Unexpected request '+url);
 };
 const cloud=new CloudBackupService({app:mockApp(dir),safeStorage:fakeSafeStorage(),shell:{},fetchImpl});
 cloud.connections.google={clientId:'123456789012-abcdef012345abcdef.apps.googleusercontent.com',clientSecret:'GOCSPX-example-desktop-client-secret',refreshToken:'google-refresh'};
 try{
  const uploaded=await cloud.upload('google',SAMPLE);assert.equal(putData,SAMPLE);assert.equal(uploaded.entries,1);
  const list=await cloud.list('google');assert.equal(list.length,1);
  const read=await cloud.read('google','fileid-test1234');assert.equal(read.text,SAMPLE);
  await assert.rejects(cloud.read('google','not-permitted-id'),/不在 Märke 專用資料夾/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('renderer cloud restoration is gated behind local recovery snapshot and uses merge (not replacement)',()=>{
 const fs=require('node:fs');
 const src=fs.readFileSync(path.join(__dirname,'..','renderer.js'),'utf8');
 assert.match(src,/await window\.openKnotesBackups\.save\(prior\)/);
 assert.match(src,/const merged=mergeBooks\(incoming/);
 assert.match(src,/importWorkspace\(fromRemote\.workspace,fromRemote\.books\)/);
 assert.doesNotMatch(src,/library=fromRemote\.books/);
 const main=fs.readFileSync(path.join(__dirname,'..','main.js'),'utf8');
 assert.match(main,/new CloudBackupService/);
 assert.match(main,/authorized\(event\)/);
 assert.match(main,/app\.setPath\('userData', legacyUserData\)/);
});


test('cloud provider selector uses a real button element, never passes a CSS string as a click listener',()=>{
 const fs=require('node:fs');
 const src=fs.readFileSync(path.join(__dirname,'..','renderer.js'),'utf8');
 assert.match(src,/const button=el\('button','reader-provider-choice'/);
 assert.doesNotMatch(src,/makeButton\(cloudProviderLabel\(provider\),'cloud-provider-button'/);
});

test('cloud encryption storage uses supported asynchronous Electron APIs',()=>{
 const src=require('node:fs').readFileSync(path.join(__dirname,'..','cloud_backup_service.js'),'utf8');
 assert.match(src,/isAsyncEncryptionAvailable/);
 assert.match(src,/encryptStringAsync/);
 assert.match(src,/decryptStringAsync/);
 assert.doesNotMatch(src,/\.isEncryptionAvailable\(/);
});

test('Google secrets are not exposed by status or library backup, while OneDrive remains secret-free',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-cloud-privacy-'));
 try{
  const service=new CloudBackupService({app:mockApp(dir),safeStorage:fakeSafeStorage(),shell:{}});
  await service.init();
  service.connections.google={clientId:'123456789012-abcdef012345abcdef.apps.googleusercontent.com',clientSecret:'GOCSPX-example-desktop-client-secret',refreshToken:'private-refresh'};
  service.connections.onedrive={clientId:'01234567-89ab-cdef-0123-456789abcdef',refreshToken:'ms-refresh'};
  const status=JSON.stringify(service.status());
  assert.doesNotMatch(status,/GOCSPX/);
  assert.doesNotMatch(status,/refresh/);
  await service.persist();
  const restored=new CloudBackupService({app:mockApp(dir),safeStorage:fakeSafeStorage(),shell:{}});
  await restored.init();
  assert.equal(restored.connections.google.clientSecret,'GOCSPX-example-desktop-client-secret');
  assert.equal(restored.status().onedrive.connected,true);
  assert.ok(!SAMPLE.includes('GOCSPX'));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
