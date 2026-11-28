'use strict';
// Pure data helpers shared between the Electron renderer and node:test.
(function (root, build) {
  const api = build();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OpenKnotesLibrary = api;
})(typeof globalThis !== 'undefined' ? globalThis : null, () => {
  const BookAuthors = typeof require==='function' ? require('./book_authors.js') : globalThis.MarkeBookAuthors;
  const trim = s => String(s ?? '').replace(/\u00a0/g,' ').trim();
  const norm = s => trim(s).toLocaleLowerCase().replace(/\s+/g,' ');
  function hash(s) { let h=2166136261; for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0'); }
  const bookKey = b => hash(norm(b.title)+'|'+norm(b.author));
  function aliases(b) { return [...new Set([bookKey(b), ...(Array.isArray(b.aliases)? b.aliases.filter(x=>typeof x==='string' && /^[0-9a-f]{8}$/.test(x)):[])])]; }
  function sameBook(a,b) {
    const asinA=/^[A-Z0-9]{10}$/i.test(String(a.asin||''))?String(a.asin).toUpperCase():'';
    const asinB=/^[A-Z0-9]{10}$/i.test(String(b.asin||''))?String(b.asin).toUpperCase():'';
    if(asinA&&asinB)return asinA===asinB;
    const keys=new Set(aliases(a));return aliases(b).some(k=>keys.has(k));
  }
  function tags(input) {
    let arr=Array.isArray(input)?input:String(input||'').split(/[,，、;；]/);
    return [...new Set(arr.map(trim).filter(Boolean).map(x=>x.slice(0,32)))].slice(0,20);
  }
  function safeCover(src) {
    return typeof src === 'string' && src.length < 3000000 && /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(src) ? src : '';
  }
  function entrySignature(e){return hash([e.type,e.text,e.chapter||'',e.date||'',e.location||''].map(norm).join('\u001e'));}
  function newEntry(raw, uid){return {
    id:uid(), sourceKey:raw.sourceKey||'', type:raw.type==='note'?'note':'highlight', text:String(raw.text||''),
    chapter:trim(raw.chapter), date:trim(raw.date), location:trim(raw.location), page:trim(raw.page), color:trim(raw.color).slice(0,24),
    recordedAt:trim(raw.recordedAt), tags:tags(raw.tags), edited:!!raw.edited, created:!!raw.created, unread:!!raw.unread,
    parentHighlightKey:trim(raw.parentHighlightKey).slice(0,300),linkDisabled:!!raw.linkDisabled
  };}
  // Persist unread flags per-entry: a book remains in the 'new activity' section
  // until the user explicitly marks that book as reviewed.
  function unreadCounts(book) {
    let highlights=0, notes=0;
    for(const e of (book.entries||[])) if(e.unread) {
      if(e.type==='note')notes++;else highlights++;
    }
    return {highlights,notes,total:highlights+notes};
  }
  function unreadSummary(library) {
    let books=0,highlights=0,notes=0;
    for(const book of library){
      if(book.deletedAt)continue;
      const n=unreadCounts(book);
      if(n.total){books++;highlights+=n.highlights;notes+=n.notes;}
    }
    return {books,highlights,notes,total:highlights+notes};
  }
  // Shelf order must not depend on unread state: acknowledging notes does not
  // make a recently active book jump back to its old position.
  const SHELF_SORT_MODES = Object.freeze(['activity_newest','activity_oldest','added_newest','added_oldest']);
  function parseShelfTime(value) {
    if(typeof value!=='string'||!value.trim())return 0;
    const timestamp=Date.parse(value);
    return Number.isFinite(timestamp)&&timestamp>0?timestamp:0;
  }
  function shelfTime(book,mode) {
    const added=parseShelfTime(book.addedAt);
    const fallback=added||parseShelfTime(book.updatedAt);
    if(mode.startsWith('added_'))return fallback;
    const activity=Number(book.lastNewAt);
    return Number.isFinite(activity)&&activity>0?activity:fallback;
  }
  function sortShelfBooks(library,mode='activity_newest') {
    const selected=SHELF_SORT_MODES.includes(mode)?mode:'activity_newest';
    const ascending=selected.endsWith('_oldest');
    return library.filter(book=>!book.deletedAt)
      .map((book,index)=>({book,index,time:shelfTime(book,selected)}))
      .sort((a,b)=>{
        // Unknown dates remain at the bottom, regardless of chosen direction.
        if(!a.time&&b.time)return 1;
        if(a.time&&!b.time)return -1;
        if(a.time!==b.time)return ascending?a.time-b.time:b.time-a.time;
        return a.index-b.index;
      }).map(item=>item.book);
  }
  function prioritizedBooks(library) {
    return library.filter(book=>!book.deletedAt).map((book,index)=>({book,index,unread:unreadCounts(book).total}))
      .sort((a,b)=>{
        if(!!a.unread!==!!b.unread)return a.unread?-1:1;
        if(a.unread && b.unread){
          const dt=(Number(b.book.lastNewAt)||0)-(Number(a.book.lastNewAt)||0);
          if(dt)return dt;
        }
        return a.index-b.index;
      }).map(x=>x.book);
  }
  function acknowledge(book) {
    let cleared=0;
    for(const e of book.entries||[]) if(e.unread){e.unread=false;cleared++;}
    return cleared;
  }
  function merge(library,incoming,uid,options={}) {
    const nowIso=new Date(Number(options.now)||Date.now()).toISOString();
    let booksAdded=0,entriesAdded=0,duplicates=0;
    for (const raw of incoming) {
      if(!raw || !trim(raw.title) || !Array.isArray(raw.entries)) continue;
      let b=library.find(x=>sameBook(x,raw));
      if(!b){
        // Preserve stable book IDs from JSON backups (collections refer to them).
        // Only suffix IDs when two distinct editions would otherwise collide.
        const previousId=typeof raw.id==='string'&&/^book-[a-zA-Z0-9_-]{6,100}$/.test(raw.id)?raw.id:'';
        const baseId=previousId||'book-'+bookKey(raw);
        let newId=baseId,attempt=0;
        while(library.some(x=>x.id===newId)){
          newId=baseId+'-'+hash(String(raw.asin||'edition')+'-'+(++attempt));
        }
        b={id:newId,title:trim(raw.title),author:trim(raw.author),asin:trim(raw.asin),
          authors:BookAuthors.forBook(raw),authorsEdited:!!raw.authorsEdited,
          category:trim(raw.category),tags:tags(raw.tags),bookTagsEdited:!!raw.bookTagsEdited,cover:safeCover(raw.cover),notebookCoverUrl:typeof raw.notebookCoverUrl==='string'?raw.notebookCoverUrl.slice(0,1000):'',
          aliases:aliases(raw),lastNewAt:Number(raw.lastNewAt)||0,deletedAt:trim(raw.deletedAt),completedAt:trim(raw.completedAt),
          addedAt:trim(raw.addedAt)|| (raw._legacyBackup?'':nowIso),updatedAt:trim(raw.updatedAt)|| (raw._legacyBackup?'':nowIso),
          reviewText:typeof raw.reviewText==='string'?raw.reviewText:'',reviewUpdatedAt:trim(raw.reviewUpdatedAt),
          chapterRanges:Array.isArray(raw.chapterRanges)?raw.chapterRanges:[],
          deletedSourceKeys:Array.isArray(raw.deletedSourceKeys)?raw.deletedSourceKeys.filter(x=>typeof x==='string'):[],entries:[]};
        library.push(b); booksAdded++;
      } else {
        b.aliases=[...new Set([...aliases(b),...aliases(raw)])];
        if(!b.asin && raw.asin)b.asin=trim(raw.asin);
        // A recent backup may carry an edited author list; old imports must not
        // erase the user's local changes or turn multiple authors into one name.
        if(!b.authorsEdited && raw.authorsEdited && Array.isArray(raw.authors)){
          b.authors=BookAuthors.forBook(raw);b.author=BookAuthors.display(b.authors);
          b.authorsEdited=true;
        } else if(!Array.isArray(b.authors)||!b.authors.length){
          b.authors=BookAuthors.forBook(b);
        }
        // Never overwrite local metadata or notes with an imported backup.
        if(!b.category)b.category=trim(raw.category);
        // A user-cleared tag list must stay empty even when old backups are imported.
        if(!b.bookTagsEdited && raw.bookTagsEdited){b.tags=tags(raw.tags);b.bookTagsEdited=true;}
        else if(!b.bookTagsEdited && (!Array.isArray(b.tags) || !b.tags.length))b.tags=tags(raw.tags);
        if(!b.cover)b.cover=safeCover(raw.cover);
        if(!b.notebookCoverUrl&&raw.notebookCoverUrl)b.notebookCoverUrl=String(raw.notebookCoverUrl).slice(0,1000);
        if(!b.completedAt)b.completedAt=trim(raw.completedAt);
        if(!b.addedAt && raw.addedAt)b.addedAt=trim(raw.addedAt);
        if(!b.updatedAt && raw.updatedAt)b.updatedAt=trim(raw.updatedAt);
        if(!b.reviewText && typeof raw.reviewText==='string')b.reviewText=raw.reviewText;
        if(!b.reviewUpdatedAt && raw.reviewUpdatedAt)b.reviewUpdatedAt=trim(raw.reviewUpdatedAt);
        if((!Array.isArray(b.chapterRanges)||!b.chapterRanges.length)&&Array.isArray(raw.chapterRanges))b.chapterRanges=raw.chapterRanges;
        if(!Array.isArray(b.deletedSourceKeys))b.deletedSourceKeys=[];
      }
      const seen=new Map(), existing=new Set([...b.entries.map(e=>e.sourceKey).filter(Boolean),...(b.deletedSourceKeys||[])]);
      const notify=!!(options.notify || raw._notifyNew);
      let addedUnread=false,addedToBook=0;
      for (const item of raw.entries) {
        if(!item || typeof item.text!=='string')continue;
        const sig=entrySignature(item), nth=(seen.get(sig)||0)+1;
        seen.set(sig,nth);
        const key=item.sourceKey || 'src-'+sig+'-'+nth;
        if(existing.has(key)){duplicates++;continue;}
        const entry=newEntry({...item,sourceKey:key,unread:notify||!!item.unread},uid);
        b.entries.push(entry);existing.add(key);entriesAdded++;addedToBook++;
        if(entry.unread)addedUnread=true;
      }
      if(addedToBook && !raw._legacyBackup)b.updatedAt=nowIso;
      if(addedUnread){
        b.lastNewAt=notify ? (Number(options.now)||Date.now()) : Math.max(Number(b.lastNewAt)||0,Number(raw.lastNewAt)||0);
      }
    }
    return {booksAdded,entriesAdded,duplicates};
  }
  return {trim,norm,hash,bookKey,aliases,sameBook,tags,safeCover,entrySignature,merge,unreadCounts,unreadSummary,prioritizedBooks,SHELF_SORT_MODES,sortShelfBooks,acknowledge};
});
