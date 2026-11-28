'use strict';
// Bridge the *already hand-reviewed* Lab TEST_ONLY SQLite records to Marke's
// standard book/entry shape. Pure functions, no disk writes and no KFX decode.
(function(root,build){
 const api=build(); if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.MarkeLabMobiBridge=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const str=x=>typeof x==='string'?x.trim():'';
 const goodText=s=>str(s).length>=2;
 function isDisplayableKindleScan(book){
  return !!(str(book?.title)&&str(book?.author)&&Array.isArray(book?.entries)&&
    book.entries.some(e=>e?.type==='highlight'&&goodText(e.text)));
 }
 // FIX4: Pure preflight for a local KSDK database snapshot. Never returns
 // note-only, KFX, or authorless books as eligible for shelf insertion.
 function previewLocalKindleScan(books){
  if(!Array.isArray(books)||books.length>100000)throw Error('Kindle 註記書籍數量異常');
  const result={books:books.length,highlights:0,notes:0,eligibleBooks:0,eligibleHighlights:0,eligibleNotes:0,skippedBooks:0};
  for(const book of books){
   const entries=Array.isArray(book?.entries)?book.entries:[];
   result.highlights+=Number(book?.totals?.highlights)||entries.filter(e=>e?.type==='highlight').length;
   result.notes+=Number(book?.totals?.notes)||entries.filter(e=>e?.type==='note').length;
   if(!isDisplayableKindleScan(book)){result.skippedBooks++;continue;}
   result.eligibleBooks++;
   result.eligibleHighlights+=entries.filter(e=>e?.type==='highlight'&&goodText(e.text)).length;
   result.eligibleNotes+=entries.filter(e=>e?.type==='note'&&goodText(e.text)).length;
  }
  return result;
 }
 function isIncompleteLegacyKindle(book){
  if(!book||!(book.kindlePlaceholder||book.kindleKey||/^待辨識 Kindle 書籍/.test(str(book.title))))return false;
  return !isDisplayableKindleScan(book);
 }
 const validRecord=r=>r&&typeof r==='object'&&str(r.key)===`${str(r.book_id)}|highlight|${str(r.annotation_id)}`&&
   str(r.title)&&str(r.author)&&str(r.source_sha256).length===64&&/^[a-f0-9]{64}$/i.test(str(r.source_sha256))&&
   str(r.annotation_id).startsWith('kindle.highlight-')&&goodText(r.quote_text)&&
   Number.isSafeInteger(Number(r.start_pos))&&Number.isSafeInteger(Number(r.end_pos))&&
   Number(r.end_pos)>Number(r.start_pos)&&Number(r.start_pos)>=0&&
   str(r.quote_text).length<100000&&str(r.note_text).length<50000;
 function fromReviewedRows(rows){
  if(!Array.isArray(rows)||rows.length>1000)throw Error('測試紀錄數量異常');
  const byId=new Map();let skipped=0,highlights=0,notes=0;
  for(const r of rows){
   if(!validRecord(r)){skipped++;continue;}
   const id=str(r.book_id),title=str(r.title),author=str(r.author),asin=str(r.asin);
   let b=byId.get(id);
   if(b&&([title,author,asin,str(r.source_sha256)].some((v,i)=>v!==b._idFields[i]))){skipped++;continue;}
   if(!b){b={title,author,asin,entries:[],_idFields:[title,author,asin,str(r.source_sha256)]};byId.set(id,b);}
   const prefix=`kindle-sqlite:${asin}:${str(r.annotation_id)}`;
   const quoteKey=prefix+':highlight';
   b.entries.push({type:'highlight',text:str(r.quote_text),location:`#${str(r.start_pos)}-${str(r.end_pos)}`,
      date:str(r.created_utc).slice(0,10),sourceKey:quoteKey});highlights++;
   if(str(r.note_text)){
    const nid=str(r.note_id)||`${str(r.annotation_id)}-attached`;
    b.entries.push({type:'note',text:str(r.note_text),location:`#${str(r.end_pos)}`,
      date:str(r.modified_utc).slice(0,10),sourceKey:`kindle-sqlite:${asin}:${nid}:note`,parentHighlightKey:quoteKey});notes++;
   }
  }
  return {books:[...byId.values()].map(({_idFields,...rest})=>rest),highlights,notes,skipped};
 }
 function chooseExisting(library,raw,U){
  const title=str(raw.title).toLocaleLowerCase(),author=str(raw.author).toLocaleLowerCase();
  const rawAsin=str(raw.asin).toLocaleLowerCase();
  // Protect different editions carrying different, known identifiers even
  // when their titles/authors are identical; match UUID-sized Lab IDs too.
  const exact=rawAsin&&library.find(b=>!b.deletedAt&&str(b.asin).toLocaleLowerCase()===rawAsin);
  if(exact)return {book:exact,conflict:false};
  const matched=library.find(b=>!b.deletedAt&&U.sameBook(b,raw));
  if(matched&&rawAsin&&str(matched.asin)&&str(matched.asin).toLocaleLowerCase()!==rawAsin)
   return {book:null,conflict:true};
  const sameLabel=library.find(b=>!b.deletedAt&&str(b.title).toLocaleLowerCase()===title&&str(b.author).toLocaleLowerCase()===author);
  if(sameLabel&&rawAsin&&str(sameLabel.asin)&&str(sameLabel.asin).toLocaleLowerCase()!==rawAsin)
   return {book:null,conflict:true};
  return {book:matched||null,conflict:false};
 }
 function plan(library,books,U){
  const counts={add:0,duplicate:0,noteConflict:0,quoteConflict:0,protectedNotes:0,bookConflict:0};
  for(const raw of books){
   const selected=chooseExisting(library,raw,U);
   if(selected.conflict){counts.bookConflict+=raw.entries.length;continue;}
   const b=selected.book;
   const previous=new Map((b?.entries||[]).filter(e=>e.sourceKey).map(e=>[e.sourceKey,e]));
   const deleted=new Set(b?.deletedSourceKeys||[]);
   for(const item of raw.entries){
    if(deleted.has(item.sourceKey)){counts.duplicate++;continue;}
    const prior=previous.get(item.sourceKey);
    if(!prior){counts.add++;continue;}
    if(prior.text===item.text){counts.duplicate++;continue;}
    if(item.type==='note'){
     if(prior.edited||prior.created){counts.protectedNotes++;continue;}
     counts.noteConflict++;
    }else counts.quoteConflict++;
   }
  }
  return counts;
 }
 // Per-highlight status for the import preview list. One row = one highlight plus
 // its attached notes. Uses the same identity and protection rules as plan()/apply(),
 // so a row offered as "new" is exactly what apply() will add.
 //   row.action: 'add' (new highlight), 'addNote' (highlight already in library,
 //   Kindle has a new note), 'updateNote' (an unedited library note differs from
 //   Kindle), or 'none' (nothing to import: duplicate, deleted, protected, conflict).
 function reviewItems(library,books,U){
  const out={books:[],selectable:0,preselected:0,rows:0};
  for(const raw of books){
   const selected=chooseExisting(library,raw,U);
   const existing=selected.book;
   const deletedBook=!selected.conflict&&!existing&&library.some(v=>v.deletedAt&&U.sameBook(v,raw));
   const previous=new Map((existing?.entries||[]).filter(e=>e.sourceKey).map(e=>[e.sourceKey,e]));
   const deleted=new Set(existing?.deletedSourceKeys||[]);
   const notesByParent=new Map();
   for(const e of raw.entries){
    if(e.type!=='note')continue;
    if(!notesByParent.has(e.parentHighlightKey))notesByParent.set(e.parentHighlightKey,[]);
    notesByParent.get(e.parentHighlightKey).push(e);
   }
   const blocked=selected.conflict?'bookConflict':deletedBook?'deletedBook':'';
   const rows=[];
   for(const h of raw.entries){
    if(h.type!=='highlight')continue;
    const notes=(notesByParent.get(h.sourceKey)||[]).map(n=>{
     if(deleted.has(n.sourceKey))return {entry:n,status:'deleted'};
     const prior=previous.get(n.sourceKey);
     if(!prior)return {entry:n,status:'new'};
     if(prior.text===n.text)return {entry:n,status:'duplicate'};
     if(prior.edited||prior.created)return {entry:n,status:'protected'};
     return {entry:n,status:'changed'};
    });
    let status=blocked;
    if(!status){
     if(deleted.has(h.sourceKey))status='deleted';
     else{
      const prior=previous.get(h.sourceKey);
      status=!prior?'new':prior.text===h.text?'duplicate':'quoteConflict';
     }
    }
    let action='none';
    if(status==='new')action='add';
    else if(status==='duplicate'){
     if(notes.some(n=>n.status==='new'))action='addNote';
     else if(notes.some(n=>n.status==='changed'))action='updateNote';
    }
    const row={key:h.sourceKey,highlight:h,notes,status,action,
      selectable:action!=='none',preselected:action==='add'||action==='addNote'};
    rows.push(row);out.rows++;
    if(row.selectable)out.selectable++;
    if(row.preselected)out.preselected++;
   }
   out.books.push({title:raw.title,author:raw.author,asin:raw.asin,blocked,inLibrary:!!existing,rows,source:raw});
  }
  return out;
 }
 function apply(library,books,U,uid,{allowNotes=false}={}){
  // All mutations happen only in the caller's isolated IndexedDB-backed library.
  // Existing quote text, manually edited notes, and deleted source keys are protected.
  const result={added:0,updated:0,duplicate:0,quoteConflict:0,skippedConflicts:0};
  const timestamp=new Date().toISOString();
  for(const raw of books){
   const selected=chooseExisting(library,raw,U);
   if(selected.conflict){result.skippedConflicts+=raw.entries.length;continue;}
   let existing=selected.book;
   // Don't resurrect a deleted book or import over an unrelated book with same ASIN.
   if(!existing&&library.some(v=>v.deletedAt&&U.sameBook(v,raw))){result.skippedConflicts+=raw.entries.length;continue;}
   if(!existing){
    const merged=U.merge(library,[{...raw,entries:[]}],uid);
    if(merged.booksAdded!==1)throw Error('無法安全建立書籍');
    existing=chooseExisting(library,raw,U).book;
   }
   if(!existing)throw Error('無法確認書籍 ID');
   const insertRaw={...raw,title:existing.title,author:existing.author};
   const seen=new Map(existing.entries.map(e=>[e.sourceKey,e]));
   const deleted=new Set(existing.deletedSourceKeys||[]);
   for(const e of raw.entries){
    if(deleted.has(e.sourceKey)){result.skippedConflicts++;continue;}
    const old=seen.get(e.sourceKey);
    if(old){
     if(old.text===e.text){result.duplicate++;continue;}
     if(e.type==='note'&&!old.edited&&!old.created&&allowNotes){old.text=e.text;result.updated++;existing.updatedAt=timestamp;}
     else if(e.type==='note')result.skippedConflicts++;
     else result.quoteConflict++;
    }else{
     const merged=U.merge(library,[{...insertRaw,entries:[e]}],uid,{notify:true});
     if(merged.entriesAdded===1){result.added++;seen.set(e.sourceKey,existing.entries.find(v=>v.sourceKey===e.sourceKey));}
     else result.skippedConflicts++;
    }
   }
  }
  return result;
 }
 return {isDisplayableKindleScan,previewLocalKindleScan,isIncompleteLegacyKindle,fromReviewedRows,plan,reviewItems,apply};
});
