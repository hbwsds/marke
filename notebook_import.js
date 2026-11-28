'use strict';
// Offline-only importer for user-exported Kindle Notebook JSON (v1).
// Intentionally no network access and no browser/Amazon credentials.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.MarkeNotebookImport=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const tidy=s=>String(s??'').replace(/\u00a0/g,' ').trim();
 const normalize=s=>tidy(s).normalize('NFKC').toLocaleLowerCase().replace(/\s+/gu,'');
 const hash=s=>{let v=2166136261;for(const ch of String(s)){v^=ch.charCodeAt(0);v=Math.imul(v,16777619);}return(v>>>0).toString(16).padStart(8,'0');};
 const validAsin=s=>/^[A-Z0-9]{10}$/i.test(String(s||''))?String(s).toUpperCase():'';
 function verifyFormat(v){return !!v&&v.format==='marke-kindle-notebook'&&v.version===1&&Array.isArray(v.books);}
 function coverUrl(value){
  if(typeof value!=='string'||value.length>1000)return '';
  try{const u=new URL(value);
   if(u.protocol!=='https:'||!['m.media-amazon.com','images-na.ssl-images-amazon.com','images-eu.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'].includes(u.hostname)||!/^\/images\/(?:I|P)\//.test(u.pathname))return '';
   return u.href;
  }catch{return '';}
 }
 function cleanLoc(raw){
  if(Number.isSafeInteger(raw)&&raw>=0&&raw<=999999999)return String(raw);
  if(typeof raw==='string'&&/^\d{1,9}$/.test(raw.trim()))return raw.trim();
  return '';
 }
 const colors=new Set(['yellow','blue','pink','orange','green','purple','red','gray','dark_blue']);
 function parse(input){
  const v=typeof input==='string'?JSON.parse(input):input;
  if(!verifyFormat(v))throw Error('不是 Marke Kindle Notebook JSON（格式或版本不相符）');
  if(v.books.length>2000)throw Error('單份匯出不得超過 2000 本書');
  const books=[],issues=[];
  for(const [i,b] of v.books.entries()){
   if(!b||!validAsin(b.asin)||!Array.isArray(b.highlights)||b.highlights.length>20000){
    issues.push(`第 ${i+1} 本：ASIN 或書摘格式無效`);continue;
   }
   const title=tidy(b.title).slice(0,300),author=tidy(b.author).slice(0,200);
   if(!title){issues.push(`第 ${i+1} 本：缺少書名`);continue;}
   const entries=[];
   for(const [j,rec] of b.highlights.entries()){
    if(!rec||typeof rec!=='object'){issues.push(`《${title}》第 ${j+1} 條格式不正確`);continue;}
    const text=tidy(rec.text),note=tidy(rec.note);
    if(!text&&!note)continue;
    if(text.length>45000||note.length>45000){issues.push(`《${title}》第 ${j+1} 條超過單條文字上限`);continue;}
    const location=cleanLoc(rec.location),page=cleanLoc(rec.page);
    const chapter='',color=colors.has(rec.color)?rec.color:'';
    // Content hash ensures repeated exports remain idempotent while preserving
    // user-edited records. Identical text at different locations stays distinct.
    const locKey=location||('unknown-'+j);
    let parentHighlightKey='';
    if(text){
     parentHighlightKey=`notebook:${b.asin}:highlight:${locKey}:${hash(normalize(text))}`;
     entries.push({type:'highlight',text,location,page,chapter,color,sourceKey:parentHighlightKey});
    }
    if(note){
     entries.push({type:'note',text:note,location,page,chapter,sourceKey:`notebook:${b.asin}:note:${locKey}:${hash(normalize(note))}`,parentHighlightKey});
    }
   }
   if(entries.length)books.push({title,author,asin:validAsin(b.asin),notebookCoverUrl:coverUrl(b.coverUrl),entries});
  }
  if(!books.length)throw Error('檔案沒有可匯入的劃線或筆記，請確認 Notebook 已載入');
  if(Array.isArray(v.warnings)&&v.warnings.length)issues.push(`Amazon 匯出時有 ${v.warnings.length} 本書取得失敗，請檢查 JSON warnings。`);
  return {books,issues};
 }
 // Kindle's Clippings may express "146-148" while Notebook says "146".
 function locRange(raw){
  const match=String(raw||'').match(/(?:^|\D)(\d{1,9})(?:\s*[-–—~～]\s*(\d{1,9}))?/);
  if(!match)return null;
  const lo=Number(match[1]),hi=match[2]?Number(match[2]):lo;
  return {lo:Math.min(lo,hi),hi:Math.max(lo,hi)};
 }
 function sameLocation(a,b){
  const x=locRange(a),y=locRange(b);
  return !!x&&!!y&&x.lo<=y.hi&&y.lo<=x.hi;
 }
 function comparableTitle(s){return normalize(s)
  .replace(/\((?:traditional_chinese|simplified_chinese|japanese|english)edition\)$/ig,'')
  .replace(/[（(](?:繁體中文版|简体中文版|kindle版|電子版)[）)]$/igu,'')
  .replace(/[\p{P}\p{S}]/gu,'');}
 function findExistingBook(library,raw,U){
  const id=validAsin(raw.asin);
  if(id){const match=library.find(b=>!b.deletedAt&&validAsin(b.asin)===id);if(match)return match;}
  const exact=library.find(b=>!b.deletedAt&&U.sameBook(b,raw));if(exact)return exact;
  const title=comparableTitle(raw.title),author=comparableTitle(raw.author);
  if(!title||!author)return null;
  return library.find(b=>!b.deletedAt&&(!id||!b.asin||validAsin(b.asin)===id)&&comparableTitle(b.title)===title&&comparableTitle(b.author)===author)||null;
 }
 function equivalentEntry(existing,newEntry){
  if(existing.type!==newEntry.type||normalize(existing.text)!==normalize(newEntry.text))return false;
  if(existing.sourceKey===newEntry.sourceKey)return true;
  return sameLocation(existing.location,newEntry.location);
 }
 /** Avoid importing Notebook copies of existing My Clippings lines.
  * Only skip when *both* text and overlapping location agree, to avoid
  * accidentally removing repeated short highlights in different chapters. */
 function reconcile(existingBooks,incoming,U){
  let skipped=0;
  const books=incoming.map(raw=>{
   const existing=findExistingBook(existingBooks,raw,U);
   if(!existing)return {...raw};
   const current=[...existing.entries],mapping=new Map(),highlightRanges=new Map(),keep=[];
   for(const entry of raw.entries){
    let old=current.find(e=>equivalentEntry(e,entry));
    // Notebook associates a note with the highlight's *start* location;
    // My Clippings often records the same note at the highlight's *end*.
    if(!old&&entry.type==='note'&&entry.parentHighlightKey&&highlightRanges.has(entry.parentHighlightKey)){
      const span=highlightRanges.get(entry.parentHighlightKey);
      old=current.find(e=>e.type==='note'&&normalize(e.text)===normalize(entry.text)&&sameLocation(e.location,span));
    }
    if(old){
      mapping.set(entry.sourceKey,old.sourceKey||'');
      if(entry.type==='highlight')highlightRanges.set(entry.sourceKey,old.location);
      skipped++;continue;
    }
    keep.push({...entry});
    current.push(entry); // dedupe records repeated within one export.
   }
   for(const entry of keep)if(entry.parentHighlightKey&&mapping.has(entry.parentHighlightKey))entry.parentHighlightKey=mapping.get(entry.parentHighlightKey);
   // Teach the existing book its Notebook title/author alias without erasing
   // the locally edited display title or user-set metadata.
   raw.aliases=[...new Set([...U.aliases(raw),...U.aliases(existing)])];
   return {...raw,entries:keep};
  });
  return {books,skipped};
 }
 return {parse,verifyFormat,coverUrl,cleanLoc,sameLocation,comparableTitle,findExistingBook,reconcile};
});
