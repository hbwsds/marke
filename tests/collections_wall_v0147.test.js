'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const S=require('../section_data');
const source=(file)=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const collections=[
  {id:'one',name:'文學',bookIds:['a','b']},
  {id:'two',name:'漫畫',bookIds:['c']},
  {id:'three',name:'科幻',bookIds:[]}
];
test('dragging collection moves its place without mutating the original or losing membership',()=>{
 const before=structuredClone(collections);
 const moved=S.reorderCollections(collections,'one','three');
 assert.deepEqual(moved.map(c=>c.id),['two','three','one']);
 assert.deepEqual(collections,before);
 assert.deepEqual(moved[2].bookIds,['a','b']);
 assert.deepEqual(S.normalizeWorkspace({collections:moved}).collections,moved);
});
test('moving up and down works including no-op on same or missing id',()=>{
 assert.deepEqual(S.reorderCollections(collections,'three','two').map(c=>c.id),['one','three','two']);
 assert.deepEqual(S.reorderCollections(collections,'two','one').map(c=>c.id),['two','one','three']);
 assert.deepEqual(S.reorderCollections(collections,'missing','one'),collections);
 assert.deepEqual(S.reorderCollections(collections,'one','one'),collections);
});
test('book statistics count only real highlights and notes, prefer known update dates',()=>{
 const books=[
  {id:'a',title:'A',updatedAt:'2026-01-12T00:00:00Z',entries:[{type:'highlight'},{type:'note'},{type:'note'}]},
  {id:'b',title:'B',entries:[{type:'highlight'}]},
  {id:'c',title:'C',updatedAt:'2026-11-01T09:00:00Z',entries:[{type:'highlight'},{type:'highlight'}]}
 ];
 const stats=S.bookStats(books);
 assert.equal(stats.books,3);assert.equal(stats.highlights,4);assert.equal(stats.notes,2);
 assert.equal(stats.latestBook.title,'C');assert.match(stats.latestAt,/^2026-11-01/);
 const none=S.bookStats([{title:'Unknown',entries:[]}]);
 assert.equal(none.latestBook,null);assert.equal(none.latestAt,'');
 assert.deepEqual(S.bookStats([]).books,0);
});
test('the collection wall and native drag events are wired, with accessible controls and persist calls',()=>{
 const js=source('renderer.js');
 assert.match(js,/collectionViewMode='wall'/);
 assert.match(js,/COLLECTION_VIEW_KEY/);
 assert.match(js,/appendCoverWall\(host,books\)/);
 assert.match(js,/dragstart/);assert.match(js,/dragover/);assert.match(js,/dragend/);assert.match(js,/drop/);
 assert.match(js,/void moveCollectionTo\(source,item\.id\)/);
 assert.match(js,/if\(!await save\(\)\)/);
 assert.match(js,/shiftCollection\(c\.id,-1\)/);
 assert.match(js,/shiftCollection\(c\.id,1\)/);
 assert.match(js,/aria-pressed/);
 assert.match(js,/makeBookStats\(author\.books\)/);
 assert.match(js,/makeBookStats\(tag\.books,true\)/);
});
test('visual styles handle dark/sage and narrow windows, without rebranding the user profile',()=>{
 const css=source('styles.css');
 assert.match(css,/\.section-cover-wall/);
 assert.match(css,/\.author-profile-heading/);
 assert.match(css,/\.tag-overview/);
 assert.match(css,/\[data-theme="dark"\] \.cover-wall-item/);
 assert.match(css,/\[data-theme="sage"\] \.tag-overview/);
 const main=source('main.js');
 assert.match(main,/Open Knotes/);
 assert.match(source('index.html'),/rail-version">0\.15\.0/);
 assert.equal(require('../package.json').version,'0.15.0');
});
