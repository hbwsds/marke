'use strict';
// Only publisher-created Google OAuth *Desktop application* configuration is accepted.
// No refresh/access tokens are read from this JSON. Authentication is always done
// in Google's system browser with PKCE, then stored by CloudBackupService.
const fs=require('node:fs/promises');
const Core=require('./cloud_backup_core');
const MAX_BYTES=64*1024;

function parseGoogleDesktopOAuthConfig(text){
 let obj;
 try{obj=JSON.parse(text);}catch{throw Error('所選檔案不是有效的 Google OAuth JSON');}
 if(!obj||typeof obj!=='object'||Array.isArray(obj)||!obj.installed||typeof obj.installed!=='object'||Array.isArray(obj.installed))
  throw Error('請從 Google Cloud 下載「桌面應用程式」OAuth 用戶端 JSON，不要選擇 Web 應用、Marke 書庫備份或舊授權檔');
 const id=Core.validateClientId('google',obj.installed.client_id);
 const secret=obj.installed.client_secret;
 if(typeof secret!=='string'||secret.length<8||secret.length>512||/[^\x21-\x7e]/.test(secret))
  throw Error('Google 桌面 OAuth Client Secret 缺失或格式不正確，請重新下載桌面應用程式 JSON');
 return {clientId:id,clientSecret:secret};
}
async function readGoogleDesktopOAuthConfig(file){
 const stat=await fs.stat(file);
 if(!stat.isFile()||stat.size<10||stat.size>MAX_BYTES)throw Error('Google OAuth 設定檔過大或格式不正確');
 const data=await fs.readFile(file);
 if(data.length>MAX_BYTES)throw Error('Google OAuth 設定檔超過安全大小限制');
 return parseGoogleDesktopOAuthConfig(data.toString('utf8'));
}
module.exports={parseGoogleDesktopOAuthConfig,readGoogleDesktopOAuthConfig};
