'use strict';
// Materialize the Windows Shell PowerShell script outside Electron ASAR.
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {readAnnotations,annotationBooks,getMobi,matchMobiRecord}=require('./kindle_sqlite');
const {parseStatus}=require('./kindle_mtp');
const {createHash}=require('node:crypto');
const {createReport,summarize}=require('./kindle_mobi_diagnostics');
const run=promisify(execFile);
async function parseKindleSqliteFile(dbPath,bookFiles=[],{parser=readAnnotations,converter=annotationBooks,drive='SQLite:本機匯入',device='',mobiCopied=0,mtpDetails=null}={}){
 const stat=await fs.stat(dbPath);
 if(!stat.isFile()||stat.size<100||stat.size>50*1024*1024)throw Error('Kindle 註記資料庫大小異常');
 const header=await fs.open(dbPath,'r');
 try{const b=Buffer.alloc(16);await header.read(b,0,16,0);if(b.toString('ascii')!=='SQLite format 3\0')throw Error('不是有效的 SQLite 資料庫');}
 finally{await header.close();}
 const fingerprint=createHash('sha256').update(await fs.readFile(dbPath)).digest('hex').slice(0,24);
 const groups=parser(dbPath);
 const books=converter(groups,bookFiles);
 const totals=books.reduce((a,b)=>({highlights:a.highlights+b.totals.highlights,notes:a.notes+b.totals.notes,
  recoveredHighlights:a.recoveredHighlights+b.totals.recoveredHighlights,
  linkedNotes:a.linkedNotes+(b.totals.linkedNotes||0),unlinkedNotes:a.unlinkedNotes+(b.totals.unlinkedNotes||0)}),
  {highlights:0,notes:0,recoveredHighlights:0,linkedNotes:0,unlinkedNotes:0});
 return {found:true,format:'kindle-sqlite',drive,size:stat.size,modified:stat.mtimeMs,fingerprint,books,
  totals:{books:books.length,...totals},mobiCopied,device,mtpDetails};
}
const describe={
 no_device:'Windows 沒有找到 Kindle 可攜式裝置；請確認 USB 已連接、Kindle 已解鎖。',
 file_missing:'已識別 Kindle，但找不到 system/ksdk/.annotations 內的註記資料庫。',
 shell_error:'Windows 無法列出 Kindle MTP 內容；請先從檔案總管打開 Kindle 的 Internal Storage。',
 storage_missing:'已偵測 Kindle，但 Windows Shell 無法進入 Internal Storage。',
 copy_error:'Windows 找到 Kindle 註記資料庫，但 MTP 複製失敗，請保持裝置解鎖並重試。',
 unexpected:'Kindle 註記資料庫掃描失敗。'
};
// ---------------------------------------------------------------------------
// Only the books that carry highlights are copied from the Kindle.
//   pass 1 (-Mode list): copy the annotation database and list every MOBI/PRC/AZW3
//   pass 2 (-Mode copy): copy just the books needed, in small batches
// A small index in the app's data folder remembers, per Kindle file (path, size,
// date), which book it is and keeps a copy of books that have highlights. Later
// scans therefore copy only books that are new or changed on the Kindle.
// ---------------------------------------------------------------------------
const BOOK_FILE=/\.(?:mobi|prc|azw3)$/i;
const CACHE_VERSION=1;
const asciiKey=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const isFile=async f=>!!(await fs.stat(f).catch(()=>null))?.isFile();
function readListing(text){
 let list;try{list=JSON.parse(String(text||'').replace(/^\uFEFF/,''));}catch{return [];}
 if(!Array.isArray(list))return [];
 const out=[],seen=new Set();
 for(const x of list.slice(0,5000)){
  const rel=typeof x?.rel==='string'?x.rel:'';
  if(!rel||rel.length>600||seen.has(rel)||!BOOK_FILE.test(rel)||rel.includes('\\')||rel.split('/').some(p=>!p||p==='.'||p==='..'))continue;
  seen.add(rel);
  out.push({rel,name:rel.split('/').pop(),
   size:Number.isSafeInteger(x.size)&&x.size>0?x.size:0,
   modified:typeof x.modified==='string'&&x.modified.length<=40?x.modified:''});
 }
 return out;
}
async function loadBookCache(cacheDir){
 if(cacheDir){
  try{
   const c=JSON.parse(await fs.readFile(path.join(cacheDir,'index.json'),'utf8'));
   if(c?.version===CACHE_VERSION&&c.files&&typeof c.files==='object'&&!Array.isArray(c.files))return c;
  }catch{}
 }
 return {version:CACHE_VERSION,files:{}};
}
async function saveBookCache(cacheDir,cache){
 if(!cacheDir)return;
 await fs.mkdir(cacheDir,{recursive:true});
 const tmp=path.join(cacheDir,`index.json.${process.pid}.tmp`);
 await fs.writeFile(tmp,JSON.stringify(cache),'utf8');
 await fs.rename(tmp,path.join(cacheDir,'index.json'));
}
// A remembered file is reused only if the Kindle still reports the same size and date.
function sameFile(entry,item){
 if(!entry||typeof entry!=='object')return false;
 if(item.size>0&&entry.size!==item.size)return false;
 if(item.modified&&entry.modified!==item.modified)return false;
 return true;
}
// Highlighted books that may be sideloaded. Store books (guid "CR!…") are KFX and never in documents as MOBI/AZW3.
function sideloadTargets(groups){
 return (Array.isArray(groups)?groups:[]).filter(g=>Array.isArray(g?.records)&&g.records.some(r=>r?.type==='highlight')&&!/^cr!/i.test(String(g.guid||'')));
}
async function scanKindleSqliteMtp({exec=run,tmpRoot=os.tmpdir(),forceWindows=false,parser=readAnnotations,converter=annotationBooks,
 diagnosticReferenceFiles=null,cacheDir=null,readBook=getMobi,batchSize=20,timeBudgetMs=8*60*1000,now=Date.now}={}){
 if(process.platform!=='win32'&&!forceWindows)return {found:false,mtpStatus:'unsupported',error:'新版 Kindle MTP 同步目前僅支援 Windows'};
 let temp;
 try{temp=await fs.mkdtemp(path.join(tmpRoot,'marke-kindle-sqlite-'));}
 catch{return {found:false,mtpStatus:'temp_error',error:'無法建立 Kindle 暫存資料夾'};}
 try{
  const content=await fs.readFile(path.join(__dirname,'kindle_sqlite_mtp_read.ps1'),'utf8');
  const script=path.join(temp,'read-sqlite.ps1');
  await fs.writeFile(script,'\uFEFF'+content,'utf8');
  const runScript=async(extra,timeout)=>{
   const {stdout}=await exec('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-STA','-ExecutionPolicy','Bypass','-File',script,...extra,temp],
    {windowsHide:true,timeout,maxBuffer:256*1024});
   return parseStatus(stdout);
  };
  const listed=await runScript([],260000);
  if(listed.status!=='listed')return {found:false,mtpStatus:listed.status,error:(describe[listed.status]||describe.unexpected)+(listed.detail?`（${String(listed.detail).slice(0,180)}）`:'')};
  const database=path.join(temp,'ksdk_annotation_v1.db');
  const device=String(listed.device||'Kindle').slice(0,100);
  const listing=readListing(await fs.readFile(path.join(temp,'books.json'),'utf8').catch(()=>'[]'));
  const targets=sideloadTargets(parser(database));
  const matchTargets=book=>targets.reduce((hits,g,i)=>(matchMobiRecord(book,g)?[...hits,i]:hits),[]);
  const cache=await loadBookCache(cacheDir);
  const keyOf=item=>`${device}|${item.rel}`;
  const ready=new Map(),resolved=new Set();
  const stats={found:listing.length,annotated:targets.length,reused:0,copied:0,checked:0,failed:0,tooLarge:0,unknownSize:0,pending:0};
  const known=[],unknown=[];
  for(const item of listing){
   const entry=cache.files[keyOf(item)];
   if(!sameFile(entry,item)){unknown.push(item);continue;}
   const hits=matchTargets({asin:entry.asin||'',title:entry.title||''});
   if(!hits.length)continue;// already identified as a book without highlights
   const cached=cacheDir&&entry.cached?path.join(cacheDir,entry.cached):'';
   if(cached&&await isFile(cached)){ready.set(item.rel,cached);hits.forEach(i=>resolved.add(i));stats.reused++;}
   else known.push(item);
  }
  // Unknown files: probable matches first (Kindle IDs for sideloaded books start with the
  // file's title), then the newest. Stop as soon as every highlighted book is found.
  const hints=targets.map(g=>asciiKey(String(g.guid||'').split(':')[0])).filter(h=>h.length>7);
  const likely=item=>hints.some(h=>asciiKey(item.name).includes(h))?1:0;
  unknown.sort((a,b)=>likely(b)-likely(a)||b.modified.localeCompare(a.modified)||a.rel.localeCompare(b.rel));
  const likelyUnknown=new Set(unknown.filter(likely));
  const count=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Math.min(Number(v),10000):0;
  const deadline=now()+timeBudgetMs;
  let queue=[...known,...unknown],pass=0;
  while(queue.length){
   const missing=targets.some((_,i)=>!resolved.has(i));
   const mustCopy=queue.filter(x=>known.includes(x));
   if(!missing&&!mustCopy.length)break;
   if(now()>deadline)break;
   // First pass: books we already know plus probable matches; then the rest in small batches.
   const first=queue.filter(x=>known.includes(x)||likelyUnknown.has(x));
   const batch=(!missing?mustCopy:first.length?first:queue).slice(0,batchSize);
   queue=queue.filter(x=>!batch.includes(x));
   const listFile=path.join(temp,`copy-${pass++}.json`),bookDir=path.join(temp,'books');
   await fs.rm(bookDir,{recursive:true,force:true});
   await fs.writeFile(listFile,JSON.stringify(batch.map(x=>x.rel)),'utf8');
   const status=await runScript(['-Mode','copy','-CopyList',listFile],Math.min(60000+batch.length*15000,15*60000));
   if(status.status!=='copied'){stats.failed+=batch.length;break;}
   stats.tooLarge+=count(status.mobiTooLarge);stats.unknownSize+=count(status.mobiUnknownSize);
   const ok=new Set(Array.isArray(status.mobiCopiedNames)?status.mobiCopiedNames.filter(n=>typeof n==='string'):[]);
   for(let i=0;i<batch.length;i++){
    const item=batch[i],file=path.join(bookDir,String(i),item.name);
    const stat=ok.has(item.rel)?await fs.stat(file).catch(()=>null):null;
    // Do not parse any partial file that CopyHere failed to finish.
    if(!stat?.isFile()||stat.size<100||stat.size>24*1024*1024){stats.failed++;continue;}
    stats.checked++;
    let book=null;try{book=readBook(file);}catch{}
    const old=cache.files[keyOf(item)];
    const entry={size:item.size,modified:item.modified,asin:String(book?.asin||''),title:String(book?.title||''),cached:''};
    const hits=book?matchTargets(book):[];
    if(hits.length){
     let keep=file;
     if(cacheDir){
      await fs.mkdir(cacheDir,{recursive:true});
      entry.cached=createHash('sha256').update(`${keyOf(item)}|${item.size}|${item.modified}`).digest('hex').slice(0,24)+path.extname(item.name).toLowerCase();
      keep=path.join(cacheDir,entry.cached);
      await fs.copyFile(file,keep);
     }
     ready.set(item.rel,keep);hits.forEach(h=>resolved.add(h));stats.copied++;
    }
    if(old?.cached&&old.cached!==entry.cached&&cacheDir)await fs.rm(path.join(cacheDir,old.cached),{force:true}).catch(()=>{});
    cache.files[keyOf(item)]=entry;
   }
  }
  if(targets.some((_,i)=>!resolved.has(i)))stats.pending=queue.filter(x=>unknown.includes(x)).length;
  // Forget books that are no longer on this Kindle, together with their copies.
  if(cacheDir){
   const present=new Set(listing.map(keyOf));
   for(const [key,entry] of Object.entries(cache.files)){
    if(!key.startsWith(device+'|')||present.has(key))continue;
    if(entry?.cached)await fs.rm(path.join(cacheDir,path.basename(entry.cached)),{force:true}).catch(()=>{});
    delete cache.files[key];
   }
   await saveBookCache(cacheDir,cache);
  }
  const bookFiles=[...ready.values()];
  const mtpDetails={...stats,ready:bookFiles.length,unresolved:targets.length-resolved.size};
  const output=await parseKindleSqliteFile(database,bookFiles,{parser,converter,
   drive:'MTP:'+device,mobiCopied:bookFiles.length,mtpDetails});
  if(Array.isArray(diagnosticReferenceFiles)){
   // Exactly the same MTP-copied KSDK database is used for both MOBI sets.
   // Never compare annotations taken at different times.
   const groups=parser(database);
   const dbHash=createHash('sha256').update(await fs.readFile(database)).digest('hex');
   const report=createReport(groups,bookFiles,diagnosticReferenceFiles,dbHash);
   output.diagnosticReport=report;
   output.diagnosticText=summarize(report);
  }
  return output;
 }catch(e){
  const timed=e?.killed||e?.code==='ETIMEDOUT';
  const detail=String(e?.stderr||e?.message||'').slice(0,200).replace(/\s+/g,' ');
  return {found:false,mtpStatus:timed?'copy_timeout':'parse_error',error:timed?'Windows 讀取 Kindle 逾時；請保持 Kindle 解鎖。':'Kindle 資料庫讀取失敗：'+detail};
 }finally{await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});}
}
module.exports={scanKindleSqliteMtp,parseKindleSqliteFile,readListing,sideloadTargets};
