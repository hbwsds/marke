'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const mtp=require('../kindle_mtp.js');
test('UTF-8 BOM and book titles survive',()=>{
 const raw=Buffer.from('\uFEFF翻訳はおわらない (野崎歓)');
 assert.match(mtp.decodeClippings(raw),/^翻訳はおわらない/);
});
test('UTF-16LE text survives',()=>{
 const b=Buffer.concat([Buffer.from([255,254]),Buffer.from('書摘','utf16le')]);
 assert.equal(mtp.decodeClippings(b),'書摘');
});
test('extracts structured PowerShell status from final output line',()=>{
 assert.equal(mtp.parseStatus('some warning\n{"status":"file_missing"}').status,'file_missing');
});
test('materializes PowerShell script and successfully reads copied MTP clipping',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'marke-mtp-test-'));
 try{
  const mock=async(exe,args)=>{
   assert.equal(path.basename(args[args.indexOf('-File')+1]),'read-mtp.ps1');
   const destination=args.at(-1);
   const ps=await fs.readFile(args[args.indexOf('-File')+1],'utf8');
   assert.match(ps,/CopyHere/);
   await fs.writeFile(path.join(destination,'My Clippings.txt'),'\uFEFF測試筆記');
   return {stdout:'{"status":"copied","device":"Kindle Paperwhite Signature Edition"}\n'};
  };
  const r=await mtp.scanKindleMtp({exec:mock,tmpRoot:tmp,forceWindows:true});
  assert.equal(r.found,true);assert.match(r.content,/測試筆記/);assert.match(r.drive,/Kindle/);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
test('reports missing clippings separately from missing device',async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'marke-mtp-test-'));
 try{
  const r=await mtp.scanKindleMtp({exec:async()=>({stdout:'{"status":"file_missing"}\n'}),tmpRoot:tmp,forceWindows:true});
  assert.equal(r.found,false);assert.equal(r.mtpStatus,'file_missing');assert.match(r.error,/已識別 Kindle/);
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
