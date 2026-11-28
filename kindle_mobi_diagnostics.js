'use strict';
// RC3: read-only diagnostic. Never expose quotation or note bodies in a report.
// The same in-memory KSDK annotation groups are compared with both MOBI sets.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {getMobi,matchMobiRecord,extractMobiHighlight}=require('./kindle_sqlite');
const MAX=24*1024*1024;
const fingerprint=x=>crypto.createHash('sha256').update(x).digest('hex');
const safeText=x=>String(x||'').slice(0,220);
function inspectFile(filename){
 const info={name:path.basename(filename),bytes:0,sha256:'',valid:false,title:'',author:'',asin:'',reason:''};
 try{
  const stat=fs.statSync(filename);
  if(!stat.isFile()||stat.size<100||stat.size>MAX){info.reason='檔案大小不合法（100 B 至 24 MiB）';return {info,book:null};}
  const bytes=fs.readFileSync(filename);
  info.bytes=bytes.length;info.sha256=fingerprint(bytes);
  if(bytes.toString('ascii',60,68)!=='BOOKMOBI'){info.reason='BOOKMOBI 標頭缺失／非 MOBI';return {info,book:null};}
  const book=getMobi(filename);
  if(!book){info.reason='MOBI 結構／UTF-8／正文記錄未通過驗證';return {info,book:null};}
  info.valid=true;info.title=safeText(book.title);info.author=safeText(book.author);info.asin=safeText(book.asin);
  return {info,book};
 }catch(e){info.reason='MOBI 解析失敗：'+safeText(e?.message||e);return {info,book:null};}
}
function diagnoseSource(groups,files){
 const inspected=(files||[]).slice(0,12).map(inspectFile);
 const books=[];
 for(const group of groups){
  const hs=(group.records||[]).filter(r=>r.type==='highlight');
  const matches=inspected.filter(x=>x.book&&matchMobiRecord(x.book,group));
  // Mirror the production parser's first-matching-book choice. Do not mix editions.
  const chosen=matches[0];
  const entries=hs.map(r=>{
   let status='ok',text='',reason='';
   if(!chosen){status='no_matching_mobi';reason='沒有通過書籍識別碼配對的 MOBI';}
   else if(!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.end)||r.start<0||r.end<=r.start||r.end>chosen.book.bytes.length||r.end-r.start>35000){
    status='position_out_of_range';reason='註記起訖位置不在 MOBI 正文範圍';
   }else{
    text=extractMobiHighlight(chosen.book,r.start,r.end);
    if(!text){status='text_unrecoverable';reason='位置有效但文字為空／含無效編碼';}
   }
   const key=[group.asin||group.guid||'',r.id||`${r.start}-${r.end}`].join('|');
   return {key,id:safeText(r.id),start:r.start,end:r.end,status,reason,quoteSha256:text?fingerprint(Buffer.from(text,'utf8')):''};
  });
  books.push({asin:safeText(group.asin),guid:safeText(group.guid),title:chosen?.info.title||'',author:chosen?.info.author||'',source:chosen?.info.name||'',
   sourceSha256:chosen?.info.sha256||'',matchingFileCount:matches.length,highlights:hs.length,
   recovered:entries.filter(e=>e.status==='ok').length,entries});
 }
 return {files:inspected.map(x=>x.info),books,
  totalHighlights:books.reduce((n,b)=>n+b.highlights,0),totalRecovered:books.reduce((n,b)=>n+b.recovered,0)};
}
function compareSources(mtp,manual){
 const byKey=report=>new Map(report.books.flatMap(b=>b.entries.map(e=>[e.key,e])));
 const a=byKey(mtp),b=byKey(manual);
 const manualOnly=[],mtpOnly=[],textMismatch=[];
 for(const [id,manualEntry] of b){
  const automatic=a.get(id);
  if(manualEntry.status==='ok'&&automatic?.status!=='ok')manualOnly.push({id,automatic:automatic?.status||'missing',manual:'ok'});
  else if(manualEntry.status==='ok'&&automatic?.status==='ok'&&manualEntry.quoteSha256!==automatic.quoteSha256)
   textMismatch.push({id,automatic:automatic.quoteSha256,manual:manualEntry.quoteSha256});
 }
 for(const [id,automatic] of a){
  if(automatic.status==='ok'&&b.get(id)?.status!=='ok')mtpOnly.push({id,automatic:'ok',manual:b.get(id)?.status||'missing'});
 }
 const fileParity=[];
 for(const m of manual.files){
  // Prefer unique ASIN match; fall back to exact name only if no ASIN is available.
  const matches=mtp.files.filter(a=>m.asin&&a.asin&&m.asin.toLowerCase()===a.asin.toLowerCase());
  const candidates=matches.length?matches:mtp.files.filter(a=>a.name.toLowerCase()===m.name.toLowerCase());
  fileParity.push({manual:m.name,automatic:candidates.map(x=>x.name),
   sameBytes:candidates.length===1&&!!m.sha256&&candidates[0].sha256===m.sha256,
   hashes:candidates.map(x=>({name:x.name,sha256:x.sha256})),manualSha256:m.sha256,
   ambiguity:candidates.length!==1});
 }
 return {mtpRecovered:mtp.totalRecovered,manualRecovered:manual.totalRecovered,
  missingInMtp:manualOnly,onlyInMtp:mtpOnly,textMismatch,fileParity,
  identicalRecovered:manualOnly.length===0&&mtpOnly.length===0&&textMismatch.length===0};
}
function createReport(groups,mtpFiles,manualFiles,dbFingerprint){
 const mtp=diagnoseSource(groups,mtpFiles),manual=diagnoseSource(groups,manualFiles);
 const compare=compareSources(mtp,manual);
 return {schema:'marke-mtp-mobi-diagnostic-v1',version:'0.18.0-rc.3.1',createdAt:new Date().toISOString(),
  privacy:'不含書摘原文與筆記內容；包含本機 MOBI 檔名、書籍識別碼、註記 ID、位置及 SHA-256。',
  sameKsdkDatabase:true,ksdkSha256:dbFingerprint,mtp,manual,compare};
}
function summarize(report){
 const c=report.compare;const lines=[
  'Marke RC3.1｜MTP 與手動 MOBI 一致性診斷（同一份 Kindle KSDK）',
  `MTP 恢復：${c.mtpRecovered} 條；手動原書恢復：${c.manualRecovered} 條`,
  `僅手動成功：${c.missingInMtp.length} 條；僅 MTP 成功：${c.onlyInMtp.length} 條；同 ID 引文內容不同：${c.textMismatch.length} 條`,
  '每書恢復數（MTP／手動）：'];
 for(const m of report.manual.books){
  const a=report.mtp.books.find(x=>x.asin===m.asin&&x.guid===m.guid);
  if(m.highlights)lines.push(`・${m.title||a?.title||m.asin||m.guid||'未識別'}：${a?.recovered??0}／${m.recovered}（畫線 ${m.highlights}）`);
 }
 lines.push('來源 MOBI 指紋比對：');
 for(const item of c.fileParity){lines.push(`・${item.manual} → ${item.automatic.join('、')||'未找到'}；${item.ambiguity?'來源無法唯一配對':item.sameBytes?'SHA-256 完全一致':'SHA-256 不同'}`);}
 for(const file of [...report.mtp.files,...report.manual.files])if(!file.valid)lines.push(`・${file.name}：MOBI 不可用（${file.reason}）`);
 if(c.missingInMtp.length)lines.push('僅手動成功的註記 ID：'+c.missingInMtp.slice(0,20).map(x=>x.id).join('；'));
 if(c.textMismatch.length)lines.push('警告：存在同 ID 但原文不同的記錄，請勿直接寫入。');
 lines.push('診斷只讀取 Kindle 和本機原書；不寫入或刪除任何 Marke／Kindle 資料。');
 return lines.join('\n');
}
module.exports={inspectFile,diagnoseSource,compareSources,createReport,summarize};
