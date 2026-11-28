'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const D=require('../book_detail');
const U=require('../library_utils');
const A=require('../book_actions');
let i=0;const uid=()=>`id-${++i}`;
test('book information counts highlights and notes separately',()=>{
 const book={entries:[{type:'highlight'},{type:'note'},{type:'highlight'}],addedAt:'2026-11-15T15:00:00Z',updatedAt:'2026-11-16T01:00:00Z'};
 assert.deepEqual(D.meta(book),{highlights:2,notes:1,added:'2026/11/15',updated:'2026/11/16',hasAdded:true,hasUpdated:true});
});
test('never fabricate unknown timestamps for legacy books',()=>{
 const book={entries:[{type:'note',date:'2022-02-03'}]};
 assert.equal(D.meta(book).added,'未記錄');assert.equal(D.meta(book).updated,'未記錄');
 assert.equal(D.validDate('2026-02-31'),'');
});
test('creating a new book preserves review and records real import timestamps',()=>{
 const books=[];
 U.merge(books,[{title:'Book',author:'Writer',entries:[{type:'highlight',text:'Text'}],reviewText:'An existing review'}],uid,{now:new Date('2026-11-15T09:30:00Z').getTime()});
 assert.equal(D.meta(books[0]).added,'2026/11/15');
 assert.equal(books[0].reviewText,'An existing review');
});
test('legacy JSON import does not fake historical book added date',()=>{
 const books=[];
 U.merge(books,[{title:'Old',author:'Someone',_legacyBackup:true,entries:[{type:'highlight',text:'Text'}]}],uid);
 assert.equal(books[0].addedAt,'');assert.equal(books[0].updatedAt,'');
});
test('reimport does not overwrite a locally authored book review or its timestamps',()=>{
 const books=[];
 U.merge(books,[{title:'Book',author:'Writer',entries:[],reviewText:'First',addedAt:'2022-02-03',updatedAt:'2026-11-15'}],uid);
 books[0].reviewText='My revised review';
 U.merge(books,[{title:'Book',author:'Writer',entries:[],reviewText:'Remote review',addedAt:'2023-03-04'}],uid);
 assert.equal(books[0].reviewText,'My revised review');
 assert.equal(books[0].addedAt,'2022-02-03');
});
test('book review is present in downloaded text formats',()=>{
 const book={title:'Book',author:'Writer',entries:[],reviewText:'Excellent book.\nI enjoyed it.'};
 assert.match(A.toMarkdown(book),/## 書評/);
 assert.match(A.toTxt(book),/【書評】/);
 assert.match(A.toHtml(book),/<h2>書評<\/h2>/);
});
