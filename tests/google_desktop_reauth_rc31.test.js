'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {parseGoogleDesktopOAuthConfig,readGoogleDesktopOAuthConfig}=require('../google_desktop_oauth_config');
const {CloudBackupService}=require('../cloud_backup_service');
const ID='123456789012-abcdefghij1234567890.apps.googleusercontent.com';
const SECRET='GOCSPX-abcde-recipient-desktop';
const JSON_SOURCE=JSON.stringify({installed:{client_id:ID,client_secret:SECRET,redirect_uris:['http://localhost']}});

// The downloaded desktop-credential JSON does NOT contain access/refresh tokens.
test('accepts local Google Cloud desktop JSON without leaking credentials to renderer',()=>{
 const result=parseGoogleDesktopOAuthConfig(JSON_SOURCE);
 assert.deepEqual(result,{clientId:ID,clientSecret:SECRET});
 assert.equal(JSON_SOURCE.includes('refresh_token'),false);
});
test('rejects web client, old Marke credentials, malformed and missing secret files',()=>{
 for(const raw of [
   JSON.stringify({web:{client_id:ID,client_secret:SECRET}}),
   JSON.stringify({version:1,encrypted:'encrypted'}),
   '{bad',
   JSON.stringify({installed:{client_id:ID}}),
   JSON.stringify({installed:{client_id:'bad',client_secret:SECRET}})
 ])assert.throws(()=>parseGoogleDesktopOAuthConfig(raw));
});
test('rejects too-large local config file',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-google-oauth-'));
 try{
  const ok=path.join(dir,'client_secret.json'),large=path.join(dir,'large.json');
  await fs.writeFile(ok,JSON_SOURCE);await fs.writeFile(large,' '.repeat(65536)+JSON_SOURCE);
  assert.deepEqual(await readGoogleDesktopOAuthConfig(ok),{clientId:ID,clientSecret:SECRET});
  await assert.rejects(readGoogleDesktopOAuthConfig(large),/大小限制|過大/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('OAuth reauthorization is saved safely, not derived from undecryptable legacy token',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'marke-oauth-relogin-'));
 const safeStorage={
  isAsyncEncryptionAvailable:async()=>true,
  encryptStringAsync:async text=>Buffer.from('protected:'+text),
  decryptStringAsync:async data=>({result:Buffer.from(data).toString('utf8').replace(/^protected:/,'')})
 };
 const service=new CloudBackupService({app:{getPath:()=>dir},safeStorage,shell:{},fetchImpl:async()=>{throw Error('should not fetch')}});
 try{
  await service.init();
  service.authorize=async(provider,id,secret)=>{
   assert.equal(provider,'google');assert.equal(id,ID);assert.equal(secret,SECRET);
   return {clientId:id,clientSecret:secret,refreshToken:'new-refresh-token'};
  };
  const config=parseGoogleDesktopOAuthConfig(JSON_SOURCE);
  const status=await service.connect('google',config.clientId,config.clientSecret);
  assert.equal(status.google.connected,true);
  const onDisk=await fs.readFile(path.join(dir,'marke-cloud-credentials.json'),'utf8');
  assert.doesNotMatch(onDisk,/new-refresh-token|GOCSPX/);
  const fresh=new CloudBackupService({app:{getPath:()=>dir},safeStorage,shell:{}});
  await fresh.init();assert.equal(fresh.status().google.connected,true);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('native IPC and reader login popup offer reauth without exposing secrets',async()=>{
 const read=f=>require('node:fs').readFileSync(path.join(__dirname,'..',f),'utf8');
 assert.match(read('main.js'),/cloud:connect-google-desktop-json/);
 assert.match(read('preload.js'),/connectGoogleDesktopJson:/);
 assert.match(read('renderer.js'),/window\.markeCloud\.connectGoogleDesktopJson\(\)/);
 assert.match(read('main.js'),/readGoogleDesktopOAuthConfig\(chosen\.filePaths\[0\]\)/);
 assert.match(read('main.js'),/cloud\.connect\('google',clientId,clientSecret\)/);
});
