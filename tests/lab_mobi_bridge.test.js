'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Bridge=require('../lab_mobi_bridge');
const U=require('../library_utils');
let i=0;const uid=()=>`test-${++i}`;
const row=(overrides={})=>({book_id:'b1',key:'b1|highlight|kindle.highlight-123',asin:'uuid-123',title:'Book One',author:'Author One',
 annotation_id:'kindle.highlight-123',note_id:'kindle.note-145',start_pos:'123',end_pos:'145',quote_text:'Genuine MOBI quote。',note_text:'My first note',
 source_sha256:'a'.repeat(64),created_utc:'2026-11-19T00:00:00+00:00',modified_utc:'2026-11-19T00:00:00+00:00',...overrides});
test('skip unknown author or missing excerpt; do not fabricate placeholder',()=>{
 const r=Bridge.fromReviewedRows([row({author:''}),row({key:'b2|highlight|kindle.highlight-456',book_id:'b2',annotation_id:'kindle.highlight-456',quote_text:''})]);
 assert.equal(r.books.length,0);assert.equal(r.skipped,2);
 assert.equal(Bridge.isDisplayableKindleScan({title:'Ebook',author:'',entries:[{type:'note',text:'private note'}]}),false);
 assert.equal(Bridge.isDisplayableKindleScan({title:'Ebook',author:'Writer',entries:[{type:'note',text:'private note'}]}),false);
 assert.equal(Bridge.isDisplayableKindleScan({title:'Ebook',author:'Writer',entries:[{type:'highlight',text:'passage'}]}),true);
});
test('hide only incomplete Kindle-created legacy items, never delete them',()=>{
 assert.equal(Bridge.isIncompleteLegacyKindle({kindlePlaceholder:true,title:'待辨識 Kindle 書籍 · ABC',author:'',entries:[]}),true);
 assert.equal(Bridge.isIncompleteLegacyKindle({title:'My diary',author:'',entries:[]}),false);
});
test('manual reviewed Lab row maps to linked highlight + note',()=>{
 const data=Bridge.fromReviewedRows([row()]);
 assert.equal(data.books.length,1);assert.equal(data.highlights,1);assert.equal(data.notes,1);
 assert.equal(data.books[0].entries[1].parentHighlightKey,data.books[0].entries[0].sourceKey);
});
test('first import then exact duplicate: no extra book/entry',()=>{
 const lib=[];const b=Bridge.fromReviewedRows([row()]).books;
 let s=Bridge.apply(lib,b,U,uid);assert.equal(s.added,2);assert.equal(lib.length,1);
 s=Bridge.apply(lib,b,U,uid);assert.equal(s.added,0);assert.equal(s.duplicate,2);assert.equal(lib[0].entries.length,2);
});
test('different note requires explicit permission; preserves quote and manual edits',()=>{
 const lib=[];const original=Bridge.fromReviewedRows([row()]).books;
 Bridge.apply(lib,original,U,uid);
 const newNote=Bridge.fromReviewedRows([row({note_text:'Changed on Kindle'})]).books;
 assert.equal(Bridge.plan(lib,newNote,U).noteConflict,1);
 let s=Bridge.apply(lib,newNote,U,uid,{allowNotes:false});assert.equal(s.updated,0);
 assert.equal(lib[0].entries.find(x=>x.type==='note').text,'My first note');
 s=Bridge.apply(lib,newNote,U,uid,{allowNotes:true});assert.equal(s.updated,1);
 assert.equal(lib[0].entries.find(x=>x.type==='note').text,'Changed on Kindle');
 lib[0].entries.find(x=>x.type==='note').edited=true;
 s=Bridge.apply(lib,Bridge.fromReviewedRows([row({note_text:'Third'})]).books,U,uid,{allowNotes:true});
 assert.equal(s.updated,0);assert.equal(lib[0].entries.find(x=>x.type==='note').text,'Changed on Kindle');
});
test('quote collisions never overwrite confirmed existing text',()=>{
 const lib=[];Bridge.apply(lib,Bridge.fromReviewedRows([row()]).books,U,uid);
 const tampered=Bridge.fromReviewedRows([row({quote_text:'Mismatched book quote!'})]).books;
 const stat=Bridge.apply(lib,tampered,U,uid,{allowNotes:true});
 assert.equal(stat.quoteConflict,1);
 assert.equal(lib[0].entries[0].text,'Genuine MOBI quote。');
});
test('deleted source keys cannot be resurrected',()=>{
 const lib=[];const sample=Bridge.fromReviewedRows([row()]).books;
 Bridge.apply(lib,sample,U,uid);
 const key=sample[0].entries[0].sourceKey;
 lib[0].deletedSourceKeys=[key];lib[0].entries=lib[0].entries.filter(x=>x.sourceKey!==key);
 Bridge.apply(lib,sample,U,uid);
 assert.equal(lib[0].entries.some(x=>x.sourceKey===key),false);
});

test('book UUID identity wins over cosmetic title changes without altering local title',()=>{
 const lib=[];Bridge.apply(lib,Bridge.fromReviewedRows([row()]).books,U,uid);
 const newer=Bridge.fromReviewedRows([row({title:'Different display title',annotation_id:'kindle.highlight-456',key:'b1|highlight|kindle.highlight-456',start_pos:'456',end_pos:'499'})]).books;
 const res=Bridge.apply(lib,newer,U,uid);
 assert.equal(res.added,1);assert.equal(lib.length,1);assert.equal(lib[0].title,'Book One');
});
test('conflicting UUID on the same titled book is blocked',()=>{
 const lib=[];Bridge.apply(lib,Bridge.fromReviewedRows([row()]).books,U,uid);
 const other=Bridge.fromReviewedRows([row({book_id:'b2',key:'b2|highlight|kindle.highlight-123',asin:'another-id'})]).books;
 assert.equal(Bridge.plan(lib,other,U).bookConflict,2);
 const res=Bridge.apply(lib,other,U,uid);
 assert.equal(res.added,0);assert.equal(lib.length,1);
});
