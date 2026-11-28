'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {getMobi}=require('../kindle_sqlite');
const {createReport,compareSources,diagnoseSource,summarize}=require('../kindle_mobi_diagnostics');
const {scanKindleSqliteMtp}=require('../kindle_sqlite_mtp');
const source=x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8');
function makeMobi(filename,body,asin='ASIN_101'){
 const text=Buffer.from(body,'utf8');
 const header=Buffer.alloc(94);
 header.write('BOOKMOBI',60,'ascii');header.writeUInt16BE(2,76);header.writeUInt32BE(94,78);header.writeUInt32BE(394,86);
 const first=Buffer.alloc(300);
 first.writeUInt16BE(1,0);first.writeUInt32BE(text.length,4);first.writeUInt16BE(1,8);first.writeUInt16BE(4096,10);
 first.write('MOBI',16,'ascii');first.writeUInt32BE(72,20);first.writeUInt32BE(65001,28);
 let at=100;first.write('EXTH',88,'ascii');first.writeUInt32BE(3,96);
 for(const [id,value] of [[503,'Book A'],[100,'Author A'],[113,asin]]){
  const buf=Buffer.from(value,'utf8');first.writeUInt32BE(id,at);first.writeUInt32BE(buf.length+8,at+4);buf.copy(first,at+8);at+=8+buf.length;
 }
 fs.writeFileSync(filename,Buffer.concat([header,first,text]));
}
const groups=[{asin:'ASIN_101',guid:'Book A',records:[
 {id:'kindle.highlight-1',type:'highlight',start:0,end:15},
 {id:'kindle.highlight-2',type:'highlight',start:35,end:48},
 {id:'kindle.note-3',type:'note',text:'Private message should never appear in diagnostics',start:48,end:48}
]}];
test('RC3: full, valid MOBI text recovers two citations with same metadata',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-mobi-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const a=path.join(dir,'long.mobi');
 makeMobi(a,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890');
 const book=getMobi(a);assert.equal(book.asin,'ASIN_101');assert.equal(book.author,'Author A');
 const diag=diagnoseSource(groups,[a]);assert.equal(diag.totalHighlights,2);assert.equal(diag.totalRecovered,2);
});
test('RC3: detects lost quotes with same KSDK even when different source MOBIs are valid',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-compare-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const auto=path.join(dir,'auto.mobi'),manual=path.join(dir,'manual.mobi');
 makeMobi(auto,'abcdefghijklmnopqrstuvwxyzABCDE');
 makeMobi(manual,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890');
 const report=createReport(groups,[auto],[manual],'0'.repeat(64));
 assert.equal(report.mtp.totalRecovered,1);assert.equal(report.manual.totalRecovered,2);
 assert.equal(report.compare.missingInMtp.length,1);
 assert.equal(report.compare.missingInMtp[0].automatic,'position_out_of_range');
 assert.equal(report.compare.fileParity[0].sameBytes,false);
 assert.equal(report.compare.identicalRecovered,false);
 assert.match(summarize(report),/僅手動成功：1 條/);
 assert.ok(!JSON.stringify(report).includes('Private message'));
 assert.ok(!JSON.stringify(report).includes('abcdefghijklmnop'));
});
test('RC3: SHA-256 exact equality is reported for copies of same MOBI',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-match-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const sourceFile=path.join(dir,'original.mobi'),copy=path.join(dir,'copy.mobi');
 makeMobi(sourceFile,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890');
 fs.copyFileSync(sourceFile,copy);
 const compare=createReport(groups,[copy],[sourceFile],'a'.repeat(64)).compare;
 assert.equal(compare.identicalRecovered,true);assert.equal(compare.fileParity[0].sameBytes,true);
 assert.equal(compare.mtpRecovered,2);assert.equal(compare.manualRecovered,2);
});
test('RC3: reject structurally incomplete MOBI even if header and first record exist',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-truncated-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const src=path.join(dir,'bad.mobi');makeMobi(src,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890');
 fs.truncateSync(src,fs.statSync(src).size-20);
 assert.equal(getMobi(src),null);
 assert.equal(diagnoseSource(groups,[src]).files[0].valid,false);
});
test('RC3: report differentiates unmatched ASIN, invalid locations and unreadable files',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-errors-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const wrong=path.join(dir,'wrong.mobi'),invalid=path.join(dir,'invalid.mobi');
 makeMobi(wrong,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890','OTHER_ASIN');
 fs.writeFileSync(invalid,Buffer.alloc(160));
 const d=diagnoseSource(groups,[wrong,invalid]);
 assert.equal(d.totalRecovered,0);assert.equal(d.books[0].entries[0].status,'no_matching_mobi');
 assert.equal(d.files[1].valid,false);
});
test('RC3: same-database MTP scan can return parity report and cleans only temporary PC copies',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rc3-scan-'));t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const original=path.join(temp,'reference.mobi');makeMobi(original,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890');
 const fakeExec=require('./helpers/fake_kindle_mtp').fakeKindle({device:'Kindle MTP',books:[{rel:'device.mobi',source:original}]});
 const res=await scanKindleSqliteMtp({forceWindows:true,exec:fakeExec,tmpRoot:temp,
  parser:()=>groups,diagnosticReferenceFiles:[original]});
 assert.equal(res.found,true);assert.equal(res.diagnosticReport.sameKsdkDatabase,true);
 assert.equal(res.diagnosticReport.compare.manualRecovered,2);
 assert.equal(res.diagnosticReport.compare.mtpRecovered,2);
 assert.equal(res.diagnosticReport.compare.fileParity[0].sameBytes,true);
 assert.equal(fs.readdirSync(temp).length,1); // user-selected reference remains untouched
 assert.equal(fs.existsSync(original),true);
});
test('RC3: exposed diagnostic UI is dedicated and never calls the import write method',()=>{
 const main=source('main.js'),preload=source('preload.js'),ui=source('renderer.js');
 assert.match(main,/kindle:diagnose-mtp-mobi/);assert.match(main,/kindle:save-mtp-mobi-report/);
 assert.match(preload,/diagnoseMobi: \(\) => ipcRenderer\.invoke\('kindle:diagnose-mtp-mobi'\)/);
 assert.match(ui,/比較 MTP 與手動 MOBI（唯讀）/);
 const body=ui.slice(ui.indexOf('async function diagnoseMtpMobi(){'),ui.indexOf('async function scanConnectedKindle(){'));
 assert.ok(!body.includes('MarkeLabMobiBridge.apply'));assert.ok(!body.includes('await save()'));
});
test('RC3: MTP unknown-size copying requires longer stability window before admitting file',()=>{
 const ps=source('kindle_sqlite_mtp_read.ps1');
 assert.match(ps,/\$requiredStable=25/);assert.match(ps,/if\(\$expected -gt \$MaxBytes\)/);
 assert.match(ps,/HasMobiHeader \$target/);
});
