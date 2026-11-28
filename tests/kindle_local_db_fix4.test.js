'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const preview=require('../lab_mobi_bridge').previewLocalKindleScan;
const {parseKindleSqliteFile}=require('../kindle_sqlite_mtp');
const read=relative=>fs.readFileSync(path.join(__dirname,'..',relative),'utf8');

test('FIX4: Import preferences expose a local KSDK file picker and use existing safe IPC',()=>{
 const r=read('renderer.js'),h=read('index.html'),main=read('main.js'),p=read('preload.js');
 assert.match(r,/preferencesRow\(card,'本機 Kindle 資料庫副本'/);
 assert.match(r,/importKindleSqliteFromFile/);
 assert.match(r,/previewLocalKindleScan\(file\.books\)/);
 assert.match(h,/0\.17\.3 · TEST FIX4/);
 assert.match(h,/id="kindle-import-sqlite"/);
 assert.match(main,/ipcMain\.handle\('kindle:import-sqlite-file'/);
 assert.match(p,/importSqliteFile:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('kindle:import-sqlite-file'\)/);
});
test('FIX4: empty, KFX/notes-only, and authorless books are excluded from eligibility',()=>{
 const result=preview([
  {title:'',author:'',entries:[{type:'note',text:'personal note'}],totals:{highlights:2,notes:1}},
  {title:'Store KFX',author:'Writer',entries:[{type:'note',text:'KFX local note'}],totals:{highlights:1,notes:1}},
  {title:'Sideloaded MOBI',author:'Writer',entries:[{type:'highlight',text:'完整的測試書摘'},{type:'note',text:'note'}],totals:{highlights:1,notes:1}},
  {title:'No recovered text',author:'Writer',entries:[{type:'highlight',text:''}],totals:{highlights:1,notes:0}}
 ]);
 assert.deepEqual(result,{books:4,highlights:5,notes:3,eligibleBooks:1,eligibleHighlights:1,eligibleNotes:1,skippedBooks:3});
});
test('FIX4: no matching MOBI -> recovered quotation count zero, no eligible shelf insert',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-fix4-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const dbPath=path.join(dir,'ksdk_annotation_v1.db');
 const db=new DatabaseSync(dbPath);
 try{
  db.exec('CREATE TABLE nonsyncable_annotations(annotation_id TEXT,serialized_payload TEXT)');
  db.exec('CREATE TABLE local_edit(annotation_id TEXT,action INTEGER,serialized_payload TEXT)');
  const payload={type:'NOTE',book_data:{asin:'B00TEST2026',guid:'CR!FAKE'},start_position:{shortPosition:10},end_position:{shortPosition:10},json_metadata:{note_text:'A note with no recovered book text'}};
  db.prepare('INSERT INTO nonsyncable_annotations VALUES(?,?)').run('note1',JSON.stringify(payload));
 }finally{db.close();}
 const found=await parseKindleSqliteFile(dbPath,[]);
 assert.equal(found.found,true);
 assert.equal(found.totals.books,1);
 assert.equal(found.totals.recoveredHighlights,0);
 const p=preview(found.books);
 assert.equal(p.eligibleBooks,0);
 assert.equal(p.skippedBooks,1);
});
test('FIX4: local KSDK import never calls write without an explicit confirmation',()=>{
 const r=read('renderer.js');
 const from=r.indexOf('async function importKindleSqliteFromFile(){');
 const to=r.indexOf('let quickSyncToastTimer;',from);
 const body=r.slice(from,to);
 assert.ok(from>0&&to>from);
 assert.ok(body.indexOf('preview.eligibleBooks===0')<body.indexOf('scanConnectedKindle(false,true,file)'));
 assert.ok(body.indexOf('const approved=confirm(')<body.indexOf('scanConnectedKindle(false,true,file)'));
 assert.match(body,/if\(!approved\)/);
 assert.match(body,/showAmazonNotebookFallback/);
});
test('FIX4: official Marke remains isolated and KFX/empty books stay hidden',()=>{
 const m=read('main.js'),r=read('renderer.js');
 assert.match(m,/app\.setPath\('userData', isolatedTestUserData\)/);
 assert.match(m,/app\.setPath\('sessionData', isolatedTestSessionData\)/);
 assert.match(r,/MarkeLabMobiBridge\.isDisplayableKindleScan/);
 assert.match(r,/preview\.eligibleBooks===0/);
});
