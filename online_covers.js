'use strict';
/** Marke optional cover search. Network access is initiated only by the user.
 * No book files or Kindle files are modified. No DRM processing. */
const {imageMime, imageDimensions} = require('./kindle_covers');

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_META_BYTES = 700 * 1024;
const USER_AGENT = 'Marke-Reader/0.17.0 (personal-reading-library cover lookup)';
const ALLOWED_IMAGE_HOSTS = new Set([
  'books.google.com','books.googleusercontent.com','lh3.googleusercontent.com',
  'covers.openlibrary.org','m.media-amazon.com','images-na.ssl-images-amazon.com',
  'images-eu.ssl-images-amazon.com','images-fe.ssl-images-amazon.com'
]);
const allowedHttps = (u, hosts) => {
  try { const p = new URL(u); return p.protocol === 'https:' && hosts.has(p.hostname.toLowerCase()); }
  catch {return false;}
};
function normalizeTitle(value){
  return String(value || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/\s*\((?:traditional[_\s-]*chinese|simplified[_\s-]*chinese|kindle|english|japanese) edition\)\s*$/ig,'')
    .replace(/\s*[（(](?:繁體中文版|简体中文版|電子版|kindle版|文庫版)[)）]\s*$/igu,'')
    .replace(/[\s\p{P}\p{S}]+/gu,'');
}
function authorParts(value){
  const n=String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
  return n.length>1 ? n : '';
}
function matchMetadata(requested, candidate){
  const title=normalizeTitle(requested.title), other=normalizeTitle(candidate.title);
  if(!title||!other||title!==other)return false;
  const ours=authorParts(requested.author), theirs=(Array.isArray(candidate.authors)?candidate.authors:[]).map(authorParts).filter(Boolean);
  // When the source has an author, demand agreement with the user's author.
  if(ours&&theirs.length && !theirs.some(x=>x===ours||((x.length>=3&&ours.length>=3)&&(x.includes(ours)||ours.includes(x)))))return false;
  return true;
}
function validateBook(book){
  if(!book || typeof book.title !== 'string' || !book.title.trim() || book.title.length>300 ||
     typeof book.author !== 'string' || book.author.length>200)throw Error('書籍資料格式不正確');
  return {title:book.title.trim(),author:book.author.trim()};
}
function extractAsin(raw){
  if(typeof raw!=='string'||raw.length>1200)throw Error('請貼上 Amazon 商品連結或 ASIN');
  const text=raw.trim();
  if(/^[a-z0-9]{10}$/i.test(text))return text.toUpperCase();
  let url;try{url=new URL(text);}catch{throw Error('網址格式不正確，請貼上 Amazon 商品連結或 10 位 ASIN');}
  const host=url.hostname.toLowerCase();
  if(url.protocol!=='https:' || !/^(?:www\.|smile\.|m\.)?amazon\.(?:co\.jp|com|co\.uk|de|fr|it|es|ca|com\.au|in)$/.test(host))
    throw Error('僅支援 Amazon 官方商品網址，或直接輸入 ASIN');
  const m=url.pathname.match(/\/(?:dp|gp\/product|product)\/([a-z0-9]{10})(?:\/|$)/i);
  if(!m)throw Error('找不到 ASIN，請使用含有 /dp/ 或 /gp/product/ 的網址');
  return m[1].toUpperCase();
}
async function boundedFetch(url,{fetchImpl,ms=6500,maxBytes=MAX_META_BYTES,hosts,accept='application/json'}={}){
  if(!allowedHttps(url,hosts))throw Error('封面來源網址不受信任');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),ms);
  try{
    const response=await fetchImpl(url,{signal:controller.signal,headers:{'Accept':accept,'User-Agent':USER_AGENT},redirect:'follow'});
    if(!response.ok)throw Error('HTTP '+response.status);
    // Verify the actual destination as well, to disallow redirects to unsafe hosts.
    if(!allowedHttps(response.url||url,hosts))throw Error('封面來源重新導向到不受信任的網址');
    const contentLength=Number(response.headers?.get?.('content-length'));
    if(contentLength>maxBytes)throw Error('遠端資料超過大小限制');
    // Enforce the limit while streaming, not after downloading an unbounded body.
    if(!response.body?.getReader){
      const body=Buffer.from(await response.arrayBuffer());
      if(body.length>maxBytes)throw Error('遠端資料超過大小限制');
      return body;
    }
    const reader=response.body.getReader();
    const chunks=[];let size=0;
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>maxBytes)throw Error('遠端資料超過大小限制');
        chunks.push(Buffer.from(value));
      }
    }catch(e){await reader.cancel().catch(()=>{});throw e;}
    finally{reader.releaseLock();}
    return Buffer.concat(chunks,size);
  }finally{clearTimeout(timeout);}
}
async function fetchJson(url,fetchImpl){
  const buf=await boundedFetch(url,{fetchImpl,hosts:new Set(['www.googleapis.com','openlibrary.org'])});
  return JSON.parse(buf.toString('utf8'));
}
function googleCandidates(json, book){
  const results=[];
  for(const v of (Array.isArray(json?.items)?json.items:[])){
    const d=v.volumeInfo || {}, im=d.imageLinks || {};
    if(!matchMetadata(book,{title:d.title,authors:d.authors}) || !im.thumbnail && !im.large && !im.extraLarge)continue;
    let u=im.extraLarge||im.large||im.medium||im.small||im.thumbnail;
    try{
      const url=new URL(u.replace(/^http:/,'https:'));
      if(!['books.google.com','books.googleusercontent.com','lh3.googleusercontent.com'].includes(url.hostname.toLowerCase()))continue;
      // The Google Books API commonly returns zoom=1 (~128px). zoom=0 may
      // provide a larger image, but size is checked after download.
      if(url.searchParams.has('zoom'))url.searchParams.set('zoom','0');
      u=url.toString();
    }catch{continue;}
    results.push({title:d.title,url:u,source:'Google Books'});
  }
  return results;
}
function openLibraryCandidates(json,book){
  const results=[];
  for(const d of (Array.isArray(json?.docs)?json.docs:[])){
    if(!Number.isSafeInteger(d.cover_i) || d.cover_i<=0 || !matchMetadata(book,{title:d.title,authors:d.author_name}))continue;
    results.push({title:d.title,url:`https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`,source:'Open Library'});
  }
  return results;
}
function acceptableImage(body,requireHighRes=false){
  if(body.length<3000 || body.length>MAX_IMAGE_BYTES || !imageMime(body))return false;
  const {width,height}=imageDimensions(body);
  if(!width||!height||width>12000||height>12000||width*height>4e7)return false;
  if(width<300||height<450)return false;
  return !requireHighRes || (width>=400&&height>=600);
}
async function fetchImageDetailed(url,fetchImpl,ms=9000){
  if(!allowedHttps(url,ALLOWED_IMAGE_HOSTS))return {img:null,reason:'invalid'};
  let body;
  try{
    body=await boundedFetch(url,{fetchImpl,hosts:ALLOWED_IMAGE_HOSTS,maxBytes:MAX_IMAGE_BYTES,ms,accept:'image/jpeg,image/png,image/webp'});
  }catch(error){
    const message=String(error?.message||error||'');
    return {img:null,reason:/HTTP 404|HTTP 410/.test(message)?'missing':(/HTTP [45]\d\d/.test(message)?'blocked':'network')};
  }
  return acceptableImage(body)?{img:body,reason:null}:{img:null,reason:'resolution'};
}
async function fetchImage(url,fetchImpl){return (await fetchImageDetailed(url,fetchImpl)).img;}
function asResult(buffer,source){
  const dims=imageDimensions(buffer);
  return {found:true,mime:imageMime(buffer),base64:buffer.toString('base64'),width:dims.width,height:dims.height,source};
}
// Metadata providers can be reachable yet have no coverage for a Japanese edition.
// Return distinct outcomes for connectivity, catalogue misses, and cover download failures.
function providerError(reason){
  const msg=String(reason?.message || reason || '未知錯誤');
  if(reason?.name==='AbortError'||/abort|timed? ?out/i.test(msg))return '連線逾時';
  if(/HTTP (?:403|429)/.test(msg))return '服務限制存取（'+msg.match(/HTTP \d+/)[0]+'）';
  if(/HTTP \d+/.test(msg))return msg.match(/HTTP \d+/)[0];
  return '連線失敗';
}
async function lookupOnlineCover(book,{fetchImpl=fetch}={}){
  book=validateBook(book);
  const title=book.title.replace(/["\\]/g,'').slice(0,130);
  const author=book.author.replace(/["\\]/g,'').slice(0,80);
  const q='intitle:"'+title+'"'+(author?' inauthor:"'+author+'"':'');
  const googleUrl='https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent(q)+'&maxResults=10&printType=books';
  const openUrl='https://openlibrary.org/search.json?'+new URLSearchParams({title:book.title,author:book.author,fields:'title,author_name,cover_i',limit:'10'}).toString();
  const queries=await Promise.allSettled([fetchJson(googleUrl,fetchImpl),fetchJson(openUrl,fetchImpl)]);
  const candidates=[];
  if(queries[0].status==='fulfilled')candidates.push(...googleCandidates(queries[0].value,book));
  if(queries[1].status==='fulfilled')candidates.push(...openLibraryCandidates(queries[1].value,book));
  // Google's inauthor filter often excludes Japanese Kindle editions even if
  // the title is indexed; retry by exact title but still verify author locally.
  if(!candidates.length && author && queries[0].status==='fulfilled'){
    const titleUrl='https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent('intitle:"'+title+'"')+'&maxResults=12&printType=books';
    try{candidates.push(...googleCandidates(await fetchJson(titleUrl,fetchImpl),book));}
    catch{} // Preserve primary provider status for the user's diagnostic message.
  }
  if(!candidates.length){
    if(queries.every(q=>q.status==='rejected')){
      return {found:false,category:'network',reason:'Google Books（'+providerError(queries[0].reason)+'）、Open Library（'+providerError(queries[1].reason)+'）。兩個封面資料來源都無法存取，請檢查 Windows 網路與代理設定。'};
    }
    return {found:false,category:'catalogue',reason:'網路書目查詢已完成，但 Google Books／Open Library 沒有符合書名與作者的可用封面。日文 Kindle 書籍常見此情況，可改貼 Amazon 商品網址或上傳封面。'};
  }
  let best=null,bestArea=0;
  const imageIssues={network:0,missing:0,blocked:0,resolution:0,invalid:0};
  // Never apply a non-matching cover. Download errors and low resolution
  // are intentionally reported separately to help the user diagnose VPNs.
  for(const c of candidates.slice(0,6)){
    const {img,reason}=await fetchImageDetailed(c.url,fetchImpl);
    if(!img){imageIssues[reason||'invalid']++;continue;}
    const dims=imageDimensions(img),area=dims.width*dims.height;
    if(area>bestArea){best={img,source:c.source};bestArea=area;}
  }
  if(best)return asResult(best.img,best.source);
  const errorCount=imageIssues.network+imageIssues.blocked;
  if(errorCount && !imageIssues.resolution && !imageIssues.missing)
    return {found:false,category:'network',reason:'已找到正確書目，但封面圖片伺服器無法連接或拒絕存取。請在 Windows 檢查網路與代理設定。'};
  if(imageIssues.resolution)
    return {found:false,category:'image',reason:'找到書目資料，但只有低解析度縮圖（低於 300 × 450），沒有將縮圖放大冒充高清封面。可改用 Amazon 商品網址。'};
  return {found:false,category:'image',reason:'找到書目資料，但來源的封面圖片不存在或無法下載。可以貼 Amazon 商品網址或手動上傳。'};
}
async function lookupAmazonCover(raw,{fetchImpl=fetch}={}){
  const asin=extractAsin(raw);
  const urls=[
    `https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`,
    `https://m.media-amazon.com/images/P/${asin}.01.LZZZZZZZ.jpg`,
    `https://images-na.ssl-images-amazon.com/images/P/${asin}.01.LZZZZZZZ.jpg`
  ];
  let best=null,area=0;
  const problems={network:0,blocked:0,missing:0,resolution:0,invalid:0};
  for(const url of urls){
    const {img,reason}=await fetchImageDetailed(url,fetchImpl);
    if(!img){problems[reason||'invalid']++;continue;}
    const d=imageDimensions(img),next=d.width*d.height;
    if(next>area){best=img;area=next;}
    if(d.height>=1200&&d.width>=750)break;
  }
  if(best)return {...asResult(best,'Amazon'),asin};
  let reason;
  if(problems.network===urls.length)reason='Amazon 圖片伺服器連線失敗，請檢查 Windows 的網路或代理設定。';
  else if(problems.blocked && !problems.missing && !problems.resolution)reason='Amazon 圖片伺服器拒絕存取圖片（可能與網路、區域或來源政策有關）。';
  else if(problems.resolution)reason='Amazon 只提供低解析度縮圖，未取得足夠清晰的封面。';
  else reason='這個 ASIN 沒有找到可用的商品封面圖片。可嘗試同書其他版本的 ASIN，或手動上傳封面。';
  return {found:false,asin,reason};
}
// Read an Amazon-hosted book thumbnail URL from the user's own Notebook export.
// Only allow known Amazon image CDNs, never arbitrary user-provided URLs.
async function lookupNotebookCover(rawAsin, rawUrl, {fetchImpl=fetch}={}){
  let asin;
  try{asin=extractAsin(rawAsin);}catch{asin='';}
  const urls=[];
  try{
    const src=new URL(String(rawUrl||''));
    if(allowedHttps(src.toString(),ALLOWED_IMAGE_HOSTS)&& /^\/images\/(?:I|P)\//.test(src.pathname)){
      const found=src.pathname.match(/^\/images\/I\/([a-zA-Z0-9+_-]+)(?:\.[^/]*)?\.(?:jpe?g|png)$/i);
      if(found)urls.push(`https://m.media-amazon.com/images/I/${found[1]}._SL1000_.jpg`);
      urls.push(src.toString());
    }
  }catch{}
  let best=null,bestArea=0;
  for(const u of [...new Set(urls)].slice(0,2)){
    const r=await fetchImageDetailed(u,fetchImpl,3500);
    if(!r.img||r.img.length>2100000)continue;
    const d=imageDimensions(r.img),area=d.width*d.height;
    if(area>bestArea){best=r.img;bestArea=area;}
    if(d.width>=750&&d.height>=1100)break;
  }
  if(best)return asResult(best,'Amazon Notebook');
  if(asin){
    // Single fallback URL, bounded at 3.5s; never hold an import for many minutes.
    const r=await fetchImageDetailed(`https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`,fetchImpl,3500);
    if(r.img&&r.img.length<=2100000)return asResult(r.img,'Amazon ASIN');
    return {found:false,reason:'Amazon 沒有提供可用高清封面，或網路存取失敗'};
  }
  return {found:false,reason:'Notebook 沒有可用的 Amazon 封面網址或 ASIN'};
}
module.exports={normalizeTitle,matchMetadata,extractAsin,googleCandidates,openLibraryCandidates,acceptableImage,lookupOnlineCover,lookupAmazonCover,lookupNotebookCover};
