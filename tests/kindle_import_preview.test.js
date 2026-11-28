'use strict';
// Kindle import preview list: per-highlight status, preselection, and that
// importing only the ticked rows keeps every existing protection.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {prepare,reviewedSubset}=require('../kindle_rc_safety');
const Bridge=require('../lab_mobi_bridge');
const U=require('../library_utils');
let n=0;const uid=()=>`preview-${++n}`;
const K=(id,type)=>`kindle-sqlite:ASIN_P:${id}:${type}`;
function scan(overrides={}){
 const notes=overrides.notes||{};
 const entries=[];
 for(const id of overrides.ids||['h1','h2','h3']){
  entries.push({type:'highlight',text:(overrides.texts||{})[id]||`Quote ${id}`,sourceKey:K(id,'highlight'),location:'#1500-1600'});
  if(notes[id])entries.push({type:'note',text:notes[id],sourceKey:K(id+'n','note'),parentHighlightKey:K(id,'highlight')});
 }
 return prepare([{title:'Preview Book',author:'Preview Author',asin:'ASIN_P',entries}]).eligible;
}
function importRows(library,review,keys){
 const books=[];let allowNotes=false;
 for(const b of review.books){
  const rows=b.rows.filter(r=>r.selectable&&keys.includes(r.key));
  if(!rows.length)continue;
  if(rows.some(r=>r.notes.some(x=>x.status==='changed')))allowNotes=true;
  books.push(reviewedSubset(b.source,rows.map(r=>r.key)));
 }
 return Bridge.apply(library,books,U,uid,{allowNotes});
}

test('first scan: every highlight is new and preselected',()=>{
 const review=Bridge.reviewItems([],scan({notes:{h1:'First note'}}),U);
 assert.equal(review.rows,3);assert.equal(review.selectable,3);assert.equal(review.preselected,3);
 assert.deepEqual(review.books[0].rows.map(r=>r.action),['add','add','add']);
 assert.equal(review.books[0].rows[0].notes[0].status,'new');
});

test('only ticked rows are written; unticked rows stay out of the library',()=>{
 const library=[];
 const review=Bridge.reviewItems(library,scan({notes:{h1:'First note'}}),U);
 const result=importRows(library,review,[K('h1','highlight'),K('h3','highlight')]);
 assert.equal(result.added,3);// h1 + its note + h3
 const keys=library[0].entries.map(e=>e.sourceKey);
 assert.ok(keys.includes(K('h1','highlight'))&&keys.includes(K('h1n','note'))&&keys.includes(K('h3','highlight')));
 assert.ok(!keys.includes(K('h2','highlight')));
});

test('second scan: imported rows show as already in library, the skipped one is still offered',()=>{
 const library=[];
 importRows(library,Bridge.reviewItems(library,scan(),U),[K('h1','highlight')]);
 const again=Bridge.reviewItems(library,scan(),U);
 const byKey=Object.fromEntries(again.books[0].rows.map(r=>[r.key,r]));
 assert.equal(byKey[K('h1','highlight')].status,'duplicate');
 assert.equal(byKey[K('h1','highlight')].selectable,false);
 assert.equal(byKey[K('h2','highlight')].action,'add');
 assert.equal(again.selectable,2);
});

test('a note added later on the Kindle is offered as a new note on an existing highlight',()=>{
 const library=[];
 importRows(library,Bridge.reviewItems(library,scan(),U),[K('h1','highlight')]);
 const review=Bridge.reviewItems(library,scan({notes:{h1:'Added later'}}),U);
 const row=review.books[0].rows.find(r=>r.key===K('h1','highlight'));
 assert.equal(row.action,'addNote');assert.equal(row.preselected,true);
 const result=importRows(library,review,[row.key]);
 assert.equal(result.added,1);
 assert.equal(library[0].entries.find(e=>e.type==='note').text,'Added later');
});

test('a changed note is opt-in, and a note edited in Märke is never overwritten',()=>{
 const library=[];
 importRows(library,Bridge.reviewItems(library,scan({notes:{h1:'Original'}}),U),[K('h1','highlight')]);
 let review=Bridge.reviewItems(library,scan({notes:{h1:'Changed on Kindle'}}),U);
 let row=review.books[0].rows.find(r=>r.key===K('h1','highlight'));
 assert.equal(row.action,'updateNote');assert.equal(row.preselected,false);
 assert.equal(row.notes[0].status,'changed');
 importRows(library,review,[row.key]);
 assert.equal(library[0].entries.find(e=>e.type==='note').text,'Changed on Kindle');
 library[0].entries.find(e=>e.type==='note').edited=true;
 review=Bridge.reviewItems(library,scan({notes:{h1:'Third version'}}),U);
 row=review.books[0].rows.find(r=>r.key===K('h1','highlight'));
 assert.equal(row.notes[0].status,'protected');assert.equal(row.selectable,false);
});

test('deleted highlights and differing quotes are shown but cannot be ticked',()=>{
 const library=[];
 importRows(library,Bridge.reviewItems(library,scan(),U),[K('h1','highlight'),K('h2','highlight')]);
 library[0].deletedSourceKeys=[K('h1','highlight')];
 library[0].entries=library[0].entries.filter(e=>e.sourceKey!==K('h1','highlight'));
 const review=Bridge.reviewItems(library,scan({texts:{h2:'Different text'}}),U);
 const byKey=Object.fromEntries(review.books[0].rows.map(r=>[r.key,r]));
 assert.equal(byKey[K('h1','highlight')].status,'deleted');
 assert.equal(byKey[K('h2','highlight')].status,'quoteConflict');
 assert.equal(byKey[K('h1','highlight')].selectable||byKey[K('h2','highlight')].selectable,false);
});

test('a same-title book with a different identifier is blocked as a whole',()=>{
 const library=[{id:'x',title:'Preview Book',author:'Preview Author',asin:'OTHER_EDITION',entries:[]}];
 const review=Bridge.reviewItems(library,scan(),U);
 assert.equal(review.books[0].blocked,'bookConflict');
 assert.equal(review.selectable,0);
});

test('renderer builds the list lazily and has no per-highlight confirm() left',()=>{
 const r=fs.readFileSync(path.join(__dirname,'..','renderer.js'),'utf8');
 const ui=r.slice(r.indexOf('function openKindleImportPreview('),r.indexOf('async function preflightKindleRc('));
 assert.match(ui,/function renderRows\(view\)\{\n\s*if\(view\.rendered\)return/);
 assert.match(ui,/role','dialog'/);
 assert.match(ui,/event\.key==='Escape'/);
 assert.doesNotMatch(ui,/confirm\(/);
 assert.match(fs.readFileSync(path.join(__dirname,'..','i18n.js'),'utf8'),/\.kindle-preview-user'/);
});
