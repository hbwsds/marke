'use strict';
// v0.18.0 RC1: pure, read-only Kindle preview preparation.
// Only complete MOBI highlights and their attached notes may be offered for
// explicit human verification. KFX, unidentified, and note-only rows are skipped.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.MarkeKindleRCSafety=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const str=x=>typeof x==='string'?x.trim():'';
 function prepare(books){
  if(!Array.isArray(books)||books.length>10000)throw Error('Kindle 書籍數量異常');
  const result={totalBooks:books.length,totalHighlights:0,totalNotes:0,skippedBooks:0,
    eligibleBooks:0,eligibleHighlights:0,eligibleNotes:0,eligible:[]};
  for(const raw of books){
   const items=Array.isArray(raw?.entries)?raw.entries:[];
   result.totalHighlights+=Number(raw?.totals?.highlights)||items.filter(x=>x?.type==='highlight').length;
   result.totalNotes+=Number(raw?.totals?.notes)||items.filter(x=>x?.type==='note').length;
   const title=str(raw?.title),author=str(raw?.author),asin=str(raw?.asin);
   if(!title||!author||!asin||title.length>400||author.length>240||asin.length>120){result.skippedBooks++;continue;}
   const seen=new Set(),highlights=[];
   for(const e of items){
    if(e?.type!=='highlight'||str(e.text).length<2||str(e.text).length>100000)continue;
    if(!str(e.sourceKey).startsWith(`kindle-sqlite:${asin}:`)||!str(e.sourceKey).endsWith(':highlight'))continue;
    if(seen.has(e.sourceKey))continue;
    seen.add(e.sourceKey);
    highlights.push({...e,type:'highlight',text:str(e.text)});
   }
   if(!highlights.length){result.skippedBooks++;continue;}
   const linked=new Set(highlights.map(x=>x.sourceKey));
   const notes=[];
   for(const e of items){
    if(e?.type!=='note'||!linked.has(e.parentHighlightKey)||!str(e.text)||str(e.text).length>50000)continue;
    if(!str(e.sourceKey).startsWith(`kindle-sqlite:${asin}:`)||!str(e.sourceKey).endsWith(':note')||seen.has(e.sourceKey))continue;
    seen.add(e.sourceKey);notes.push({...e,type:'note',text:str(e.text)});
   }
   result.eligibleBooks++;result.eligibleHighlights+=highlights.length;result.eligibleNotes+=notes.length;
   result.eligible.push({title,author,asin,entries:[...highlights,...notes]});
  }
  // No upper limit: the reader reviews everything in one preview list
  // (renderer: openKindleImportPreview), so nothing is silently omitted.
  return result;
 }
 function reviewedSubset(book,approvedKeys){
  const accepted=new Set(approvedKeys);
  const quotes=book.entries.filter(e=>e.type==='highlight'&&accepted.has(e.sourceKey));
  const parents=new Set(quotes.map(e=>e.sourceKey));
  const notes=book.entries.filter(e=>e.type==='note'&&parents.has(e.parentHighlightKey));
  return quotes.length?{...book,entries:[...quotes,...notes]}:null;
 }
 return {prepare,reviewedSubset};
});
