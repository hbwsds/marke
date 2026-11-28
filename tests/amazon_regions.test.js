'use strict';
// Amazon Notebook region picker: fixed list of Notebook sites, safe main-process handler,
// and no Japan-only addresses left in the app.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const R=require('../amazon_regions');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('every region opens its own Notebook over HTTPS; Japan and the US are included',()=>{
 assert.equal(R.notebookUrl('jp'),'https://read.amazon.co.jp/notebook');
 assert.equal(R.notebookUrl('us'),'https://read.amazon.com/notebook');
 assert.equal(R.notebookUrl('de'),'https://lesen.amazon.de/notebook');
 const ids=R.REGIONS.map(r=>r.id);
 assert.equal(new Set(ids).size,ids.length);
 for(const r of R.REGIONS)assert.match(R.notebookUrl(r.id),/^https:\/\/[a-z]+\.amazon\.[a-z.]+\/notebook$/);
});
test('unknown regions fall back to Japan, the behaviour of earlier versions',()=>{
 assert.equal(R.byId('xx'),null);
 assert.equal(R.notebookUrl(undefined),'https://read.amazon.co.jp/notebook');
 assert.equal(R.defaultFor('zh-Hant'),'jp');assert.equal(R.defaultFor('ja'),'jp');
 assert.equal(R.defaultFor('en'),'us');assert.equal(R.defaultFor('sv'),'us');
});
test('main process only opens listed Notebook addresses and rejects anything else',()=>{
 const m=read('main.js');
 const handler=m.slice(m.indexOf("ipcMain.handle('amazon:open-notebook'"),m.indexOf("ipcMain.handle('kindle:scan'"));
 assert.match(handler,/if\(region!==undefined&&!AmazonRegions\.byId\(region\)\)throw Error/);
 assert.match(handler,/shell\.openExternal\(AmazonRegions\.notebookUrl\(region\)\)/);
 assert.doesNotMatch(handler,/read\.amazon\.co\.jp/);
 assert.match(m,/'amazon_regions\.js'/,'renderer may load the region list');
 assert.match(read('index.html'),/<script src="amazon_regions\.js" defer><\/script>\s*<script src="reader_oauth_config\.js"/);
 assert.match(read('preload.js'),/openAmazonNotebook: region => ipcRenderer\.invoke\('amazon:open-notebook'/);
});
test('renderer passes the chosen region everywhere and no longer hard-codes the Japanese Notebook',()=>{
 const r=read('renderer.js');
 assert.equal((r.match(/openAmazonNotebook\(amazonRegion\(\)\)/g)||[]).length,2);
 assert.doesNotMatch(r.replace("'read.amazon.co.jp/notebook';",''),/read\.amazon\.co\.jp\/notebook/);
 assert.doesNotMatch(read('index.html'),/Notebook（日本）/);
 assert.match(r,/localStorage\.setItem\(AMAZON_REGION_KEY,select\.value\)/);
});
test('product links from every Amazon store are accepted for covers',()=>{
 const {lookupAmazonCover}=require('../online_covers');
 assert.ok(typeof lookupAmazonCover==='function');
 const src=read('online_covers.js');
 assert.match(src,/co\\\.jp\|com\|co\\\.uk\|de\|fr\|it\|es\|ca\|com\\\.au\|in/);
});
