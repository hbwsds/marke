'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),fsp=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {prepare,reviewedSubset}=require('../kindle_rc_safety');
const {scanKindleSqliteMtp}=require('../kindle_sqlite_mtp');
const bridge=require('../lab_mobi_bridge');
const U=require('../library_utils');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
function input(){return [
 {title:'B0FAKE0001',author:'',asin:'B0FAKE0001',entries:[{type:'note',text:'store note'}],totals:{highlights:1,notes:1}},
 {title:'Only Notes',author:'Writer',asin:'B0NOTES001',entries:[{type:'note',text:'some note',sourceKey:'kindle-sqlite:B0NOTES001:n:note'}]},
 {title:'My MOBI',author:'An Author',asin:'ASIN_123',entries:[
  {type:'highlight',text:'This is a verified highlight.',sourceKey:'kindle-sqlite:ASIN_123:h-1:highlight',location:'#100-150'},
  {type:'highlight',text:'A second independent quote.',sourceKey:'kindle-sqlite:ASIN_123:h-2:highlight',location:'#200-250'},
  {type:'note',text:'Linked note',sourceKey:'kindle-sqlite:ASIN_123:n-1:note',parentHighlightKey:'kindle-sqlite:ASIN_123:h-1:highlight'},
  {type:'note',text:'Orphan note',sourceKey:'kindle-sqlite:ASIN_123:n-orphan:note',parentHighlightKey:'kindle-sqlite:ASIN_123:nope:highlight'},
  {type:'highlight',text:'Untrusted book ID quote',sourceKey:'kindle-sqlite:OTHER:h-3:highlight',location:'#300-350'}
 ]},
 {title:'Authorless MOBI',author:'',asin:'ASIN_456',entries:[{type:'highlight',text:'Text',sourceKey:'kindle-sqlite:ASIN_456:1:highlight'}]}
]}
test('RC1: candidate filter excludes orphan notes, KFX/notebook-only and authorless books',()=>{
 const p=prepare(input());
 assert.equal(p.totalBooks,4);assert.equal(p.eligibleBooks,1);assert.equal(p.skippedBooks,3);
 assert.equal(p.eligibleHighlights,2);assert.equal(p.eligibleNotes,1);
 assert.equal(p.eligible[0].entries.length,3);assert.equal('tooMany' in p,false);
});
test('RC1: notes only follow individually reviewed parent highlight',()=>{
 const b=prepare(input()).eligible[0];
 const one=reviewedSubset(b,['kindle-sqlite:ASIN_123:h-1:highlight']);
 assert.deepEqual(one.entries.map(x=>x.type),['highlight','note']);
 assert.equal(one.entries[1].text,'Linked note');
 const two=reviewedSubset(b,['kindle-sqlite:ASIN_123:h-2:highlight']);
 assert.equal(two.entries.length,1);
 assert.equal(reviewedSubset(b,[]),null);
});
test('large Kindle scans are offered in full: no 80-item cap, nothing silently truncated',()=>{
 const candidate=input()[2];
 candidate.entries=[];
 for(let i=0;i<1200;i++)candidate.entries.push({type:'highlight',text:'Quote '+i,sourceKey:`kindle-sqlite:ASIN_123:h-${i}:highlight`});
 const p=prepare([candidate]);
 assert.equal(p.eligibleHighlights,1200);
 assert.equal(p.eligible[0].entries.length,1200);
 assert.equal(bridge.reviewItems([],p.eligible,U).selectable,1200);
});
test('write path: one preview list, one confirmation, prewrite backup before apply',()=>{
 const r=read('renderer.js');
 const body=r.slice(r.indexOf('async function preflightKindleRc('),r.indexOf('async function importKindleSqliteFromFile()'));
 for(const needle of ['openKindleImportPreview({review,summary})','MarkeKindleRCSafety.reviewedSubset','MarkeLabMobiBridge.reviewItems','MarkeLabMobiBridge.plan','MarkeLabMobiBridge.apply','await window.openKnotesBackups.save(JSON.stringify(makePayload()))','if(!backed?.ok)','const saved=await save()'])
  assert.ok(r.includes(needle),needle);
 assert.ok(body.indexOf('openKindleImportPreview(')<body.indexOf('MarkeLabMobiBridge.apply'));
 assert.ok(body.indexOf('await window.openKnotesBackups.save')<body.indexOf('MarkeLabMobiBridge.apply'));
 // The old per-highlight confirm() loop, its 1300-character skip and the 80-item cap are gone.
 assert.doesNotMatch(r,/reviewedKindleBooks|人工核對 Kindle 畫線|prepared\.tooMany|quote\.text\.length>1300/);
 assert.doesNotMatch(body,/confirm\(/);
});
test('RC1: direct USB click is preview-only by default; background Kindle sync is disabled',()=>{
 const r=read('renderer.js'),h=read('index.html');
 assert.match(r,/const found=await window\.openKnotesKindle\.scan\(\)/);
 assert.match(r,/return await preflightKindleRc\(found,'已連接 Kindle USB／MTP'\)/);
 assert.match(r,/\$\('kindle-scan'\)\.addEventListener\('click',\(\)=>quickSyncKindle\(\)\)/);
 assert.match(r,/\$\('kindle-auto'\)\.disabled=true/);
 assert.doesNotMatch(r,/setInterval\(\(\)=>\{if\(\$\('kindle-auto'\)\.checked\)/);
 assert.match(h,/id="kindle-auto" disabled/);
});
test('release: official profile, version and resource routing',()=>{
 const m=read('main.js'),h=read('index.html');
 assert.match(m,/app\.setPath\('userData', legacyUserData\)/);
 assert.doesNotMatch(m,/app\.setPath\('sessionData'/);
 assert.match(m,/kindle_rc_safety\.js/);assert.match(h,/kindle_rc_safety\.js/);
 assert.match(h,/Märke · 書痕 v0\.18\.0/);
 assert.equal(require('../package.json').version,'0.18.0');
});
test('RC1: conflict planning never overwrites an edited note, even if Kindle differs',()=>{
 const b=prepare(input()).eligible[0];
 const sample={id:'existing',title:b.title,author:b.author,asin:b.asin,entries:[
  {type:'highlight',text:b.entries[0].text,sourceKey:b.entries[0].sourceKey},
  {type:'note',text:'My local edit',edited:true,sourceKey:b.entries.find(x=>x.type==='note').sourceKey}
 ]};
 const result=bridge.plan([sample],[b],U);
 assert.equal(result.protectedNotes,1);
 assert.equal(result.noteConflict,0);
});
test('RC1: simulated Windows MTP read is read-only and produces parseable preview',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rc1-mtp-test-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const exec=require('./helpers/fake_kindle_mtp').fakeKindle({device:'Kindle Fake MTP',books:[]});
 const result=await scanKindleSqliteMtp({forceWindows:true,exec,tmpRoot:temp,
   parser:()=>[{asin:'ASIN_123',guid:'TestBook',records:[]}],
   converter:()=>input().slice(2,3).map(b=>({...b,totals:{highlights:2,notes:2,recoveredHighlights:2}}))});
 assert.equal(result.found,true);assert.match(result.drive,/MTP:Kindle Fake MTP/);
 const p=prepare(result.books);assert.equal(p.eligibleBooks,1);
 // The MTP bridge cleans up only the *temporary PC copy*, never the device.
 assert.equal(fs.readdirSync(temp).length,0);
});
