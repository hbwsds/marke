const test=require('node:test'),assert=require('node:assert/strict');
const U=require('../library_utils');
let n=0;const uid=()=>`id${++n}`;
test('a deleted clipping source is not reimported from Kindle',()=>{
 const raw={title:'Book',author:'Author',entries:[{type:'highlight',text:'x',sourceKey:'src-1'}]};
 const lib=[];assert.equal(U.merge(lib,[raw],uid).entriesAdded,1);
 const b=lib[0];b.deletedSourceKeys=[b.entries[0].sourceKey];b.entries=[];
 const repeat=U.merge(lib,[raw],uid);
 assert.equal(repeat.entriesAdded,0);assert.equal(repeat.duplicates,1);assert.equal(b.entries.length,0);
});
test('completion state is preserved with backup import',()=>{
 const books=[];U.merge(books,[{title:'Another',author:'A',completedAt:'2026-01-01T00:00:00Z',entries:[]}],uid);
 assert.equal(books[0].completedAt,'2026-01-01T00:00:00Z');
});
