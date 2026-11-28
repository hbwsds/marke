'use strict';
/** Open Knotes book-level review and book information helpers. */
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(root)root.OpenKnotesBookDetail=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
  const clean=s=>typeof s==='string'?s.trim():'';
  function validDate(value){
    if(typeof value!=='string')return '';
    const m=/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
    if(!m)return '';
    const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);
    const dt=new Date(Date.UTC(y,mo-1,d));
    return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d?`${m[1]}-${m[2]}-${m[3]}`:'';
  }
  function displayDate(value){const d=validDate(value);return d?d.replace(/-/g,'/'):'未記錄';}
  function counts(book){const items=Array.isArray(book?.entries)?book.entries:[];return {
    highlights:items.filter(e=>e&&e.type!=='note').length,
    notes:items.filter(e=>e&&e.type==='note').length
  };}
  function review(book){return clean(book?.reviewText);}
  function meta(book){const c=counts(book);return {
    highlights:c.highlights,notes:c.notes,
    added:displayDate(book?.addedAt),updated:displayDate(book?.updatedAt),
    hasAdded:!!validDate(book?.addedAt),hasUpdated:!!validDate(book?.updatedAt)
  };}
  function touched(book,when=new Date().toISOString()){book.updatedAt=when;return book;}
  return {clean,validDate,displayDate,counts,review,meta,touched};
});
