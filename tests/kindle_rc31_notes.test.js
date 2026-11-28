'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {findNoteParent,annotationBooks,readAnnotations}=require('../kindle_sqlite');
const {prepare,reviewedSubset}=require('../kindle_rc_safety');
function h(start,end,id='h1',guid='GUID_A'){return {type:'highlight',id,start,end,guid};}
function n(start,end,id='n1',guid='GUID_A'){return {type:'note',id,start,end,guid,text:'Personal note'};}
function makeMobi(file,textBody,asin='ASIN_RC31'){
 const txt=Buffer.from(textBody,'utf8'),header=Buffer.alloc(94);
 header.write('BOOKMOBI',60,'ascii');header.writeUInt16BE(2,76);
 header.writeUInt32BE(94,78);header.writeUInt32BE(394,86);
 const first=Buffer.alloc(300);
 first.writeUInt16BE(1,0);first.writeUInt32BE(txt.length,4);first.writeUInt16BE(1,8);first.writeUInt16BE(4096,10);
 first.write('MOBI',16,'ascii');first.writeUInt32BE(72,20);first.writeUInt32BE(65001,28);
 first.write('EXTH',88,'ascii');first.writeUInt32BE(3,96);
 let at=100;
 for(const [id,value] of [[503,'Synthetic Book'],[100,'Synthetic Author'],[113,asin]]){
  const buf=Buffer.from(value);first.writeUInt32BE(id,at);first.writeUInt32BE(buf.length+8,at+4);buf.copy(first,at+8);at+=8+buf.length;
 }
 fs.writeFileSync(file,Buffer.concat([header,first,txt]));
}
test('RC3.1: NOTE beginning inside quote and ending at highlight end is linked',()=>{
 assert.equal(findNoteParent(n(16765,16977),[h(16549,16977)]).id,'h1');
});
test('RC3.1: legacy zero-width NOTE at highlight end is still linked',()=>{
 assert.equal(findNoteParent(n(15251,15251),[h(15018,15251)]).id,'h1');
});
test('RC3.1: independently placed note fully inside a unique highlight is linked',()=>{
 assert.equal(findNoteParent(n(130,140),[h(100,200),h(400,500,'other')]).id,'h1');
});
test('RC3.1: overlapping but NOT contained note is rejected',()=>{
 assert.equal(findNoteParent(n(180,210),[h(100,200)]),null);
 assert.equal(findNoteParent(n(90,150),[h(100,200)]),null);
});
test('RC3.1: same-position ambiguous quote matches are rejected instead of guessed',()=>{
 assert.equal(findNoteParent(n(160,200),[h(100,200),h(150,200,'h2')]),null);
});
test('RC3.1: different Kindle book GUIDs never cross-link notes',()=>{
 assert.equal(findNoteParent(n(160,200,'n1','GUID_B'),[h(100,200)]),null);
});
test('RC3.1: invalid, missing or reversed note offsets do not link',()=>{
 for(const candidate of [n(-1,200),n(200,150),n(null,200),n(100,Infinity)])
  assert.equal(findNoteParent(candidate,[h(100,200)]),null);
});
test('RC3.1: only the recovered parent quote can bring its NOTE into Marke',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-rc31-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const mobi=path.join(dir,'source.mobi');makeMobi(mobi,'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.repeat(5));
 const rec=[h(0,26),h(50,100,'h2'),n(80,100,'n2'),n(26,26,'n1'),n(99,150,'orphan')];
 const result=annotationBooks([{asin:'ASIN_RC31',guid:'GUID_A',records:rec}],[mobi]);
 assert.equal(result[0].totals.highlights,2);
 assert.equal(result[0].totals.notes,3);
 assert.equal(result[0].totals.linkedNotes,2);
 assert.equal(result[0].totals.unlinkedNotes,1);
 const safe=prepare(result);assert.equal(safe.eligibleHighlights,2);assert.equal(safe.eligibleNotes,2);
 const onlyOne=reviewedSubset(safe.eligible[0],['kindle-sqlite:ASIN_RC31:h1:highlight']);
 assert.equal(onlyOne.entries.filter(e=>e.type==='note').length,1);
 assert.equal(onlyOne.entries.find(e=>e.type==='note').sourceKey,'kindle-sqlite:ASIN_RC31:n1:note');
 assert.equal(safe.eligible[0].entries.some(e=>e.sourceKey?.includes('orphan')),false);
});
test('RC3.1: a note with no recoverable MOBI highlight is retained in KSDK totals only',()=>{
 const result=annotationBooks([{asin:'B0TESTKFX',guid:'GUID_A',records:[h(10,60),n(50,60)]}],[]);
 assert.equal(result[0].totals.notes,1);
 assert.equal(result[0].totals.linkedNotes,0);
 assert.equal(result[0].totals.unlinkedNotes,1);
 assert.equal(result[0].entries.length,0);
 assert.equal(prepare(result).eligibleBooks,0);
});
test('RC3.1: SQLite read of synthetic KSDK links inside NOTE and retains old NOTE ID',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-rc31-sqlite-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const dbpath=path.join(dir,'ksdk_annotation_v1.db'),db=new DatabaseSync(dbpath);
 db.exec('CREATE TABLE nonsyncable_annotations(annotation_id TEXT,serialized_payload TEXT);CREATE TABLE local_edit(annotation_id TEXT,action INTEGER,serialized_payload TEXT)');
 const add=(id,type,start,end,text='')=>{
  const p={type,book_data:{asin:'ASIN_RC31',guid:'GUID_A'},start_position:{shortPosition:start},end_position:{shortPosition:end},json_metadata:type==='NOTE'?{note_text:text}: {}};
  db.prepare('INSERT INTO nonsyncable_annotations VALUES(?,?)').run(id,JSON.stringify(p));
 };
 add('kindle.highlight-16549','HIGHLIGHT',16549,16977);
 add('kindle.note-16765','NOTE',16765,16977,'Private synthetic note');
 db.close();
 const groups=readAnnotations(dbpath),hs=groups[0].records.filter(r=>r.type==='highlight'),notes=groups[0].records.filter(r=>r.type==='note');
 assert.equal(notes.length,1);
 assert.equal(findNoteParent(notes[0],hs).id,'kindle.highlight-16549');
 assert.equal(notes[0].text,'Private synthetic note');
});
test('RC3.1: new recovered NOTE can be added to an existing reviewed quote without a second book or quote',t=>{
 const Bridge=require('../lab_mobi_bridge'),U=require('../library_utils');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'marke-rc31-merge-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const mobi=path.join(dir,'source.mobi');makeMobi(mobi,'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'.repeat(5));
 const base={asin:'ASIN_RC31',guid:'GUID_A',records:[h(1,45)]};
 const newer={...base,records:[h(1,45),n(35,45,'newNote')]};
 const first=prepare(annotationBooks([base],[mobi])).eligible;
 const second=prepare(annotationBooks([newer],[mobi])).eligible;
 const lib=[],uid=(()=>{let v=0;return ()=>String(++v)})();
 const original=Bridge.apply(lib,first,U,uid);
 assert.equal(original.added,1);
 const updated=Bridge.apply(lib,second,U,uid);
 assert.equal(updated.added,1);
 assert.equal(lib.length,1);
 assert.equal(lib[0].entries.filter(x=>x.type==='highlight').length,1);
 assert.equal(lib[0].entries.filter(x=>x.type==='note').length,1);
 assert.equal(lib[0].entries.find(x=>x.type==='note').parentHighlightKey,first[0].entries[0].sourceKey);
});
