'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../reading_units');
const U=require('../library_utils');
let seq=0;const uid=()=>`generated-${++seq}`;
const h=(text,other={})=>({id:uid(),type:'highlight',text,...other});
const n=(text,other={})=>({id:uid(),type:'note',text,...other});
test('HTML legacy note adjacent to matching dated chapter is shown as tentative relation',()=>{
 const quote=h('A',{chapter:'第一部分',date:'2022-07-14',sourceKey:'src-q1'});
 const note=n('My reflection',{chapter:'第一部分',date:'2022-07-14'});
 const result=R.build([quote,note]);
 assert.equal(result.length,1);assert.equal(result[0].highlight,quote);
 assert.deepEqual(result[0].notes,[note]);assert.equal(result[0].inferred.has(note.id),true);
 assert.equal(note.parentHighlightKey,undefined); // not silently persisted
});
test('never infer an unrelated note with other chapter/date',()=>{
 const quote=h('A',{chapter:'第一部分',date:'2022-07-14'});
 const note=n('B',{chapter:'第二部分',date:'2022-07-15'});
 const result=R.build([quote,note]);assert.equal(result.length,2);assert.equal(result[1].highlight,null);
});
test('confirmed link attaches even when original entries are separated',()=>{
 const quote=h('A',{sourceKey:'src-one'}),other=h('B');const note=n('C',{parentHighlightKey:'src-one'});
 const result=R.build([quote,other,note]);assert.equal(result.length,2);assert.deepEqual(result[0].notes,[note]);assert.equal(result[0].inferred.size,0);
});
test('explicitly detached notes never become automatically linked again',()=>{
 const quote=h('A',{chapter:'C',date:'2022-01-01'}),note=n('B',{chapter:'C',date:'2022-01-01',linkDisabled:true});
 const result=R.build([quote,note]);assert.equal(result.length,2);
});
test('Kindle location overlap supports suggested association',()=>{
 const quote=h('A',{chapter:'C',date:'2026-08-28',location:'#9-11'});
 const note=n('B',{chapter:'C',date:'2026-08-28',location:'#10'});
 const result=R.build([quote,note]);assert.equal(result.length,1);
});
test('relationship fields survive merging and backup reimport',()=>{
 const list=[];
 U.merge(list,[{title:'A',author:'B',entries:[
  {type:'highlight',sourceKey:'src-hi',text:'Hello'},
  {type:'note',sourceKey:'src-no',text:'Thought',parentHighlightKey:'src-hi',linkDisabled:false}
 ]}],uid);
 assert.equal(list[0].entries[1].parentHighlightKey,'src-hi');
 const restored=[];
 U.merge(restored,JSON.parse(JSON.stringify(list)),uid);
 assert.equal(R.build(restored[0].entries).length,1);
});
