'use strict';
// Independently written grouping & state helpers for Open Knotes navigation.
(function (root, factory) {
 const api=factory();
 if(typeof module!=='undefined' && module.exports)module.exports=api;
 if(root)root.OpenKnotesSections=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const BookAuthors = typeof require==='function' ? require('./book_authors.js') : globalThis.MarkeBookAuthors;
 const active = lib => (Array.isArray(lib)?lib:[]).filter(b=>!b.deletedAt);
 const deleted = lib => (Array.isArray(lib)?lib:[]).filter(b=>!!b.deletedAt);
 const text=s=>String(s??'').trim();
 function authors(lib){const m=new Map();for(const b of active(lib)){const names=BookAuthors.forBook(b);for(const name of names.length?names:['作者未提供']){if(!m.has(name))m.set(name,[]);m.get(name).push(b);}}return [...m.entries()].map(([name,books])=>({name,books,count:books.length})).sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));}
 function tags(lib){const m=new Map();for(const b of active(lib)){for(const t of new Set((Array.isArray(b.tags)?b.tags:[]).map(text).filter(Boolean))){if(!m.has(t))m.set(t,{name:t,books:[],entries:[]});m.get(t).books.push(b);}for(const e of (b.entries||[])){for(const t of new Set((Array.isArray(e.tags)?e.tags:[]).map(text).filter(Boolean))){if(!m.has(t))m.set(t,{name:t,books:[],entries:[]});m.get(t).entries.push({book:b,entry:e});}}}return [...m.values()].sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));}
 // Book-wide labels only. Legacy category is shown until a user explicitly saves labels.
 // This avoids mutating the historical category and protects a deliberate empty label list.
 function bookTagsFor(book){
   if(!book||typeof book!=='object')return [];
   const current=Array.isArray(book.tags)?book.tags:[];
   const list=book.bookTagsEdited?current:[book.category,...current];
   const seen=new Set(),result=[];
   for(const item of list){
     const label=text(item).slice(0,32),key=label.toLocaleLowerCase();
     if(label&&!seen.has(key)){seen.add(key);result.push(label);}
     if(result.length>=20)break;
   }
   return result;
 }
 function bookTags(lib){
   const grouped=new Map();
   for(const book of active(lib))for(const name of bookTagsFor(book)){
     const key=name.toLocaleLowerCase();
     if(!grouped.has(key))grouped.set(key,{name,books:[]});
     grouped.get(key).books.push(book);
   }
   return [...grouped.values()].sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));
 }
 // Move an existing collection to the target's current position, without changing
 // the underlying collections or their assigned book IDs. Order survives JSON export.
 function reorderCollections(collections,sourceId,targetId){
   const items=Array.isArray(collections)?collections:[];
   const from=items.findIndex(c=>c?.id===sourceId),to=items.findIndex(c=>c?.id===targetId);
   if(from<0||to<0||from===to)return items.slice();
   const copy=items.slice(),[moved]=copy.splice(from,1);
   copy.splice(to,0,moved);
   return copy;
 }
 // Statistics are derived from actual stored records. Never guess reading time.
 function bookStats(books){
   const items=Array.isArray(books)?books:[];
   let highlights=0,notes=0,latestBook=null,latestAt='',latestTimestamp=-Infinity;
   for(const book of items){
     for(const entry of (Array.isArray(book?.entries)?book.entries:[])){
       if(entry?.type==='highlight')highlights++;
       if(entry?.type==='note')notes++;
     }
     const at=String(book?.updatedAt||'');
     const timestamp=Date.parse(at);
     if(/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(at) && Number.isFinite(timestamp) && timestamp>latestTimestamp){
       latestAt=at;latestBook=book;latestTimestamp=timestamp;
     }
   }
   return {books:items.length,highlights,notes,latestBook,latestAt};
 }
 function recentGroups(workspace){const items=Array.isArray(workspace?.importEvents)?workspace.importEvents:[];const map=new Map();for(const event of items){const date=String(event.at||'').slice(0,10);if(!/^\d{4}-\d\d-\d\d$/.test(date))continue;if(!map.has(date))map.set(date,[]);map.get(date).push(event);}return [...map.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([date,events])=>({date,events,added:events.reduce((sum,x)=>sum+(Number(x.count)||0),0)}));}
 function authorKey(name){return text(name).toLocaleLowerCase().replace(/\s+/g,' ').slice(0,160);}
 function normalizeAuthorImages(raw){
   const out=Object.create(null);
   if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
   for(const [name,record] of Object.entries(raw).slice(0,200)){
     const key=authorKey(name);if(!key||!record||typeof record!=='object')continue;
     const src=record.src;
     if(typeof src!=='string'||src.length>850000||!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src))continue;
     out[key]={src,shape:record.shape==='square'?'square':'portrait'};
   }
   return out;
 }
 function normalizeWorkspace(raw){return {collections:Array.isArray(raw?.collections)?raw.collections.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string').map(x=>({id:x.id,name:x.name.slice(0,60),bookIds:[...new Set(Array.isArray(x.bookIds)?x.bookIds.filter(y=>typeof y==='string'):[])]})).slice(0,500):[],importEvents:Array.isArray(raw?.importEvents)?raw.importEvents.filter(x=>x&&typeof x.at==='string').slice(-300):[],authorImages:normalizeAuthorImages(raw?.authorImages)};}
 function moveToTrash(book,now=new Date().toISOString()){book.deletedAt=now;return book;}
 function restore(book){book.deletedAt='';return book;}
 function createImportEvent({source,count,books,now=new Date().toISOString()}) {return {id:'import-'+now+'-'+Math.random().toString(36).slice(2,7),at:now,source:String(source||'匯入'),count:Number(count)||0,books:[...new Set((books||[]).map(x=>text(x)).filter(Boolean))].slice(0,100)};}
 return {active,deleted,authors,tags,bookTags,bookTagsFor,reorderCollections,bookStats,recentGroups,authorKey,normalizeAuthorImages,normalizeWorkspace,moveToTrash,restore,createImportEvent};
});
