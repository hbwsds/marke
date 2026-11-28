'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Sections=require('../section_data.js'),U=require('../library_utils.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const uid=(()=>{let n=0;return()=>`book-tag-test-${++n}`})();
test('legacy category remains visible before first manual edit',()=>{
 const book={title:'復興飲食 2.0',category:'健身',tags:[],entries:[{type:'highlight',text:'摘錄',tags:['語錄']} ]};
 assert.deepEqual(Sections.bookTagsFor(book),['健身']);
 assert.deepEqual(Sections.bookTags([book]).map(x=>x.name),['健身']);
 assert.deepEqual(Sections.bookTags([book])[0].books,[book]);
});
test('multiple book tags are deduplicated, historical per-entry tags not included',()=>{
 const a={title:'A',category:'健身',tags:['營養學','營養學','運動科學'],entries:[{tags:['逐條記錄專用']} ]};
 const b={title:'B',category:'',tags:['健身'],bookTagsEdited:true,entries:[]};
 const all=Sections.bookTags([a,b]);
 assert.deepEqual(Sections.bookTagsFor(a),['健身','營養學','運動科學']);
 assert.equal(all.find(g=>g.name==='健身').books.length,2);
 assert.equal(all.some(g=>g.name==='逐條記錄專用'),false);
});
test('explicitly clearing book tags never makes old category visible again',()=>{
 const book={title:'A',category:'健身',tags:[],bookTagsEdited:true};
 assert.deepEqual(Sections.bookTagsFor(book),[]);
 assert.deepEqual(Sections.bookTags([book]),[]);
});
test('backup import carries manual-tag marker, preventing legacy category resurrection',()=>{
 const library=[];
 U.merge(library,[{title:'A',author:'B',category:'健身',tags:[],entries:[]}],uid);
 assert.deepEqual(Sections.bookTagsFor(library[0]),['健身']);
 U.merge(library,[{title:'A',author:'B',category:'健身',tags:[],bookTagsEdited:true,entries:[]}],uid);
 assert.equal(library[0].bookTagsEdited,true);
 assert.deepEqual(Sections.bookTagsFor(library[0]),[]);
 // Once user has explicitly edited, subsequent old backups cannot reintroduce old tags.
 U.merge(library,[{title:'A',author:'B',tags:['舊標籤'],entries:[]}],uid);
 assert.deepEqual(Sections.bookTagsFor(library[0]),[]);
});
test('tags belong to books and no per-highlight tag action is rendered',()=>{
 const src=read('renderer.js'), html=read('index.html');
 assert.match(src,/function renderBookTagArea\(book,host\)/);
 assert.match(src,/book\.tags=next;book\.bookTagsEdited=true/);
 assert.match(src,/const tag=Sections\.bookTags\(library\)/);
 assert.doesNotMatch(src,/makeButton\('標籤',async\(\)/);
 assert.match(html,/rail-version">0\.15\.0/);
});
test('all locales include new book tag controls',()=>{
 const src=read('i18n.js');
 for(const phrase of ['全部標籤','書籍標籤（以逗號、頓號分隔）','儲存標籤','用標籤整理整本書'])assert.ok(src.includes(phrase));
});
