'use strict';
/* Marke Kindle Notebook v1: only user-visible notebook pages and responses.
 * No credentials, cookies, DRM content, or undocumented tokens are collected. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.MarkeNotebookParser=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const clean=s=>String(s??'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').trim();
 const selectors=Object.freeze({
  book:'.kp-notebook-library-each-book',cursor:'.kp-notebook-library-next-page-start',
  title:'h3.kp-notebook-metadata',author:'p.kp-notebook-metadata:not(.a-text-bold):not(.a-text-caps)',
  asin:'input[id="kp-notebook-asin"]',loc:'input[id="kp-annotation-location"]',
  highlight:'[id="highlight"]',note:'[id="note"]'
 });
 // Amazon Kindle Notebook sites. All regions serve the same Notebook app; only the host differs.
 const NOTEBOOK_HOSTS=Object.freeze(['read.amazon.com','read.amazon.co.jp','read.amazon.co.uk','read.amazon.ca',
  'read.amazon.com.au','read.amazon.in','read.amazon.es','lesen.amazon.de','leggi.amazon.it','lire.amazon.fr']);
 const NOTEBOOK_PATH=/^\/(?:kp\/)?notebook(?:\/|$)/;
 function isNotebookUrl(url){
  try{const u=new URL(String(url||''));return u.protocol==='https:'&&NOTEBOOK_HOSTS.includes(u.hostname)&&NOTEBOOK_PATH.test(u.pathname);}
  catch{return false;}
 }
 const validAsin=s=>/^[A-Z0-9]{10}$/i.test(String(s||''))?String(s).toUpperCase():'';
 // 'By' only counts as a label when a colon follows; otherwise Byron or Byung-Chul Han lose their first letters.
 const stripAuthor=s=>clean(s)
  .replace(/^(?:著者|作者)\s*[:：]?\s*/,'')
  .replace(/^(?:By|Author|Von|Par|Di|De|Por|Autor|Auteur|著)\s*[:：]\s*/i,'');
 function textOf(el){
  if(!el)return '';
  const copy=el.cloneNode(true);
  for(const br of copy.querySelectorAll?.('br')||[])br.replaceWith('\n');
  return String(copy.textContent||'').replace(/\r/g,'').trim();
 }
 function parseBookList(doc){
  const seen=new Set(),books=[];
  for(const item of doc.querySelectorAll(selectors.book)){
   const asin=validAsin(item.id||item.getAttribute('data-asin'));
   if(!asin||seen.has(asin))continue;
   const title=clean(item.querySelector('h2')?.textContent||item.querySelector('h3')?.textContent);
   if(!title)continue;
   seen.add(asin);
   const rawCover=item.querySelector('img')?.getAttribute('src')||'';
   books.push({asin,title,author:stripAuthor(item.querySelector('p')?.textContent),coverUrl:safeImageUrl(rawCover),highlights:[]});
  }
  const cursor=clean(doc.querySelector(selectors.cursor)?.value||'');
  return {books,cursor:cursor.slice(0,3000)};
 }
 function safeImageUrl(input){
  try{
   const u=new URL(input,typeof location==='object'?location.href:'https://read.amazon.com/notebook');
   if(u.protocol!=='https:'||!['m.media-amazon.com','images-na.ssl-images-amazon.com','images-eu.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'].includes(u.hostname))return '';
   if(!/^\/images\/(?:I|P)\//.test(u.pathname))return '';
   return u.toString().slice(0,700);
  }catch{return '';}
 }
 function locationNumber(value,header){
  const v=String(value||'').trim();
  if(/^\d{1,9}$/.test(v))return Number(v);
  // English and European Notebooks write large numbers with separators: "Location: 1,234".
  const m=String(header||'').match(/(?:位置|Location|Loc\.?|ロケーション|Position|Posizione|Posición|Emplacement)\s*[:：#＃]?\s*(\d{1,3}(?:[,.\u00a0 ]\d{3})+|\d{1,9})/i);
  return m?Number(m[1].replace(/[,.\u00a0 ]/g,'')):null;
 }
 function pageNumber(header){
  const m=String(header||'').match(/(?:ページ|Page|頁|页|Seite|Página|Pagina)\s*[:：#＃]?\s*(\d{1,3}(?:[,.\u00a0 ]\d{3})+|\d{1,8})/i);
  return m?Number(m[1].replace(/[,.\u00a0 ]/g,'')):null;
 }
 function parseBookDetails(doc,meta={}){
  const asin=validAsin(doc.querySelector(selectors.asin)?.value)||validAsin(meta.asin);
  const title=clean(doc.querySelector(selectors.title)?.textContent)||clean(meta.title);
  const author=stripAuthor(doc.querySelector(selectors.author)?.textContent)||clean(meta.author);
  const matchBook=asin?[...doc.querySelectorAll(selectors.book)].find(e=>validAsin(e.id)===asin):null;
  const coverUrl=safeImageUrl(meta.coverUrl||matchBook?.querySelector('img')?.getAttribute('src')||'');
  const list=[];
  const seenBlocks=new Set();
  let anchors=[...doc.querySelectorAll(selectors.loc)];
  // Some versions omit the hidden location input; fall back to nearest annotation card.
  if(!anchors.length)anchors=[...doc.querySelectorAll(selectors.highlight+','+selectors.note)];
  for(const loc of anchors){
   const block=loc.closest('div.a-row.a-spacing-base')||loc.closest('.kp-notebook-annotation-container')||loc.parentElement;
   if(!block||seenBlocks.has(block))continue;
   seenBlocks.add(block);
   const h=block.querySelector('[id="annotationHighlightHeader"]:not(.aok-hidden)')
    ||block.querySelector('[id="annotationNoteHeader"]:not(.aok-hidden)')
    ||block.querySelector('[id="annotationHighlightHeader"]')||block.querySelector('[id="annotationNoteHeader"]');
   const header=clean(h?.textContent);
   const text=textOf(block.querySelector(selectors.highlight));
   const note=textOf(block.querySelector(selectors.note));
   if(!text&&!note)continue;
   const locValue=loc.matches?.(selectors.loc)?loc.value:block.querySelector(selectors.loc)?.value;
   const location=locationNumber(locValue,header),page=pageNumber(header);
   const highlightEl=block.querySelector('.kp-notebook-highlight');
   const color=[...(highlightEl?.classList||[])].find(s=>/^kp-notebook-highlight-[a-z_]+$/.test(s));
   list.push({text,note,kind:text?'highlight':'note',color:color?.replace('kp-notebook-highlight-','')||'',location,page,header});
  }
  return {asin,title,author,coverUrl,highlights:list};
 }
 function validSourceHost(){return typeof location!=='undefined'&&isNotebookUrl(location.href);}
 function makePayload(books,warnings=[]){
  return {format:'marke-kindle-notebook',version:1,source:(validSourceHost()?location.origin:'https://read.amazon.com')+'/notebook',exportedAt:new Date().toISOString(),books,
   warnings:warnings.slice(0,500)};
 }
 return {NOTEBOOK_HOSTS,isNotebookUrl,clean,selectors,validAsin,safeImageUrl,parseBookList,parseBookDetails,locationNumber,pageNumber,validSourceHost,makePayload};
});
