'use strict';
// USB scan copies only the Kindle books that carry highlights, remembers which Kindle
// file is which book, and on later scans copies only books that are new or changed.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {scanKindleSqliteMtp,readListing}=require('../kindle_sqlite_mtp');
const {fakeKindle}=require('./helpers/fake_kindle_mtp');

// A shelf of 30 sideloaded books. Book identity comes from readBook (stands in for the MOBI header).
function shelf(){
 const books=[];
 for(let i=0;i<28;i++)books.push({rel:`Author ${i}/Filler Book ${String(i).padStart(2,'0')}.azw3`,data:Buffer.alloc(200,i),id:{asin:`uuid-filler-${i}`,title:`Filler ${i}`}});
 books.push({rel:'Gao Qiu Qin Wang Hang Hai Ji - Se Ze Long Yan.azw3',data:Buffer.alloc(220,90),id:{asin:'uuid-gao',title:'高丘親王航海記'}});
 books.push({rel:'Chinese/愛人隨風而來.mobi',data:Buffer.alloc(230,91),id:{asin:'uuid-airen',title:'愛人隨風而來'},modified:'2026-11-17T10:00:00Z'});
 return books;
}
// Highlights exist for two sideloaded books and one store book (KFX, never in documents).
const groups=()=>[
 {asin:'uuid-gao',guid:'Gao_Qiu_Qin_Wang_Hang_Hai_Ji:4CC3DC17',records:[{type:'highlight'}]},
 {asin:'uuid-airen',guid:'Ai_Ren_Sui_Feng_Er_Lai:FC09D865',records:[{type:'highlight'},{type:'note'}]},
 {asin:'B0DZBM8GNR',guid:'CR!XPW996HWMQ4K3SD3X5RNT80HFNSA',records:[{type:'highlight'}]},
 {asin:'uuid-filler-3',guid:'Filler_3:0000',records:[{type:'most_recent_read'}]}
];
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'marke-selective-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const tmpRoot=path.join(root,'tmp'),cacheDir=path.join(root,'cache');fs.mkdirSync(tmpRoot);
 return {tmpRoot,cacheDir};
}
async function scan(books,{tmpRoot,cacheDir},extra={}){
 const calls=[];let files=[];
 const byData=new Map(books.map(b=>[b.data.toString('hex'),b.id]));
 const result=await scanKindleSqliteMtp({forceWindows:true,tmpRoot,cacheDir,exec:fakeKindle({device:'Kindle PW',books,calls}),
  parser:groups,readBook:file=>byData.get(fs.readFileSync(file).toString('hex'))||null,
  converter:(g,bookFiles)=>{files=bookFiles;return [];},...extra});
 return {result,calls,files,copied:calls.filter(c=>c.mode==='copy').flatMap(c=>c.rels)};
}

test('first scan copies only what is needed and stops once every highlighted book is found',async t=>{
 const env=setup(t);
 const {result,calls,files,copied}=await scan(shelf(),env);
 assert.equal(result.found,true);
 // The file named like the Kindle ID goes first; the Chinese-named book is found by checking the rest.
 assert.equal(calls[1].rels[0],'Gao Qiu Qin Wang Hang Hai Ji - Se Ze Long Yan.azw3');
 assert.equal(files.length,2);
 assert.ok(copied.length<30,'must not copy the whole shelf when it can stop early');
 assert.equal(result.mtpDetails.annotated,2,'store books are not looked for among sideloaded files');
 assert.equal(result.mtpDetails.ready,2);
 assert.equal(result.mtpDetails.unresolved,0);
 // Only the two highlighted books are kept on the PC; the others are only remembered by identity.
 const kept=fs.readdirSync(env.cacheDir).filter(f=>f!=='index.json');
 assert.equal(kept.length,2);
 assert.equal(fs.readdirSync(env.tmpRoot).length,0,'temporary copies are removed');
});

test('second scan with nothing changed copies nothing and reuses the kept books',async t=>{
 const env=setup(t),books=shelf();
 await scan(books,env);
 const {result,calls,files}=await scan(books,env);
 assert.deepEqual(calls.map(c=>c.mode),['list']);
 assert.equal(result.mtpDetails.reused,2);
 assert.equal(files.length,2);
 assert.ok(files.every(f=>f.startsWith(env.cacheDir)));
});

test('a changed book is copied again; a removed book is forgotten with its copy',async t=>{
 const env=setup(t),books=shelf();
 await scan(books,env);
 const changed=books.map(b=>b.id.asin==='uuid-gao'?{...b,modified:'2026-11-28T09:00:00Z'}:b).filter(b=>b.id.asin!=='uuid-airen');
 const {result,copied}=await scan(changed,env);
 // The changed book goes first; the removed book still has highlights, so unchecked files are searched once.
 assert.equal(copied[0],'Gao Qiu Qin Wang Hang Hai Ji - Se Ze Long Yan.azw3');
 assert.equal(result.mtpDetails.copied,1);
 assert.equal(result.mtpDetails.unresolved,1);
 const index=JSON.parse(fs.readFileSync(path.join(env.cacheDir,'index.json'),'utf8'));
 assert.equal(Object.keys(index.files).some(k=>k.includes('愛人隨風而來')),false);
 // Only the new copy of the changed book is kept; the old copy and the removed book's copy are gone.
 assert.equal(fs.readdirSync(env.cacheDir).filter(f=>f!=='index.json').length,1);
});

test('a highlighted book no longer on the Kindle is looked for once, not on every scan',async t=>{
 const env=setup(t),books=shelf().filter(b=>b.id.asin!=='uuid-airen');
 const first=await scan(books,env);
 assert.equal(first.copied.length,29,'every unknown file is checked once');
 assert.equal(first.result.mtpDetails.unresolved,1);
 const second=await scan(books,env);
 assert.deepEqual(second.calls.map(c=>c.mode),['list']);
});

test('when time runs out, the rest is checked on the next scan',async t=>{
 const env=setup(t),books=shelf().map(b=>b.id.asin==='uuid-airen'?{...b,modified:'2026-10-01T00:00:00Z'}:b);
 let clock=0;const now=()=>clock;
 const exec=fakeKindle({device:'Kindle PW',books});
 const byData=new Map(books.map(b=>[b.data.toString('hex'),b.id]));
 const readBook=file=>{clock+=60000;return byData.get(fs.readFileSync(file).toString('hex'))||null;};
 const first=await scanKindleSqliteMtp({forceWindows:true,...env,exec,parser:groups,readBook,converter:()=>[],now,timeBudgetMs:5*60000,batchSize:5});
 assert.ok(first.mtpDetails.pending>0);
 assert.equal(first.mtpDetails.unresolved,1);
 clock=0;
 const second=await scanKindleSqliteMtp({forceWindows:true,...env,exec,parser:groups,readBook,converter:()=>[],now,timeBudgetMs:60*60000,batchSize:5});
 assert.equal(second.mtpDetails.unresolved,0);
 assert.equal(second.mtpDetails.reused,1);
});

test('the book list from the Kindle is validated',()=>{
 const list=readListing('﻿'+JSON.stringify([
  {rel:'Good/Book.azw3',size:10,modified:'2026-11-01T00:00:00Z'},{rel:'../escape.mobi'},{rel:'a\\b.mobi'},
  {rel:'notes.txt'},{rel:'Good/Book.azw3'},{rel:'x.MOBI',size:-5}]));
 assert.deepEqual(list.map(x=>x.rel),['Good/Book.azw3','x.MOBI']);
 assert.equal(list[1].size,0);
 assert.deepEqual(readListing('not json'),[]);
});
