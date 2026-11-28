'use strict';
// AZW3 (KF8) highlights: the Kindle counts positions in the reassembled text
// (fragments inserted back into their chapter skeletons). The fixtures are small
// Calibre-made books with invented text; their reassembled text was checked byte for
// byte against Calibre's own reconstruction when these tests were written.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const crypto=require('node:crypto');
const {getMobi,extractMobiHighlight}=require('../kindle_sqlite');
const fixture=name=>path.join(__dirname,'fixtures',name);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex').slice(0,16);
const QUOTE='木頭會記得每一次的錘打，就像人會記得每一句話';

test('AZW3: text is rebuilt in reading order, so a highlight comes out whole',()=>{
 const book=getMobi(fixture('kf8-sample.azw3'));
 assert.equal(book.format,'azw3');
 assert.equal(book.title,'測試之書');
 assert.equal(sha(book.bytes),'83cceaca327a7ca8');
 // Position 704 is where the Kindle places this sentence; the stored order has it 16 bytes later.
 const start=704,end=start+Buffer.byteLength(QUOTE);
 assert.equal(extractMobiHighlight(book,start,end),QUOTE);
});

test('combined MOBI+AZW3 file: the AZW3 half is used, as on newer Kindles',()=>{
 const book=getMobi(fixture('kf8-sample-combined.mobi'));
 assert.equal(book.format,'azw3');
 assert.equal(sha(book.bytes),'c2968e1d1da3f5f5');
 assert.equal(extractMobiHighlight(book,704,704+Buffer.byteLength(QUOTE)),QUOTE);
});

test('old-style MOBI is read exactly as before',()=>{
 const book=getMobi(fixture('mobi6-sample.mobi'));
 assert.equal(book.format,'mobi');
 assert.equal(sha(book.bytes),'3a5b9e248f1364f2');
 assert.equal(extractMobiHighlight(book,338,338+Buffer.byteLength(QUOTE)),QUOTE);
});

test('an AZW3 whose chapter tables are damaged is refused instead of returning shifted quotes',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-azw3-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const data=Buffer.from(fs.readFileSync(fixture('kf8-sample.azw3')));
 const first=data.readUInt32BE(78);
 const skelIdx=data.readUInt32BE(first+0xFC);
 const skelRecord=data.readUInt32BE(78+skelIdx*8);
 data.write('XXXX',skelRecord,'ascii');
 const broken=path.join(dir,'broken.azw3');
 fs.writeFileSync(broken,data);
 assert.equal(getMobi(broken),null);
});

test('an encrypted (DRM) file is refused',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-drm-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const data=Buffer.from(fs.readFileSync(fixture('kf8-sample.azw3')));
 data.writeUInt16BE(2,data.readUInt32BE(78)+12);// encryption type 2 = Mobipocket DRM
 const locked=path.join(dir,'locked.azw3');fs.writeFileSync(locked,data);
 assert.equal(getMobi(locked),null);
});

test('USB scan and file pickers accept .azw3 books',()=>{
 const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
 assert.match(read('kindle_sqlite_mtp_read.ps1'),/\\\.\(mobi\|prc\|azw3\)\$'/);
 assert.match(read('kindle_sqlite_mtp.js'),/\\\.\(\?:mobi\|prc\|azw3\)\$\/i/);
 const main=read('main.js');
 assert.equal((main.match(/extensions:\['mobi','azw3','prc'\]/g)||[]).length,2);
 assert.equal((main.match(/\\\.\(mobi\|prc\|azw3\)\$\/i/g)||[]).length,2);
});

test('end to end: a Kindle database plus an AZW3 book gives whole quotes and the attached note',t=>{
 const {DatabaseSync}=require('node:sqlite');
 const {readAnnotations,annotationBooks}=require('../kindle_sqlite');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-azw3-e2e-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const book=getMobi(fixture('kf8-sample.azw3'));
 const second='冬至那天，村子裡的人把最後一桶麥酒抬到廣場上';
 const s1=704,e1=s1+Buffer.byteLength(QUOTE),s2=book.bytes.indexOf(Buffer.from(second)),e2=s2+Buffer.byteLength(second);
 const dbpath=path.join(dir,'ksdk_annotation_v1.db'),db=new DatabaseSync(dbpath);
 db.exec('CREATE TABLE nonsyncable_annotations(annotation_id TEXT,serialized_payload TEXT);CREATE TABLE local_edit(annotation_id TEXT,action INTEGER,serialized_payload TEXT)');
 const add=(id,type,start,end,text='')=>{
  const p={type,book_data:{asin:book.asin,guid:'Ce_Shi_Zhi_Shu:ABCD1234'},start_position:{shortPosition:start},end_position:{shortPosition:end},json_metadata:type==='NOTE'?{note_text:text}:{}};
  db.prepare('INSERT INTO nonsyncable_annotations VALUES(?,?)').run(id,JSON.stringify(p));
 };
 add(`kindle.highlight-${s1}`,'HIGHLIGHT',s1,e1);
 add(`kindle.note-${e1}`,'NOTE',e1,e1,'船匠的話');
 add(`kindle.highlight-${s2}`,'HIGHLIGHT',s2,e2);
 db.close();
 const [result]=annotationBooks(readAnnotations(dbpath),[fixture('kf8-sample.azw3')]);
 const quotes=result.entries.filter(e=>e.type==='highlight').map(e=>e.text);
 assert.deepEqual(quotes,[QUOTE,second]);
 const note=result.entries.find(e=>e.type==='note');
 assert.equal(note.text,'船匠的話');
 assert.equal(note.parentHighlightKey,result.entries.find(e=>e.text===QUOTE).sourceKey);
});
