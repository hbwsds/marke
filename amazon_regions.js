'use strict';
// Amazon Kindle Notebook sites by store region. Shared by the main process (which
// only ever opens these exact addresses) and the renderer (region picker).
// Books bought in one store only appear in that store's Notebook.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.MarkeAmazonRegions=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const REGIONS=Object.freeze([
  {id:'jp',label:'日本',host:'read.amazon.co.jp'},
  {id:'us',label:'美國',host:'read.amazon.com'},
  {id:'uk',label:'英國',host:'read.amazon.co.uk'},
  {id:'ca',label:'加拿大',host:'read.amazon.ca'},
  {id:'au',label:'澳洲',host:'read.amazon.com.au'},
  {id:'in',label:'印度',host:'read.amazon.in'},
  {id:'de',label:'德國',host:'lesen.amazon.de'},
  {id:'fr',label:'法國',host:'lire.amazon.fr'},
  {id:'it',label:'義大利',host:'leggi.amazon.it'},
  {id:'es',label:'西班牙',host:'read.amazon.es'}
 ].map(Object.freeze));
 const DEFAULT_ID='jp';
 function byId(id){return REGIONS.find(r=>r.id===id)||null;}
 function notebookUrl(id){return `https://${(byId(id)||byId(DEFAULT_ID)).host}/notebook`;}
 // Earlier versions only knew Japan, so Japanese and Chinese interfaces keep that default.
 function defaultFor(language){return language==='en'||language==='sv'?'us':DEFAULT_ID;}
 return {REGIONS,DEFAULT_ID,byId,notebookUrl,defaultFor};
});
