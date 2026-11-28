'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=filename=>fs.readFileSync(path.join(root,filename),'utf8');
test('Märke no longer renders persistent privacy footer in book sidebar',()=>{
  const html=read('index.html');
  assert.doesNotMatch(html,/<div class="foot">/);
  assert.match(html,/<nav class="booklist" id="booklist"/);
  assert.match(html,/rail-version">0\.15\.0/);
});
test('reader sync settings keep local JSON backup actions, even without cloud or Notion',()=>{
 const js=read('renderer.js');
 assert.match(js,/function renderSyncBackupInfo\(host\)/);
 assert.match(js,/本機資料與備份/);
 assert.match(js,/preferencesButton\('下載完整書庫備份 JSON',\(\)=>\$\('backup'\)\.click\(\),true\)/);
 assert.match(js,/preferencesButton\('開啟自動備份資料夾',\(\)=>\$\('open-backups'\)\.click\(\)\)/);
 assert.match(js,/renderCloudBackup\(host\);/);
 assert.match(js,/renderReaderNotion\(host\);/);
 assert.match(js,/renderSyncBackupInfo\(host\);/);
});

test('privacy notice translated in supported locales',()=>{
  const i18n=read('i18n.js');
  for(const t of ['本機資料與備份','你的書庫與閱讀筆記優先保存在本機。','只有啟用 Notion 匯出時','關閉 Märke 後'])assert.ok(i18n.includes(t));
  for(const t of ['Local data & backups','ローカルデータとバックアップ','Lokala data och säkerhetskopior'])assert.ok(i18n.includes(t));
});
test('legacy data identifiers unchanged',()=>{
  assert.match(read('main.js'),/app\.setPath\('userData', legacyUserData\)/);
  assert.match(read('renderer.js'),/indexedDB\.open\('OpenKnotes_Reader',2\)/);
  assert.equal(require('../package.json').version,'0.15.0');
});
