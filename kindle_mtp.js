'use strict';
// Windows Kindle MTP clipping reader. This bridge NEVER writes to the device.
// MTP is a Windows Shell namespace, not a filesystem drive.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const run = promisify(execFile);
const MAX_BYTES=35*1024*1024;
function decodeClippings(data){
 if(data.length>=2&&data[0]===255&&data[1]===254)return data.subarray(2).toString('utf16le').replace(/^\uFEFF/,'');
 if(data.length>=2&&data[0]===254&&data[1]===255){const buf=Buffer.from(data.subarray(2));for(let i=0;i+1<buf.length;i+=2){const b=buf[i];buf[i]=buf[i+1];buf[i+1]=b;}return buf.toString('utf16le').replace(/^\uFEFF/,'');}
 return data.toString('utf8').replace(/^\uFEFF/,'');
}
const descriptions={
 no_device:'未從 Windows 可攜式裝置清單找到 Kindle。請解鎖 Kindle，確保檔案總管可開啟其內部儲存空間。',
 file_missing:'Windows 已識別 Kindle（MTP），但找不到 My Clippings.txt。請在檔案總管確認該檔案位置；可先複製到桌面，用 Marke「從檔案匯入」。',
 copy_timeout:'找到 Kindle 的 My Clippings.txt，但 Windows 的 MTP 複製逾時。請關閉 Calibre，保持 Kindle 解鎖後重試。',
 copy_error:'找到 Kindle 的書摘檔，但 Windows Shell 無法複製到暫存資料夾。可用檔案總管先複製到桌面再匯入。',
 too_large:'Kindle 書摘檔超過 35 MB 上限。',
 temp_error:'無法建立 Windows 暫存資料夾。',
 shell_error:'Windows Shell 無法列出 MTP 裝置。請嘗試以檔案總管先打開 Kindle 裝置。',
 script_error:'無法執行 Kindle MTP 腳本（已將腳本從 EXE 封裝檔複製出來）。',
 unexpected:'Kindle MTP 掃描出現未預期的錯誤。'
};
function parseStatus(stdout){
 const lines=String(stdout||'').trim().split(/\r?\n/).filter(Boolean);
 for(let i=lines.length-1;i>=0;i--){try{const parsed=JSON.parse(lines[i]);if(parsed&&typeof parsed.status==='string')return parsed;}catch{}}
 return {status:'unexpected'};
}
async function scanKindleMtp({exec=run,tmpRoot=os.tmpdir(),forceWindows=false}={}){
 if(process.platform!=='win32'&&!forceWindows)return {found:false,error:'MTP 自動讀取僅支援 Windows'};
 let temp;
 try{temp=await fs.mkdtemp(path.join(tmpRoot,'marke-kindle-mtp-'));}
 catch{return {found:false,error:descriptions.temp_error};}
 try{
  // Electron ASAR virtual paths are not accessible to external PowerShell -File.
  // Materialize the script onto the actual Windows filesystem first.
  const scriptText=await fs.readFile(path.join(__dirname,'kindle_mtp_read.ps1'),'utf8');
  const script=path.join(temp,'read-mtp.ps1');
  await fs.writeFile(script,scriptText,'utf8');
  const {stdout}=await exec('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive','-STA','-ExecutionPolicy','Bypass','-File',script,temp],{
   windowsHide:true,timeout:60000,maxBuffer:256*1024
  });
  const status=parseStatus(stdout);
  if(status.status!=='copied'){
   const detail=status.detail?`（${String(status.detail).slice(0,180)}）`:'';
   return {found:false,error:(descriptions[status.status]||descriptions.unexpected)+detail,mtpStatus:status.status};
  }
  const filepath=path.join(temp,'My Clippings.txt');
  const stat=await fs.stat(filepath);
  if(!stat.isFile()||!stat.size)return {found:false,error:'已複製的 My Clippings.txt 是空白檔案。'};
  if(stat.size>MAX_BYTES)return {found:false,error:descriptions.too_large};
  const data=await fs.readFile(filepath);
  return {found:true,drive:'MTP:'+String(status.device||'Kindle').slice(0,100),modified:stat.mtimeMs,size:stat.size,content:decodeClippings(data)};
 }catch(e){
  const detail=String(e?.stderr||e?.message||'').slice(0,220).replace(/\s+/g,' ');
  if(e?.killed||e?.code==='ETIMEDOUT')return {found:false,error:'Kindle MTP 讀取逾時（60 秒）；請保持 Kindle 解鎖並關閉其他裝置管理程式。'};
  return {found:false,error:descriptions.script_error+(detail?' '+detail:''),mtpStatus:'script_error'};
 }finally{await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});}
}
module.exports={scanKindleMtp,decodeClippings,parseStatus};
