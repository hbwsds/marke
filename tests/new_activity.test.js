'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const U=require('../library_utils');
let seq=0;const uid=()=>`activity-${++seq}`;
const base=(title,entries)=>({title,author:'測試作者',entries});
const h=(key,text)=>({sourceKey:key,type:'highlight',text,date:'2026-11-15'});
const n=(key,text)=>({sourceKey:key,type:'note',text,date:'2026-11-15'});
test('new highlights and notes are flagged; duplicates never increment',()=>{
 const lib=[];
 let r=U.merge(lib,[base('A',[h('A-1','第一段'),n('A-2','第一個筆記')])],uid,{notify:true,now:1000});
 assert.equal(r.entriesAdded,2);assert.deepEqual(U.unreadCounts(lib[0]),{highlights:1,notes:1,total:2});
 r=U.merge(lib,[base('A',[h('A-1','第一段'),n('A-2','第一個筆記')])],uid,{notify:true,now:2000});
 assert.equal(r.entriesAdded,0);assert.equal(lib[0].lastNewAt,1000);
 assert.equal(U.unreadCounts(lib[0]).total,2);
});
test('newest books with unread activity float to top, untouched books retain original order',()=>{
 const lib=[];
 U.merge(lib,[base('舊書',[h('O-1','舊')])],uid);
 U.merge(lib,[base('新書甲',[h('A-1','A')])],uid,{notify:true,now:1000});
 U.merge(lib,[base('新書乙',[n('B-1','B')])],uid,{notify:true,now:2000});
 assert.deepEqual(U.prioritizedBooks(lib).map(x=>x.title),['新書乙','新書甲','舊書']);
 U.acknowledge(lib[2]);
 assert.deepEqual(U.prioritizedBooks(lib).map(x=>x.title),['新書甲','舊書','新書乙']);
});
test('reviewing marks only one book read; later new entry returns it to the top',()=>{
 const lib=[];
 U.merge(lib,[base('A',[n('A-1','note')]),base('B',[h('B-1','quote')])],uid,{notify:true,now:1000});
 assert.equal(U.acknowledge(lib[0]),1);
 assert.deepEqual(U.unreadSummary(lib),{books:1,highlights:1,notes:0,total:1});
 U.merge(lib,[base('A',[n('A-1','note'),n('A-2','new note')])],uid,{notify:true,now:3000});
 assert.equal(U.unreadCounts(lib[0]).total,1);
 assert.deepEqual(U.prioritizedBooks(lib).map(x=>x.title),['A','B']);
});
test('backup restoration preserves unread flags while legacy entries remain read',()=>{
 const lib=[];
 U.merge(lib,[{...base('A',[{...h('A-1','note'),unread:true}]),lastNewAt:555}],uid);
 U.merge(lib,[base('B',[h('B-1','old entry without unread')])],uid);
 assert.equal(U.unreadCounts(lib[0]).total,1);
 assert.equal(lib[0].lastNewAt,555);
 assert.equal(U.unreadCounts(lib[1]).total,0);
});
