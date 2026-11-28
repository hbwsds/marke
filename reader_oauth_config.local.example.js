'use strict';
// 自己在電腦上打包時用：
// 1. 把這個檔案複製一份，改名為 reader_oauth_config.local.js（這個名字已在 .gitignore 裡，不會上傳到 GitHub）。
// 2. 填入出版社自己在 Google Cloud 建立的「桌面應用程式」OAuth 用戶端。
// 3. 打包時程式會自動改用 .local.js 的內容；沒有這個檔案時，就用 reader_oauth_config.js 的空白設定。
window.MarkeReaderOAuthConfig=Object.freeze({
  google:Object.freeze({clientId:'0000000000-xxxxxxxx.apps.googleusercontent.com',clientSecret:'GOCSPX-xxxxxxxx'}),
  onedrive:Object.freeze({clientId:''})
});
