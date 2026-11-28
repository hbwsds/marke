'use strict';
/** Per-book authors, while preserving the original legacy author string. */
(function(root,factory){
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.MarkeBookAuthors=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,120);
 function normalize(input){
   const source=Array.isArray(input)?input:typeof input==='string'?[input]:[];
   const seen=new Set(),out=[];
   for(const item of source){
     if(typeof item!=='string')continue;
     const name=clean(item),key=name.toLocaleLowerCase();
     if(name&&!seen.has(key)){seen.add(key);out.push(name);}
     if(out.length>=30)break;
   }
   return out;
 }
 // Never guess separators from legacy metadata: an existing name may itself contain punctuation.
 function forBook(book){
   const explicit=normalize(book?.authors);
   return explicit.length?explicit:normalize(book?.author);
 }
 function display(value){return (Array.isArray(value)?normalize(value):forBook(value)).join('、');}
 function hasAuthor(book,name){return forBook(book).some(a=>a.toLocaleLowerCase()===clean(name).toLocaleLowerCase());}
 return {normalize,forBook,display,hasAuthor};
});
