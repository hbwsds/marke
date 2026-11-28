'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const N=require('../notion_export');
const {NotionService}=require('../notion_service');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
test('Notion page ID extracts both normal and url identifiers',()=>{
 assert.equal(N.pageId('https://www.notion.so/My-Notes-aabbccddeeff00112233445566778899?pvs=4'),'aabbccdd-eeff-0011-2233-445566778899');
 assert.equal(N.pageId('aabbccdd-eeff-0011-2233-445566778899'),'aabbccdd-eeff-0011-2233-445566778899');
 assert.throws(()=>N.pageId('not a page'));
});
test('Notion rich text splits long Unicode without truncation or unsafe chunks',()=>{
 const value='你好🌸世界'.repeat(1000),chunks=N.richText(value);assert.ok(chunks.length>1);
 assert.equal(chunks.map(x=>x.text.content).join(''),value);
 assert.ok(chunks.every(x=>Array.from(x.text.content).length<=1700));
});
test('Notion exporting updates changed entries, skips unchanged, preserves local deletions remotely',async()=>{
 const books=[{id:'a',title:'讀書筆記',author:'甲',entries:[{id:'1',type:'highlight',text:'摘錄甲'},{id:'2',type:'note',text:'筆記乙'}]}];
 const progress={parentPageId:'aabbccdd-eeff-0011-2233-445566778899',pages:{}};
 const requests=[],save=async()=>{},request=async(method,url,body)=>{
  requests.push({method,url,body});
  if(url==='/pages'&&method==='POST')return {id:'notion-book-1'};
  if(url==='/pages/notion-book-1'&&method==='GET')return {object:'page',id:'notion-book-1',archived:false};
  if(url==='/blocks/notion-book-1/children')return {results:body.children.map((_,i)=>({id:'notion-entry-'+(requests.length*10+i)}))};
  return {id:'success'};
 };
 let r=await N.syncBooks(books,progress,request,save);assert.deepEqual([r.booksCreated,r.added,r.updated],[1,2,0]);
 const original=requests.length;
 r=await N.syncBooks(books,progress,request,save);assert.equal(r.unchanged,2);assert.equal(requests.length,original+1); // page existence check
 books[0].entries[0].text='摘錄已修改';r=await N.syncBooks(books,progress,request,save);
 assert.equal(r.updated,1);assert.equal(r.added,0);assert.ok(requests.some(x=>x.url.startsWith('/blocks/notion-entry-')&&x.method==='PATCH'));
 books[0].entries.splice(0,1);r=await N.syncBooks(books,progress,request,save);assert.equal(r.added,0);assert.equal(r.updated,0);
 assert.ok(progress.pages.a.entries['1']);
});
test('Notion service never persists plaintext tokens and requires explicit auto-export opt-in',async()=>{
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'knotes-notion-'));
 try{
  const auth='ntn_1234567890_secret';
  const safeStorage={isAsyncEncryptionAvailable:async()=>true,encryptStringAsync:async s=>Buffer.from([...s].map(ch=>String.fromCharCode(ch.charCodeAt(0)^13)).join('')),
   decryptStringAsync:async buf=>({result:[...buf.toString()].map(ch=>String.fromCharCode(ch.charCodeAt(0)^13)).join('')})};
  let count=0;
  const fakeFetch=async(url,req)=>{count++;return {ok:true,status:200,json:async()=>({object:'page',id:'p'})};};
  const svc=new NotionService({app:{getPath:()=>folder},safeStorage,fetchImpl:fakeFetch,sleep:async()=>{}});
  await svc.init();assert.equal(svc.status().enabled,false);
  await svc.connect({token:auth,parent:'aabbccddeeff00112233445566778899'});
  assert.equal(svc.status().connected,true);assert.equal(svc.status().enabled,false);assert.equal(await svc.token(),auth);
  const stored=await fs.readFile(svc.configPath,'utf8');assert.ok(!stored.includes(auth));
  assert.deepEqual(await svc.sync([],false),{skipped:true});
  await svc.enable(true);assert.equal(svc.status().enabled,true);
  await svc.disconnect();assert.equal(svc.status().connected,false);
  assert.ok(count>0);
 }finally{await fs.rm(folder,{recursive:true,force:true});}
});

test('Notion re-creates a remotely deleted book page and all of its notes',async()=>{
 const book={id:'local-1',title:'復興飲食 2.0',entries:[{id:'note-1',type:'note',text:'測試'}]};
 const progress={parentPageId:'parent-123',pages:{'local-1':{pageId:'old-page',title:book.title,entries:{'note-1':{blockId:'old-block',hash:N.entryHash(book.entries[0])}}}}};
 const calls=[];let saved=0;
 const request=async(method,url,body)=>{
  calls.push([method,url]);
  if(method==='GET'&&url==='/pages/old-page')return {id:'old-page',archived:true};
  if(method==='POST'&&url==='/pages')return {id:'new-page'};
  if(method==='PATCH'&&url==='/blocks/new-page/children')return {results:[{id:'new-block'}]};
  throw Error('Unexpected call '+method+' '+url);
 };
 const result=await N.syncBooks([book],progress,request,async()=>{saved++;});
 assert.equal(result.booksCreated,1);assert.equal(result.added,1);
 assert.equal(progress.pages['local-1'].pageId,'new-page');
 assert.equal(progress.pages['local-1'].entries['note-1'].blockId,'new-block');
 assert.ok(saved>=3);
});
test('Notion 404 recreates deleted page but 403 never triggers duplicate creations',async()=>{
 const book={id:'local-1',title:'A',entries:[]};
 const state=()=>({parentPageId:'p',pages:{'local-1':{pageId:'old',title:'A',entries:{}}}});
 const progress=state();let posts=0;
 const result=await N.syncBooks([book],progress,async(method,url)=>{
  if(method==='GET')throw Error('Notion 頁面未授權給此連接，或頁面 ID 不正確 (404)');
  if(method==='POST'){posts++;return {id:'replacement'};}
 },async()=>{});
 assert.equal(posts,1);assert.equal(result.booksCreated,1);
 posts=0;
 await assert.rejects(N.syncBooks([book],state(),async(method)=>{
  if(method==='GET')throw Error('Notion 頁面未授權給此連接 (403)');
  if(method==='POST')posts++;
 },async()=>{}),/403/);
 assert.equal(posts,0);
});
