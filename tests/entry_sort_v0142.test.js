'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const Sort=require('../entry_sort');
const h=(id,date)=>({id,type:'highlight',date,text:id});
const n=(id,date)=>({id,type:'note',date,text:id});
const group=(id,date,notes=[],index=0)=>({highlight:h(id,date),notes,index});
test('date sort toggles oldest/newest, remains stable, and never mutates input',()=>{
 const units=[group('b','2025-11-01'),group('a','2022-07-14'),group('c','2024-01-05')];
 assert.deepEqual(Sort.sortUnits(units,'time-asc').map(u=>u.highlight.id),['a','c','b']);
 assert.deepEqual(Sort.sortUnits(units,'time-desc').map(u=>u.highlight.id),['b','c','a']);
 assert.deepEqual(units.map(u=>u.highlight.id),['b','a','c']);
});
test('note priority keeps attached notes with their own highlight; standalone notes are not labeled annotated highlights',()=>{
 const a=group('without','2020-01-01');
 const b=group('with','2018-01-01',[n('note','2026-01-01')]);
 const c={highlight:null,notes:[n('standalone','2019-01-01')]};
 const sorted=Sort.sortUnits([a,c,b],'notes-first');
 assert.deepEqual(sorted,[b,a,c]);
 assert.equal(sorted[0].notes[0].id,'note');
});
test('date uses associated highlight date rather than newly written note date',()=>{
 const a=group('old','2020-01-01',[n('recent','2026-10-01')]);
 const b=group('new','2025-01-01');
 assert.deepEqual(Sort.sortUnits([b,a],'time-asc'),[a,b]);
});
test('missing dates last and tied dates stable; invalid dates ignored',()=>{
 const a=group('no-date',''),b=group('dated1','2024年3月5日'),c=group('dated2','2024-03-05'),d=group('bad','2024-13-40');
 assert.equal(Sort.dateValue('2024-13-40'),null);
 assert.deepEqual(Sort.sortUnits([a,b,c,d],'time-asc'),[b,c,a,d]);
 assert.deepEqual(Sort.sortUnits([a,b,c,d],'time-desc'),[b,c,a,d]);
});
test('app includes the script, native protocol permission, controls, and transient failure status',()=>{
 assert.match(read('index.html'),/src="entry_sort\.js"/);
 assert.match(read('main.js'),/'entry_sort\.js'/);
 const js=read('renderer.js');
 for(const s of ['MarkeEntrySort.sortUnits(visible,entrySortMode)','reading-sort-row','有筆記優先','time-asc','time-desc'])assert.ok(js.includes(s));
 assert.match(js,/setStatus\(message,true,4500\)/);
 assert.match(read('styles.css'),/\.status\[hidden\]/);
 assert.match(read('i18n.js'),/"Anteckningar först"/);
 assert.equal(require('../package.json').version,'0.15.0');
 assert.match(js,/indexedDB\.open\('OpenKnotes_Reader',2\)/);
 assert.match(read('main.js'),/app\.setPath\('userData', legacyUserData\)/);
});
