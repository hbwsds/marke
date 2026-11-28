'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const U=require('../library_utils');
let seq=0;const uid=()=>`t-${++seq}`;
const original=()=>({title:'原書名',author:'作者甲',entries:[{sourceKey:'kindle-1',type:'highlight',text:'第一段',date:'2026-11-15'}]});
test('first Kindle import and repeat import are idempotent',()=>{
 const books=[];
 assert.deepEqual(U.merge(books,[original()],uid),{booksAdded:1,entriesAdded:1,duplicates:0});
 assert.deepEqual(U.merge(books,[original()],uid),{booksAdded:0,entriesAdded:0,duplicates:1});
 assert.equal(books.length,1);assert.equal(books[0].entries.length,1);
});
test('editing title maintains aliases for future USB imports',()=>{
 const books=[];U.merge(books,[original()],uid);
 const b=books[0];b.aliases=U.aliases(b);b.title='新書名';b.category='漫畫';b.tags=['喜歡'];
 const changed={...original(),entries:[...original().entries,{sourceKey:'kindle-2',type:'note',text:'第二段'}]};
 const result=U.merge(books,[changed],uid);
 assert.deepEqual(result,{booksAdded:0,entriesAdded:1,duplicates:1});
 assert.equal(books.length,1);assert.equal(b.title,'新書名');
 assert.equal(b.category,'漫畫');assert.deepEqual(b.tags,['喜歡']);
});
test('reimport never overwrites user-edited text',()=>{
 const books=[];U.merge(books,[original()],uid);
 books[0].entries[0].text='我的校訂版本';books[0].entries[0].edited=true;
 U.merge(books,[original()],uid);
 assert.equal(books[0].entries.length,1);
 assert.equal(books[0].entries[0].text,'我的校訂版本');
});
test('imported books retain local cover, tags and categories',()=>{
 const books=[],cover='data:image/jpeg;base64,aGVsbG8=';
 U.merge(books,[{...original(),cover,category:'讀書',tags:['文學','歷史']}],uid);
 assert.equal(books[0].cover,cover);assert.equal(books[0].category,'讀書');
 assert.deepEqual(books[0].tags,['文學','歷史']);
});
test('only images stored as small embedded data URLs are accepted',()=>{
 assert.equal(U.safeCover('https://example.com/cover.jpg'),'');
 assert.equal(U.safeCover('data:image/svg+xml;base64,AAAA'),'');
 assert.equal(U.safeCover('data:image/jpeg;base64,YWJj'),'data:image/jpeg;base64,YWJj');
});
test('traditional and simplified Chinese tag delimiters are supported',()=>{
 assert.deepEqual(U.tags('小說，漫畫、日文,小說'),['小說','漫畫','日文']);
});
