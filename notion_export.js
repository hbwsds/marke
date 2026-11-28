'use strict';
// Open Knotes Notion one-way exporter; independently implemented, no Knotes code.
// Pure helpers plus a small resumable sync engine, testable with an injected HTTP transport.
const crypto=require('node:crypto');
const APIVERSION='2026-03-11';
const MAX_ENTRIES_PER_REQUEST=40;
const BOOK_ICON='📘';
function pageId(value){
 const parts=String(value||'').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}/ig);
 if(!parts||!parts.length)throw Error('請貼上 Notion 頁面連結或 32 位頁面 ID');
 const hex=parts[parts.length-1].replaceAll('-','').toLowerCase();
 return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
}
function richText(text,annotations){
 const points=Array.from(String(text||''));
 const parts=[];
 for(let i=0;i<points.length;i+=1700){
  parts.push({type:'text',text:{content:points.slice(i,i+1700).join('')},...(annotations?{annotations}:{})});
 }
 return parts.length?parts:[{type:'text',text:{content:'（空白）'},...(annotations?{annotations}:{})}];
}
function joinAuthors(book){
 const list=Array.isArray(book?.authors)?book.authors.map(x=>String(x||'').trim()).filter(Boolean):[];
 if(list.length)return list.join(' / ');
 return String(book?.author||'').trim()||'作者未提供';
}
function safeText(v,fallback=''){return String(v??'').trim()||fallback;}
function coverUrl(book){
 const src=String(book?.cover||'').trim();
 return /^https?:\/\//i.test(src)&&src.length<1900?src:'';
}
function bookCounts(book){
 const all=Array.isArray(book?.entries)?book.entries:[];
 const highlights=all.filter(e=>e?.type!=='note').length;
 const notes=all.filter(e=>e?.type==='note').length;
 return {highlights,notes,total:all.length};
}
function bookSummary(book){
 const c=bookCounts(book);
 const parts=[`作者：${joinAuthors(book)}`,`書摘 ${c.highlights} 條`,`筆記 ${c.notes} 條`,`合計 ${c.total} 條`];
 if(book?.category)parts.push(`分類：${safeText(book.category)}`);
 const tags=Array.isArray(book?.tags)?book.tags.map(x=>String(x||'').trim()).filter(Boolean):[];
 if(tags.length)parts.push(`標籤：${tags.join('、')}`);
 return parts.join('\n');
}
function pagePayload(book,parentPageId){
 const payload={
  parent:{type:'page_id',page_id:parentPageId},
  icon:{type:'emoji',emoji:BOOK_ICON},
  properties:{title:{type:'title',title:richText(safeText(book.title,'未命名書籍').slice(0,200))}}
 };
 const remoteCover=coverUrl(book);
 if(remoteCover)payload.cover={type:'external',external:{url:remoteCover}};
 return payload;
}
function metadataLine(entry){
 const meta=[];
 if(entry.date)meta.push(String(entry.date));
 if(entry.chapter)meta.push(String(entry.chapter));
 if(entry.page)meta.push('第 '+entry.page+' 頁');
 if(entry.location)meta.push('位置 '+entry.location);
 return meta.join(' · ');
}
function entryLabel(entry){
 const label=entry.type==='note'?'✎ 筆記':'▍ 書摘';
 const meta=metadataLine(entry);
 return meta?`${label} · ${meta}\n${String(entry.text||'')}`:`${label}\n${String(entry.text||'')}`;
}
function entryBlock(entry,kind){
 const meta=metadataLine(entry);
 const text=String(entry.text||'');
 const rt=[];
 rt.push(...richText(entry.type==='note'?'✎ 筆記':'▍ 書摘',{bold:true}));
 if(meta)rt.push(...richText(`\n${meta}`,{italic:true}));
 rt.push(...richText(`\n${text}`));
 const targetKind=kind||(entry.type==='note'?'callout':'quote');
 if(targetKind==='callout')return {object:'block',type:'callout',callout:{icon:{type:'emoji',emoji:'✍️'},rich_text:rt,color:'gray_background'}};
 if(targetKind==='paragraph')return {object:'block',type:'paragraph',paragraph:{rich_text:richText(entryLabel(entry))}};
 return {object:'block',type:'quote',quote:{rich_text:rt,color:'default'}};
}
function headerBlocks(book,uploadId=''){
 const blocks=[];
 const remoteCover=coverUrl(book);
 if(uploadId){
  blocks.push({object:'block',type:'image',image:{type:'file_upload',file_upload:{id:uploadId}}});
 }else if(remoteCover){
  blocks.push({object:'block',type:'image',image:{type:'external',external:{url:remoteCover}}});
 }
 blocks.push({object:'block',type:'callout',callout:{icon:{type:'emoji',emoji:'📚'},color:'gray_background',rich_text:richText(bookSummary(book))}});
 blocks.push({object:'block',type:'divider',divider:{}});
 blocks.push({object:'block',type:'heading_2',heading_2:{rich_text:richText('書摘與筆記')}});
 return blocks;
}
function entryHash(entry){
 return crypto.createHash('sha256').update(JSON.stringify({type:entry.type,text:entry.text,chapter:entry.chapter,date:entry.date,location:entry.location,page:entry.page})).digest('hex');
}
function validBooks(books){
 if(!Array.isArray(books)||books.length>4000)throw Error('書庫格式不正確或書籍過多');
 let n=0;for(const b of books){
  if(!b||typeof b.id!=='string'||typeof b.title!=='string'||!Array.isArray(b.entries)||b.entries.length>20000)throw Error('存在不正確的書籍資料');
  n+=b.entries.length;
  if(n>400000)throw Error('單次書摘數量超過上限');
  for(const e of b.entries){if(!e||typeof e.id!=='string'||typeof e.text!=='string'||e.text.length>100000)throw Error('存在不正確的書摘資料');}
 }
 return books.filter(b=>!b.deletedAt);
}
async function ensurePageExists(progress,b,request,persist){
 let page=progress.pages[b.id],created=false;
 if(page){
  try{
   const remote=await request('GET','/pages/'+page.pageId);
   if(!remote||remote.archived===true||remote.in_trash===true)page=null;
  }catch(error){
   if(/\(404\)|\b404\b/.test(String(error?.message||'')))page=null;
   else throw error;
  }
  if(!page){delete progress.pages[b.id];await persist();}
 }
 if(!page){
  const createdPage=await request('POST','/pages',pagePayload(b,progress.parentPageId));
  if(!createdPage.id)throw Error('Notion 未回傳新書籍頁面 ID');
  page={pageId:createdPage.id,title:b.title,summaryHash:'',headerBlockIds:[],entries:{}};
  progress.pages[b.id]=page;created=true;
  await persist();
 }
 if(!page.entries||typeof page.entries!=='object')page.entries={};
 if(!Array.isArray(page.headerBlockIds))page.headerBlockIds=[];
 return {page,created};
}
function localCover(book){
 const src=String(book?.cover||'');
 const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(src);
 if(!m)return null;
 const mime='image/'+m[1].toLowerCase();
 // Base64 image is already held by Marke; do not allow oversized uploads.
 if(m[2].length>26_700_000)return null;
 const data=Buffer.from(m[2],'base64');
 if(!data.length||data.length>20_000_000)return null;
 const ext=mime==='image/jpeg'?'jpg':m[1].toLowerCase();
 return {bytes:data,mime,filename:'marke-cover.'+ext,hash:crypto.createHash('sha256').update(data).digest('hex')};
}
async function syncHeader(book,page,request,persist,report,uploadCover){
 const cover=localCover(book),remoteCover=coverUrl(book);
 const newHash=cover?.hash||'';
 let uploadId='';
 // Do not re-upload unchanged local covers. Image bytes never enter progress.json.
 if(cover&&page.coverHash!==newHash){
  try{
   if(typeof uploadCover!=='function')throw Error('目前版本缺少 Notion 上傳服務');
   uploadId=await uploadCover(cover);
   if(!uploadId)throw Error('Notion 沒有返回封面檔案 ID');
   await request('PATCH','/pages/'+page.pageId,{cover:{type:'file_upload',file_upload:{id:uploadId}}});
   page.coverHash=newHash;
   page.coverUploadId=uploadId;
   report.coversUploaded++;
   await persist();
  }catch(error){
   report.coverErrors.push(`${book.title}：${String(error?.message||error).slice(0,150)}`);
  }
 }else if(remoteCover&&page.coverHash!==remoteCover){
  await request('PATCH','/pages/'+page.pageId,{cover:{type:'external',external:{url:remoteCover}}});
  page.coverHash=remoteCover;
  page.coverUploadId='';
  await persist();
 }
 // Do not overwrite the user's manually chosen cover when Marke has no cover.
 if(page.title!==book.title){
  await request('PATCH','/pages/'+page.pageId,{properties:{title:{type:'title',title:richText(safeText(book.title,'未命名書籍').slice(0,200))}}});
  page.title=book.title;
  await persist();
 }
 const summaryHash=crypto.createHash('sha256').update(JSON.stringify({title:book.title,author:joinAuthors(book),category:book.category||'',tags:Array.isArray(book.tags)?book.tags:[],counts:bookCounts(book)})).digest('hex');
 if(!page.headerBlockIds.length){
  const blocks=headerBlocks(book,uploadId||page.coverUploadId||'');
  const result=await request('PATCH','/blocks/'+page.pageId+'/children',{children:blocks});
  if(!Array.isArray(result.results)||result.results.length!==blocks.length)throw Error('Notion 未能建立書籍資訊區塊');
  page.headerBlockIds=result.results.map(x=>x.id);
  page.headerHasImage=Boolean(uploadId||page.coverUploadId||remoteCover);
  page.summaryHash=summaryHash;
  await persist();
  return;
 }
 // For older styled pages, update the summary in place, without duplicating metadata.
 if(page.summaryHash!==summaryHash){
  const summaryId=page.headerBlockIds[page.headerHasImage||page.headerBlockIds.length===4?1:0];
  if(summaryId)await request('PATCH','/blocks/'+summaryId,{callout:{rich_text:richText(bookSummary(book)),icon:{type:'emoji',emoji:'📚'},color:'gray_background'}});
  page.summaryHash=summaryHash;
  await persist();
 }
 // Existing body images get the new cover; old pages with no image still show it as page cover.
 if(uploadId&&(page.headerHasImage||page.headerBlockIds.length===4)){
  const firstId=page.headerBlockIds[0];
  if(firstId)try{
   await request('PATCH','/blocks/'+firstId,{image:{type:'file_upload',file_upload:{id:uploadId}}});
  }catch(error){report.coverErrors.push(`${book.title}：內文封面未更新，但頁首封面已上傳`);}
 }
}
// Each book is a Notion child page, each clipping/note is a styled block.
// Existing blocks are updated on edits; deleting a local item never deletes Notion data.
async function syncBooks(books,progress,request,persist,uploadCover){
 const active=validBooks(books),report={booksCreated:0,added:0,updated:0,unchanged:0,coversUploaded:0,coverErrors:[]};
 if(!progress.pages||typeof progress.pages!=='object')progress.pages={};
 for(const b of active){
  const ensured=await ensurePageExists(progress,b,request,persist);
  const page=ensured.page;
  if(ensured.created)report.booksCreated++;
  await syncHeader(b,page,request,persist,report,uploadCover);
  const insert=[];
  for(const e of b.entries){
    const hash=entryHash(e),existing=page.entries[e.id];
    if(existing&&existing.hash===hash){report.unchanged++;continue;}
    const kind=existing?.kind||(existing?.blockId?'paragraph':(e.type==='note'?'callout':'quote'));
    if(existing?.blockId){
      const body=entryBlock(e,kind);
      await request('PATCH','/blocks/'+existing.blockId,body[kind]?{[kind]:body[kind]}:body);
      page.entries[e.id]={blockId:existing.blockId,hash,kind};report.updated++;await persist();
    }else insert.push({entry:e,hash,kind});
  }
  for(let i=0;i<insert.length;i+=MAX_ENTRIES_PER_REQUEST){
   const items=insert.slice(i,i+MAX_ENTRIES_PER_REQUEST);
   const result=await request('PATCH','/blocks/'+page.pageId+'/children',{children:items.map(x=>entryBlock(x.entry,x.kind))});
   if(!Array.isArray(result.results)||result.results.length!==items.length)throw Error('Notion 回傳的書摘數量不一致，請檢查頁面後再試');
   for(let j=0;j<items.length;j++){
     if(!result.results[j]?.id)throw Error('Notion 未回傳書摘區塊 ID');
     page.entries[items[j].entry.id]={blockId:result.results[j].id,hash:items[j].hash,kind:items[j].kind};report.added++;
   }
   await persist();
  }
 }
 return report;
}
module.exports={APIVERSION,pageId,richText,entryLabel,entryBlock,entryHash,validBooks,bookSummary,headerBlocks,pagePayload,localCover,syncBooks};
