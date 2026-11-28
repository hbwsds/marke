'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const get=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('reader cloud config defaults empty (no invented OAuth clients)',()=>{
 const config=get('reader_oauth_config.js');
 assert.match(config,/google:Object\.freeze\(\{clientId:'',clientSecret:''\}\)/);
 assert.match(config,/onedrive:Object\.freeze\(\{clientId:''\}\)/);
 assert.match(get('index.html'),/reader_oauth_config\.js/);
 assert.match(get('main.js'),/reader_oauth_config\.js/);
});
test('Notion full library supports explicit OAuth mode but not background OAuth uploads',()=>{
 assert.match(get('preload.js'),/sync: \(books,manual=false,mode='api'\)/);
 assert.match(get('main.js'),/if\(!\['api','oauth'\]\.includes\(mode\)\)/);
 assert.match(get('main.js'),/if\(mode==='oauth'&&!manual\)throw Error/);
 assert.match(get('renderer.js'),/await api\.sync\(books,true,mode\)/);
});
test('OAuth staging limitations and legacy local backups are disclosed',()=>{
 const src=get('renderer.js');
 assert.match(src,/目前仍是測試授權服務/);
 assert.match(src,/JSON 尚未端對端加密/);
 assert.match(src,/preferencesButton\('下載完整書庫備份 JSON'/);
 assert.match(src,/readerAdvanced\(card,'進階 · 使用 Notion 內部連接密鑰'/);
});
