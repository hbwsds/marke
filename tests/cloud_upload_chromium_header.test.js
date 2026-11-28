'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {CloudBackupService}=require('../cloud_backup_service');

const SAMPLE=JSON.stringify({
  schema_version:'0.12',source:{application:'Märke'},exported_at:'2026-11-17T00:00:00.000Z',
  workspace:{collections:[],authorImages:{}},books:[{id:'b-test',title:'Test book',author:'Author',entries:[{id:'e1',type:'highlight',text:'Test content'}]}]
});
const secret='GOCSPX-example-desktop-client-secret';
const account={clientId:'123456789012-abcdef012345abcdef.apps.googleusercontent.com',clientSecret:secret,refreshToken:'fake-refresh'};
const okJson=value=>new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
function createService(fetchImpl){
 const service=new CloudBackupService({app:{getPath:()=>'/tmp/nonexistent-test'},safeStorage:{},shell:{},fetchImpl});
 service.connections.google={...account};
 return service;
}

test('Google resumable upload does not set Chromium-forbidden Content-Length',async()=>{
 let requests=0,uploadedText='';
 const cloud=createService(async (url,options={})=>{
  requests++;
  assert.equal(Object.keys(options.headers||{}).some(key=>key.toLowerCase()==='content-length'),false,'Electron net.fetch rejects app-provided Content-Length');
  if(url==='https://oauth2.googleapis.com/token')return okJson({access_token:'fake-access'});
  if(url.includes('uploadType=resumable')&&!url.includes('upload_id=')){
   assert.equal(options.method,'POST');
   assert.equal(options.headers['X-Upload-Content-Length'],String(Buffer.byteLength(SAMPLE)));
   assert.deepEqual(JSON.parse(options.body).parents,['appDataFolder']);
   return new Response('',{status:200,headers:{location:'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=upload-demo'}});
  }
  if(url.includes('upload_id=upload-demo')){
   assert.equal(options.method,'PUT');
   assert.equal(options.headers['Content-Type'],'application/json');
   uploadedText=Buffer.from(options.body).toString('utf8');
   return okJson({id:'google-file-id'});
  }
  throw Error('Unexpected mock URL');
 });
 const result=await cloud.upload('google',SAMPLE);
 assert.equal(result.books,1);
 assert.equal(uploadedText,SAMPLE);
 assert.equal(requests,3);
});

test('Google upload failure identifies content stage without exposing access tokens',async()=>{
 const cloud=createService(async (url,options={})=>{
  if(url==='https://oauth2.googleapis.com/token')return okJson({access_token:'fake-access'});
  if(url.includes('uploadType=resumable')&&!url.includes('upload_id=')){
   return new Response('',{status:200,headers:{location:'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=upload-demo'}});
  }
  if(url.includes('upload_id=upload-demo'))throw Error('net::ERR_INVALID_ARGUMENT');
  throw Error('Unexpected mock URL');
 });
 await assert.rejects(cloud.upload('google',SAMPLE),/Google Drive 傳送備份內容失敗：net::ERR_INVALID_ARGUMENT/);
 assert.doesNotMatch(cloud.status().lastError,/fake-access|GOCSPX/);
});
