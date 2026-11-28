'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../chapter_tools');
const U=require('../library_utils');
let index=0;const uid=()=>`chapter-test-${++index}`;
test('Kindle location parsing accepts location ranges, single positions and localized header',()=>{
 assert.deepEqual(C.span({location:'#1079-1081'},'location'),{start:1079,end:1081});
 assert.deepEqual(C.span({location:'位置 #2080'},'location'),{start:2080,end:2080});
 assert.deepEqual(C.span({page:'第 71 頁'},'page'),{start:71,end:71});
 assert.equal(C.span({location:'#NaN'},'location'),null);
 assert.equal(C.span({location:'#82-71'},'location'),null);
 assert.equal(C.span({location:'#1024'},'page'),null);
});
test('chapter is never inferred without explicit metadata or user-made mapping',()=>{
 assert.equal(C.resolveChapter({entries:[]},{location:'#1079',page:'71'}).name,'');
 assert.deepEqual(C.resolveChapter({chapterRanges:[]},{chapter:'第一部分'}),{name:'第一部分',source:'original'});
});
test('only fully-contained Kindle location matches; exact page comparisons are distinct',()=>{
 const book={chapterRanges:[{id:'c1',kind:'location',start:100,end:200,chapter:'第一章'}]};
 assert.equal(C.resolveChapter(book,{location:'#150'}).name,'第一章');
 assert.equal(C.resolveChapter(book,{location:'#199-201'}).name,'');
 assert.equal(C.resolveChapter(book,{page:'150'}).name,'');
 assert.equal(C.resolveChapter(book,{location:'#150',chapter:'手動修正'}).name,'手動修正');
});
test('manual location range applies to unlabeled entries and preserves existing chapter by default',()=>{
 const book={entries:[{id:'1',location:'#102',chapter:''},{id:'2',location:'#105',chapter:'原有第三章'},{id:'3',location:'#250',chapter:''}]};
 const p=C.preview(book,{kind:'location',start:100,end:200,chapter:'新的第一章'});
 assert.deepEqual(p,{matched:2,eligible:1,protected:1});
 const out=C.applyRule(book,{kind:'location',start:100,end:200,chapter:'新的第一章'});
 assert.equal(out.eligible,1);assert.equal(book.entries[0].chapter,'新的第一章');
 assert.equal(book.entries[1].chapter,'原有第三章');assert.equal(book.entries[2].chapter,'');
 assert.equal(book.chapterRanges.length,1);
});
test('page range and overwrite are opt-in',()=>{
 const book={entries:[{id:'1',page:'71',chapter:'舊章'},{id:'2',page:'72',chapter:''}]};
 C.applyRule(book,{kind:'page',start:70,end:72,chapter:'新章'},{overwrite:true});
 assert.deepEqual(book.entries.map(e=>e.chapter),['新章','新章']);
});
test('batch selected assignment works for entries without Kindle positions',()=>{
 const book={entries:[{id:'a',text:'a',chapter:''},{id:'b',chapter:'舊章'},{id:'c',chapter:''}]};
 const result=C.applySelected(book,new Set(['a','c']),'第二章');
 assert.equal(result.changed,2);
 assert.deepEqual(book.entries.map(x=>x.chapter),['第二章','舊章','第二章']);
});
test('JSON backup restores chapter ranges, and later imported Kindle annotations get chapter via hydrated mapping',()=>{
 const books=[];
 U.merge(books,[{title:'小說',author:'某作者',chapterRanges:[{id:'first',kind:'location',start:1,end:999,chapter:'序章'}],entries:[{id:'1',sourceKey:'kindle-1',type:'highlight',location:'#100',text:'舊摘錄'}]}],uid);
 assert.equal(C.hydrateFromRanges(books[0]),1);
 const backup=JSON.parse(JSON.stringify(books));
 const restored=[];U.merge(restored,backup,uid);
 assert.equal(C.resolveChapter(restored[0],restored[0].entries[0]).name,'序章');
 U.merge(restored,[{title:'小說',author:'某作者',entries:[{sourceKey:'kindle-2',type:'highlight',location:'#200',text:'新摘錄'}]}],uid);
 assert.equal(C.hydrateFromRanges(restored[0]),1);
 assert.equal(restored[0].entries[1].chapter,'序章');
});
test('invalid chapter ranges are ignored rather than inventing chapter labels',()=>{
 assert.equal(C.validateRange({chapter:'第一章',kind:'location',start:200,end:100}),null);
 assert.equal(C.validateRange({chapter:'',kind:'location',start:100,end:200}),null);
 assert.equal(C.validateRange({chapter:'第一章',kind:'foo',start:100,end:200}),null);
 assert.equal(C.normalizeRanges([{chapter:'第一章',kind:'location',start:2,end:1}]).length,0);
});
test('public app scripts and protocol whitelist include chapter tools, old IndexedDB name is untouched',()=>{
 const fs=require('node:fs');const path=require('node:path');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const main=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');
 const renderer=fs.readFileSync(path.join(__dirname,'../renderer.js'),'utf8');
 assert.match(html,/src="chapter_tools\.js"/);
 assert.match(main,/'chapter_tools\.js'/);
 assert.match(renderer,/indexedDB\.open\('OpenKnotes_Reader',2\)/);
 assert.match(renderer,/章節管理/);
});
