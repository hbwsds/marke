'use strict';
// Pure, dependency-free helpers shared by the desktop cloud service and tests.
const crypto=require('node:crypto');
const LIMIT=40*1024*1024;
const NAME_PATTERN=/^marke-cloud-\d{8}-\d{6}-[a-f0-9]{16}\.json$/;
const GOOGLE_CLIENT=/^[0-9]{5,40}-[a-z0-9-]{10,100}\.apps\.googleusercontent\.com$/i;
const MICROSOFT_CLIENT=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function assertProvider(provider){if(!['google','onedrive'].includes(provider))throw Error('未知的雲端服務');return provider;}
function validateClientId(provider,id){
 assertProvider(provider);
 const input=String(id||'').trim();
 const regex=provider==='google'?GOOGLE_CLIENT:MICROSOFT_CLIENT;
 if(!regex.test(input))throw Error(provider==='google'?'Google Client ID 格式不正確（應以 .apps.googleusercontent.com 結尾）':'OneDrive Client ID 必須是應用程式識別碼 UUID');
 return input;
}
function snapshotName(now=new Date(),rng=crypto.randomBytes){
 const iso=now.toISOString();
 return `marke-cloud-${iso.slice(0,10).replaceAll('-','')}-${iso.slice(11,19).replaceAll(':','')}-${rng(8).toString('hex')}.json`;
}
function isSnapshotName(name){return NAME_PATTERN.test(String(name||''));}
function validateBackupText(raw,{allowEmpty=false}={}){
 if(typeof raw!=='string')throw Error('備份必須是 JSON 文字');
 const size=Buffer.byteLength(raw,'utf8');
 if(!size||size>LIMIT)throw Error('雲端備份超過 40 MB 限制');
 let parsed;try{parsed=JSON.parse(raw);}catch{throw Error('備份 JSON 格式不正確');}
 if(!parsed||typeof parsed!=='object'||!Array.isArray(parsed.books)||parsed.books.length>10000||(!allowEmpty&&!parsed.books.length))throw Error('找不到有效的書籍清單');
 let entries=0;
 for(const book of parsed.books){
  if(!book||typeof book.title!=='string'||!book.title.trim()||!Array.isArray(book.entries)||book.entries.length>100000)throw Error('備份中的書籍格式不正確');
  entries+=book.entries.length;
  if(entries>350000)throw Error('備份包含過多記錄');
  for(const item of book.entries){if(!item||typeof item.text!=='string')throw Error('備份中的書摘或筆記格式不正確');}
 }
 return {size,books:parsed.books.length,entries,exportedAt:typeof parsed.exported_at==='string'?parsed.exported_at:''};
}
function validateFileId(provider,id){
 assertProvider(provider);
 const str=String(id||'');
 if(provider==='google'&&!/^[a-zA-Z0-9_-]{8,180}$/.test(str))throw Error('Google Drive 備份 ID 無效');
 if(provider==='onedrive'&&!/^[a-zA-Z0-9_!.-]{4,180}$/.test(str))throw Error('OneDrive 備份 ID 無效');
 return str;
}
module.exports={LIMIT,assertProvider,validateClientId,snapshotName,isSnapshotName,validateBackupText,validateFileId};
