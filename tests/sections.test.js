'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const S=require('../section_data'), U=require('../library_utils');
const example=[
 {id:'a',title:'Alpha',author:'作者一',tags:['小說'],entries:[{id:'1',type:'highlight',text:'x',tags:['成語']} ]},
 {id:'b',title:'Beta',author:'作者一',tags:['文化'],entries:[{id:'2',type:'note',text:'y',tags:['成語','引用']} ]},
 {id:'c',title:'Hidden',author:'作者二',tags:['小說'],entries:[{id:'3',text:'z',tags:['成語']}],deletedAt:'2026-11-15T00:00:00Z'}
];
test('all six views share the same active and trash set',()=>{
 assert.equal(S.active(example).length,2);assert.equal(S.deleted(example).length,1);
 assert.deepEqual(S.authors(example).map(x=>[x.name,x.count]),[['作者一',2]]);
 assert.equal(S.tags(example).find(x=>x.name==='成語').entries.length,2);
 assert.equal(S.tags(example).find(x=>x.name==='小說').books.length,1);
});
test('only dated imports form timeline sections',()=>{
 const events=S.recentGroups({importEvents:[
  {at:'2026-11-15T12:04:00Z',count:2},{at:'2026-11-15T13:05:00Z',count:4},
  {at:'2026-11-12T11:00:00Z',count:1},{at:'unknown',count:100}
 ]});
 assert.deepEqual(events.map(x=>[x.date,x.added]),[['2026-11-15',6],['2026-11-12',1]]);
});
test('trash keeps all note records and can restore',()=>{
 const b=structuredClone(example[0]);S.moveToTrash(b);assert.ok(b.deletedAt);assert.equal(b.entries.length,1);
 S.restore(b);assert.equal(b.deletedAt,'');assert.equal(b.entries.length,1);
});
test('workspace normalizes malformed collections safely',()=>{
 const x=S.normalizeWorkspace({collections:[{id:'x',name:'閱讀',bookIds:['a','a','b',4]},{id:5,name:'nope'}],importEvents:[{at:'2026-11-15',id:'1'},{at:42}]});
 assert.deepEqual(x.collections[0].bookIds,['a','b']);assert.equal(x.collections.length,1);assert.equal(x.importEvents.length,1);
});
test('merging a deleted book does not silently restore it',()=>{
 const books=[structuredClone(example[2])]; const result=U.merge(books,[{title:'Hidden',author:'作者二',entries:[{type:'highlight',text:'new',date:'2026-11-15'}]}],()=> 'r1');
 assert.equal(result.booksAdded,0);assert.ok(books[0].deletedAt);assert.equal(S.active(books).length,0);
});
test('record tags survive merges',()=>{
 const lib=[];U.merge(lib,[{title:'T',author:'A',entries:[{type:'highlight',text:'Q',tags:['定義']}]}],()=> 'entry-1');
 assert.deepEqual(lib[0].entries[0].tags,['定義']);
});
