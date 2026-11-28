'use strict';
const $ = id => document.getElementById(id);
const tr = word => window.MarkeI18n?.t(word) || word;
const locCount = (kind,n) => window.MarkeI18n?.count(kind,n) || (String(n)+' '+(kind==='books'?'本書':'條記錄'));
const el = (tag,cls,txt) => { const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n; };
const U = OpenKnotesLibrary;
const Sections = OpenKnotesSections;
const BookAuthors = MarkeBookAuthors;
const BookDetail = OpenKnotesBookDetail;
const Chapters = MarkeChapters;
const NotebookImport = MarkeNotebookImport;
const {trim,norm,bookKey,aliases,tags,safeCover,merge,unreadCounts,unreadSummary,sortShelfBooks,acknowledge} = U;
const uid = () => 'user-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
let library=[], selected=null, search='', filter='all', categoryFilter='',bookSearch='';
let workspace=Sections.normalizeWorkspace({}),activeSection='shelf',sectionQuery='',sectionSelected=null;
const SHELF_SORT_STORAGE_KEY='marke-shelf-sort-v1';
let shelfSortMode='activity_newest';
try{const stored=localStorage.getItem(SHELF_SORT_STORAGE_KEY);if(U.SHELF_SORT_MODES.includes(stored))shelfSortMode=stored;}catch{}

let notionState={connected:false,enabled:false,busy:false,parentPageId:'',lastError:'',lastSyncedAt:''};
let cloudState={google:{connected:false},onedrive:{connected:false},encryptionReady:false},cloudFiles=[],cloudMessage='',cloudUiBusy=false;
const CLOUD_PROVIDER_KEY='marke-cloud-provider-v1';
let cloudProvider='google';
try{if(localStorage.getItem(CLOUD_PROVIDER_KEY)==='onedrive')cloudProvider='onedrive';}catch{}
let autoNotionTimer=null, notionMessage='';
let editId=null,adding=false,editingBook=false,editingReview=false,bookPane='highlights',db=null,persistence=false;
let addingLinkedId=null,relatingNoteId=null;
let bulkMode=false,bulkBookId=null,bulkSelection=new Set();
let editingChapterId=null,chapterManagerBookId=null;
let editingBookTagsId=null;
const COLLECTION_VIEW_KEY='marke-collection-view-mode-v1';
let collectionViewMode='wall', draggedCollectionId=null;
try{if(localStorage.getItem(COLLECTION_VIEW_KEY)==='list')collectionViewMode='list';}catch{}
function chooseCollectionView(mode){
 if(mode!=='list'&&mode!=='wall')return;
 collectionViewMode=mode;
 try{localStorage.setItem(COLLECTION_VIEW_KEY,mode);}catch{}
 if(activeSection==='collections')renderSectionContent();
}
async function moveCollectionTo(sourceId,targetId){
 const before=workspace.collections;
 const after=Sections.reorderCollections(before,sourceId,targetId);
 if(before.every((c,i)=>c===after[i]))return;
 workspace.collections=after;
 renderSectionNav();renderSectionContent();
 if(!await save()){
   workspace.collections=before;
   renderSectionNav();renderSectionContent();
   alert(tr('收藏夾排序未能儲存，原順序已恢復。'));
 }
}
function shiftCollection(id,direction){
 const index=workspace.collections.findIndex(c=>c.id===id),to=index+direction;
 if(index<0||to<0||to>=workspace.collections.length)return;
 return moveCollectionTo(id,workspace.collections[to].id);
}
let savePending=Promise.resolve(),lastAutoBackupError='';
const SORT_STORAGE_KEY='marke-reading-unit-sort-v1';
let entrySortMode='original';
try{const saved=localStorage.getItem(SORT_STORAGE_KEY);if(MarkeEntrySort.MODES.includes(saved))entrySortMode=saved;}catch{}
function selectEntrySort(mode){
 if(!MarkeEntrySort.MODES.includes(mode))return;
 entrySortMode=mode;
 try{localStorage.setItem(SORT_STORAGE_KEY,mode);}catch{}
}


// FIX4: status of the last manually selected Kindle KSDK database (test profile only).
let kindleLocalDbLastResult = '尚未從本機檔案讀取 Kindle 資料庫。';
let notebookCoverOffset=0;
const NOTEBOOK_LAST_RESULT_KEY='marke-notebook-last-import-v0171';
let notebookNoticeTimer=null;
let lastNotebookResult=null;
try{
 const previous=JSON.parse(localStorage.getItem(NOTEBOOK_LAST_RESULT_KEY)||'null');
 if(previous&&typeof previous.heading==='string'&&typeof previous.detail==='string'&&typeof previous.time==='string')lastNotebookResult=previous;
}catch{}
function showNotebookNotice(heading,detail='',tone='info',dismissMs=0){
 const panel=$('notebook-import-notice');
 if(!panel)return;
 if(notebookNoticeTimer){clearTimeout(notebookNoticeTimer);notebookNoticeTimer=null;}
 $('notebook-import-notice-heading').textContent=heading;
 $('notebook-import-notice-detail').textContent=detail;
 panel.className='notebook-import-notice '+(tone==='error'?'is-error':tone==='success'?'is-success':'is-info');
 panel.hidden=false;
 if(dismissMs>0)notebookNoticeTimer=setTimeout(()=>{panel.hidden=true;notebookNoticeTimer=null;},dismissMs);
}
function rememberNotebookResult(report){
 const item={heading:String(report.heading||'').slice(0,150),detail:String(report.detail||'').slice(0,700),time:new Date().toLocaleString('zh-Hant'),tone:report.tone==='error'?'error':'success'};
 lastNotebookResult=item;
 try{localStorage.setItem(NOTEBOOK_LAST_RESULT_KEY,JSON.stringify(item));}catch{}
 if(activeSection==='settings'&&sectionSelected==='import')renderSectionContent();
 showNotebookNotice(item.heading,item.detail,item.tone,item.tone==='error'?0:6000);
}
$('notebook-import-notice-close').addEventListener('click',()=>{
 $('notebook-import-notice').hidden=true;
 if(notebookNoticeTimer){clearTimeout(notebookNoticeTimer);notebookNoticeTimer=null;}
});
function notebookEntryCounts(books){
 let highlights=0,notes=0;
 for(const b of books)for(const e of (b.entries||[]))if(e.type==='note')notes++;else if(e.type==='highlight')highlights++;
 return {highlights,notes};
}
let statusDismissTimer=null;
function setStatus(msg,isError=false,autoDismissMs=isError?0:5500){
 const s=$('status');
 if(statusDismissTimer){clearTimeout(statusDismissTimer);statusDismissTimer=null;}
 s.textContent=msg;s.className='status'+(isError?' error':'');s.hidden=!msg;
 if(autoDismissMs>0){
   autoDismissMs=isError?autoDismissMs:Math.min(autoDismissMs,6500);
   statusDismissTimer=setTimeout(()=>{
     if(s.textContent!==msg)return;
     s.hidden=true;s.textContent='';s.className='status';statusDismissTimer=null;
   },autoDismissMs);
 }
}
function totalEntries(){return library.reduce((sum,b)=>sum+b.entries.length,0);}
function visibleBooks(){
 // Hide legacy Kindle-generated placeholder rows only. Never delete them or
 // silently hide user-created books or a successful Amazon Notebook import.
 return Sections.active(library).filter(b=>!MarkeLabMobiBridge.isIncompleteLegacyKindle(b));
}
function openDb(){return new Promise((resolve,reject)=>{try{const req=indexedDB.open('OpenKnotes_Reader',2);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('data'))req.result.createObjectStore('data');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('資料庫無法開啟'));}catch(e){reject(e);}});}
function dbGetWorkspace(){return new Promise((resolve,reject)=>{const tx=db.transaction('data','readonly'),rq=tx.objectStore('data').get('workspace');rq.onsuccess=()=>resolve(rq.result||{});rq.onerror=()=>reject(rq.error);});}
function dbGet(){return new Promise((resolve,reject)=>{const tx=db.transaction('data','readonly');const rq=tx.objectStore('data').get('library');rq.onsuccess=()=>resolve(rq.result||[]);rq.onerror=()=>reject(rq.error);});}
function dbPut(value,meta){return new Promise((resolve,reject)=>{const tx=db.transaction('data','readwrite');tx.objectStore('data').put(value,'library');tx.objectStore('data').put(meta,'workspace');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function makePayload(books=library){
 const all=books.flatMap(b=>b.entries);
 return {schema_version:'0.12',source:{application:'Märke',format:'json',conversion:'local-only'},
   exported_at:new Date().toISOString(),workspace:JSON.parse(JSON.stringify(workspace)),totals:{books:books.length,entries:all.length,
     highlights:all.filter(x=>x.type==='highlight').length,notes:all.filter(x=>x.type==='note').length},books};
}
function scheduleNotionExport(ms=1800){
 if(!notionState.enabled||!notionState.connected||!window.openKnotesNotion?.sync)return;
 if(autoNotionTimer)clearTimeout(autoNotionTimer);
 autoNotionTimer=setTimeout(async()=>{
  autoNotionTimer=null;
  try{
    const r=await window.openKnotesNotion.sync(library,false);
    if(r?.busy){scheduleNotionExport(12000);return;}
    notionState=await window.openKnotesNotion.status();
    if(activeSection==='settings'&&sectionSelected==='sync')renderSectionContent();
  }catch(e){notionMessage='Notion 自動匯出失敗：'+e.message;notionState=await window.openKnotesNotion.status();
    if(activeSection==='settings'&&sectionSelected==='sync')renderSectionContent();}
 },ms);
}
function save(){
 if(!persistence){setStatus('本機資料庫不可用，請立即下載完整 JSON 備份！',true);return Promise.resolve(false);}
 const snapshot=JSON.parse(JSON.stringify(library)),meta=JSON.parse(JSON.stringify(workspace));
 savePending=savePending.catch(()=>false).then(async()=>{
   await dbPut(snapshot,meta);
   lastAutoBackupError='';
   if(window.openKnotesBackups?.save){
     try { await window.openKnotesBackups.save(JSON.stringify(makePayload(snapshot))); }
     catch(e) { lastAutoBackupError='；自動備份失敗，請手動下載 JSON：'+e.message; }
   }
   setStatus(window.MarkeI18n.savedBooks(library.length,totalEntries(),true)+lastAutoBackupError,!!lastAutoBackupError);
   scheduleNotionExport();return true;
 }).catch(e=>{setStatus('寫入本機資料庫失敗！請立即下載 JSON 備份：'+e.message,true);return false;});
 return savePending;
}
function sanitized(raw){return raw.replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi,'').replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<(?:img|iframe|link|object|embed|audio|video|source)\b[^>]*>/gi,'');}
function parseHtml(raw){
 const doc=new DOMParser().parseFromString(sanitized(raw),'text/html');
 const info=doc.querySelector('#info'),clips=doc.querySelector('#clippings');
 if(!info||!clips)throw Error('不是支援的 Knotes HTML（找不到 #info 或 #clippings）');
 const title=trim(info.querySelector('.title')?.textContent),author=trim(info.querySelector('.author')?.textContent);
 if(!title)throw Error('無法找到書名');
 let chapter='',entries=[];
 for(const node of clips.children){
   if(node.classList.contains('chapter')){chapter=trim(node.textContent);continue;}
   if(!node.classList.contains('clipping'))continue;
   const date=trim(node.querySelector('.meta .date')?.textContent),location=trim(node.querySelector('.meta .location')?.textContent);
   for(const block of node.querySelectorAll('.highlight,.note')){
     const text=trim(block.querySelector('.content')?.textContent);if(!text)continue;
     entries.push({type:block.classList.contains('note')?'note':'highlight',text,chapter,date,location});
   }
 }
 if(!entries.length)throw Error('沒有書摘或筆記');
 return {title,author,entries};
}
function readJson(raw){
 let obj;try{obj=JSON.parse(raw);}catch{throw Error('JSON 無法解析');}
 if(!obj||!Array.isArray(obj.books)||!obj.books.length)throw Error('找不到 books 清單');
 if(obj.books.length>100000)throw Error('書籍數量異常');
 return obj.books.map(b=>{
   if(!b||typeof b.title!=='string'||!Array.isArray(b.entries))throw Error('JSON 書籍結構不正確');
   return {id:typeof b.id==='string'?b.id:'',title:trim(b.title),author:trim(b.author),asin:trim(b.asin),notebookCoverUrl:NotebookImport.coverUrl(b.notebookCoverUrl),authors:BookAuthors.forBook(b),authorsEdited:!!b.authorsEdited,category:trim(b.category),tags:tags(b.tags),bookTagsEdited:!!b.bookTagsEdited,
     completedAt:trim(b.completedAt),deletedSourceKeys:Array.isArray(b.deletedSourceKeys)?b.deletedSourceKeys.filter(x=>typeof x==='string').slice(0,100000):[],
     cover:safeCover(b.cover),aliases:aliases(b),lastNewAt:Number(b.lastNewAt)||0,deletedAt:trim(b.deletedAt),addedAt:trim(b.addedAt),updatedAt:trim(b.updatedAt),
     reviewText:typeof b.reviewText==='string'?b.reviewText.slice(0,50000):'',reviewUpdatedAt:trim(b.reviewUpdatedAt),
     chapterRanges:Chapters.normalizeRanges(b.chapterRanges),entries:b.entries.map(e=>{
       if(!e||typeof e.text!=='string')throw Error('記錄文字格式錯誤');
       return {id:e.id,sourceKey:e.sourceKey,type:e.type==='note'?'note':'highlight',text:e.text,
         chapter:e.chapter||'',date:e.date||'',location:e.location||'',page:e.page||'',color:e.color||'',
         recordedAt:e.recordedAt||'',tags:tags(e.tags),edited:!!e.edited,created:!!e.created,unread:!!e.unread,
         parentHighlightKey:typeof e.parentHighlightKey==='string'?e.parentHighlightKey.slice(0,300):'',linkDisabled:!!e.linkDisabled};
     })};
 });
}
function mergeBooks(incoming,options={}){return merge(library,incoming,uid,options);}
let notebookImportBusy=false;
async function doImport(files,options={}){
 const notebookOnly=!!options.notebookOnly;
 const isNotebookFlow=()=>notebookOnly||notebookBooks.length>0;
 if(notebookImportBusy){showNotebookNotice('已有匯入正在處理','請等待本次檔案處理完成，再選擇另一份 JSON。','info',7000);return;}
 const chosen=[...files].filter(f=>notebookOnly?/\.json$/i.test(f.name):/\.(?:html?|json|txt)$/i.test(f.name));
 if(!chosen.length){
  if(files.length||notebookOnly){const err=notebookOnly?'請選擇擴充功能匯出的 Notebook JSON（.json）。':'請選擇 HTML、JSON 或 My Clippings.txt。';setStatus(err,true,8000);if(notebookOnly)showNotebookNotice('沒有開始匯入',err,'error',8000);}
  return;
 }
 notebookImportBusy=true;
 let incoming=[],errors=[],notebookBooks=[],skippedCrossSource=0;
 if(notebookOnly)showNotebookNotice('正在讀取 Amazon Notebook JSON…',`已選擇 ${chosen.length} 個檔案，請勿關閉 Marke。`);
 try{
  for(const f of chosen){
   try{
    if(f.size>35*1024*1024)throw Error('單檔上限 35 MB');
    const raw=await f.text();
    const isJson=/\.json$/i.test(f.name);
    let books;
    if(isJson){
      const obj=JSON.parse(raw);
      if(NotebookImport.verifyFormat(obj)){
        const parsed=NotebookImport.parse(obj);
        const adjusted=NotebookImport.reconcile(library,parsed.books,U);
        skippedCrossSource+=adjusted.skipped;
        books=adjusted.books.map(b=>({...b,_notifyNew:true}));
        notebookBooks.push(...books);
        errors.push(...parsed.issues.map(msg=>f.name+'：'+msg));
      }else{
        if(notebookOnly)throw Error('檔案不是 Marke Kindle Notebook Importer 匯出的 JSON；請勿選擇書庫備份檔。');
        books=readJson(raw);
        try{importWorkspace(obj.workspace,obj.books);}catch{}
      }
    }else books=/\.txt$/i.test(f.name)?KindleClippings.parse(raw).books:[parseHtml(raw)];
    incoming.push(...books.map(b=>({...b,_notifyNew:!!b._notifyNew||!isJson,_legacyBackup:isJson&&!b._notifyNew&&!b.addedAt})));
   }catch(e){errors.push(f.name+'：'+e.message);}
  }
  if(!incoming.length){
   const msg='匯入失敗：'+(errors.slice(0,3).join('；')||'檔案不包含可辨識的劃線或筆記');
   setStatus(msg,true,12000);
   if(isNotebookFlow())rememberNotebookResult({heading:'Amazon Notebook 匯入失敗',detail:msg,tone:'error'});
   return;
  }
  const previous=notebookEntryCounts(library);
  const result=mergeBooks(incoming);
  const added=notebookEntryCounts(library);
  const highlights=added.highlights-previous.highlights,notes=added.notes-previous.notes;
  const autoChapters=library.reduce((total,b)=>total+Chapters.hydrateFromRanges(b),0);
  const restoredWorkspace=finishWorkspaceImport();
  if(result.entriesAdded)recordImport(notebookBooks.length?'Amazon Notebook':'檔案匯入',result.entriesAdded,incoming.map(x=>x.title));
  if(!selected&&visibleBooks().length)selected=visibleBooks()[0].id;
  renderNav();renderContent();
  if(result.entriesAdded||result.booksAdded||restoredWorkspace||autoChapters||incoming.some(b=>b.chapterRanges?.length)||notebookBooks.length){
   const saved=await save();
   if(!saved){
    const msg='資料已讀取，但無法保存到本機書庫。請先下載完整書庫備份，勿關閉程式。';
    if(isNotebookFlow())rememberNotebookResult({heading:'Amazon Notebook 尚未完成儲存',detail:msg,tone:'error'});
    else setStatus(msg,true,15000);
    return;
   }
  }
  let covers=0,coverFailures=0;
  if(notebookBooks.length){
    showNotebookNotice('筆記已匯入，正在補齊封面…',`已加入 ${highlights} 條劃線、${notes} 則筆記；封面可能需要網路連線。`);
    const targets=notebookBooks.map(b=>NotebookImport.findExistingBook(library,b,U)).filter(Boolean);
    const coverResult=await fillNotebookCovers(targets,4,false);
    covers=coverResult.added;coverFailures=coverResult.failed;
  }
  const duplicates=result.duplicates+skippedCrossSource;
  const msg=`匯入 ${chosen.length} 個檔案：新增 ${result.booksAdded} 本書、${result.entriesAdded} 條記錄；略過 ${duplicates} 條重複`+
   (notebookBooks.length?`；Amazon 封面新增 ${covers} 張${coverFailures?'、未取得 '+coverFailures+' 張':''}`:'')+
   (errors.length?'；部分提示：'+errors.slice(0,3).join('；'):'')+(lastAutoBackupError||'');
  setStatus(msg,!!errors.length||!!lastAutoBackupError,errors.length?15000:12000);
  if(isNotebookFlow()){
   const heading=errors.length?'Amazon Notebook 已匯入（有部分警告）':(result.entriesAdded||result.booksAdded||covers)?'Amazon Notebook 匯入成功':'Amazon Notebook 沒有新內容';
   const detail=`已處理 ${notebookBooks.length} 本書；新增 ${result.booksAdded} 本書、${highlights} 條劃線、${notes} 則筆記；略過 ${duplicates} 條重複；封面新增 ${covers} 張${coverFailures?'、未取得 '+coverFailures+' 張':''}。`+
    (!result.entriesAdded&&!result.booksAdded?'內容可能已從 Kindle 書摘或先前的 Notebook 匯入。':'')+
    (errors.length?' 注意：'+errors.slice(0,2).join('；'):'')+(lastAutoBackupError||'');
   rememberNotebookResult({heading,detail,tone:errors.length||lastAutoBackupError?'error':'success'});
  }
 }catch(e){
   const msg='匯入程序異常：'+String(e?.message||e);
   setStatus(msg,true,16000);
   if(isNotebookFlow())rememberNotebookResult({heading:'Amazon Notebook 匯入未完成',detail:msg,tone:'error'});
 }finally{notebookImportBusy=false;}
}
// Optional online fetch; invoked only by a user's import or click.
async function fillNotebookCovers(books,maximum=12,manual=true){
 const api=window.openKnotesNotebook;
 if(!api?.cover){if(manual)setStatus('請使用最新版 Marke 桌面版取得 Notebook 封面',true,8000);return {added:0,failed:0};}
 const unique=[...new Map(books.filter(b=>b&&!b.deletedAt&&!b.cover&&b.asin).map(b=>[b.id,b])).values()];
 const targets=manual&&unique.length
  ? [...unique.slice(notebookCoverOffset%unique.length),...unique.slice(0,notebookCoverOffset%unique.length)].slice(0,maximum)
  : unique.slice(0,maximum);
 if(manual&&unique.length)notebookCoverOffset=(notebookCoverOffset+targets.length)%unique.length;
 let index=0,added=0,failed=0;
 // Two parallel downloads avoid freezing the UI and keep Amazon traffic modest.
 async function worker(){while(index<targets.length){
   const b=targets[index++];
   setStatus(`正在檢查 Notebook 封面（${index}/${targets.length}）：《${b.title}》`);
   try{
     const r=await api.cover(b.asin,b.notebookCoverUrl||'');
     if(r?.found){const src=`data:${r.mime};base64,${r.base64}`;
       if(safeCover(src)&&!b.cover){b.cover=src;added++;}else failed++;
     }else failed++;
   }catch{failed++;}
 }}
 await Promise.all([worker(),worker()]);
 if(added){renderNav();renderContent();await save();}
 if(manual)setStatus(`Notebook 封面補齊：成功 ${added} 張、未取得 ${failed} 張${unique.length>maximum?'；尚有 '+(unique.length-maximum)+' 本未嘗試':''}。`,failed>0,11000);
 return {added,failed};
}

function download(name,text,mime='application/json;charset=utf-8'){
 const blob=new Blob([text],{type:mime}),url=URL.createObjectURL(blob),a=el('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function backup(){
 if(!library.length){alert('目前沒有可匯出的書籍。');return;}
 download('marke_backup_'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(makePayload(),null,2)+'\n');
 setStatus('已下載完整書庫 JSON。請保留一份在其他磁碟或雲端。');
}
function book(){return library.find(b=>b.id===selected&&!b.deletedAt);}
// A cover should fill its own image element without adding white letterbox bands.
// Keep the whole picture and its original pixels; only calculate display dimensions.
function fitIntrinsicCover(img){
 if(!img?.naturalWidth||!img?.naturalHeight)return;
 const isHeader=img.classList.contains('header-cover') && img.closest('.book-heading');
 const isMetadata=img.classList.contains('cover-large') && img.closest('.cover-preview');
 const isSectionTile=img.classList.contains('section-grid-cover') && img.closest('.section-book-tile');
 if(!isHeader&&!isMetadata&&!isSectionTile)return;
 const compact=window.matchMedia('(max-width: 690px)').matches;
 const medium=window.matchMedia('(max-width: 950px)').matches;
 const maxWidth=isHeader?(compact?106:medium?138:148):isMetadata?104:(compact?82:108);
 const maxHeight=isHeader?(compact?154:medium?196:210):isMetadata?156:(compact?118:154);
 const scaleLimit=isSectionTile?1:Infinity;
 const scale=Math.min(maxWidth/img.naturalWidth,maxHeight/img.naturalHeight,scaleLimit);
 const width=Math.round(img.naturalWidth*scale*100)/100;
 const height=Math.round(img.naturalHeight*scale*100)/100;
 img.style.width=`${width}px`;
 img.style.height=`${height}px`;
 img.style.flexBasis=`${width}px`;
}
// Smaller previews on the 作者 / 標籤 pages should stay sharp: preserve the original image pixels whenever possible.
function coverNode(b,cls='cover-thumb'){
 const cover=safeCover(b.cover);
 if(!cover)return el('span',cls+' cover-placeholder','📕');
 const img=el('img',cls);img.alt=`《${b.title}》封面`;img.loading='lazy';
 if(cls==='header-cover'||cls==='cover-large'||cls==='section-grid-cover')img.addEventListener('load',()=>requestAnimationFrame(()=>fitIntrinsicCover(img)));
 img.src=cover;
 if(img.complete&&img.naturalWidth)requestAnimationFrame(()=>fitIntrinsicCover(img));
 return img;
}
// Recalculate book-cover sizes when a narrow window changes the maximum dimensions.
window.addEventListener('resize',()=>document.querySelectorAll('.book-heading img.header-cover, .cover-preview img.cover-large, .section-book-tile img.section-grid-cover').forEach(fitIntrinsicCover));
function renderNav(){
 $('shelf-label').textContent=`${tr('我的書架')} (${visibleBooks().length})`;
 if(activeSection!=='shelf'){renderSectionNav();return;}
 const nav=$('booklist');nav.replaceChildren();
 const summary=unreadSummary(visibleBooks()),banner=$('updates-summary');
 banner.replaceChildren();
 if(summary.total){
   banner.hidden=false;
   banner.append(el('div','updates-title',window.MarkeI18n.newBooks(summary.books)),
     el('div','updates-sub',window.MarkeI18n.newHighlights(summary.total,summary.highlights,summary.notes)),
     el('div','updates-hint','有新內容的書可標記已讀；書架順序依上方排序方式顯示'));
 }else banner.hidden=true;
 const categories=Sections.bookTags(library).map(group=>group.name);
 const picker=$('category-filter'),old=categoryFilter;
 picker.replaceChildren();const all=el('option','',tr('全部標籤'));all.value='';picker.append(all);
 categories.forEach(c=>{const o=el('option','',c);o.value=c;picker.append(o);});
 if(!categories.includes(old))categoryFilter='';picker.value=categoryFilter;
 for(const b of sortShelfBooks(visibleBooks(),shelfSortMode)){
   if(categoryFilter&&!Sections.bookTagsFor(b).some(t=>norm(t)===norm(categoryFilter)))continue;
   if(bookSearch && ![b.title,b.author,...BookAuthors.forBook(b),...Sections.bookTagsFor(b)].some(x=>norm(x).includes(norm(bookSearch))))continue;
   const fresh=unreadCounts(b);
   const btn=el('button','bookbtn'+(b.id===selected?' active':'')+(fresh.total?' book-has-updates':''));btn.type='button';
   if(fresh.total)btn.title=`新內容 ${fresh.total} 條（書摘 ${fresh.highlights}、筆記 ${fresh.notes}）；點擊查看，之後可標記已讀`;
   btn.append(coverNode(b));
   const label=el('span','booklist-label');
   const titleRow=el('div','booktitle-row');titleRow.append(el('div','booktitle',b.title));
   if(fresh.total)titleRow.append(el('span','book-new-badge',`新 ${fresh.total}`));
   label.append(titleRow,el('div','bookauthor',b.author||'作者未提供'));
   // Book tags are managed in the detail header; keep the navigation compact.
   label.append(el('div','bookcount',locCount('entries',b.entries.length)));
   if(fresh.total)label.append(el('div','book-new-detail',`${fresh.highlights} 條新書摘 · ${fresh.notes} 條新筆記`));
   btn.append(label);
   btn.addEventListener('click',()=>{selected=b.id;search='';filter='all';editId=null;adding=false;editingBook=false;editingReview=false;bookPane='highlights';renderNav();renderContent();});
   nav.append(btn);
 }
 if(!nav.childElementCount)nav.append(el('p','msg nav-empty','沒有符合條件的書籍'));
}
// v0.10 — Seven views share one local library; Notion export uses explicit opt-in.
function recordImport(source,count,books){
 if(!count)return;
 workspace.importEvents.push(Sections.createImportEvent({source,count,books}));
 workspace.importEvents=workspace.importEvents.slice(-300);
}
let pendingImportedCollections=[];
function importWorkspace(raw,sourceBooks){
 if(!raw||typeof raw!=='object')return;
 const incoming=Sections.normalizeWorkspace(raw);
 pendingImportedCollections.push({collections:incoming.collections,authorImages:incoming.authorImages,sourceBooks:Array.isArray(sourceBooks)?sourceBooks:[]});
 for(const item of incoming.importEvents){
   if(!workspace.importEvents.some(x=>x.id===item.id))workspace.importEvents.push(item);
 }
 workspace.importEvents=workspace.importEvents.slice(-300);
}
function finishWorkspaceImport(){
 const modified=pendingImportedCollections.length>0;
 for(const item of pendingImportedCollections){
   if(!workspace.authorImages)workspace.authorImages=Object.create(null);
   for(const [key,photo] of Object.entries(item.authorImages||{})){
     if(!Object.hasOwn(workspace.authorImages,key))workspace.authorImages[key]=photo;
   }
   for(const c of item.collections){
     let existing=workspace.collections.find(x=>x.name===c.name);
     if(!existing){existing={id:uid(),name:c.name,bookIds:[]};workspace.collections.push(existing);}
     for(const oldId of c.bookIds){
       const raw=item.sourceBooks.find(b=>b.id===oldId);
       const current=library.find(b=>b.id===oldId)||(raw&&library.find(b=>U.sameBook(b,raw)));
       if(current&&!existing.bookIds.includes(current.id))existing.bookIds.push(current.id);
     }
   }
 }
 pendingImportedCollections=[];return modified;
}
const sectionTitles={shelf:'我的書架',collections:'收藏夾',authors:'作者',tags:'標籤',history:'最近匯入',trash:'已刪除',settings:'偏好設定'};
function switchSection(name){
 if(!sectionTitles[name])return;
 activeSection=name;sectionQuery='';sectionSelected=name==='settings'?'account':null;editId=null;adding=false;editingBook=false;
 document.querySelectorAll('.rail-btn[data-section]').forEach(btn=>{
   const current=btn.dataset.section===activeSection;btn.classList.toggle('active',current);
   if(current)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');
 });
 document.querySelector('.app').classList.toggle('view-other',name!=='shelf');
 $('section-panel').hidden=name==='shelf';
 $('section-search').value='';
 $('section-search').hidden=name==='settings';
 renderNav();renderContent();
}
function folderIconNode(mode='is-nav'){
 const wrap=el('span','folder-icon '+mode);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('aria-hidden','true');
 const back=document.createElementNS('http://www.w3.org/2000/svg','path');
 back.setAttribute('d','M8 20.5c0-3 2.4-5.5 5.5-5.5h12l4.7 5H50.5c3 0 5.5 2.5 5.5 5.5v21c0 3-2.5 5.5-5.5 5.5h-37A5.5 5.5 0 0 1 8 46.5v-26Z');
 const front=document.createElementNS('http://www.w3.org/2000/svg','path');
 front.setAttribute('d','M7.5 25.5h49l-4.4 18.2a5 5 0 0 1-4.9 3.8H13.3a5 5 0 0 1-4.9-6L7.5 25.5Z');
 const tab=document.createElementNS('http://www.w3.org/2000/svg','path');
 tab.setAttribute('d','M23 31.5h17');
 svg.append(back,front,tab);wrap.append(svg);return wrap;
}
function sectionItems(){
 if(activeSection==='settings')return [{id:'general',title:'通用',sub:'外觀、字級',icon:'⚙'}, {id:'import',title:'匯入',sub:'Kindle 與檔案',icon:'⇥'},{id:'export',title:'匯出',sub:'本機 JSON 備份',icon:'⇤'}, {id:'account',title:'帳戶',sub:'頭像、用戶名',icon:'◉'}, {id:'sync',title:'同步',sub:'僅自動匯出 Notion',icon:'↻'}];
 if(activeSection==='collections')return workspace.collections.map(c=>({id:c.id,title:c.name,sub:locCount('books',c.bookIds.filter(id=>visibleBooks().some(b=>b.id===id)).length),icon:folderIconNode('is-nav')}));
 if(activeSection==='authors')return Sections.authors(library).map(a=>({id:a.name,title:a.name,sub:locCount('books',a.count),icon:'◉'}));
 if(activeSection==='tags')return Sections.bookTags(library).map(t=>({id:t.name,title:t.name,sub:locCount('books',t.books.length),icon:'#'}));
 if(activeSection==='history')return Sections.recentGroups(workspace).map(g=>({id:g.date,title:g.date,sub:`新增 ${g.added} 條`,icon:'◷'}));
 if(activeSection==='trash')return Sections.deleted(library).map(b=>({id:b.id,title:b.title,sub:b.author||'作者未提供',icon:'▤',book:b}));
 return [];
}
function renderSectionNav(){
 const name=activeSection,host=$('section-list');host.replaceChildren();
 $('section-title').textContent=tr(sectionTitles[name]);
 const plus=$('section-add');plus.hidden=name!=='collections';
 $('section-search').placeholder=`${tr('搜尋…')} ${tr(sectionTitles[name])}`;
 const items=sectionItems(),needle=norm(sectionQuery);
 const shown=items.filter(x=>!needle||norm(x.title+' '+x.sub).includes(needle));
 if(!items.some(x=>x.id===sectionSelected))sectionSelected=items[0]?.id||null;
 for(const item of shown){
   const button=el('button','section-list-button'+(sectionSelected===item.id?' active':''));button.type='button';
   const iconHolder=el('span','section-item-icon');
   if(item.icon&&typeof item.icon==='object'&&item.icon.nodeType===1)iconHolder.append(item.icon);
   else iconHolder.textContent=item.icon;
   button.append(iconHolder);
   const label=el('span','section-item-text');label.append(el('strong','',activeSection==='settings'?tr(item.title):item.title),el('small','',activeSection==='settings'?tr(item.sub):item.sub));button.append(label);
   if(activeSection==='collections'){
     button.draggable=true;button.classList.add('collection-draggable');
     button.title=tr('拖曳調整收藏夾順序');
     const grip=el('span','collection-drag-grip','⠿');
     grip.setAttribute('aria-hidden','true');button.append(grip);
     button.addEventListener('dragstart',event=>{
       draggedCollectionId=item.id;button.classList.add('is-dragging');
       event.dataTransfer.effectAllowed='move';
       event.dataTransfer.setData('text/plain','marke-collection:'+item.id);
     });
     button.addEventListener('dragover',event=>{
       if(!draggedCollectionId||draggedCollectionId===item.id)return;
       event.preventDefault();event.dataTransfer.dropEffect='move';button.classList.add('is-drop-target');
     });
     button.addEventListener('dragleave',()=>button.classList.remove('is-drop-target'));
     button.addEventListener('drop',event=>{
       event.preventDefault();button.classList.remove('is-drop-target');
       const transferred=event.dataTransfer.getData('text/plain');
       const source=draggedCollectionId;
       draggedCollectionId=null;
       if(transferred!=='marke-collection:'+source||!source||source===item.id)return;
       void moveCollectionTo(source,item.id);
     });
     button.addEventListener('dragend',()=>{
       draggedCollectionId=null;
       host.querySelectorAll('.is-dragging,.is-drop-target').forEach(x=>x.classList.remove('is-dragging','is-drop-target'));
     });
   }
   button.addEventListener('click',()=>{sectionSelected=item.id;renderSectionNav();renderSectionContent();});host.append(button);
 }
 if(!shown.length)host.append(el('p','msg nav-empty',needle?'沒有符合搜尋的項目':'此欄目目前沒有資料'));
}
function sectionHeader(title,description){
 const head=el('div','section-head');head.append(el('div','section-kicker',sectionTitles[activeSection]),el('h1','',title));
 if(description)head.append(el('p','section-description',description));return head;
}
function sectionEmpty(host,title,message,emoji='📚'){
 const box=el('div','section-blank');
 const icon=emoji&&typeof emoji==='object'&&emoji.nodeType===1?emoji:el('div','empty-icon',emoji);
 if(icon.classList)icon.classList.add('empty-icon');
 box.append(icon,el('h2','',title),el('p','',message));host.append(box);
}
function openFromSection(b){selected=b.id;bookPane='highlights';editingReview=false;switchSection('shelf');}
function appendBookTiles(host,books){
 const grid=el('div','section-book-grid');
 for(const b of books){
   const button=el('button','section-book-tile');button.type='button';button.append(coverNode(b,'section-grid-cover'));
   const main=el('span','section-book-main');
   const label=el('span','section-book-label');
   const authorLine=BookAuthors.forBook(b).join(' / ')||b.author||'作者未提供';
   label.append(el('strong','',b.title),el('small','section-book-author',authorLine));
   const meta=el('span','section-book-meta');
   meta.append(el('span','',`${b.entries.length} 條記錄`));
   const tagNames=Sections.bookTagsFor(b).filter(Boolean).filter((name,index,list)=>list.indexOf(name)===index).slice(0,3);
   const readingTag=trim(b.category);
   if(readingTag&&!tagNames.some(t=>norm(t)===norm(readingTag)))meta.append(el('span','section-book-chip soft',readingTag));
   if(tagNames.length){
     const tagsWrap=el('span','section-book-tags');
     for(const name of tagNames)tagsWrap.append(el('span','section-book-chip','#'+name));
     main.append(label,meta,tagsWrap);
   }else main.append(label,meta);
   main.append(el('span','section-book-foot',tr('點擊查看書摘')+' →'));
   button.append(main);
   button.addEventListener('click',()=>openFromSection(b));grid.append(button);
 }
 host.append(grid);
}
function appendCoverWall(host,books){
 const wall=el('div','section-cover-wall');
 for(const b of books){
   const item=el('button','cover-wall-item');item.type='button';
   const image=el('span','cover-wall-visual');image.append(coverNode(b,'cover-wall-cover'));
   const title=el('strong','cover-wall-title',b.title);
   const author=el('small','cover-wall-author',BookAuthors.forBook(b).join(' / ')||b.author||tr('作者未提供'));
   const count=el('small','cover-wall-count',locCount('entries',b.entries.length));
   item.append(image,title,author,count);
   item.addEventListener('click',()=>openFromSection(b));
   wall.append(item);
 }
 host.append(wall);
}
function makeBookStats(books,withLatest=false){
 const summary=Sections.bookStats(books);
 const grid=el('div','library-insights');
 const counts=[['books',summary.books],['highlights',summary.highlights],['notes',summary.notes]];
 for(const [kind,count] of counts){
   const item=el('div','library-insight');
   item.append(el('strong','',String(count)),el('span','',tr(kind==='books'?'書籍':kind==='highlights'?'書摘':'筆記')));
   grid.append(item);
 }
 if(withLatest){
   const latest=el('div','library-insight library-insight-latest');
   latest.append(el('strong','',summary.latestBook?.title||tr('未記錄')));
   latest.append(el('span','',tr('最近更新書籍')+(summary.latestAt?' · '+summary.latestAt.slice(0,10):'')));
   grid.append(latest);
 }
 return grid;
}
function renderSectionContent(){
 const host=$('content');host.replaceChildren();
 if(activeSection==='collections')return renderCollections(host);
 if(activeSection==='authors')return renderAuthors(host);
 if(activeSection==='tags')return renderTagView(host);
 if(activeSection==='history')return renderHistory(host);
 if(activeSection==='trash')return renderTrash(host);
 if(activeSection==='settings')return renderSettings(host);
}
function settingsCard(host,title,description){
 const sec=el('section','preferences-card');sec.append(el('h2','',title));
 if(description)sec.append(el('p','preferences-help',description));host.append(sec);return sec;
}
function preferencesRow(parent,label,control,description){
 const row=el('div','preferences-row');const left=el('div','preferences-row-label');left.append(el('strong','',label));
 if(description)left.append(el('small','',description));row.append(left,control);parent.append(row);return row;
}
function preferencesButton(label,callback,primary=false){return makeButton(label,callback,'btn small'+(primary?' primary':''));}
// RC3.1 UI: group Import by real-world source; do not change importer callbacks.
function importSourceGroup(host,title,description){
 const group=el('section','import-source-group');
 group.append(el('h2','import-source-title',title));
 group.append(el('p','import-source-description',description));
 host.append(group);
 return group;
}
function importCompactStatus(parent,label,value){
 const status=el('div','import-source-status');
 status.setAttribute('role','status');
 status.append(el('span','import-source-status-label',label));
 const text=el('div','notebook-last-import',value);
 status.append(text);parent.append(status);return text;
}
function importExtraSection(host,title,description){
 const details=el('details','import-extra-section');
 details.append(el('summary','import-extra-summary',title));
 const content=el('div','import-extra-body');
 if(description)content.append(el('p','import-source-description',description));
 details.append(content);host.append(details);return content;
}

function settingMessage(parent){if(notionMessage){const msg=el('div','preferences-notice',notionMessage);parent.append(msg);}}
// v0.13.9: keep the privacy and backup disclosure next to cloud-export controls.
// This card is intentionally independent of the Notion connection state.
function renderSyncBackupInfo(host){
 const card=settingsCard(host,'本機資料與備份','你的書庫與閱讀筆記優先保存在本機。');
 card.classList.add('sync-backup-card');
 const list=el('ul','sync-backup-list');
 for(const line of [
   '只有啟用 Notion 匯出時，書摘才會傳送到 Notion。',
   '關閉 Märke 後，不會在背景持續同步。',
   '請定期下載完整書庫備份。'
 ])list.append(el('li','',line));
 card.append(list);
 const buttons=el('div','sync-backup-actions');
 buttons.append(
   preferencesButton('下載完整書庫備份 JSON',()=>$('backup').click(),true),
   preferencesButton('開啟自動備份資料夾',()=>$('open-backups').click())
 );
 card.append(buttons);
}
// v0.15.0 — manual, private cloud snapshots; no automatic synchronization or overwrite.
let cloudNoticeTimer=null,cloudNoticeTracked='';
function displayCloudMessage(card){
 if(!cloudMessage){cloudNoticeTracked='';if(cloudNoticeTimer){clearTimeout(cloudNoticeTimer);cloudNoticeTimer=null;}return;}
 const text=el('p','cloud-message',cloudMessage);
 text.setAttribute('role','status');card.append(text);
 // Transient success/info banners disappear; failures and pending authorization stay readable.
 const permanent=/失敗|錯誤|無法|尚未|請先|授權未完成|正在/.test(cloudMessage);
 if(cloudNoticeTracked!==cloudMessage){
  cloudNoticeTracked=cloudMessage;
  if(cloudNoticeTimer){clearTimeout(cloudNoticeTimer);cloudNoticeTimer=null;}
  if(!permanent){const expected=cloudMessage;cloudNoticeTimer=setTimeout(()=>{
   if(cloudMessage===expected){cloudMessage='';cloudNoticeTracked='';renderSettingsInto();}
   cloudNoticeTimer=null;
  },6000);}
 }
}
function cloudProviderLabel(provider){return provider==='google'?'Google Drive':'Microsoft OneDrive';}
async function cloudAction(fn){
 if(cloudUiBusy)return;
 cloudUiBusy=true;renderSettingsInto();
 try{await fn();}
 catch(e){cloudMessage='操作失敗：'+e.message;}
 finally{
  cloudUiBusy=false;
  try{if(window.markeCloud)cloudState=await window.markeCloud.status();}catch{}
  renderSettingsInto();
 }
}
async function loadCloudFiles(){
 cloudFiles=await window.markeCloud.list(cloudProvider);
 cloudMessage=cloudFiles.length?`找到 ${cloudFiles.length} 份雲端備份。`:'雲端專用資料夾目前沒有 Märke 備份。';
}
// Desktop publishers may register their own OAuth applications and configure
// reader_oauth_config.js. Never invent or ship other services' client IDs.
function readerOAuthConfig(provider){
 const config=window.MarkeReaderOAuthConfig?.[provider]||{};
 const clientId=typeof config.clientId==='string'?config.clientId.trim():'';
 const clientSecret=provider==='google'&&typeof config.clientSecret==='string'?config.clientSecret.trim():'';
 return {clientId,clientSecret,ready:!!clientId&&(provider!=='google'||!!clientSecret)};
}
function readerNotice(parent,text){const n=el('p','reader-sync-notice',text);n.setAttribute('role','status');parent.append(n);return n;}
function readerActions(parent,...buttons){const row=el('div','reader-sync-actions');row.append(...buttons);parent.append(row);return row;}
function readerAdvanced(parent,title,description){
 const details=el('details','reader-sync-advanced');
 details.append(el('summary','',title));
 if(description)details.append(el('p','preferences-help',description));
 parent.append(details);return details;
}
function showReaderCloudLogin(provider){
 const config=readerOAuthConfig(provider);
 if(document.getElementById('reader-cloud-login-dialog'))return;
 const overlay=el('div','reader-login-overlay');overlay.id='reader-cloud-login-dialog';
 const modal=el('section','reader-login-dialog');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
 const heading=el('h2','',`連接 ${cloudProviderLabel(provider)}`);heading.id='reader-cloud-login-title';
 modal.setAttribute('aria-labelledby',heading.id);
 const dismiss=el('button','reader-login-close','×');dismiss.type='button';dismiss.setAttribute('aria-label','關閉登入視窗');
 const close=()=>{document.removeEventListener('keydown',onKey);overlay.remove();};
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
 dismiss.addEventListener('click',close);
 overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 modal.append(dismiss,heading,el('p','reader-login-desc','Märke 會使用系統瀏覽器開啟官方授權頁；請不要將帳號密碼輸入 Märke。'));
 const actions=el('div','reader-login-buttons');
 if(config.ready){
  const primary=preferencesButton('在瀏覽器登入並授權',async()=>{
   close();await cloudAction(async()=>{
    cloudMessage='正在開啟官方帳號授權，請在瀏覽器完成登入…';
    await window.markeCloud.connect(provider,config.clientId,provider==='google'?config.clientSecret:undefined);
    cloudFiles=[];cloudMessage=`${cloudProviderLabel(provider)} 已連接，可以進行手動備份。`;
   });
  },true);actions.append(primary);
 }
 // If the old Windows DPAPI token can't be decrypted, the reader can
 // re-authorize with the *same registered OAuth application*, using the
 // Google Cloud Desktop app JSON. The native file picker is main-process only.
 if(provider==='google'){
  const reauth=preferencesButton('選擇 Google OAuth 設定檔並登入',async()=>{
   close();await cloudAction(async()=>{
    const result=await window.markeCloud.connectGoogleDesktopJson();
    if(result.canceled){cloudMessage='已取消 Google 登入，原有書庫沒有變動。';return;}
    cloudFiles=[];
    cloudMessage='Google Drive 已重新授權成功，可以手動備份與還原。';
   });
  },!config.ready);
  actions.append(reauth);
 }
 // Never copy raw authorization tokens through the web page. The main process
 // opens a native file picker and decrypts only the user-selected legacy file.
 const reuse=preferencesButton('沿用舊版已授權帳號',async()=>{
  close();await cloudAction(async()=>{
   const imported=await window.markeCloud.reuseExisting(provider);
   if(imported.canceled){cloudMessage='已取消沿用舊版登入，原有資料不變。';return;}
   cloudFiles=[];cloudMessage=`已安全沿用舊版 ${cloudProviderLabel(provider)} 授權，請點「查看備份」確認連線。`;
  });
 },!config.ready);
 actions.append(reuse);
 if(!config.ready){
  modal.append(el('p','reader-login-info',provider==='google'?'若舊版加密授權無法解開，請選「Google OAuth 設定檔並登入」，選取你從 Google Cloud 下載的桌面 OAuth 用戶端 JSON，再在 Google 官方頁面重新授權。無需匯入舊 Token。':'若舊版加密授權無法解開，請使用進階設定重新連接自己的 OAuth 應用。'));
  modal.append(el('p','reader-login-warning','尚未配置供所有讀者使用的公開 OAuth 應用：第一次使用的讀者目前仍須由發行者完成官方應用設定。'));
 }
 modal.append(actions);
 const cancel=preferencesButton('稍後再說',close);modal.append(cancel);
 overlay.append(modal);document.body.append(overlay);document.addEventListener('keydown',onKey);
 (actions.querySelector?.('button')||dismiss).focus?.();
}
function renderCloudBackup(host){
 const card=settingsCard(host,'雲端書庫備份','把閱讀書庫備份至自己的雲端空間，隨時下載或安全合併還原。這不是即時雙向同步。');
 card.classList.add('reader-sync-card','cloud-backup-card');
 const api=window.markeCloud;
 if(!api){readerNotice(card,'請使用 Windows 桌面版進行雲端備份。');return;}
 const selection=el('div','reader-provider-grid');
 for(const provider of ['google','onedrive']){
  const chosen=provider===cloudProvider;
  const connected=!!cloudState?.[provider]?.connected;
  const button=el('button','reader-provider-choice'+(chosen?' active':''));
  button.type='button';button.disabled=cloudUiBusy;
  button.setAttribute('aria-pressed',String(chosen));
  button.append(el('strong','',cloudProviderLabel(provider)));
  button.append(el('small','',connected?'● 已連接':'尚未連接'));
  button.addEventListener('click',()=>{cloudProvider=provider;cloudFiles=[];cloudMessage='';try{localStorage.setItem(CLOUD_PROVIDER_KEY,provider);}catch{}renderSettingsInto();});
  selection.append(button);
 }
 card.append(selection);
 if(cloudUiBusy)card.append(el('p','preferences-help','正在處理雲端操作，請完成後再操作其他項目…'));
 if(!cloudState.encryptionReady){
  readerNotice(card,'此裝置目前無法安全加密保存授權資訊，因此暫停雲端登入。你仍可以使用本機 JSON 備份。');
  readerActions(card,preferencesButton('下載本機書庫備份',()=>$('backup').click(),true));
  displayCloudMessage(card);return;
 }
 const connected=!!cloudState[cloudProvider]?.connected;
 if(!connected){
  const config=readerOAuthConfig(cloudProvider);
  card.append(el('p','reader-login-inline','連接帳號後可手動備份與還原。已在舊版 Marke 授權過的帳號，也可以安全沿用。'));
  const login=preferencesButton(`連接 ${cloudProviderLabel(cloudProvider)}`,()=>showReaderCloudLogin(cloudProvider),true);
  login.disabled=cloudUiBusy;
  readerActions(card,login,preferencesButton('先下載本機 JSON 備份',()=>$('backup').click()));

  const advanced=readerAdvanced(card,'進階設定 · 自行註冊 OAuth 應用','一般讀者不需要填寫以下資料；若發行者尚未配置登入服務，熟悉開發者平台的使用者可以自行註冊桌面 OAuth 應用。');
  const form=el('div','cloud-auth-form');
  const label=el('label','cloud-client-label');label.append(el('span','',cloudProvider==='google'?'Google OAuth Client ID':'Microsoft Application (client) ID'));
  const input=el('input','preferences-input');input.type='text';input.autocomplete='off';input.spellcheck=false;
  input.placeholder=cloudProvider==='google'?'000000000000-xxxxxxxx.apps.googleusercontent.com':'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
  input.setAttribute('aria-label','OAuth Client ID');label.append(input);form.append(label);
  let secretInput=null;
  if(cloudProvider==='google'){
   const secretLabel=el('label','cloud-client-label');secretLabel.append(el('span','','Google 桌面 OAuth Client Secret'));
   secretInput=el('input','preferences-input');secretInput.type='password';secretInput.autocomplete='new-password';secretInput.spellcheck=false;
   secretInput.placeholder='GOCSPX-…';secretInput.setAttribute('aria-label','Google OAuth Client Secret');secretLabel.append(secretInput);form.append(secretLabel);
  }
  const button=preferencesButton('使用自行建立的 OAuth 應用連接',()=>cloudAction(async()=>{
   const provider=cloudProvider,clientId=input.value.trim(),secret=secretInput?.value.trim()||'';
   if(!clientId)throw Error('請先輸入自己的 Client ID');
   if(provider==='google'&&!secret)throw Error('請先輸入 Google 桌面 OAuth Client Secret');
   await api.connect(provider,clientId,provider==='google'?secret:undefined);
   cloudFiles=[];cloudMessage=`${cloudProviderLabel(provider)} 連接成功。`;
  }),true);button.disabled=cloudUiBusy;form.append(button);advanced.append(form);
  advanced.append(el('p','reader-sync-small','登入使用官方系統瀏覽器與 OAuth PKCE；登入憑證在本機加密保存，不會進入書庫 JSON。公開發行前，需由開發者配置並審核各平台 OAuth 應用。'));
 }else{
  const status=el('div','cloud-connection');
  status.append(el('span','cloud-online-dot'),el('strong','',tr('已連接')+' · '+cloudProviderLabel(cloudProvider)));
  const disconnect=preferencesButton(tr('斷開連接'),()=>cloudAction(async()=>{
   if(!confirm(tr('確定斷開這個雲端帳號？已上傳的備份不會被刪除。')))return;
   await api.disconnect(cloudProvider);cloudFiles=[];cloudMessage=tr('已斷開連接，本機書庫未修改。');
  }));disconnect.disabled=cloudUiBusy;status.append(disconnect);card.append(status);
  const controls=el('div','cloud-toolbar');
  const upload=preferencesButton(tr('上傳目前書庫備份'),()=>cloudAction(async()=>{
   if(!persistence)throw Error('本機資料庫無法使用，請勿上傳');
   if(!library.length)throw Error('目前書庫是空的；不會上傳空白備份');
   if(!confirm(`將目前 ${library.length} 本書、${totalEntries()} 條記錄備份至 ${cloudProviderLabel(cloudProvider)}？\n這是新增備份，不會覆蓋任何雲端舊檔。`))return;
   const result=await savePending;
   if(result===false)throw Error('本機儲存尚未成功，請先排查');
   const payload=JSON.stringify(makePayload());
   const uploaded=await api.upload(cloudProvider,payload);
   cloudMessage=`備份上傳成功：${uploaded.name}（${uploaded.books} 本書、${uploaded.entries} 條記錄）`;
   cloudFiles=await api.list(cloudProvider);
  }),true);
  const refresh=preferencesButton(tr('查看／重新整理備份清單'),()=>cloudAction(loadCloudFiles));
  upload.disabled=refresh.disabled=cloudUiBusy;
  controls.append(upload,refresh);card.append(controls);
  const list=el('div','cloud-snapshot-list');
  if(!cloudFiles.length){list.append(el('p','preferences-help',tr('尚未載入備份列表。點「查看／重新整理備份清單」。')));}
  else for(const backup of cloudFiles){
   const item=el('div','cloud-snapshot-item');
   const description=el('div','cloud-snapshot-meta');
   description.append(el('strong','',backup.name));
   const size=Math.max(0,Number(backup.size)||0)/1024/1024;
   const when=backup.modifiedTime?new Date(backup.modifiedTime).toLocaleString():tr('日期未記錄');
   description.append(el('span','',`${when} · ${size.toFixed(2)} MB`));
   const actions=el('div','cloud-snapshot-actions');
   const download=preferencesButton(tr('下載 JSON'),()=>cloudAction(async()=>{
    const outcome=await api.download(cloudProvider,backup.id);
    if(outcome.saved)cloudMessage=`已下載 ${outcome.filename}（${outcome.books} 本書）`;
    else cloudMessage=tr('已取消下載。');
   }));
   const restore=preferencesButton(tr('合併還原至本機'),()=>cloudAction(async()=>{
    if(!persistence)throw Error('本機書庫不可用，不能還原');
    const result=await api.read(cloudProvider,backup.id);
    const fromRemote=JSON.parse(result.text);
    const incoming=readJson(result.text);
    if(!confirm(`準備將這份備份合併還原至本機：\n\n${result.name}\n${result.details.books} 本書 · ${result.details.entries} 條記錄\n\n已有書摘不會直接覆蓋；還原前會自動保存一份本機完整快照。是否繼續？`))return;
    // A successful local snapshot is mandatory; never modify data without it.
    if(await savePending===false)throw Error('本機書庫儲存尚未成功，還原已取消');
    if(!window.openKnotesBackups?.save)throw Error('本機安全備份不可用，還原已取消');
    const prior=JSON.stringify(makePayload());
    const rollback=await window.openKnotesBackups.save(prior);
    if(!rollback?.ok)throw Error('還原前本機快照未建立，操作已取消');
    const oldBooks=library,oldWorkspace=workspace;
    library=JSON.parse(JSON.stringify(oldBooks));workspace=Sections.normalizeWorkspace(JSON.parse(JSON.stringify(oldWorkspace)));
    try{
     const merged=mergeBooks(incoming.map(book=>({...book,_legacyBackup:!book.addedAt})));
     importWorkspace(fromRemote.workspace,fromRemote.books);
     finishWorkspaceImport();
     const ok=await save();if(!ok)throw Error('無法保存合併後的本機書庫');
     if(!selected||!visibleBooks().some(b=>b.id===selected))selected=visibleBooks()[0]?.id||null;
     renderNav();
     cloudMessage=`安全還原完成：新增 ${merged.booksAdded} 本書、${merged.entriesAdded} 條記錄；已略過 ${merged.duplicates} 條重複。原有資料仍保留。`;
    }catch(error){
     library=oldBooks;workspace=oldWorkspace;pendingImportedCollections=[];renderNav();
     throw error;
    }
   }));
   download.disabled=restore.disabled=cloudUiBusy;
   actions.append(download,restore);item.append(description,actions);list.append(item);
  }
  card.append(list);
 }
 displayCloudMessage(card);
 card.append(el('p','reader-sync-small','僅在你按下備份時上傳；Google 備份位於隱藏 appDataFolder，OneDrive 位於 Apps 應用程式資料夾。JSON 尚未端對端加密，建議另留離線備份。'));
}

let notionNoticeTimer=null,notionNoticeTracked='';
let notionReaderTarget='',notionReaderPending=false;
let notionReaderPages=[],notionReaderPageChoice='',notionReaderCheckTimer=null;
let notionReaderReauth=false;
let notionReaderChecking=false,notionReaderStartTime=0;
async function notionReaderCheckAuthorization(){
 if(!notionReaderPending||notionReaderChecking||!window.openKnotesNotion)return;
 notionReaderChecking=true;
 try{
  const result=await window.openKnotesNotion.oauthFinish();
  if(result?.status==='choose_page'){
   notionReaderPending=false;
   notionReaderPages=Array.isArray(result.pages)?result.pages.slice(0,80):[];
   notionReaderPageChoice=notionReaderPages[0]?.id||'';
   notionMessage=result.warning||'Notion 已授權。請選擇書摘要存放的頁面。';
   renderSettingsInto();
  }else if(result?.status==='pending'){
   if(Date.now()-notionReaderStartTime>8*60*1000){
    notionReaderPending=false;notionMessage='Notion 授權等待逾時，請重新登入。';
    try{await window.openKnotesNotion.oauthCancel();}catch{}
    renderSettingsInto();
   }
  }
 }catch(error){
  notionReaderPending=false;
  notionMessage='Notion 登入失敗：'+String(error.message||error).slice(0,160);
  renderSettingsInto();
 }finally{
  notionReaderChecking=false;
  if(notionReaderCheckTimer){clearTimeout(notionReaderCheckTimer);notionReaderCheckTimer=null;}
  if(notionReaderPending){notionReaderCheckTimer=setTimeout(notionReaderCheckAuthorization,2400);}
 }
}
function notionSummary(result,label){
 return `${label}完成：新增書籍 ${result.booksCreated||0} 本、新增 ${result.added||0} 條、更新 ${result.updated||0} 條、略過 ${result.unchanged||0} 條。`;
}
function renderReaderNotion(host){
 const card=settingsCard(host,'Notion 閱讀筆記','把本機書摘單向匯出至你授權的 Notion 頁面；本機資料不會被刪除。');
 card.classList.add('reader-sync-card','reader-notion-card');
 const api=window.openKnotesNotion;
 if(!api){readerNotice(card,'目前只能在 Windows 桌面版設定 Notion 匯出。');return;}
 const connected=!!(notionState.oauthConnected||notionState.apiConnected)&&!notionReaderReauth;
 if(!connected){
  const intro=el('div','reader-sync-callout');
  intro.append(el('strong','','使用 Notion 帳號登入'));
  intro.append(el('p','','點擊登入後，會開啟 Notion 官方授權頁。選好允許存取的頁面，回到 Märke 即可完成連接；不必輸入 API Token。'));
  intro.append(el('p','reader-sync-small','目前仍是測試授權服務。正式向其他讀者公開前，請先將 OAuth 中繼服務部署到正式環境。'));
  card.append(intro);
  if(notionReaderPages.length){
   const choices=el('label','reader-sync-field');choices.append(el('span','','選擇書摘的存放頁面'));
   const select=el('select','preferences-input');select.setAttribute('aria-label','選擇 Notion 目標頁面');
   for(const item of notionReaderPages){const opt=el('option','',item.title);opt.value=item.id;select.append(opt);}
   select.value=notionReaderPageChoice||notionReaderPages[0].id;
   select.addEventListener('change',()=>{notionReaderPageChoice=select.value;});
   choices.append(select);card.append(choices);
  }
  if(notionReaderPages.length||notionReaderPageChoice){
   const complete=preferencesButton('確認頁面並完成連接',async()=>{
    const chosen=notionReaderPageChoice||notionReaderPages[0]?.id;
    if(!chosen){notionMessage='請選擇要存放書摘的頁面。';renderSettingsInto();return;}
    complete.disabled=true;
    try{
     const result=await api.oauthComplete(chosen);
     if(result.status==='connected'){
      notionState=result.notion;notionReaderPages=[];notionReaderPageChoice='';
      notionReaderTarget='';notionReaderReauth=false;notionMessage='Notion 登入成功，已連接選定頁面。';
     }
    }catch(e){notionMessage='連接失敗：'+e.message;}
    renderSettingsInto();
   },true);
   card.append(complete);
  }
  if(notionReaderPending)card.append(el('p','reader-sync-small','請在瀏覽器完成 Notion 授權。Märke 會自動偵測授權結果。'));
  if(!notionReaderPending&&!notionReaderPages.length){
   const start=preferencesButton('使用 Notion 登入',async()=>{
    start.disabled=true;
    try{
     await api.oauthStart();notionReaderPending=true;notionReaderStartTime=Date.now();
     notionReaderPages=[];notionReaderPageChoice='';
     notionMessage='正在等待 Notion 官方授權；請在瀏覽器選取頁面並允許存取。';
     notionReaderCheckAuthorization();
    }catch(e){notionMessage='無法啟動 Notion 登入：'+e.message;}
    renderSettingsInto();
   },true);
   card.append(start);
  }
  if(notionReaderPending){
   const check=preferencesButton('已完成授權？立即檢查',()=>notionReaderCheckAuthorization());
   const cancel=preferencesButton('取消登入',async()=>{
    notionReaderPending=false;if(notionReaderCheckTimer){clearTimeout(notionReaderCheckTimer);notionReaderCheckTimer=null;}
    await api.oauthCancel();notionMessage='已取消 Notion 登入。';renderSettingsInto();
   });
   readerActions(card,check,cancel);
  }
  if(notionReaderPages.length===0&&!notionReaderPending&&/頁面清單讀取失敗|Notion 已授權/.test(notionMessage)){
   const fallback=readerAdvanced(card,'找不到頁面？手動指定目標','先在 Notion 授權頁面選擇這個頁面，再在此貼上連結。');
   const field=el('label','reader-sync-field');field.append(el('span','','已授權 Notion 頁面連結'));
   const page=el('input','preferences-input');page.placeholder='https://www.notion.so/…';page.value=notionReaderTarget;
   page.addEventListener('input',()=>{notionReaderTarget=page.value;});field.append(page);
   const connect=preferencesButton('使用此頁面完成連接',async()=>{
    notionReaderTarget=page.value.trim();
    if(!notionReaderTarget){notionMessage='請貼上已授權頁面的連結。';renderSettingsInto();return;}
    try{const r=await api.oauthComplete(notionReaderTarget);
     notionState=r.notion;notionReaderReauth=false;notionReaderPages=[];notionMessage='Notion 已連接。';
    }catch(e){notionMessage='連接失敗：'+e.message;}
    renderSettingsInto();
   });fallback.append(field,connect);
  }
  if(notionReaderReauth){
   const back=preferencesButton('返回原已連接的帳號',async()=>{
    notionReaderReauth=false;notionReaderPending=false;notionReaderPages=[];notionReaderPageChoice='';
    if(notionReaderCheckTimer){clearTimeout(notionReaderCheckTimer);notionReaderCheckTimer=null;}
    try{await api.oauthCancel();}catch{}
    notionMessage='';renderSettingsInto();
   });card.append(back);
  }
 }else{
  const mode=notionState.activeMode==='oauth'&&notionState.oauthConnected?'oauth':notionState.apiConnected?'api':'oauth';
  const status=el('div','reader-sync-connected');status.append(el('span','cloud-online-dot'),el('strong','','已連接 Notion · '+(mode==='oauth'?'瀏覽器授權':'API 連接')));
  card.append(status);
  const current=library.find(b=>b.id===selected&&!b.deletedAt);
  const single=preferencesButton('匯出目前這本書',async()=>{
   if(!current)return;single.disabled=true;notionMessage='正在匯出《'+current.title+'》…';
   try{const result=await api.syncSingle(current,mode);if(result?.busy)throw Error('目前已有匯出工作');
    notionState=await api.status();notionMessage=notionSummary(result,'單本匯出');}
   catch(e){notionMessage='匯出失敗：'+e.message;}renderSettingsInto();
  });single.disabled=!current;
  const all=preferencesButton('匯出全部書籍',async()=>{
   const books=library.filter(b=>!b.deletedAt);
   if(!books.length){notionMessage='本機書庫目前沒有書籍可以匯出。';renderSettingsInto();return;}
   if(!confirm(`準備將 ${books.length} 本書匯出至 Notion。此操作只會新增或更新授權頁面的內容，不會刪除本機筆記。確定繼續？`))return;
   all.disabled=true;notionMessage='正在匯出全部書籍…';
   try{const result=await api.sync(books,true,mode);if(result?.busy)throw Error('目前已有匯出工作');
    notionState=await api.status();notionMessage=notionSummary(result,'整庫匯出');}
   catch(e){notionMessage='整庫匯出失敗：'+e.message;}renderSettingsInto();
  },true);
  readerActions(card,single,all);
  if(mode==='api'){
   const auto=el('label','preferences-check');const check=el('input');check.type='checkbox';check.checked=!!notionState.enabled;
   check.addEventListener('change',async()=>{
    try{notionState=await api.enable(check.checked);notionMessage=check.checked?'已開啟：本機內容更新後，程式開啟期間會自動匯出。':'已關閉自動匯出。';
     if(check.checked)scheduleNotionExport(500);
    }catch(e){notionMessage='設定失敗：'+e.message;}renderSettingsInto();
   });auto.append(check,el('span','','在程式開啟時，自動匯出新增／修改的書摘（可選）'));card.append(auto);
  }else card.append(el('p','reader-sync-small','瀏覽器授權模式目前僅支援手動匯出，不會在背景自動執行。'));
  if(notionState.lastSyncedAt)card.append(el('p','reader-sync-small','上次成功匯出：'+new Date(notionState.lastSyncedAt).toLocaleString()));
  const disconnect=readerAdvanced(card,'帳號管理','中斷連接不會刪除 Notion 頁面，也不會移除本機書摘。');
  const logout=preferencesButton('斷開目前的 Notion 連接',async()=>{
   if(!confirm('確定要斷開目前的 Notion 連接嗎？已匯出的頁面不會刪除。'))return;
   try{notionState=await api.disconnect();notionMessage='已斷開連接，本機資料不變。';}catch(e){notionMessage='斷開失敗：'+e.message;}
   renderSettingsInto();
  });disconnect.append(logout);
  const switcher=preferencesButton('改用另一個 Notion 帳號登入',()=>{
   notionReaderReauth=true;notionReaderPages=[];notionReaderPageChoice='';notionMessage='';
   renderSettingsInto();
  });disconnect.append(switcher);
 }
 const advanced=readerAdvanced(card,'進階 · 使用 Notion 內部連接密鑰','供自行管理 Notion Integration 的進階使用者；一般讀者建議使用上方瀏覽器授權。');
 const field=el('label','reader-sync-field');field.append(el('span','','目標頁面連結或 ID'));
 const page=el('input','preferences-input');page.placeholder='https://www.notion.so/…';page.autocomplete='off';
 field.append(page);
 const tokenField=el('label','reader-sync-field');tokenField.append(el('span','','Notion 內部連接密鑰'));
 const token=el('input','preferences-input');token.type='password';token.placeholder='ntn_…';token.autocomplete='new-password';tokenField.append(token);
 const button=preferencesButton('驗證並連接內部整合',async()=>{
  if(!token.value.trim()||!page.value.trim()){notionMessage='請填寫目標頁面連結與連接密鑰。';renderSettingsInto();return;}
  button.disabled=true;
  try{notionState=await api.connect(token.value.trim(),page.value.trim());token.value='';notionMessage='內部連接已建立，可手動匯出。';}
  catch(e){notionMessage='內部連接失敗：'+e.message;}renderSettingsInto();
 },true);advanced.append(field,tokenField,button);
 advanced.append(el('p','reader-sync-small','請先在 Notion 將目標頁面分享給你的 Integration。密鑰在本機加密保存，不會加入書庫 JSON。'));
 if(notionMessage){
  const message=el('p','reader-sync-notice',notionMessage);message.setAttribute('role','status');card.append(message);
  if(notionNoticeTracked!==notionMessage){
   notionNoticeTracked=notionMessage;
   if(notionNoticeTimer){clearTimeout(notionNoticeTimer);notionNoticeTimer=null;}
   if(!/失敗|錯誤|無法|尚未|請先|正在|授權頁|檢查授權|未完成/.test(notionMessage)){
    const expected=notionMessage;notionNoticeTimer=setTimeout(()=>{
     if(notionMessage===expected){notionMessage='';notionNoticeTracked='';renderSettingsInto();}
     notionNoticeTimer=null;
    },6000);
   }
  }
 }
 if(notionState.lastError)card.append(el('p','preferences-error','最近一次 Notion 錯誤：'+notionState.lastError));
 card.append(el('p','reader-sync-small','只向已授權頁面建立或更新書摘；刪除本機筆記不會自動刪除 Notion 的內容。'));
}

function renderLocalAccount(host) {
  const profile=window.MarkeAvatar;
  const note=el('p','account-intro','這是你的本機個人檔案，不需要註冊、登入或設定密碼。頭像及用戶名只保存在這台電腦，不會上傳雲端，也不會修改書庫。');
  host.append(note);
  const panel=el('section','account-panel'); host.append(panel);
  const avatarControls=el('div','account-actions');
  const avatarHolder=el('div','account-photo');
  const storedAvatar=profile?.get();
  if(storedAvatar){const image=el('img','');image.alt='目前的個人頭像';image.src=storedAvatar;avatarHolder.append(image);}
  else {const icon=$('avatar-placeholder').cloneNode(true);icon.removeAttribute('id');icon.className='account-photo-placeholder';icon.hidden=false;icon.setAttribute('aria-label','尚未設定頭像');avatarHolder.append(icon);}
  avatarControls.append(avatarHolder,preferencesButton(storedAvatar?'修改頭像':'上傳頭像',()=>profile?.choose(),true));
  if(storedAvatar)avatarControls.append(preferencesButton('移除頭像',()=>{if(confirm('確定要移除個人頭像嗎？不會影響書庫。'))profile?.clear();}));
  preferencesRow(panel,'頭像',avatarControls);

  const nameActions=el('div','account-actions');
  const value=el('span','account-username',profile?.getName()==='讀者'?tr('讀者'):(profile?.getName()||tr('讀者')));
  const edit=preferencesButton('修改',()=>{
    nameActions.replaceChildren();
    const field=el('input','account-name-input'); field.type='text';field.maxLength=80;
    field.value=profile?.getName()==='讀者' ? (localStorage.getItem('marke-profile-name-v1')||'') : (profile?.getName()||'');
    field.placeholder='輸入用戶名'; field.setAttribute('aria-label','新的用戶名');
    const save=preferencesButton('儲存',()=>{
      try{profile.saveName(field.value);renderSectionContent();}
      catch(e){error.textContent=e.message;error.hidden=false;field.focus();}
    },true);
    const cancel=preferencesButton('取消',()=>renderSectionContent());
    const error=el('span','account-error');error.setAttribute('role','alert');error.hidden=true;
    field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();save.click();}if(e.key==='Escape'){e.preventDefault();cancel.click();}});
    nameActions.append(field,save,cancel,error);
    field.focus();field.select();
  });
  nameActions.append(value,edit);
  preferencesRow(panel,'用戶名',nameActions);

  const kind=el('div','account-actions');kind.append(el('span','account-username','本機個人檔案'));
  preferencesRow(panel,'帳戶類型',kind);
  host.append(el('p','account-footnote','未來的 Google Drive 同步將另行提供連接設定；目前的「帳戶」不代表雲端帳號。'));
}
function renderSettings(host){
 const tab=sectionSelected||'general';
 const titles={general:'通用',import:'匯入',export:'匯出',account:'帳戶',sync:'同步'};
 host.append(el('div','settings-page-title',titles[tab]));
 if(tab==='account') return renderLocalAccount(host);
 if(tab==='general'){
  const card=settingsCard(host,'顯示設定' ,'簡潔的書庫與閱讀介面。設定只保存在這台電腦上。');
  const font=el('div','preferences-choice');
  for(const n of [14,16,18,24]){
   const label=n===24 ? tr('24 px · 長者加粗') : n+' px';
   const b=preferencesButton(label,()=>{localStorage.setItem('open-knotes-font',String(n));applyPreferences();renderSettingsInto();});
   if(Number(localStorage.getItem('open-knotes-font')||16)===n)b.classList.add('is-selected');font.append(b);
  }
  preferencesRow(card,'正文大小',font,'較小／標準／較大／長者加粗');
  card.append(el('p','preferences-help',tr('長者閱讀模式會將書摘、筆記與書評放大至 24 px 並加粗。')));
  const theme=el('div','preferences-choice');
  for(const [k,name] of [['light','淺色'],['sage','🌿 護眼綠'],['dark','深色']]){
   const b=preferencesButton(name,()=>{localStorage.setItem('open-knotes-theme',k);applyPreferences();renderSettingsInto();});
   if((localStorage.getItem('open-knotes-theme')||'sage')===k)b.classList.add('is-selected');theme.append(b);
  }
  preferencesRow(card,'主題',theme,'淺色／柔和草木綠／深色。只改變顯示，不修改書庫資料。');
  const localeSelect=el('select','preferences-input language-select');
  for(const [code,label] of [['zh-Hant','繁體中文'],['en','English'],['ja','日本語'],['sv','Svenska']]){
    const opt=el('option','',label);opt.value=code;localeSelect.append(opt);
  }
  localeSelect.value=window.MarkeI18n?.language()||'zh-Hant';
  localeSelect.setAttribute('aria-label',tr('介面語言'));
  localeSelect.addEventListener('change',()=>{
    window.MarkeI18n?.setLanguage(localeSelect.value);
    renderNav();renderContent();window.MarkeI18n?.applyDom();syncAmazonRegionLabels();
  });
  preferencesRow(card,'介面語言',localeSelect,'選擇介面語言；書摘、書名與個人筆記不會自動翻譯。');
 }else if(tab==='import'){
  host.append(el('p','import-page-intro','選擇你的閱讀資料來源。新 Kindle 先唯讀預覽，只有人工核對並確認後才寫入本機書庫。'));

  // Source 1: MTP / new Kindle. These are the same RC3.1 safety-checked import handlers.
  const card=importSourceGroup(host,'新版 Kindle','適用於透過 USB／MTP 連接的新版 Kindle；讀取 MOBI／AZW3 書的畫線和附屬筆記。');
  preferencesRow(card,'連線 Kindle',preferencesButton('連線 Kindle（唯讀預覽）',()=>$('kindle-scan').click(),true),'自動尋找 MOBI／AZW3 原書，預覽確認後才匯入；不會修改 Kindle。');
  preferencesRow(card,'本機 Kindle 資料庫副本',preferencesButton('選擇 KSDK .db',importKindleSqliteFromFile),'已將 ksdk_annotation_v1.db 複製到電腦時使用，可另外指定 MOBI／AZW3 原書。');
  const localDbStatus=importCompactStatus(card,'最近一次 KSDK 掃描',kindleLocalDbLastResult);
  localDbStatus.id='kindle-local-db-result';

  // Source 2: old Kindle / Knotes text exports (same existing general file handler).
  const classic=importSourceGroup(host,'舊版 Kindle','適用於以 USB 磁碟顯示的舊款 Kindle，以及 Knotes 匯出的檔案。');
  preferencesRow(classic,'匯入 My Clippings／Knotes',preferencesButton('選擇 TXT／HTML／JSON',()=>$('import-files').click(),true),'從 Kindle 複製 My Clippings.txt，或選取 Knotes 匯出檔；可多選。');

  // Source 3: Amazon purchased ebooks. Never attempt DRM KFX recovery.
  const amazon=importSourceGroup(host,'Amazon Notebook','Amazon 商店購買的 KFX 書籍，使用官方 Notebook 與瀏覽器擴充功能匯出 JSON。');
  preferencesRow(amazon,'Notebook 地區',amazonRegionControl(),'選你購買電子書的 Amazon 網站；在哪個網站買的書，就只會出現在那個網站的 Notebook。');
  preferencesRow(amazon,'打開 Notebook',preferencesButton('開啟 Amazon Notebook',()=>window.markeLabIntegration.openAmazonNotebook(amazonRegion())),'在瀏覽器查看已同步的畫線和筆記；沒有可靠原文時不建立空白書籍。');
  preferencesRow(amazon,'匯入 Notebook 備份',preferencesButton('匯入 Notebook JSON',()=>$('notebook-files').click(),true),'合併同一本書的畫線和筆記，保留現有書庫內容。');
  const notebookStatus=lastNotebookResult
   ?`${lastNotebookResult.time}｜${lastNotebookResult.heading}｜${lastNotebookResult.detail}`
   :'尚無 Notebook 匯入紀錄。';
  importCompactStatus(amazon,'最近一次 Notebook 匯入',notebookStatus);

  // Source 4: optional generic documents and cover tools.
  const others=importExtraSection(host,'其他檔案與封面工具','平常不必使用；需要補封面或匯入其他閱讀工具的備份時再展開。');
  preferencesRow(others,'其他匯入檔案',preferencesButton('選擇 HTML／JSON／TXT',()=>$('import-files').click()),'接受多個檔案，能自動識別部分 Notebook JSON。');
  preferencesRow(others,'Kindle 封面',preferencesButton('掃描 Kindle 封面',()=>$('kindle-covers').click()),'不覆蓋已自行設定的封面。');
  preferencesRow(others,'Amazon 封面',preferencesButton('補齊 Amazon 封面',()=>fillNotebookCovers(library,12,true)),'僅嘗試補齊已匯入 Notebook 書籍缺少的封面。');
  preferencesRow(others,'網路補封面',preferencesButton('補齊缺少的封面',()=>autoFillOnlineCovers()),'由你手動啟動；使用 Google Books／Open Library 尋找高相符度圖片。');

  // Development-only utilities are hidden in a separate collapsed block by default.
  const diagnostics=importExtraSection(host,'進階診斷','供問題排查使用；不影響日常 Kindle 匯入。');
  preferencesRow(diagnostics,'MTP／MOBI 一致性診斷',preferencesButton('比較 MTP 與手動 MOBI（唯讀）',diagnoseMtpMobi),'唯讀比對 SHA-256、書籍配對及畫線 ID，可另存診斷 JSON。');
  diagnostics.append(el('p','import-source-description','背景自動匯入目前停用；每次匯入都會先預覽，經你確認後才寫入。'));
 }else if(tab==='export'){
  const card=settingsCard(host,'本機備份','無論有沒有 Notion 連接，都建議保留書庫 JSON 檔案，以便還原。');
  preferencesRow(card,'完整書庫備份',preferencesButton('下載 JSON',()=>$('backup').click(),true),'包含書籍、書摘、筆記、分類與收藏夾；不包含 Notion 密鑰。');
  preferencesRow(card,'自動備份資料夾',preferencesButton('開啟資料夾',()=>$('open-backups').click()),'定期產生的本機快照。');
 }else if(tab==='sync'){
  host.append(el('p','reader-sync-intro','你的書庫預設保存在這台電腦。連接雲端備份或 Notion 後，只有你明確操作的資料才會上傳。'));
  renderCloudBackup(host);
  renderReaderNotion(host);
  renderSyncBackupInfo(host);

 }
}
function renderSettingsInto(){if(activeSection==='settings'&&['sync','general','account'].includes(sectionSelected))renderSectionContent();}
function applyPreferences(){
 const font=Number(localStorage.getItem('open-knotes-font'))||16;
 document.documentElement.style.setProperty('--reader-font', [14,16,18,24].includes(font)?font+'px':'16px');
 document.documentElement.dataset.readerLarge=font===24?'true':'false';
 const choice=localStorage.getItem('open-knotes-theme');
 document.documentElement.dataset.theme=['light','sage','dark'].includes(choice)?choice:'sage';
}
function renderCollections(host){
 const c=workspace.collections.find(x=>x.id===sectionSelected);
 if(!c){host.append(sectionHeader('收藏夾','將你常讀的書放進不同收藏夾，方便集中整理。'));return sectionEmpty(host,'尚未建立收藏夾','點左側的「＋」建立第一個收藏夾。',folderIconNode('is-empty'));}
 const books=visibleBooks().filter(b=>c.bookIds.includes(b.id));
 host.append(sectionHeader(c.name,`這個收藏夾包含 ${books.length} 本書。`));
 const toolbar=el('div','section-actions');toolbar.append(makeButton('＋ 管理書籍',()=>{editingCollection=!editingCollection;renderSectionContent();},'btn primary small'),makeButton('重新命名',async()=>{
   const value=prompt('收藏夾名稱',c.name);if(value===null)return;
   const name=trim(value).slice(0,60);if(!name)return alert('名稱不能留空');
   if(workspace.collections.some(x=>x!==c&&x.name===name))return alert('已有同名收藏夾');
   c.name=name;renderSectionNav();renderSectionContent();await save();
 },'btn small'),makeButton('刪除收藏夾',async()=>{
   if(!confirm(`要刪除收藏夾「${c.name}」嗎？其中的書籍及筆記都會保留。`))return;
   workspace.collections=workspace.collections.filter(x=>x.id!==c.id);sectionSelected=null;editingCollection=false;
   renderSectionNav();renderSectionContent();await save();
 },'btn small danger'));
 const position=workspace.collections.findIndex(item=>item.id===c.id);
 const up=makeButton('↑ '+tr('上移'),()=>shiftCollection(c.id,-1),'btn small');
 const down=makeButton('↓ '+tr('下移'),()=>shiftCollection(c.id,1),'btn small');
 up.disabled=position<=0;down.disabled=position>=workspace.collections.length-1;
 up.title=tr('調整收藏夾順序');down.title=tr('調整收藏夾順序');
 const order=el('div','collection-order-actions');order.append(up,down);
 toolbar.append(order);host.append(toolbar);
 if(editingCollection){const panel=el('section','collection-picker');panel.append(el('h3','','選擇要加入的書籍'));
   for(const b of visibleBooks()){
     const label=el('label','collection-checkbox');const inp=el('input');inp.type='checkbox';inp.checked=c.bookIds.includes(b.id);
     inp.addEventListener('change',async()=>{
       if(inp.checked){if(!c.bookIds.includes(b.id))c.bookIds.push(b.id);}else c.bookIds=c.bookIds.filter(x=>x!==b.id);
       renderSectionNav();await save();
     });label.append(inp,el('span','',b.title));panel.append(label);
   }
   panel.append(makeButton('完成',()=>{editingCollection=false;renderSectionContent();}));host.append(panel);
 }
 if(books.length){
   const row=el('div','collection-view-row');
   const text=el('span','collection-view-explain',tr('可在左側拖曳收藏夾以調整順序'));
   const switcher=el('div','collection-view-toggle');
   for(const [mode,label] of [['wall','封面牆'],['list','清單']]){
     const btn=makeButton(tr(label),()=>chooseCollectionView(mode),'collection-view-button');
     btn.setAttribute('aria-pressed',String(collectionViewMode===mode));
     switcher.append(btn);
   }
   row.append(text,switcher);host.append(row);
   if(collectionViewMode==='wall')appendCoverWall(host,books);
   else appendBookTiles(host,books);
 }else sectionEmpty(host,'收藏夾目前是空的','點「管理書籍」挑選要放進來的書。',folderIconNode('is-empty'));
}
let editingCollection=false;
function createCollection(){const value=prompt('新收藏夾名稱');if(value===null)return;
 const name=trim(value).slice(0,60);if(!name)return alert('請輸入名稱');
 if(workspace.collections.some(c=>c.name===name))return alert('已經有同名收藏夾');
 const c={id:uid(),name,bookIds:[]};workspace.collections.push(c);sectionSelected=c.id;
 renderSectionNav();renderSectionContent();save();
}
async function chooseAuthorPhoto(authorName){
 const key=Sections.authorKey(authorName);
 if(!key)return;
 try{
   let result;
   if(window.openKnotesAuthor?.chooseImage || window.openKnotesProfile?.chooseImage){
     result=await (window.openKnotesAuthor?.chooseImage?.()||window.openKnotesProfile.chooseImage());
   }
   else{
     // Safe browser-preview fallback; packaged Electron always uses its native image chooser.
     result=await new Promise((resolve,reject)=>{
       const input=el('input');input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif';input.hidden=true;
       document.body.append(input);
       input.addEventListener('change',async()=>{
         try{const file=input.files?.[0];resolve(file?{dataUrl:await window.MarkeImageEditor.readFile(file)}:{canceled:true});}
         catch(e){reject(e);}finally{input.remove();}
       },{once:true});
       input.click();
     });
   }
   if(!result||result.canceled)return;
   if(typeof result.dataUrl!=='string')throw Error('圖片格式不正確');
   const current=workspace.authorImages?.[key];
   const cropped=await window.MarkeImageEditor.authorModal(result.dataUrl,current?.shape||'portrait');
   if(!cropped)return;
   const normalized=Sections.normalizeAuthorImages({[key]:cropped});
   if(!normalized[key])throw Error('裁切圖片過大，請換一張圖片');
   if(!workspace.authorImages)workspace.authorImages=Object.create(null);
   const previous=workspace.authorImages[key];
   workspace.authorImages[key]=normalized[key];
   const ok=await save();
   if(!ok){if(previous)workspace.authorImages[key]=previous;else delete workspace.authorImages[key];throw Error('照片未能寫入書庫，請先下載 JSON 備份');}
   if(activeSection==='authors'&&sectionSelected===authorName)renderSectionContent();
 }catch(e){alert('作者照片更新失敗：'+e.message);}
}
function authorPhotoPlaceholder(){
 const elem=el('div','author-photo-placeholder');elem.setAttribute('aria-label',tr('尚未上傳作者照片'));
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('viewBox','0 0 80 80');icon.setAttribute('aria-hidden','true');
 const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx','40');c.setAttribute('cy','27');c.setAttribute('r','13');
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M17 70c0-16 10-25 23-25s23 9 23 25');
 icon.append(c,path);elem.append(icon);return elem;
}
function renderAuthors(host){
 const author=Sections.authors(library).find(a=>a.name===sectionSelected);
 if(!author){host.append(sectionHeader('作者','按照作者瀏覽你的整個書庫。'));return sectionEmpty(host,'沒有作者資料','先匯入 Kindle 書籍即可自動按作者整理。','◉');}
 const key=Sections.authorKey(author.name),saved=workspace.authorImages?.[key];
 const head=el('div','author-profile-heading');
 // The author portrait comes first, matching the natural left-to-right profile layout.
 // Keep the heading separate so the book list always spans the full content width.
 const heading=sectionHeader(author.name,`共 ${author.count} 本書`);
 const profile=el('div','author-photo-panel');
 const frame=el('div','author-photo-frame '+(saved?.shape==='square'?'is-square':'is-portrait'));
 if(saved?.src){const img=el('img');img.alt=`${author.name} · 作者照片`;img.src=saved.src;frame.append(img);}
 else frame.append(authorPhotoPlaceholder());
 const actions=el('div','author-photo-actions');
 const upload=makeButton(saved?'更換作者照片':'上傳作者照片',()=>chooseAuthorPhoto(author.name),'btn small primary');
 actions.append(upload);
 if(saved)actions.append(makeButton('移除照片',async()=>{
   if(!confirm('確定移除這位作者的照片嗎？不會影響書庫和書摘。'))return;
   const previous=workspace.authorImages[key];delete workspace.authorImages[key];
   const ok=await save();if(ok)renderSectionContent();
   else {workspace.authorImages[key]=previous;alert('移除照片失敗，原始照片已保留。');}
 },'btn small'));
 if(saved)profile.append(frame,actions,el('p','author-photo-hint',tr('圖片僅保存在本機，可再次上傳並調整取景。')));
 else profile.append(frame,actions);
 heading.append(el('p','author-profile-subtitle',tr('此作者在你的書庫中收錄的作品與閱讀記錄。')));
 heading.append(makeBookStats(author.books));
 head.append(profile,heading);host.append(head);
 host.append(el('h2','section-subhead library-subhead',tr('作者作品')));
 appendBookTiles(host,author.books);
}
function renderTagView(host){
 const tag=Sections.bookTags(library).find(t=>norm(t.name)===norm(sectionSelected));
 if(!tag){
   host.append(sectionHeader(tr('標籤'),tr('用標籤整理整本書。每本書都可以有多個標籤。')));
   return sectionEmpty(host,tr('沒有書籍標籤'),tr('進入一本書，點擊書名下方的「＋ 新增標籤」建立第一個標籤。'),'#');
 }
 const hero=el('section','tag-overview');
 hero.append(sectionHeader('# '+tag.name,tr('同一個標籤下的書籍與閱讀記錄。')));
 hero.append(makeBookStats(tag.books,true));host.append(hero);
 host.append(el('h2','section-subhead library-subhead',tr('此標籤的書籍')));
 const newest=[...tag.books].sort((a,b)=>(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0));
 appendBookTiles(host,newest);
}

function renderHistory(host){
 const group=Sections.recentGroups(workspace).find(g=>g.date===sectionSelected);
 if(!group){host.append(sectionHeader('最近匯入','從 v0.9 開始記錄每次新增的 Kindle 書摘和檔案匯入。'));
   return sectionEmpty(host,'暫無新版本匯入紀錄','舊版本沒有保留完整匯入歷史；下次有新的 Kindle 筆記匯入後就會顯示在這裡。','◷');}
 host.append(sectionHeader(group.date,`這一天共新增 ${group.added} 條記錄（${group.events.length} 次匯入）。`));
 for(const event of [...group.events].reverse()){
   const box=el('article','history-event');const at=String(event.at).replace('T',' ').slice(0,19);
   box.append(el('strong','',event.source||'匯入'),el('span','history-time',at),el('p','',`新增 ${event.count||0} 條書摘與筆記`));
   const names=el('div','history-books');for(const name of (event.books||[])){
     const b=visibleBooks().find(x=>x.title===name || (x.aliases||[]).includes(bookKey({title:name,author:x.author})));
     if(b)box.append(makeButton(name,()=>openFromSection(b),'btn small'));
     else names.append(el('span','history-book-name',name));
   }box.append(names);host.append(box);
 }
}
function renderTrash(host){
 const b=Sections.deleted(library).find(x=>x.id===sectionSelected);
 if(!b){host.append(sectionHeader('已刪除','移除的書籍會先保存在這裡，可以恢復。'));return sectionEmpty(host,'回收站是空的','在書籍詳情頁選「移至已刪除」後，書籍才會出現在這裡。','▤');}
 host.append(sectionHeader(b.title,`${b.author||'作者未提供'} · ${b.entries.length} 條記錄 · 刪除日期 ${String(b.deletedAt).slice(0,10)}`));
 let deleting=false;
 const panel=el('div','trash-tools');panel.append(coverNode(b,'section-grid-cover'),makeButton('↶ 恢復本書',async()=>{
   Sections.restore(b);selected=b.id;sectionSelected=null;renderSectionNav();renderSectionContent();await save();setStatus(`已恢復《${b.title}》`);
 },'btn primary'),makeButton('永久刪除',async()=>{
   // A single explicit native confirmation is sufficient. No prompt() or typed phrase.
   if(deleting)return;
   if(!confirm(`永久刪除《${b.title}》的 ${b.entries.length} 條記錄？此操作不可在回收站復原。請確認已有完整 JSON 備份。`))return;
   deleting=true;
   const oldLibrary=library,oldCollections=workspace.collections;
   library=library.filter(x=>x.id!==b.id);
   workspace.collections=workspace.collections.map(c=>({...c,bookIds:c.bookIds.filter(id=>id!==b.id)}));
   let success=false;
   try{success=await save();}catch(e){success=false;}
   if(!success){
     library=oldLibrary;workspace.collections=oldCollections;
     deleting=false;
     setStatus('永久刪除未能儲存，書籍仍留在回收站，請檢查備份。',true);
     return;
   }
   sectionSelected=null;renderSectionNav();renderSectionContent();
   setStatus(`已永久刪除《${b.title}》，請保留先前的 JSON 備份`,false,8000);
 },'btn danger'));host.append(panel);
 const hint=el('p','section-description','已刪除的書籍不會出現在普通書庫、作者、標籤或收藏夾中。即使重新連接 Kindle，也不會偷偷恢復這本書。');host.append(hint);
 if(b.entries.length){host.append(el('h2','section-subhead',`書摘與筆記預覽（${b.entries.length} 條）`));
   for(const entry of b.entries.slice(0,20)){const box=el('article','section-entry');box.append(el('div','section-entry-source',entry.type==='note'?'筆記':'書摘'),el('div','section-entry-text',entry.text));host.append(box);}
   if(b.entries.length>20)host.append(el('p','section-description',`另外還有 ${b.entries.length-20} 條；恢復書籍後可以全部查看。`));
 }
}

function makeButton(txt,fn,cls='btn small'){
 const b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b;
}
async function imageAsCover(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('請選擇 JPG、PNG 或 WebP 圖片');
 if(file.size>8*1024*1024)throw Error('圖片不可超過 8 MB');
 const bitmap=await createImageBitmap(file);
 try{
   if(bitmap.width>16000||bitmap.height>16000||!bitmap.width||!bitmap.height)throw Error('圖片尺寸不正確');
   // Retain source bytes and native pixel dimensions whenever storage permits.
   if(file.size<=2150000){
     const url=await new Promise((resolve,reject)=>{
       const reader=new FileReader();reader.onload=()=>resolve(reader.result);
       reader.onerror=()=>reject(reader.error||Error('讀取封面失敗'));
       reader.readAsDataURL(file);
     });
     if(safeCover(url))return url;
   }
   // Storage-safe fallback: compress first at near-original resolution.
   // Only resize the image when still too large, never upscale a source thumbnail.
   let scale=Math.min(1,2600/bitmap.width,3600/bitmap.height);
   for(let attempt=0;attempt<7;attempt++){
     const canvas=document.createElement('canvas');
     canvas.width=Math.max(1,Math.round(bitmap.width*scale));
     canvas.height=Math.max(1,Math.round(bitmap.height*scale));
     const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
     for(const quality of [0.93,0.86,0.78]){
       const url=canvas.toDataURL('image/jpeg',quality);
       if(safeCover(url))return url;
     }
     scale*=0.78;
   }
   throw Error('圖片超過本機封面大小上限，請選擇較小的圖片');
 }finally{bitmap.close();}
}

function renderMetadataForm(b,form){
 const panel=el('section','book-editor');panel.append(el('h3','','編輯書籍資訊'));
 const grid=el('div','metadata-grid');
 function field(label,value,max=200){const wrapper=el('label','field');wrapper.append(el('span','',label));const inp=el('input');inp.value=value||'';inp.maxLength=max;wrapper.append(inp);grid.append(wrapper);return inp;}
 const title=field('書名',b.title,200);
 // Multiple author text fields, not a comma-separated approximation.
 const authorField=el('div','field book-authors-field');
 authorField.append(el('span','','作者（可新增多位）'));
 const authorRows=el('div','book-author-rows');authorField.append(authorRows);grid.append(authorField);
 let authorValues=BookAuthors.forBook(b);
 if(!authorValues.length)authorValues=[''];
 function drawAuthorRows(focusIndex=-1){
   authorRows.replaceChildren();
   authorValues.forEach((value,i)=>{
     const row=el('div','book-author-row');
     const input=el('input');input.type='text';input.value=value;input.maxLength=120;
     input.placeholder=i?'另一位作者姓名':'輸入作者姓名';input.setAttribute('aria-label',`第 ${i+1} 位作者`);
     input.addEventListener('input',()=>{authorValues[i]=input.value;});row.append(input);
     if(i===0){
       const add=makeButton('＋',()=>{if(authorValues.length>=30){alert('每本書最多 30 位作者');return;}authorValues.push('');drawAuthorRows(authorValues.length-1);},'btn small author-add');
       add.title='新增作者';add.setAttribute('aria-label','新增作者');row.append(add);
     }else{
       const remove=makeButton('×',()=>{authorValues.splice(i,1);drawAuthorRows(Math.min(i,authorValues.length-1));},'btn small author-remove');
       remove.title='移除這位作者';remove.setAttribute('aria-label',`移除第 ${i+1} 位作者`);row.append(remove);
     }
     authorRows.append(row);
   });
   if(focusIndex>=0)authorRows.children[focusIndex]?.querySelector('input')?.focus();
 }
 drawAuthorRows();
 panel.append(el('p','book-tags-metadata-hint',tr('書籍標籤請在書名下方使用「編輯標籤」管理。')));
 const addedWrap=el('label','field'),addedCaption=el('span','','添加日期（舊書可補充）'),addedInput=el('input');
 addedInput.type='date';addedInput.value=BookDetail.validDate(b.addedAt);addedWrap.append(addedCaption,addedInput);grid.append(addedWrap);
 panel.append(grid);
 const coverRow=el('div','cover-settings'),preview=el('div','cover-preview');preview.append(coverNode(b,'cover-large'));
 const coverControls=el('div','cover-controls');
 coverControls.append(el('div','cover-tip','可拖曳、放大或縮小書封；未裁切時盡量保留原始像素。修改只會在儲存書籍資訊後生效，亦會包含在 JSON 備份中。'));
 const input=el('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;
 input.setAttribute('aria-label','上傳本機書籍封面');
 let candidate=safeCover(b.cover);
 function updateCoverPreview(){preview.replaceChildren(coverNode({cover:candidate,title:title.value},'cover-large'));}
 async function editCover(source){
   try{
     if(!window.MarkeImageEditor?.bookCoverModal)throw Error('書封裁切器未載入，請確認已完整更新補丁');
     const result=await window.MarkeImageEditor.bookCoverModal(source);
     if(!result)return;
     if(!safeCover(result))throw Error('圖片超過書庫容量限制，請降低圖片尺寸');
     candidate=result;updateCoverPreview();
   }catch(e){alert('封面編輯失敗：'+e.message);}
 }
 input.addEventListener('change',async()=>{
   const file=input.files?.[0];input.value='';if(!file)return;
   try{
     // imageAsCover preserves original bytes while within the safe library limit.
     const image=await imageAsCover(file);
     await editCover(image);
   }catch(e){alert('無法載入封面：'+e.message);}
 });
 coverControls.append(input,
   makeButton('上傳並編輯封面',()=>input.click(),'btn small primary'),
   makeButton('調整目前封面',()=>{if(candidate)editCover(candidate);else input.click();}));
 // Visible one-book search makes it easy to distinguish network errors
 // from catalogues without Japanese-edition images.
 coverControls.append(makeButton('線上搜尋本書高清封面',async()=>{
   if(!window.openKnotesKindle?.onlineCover){alert('請安裝新版 Windows 桌面補丁');return;}
   try{
     const requestedTitle=trim(title.value),requestedAuthor=BookAuthors.display(BookAuthors.normalize(authorValues));
     if(!requestedTitle){alert('請先輸入書名');return;}
     setStatus(`正在搜尋《${requestedTitle}》的封面…`);
     const result=await window.openKnotesKindle.onlineCover({title:requestedTitle,author:requestedAuthor});
     if(!result?.found){
       const message='未找到《'+requestedTitle+'》的高清封面：\n'+(result?.reason||'書目服務沒有提供可用封面')+'\n\n你可以點「從 Amazon 商品連結取得封面」或上傳圖片。';
       setStatus(message,true,8000);return;
     }
     if(!/^image\/(?:png|jpeg|webp)$/.test(result.mime)||result.base64?.length>8*1024*1024)throw Error('圖片格式或大小不符合限制');
     const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
     candidate=await imageAsCover(new File([bytes],'online-cover',{type:result.mime}));
     updateCoverPreview();
     setStatus(`已從 ${result.source} 找到 ${result.width} × ${result.height} 封面，請點「儲存書籍資訊」。`,false,6000);
   }catch(e){const message='封面搜尋出錯：'+(e.message||String(e));setStatus(message,true,8000);}
 },'btn small'));
 // Electron lacks native input dialogs; provide a real
 // in-page ASIN / Amazon URL input instead, with keyboard support and visible errors.
 const amazonEntry=el('div','amazon-cover-entry');amazonEntry.hidden=true;
 const amazonField=el('label','field amazon-cover-field');
 const amazonFieldLabel=el('span','','Amazon 商品連結或 ASIN');
 const amazonInput=el('input');amazonInput.type='text';amazonInput.autocomplete='off';
 amazonInput.maxLength=1200;
 amazonInput.placeholder='https://www.amazon.com/dp/B0… 或 10 位 ASIN';
 amazonInput.setAttribute('aria-label','Amazon 商品連結或 10 位 ASIN');
 amazonField.append(amazonFieldLabel,amazonInput);
 const amazonHelp=el('p','amazon-cover-help','貼上任一地區的 Amazon 商品網址（例如 amazon.co.jp 或 amazon.com，需包含 /dp/ 或 /gp/product/），或直接貼上 ASIN。不會自動修改書籍，取得封面後請儲存書籍資訊。');
 const amazonFeedback=el('p','amazon-cover-feedback');amazonFeedback.hidden=true;
 amazonFeedback.setAttribute('role','status');amazonFeedback.setAttribute('aria-live','polite');
 const amazonActions=el('div','amazon-cover-actions');
 let amazonBusy=false;
 function amazonMessage(message,isError=false,ms=0){
   amazonFeedback.textContent=message;amazonFeedback.hidden=!message;
   amazonFeedback.classList.toggle('error',isError);
   if(message)setStatus(message,isError,ms);
 }
 const amazonLookupButton=makeButton('取得封面',async()=>{
   if(amazonBusy)return;
   const value=amazonInput.value.trim();
   if(!value){amazonMessage('請先貼上 Amazon 商品網址或 10 位 ASIN。',true,8000);amazonInput.focus();return;}
   if(!window.openKnotesKindle?.amazonCover){
     amazonMessage('桌面程式尚未載入 Amazon 封面功能。請安裝完整 v0.16.4 補丁並重新啟動 Marke。',true,8000);return;
   }
   amazonBusy=true;amazonLookupButton.disabled=true;
   amazonLookupButton.textContent='讀取中…';
   amazonMessage('正在從 Amazon 圖片伺服器取得封面…');
   try{
     const result=await window.openKnotesKindle.amazonCover(value);
     if(!result?.found)throw Error(result?.reason||'沒有找到可使用的商品封面');
     if(!/^image\/(?:png|jpeg|webp)$/.test(result.mime)||result.base64?.length>8*1024*1024)throw Error('下載的圖片格式或大小不符合安全限制');
     const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
     candidate=await imageAsCover(new File([bytes],'amazon-cover',{type:result.mime}));
     updateCoverPreview();
     amazonMessage(`取得封面成功：${result.width} × ${result.height}。請點「儲存書籍資訊」才會套用。`,false,6000);
   }catch(error){
     amazonMessage('Amazon 封面取得失敗：'+(error?.message||String(error)),true,8000);
   }finally{
     amazonBusy=false;amazonLookupButton.disabled=false;amazonLookupButton.textContent='取得封面';
   }
 },'btn small primary');
 const amazonCancelButton=makeButton('收起',()=>{
   if(amazonBusy)return;
   amazonEntry.hidden=true;amazonOpenButton.setAttribute('aria-expanded','false');
   amazonMessage('');
 },'btn small');
 amazonActions.append(amazonLookupButton,amazonCancelButton);
 amazonEntry.append(amazonField,amazonHelp,amazonFeedback,amazonActions);
 amazonInput.addEventListener('keydown',event=>{
   if(event.key==='Enter'){event.preventDefault();amazonLookupButton.click();}
   else if(event.key==='Escape'){event.preventDefault();amazonCancelButton.click();}
 });
 const amazonOpenButton=makeButton('從 Amazon 商品連結取得封面',()=>{
   const opening=amazonEntry.hidden;
   amazonEntry.hidden=!opening;
   amazonOpenButton.setAttribute('aria-expanded',String(opening));
   if(opening){amazonInput.focus();amazonMessage('請貼上 Amazon 商品網址或 ASIN，再按「取得封面」。');}
 },'btn small');
 amazonOpenButton.setAttribute('aria-expanded','false');
 coverControls.append(amazonOpenButton,amazonEntry);
 coverControls.append(makeButton('移除封面',()=>{candidate='';updateCoverPreview();}));
 coverRow.append(preview,coverControls);panel.append(coverRow);
 const bar=el('div','editor-bar');bar.append(makeButton('取消',()=>{editingBook=false;renderContent();}),makeButton('儲存書籍資訊',async()=>{
   const newTitle=trim(title.value),newAuthors=BookAuthors.normalize(authorValues),newAuthor=BookAuthors.display(newAuthors);
   if(!newTitle){alert('書名不能留空');return;}
   if(authorValues.map(trim).filter(Boolean).length!==newAuthors.length){alert('作者姓名不能重複，請檢查作者列表');return;}
   const incoming={title:newTitle,author:newAuthor};
   const duplicate=library.some(x=>x!==b && U.sameBook(x,incoming));
   if(duplicate){alert('書庫裡已有相同書名與作者，請避免重複命名。');return;}
   b.aliases=[...new Set([...aliases(b),bookKey(incoming)])];
   b.title=newTitle;b.author=newAuthor;b.authors=newAuthors;b.authorsEdited=true;b.cover=candidate;
   b.addedAt=addedInput.value||'';BookDetail.touched(b);
   editingBook=false;renderNav();renderContent();await save();
 },'btn primary small'));
 panel.append(bar);form.append(panel);
}
function clearBookSelections(){bulkMode=false;bulkBookId=null;bulkSelection.clear();}
async function moveCurrentBookToTrash(b){
 if(!confirm(`確定將《${b.title}》移到「已刪除」？可以在回收站恢復。`))return;
 Sections.moveToTrash(b);BookDetail.touched(b);selected=visibleBooks()[0]?.id||null;editingBook=false;
 clearBookSelections();renderNav();renderContent();await save();
}
async function exportSingleBook(b,fmt){
 const A=OpenKnotesBookActions;
 const ext={txt:'txt',md:'md',html:'html',pdf:'pdf'}[fmt];
 try{
  if(fmt==='notion-api'||fmt==='notion-oauth'){
   const mode=fmt==='notion-oauth'?'oauth':'api';
   const label=mode==='oauth'?'OAuth':'API Token';
   if(!window.openKnotesNotion?.syncSingle)throw Error('請完整安裝 v0.16.0 雙模式匯出補丁');
   notionState=await window.openKnotesNotion.status();
   if(!(mode==='oauth'?notionState.oauthConnected:notionState.apiConnected)){
    throw Error(label+' 尚未連接；請至偏好設定 → 同步完成連接。');
   }
   const r=await window.openKnotesNotion.syncSingle(b,mode);
   if(r?.busy)throw Error('已有 Notion 同步正在進行，請稍後重試');
   if(r?.mode!==mode)throw Error('Notion 回傳的授權方式不符');
   notionState=await window.openKnotesNotion.status();
   setStatus(`《${b.title}》已經使用 ${label} 單本匯出：新建 ${r.booksCreated||0} 本、新增 ${r.added||0} 條、更新 ${r.updated||0} 條、封面 ${r.coversUploaded||0} 張。`+(r.coverErrors?.length?' 封面問題：'+r.coverErrors.join('；'):''));
   return;
  }
  if(!ext)throw Error('不支援的檔案格式');
  if(fmt==='pdf'){
    if(!window.openKnotesExport?.savePDF)throw Error('PDF 需使用 Windows 桌面版');
    const r=await window.openKnotesExport.savePDF({title:b.title,author:b.author,reviewText:b.reviewText||'',entries:b.entries},A.fileName(b.title));
    if(!r?.canceled)setStatus('《'+b.title+'》的 PDF 已儲存。');return;
  }
  const data=fmt==='txt'?A.toTxt(b):fmt==='md'?A.toMarkdown(b):A.toHtml(b);
  download(A.fileName(b.title)+'.'+ext,data,fmt==='html'?'text/html;charset=utf-8':'text/plain;charset=utf-8');
  setStatus('已匯出《'+b.title+'》的 '+ext.toUpperCase()+' 檔案。');
 }catch(err){setStatus('匯出失敗：'+err.message,true);alert('匯出失敗：'+err.message);}
}
function shareCurrentBook(b){
 const info=OpenKnotesBookActions.countByType(b);
 showShare(b,{type:'book',text:`書庫收錄 · ${info.highlights} 條書摘與 ${info.notes} 條個人筆記。`});
}
function renderBookMenu(b){
 const root=el('div','book-menu-root');
 const toggle=el('button','icon-action book-menu-toggle','···');toggle.type='button';toggle.title='更多書籍操作';toggle.setAttribute('aria-label','更多書籍操作');toggle.setAttribute('aria-haspopup','menu');toggle.setAttribute('aria-expanded','false');
 const panel=el('div','book-action-menu');panel.setAttribute('role','menu');panel.hidden=true;
 const close=()=>{panel.hidden=true;toggle.setAttribute('aria-expanded','false');const flyout=panel.querySelector('.book-menu-flyout');if(flyout)flyout.hidden=true;};
 const item=(label,icon,fn,danger=false)=>{
   const btn=el('button','book-menu-option'+(danger?' danger':''));btn.type='button';btn.setAttribute('role','menuitem');
   const ic=el('span','menu-icon',icon);btn.append(ic,el('span','',label));
   btn.addEventListener('click',e=>{e.stopPropagation();close();fn();});panel.append(btn);return btn;
 };
 item(b.completedAt?'恢復閱讀中':'閱讀完畢','✓',async()=>{b.completedAt=b.completedAt?'':new Date().toISOString();BookDetail.touched(b);renderContent();await save();setStatus(b.completedAt?`《${b.title}》已標記閱讀完畢`:`《${b.title}》已改回閱讀中`);});
 item('分享書籍','♧',()=>shareCurrentBook(b));
 item('編輯書籍','✎',()=>{bookPane='highlights';editingBook=true;editingReview=false;adding=false;editId=null;renderContent();});
 const exportParent=el('div','menu-export-parent');
 const exportButton=el('button','book-menu-option');exportButton.type='button';exportButton.setAttribute('role','menuitem');exportButton.setAttribute('aria-haspopup','true');exportButton.setAttribute('aria-expanded','false');
 exportButton.append(el('span','menu-icon','⇩'),el('span','menu-export-label','導出至'),el('span','menu-chevron','›'));
 const flyout=el('div','book-menu-flyout');flyout.hidden=true;
 for(const [format,label] of [['pdf','PDF'],['html','HTML'],['md','Markdown'],['txt','TXT'],['notion-oauth','Notion OAuth（單本）'],['notion-api','Notion API Token（單本）']]){
   const btn=el('button','book-menu-option',label);btn.type='button';btn.setAttribute('role','menuitem');
   btn.addEventListener('click',e=>{e.stopPropagation();close();exportSingleBook(b,format);});flyout.append(btn);
 }
 exportButton.addEventListener('click',e=>{e.stopPropagation();const open=flyout.hidden;flyout.hidden=!open;exportButton.setAttribute('aria-expanded',String(open));});
 exportParent.append(exportButton,flyout);panel.append(exportParent);
 item('批次操作（章節／刪除）','☷',()=>{bulkMode=true;bulkBookId=b.id;bulkSelection.clear();renderContent();});
 panel.append(el('div','menu-separator'));
 item('刪除書籍','▤',()=>moveCurrentBookToTrash(b),true);
 toggle.addEventListener('click',e=>{e.stopPropagation();const next=panel.hidden;document.querySelectorAll('.book-action-menu').forEach(x=>x.hidden=true);panel.hidden=!next;toggle.setAttribute('aria-expanded',String(next));});
 root.append(toggle,panel);return root;
}
async function deleteSelectedEntries(b){
 if(!bulkSelection.size)return;
 const count=bulkSelection.size;
 if(!confirm(`確定從《${b.title}》刪除所選的 ${count} 條書摘／筆記？\n這些記錄會從書庫消失；操作前會先建立獨立備份。`))return;
 try{
  if(!window.openKnotesBackups?.save)throw Error('無法使用本機備份，已取消刪除');
  await window.openKnotesBackups.save(JSON.stringify(makePayload()));
 }catch(err){alert('備份失敗，為避免資料遺失，沒有刪除任何記錄：'+err.message);return;}
 const chosen=bulkSelection;
 const removed=b.entries.filter(e=>chosen.has(e.id));
 b.deletedSourceKeys=[...new Set([...(b.deletedSourceKeys||[]),...removed.map(e=>e.sourceKey).filter(Boolean)])];
 b.entries=b.entries.filter(e=>!chosen.has(e.id));BookDetail.touched(b);
 clearBookSelections();renderNav();renderContent();await save();setStatus(`已刪除 ${removed.length} 條記錄；刪除前的書庫已保留在自動備份資料夾。`);
}

/** Chapter manager: trustworthy chapter labels from imports or explicitly entered ranges. */
function renderChapterManager(b,host){
 const panel=el('section','chapter-panel');panel.append(el('h3','','章節管理 · '+b.title));
 panel.append(el('p','chapter-help','已匯入的章名會自動顯示。Kindle 檔案通常沒有章名；請依書籍目錄自行填寫位置／頁碼範圍，系統才會自動補齊。不會猜測未知章名。'));
 const known=[...new Set((b.entries||[]).map(e=>Chapters.clean(e.chapter)).filter(Boolean))].slice(0,18);
 if(known.length)panel.append(el('p','chapter-known','目前已知章節：'+known.join('、')));
 const grid=el('div','chapter-grid');
 const field=(caption,input)=>{const label=el('label','chapter-field');label.append(el('span','',caption),input);grid.append(label);return input;};
 const title=el('input');title.type='text';title.placeholder='例如：第三章 · 遙遠的世界';title.maxLength=120;field('章節名稱',title);
 const kind=el('select');[['location','Kindle 位置 #'],['page','電子書頁碼']].forEach(([v,t])=>{const opt=el('option','',t);opt.value=v;kind.append(opt);});field('對照方式',kind);
 const start=el('input'),end=el('input');
 for(const node of [start,end]){node.type='number';node.min='1';node.max='999999999';node.step='1';node.placeholder='正整數';}
 field('起始位置／頁碼',start);field('結束位置／頁碼（含）',end);
 panel.append(grid);
 const choices=el('label','chapter-overwrite');const overwrite=el('input');overwrite.type='checkbox';choices.append(overwrite,el('span','','覆蓋此範圍內已經有的章節名稱（預設保護原有章節）'));panel.append(choices);
 const info=el('div','chapter-preview-count');info.setAttribute('role','status');
 const current=()=>({chapter:title.value,kind:kind.value,start:start.value,end:end.value});
 const update=()=>{
   const rule=Chapters.validateRange(current());
   const result=rule?Chapters.preview(b,rule,overwrite.checked):null;
   info.textContent=result?`目前符合範圍：${result.matched} 條；將新增／修改 ${result.eligible} 條；保留原章節 ${result.protected} 條。`:'請填妥章名、起點和終點（起點不可大於終點）。';
 };
 for(const input of [title,kind,start,end,overwrite])input.addEventListener('input',update);
 update();panel.append(info);
 const bar=el('div','chapter-manager-actions');
 bar.append(makeButton('取消',()=>{chapterManagerBookId=null;renderContent();}));
 bar.append(makeButton('儲存對照並批次套用',async()=>{
   const rule=Chapters.validateRange(current());
   if(!rule){alert('請填寫章節名稱和有效的位置／頁碼範圍。');return;}
   const counts=Chapters.preview(b,rule,overwrite.checked);
   if(!counts.matched&&!confirm('目前沒有書摘落在這個範圍。仍要保存對照，以便之後匯入的 Kindle 書摘使用嗎？'))return;
   if(overwrite.checked&&counts.protected===0&&counts.matched>0){
     if(!confirm(`已選擇覆蓋既有章節。確定要對符合範圍的 ${counts.matched} 條記錄套用「${rule.chapter}」嗎？`))return;
   }
   try{
     const result=Chapters.applyRule(b,rule,{overwrite:overwrite.checked});
     BookDetail.touched(b);renderContent();await save();
     setStatus(`已建立章節對照「${rule.chapter}」；匹配 ${result.matched} 條，寫入 ${result.eligible} 條（未覆蓋的章節保留）。`);
   }catch(e){alert('無法保存章節對照：'+e.message);}
 },'btn primary small'));
 panel.append(bar);
 const list=Chapters.normalizeRanges(b.chapterRanges);
 if(list.length){
   const rules=el('div','chapter-rules');rules.append(el('h4','','已保存的章節對照'));
   list.forEach((rule,i)=>{
     const row=el('div','chapter-rule-row');
     row.append(el('span','',`${rule.chapter} · ${rule.kind==='location'?'位置 #':'第 '} ${rule.start}–${rule.end}${rule.kind==='page'?' 頁':''}`));
     row.append(makeButton('移除對照',async()=>{
       if(!confirm('移除這條章節對照？已寫入個別書摘的章節不會被清除，請放心；日後新匯入的書摘則不再按此對照自動補充。'))return;
       b.chapterRanges=Chapters.normalizeRanges(b.chapterRanges).filter(x=>x.id!==rule.id);
       BookDetail.touched(b);renderContent();await save();
     },'btn small'));
     rules.append(row);
   });panel.append(rules);
 }
 host.append(panel);
}

function renderBookTabs(){
 const tabs=el('div','book-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','書籍內容');
 for(const [pane,label] of [['highlights','書摘'],['review','書評']]){
   const tab=el('button','book-tab'+(bookPane===pane?' active':''),label);
   tab.type='button';tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(bookPane===pane));tab.tabIndex=bookPane===pane?0:-1;
   tab.addEventListener('click',()=>{if(bookPane===pane)return;bookPane=pane;adding=false;editId=null;editingReview=false;clearBookSelections();renderContent();});tabs.append(tab);
 }
 return tabs;
}
function renderBookReview(b,host){
 const review=BookDetail.review(b),section=el('section','book-review-panel');
 if(!editingReview){
   if(!review){
     const empty=el('div','book-review-empty');
     const drawing=el('div','book-review-empty-art','▤');drawing.setAttribute('aria-hidden','true');
     empty.append(drawing,el('h2','','還沒有書評'),el('p','','寫下對這本書的整體閱讀感想。書評與單條書摘下的個人筆記分開保存。'),makeButton('＋ 新增書評',()=>{editingReview=true;renderContent();},'btn primary'));
     section.append(empty);
   }else{
     const top=el('div','book-review-top');
     top.append(el('span','review-meta',b.reviewUpdatedAt?'最近編輯：'+BookDetail.displayDate(b.reviewUpdatedAt):'書評'));
     const actions=el('div','book-review-actions');
     actions.append(makeButton('編輯書評',()=>{editingReview=true;renderContent();}));
     actions.append(makeButton('刪除書評',async()=>{
       if(!confirm('確定刪除這本書的書評嗎？原有書摘及個人筆記不會受到影響。'))return;
       b.reviewText='';b.reviewUpdatedAt=new Date().toISOString();BookDetail.touched(b);renderContent();await save();
     },'btn small danger'));
     top.append(actions);section.append(top,el('article','book-review-text',review));
   }
 }else{
   section.append(el('h2','review-editor-heading',review?'編輯書評':'新增書評'));
   const textarea=el('textarea','review-editor-input');textarea.value=b.reviewText||'';
   textarea.maxLength=50000;textarea.placeholder='在這裡寫下整本書的閱讀心得……';
   const actions=el('div','editor-bar');actions.append(makeButton('取消',()=>{editingReview=false;renderContent();}));
   actions.append(makeButton('儲存書評',async()=>{
     const value=textarea.value.trim();if(!value){alert('請輸入書評內容');return;}
     b.reviewText=value;b.reviewUpdatedAt=new Date().toISOString();BookDetail.touched(b);
     editingReview=false;renderContent();await save();
   },'btn primary small'));
   section.append(textarea,actions);
 }
 host.append(section);
}
// v0.14.5: book-level labels. Entry tags are preserved in storage but no longer editable here.
function renderBookTagArea(book,host){
 const area=el('div','book-tags-area');const row=el('div','book-tags-row');
 const current=Sections.bookTagsFor(book);
 for(const name of current){
   const tag=makeButton('#'+name,()=>{
     switchSection('tags');sectionSelected=Sections.bookTags(library).find(g=>norm(g.name)===norm(name))?.name||name;renderSectionNav();renderSectionContent();
   },'book-tag-chip');tag.title=tr('查看此標籤的書籍');
   row.append(tag);
 }
 row.append(makeButton(current.length?tr('編輯標籤'):tr('＋ 新增標籤'),()=>{
   editingBookTagsId=editingBookTagsId===book.id?null:book.id;renderContent();
 },'btn small book-tags-edit'));
 area.append(row);
 if(editingBookTagsId===book.id){
   const editor=el('div','book-tags-editor');
   const label=el('label','book-tags-label',tr('書籍標籤（以逗號、頓號分隔）'));
   const input=el('input','book-tags-input');input.type='text';input.maxLength=700;
   input.value=current.join('、');input.placeholder=tr('例如：健身、營養學、運動科學');
   label.append(input);editor.append(label);
   const known=Sections.bookTags(library).map(x=>x.name).filter(name=>!current.some(t=>norm(t)===norm(name)));
   if(known.length){
     const suggestions=el('div','book-tags-suggestions');
     suggestions.append(el('small','',tr('快速加入既有標籤：')));
     for(const name of known.slice(0,30))suggestions.append(makeButton('＋ '+name,()=>{
       input.value=tags([...tags(input.value),name]).join('、');input.focus();
     },'btn small book-tags-suggestion'));
     editor.append(suggestions);
   }
   editor.append(el('p','book-tags-help',tr('標籤只分類整本書。清空並儲存可移除全部標籤；不會刪除書摘或筆記。')));
   const buttons=el('div','editor-bar');
   buttons.append(makeButton(tr('取消'),()=>{editingBookTagsId=null;renderContent();},'btn small'),
     makeButton(tr('儲存標籤'),async()=>{
       const next=tags(input.value);
       book.tags=next;book.bookTagsEdited=true;BookDetail.touched(book);
       editingBookTagsId=null;
       // Hide removed labels automatically in the filter and in the tag navigation.
       if(categoryFilter&&!Sections.bookTags(library).some(t=>norm(t.name)===norm(categoryFilter)))categoryFilter='';
       renderNav();renderContent();await save();
     },'btn primary small'));
   editor.append(buttons);area.append(editor);
 }
 host.append(area);
}
function renderContent(){
 if(activeSection!=='shelf'){renderSectionContent();return;}
 const wrap=$('content'),b=book();
 if(!b){wrap.replaceChildren();const center=el('div','empty');center.append(el('div','empty-icon','📚'),el('h2','','你的書庫還是空的'),el('p','','請匯入 Kindle My Clippings.txt 或 Knotes HTML／JSON。'));wrap.append(center);return;}
 const head=el('div','headrow'),intro=el('div','book-heading');
 intro.append(coverNode(b,'header-cover'));
 const titleBox=el('div');titleBox.append(el('div','kicker','我的書庫'),el('h1','',b.title),el('div','author',b.author||'作者未提供'));
 renderBookTagArea(b,titleBox);
 // Reading metrics are separate from clipping timestamps; never infer time spent
 // reading from highlight dates. They will be populated by a later data importer.
 const metric=el('div','book-reading-metrics');
 const metricTitle=el('div','book-reading-title',tr('閱讀概況'));
 const metricGrid=el('div','book-reading-grid');
 const measured=b.readingStats && typeof b.readingStats==='object' ? b.readingStats : {};
 const minutes=measured.totalMinutes;
 const timeLabel=typeof minutes==='number' && Number.isFinite(minutes) && minutes>=0
   ? `${Math.floor(minutes/60)} ${tr('小時')} ${Math.floor(minutes%60)} ${tr('分鐘')}` : tr('尚未同步');
 const progress=measured.progressPercent;
 const progressLabel=typeof progress==='number' && Number.isFinite(progress) && progress>=0 && progress<=100
   ? `${Math.round(progress)}%` : tr('尚未同步');
 const dateLabel=typeof measured.lastReadAt==='string' && BookDetail.validDate(measured.lastReadAt)
   ? BookDetail.validDate(measured.lastReadAt).replace(/-/g,'/') : tr('尚未同步');
 for(const [label,value] of [[tr('累計閱讀時間'),timeLabel],[tr('閱讀進度'),progressLabel],[tr('最近閱讀'),dateLabel]]){
   const item=el('div','book-reading-metric');item.append(el('span','book-reading-metric-label',label),el('strong','book-reading-metric-value',value));metricGrid.append(item);
 }
 metric.append(metricTitle,metricGrid);
 if(!b.readingStats)metric.append(el('div','book-reading-hint',tr('目前沒有可讀取的 Kindle 閱讀時間資料。')));
 titleBox.append(metric);
 intro.append(titleBox);
 if(bulkBookId!==b.id)clearBookSelections();
 const headside=el('div','book-headside'),tools=el('div','headtools');
 if(b.completedAt)titleBox.append(el('span','completed-book-pill','✓ 已閱讀完畢'));
 const quick=el('button','icon-action','▣');quick.type='button';quick.title='將書籍標記為閱讀完畢／閱讀中';quick.setAttribute('aria-label','切換閱讀狀態');
 quick.addEventListener('click',async()=>{b.completedAt=b.completedAt?'':new Date().toISOString();BookDetail.touched(b);renderContent();await save();});
 const plus=el('button','icon-action','＋');plus.type='button';plus.title='新增筆記';plus.setAttribute('aria-label','新增筆記');
 plus.addEventListener('click',()=>{if(bookPane==='review'){editingReview=true;renderContent();return;}adding=!adding;editingBook=false;editId=null;renderContent();});
 tools.append(quick,plus,renderBookMenu(b));
 const facts=BookDetail.meta(b),factBox=el('div','book-facts');
 factBox.append(el('div','book-facts-count',`${facts.highlights} 標註${facts.notes?' · '+facts.notes+' 筆記':''}`));
 for(const [label,value,present] of [['添加日期',facts.added,facts.hasAdded],['最近編輯',facts.updated,facts.hasUpdated]]){
   const row=el('div','book-facts-line',`${label}：${value}`);
   if(!present)row.title='舊版本未保存這項時間，因此不會以書摘日期冒充。';
   factBox.append(row);
 }
 headside.append(tools,factBox);head.append(intro,headside);
 const tabs=renderBookTabs();
 if(bookPane==='review'){
   wrap.replaceChildren(head,tabs);
   renderBookReview(b,wrap);
   return;
 }
 const fresh=unreadCounts(b),activityCallout=el('div','activity-callout');
 if(fresh.total){
   activityCallout.append(el('div','activity-description',`📥 這本書有 ${fresh.total} 條尚未查看的新內容（${fresh.highlights} 條書摘、${fresh.notes} 條筆記）`));
   activityCallout.append(makeButton('✓ 標記為已讀',async()=>{
     const cleared=acknowledge(b);renderNav();renderContent();await save();
     setStatus(`《${b.title}》已標記 ${cleared} 條內容為已讀。`);
   },'btn small'));
 }
 const nH=b.entries.filter(e=>e.type==='highlight').length,nN=b.entries.filter(e=>e.type==='note').length;
 const stats=el('div','stats');[['全部',b.entries.length],['書摘',nH],['筆記',nN]].forEach(([label,n])=>{const tile=el('div','stat');tile.append(el('b','',n),el('span','',label));stats.append(tile);});
 const toolbar=el('div','toolbar'),searchInput=el('input'),select=el('select');
 searchInput.type='search';searchInput.placeholder='搜尋書摘、筆記、章節…';searchInput.value=search;
 [['all','全部類型'],['highlight','只看書摘'],['note','只看筆記']].forEach(([v,l])=>{const o=el('option','',l);o.value=v;select.append(o);});select.value=filter;
 const chapterBtn=makeButton(chapterManagerBookId===b.id?'收起章節管理':'章節管理',()=>{chapterManagerBookId=chapterManagerBookId===b.id?null:b.id;renderContent();},'btn small chapter-manager-toggle');
 toolbar.append(searchInput,select,chapterBtn);const count=el('div','count'),list=el('div'),form=el('div'),bulkBar=el('div','bulk-action-bar');
 // Sort entire reading groups, never separate a highlight from its associated notes.
 const sortRow=el('div','reading-sort-row'),sortControls=el('div','reading-sort-controls');
 const dateSortBtn=makeButton('按時間',()=>{
   selectEntrySort(entrySortMode==='time-asc'?'time-desc':'time-asc');refresh();
 },'btn small reading-sort-btn');
 const noteSortBtn=makeButton('有筆記優先',()=>{selectEntrySort(entrySortMode==='notes-first'?'original':'notes-first');refresh();},'btn small reading-sort-btn');
 sortControls.append(dateSortBtn,noteSortBtn);sortRow.append(sortControls,count);
 if(bulkMode){
   const info=el('span','bulk-hint',`批次操作 · 已選 ${bulkSelection.size} 條`);
   const selectAll=makeButton('選取目前顯示項目',()=>{
     for(const e of b.entries.filter(e=>(filter==='all'||e.type===filter)&&(!norm(search)||[e.text,Chapters.resolveChapter(b,e).name,e.date,e.page].some(x=>norm(x).includes(norm(search))))))bulkSelection.add(e.id);
     renderContent();
   });
   const chapterInput=el('input','bulk-chapter-input');chapterInput.type='text';chapterInput.maxLength=120;chapterInput.placeholder='所選記錄的章節名稱';chapterInput.setAttribute('aria-label','所選記錄的章節名稱');
   const apply=makeButton('指定所選章節',async()=>{
     if(!bulkSelection.size){alert('請先勾選至少一條書摘／筆記');return;}
     if(!Chapters.clean(chapterInput.value)){alert('請填寫章節名稱');chapterInput.focus();return;}
     const result=Chapters.applySelected(b,bulkSelection,chapterInput.value);
     BookDetail.touched(b);clearBookSelections();renderContent();await save();
     setStatus(`已為 ${result.changed} 條所選記錄設定章節「${chapterInput.value.trim()}」。`);
   },'btn primary small');apply.dataset.bulkApply='1';apply.disabled=!bulkSelection.size;
   const del=makeButton('刪除所選記錄',()=>deleteSelectedEntries(b),'btn small danger');del.disabled=!bulkSelection.size;
   bulkBar.append(info,selectAll,chapterInput,apply,del,makeButton('取消',()=>{clearBookSelections();renderContent();}));
 }
 wrap.replaceChildren(head,tabs,...(fresh.total?[activityCallout]:[]),stats,form,toolbar,...(bulkMode?[bulkBar]:[]),sortRow,list);
 if(editingBook)renderMetadataForm(b,form);
 if(chapterManagerBookId===b.id)renderChapterManager(b,form);
 if(adding){
   const panel=el('section','add-note');panel.append(el('h3','','新增個人筆記'));
   const text=el('textarea');text.placeholder='寫下你的閱讀心得…';
   const fields=el('div','formrow'),chapter=el('input'),date=el('input');
   chapter.placeholder='章節（可選）';date.type='date';date.value=new Date().toLocaleDateString('sv-SE');fields.append(chapter,date);
   const bar=el('div','editor-bar');bar.append(makeButton('取消',()=>{adding=false;renderContent();}),makeButton('儲存筆記',async()=>{
     if(!text.value.trim()){alert('請輸入筆記內容');return;}
     b.entries.push({id:uid(),sourceKey:'user-'+uid(),type:'note',text:text.value.trim(),chapter:chapter.value.trim(),date:date.value,location:'',created:true,edited:false,unread:true});
     b.lastNewAt=Date.now();BookDetail.touched(b);
     adding=false;renderNav();renderContent();await save();
   },'btn primary small'));
   panel.append(text,fields,bar);form.append(panel);
 }
 const refresh=()=>{
   const q=norm(search);
   const matchText=e=>!q||[e.text,Chapters.resolveChapter(b,e).name,e.date,e.page,e.location].some(x=>norm(x).includes(q));
   const units=OpenKnotesReadingUnits.build(b.entries);
   const visible=units.filter(unit=>{
     const all=[...(unit.highlight?[unit.highlight]:[]),...unit.notes];
     if(filter==='highlight'&&!unit.highlight)return false;
     if(filter==='note'&&!unit.notes.length)return false;
     return all.some(matchText);
   });
   const visibleIds=new Set(visible.flatMap(unit=>[...(unit.highlight?[unit.highlight]:[]),...unit.notes].map(x=>x.id)));
   count.textContent=window.MarkeI18n.visibleCount(visibleIds.size,b.entries.length,visible.length);
   const timeActive=entrySortMode==='time-asc'||entrySortMode==='time-desc';
   dateSortBtn.textContent=tr('按時間')+(entrySortMode==='time-asc'?' ↑':entrySortMode==='time-desc'?' ↓':'');
   dateSortBtn.title=tr(entrySortMode==='time-asc'?'由舊到新（再按一次反轉）':entrySortMode==='time-desc'?'由新到舊（再按一次反轉）':'按書摘日期排列');
   dateSortBtn.setAttribute('aria-pressed',String(timeActive));
   noteSortBtn.textContent=tr('有筆記優先');
   noteSortBtn.title=tr('將附有個人筆記的書摘優先顯示');
   noteSortBtn.setAttribute('aria-pressed',String(entrySortMode==='notes-first'));
   const sortedVisible=MarkeEntrySort.sortUnits(visible,entrySortMode);
   list.replaceChildren();
   if(!visible.length){list.append(el('p','msg','沒有找到符合條件的記錄'));return;}
   const highlights=b.entries.filter(x=>x.type!=='note');
   function saveLink(note,target){
     note.parentHighlightKey=target?OpenKnotesReadingUnits.key(target):'';
     note.linkDisabled=!target;
     BookDetail.touched(b);relatingNoteId=null;renderContent();save();
   }
   function makeEntry(e, notesForShare=[], isSuggested=false){
     const card=el('article','entry '+(e.type==='note'?'note':'highlight')+(e.unread?' entry-unread':'')),meta=el('div','meta');
     meta.append(el('span','pill',e.type==='note'?'筆記':'書摘'));
     if(e.unread)meta.append(el('span','entry-new-pill','新內容'));
     if(e.date)meta.append(el('span','',e.date));
     const chapterInfo=Chapters.resolveChapter(b,e);if(chapterInfo.name){const chapterTag=el('span','entry-chapter',chapterInfo.name);
       chapterTag.title=chapterInfo.source==='range'?'根據你設定的章節位置／頁碼對照顯示':'來自已匯入資料或使用者手動填寫';meta.append(chapterTag);}
     if(e.page)meta.append(el('span','',window.MarkeI18n?.page(e.page)||('第 '+e.page+' 頁')));if(e.location)meta.append(el('span','',window.MarkeI18n?.location(e.location)||('位置 '+e.location)));
     if(e.edited)meta.append(el('span','','已編輯'));
     if(isSuggested)meta.append(el('span','note-connection-hint','推測關聯 · 可確認／拆開'));
     // Historical entry tags are retained in JSON but are no longer displayed.

     if(bulkMode){const box=el('input','bulk-checkbox');box.type='checkbox';box.checked=bulkSelection.has(e.id);
       box.setAttribute('aria-label','選取此條記錄');box.addEventListener('change',()=>{
         if(box.checked)bulkSelection.add(e.id);else bulkSelection.delete(e.id);
         const hint=bulkBar.querySelector('.bulk-hint');if(hint)hint.textContent=`批次操作 · 已選 ${bulkSelection.size} 條`;
         const apply=bulkBar.querySelector('[data-bulk-apply]');if(apply)apply.disabled=!bulkSelection.size;
         const del=bulkBar.querySelector('.danger');if(del)del.disabled=!bulkSelection.size;
       });meta.prepend(box);
     }
     card.append(meta);
     if(!bulkMode&&editingChapterId===e.id){
     const box=el('div','chapter-inline-editor');box.append(el('label','',`設定這則${e.type==='note'?'筆記':'書摘'}的章節名稱`));
     const inp=el('input');inp.type='text';inp.maxLength=120;inp.placeholder='例如：第七章 · 相遇';inp.value=e.chapter||chapterInfo.name;
     const controls=el('div','editor-bar');controls.append(makeButton('取消',()=>{editingChapterId=null;refresh();}),makeButton('儲存章節',async()=>{
       e.chapter=Chapters.clean(inp.value).slice(0,120);BookDetail.touched(b);editingChapterId=null;refresh();await save();
     },'btn primary small'));
     box.append(inp,el('p','chapter-help','只修改這則記錄的章節名稱，不修改書摘文字。若清空後仍顯示章名，請檢查章節對照表。'),controls);card.append(box);
     card.append(el('div','txt',e.text));
   }else if(!bulkMode&&editId===e.id){
       const editor=el('div','editor'),textarea=el('textarea');textarea.value=e.text;
       const bar=el('div','editor-bar');bar.append(makeButton('取消',()=>{editId=null;refresh();}),makeButton('儲存修改',async()=>{
         if(!textarea.value.trim()){alert('內容不能留空');return;}
         e.text=textarea.value.trim();e.edited=true;BookDetail.touched(b);editId=null;refresh();await save();
       },'btn primary small'));editor.append(textarea,bar);card.append(editor);
     }else{
       card.append(el('div','txt',e.text));const actions=el('div','entry-actions');
       if(!bulkMode){
         actions.append(makeButton('圖片分享',()=>showShare(b,e,notesForShare),'btn small share-entry-button'));
         if(e.type!=='note'){
           actions.append(makeButton('＋ 寫筆記',()=>{addingLinkedId=e.id;editId=null;refresh();},'btn small'));
         }
         actions.append(makeButton('章節',()=>{editingChapterId=e.id;editId=null;addingLinkedId=null;refresh();},'btn small'));
         actions.append(makeButton('編輯',()=>{editId=e.id;editingChapterId=null;addingLinkedId=null;refresh();}));
         // Labels belong to books; no per-highlight tag action.

         if(e.type==='note'){
           if(e.parentHighlightKey){
             actions.append(makeButton('解除關聯',()=>saveLink(e,null),'btn small'));
           }else if(isSuggested){
             const related=visible.find(unit=>unit.notes.includes(e))?.highlight;
             if(related)actions.append(makeButton('確認關聯',()=>saveLink(e,related),'btn small'));
             actions.append(makeButton('拆開',()=>saveLink(e,null),'btn small'));
           }else actions.append(makeButton('關聯書摘',()=>{relatingNoteId=e.id;refresh();},'btn small'));
           actions.append(makeButton('刪除筆記',async()=>{
             if(!confirm('確定刪除這則筆記？建議先下載 JSON 備份。'))return;
             b.entries=b.entries.filter(x=>x.id!==e.id);BookDetail.touched(b);
             editId=null;renderNav();renderContent();await save();
           },'btn small danger'));
         }
       }
       if(actions.childElementCount)card.append(actions);
     }
     if(e.type==='note'&&!bulkMode&&relatingNoteId===e.id){
       const pick=el('div','link-edit-row'),sel=el('select');sel.setAttribute('aria-label','選擇對應書摘');
       for(const [index,hi] of highlights.entries()){
         const o=el('option','',`${index+1}. ${hi.text.replace(/\s+/g,' ').slice(0,65)}${hi.text.length>65?'…':''}`);o.value=hi.id;sel.append(o);
       }
       pick.append(sel,makeButton('確定關聯',()=>saveLink(e,highlights.find(h=>h.id===sel.value)),'btn small primary'),makeButton('取消',()=>{relatingNoteId=null;refresh();},'btn small'));
       card.append(pick);
     }
     return card;
   }
   for(const unit of sortedVisible){
     const shell=el('section','reading-unit'+(unit.highlight?'':' reading-unit-note-only'));
     if(unit.highlight)shell.append(makeEntry(unit.highlight,unit.notes));
     if(unit.notes.length){
       const noteWrap=el('div',unit.highlight?'reading-unit-notes':'reading-unit-standalone-notes');
       if(unit.highlight)noteWrap.append(el('div','reading-unit-note-heading',`我的筆記 · ${unit.notes.length}`));
       for(const note of unit.notes)noteWrap.append(makeEntry(note,[],unit.inferred.has(note.id)));
       shell.append(noteWrap);
     }
     if(unit.highlight&&!bulkMode&&addingLinkedId===unit.highlight.id){
       const panel=el('div','linked-note-form'),text=el('textarea');text.placeholder='寫下對這段書摘的想法…';
       const bar=el('div','editor-bar');bar.append(makeButton('取消',()=>{addingLinkedId=null;refresh();},'btn small'),makeButton('儲存關聯筆記',async()=>{
         if(!text.value.trim()){alert('筆記不能留空');return;}
         const hi=unit.highlight;
         b.entries.push({id:uid(),sourceKey:'user-'+uid(),type:'note',text:text.value.trim(),chapter:hi.chapter||'',date:new Date().toLocaleDateString('sv-SE'),
           location:hi.location||'',page:hi.page||'',parentHighlightKey:OpenKnotesReadingUnits.key(hi),linkDisabled:false,
           created:true,edited:false,unread:true,tags:[]});
         b.lastNewAt=Date.now();BookDetail.touched(b);addingLinkedId=null;renderNav();renderContent();await save();
       },'btn primary small'));
       panel.append(text,bar);shell.append(panel);
     }
     list.append(shell);
   }
 };
 searchInput.addEventListener('input',()=>{search=searchInput.value;refresh();});
 select.addEventListener('change',()=>{filter=select.value;refresh();});refresh();
}
// Optional online lookup, independent from Kindle device scan. No background requests.
let onlineCoverBusy=false;
async function autoFillOnlineCovers(){
 if(onlineCoverBusy)return;
 if(!window.openKnotesKindle?.onlineCover){setStatus('請使用包含線上封面補丁的 Windows 桌面版。',true);return;}
 const missing=library.filter(b=>!b.deletedAt&&!safeCover(b.cover));
 if(!missing.length){setStatus('目前所有書籍都有封面，不需要補齊。');return;}
 if(!confirm(`將最多 ${Math.min(missing.length,15)} 本缺封面書籍的書名與作者傳送至 Google Books／Open Library 搜尋封面。\n\n不會上傳書摘、筆記或 Amazon 帳戶資訊，也不會覆蓋任何已有封面。要繼續嗎？`))return;
 onlineCoverBusy=true;
 let added=0,attempted=0;
 const problems={network:0,catalogue:0,image:0,other:0};
 const failedSamples=[];
 try{
   for(const b of missing.slice(0,15)){
     if(safeCover(b.cover))continue;
     attempted++;
     setStatus(`正在搜尋線上封面 ${attempted}/${Math.min(missing.length,15)}：${b.title}`);
     let result;
     try{result=await window.openKnotesKindle.onlineCover({title:b.title,author:b.author||''});}
     catch(e){problems.network++;if(failedSamples.length<3)failedSamples.push(`${b.title}：${e.message||e}`);continue;}
     if(!result?.found){
       const category=Object.hasOwn(problems,result?.category)?result.category:'other';
       problems[category]++;
       if(failedSamples.length<3)failedSamples.push(`${b.title}：${result?.reason||'未找到封面'}`);
       continue;
     }
     if(!/^image\/(?:png|jpeg|webp)$/.test(result.mime)||result.base64?.length>8*1024*1024){problems.image++;continue;}
     try{
       const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));
       const cover=await imageAsCover(new File([bytes],'online-cover',{type:result.mime}));
       if(!safeCover(b.cover)){b.cover=cover;BookDetail.touched(b);added++;}
     }catch(e){problems.image++;if(failedSamples.length<3)failedSamples.push(`${b.title}：圖片無法儲存`);}
   }
   if(added){renderNav();renderContent();await save();}
   const summary=`封面搜尋完成：檢查 ${attempted} 本，新增 ${added} 張；連線問題 ${problems.network} 本、書目不匹配 ${problems.catalogue} 本、圖片不可用 ${problems.image} 本。`;
   setStatus(summary,!!problems.network,8000);
   if(!added || problems.network){
     alert(summary+(failedSamples.length?'\n\n部分原因：\n'+failedSamples.join('\n'):'')+'\n\n找不到的書籍可在「編輯書籍資訊」使用單本搜尋或貼入 Amazon 商品網址。');
   }
 }finally{onlineCoverBusy=false;}
}
let coverBusy=false;
async function autoFillCovers(drive, quiet=false){
 if(coverBusy)return {newCovers:0,skipped:true};
 if(!window.openKnotesKindle?.covers){if(!quiet)setStatus('請使用 Windows 桌面版讀取封面。',true);return {newCovers:0};}
 const missing=library.filter(b=>!safeCover(b.cover));
 if(!missing.length){if(!quiet)setStatus('目前書庫內所有書籍都已有封面，未修改任何圖片。');return {newCovers:0};}
 coverBusy=true;
 let newCovers=0;
 try{
   if(!quiet)setStatus(`正在掃描 Kindle 的書籍與封面（待補 ${missing.length} 本，只讀取）…`);
   const result=await window.openKnotesKindle.covers(drive,missing.map(b=>({
     id:b.id,title:b.title,author:b.author,aliases:b.aliases,hasCover:!!safeCover(b.cover)
   })));
   if(!result.found)throw Error(result.reason||'未找到已連接的 Kindle');
   for(const item of result.covers){
     const current=library.find(x=>x.id===item.id);
     if(!current||safeCover(current.cover))continue; // Never overwrite a manually chosen cover.
     if(!/^image\/(?:png|jpeg|webp)$/.test(item.mime)||item.base64.length>7*1024*1024)continue;
     try{
       const binary=atob(item.base64),bytes=new Uint8Array(binary.length);
       for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
       const file=new File([bytes],'kindle-cover',{type:item.mime});
       const cover=await imageAsCover(file);
       if(!safeCover(current.cover)){current.cover=cover;BookDetail.touched(current);newCovers++;}
     }catch{ /* Malformed/unavailable cover: leave the old one unchanged. */ }
   }
   if(newCovers){renderNav();renderContent();await save();}
   const summary=`封面掃描完成：找到並新增 ${newCovers} 張；${Math.max(0,missing.length-newCovers)} 本暫無可用封面（部分 KFX／PDF 或隱藏快取無法讀取）`+(result.limited?'；裝置書庫過大，部分檔案未掃描':'');
   if(!quiet)setStatus(summary);
   return {newCovers,summary};
 }catch(e){if(!quiet)setStatus('Kindle 封面讀取失敗：'+e.message,true);return {newCovers:0,error:e.message};}
 finally{coverBusy=false;}
}

// Amazon store region for Notebook links. Saved on this computer; books only
// appear in the Notebook of the store they were bought from.
const AMAZON_REGION_KEY='marke-amazon-region-v1';
function amazonRegion(){
 const R=window.MarkeAmazonRegions;
 try{const saved=localStorage.getItem(AMAZON_REGION_KEY);if(R?.byId(saved))return saved;}catch{}
 return R?R.defaultFor(window.MarkeI18n?.language?.()):'jp';
}
const AMAZON_REGION_NAMES={
 jp:{en:'Japan',ja:'日本',sv:'Japan'},us:{en:'United States',ja:'アメリカ',sv:'USA'},
 uk:{en:'United Kingdom',ja:'イギリス',sv:'Storbritannien'},ca:{en:'Canada',ja:'カナダ',sv:'Kanada'},
 au:{en:'Australia',ja:'オーストラリア',sv:'Australien'},in:{en:'India',ja:'インド',sv:'Indien'},
 de:{en:'Germany',ja:'ドイツ',sv:'Tyskland'},fr:{en:'France',ja:'フランス',sv:'Frankrike'},
 it:{en:'Italy',ja:'イタリア',sv:'Italien'},es:{en:'Spain',ja:'スペイン',sv:'Spanien'}
};
function amazonRegionName(region){
 const lang=window.MarkeI18n?.language?.()||'zh-Hant';
 return AMAZON_REGION_NAMES[region.id]?.[lang]||region.label;
}
function amazonNotebookAddress(){
 const r=window.MarkeAmazonRegions?.byId(amazonRegion());
 return r?`${r.host}/notebook`:'read.amazon.co.jp/notebook';
}
function syncAmazonRegionLabels(){
 const r=window.MarkeAmazonRegions?.byId(amazonRegion());
 const button=$('open-amazon-notebook');
 if(button&&r)button.textContent=`${tr('開啟 Amazon Notebook')}（${amazonRegionName(r)}）`;
}
function amazonRegionControl(){
 const select=el('select','preferences-input amazon-region-select');
 select.setAttribute('aria-label',tr('Amazon 地區'));
 for(const r of window.MarkeAmazonRegions?.REGIONS||[]){
  const option=el('option','',`${amazonRegionName(r)} · ${r.host}`);option.value=r.id;select.append(option);
 }
 select.value=amazonRegion();
 select.addEventListener('change',()=>{
  try{localStorage.setItem(AMAZON_REGION_KEY,select.value);}catch{}
  syncAmazonRegionLabels();
  setStatus(`${tr('Notebook 地區已改為')} ${amazonNotebookAddress()}`,false,5000);
 });
 return select;
}
let reviewedLabImportBusy=false;
function showAmazonNotebookFallback(count){
 const panel=$('amazon-notebook-fallback');if(panel)panel.hidden=false;
 showNotebookNotice('Kindle 書籍已安全略過',
  `有 ${count} 本無法同時取得作者和書摘原文；未建立空白書籍。正版電子書請至 ${amazonNotebookAddress()} 使用 Märke Notebook 擴充功能備份，再匯入 JSON。`,
  'info',18000);
}
async function importReviewedLabDb(){
 if(reviewedLabImportBusy)return;reviewedLabImportBusy=true;
 try{
  const found=await window.markeLabIntegration?.chooseReviewedDb();
  if(!found||found.canceled)return;
  const parsed=MarkeLabMobiBridge.fromReviewedRows(found.rows||[]);
  const plan=MarkeLabMobiBridge.plan(library,parsed.books,U);
  if(!parsed.books.length){
   showAmazonNotebookFallback(parsed.skipped||1);
   setStatus('Lab 測試書庫沒有可匯入的完整 MOBI 書摘（缺作者或原文已略過）。',true,12000);return;
  }
  const summary=`來源：${parsed.books.length} 本／${parsed.highlights} 條已核對畫線／${parsed.notes} 則筆記\n`+
   `預檢：新增 ${plan.add} 條、相同 ${plan.duplicate} 條、文字衝突 ${plan.quoteConflict} 條、筆記變更 ${plan.noteConflict} 條、已保護的本機編輯 ${plan.protectedNotes} 條、跨版本書籍衝突 ${plan.bookConflict} 條。\n`+
   `略過不完整項目 ${parsed.skipped} 條。\n\n只寫入本隔離 TEST 書庫。是否繼續？`;
  if(!confirm(summary))return;
  let allowNotes=false;
  if(plan.noteConflict){
   allowNotes=confirm(`有 ${plan.noteConflict} 條筆記與本機不同。\n預設保留本機資料；點「確定」才允許更新未經手工編輯的舊筆記。\n已手工編輯的筆記永不覆蓋。`);
  }
  // RC1: preserve a verified on-disk JSON snapshot BEFORE any Lab mutation.
  if((plan.add||plan.noteConflict)&&!window.openKnotesBackups?.save)throw Error('未能啟用寫入前備份，已取消 Lab 匯入');
  if(plan.add||(allowNotes&&plan.noteConflict)){
   const beforeWrite=await window.openKnotesBackups.save(JSON.stringify(makePayload()));
   if(!beforeWrite?.ok)throw Error('Lab 匯入前備份失敗，已取消寫入');
  }
  const backup=JSON.parse(JSON.stringify(library));
  const result=MarkeLabMobiBridge.apply(library,parsed.books,U,uid,{allowNotes});
  if(result.added||result.updated){
   renderNav();renderContent();
   const ok=await save();
   if(!ok){library=backup;renderNav();renderContent();throw Error('隔離測試書庫寫入失敗；已還原記憶體狀態。');}
  }
  setStatus(`Lab 已核對 MOBI：新增 ${result.added} 條、更新筆記 ${result.updated} 條、略過重複 ${result.duplicate} 條；已保留不同引文 ${result.quoteConflict} 條、未授權筆記 ${result.skippedConflicts} 條。${parsed.skipped?'不完整項目略過 '+parsed.skipped+' 條。':''}`,false,16000);
 }catch(e){setStatus('Lab 安全匯入失敗：'+String(e.message||e),true,18000);}
 finally{reviewedLabImportBusy=false;}
}

// v0.18.0 RC1: connected Kindle (MTP) and local KSDK import are STRICTLY
// read-only until an explicit, item-by-item human review AND a second write approval.
// Never auto-sync, never synthesize author/quotes from KFX, never delete missing items.
let kindleBusy=false;
let lastKindlePreview='尚未掃描 Kindle。';
function kindleSyncDiagnostic(message){
 const target=$('kindle-sync-detail-text');
 if(target)target.textContent=String(message||'尚未執行掃描。');
}
function setLocalKindleDbResult(message){
 kindleLocalDbLastResult=String(message||'').slice(0,1500);
 const target=$('kindle-local-db-result');
 if(target)target.textContent=kindleLocalDbLastResult;
}
let quickSyncToastTimer;
function quickSyncToast(message,isError=false){
 let toast=$('kindle-quick-toast');
 if(!toast){toast=el('div','kindle-quick-toast');toast.id='kindle-quick-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.append(toast);}
 toast.textContent=message;toast.classList.toggle('error',isError);toast.hidden=false;
 clearTimeout(quickSyncToastTimer);
 quickSyncToastTimer=setTimeout(()=>{toast.hidden=true;},isError?6500:7500);
}
// Import preview: one list for the whole Kindle scan. The reader ticks the
// highlights to import and confirms once. Nothing is written before that, the
// library is backed up first, and apply() keeps every existing protection
// (no quote overwrites, edited notes kept, deleted items not resurrected).
const KINDLE_PREVIEW_STATUS={
 add:'新書摘',addNote:'新增筆記',updateNote:'Kindle 上的筆記已修改',
 duplicate:'已在書庫',deleted:'你之前刪除過',quoteConflict:'書庫裡的原文不同，不會覆蓋',
 bookConflict:'不匯入',deletedBook:'不匯入'
};
function kindlePreviewText(kind,a=0,b=0){
 const lang=window.MarkeI18n?.language?.()||'zh-Hant';
 const T={
  importButton:{'zh-Hant':`匯入 ${a} 條`,en:`Import ${a}`,ja:`${a}件をインポート`,sv:`Importera ${a}`},
  bookCount:{'zh-Hant':`已勾選 ${a}／${b}`,en:`${a} of ${b} selected`,ja:`${b}件中${a}件を選択`,sv:`${a} av ${b} valda`},
  intro:{'zh-Hant':`讀到 ${a} 條畫線，其中 ${b} 條可以匯入，新內容已預先勾選。已經在書庫裡的不會重複匯入。`,
   en:`${a} highlights found; ${b} can be imported and new items are already selected. Items already in your library are not imported again.`,
   ja:`ハイライト${a}件のうち${b}件をインポートできます。新しい項目は選択済みです。書庫にある項目は重複してインポートされません。`,
   sv:`${a} markeringar hittades, ${b} kan importeras och det nya är redan valt. Det som redan finns i biblioteket importeras inte igen.`}
 };
 return T[kind]?.[lang]||T[kind]?.['zh-Hant']||'';
}
function kindlePreviewLocation(entry){
 const m=/^#(\d+)/.exec(String(entry?.location||''));
 if(!m)return String(entry?.location||'');
 const loc=Math.floor(Number(m[1])/150)+1;
 return window.MarkeI18n?.location?window.MarkeI18n.location(loc):`位置 ${loc}`;
}
function openKindleImportPreview({review,summary}){
 return new Promise(resolve=>{
  const checked=new Map();
  for(const book of review.books)for(const row of book.rows)if(row.selectable)checked.set(row.key,row.preselected);
  const previousFocus=document.activeElement;
  const overlay=el('div','kindle-preview-overlay');overlay.setAttribute('role','presentation');
  const dialog=el('section','kindle-preview');
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','kindle-preview-title');
  const header=el('header','kindle-preview-header');
  const title=el('h2','',tr('匯入 Kindle 書摘'));title.id='kindle-preview-title';
  const intro=el('p','kindle-preview-intro',kindlePreviewText('intro',review.rows,review.selectable));
  const details=el('details','kindle-preview-details');
  details.append(el('summary','',tr('讀取明細')),el('pre','kindle-preview-summary kindle-preview-user',summary));
  const tools=el('div','kindle-preview-tools');
  const search=el('input','kindle-preview-search');search.type='search';
  search.placeholder=tr('搜尋書名、作者或書摘');search.setAttribute('aria-label',tr('搜尋書名、作者或書摘'));
  const selectAll=el('button','btn small',tr('全部勾選'));selectAll.type='button';
  const selectNone=el('button','btn small',tr('全部取消勾選'));selectNone.type='button';
  tools.append(search,selectAll,selectNone);
  header.append(title,intro,details,tools);
  const list=el('div','kindle-preview-list');
  const empty=el('p','kindle-preview-empty',tr('沒有符合搜尋的書摘。'));empty.hidden=true;
  const views=[];
  for(const book of review.books){
   const section=el('section','kindle-preview-book');
   if(book.blocked)section.classList.add('is-blocked');
   const selectableRows=book.rows.filter(r=>r.selectable);
   const head=el('div','kindle-preview-book-head');
   const box=el('input');box.type='checkbox';box.disabled=!selectableRows.length;
   box.setAttribute('aria-label',tr('勾選整本書'));
   const toggle=el('button','kindle-preview-toggle');toggle.type='button';toggle.setAttribute('aria-expanded','false');
   const name=el('span','kindle-preview-book-name kindle-preview-user');
   name.append(el('strong','',`《${book.title}》`),el('span','kindle-preview-book-author',book.author));
   const countEl=el('span','kindle-preview-book-count');
   toggle.append(name,countEl);head.append(box,toggle);section.append(head);
   if(book.blocked)section.append(el('p','kindle-preview-blocked',tr(book.blocked==='bookConflict'
    ?'書庫裡已有同名但版本不同的書；為避免混在一起，這本不匯入。'
    :'這本書之前從書庫刪除過，不會自動加回來。')));
   const items=el('ol','kindle-preview-items');items.hidden=true;section.append(items);
   list.append(section);
   const view={book,section,box,toggle,countEl,items,rendered:false,rowEls:new Map(),selectableRows};
   views.push(view);
   toggle.addEventListener('click',()=>setOpen(view,items.hidden));
   box.addEventListener('change',()=>{for(const r of selectableRows)checked.set(r.key,box.checked);syncRows(view);update();});
  }
  list.append(empty);
  const footer=el('footer','kindle-preview-footer');
  const footnote=el('p','kindle-preview-footnote',tr('匯入前會自動備份整個書庫；Kindle 上的資料不會被修改，你手動改過的筆記也不會被覆蓋。'));
  const actions=el('div','kindle-preview-actions');
  const cancel=el('button','btn',tr('取消'));cancel.type='button';
  const confirmBtn=el('button','btn primary');confirmBtn.type='button';
  actions.append(cancel,confirmBtn);footer.append(footnote,actions);
  dialog.append(header,list,footer);overlay.append(dialog);

  // Rows are built only when a book is opened, so very large libraries stay fast.
  function renderRows(view){
   if(view.rendered)return;view.rendered=true;
   const frag=document.createDocumentFragment();
   for(const row of view.book.rows){
    const li=el('li','kindle-preview-item');
    if(!row.selectable)li.classList.add('is-disabled');
    const label=el('label','kindle-preview-item-head');
    const box=el('input');box.type='checkbox';box.disabled=!row.selectable;box.checked=!!checked.get(row.key);
    box.addEventListener('change',()=>{checked.set(row.key,box.checked);update();});
    const meta=el('span','kindle-preview-meta');
    const loc=kindlePreviewLocation(row.highlight);
    if(loc)meta.append(el('span','kindle-preview-location',loc));
    const statusKey=row.action!=='none'?row.action:row.status;
    if(KINDLE_PREVIEW_STATUS[statusKey]&&!view.book.blocked)
     meta.append(el('span',`kindle-preview-badge is-${statusKey}`,tr(KINDLE_PREVIEW_STATUS[statusKey])));
    label.append(box,meta);
    const quote=el('blockquote','kindle-preview-quote kindle-preview-user',row.highlight.text);
    quote.tabIndex=0;quote.title=tr('點一下展開或收合全文');
    const flip=()=>quote.classList.toggle('is-expanded');
    quote.addEventListener('click',flip);
    quote.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flip();}});
    li.append(label,quote);
    for(const n of row.notes){
     const p=el('p','kindle-preview-note');
     p.append(el('span','kindle-preview-note-label',tr('筆記')),el('span','kindle-preview-note-text kindle-preview-user',n.entry.text));
     const badge=n.status==='changed'?'匯入後會更新':n.status==='protected'?'你改過的筆記不會被覆蓋':
      n.status==='deleted'?'你之前刪除過':(n.status==='new'&&row.action==='addNote')?'新筆記':'';
     if(badge)p.append(el('span','kindle-preview-badge is-note',tr(badge)));
     li.append(p);
    }
    view.rowEls.set(row.key,{li,box});
    frag.append(li);
   }
   view.items.append(frag);
  }
  function syncRows(view){for(const [key,{box}] of view.rowEls)if(!box.disabled)box.checked=!!checked.get(key);}
  function setOpen(view,open){
   if(open)renderRows(view);
   view.items.hidden=!open;view.toggle.setAttribute('aria-expanded',String(open));view.section.classList.toggle('is-open',open);
  }
  function update(){
   let total=0;
   for(const view of views){
    const sel=view.selectableRows.filter(r=>checked.get(r.key)).length;total+=sel;
    view.box.checked=sel>0&&sel===view.selectableRows.length;
    view.box.indeterminate=sel>0&&sel<view.selectableRows.length;
    view.countEl.textContent=view.selectableRows.length
     ?kindlePreviewText('bookCount',sel,view.selectableRows.length)
     :tr(view.book.blocked?'不匯入':'全部已在書庫');
   }
   confirmBtn.textContent=kindlePreviewText('importButton',total);
   confirmBtn.disabled=total===0;
  }
  function applySearch(){
   const q=search.value.trim().toLocaleLowerCase();
   let any=false;
   for(const view of views){
    const bookHit=!q||`${view.book.title} ${view.book.author}`.toLocaleLowerCase().includes(q);
    const hits=bookHit?null:new Set(view.book.rows.filter(r=>[r.highlight.text,...r.notes.map(n=>n.entry.text)]
      .some(t=>String(t||'').toLocaleLowerCase().includes(q))).map(r=>r.key));
    const visible=bookHit||hits.size>0;
    view.section.hidden=!visible;any=any||visible;
    if(hits&&hits.size)setOpen(view,true);
    for(const [key,{li}] of view.rowEls)li.hidden=!!hits&&!hits.has(key);
   }
   empty.hidden=any;
  }
  let searchTimer;
  search.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(applySearch,150);});
  selectAll.addEventListener('click',()=>{for(const key of checked.keys())checked.set(key,true);views.forEach(syncRows);update();});
  selectNone.addEventListener('click',()=>{for(const key of checked.keys())checked.set(key,false);views.forEach(syncRows);update();});
  function close(result){
   document.removeEventListener('keydown',onKey,true);overlay.remove();
   try{previousFocus?.focus?.();}catch{}
   resolve(result);
  }
  function onKey(event){
   if(event.key==='Escape'){event.preventDefault();close(null);return;}
   if(event.key!=='Tab')return;
   const focusable=[...dialog.querySelectorAll('button,input,summary')].filter(x=>!x.disabled&&x.offsetParent!==null);
   if(!focusable.length)return;
   const first=focusable[0],last=focusable[focusable.length-1];
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }
  cancel.addEventListener('click',()=>close(null));
  confirmBtn.addEventListener('click',()=>{
   const books=[];let count=0,allowNotes=false;
   for(const b of review.books){
    if(b.blocked)continue;
    const rows=b.rows.filter(r=>r.selectable&&checked.get(r.key));
    if(!rows.length)continue;
    count+=rows.length;
    if(rows.some(r=>r.notes.some(n=>n.status==='changed')))allowNotes=true;
    const subset=MarkeKindleRCSafety.reviewedSubset(b.source,rows.map(r=>r.key));
    if(subset)books.push(subset);
   }
   if(!count)return;
   close({books,allowNotes,count});
  });
  document.addEventListener('keydown',onKey,true);
  document.body.append(overlay);
  // Short lists open fully; long ones start collapsed so the reader sees every book first.
  for(const view of views)if(review.rows<=60||views.length===1)setOpen(view,true);
  update();
  confirmBtn.focus();
 });
}
async function preflightKindleRc(found,origin){
 if(!found?.found)throw Error(found?.error||'找不到可讀取的 Kindle 註記資料');
 if(found.format!=='kindle-sqlite'){
  const message='已讀到 Kindle 的傳統 My Clippings.txt。USB 直接連線目前只支援新版 Kindle 資料庫；若要匯入舊式書摘，請使用「選擇 HTML / JSON / TXT」手動匯入檔案。沒有改動任何資料。';
  kindleSyncDiagnostic(message);setStatus(message,false,17000);alert(message);
  return {ok:true,readOnly:true,message};
 }
 const prepared=MarkeKindleRCSafety.prepare(found.books||[]);
 const mtp=found.mtpDetails;
 let mtpDetail='';
 if(mtp){
  // Only books with highlights are copied; earlier copies are reused when the Kindle file is unchanged.
  const ready=mtp.ready??mtp.copied;
  mtpDetail=`Kindle 原書：documents 裡有 ${mtp.found} 本 MOBI／AZW3；有畫線的 ${mtp.annotated??ready} 本中已取得 ${ready} 本`+
   `（沿用先前複製 ${mtp.reused||0} 本、這次新複製 ${mtp.copied} 本）`+
   (mtp.failed?`；複製失敗 ${mtp.failed} 本`:'')+
   (mtp.tooLarge?`；超過 24 MB 略過 ${mtp.tooLarge} 本`:'')+'。\n';
  if(mtp.pending)mtpDetail+=`還有 ${mtp.pending} 本書這次來不及檢查，下次連線 Kindle 時會接著檢查。\n`;
  if(mtp.found===0)mtpDetail+='Windows Shell 未列出 documents 中的 MOBI／AZW3。請在檔案總管打開 Kindle 的 documents 後重試。\n';
  else if(ready===0&&(mtp.annotated??1)>0)mtpDetail+='找不到有畫線那幾本書的原書，或 MTP 複製沒有完成；請保持 Kindle 解鎖，也可改用本機 KSDK + 手動選原書。\n';
  else if(prepared.eligibleHighlights===0)mtpDetail+='原書已取得，但尚無可核對引文；請檢查原書版本及 Kindle 書籍 ID 是否相符。\n';
 }
 const summary=`${origin}：已讀取 ${prepared.totalBooks} 本書、${prepared.totalHighlights} 條畫線、${prepared.totalNotes} 則筆記。\n`+
  mtpDetail+  `具備 MOBI 書名、作者及原文：${prepared.eligibleBooks} 本／${prepared.eligibleHighlights} 條畫線／${prepared.eligibleNotes} 則關聯筆記。\n`+
  `原始筆記 ${prepared.totalNotes} 則；本次可安全關聯 ${prepared.eligibleNotes} 則；其餘 ${Math.max(0,prepared.totalNotes-prepared.eligibleNotes)} 則因原文未恢復、位置不唯一或格式不支援而略過（不會刪除 Kindle 原筆記）。\n`+
  `不完整、KFX 或找不到可核對原文：${prepared.skippedBooks} 本（不會新增空白書籍）。\n`+
  `本次只是唯讀檢查 Kindle；尚未修改 Marke 書庫。`;
 kindleSyncDiagnostic(summary);setLocalKindleDbResult(summary);
 if(prepared.skippedBooks)showAmazonNotebookFallback(prepared.skippedBooks);
 if(!prepared.eligibleHighlights){
  const message=summary+`\n\n沒有可匯入的完整 MOBI 畫線；正版電子書請至 ${amazonNotebookAddress()} 使用 Märke Notebook 擴充功能備份。`;
  alert(message);setStatus('Kindle 唯讀掃描完成：沒有完整可匯入的 MOBI 原文，書庫未修改。',false,20000);
  return {ok:true,readOnly:true,message};
 }
 const review=MarkeLabMobiBridge.reviewItems(library,prepared.eligible,U);
 if(!review.selectable){
  const message=summary+'\n\n這些書摘和筆記都已經在書庫裡，沒有新的內容需要匯入。';
  alert(message);setStatus('Kindle 掃描完成：沒有新內容，書庫未修改。',false,12000);
  return {ok:true,readOnly:true,message};
 }
 // One preview list replaces the old per-highlight confirm dialogs and the 80-item cap.
 const choice=await openKindleImportPreview({review,summary});
 if(!choice){setStatus('已取消匯入，書庫未修改。',false,10000);return {ok:true,readOnly:true,message:'使用者取消匯入'};}
 const verified=choice.books,allowNotes=choice.allowNotes;
 const plan=MarkeLabMobiBridge.plan(library,verified,U);
 if(!(plan.add+(allowNotes?plan.noteConflict:0))){
  setStatus('預檢結果沒有需要寫入的資料，書庫保持不變。',false,9000);
  return {ok:true,readOnly:true,message:'全部重複或受到衝突保護，未寫入'};
 }
 // Backup before mutation. A failure aborts the transaction at the application layer.
 if(!window.openKnotesBackups?.save)throw Error('寫入前備份功能無法使用，已中止寫入');
 const backed=await window.openKnotesBackups.save(JSON.stringify(makePayload()));
 if(!backed?.ok)throw Error('寫入前備份未確認成功，已中止');
 const snapshot=JSON.parse(JSON.stringify(library)),priorSelected=selected;
 try{
  const applied=MarkeLabMobiBridge.apply(library,verified,U,uid,{allowNotes});
  if(applied.added||applied.updated){
   if(!selected&&visibleBooks().length)selected=visibleBooks()[0].id;
   renderNav();renderContent();
   const saved=await save();
   if(!saved)throw Error('IndexedDB 未能確認保存，請保留寫入前的 JSON 備份');
  }
  const message=`Kindle 匯入完成：新增 ${applied.added} 條、更新 ${applied.updated} 則筆記、相同 ${applied.duplicate} 條，原文或筆記衝突已保留 ${applied.quoteConflict+applied.skippedConflicts} 條。`;
  setStatus(message,false,25000);kindleSyncDiagnostic(summary+'\n'+message);alert(message);
  return {ok:true,readOnly:false,message};
 }catch(error){library=snapshot;selected=priorSelected;renderNav();renderContent();throw error;}
}
async function importKindleSqliteFromFile(){
 if(kindleBusy)return;
 kindleBusy=true;
 try{
  if(!window.openKnotesKindle?.importSqliteFile)throw Error('無法開啟本機 KSDK，請確認書痕安裝完整');
  const found=await window.openKnotesKindle.importSqliteFile();
  if(found?.canceled){setLocalKindleDbResult('使用者取消選擇；書庫未修改');return;}
  await preflightKindleRc(found,'本機 KSDK 副本');
 }catch(error){const msg='本機 KSDK 預覽失敗：'+(error?.message||error);setStatus(msg,true,22000);alert(msg);}
 finally{kindleBusy=false;}
}
async function diagnoseMtpMobi(){
 if(kindleBusy)return;
 kindleBusy=true;
 try{
  if(!window.openKnotesKindle?.diagnoseMobi)throw Error('診斷功能未載入，請確認書痕安裝完整');
  kindleSyncDiagnostic('正在比對 Kindle MTP 原書與手動複製的 MOBI；本次完全唯讀…');
  const output=await window.openKnotesKindle.diagnoseMobi();
  if(output?.canceled){setStatus('已取消 MTP 一致性診斷，未修改書庫。',false,9000);return;}
  if(!output?.found)throw Error(output?.error||'無法掃描 Kindle');
  const message=String(output.diagnosticText||'診斷完成').slice(0,6500);
  kindleSyncDiagnostic(message);setLocalKindleDbResult(message);
  alert(message);
  if(confirm('是否將完整逐書／註記 ID／SHA-256 診斷結果另存為 JSON？\n不包含書摘原文與筆記文字。')){
   const saved=await window.openKnotesKindle.saveMobiReport();
   if(saved?.saved)alert('唯讀診斷報告已保存：\n'+saved.path);
  }
  setStatus('MTP 原書一致性診斷完成；未修改書庫。',false,15000);
 }catch(error){const message='MTP 診斷失敗：'+String(error?.message||error);setStatus(message,true,20000);alert(message);}
 finally{kindleBusy=false;}
}
async function scanConnectedKindle(){
 if(kindleBusy)return {ok:false,message:'Kindle 正在讀取中…'};
 kindleBusy=true;
 try{
  if(!window.openKnotesKindle?.scan)throw Error('未能載入 Kindle USB／MTP 讀取功能');
  kindleSyncDiagnostic('正在透過 Windows USB／MTP 唯讀檢查 Kindle…');
  const found=await window.openKnotesKindle.scan();
  return await preflightKindleRc(found,'已連接 Kindle USB／MTP');
 }catch(error){const msg='Kindle USB／MTP 掃描失敗：'+(error?.message||error)+'\n可使用本機 KSDK 備份路徑重新測試。';
  kindleSyncDiagnostic(msg);setStatus(msg,true,25000);alert(msg);return {ok:false,message:msg};
 }finally{kindleBusy=false;}
}
async function quickSyncKindle(){
 const btn=$('kindle-quick-sync');
 if(btn){btn.disabled=true;btn.classList.add('is-busy');}
 quickSyncToast('正在唯讀檢查 Kindle；取消人工核對就不會寫入書庫。');
 try{return await scanConnectedKindle();}
 finally{if(btn){btn.disabled=false;btn.classList.remove('is-busy');}}
}
// v0.13.6 — cover-first editorial templates + custom local photos.
let shareItem=null,shareData=null,shareTheme='poster-minimal',shareBusy=false,sharePreviousFocus=null,shareRequest=0;
let shareBackground=null,posterImageMode='cover',posterPan={x:0,y:0},posterTimer=null;
const activePosterImage=()=>posterImageMode==='cover'?shareItem?.book?.cover||null:posterImageMode==='upload'?shareBackground:null;
function resetPosterImagePosition(){posterPan={x:0,y:0};$('poster-zoom').value='1';$('poster-zoom-value').textContent='100%';}
const isPosterTheme=()=>MarkePoster.TEMPLATES.some(x=>x.id===shareTheme);
const allShareThemes=()=>[...MarkePoster.TEMPLATES,...OpenKnotesShareCard.THEMES];
function closeShare(){
  ++shareRequest;clearTimeout(posterTimer);$('share-overlay').hidden=true;shareItem=null;shareData=null;shareBackground=null;posterImageMode='cover';
  $('share-preview').classList.remove('poster-draggable');
  if(sharePreviousFocus?.isConnected)sharePreviousFocus.focus();
}
function renderShareThemeChoices(){
  const host=$('share-themes');host.replaceChildren();
  for(const theme of allShareThemes()){
    const btn=el('button','share-theme');btn.type='button';btn.dataset.theme=theme.id;
    btn.setAttribute('aria-pressed',String(theme.id===shareTheme));
    btn.setAttribute('aria-label',tr(theme.name)+'：'+tr(theme.description));
    const swatch=el('span','share-theme-swatch');swatch.style.background=theme.swatch;
    const line=el('span','share-theme-label');line.append(el('span','',tr(theme.name)),el('span','share-theme-check',theme.id===shareTheme?'✓':''));
    btn.append(swatch,line);btn.addEventListener('click',()=>selectShareTheme(theme.id));host.append(btn);
  }
  $('poster-editor-options').hidden=!isPosterTheme();
  const selectedImage=activePosterImage();
  $('share-preview').classList.toggle('poster-draggable',isPosterTheme()&&!!selectedImage);
  $('share-notes-control').hidden=!shareItem?.notes?.length;
  $('poster-zoom-control').hidden=!selectedImage;
  $('poster-drag-hint').hidden=!selectedImage;
  $('poster-image-mode').value=posterImageMode;
  $('poster-image-status').textContent=posterImageMode==='none'?'未使用圖片。':posterImageMode==='cover'?(selectedImage?'使用本書封面；可以拖曳、縮放。':'此書尚無封面，可改用自訂圖片。'):(selectedImage?'使用本次上傳的圖片，不會修改原封面。':'請選擇要使用的自訂圖片。');
  $('poster-clear-image').disabled=posterImageMode==='cover'&&!!selectedImage;
}
function posterOptions(){
  return {template:shareTheme,size:$('poster-size').value,
    fontSize:Number($('poster-font').value),lineHeight:Number($('poster-line').value),
    align:$('poster-align').value,text:$('poster-text').value,
    background:activePosterImage(),imageMode:posterImageMode,zoom:Number($('poster-zoom').value),panX:posterPan.x,panY:posterPan.y,
    showBook:$('poster-show-book').checked,showAuthor:$('poster-show-author').checked,
    showNotes:$('share-include-notes').checked,showQR:$('poster-show-qr').checked,
    url:$('poster-qr-url').value};
}
async function updateSharePreview(){
  if(!shareItem)return;
  const nextId=++shareRequest,{book:b,entry:e}=shareItem;
  shareBusy=true;$('share-notice').className='share-notice';$('share-notice').textContent='正在產生圖片…';
  $('share-save').disabled=true;$('share-copy').disabled=true;
  try{
    const withNotes=$('share-include-notes').checked&&Array.isArray(shareItem.notes)&&shareItem.notes.length>0;
    const input={...e,relatedNotes:withNotes?shareItem.notes:[]};
    const output=isPosterTheme()
      ? await MarkePoster.generate(b,input,posterOptions())
      : await OpenKnotesShareCard.generate(b,input,shareTheme);
    if(nextId!==shareRequest||!shareItem)return;
    shareData=output.dataUrl;$('share-preview').src=output.dataUrl;
    $('share-size').textContent=`PNG · ${output.width} × ${output.height}`;
    $('share-notice').textContent=output.truncated?'文字過長：預覽末尾已省略，建議縮短海報文字。':'圖片已在本機產生，沒有上傳雲端。';
    $('share-notice').className='share-notice'+(output.truncated?' warning':'');
    $('share-save').disabled=false;$('share-copy').disabled=false;
  }catch(ex){
    if(nextId!==shareRequest)return;
    shareData=null;$('share-preview').removeAttribute('src');
    $('share-notice').textContent='無法產生分享圖片：'+ex.message;
    $('share-notice').className='share-notice warning';
  }finally{if(nextId===shareRequest)shareBusy=false;}
}
function schedulePosterPreview(){clearTimeout(posterTimer);posterTimer=setTimeout(updateSharePreview,150);}
function selectShareTheme(theme){
  if(!allShareThemes().some(x=>x.id===theme))return;
  shareTheme=theme;
  try{localStorage.setItem('marke-share-theme',theme);}catch{}
  renderShareThemeChoices();updateSharePreview();
}
function showShare(b,e,relatedNotes=[]){
  shareItem={book:{title:b.title,author:b.author,cover:safeCover(b.cover)},
    entry:{type:e.type,text:e.text},notes:(Array.isArray(relatedNotes)?relatedNotes:[]).map(n=>n.text)};
  $('share-include-notes').checked=false;$('share-notes-control').hidden=!shareItem.notes.length;
  $('poster-text').value=String(e.text||'').slice(0,15000);
  shareBackground=null;posterImageMode='cover';resetPosterImagePosition();$('poster-show-qr').checked=false;
  $('poster-qr-field').hidden=true;$('poster-qr-url').value='';
  shareData=null;sharePreviousFocus=document.activeElement;
  $('share-preview').removeAttribute('src');$('share-overlay').hidden=false;
  renderShareThemeChoices();updateSharePreview();$('share-close').focus();
}
function shareName(){return `Marke_${OpenKnotesShareCard.safeFileName(shareItem?.book?.title||'書摘')}_${new Date().toISOString().slice(0,10)}.png`;}
async function shareSave(){
  if(!shareData)return;
  try{
    if(window.openKnotesShare?.savePNG){
      const result=await window.openKnotesShare.savePNG(shareData,shareName());
      if(!result?.canceled){$('share-notice').className='share-notice';$('share-notice').textContent='PNG 已儲存，可分享到其他平台。';}
    }else{
      const a=el('a');a.href=shareData;a.download=shareName();document.body.append(a);a.click();a.remove();
      $('share-notice').textContent='PNG 已送交瀏覽器下載。';
    }
  }catch(err){$('share-notice').className='share-notice warning';$('share-notice').textContent='儲存失敗：'+err.message;}
}
async function shareCopy(){
  if(!shareData)return;
  try{
    if(window.openKnotesShare?.copyPNG)await window.openKnotesShare.copyPNG(shareData);
    else if(navigator.clipboard&&window.ClipboardItem){
      const bytes=await fetch(shareData).then(x=>x.blob());await navigator.clipboard.write([new ClipboardItem({'image/png':bytes})]);
    }else throw Error('請在 Windows 桌面版使用複製功能，或按「儲存 PNG」');
    $('share-notice').className='share-notice';$('share-notice').textContent='圖片已複製！可 Ctrl + V 貼上。';
  }catch(err){$('share-notice').className='share-notice warning';$('share-notice').textContent='複製失敗：'+err.message;}
}
async function choosePosterBackground(){
  try{
    let dataUrl;
    if(window.openKnotesPoster?.chooseImage){
      const result=await window.openKnotesPoster.chooseImage();if(result?.canceled)return;dataUrl=result?.dataUrl;
    }else{$('poster-image-file').click();return;}
    await setPosterBackground(dataUrl);
  }catch(e){$('share-notice').className='share-notice warning';$('share-notice').textContent='背景圖片載入失敗：'+e.message;}
}
async function setPosterBackground(dataUrl){
  if(!MarkeImageEditor.safeImageDataUrl(dataUrl))throw Error('圖片大小或格式不符');
  await MarkeImageEditor.decode(dataUrl); // Verify before replacing existing background.
  shareBackground=dataUrl;posterImageMode='upload';resetPosterImagePosition();renderShareThemeChoices();schedulePosterPreview();
}
$('poster-pick-image').addEventListener('click',choosePosterBackground);
$('poster-image-file').addEventListener('change',async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  try{await setPosterBackground(await MarkeImageEditor.readFile(file));}
  catch(err){$('share-notice').className='share-notice warning';$('share-notice').textContent='背景圖片載入失敗：'+err.message;}
});
$('poster-clear-image').addEventListener('click',()=>{posterImageMode='cover';resetPosterImagePosition();renderShareThemeChoices();updateSharePreview();});
$('poster-reset-image').addEventListener('click',()=>{resetPosterImagePosition();updateSharePreview();});
$('poster-image-mode').addEventListener('change',()=>{posterImageMode=$('poster-image-mode').value;resetPosterImagePosition();renderShareThemeChoices();updateSharePreview();});
for(const id of ['poster-size','poster-text','poster-font','poster-line','poster-align','poster-zoom','poster-show-book','poster-show-author','poster-qr-url']){
  $(id).addEventListener('input',()=>{
    $('poster-font-value').textContent=$('poster-font').value+' px';
    $('poster-line-value').textContent=$('poster-line').value;
    $('poster-zoom-value').textContent=Math.round(Number($('poster-zoom').value)*100)+'%';
    schedulePosterPreview();
  });
}
$('poster-show-qr').addEventListener('change',()=>{$('poster-qr-field').hidden=!$('poster-show-qr').checked;updateSharePreview();});
const shareDrag={pointerId:null,x:0,y:0,panX:0,panY:0};
$('share-preview').addEventListener('pointerdown',e=>{
  if(!isPosterTheme()||!activePosterImage()||e.button!==0)return;
  shareDrag.pointerId=e.pointerId;shareDrag.x=e.clientX;shareDrag.y=e.clientY;
  shareDrag.panX=posterPan.x;shareDrag.panY=posterPan.y;
  $('share-preview').setPointerCapture(e.pointerId);
});
$('share-preview').addEventListener('pointermove',e=>{
  if(shareDrag.pointerId!==e.pointerId)return;
  const rect=$('share-preview').getBoundingClientRect();
  posterPan.x=Math.max(-1,Math.min(1,shareDrag.panX+(e.clientX-shareDrag.x)*2/rect.width));
  posterPan.y=Math.max(-1,Math.min(1,shareDrag.panY+(e.clientY-shareDrag.y)*2/rect.height));
  schedulePosterPreview();
});
for(const n of ['pointerup','pointercancel','lostpointercapture'])$('share-preview').addEventListener(n,()=>{shareDrag.pointerId=null;});
$('share-preview').addEventListener('wheel',e=>{
  if(!isPosterTheme()||!activePosterImage())return;e.preventDefault();
  const next=Math.max(1,Math.min(4,Number($('poster-zoom').value)+(e.deltaY<0?.1:-.1)));
  $('poster-zoom').value=String(next);$('poster-zoom-value').textContent=Math.round(next*100)+'%';schedulePosterPreview();
},{passive:false});
$('share-close').addEventListener('click',closeShare);
$('share-cancel').addEventListener('click',closeShare);
$('share-include-notes').addEventListener('change',updateSharePreview);
$('share-save').addEventListener('click',shareSave);
$('share-copy').addEventListener('click',shareCopy);
$('share-overlay').addEventListener('click',e=>{if(e.target===$('share-overlay'))closeShare();});
document.addEventListener('keydown',e=>{
  if($('share-overlay').hidden)return;
  if(e.key==='Escape'){e.preventDefault();closeShare();}
  if(e.key==='Tab'){
    const allowed=[...$('share-overlay').querySelectorAll('button:not([disabled]),input:not([disabled]):not([hidden]),select:not([disabled]),textarea:not([disabled])')].filter(x=>x.getClientRects().length>0);
    if(!allowed.length)return;
    const first=allowed[0],last=allowed.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
});
try {const saved=localStorage.getItem('marke-share-theme')||localStorage.getItem('open-knotes-share-theme');
  if(allShareThemes().some(x=>x.id===saved))shareTheme=saved;
}catch{}

$('kindle-covers').addEventListener('click',async()=>{
  if(coverBusy)return;
  const found=await window.openKnotesKindle?.scan?.();
  if(!found?.found){setStatus('找不到 Kindle。請連接閱讀器並確認可以看到 My Clippings.txt。',true);return;}
  await autoFillCovers(found.drive,false);
});
$('kindle-scan').addEventListener('click',()=>quickSyncKindle());
$('kindle-quick-sync').addEventListener('click',quickSyncKindle);
$('kindle-import-sqlite').addEventListener('click',importKindleSqliteFromFile);
$('lab-import-reviewed').addEventListener('click',importReviewedLabDb);
syncAmazonRegionLabels();
$('open-amazon-notebook').addEventListener('click',()=>window.markeLabIntegration.openAmazonNotebook(amazonRegion()).catch(e=>setStatus('無法開啟 Notebook：'+e.message,true)));
$('import-amazon-notebook').addEventListener('click',()=>$('notebook-files').click());
// RC1 explicitly disables the legacy background scanner to prevent writes on plug-in.
$('kindle-auto').checked=false;
$('kindle-auto').disabled=true;
$('import-files').addEventListener('change',async function(){try{await doImport(this.files);}finally{this.value='';}});
$('notebook-files').addEventListener('change',async function(){try{await doImport(this.files,{notebookOnly:true});}finally{this.value='';}});
$('backup').addEventListener('click',backup);
$('open-backups').addEventListener('click',async()=>{
 try{if(!window.openKnotesBackups?.openFolder)throw Error('請使用 Windows 桌面版');await window.openKnotesBackups.openFolder();}
 catch(e){setStatus('無法開啟備份資料夾：'+e.message,true);}
});
document.addEventListener('pointerdown',ev=>{
  for(const root of document.querySelectorAll('.book-menu-root')){
   if(root.contains(ev.target))continue;
   const menu=root.querySelector('.book-action-menu'),toggle=root.querySelector('.book-menu-toggle');
   if(menu)menu.hidden=true;if(toggle)toggle.setAttribute('aria-expanded','false');
  }
});
document.addEventListener('keydown',ev=>{
 if(ev.key!=='Escape')return;
 let wasOpen=false;
 for(const root of document.querySelectorAll('.book-menu-root')){
   const menu=root.querySelector('.book-action-menu'),toggle=root.querySelector('.book-menu-toggle');
   if(menu&&!menu.hidden){menu.hidden=true;wasOpen=true;if(toggle){toggle.setAttribute('aria-expanded','false');toggle.focus();}}
 }
 if(wasOpen)ev.preventDefault();
});
document.querySelectorAll('.rail-btn[data-section]').forEach(btn=>btn.addEventListener('click',()=>switchSection(btn.dataset.section)));
$('avatar-trigger').addEventListener('click',()=>{switchSection('settings');sectionSelected='account';renderSectionNav();renderSectionContent();});
$('open-import-settings').addEventListener('click',()=>{switchSection('settings');sectionSelected='import';renderSectionNav();renderSectionContent();});
document.addEventListener('marke:avatar-updated',()=>{if(activeSection==='settings'&&sectionSelected==='account')renderSettingsInto();});
document.addEventListener('marke:profile-updated',()=>{if(activeSection==='settings'&&sectionSelected==='account')renderSettingsInto();});
applyPreferences();
$('section-search').addEventListener('input',e=>{sectionQuery=e.target.value;renderSectionNav();});
$('section-add').addEventListener('click',createCollection);
$('book-search').addEventListener('input',e=>{bookSearch=e.target.value;renderNav();});
$('category-filter').addEventListener('change',e=>{categoryFilter=e.target.value;renderNav();});
$('shelf-sort').value=shelfSortMode;
$('shelf-sort').addEventListener('change',e=>{
 const next=e.target.value;
 if(!U.SHELF_SORT_MODES.includes(next))return;
 shelfSortMode=next;
 try{localStorage.setItem(SHELF_SORT_STORAGE_KEY,next);}catch{}
 renderNav();
});
(async()=>{
 try{
   db=await openDb();const stored=await dbGet();library=Array.isArray(stored)?stored:[];workspace=Sections.normalizeWorkspace(await dbGetWorkspace());
   persistence=true;selected=visibleBooks()[0]?.id||null;
   if(window.openKnotesNotion?.status){try{notionState=await window.openKnotesNotion.status();if(notionState.enabled)scheduleNotionExport(4000);}catch{}}
   if(window.markeCloud?.status){try{cloudState=await window.markeCloud.status();}catch(e){cloudMessage='無法取得雲端連接狀態：'+e.message;}}
   setStatus(window.MarkeI18n.savedBooks(library.length,totalEntries(),false));
 }catch(e){setStatus('無法啟用本機儲存，請使用 JSON 備份：'+e.message,true);}
 renderNav();renderContent();
})();
