'use strict';
// Writes reader_oauth_config.local.js from environment variables, so the publisher's
// OAuth IDs go into the packaged app without ever being committed to GitHub.
//
//   MARKE_GOOGLE_CLIENT_ID       xxxx.apps.googleusercontent.com   (Google「桌面應用程式」用戶端)
//   MARKE_GOOGLE_CLIENT_SECRET   GOCSPX-…                          (同一個桌面用戶端)
//   MARKE_ONEDRIVE_CLIENT_ID     Microsoft 應用程式 (用戶端) 識別碼   (選填)
//
// 沒有設定任何變數時什麼都不做：打包出來的程式就只能讓讀者自行匯入 OAuth JSON。
const fs = require('node:fs');
const path = require('node:path');

const googleId = (process.env.MARKE_GOOGLE_CLIENT_ID || '').trim();
const googleSecret = (process.env.MARKE_GOOGLE_CLIENT_SECRET || '').trim();
const onedriveId = (process.env.MARKE_ONEDRIVE_CLIENT_ID || '').trim();

if (!googleId && !onedriveId) {
  console.log('write-oauth-config: 沒有設定 OAuth 環境變數，略過。');
  process.exit(0);
}
if (googleId && !/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(googleId)) {
  console.error('MARKE_GOOGLE_CLIENT_ID 格式不對，應該是 ….apps.googleusercontent.com');
  process.exit(1);
}
if (googleId && !/^[\x21-\x7e]{8,512}$/.test(googleSecret)) {
  console.error('有 Google Client ID 但缺少 MARKE_GOOGLE_CLIENT_SECRET');
  process.exit(1);
}
if (onedriveId && !/^[0-9a-f-]{36}$/i.test(onedriveId)) {
  console.error('MARKE_ONEDRIVE_CLIENT_ID 格式不對，應該是 GUID');
  process.exit(1);
}

const config = {
  google: { clientId: googleId, clientSecret: googleId ? googleSecret : '' },
  onedrive: { clientId: onedriveId },
};
const body = `'use strict';
// 由 scripts/write-oauth-config.js 產生，不要提交到 Git。
window.MarkeReaderOAuthConfig=Object.freeze({
  google:Object.freeze(${JSON.stringify(config.google)}),
  onedrive:Object.freeze(${JSON.stringify(config.onedrive)})
});
`;
const target = path.join(__dirname, '..', 'reader_oauth_config.local.js');
fs.writeFileSync(target, body, 'utf8');
console.log('write-oauth-config: 已寫入 reader_oauth_config.local.js');
