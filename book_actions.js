'use strict';
/** Independently written book export formatters: no Knotes proprietary code. */
(function(root,factory){
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.OpenKnotesBookActions=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const text=s=>String(s??'');
 const clean=s=>text(s).replace(/\r\n?/g,'\n').trim();
 const escapeHtml=s=>text(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 const fileName=s=>(clean(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'').replace(/[. ]+$/g,'').slice(0,75)||'未命名書籍');
 const getEntries=book=>(Array.isArray(book?.entries)?book.entries:[]).filter(e=>e&&typeof e.text==='string');
 function bookInfo(book){
   const entries=getEntries(book),h=entries.filter(e=>e.type!=='note').length,n=entries.length-h;
   return `《${clean(book.title)||'未命名書籍'}》\n作者：${clean(book.author)||'作者未提供'}\n${h} 條書摘 · ${n} 條筆記`;
 }
 function formatMeta(e){
   return [e.chapter,e.page?`第 ${e.page} 頁`:'',e.location?`位置 ${e.location}`:'',e.date||''].map(clean).filter(Boolean).join(' · ');
 }
 function toTxt(book){
   const out=[bookInfo(book),'',...getEntries(book).flatMap(e=>[
     `${e.type==='note'?'【筆記】':'【書摘】'}${formatMeta(e)?' '+formatMeta(e):''}`,
     clean(e.text),'','---',''])];
   if(clean(book.reviewText))out.push('【書評】','',clean(book.reviewText),'');
   return out.join('\n').trimEnd()+'\n';
 }
 function mdEscape(s){return clean(s).replace(/\\/g,'\\\\').replace(/([*_[\]`])/g,'\\$1');}
 function toMarkdown(book){
   const out=[`# ${mdEscape(book.title)}`,'',`**作者：** ${mdEscape(book.author||'作者未提供')}`,''];
   for(const e of getEntries(book)){
     out.push(`### ${e.type==='note'?'筆記':'書摘'}${formatMeta(e)?' · '+mdEscape(formatMeta(e)):''}`,'');
     if(e.type==='note')out.push(...clean(e.text).split('\n').map(s=>mdEscape(s)));
     else out.push(...clean(e.text).split('\n').map(s=>'> '+mdEscape(s)));
     out.push('');
   }
   if(clean(book.reviewText))out.push('## 書評','',...clean(book.reviewText).split('\n').map(mdEscape),'');
   return out.join('\n').trimEnd()+'\n';
 }
 function toHtml(book){
   const entries=getEntries(book).map(e=>{
     const meta=formatMeta(e);
     return `<article class="${e.type==='note'?'note':'highlight'}"><div class="meta">${e.type==='note'?'筆記':'書摘'}${meta?' · '+escapeHtml(meta):''}</div><p>${escapeHtml(clean(e.text)).replace(/\n/g,'<br>')}</p></article>`;
   }).join('\n');
   const review=clean(book.reviewText)?`<section class="book-review"><h2>書評</h2><p>${escapeHtml(clean(book.reviewText)).replace(/\n/g,'<br>')}</p></section>`:'';
   return `<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(book.title||'閱讀筆記')}</title><style>body{font:16px/1.7 "Microsoft YaHei",sans-serif;max-width:760px;margin:40px auto;padding:0 24px;color:#243044}h1{font-weight:600}.byline{color:#78869b}article{break-inside:avoid;background:#f8f9fb;margin:18px 0;padding:17px 20px;border-left:4px solid #9ebce5}.note{border-left-color:#b69bcf}.meta{color:#778399;font-size:12px}p{white-space:normal;overflow-wrap:anywhere}</style></head><body><header><h1>${escapeHtml(book.title||'')}</h1><p class="byline">${escapeHtml(book.author||'作者未提供')}</p></header>${review}${entries}</body></html>`;
 }
 function countByType(book){const a=getEntries(book);return {total:a.length,highlights:a.filter(x=>x.type!=='note').length,notes:a.filter(x=>x.type==='note').length};}
 return {bookInfo,formatMeta,fileName,escapeHtml,toTxt,toMarkdown,toHtml,countByType};
});
