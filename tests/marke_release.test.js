'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.join(__dirname,'..');
const read = name => fs.readFileSync(path.join(base,name),'utf8');
test('Märke package and visible app version are 0.18.0', () => {
  const pkg=JSON.parse(read('package.json'));
  assert.equal(pkg.version,'0.18.0');
  assert.equal(pkg.productName,'Märke');
  assert.match(read('index.html'),/Märke · 書痕 v0\.18\.0/);
  assert.match(read('index.html'),/rail-version">0\.18\.0/);
});
test('Marke userData location set before ready; IndexedDB origin and DB name unchanged',()=>{
  const main=read('main.js'),renderer=read('renderer.js');
  assert.match(main,/app\.setPath\('userData', profile\.dir\)/);
  assert.match(main,/resolveProfileDir\(app\.getPath\('appData'\)\)/);
  assert.match(main,/win\.loadURL\('openknotes:\/\/local\/index\.html'\)/);
  assert.match(renderer,/indexedDB\.open\('OpenKnotes_Reader',2\)/);
});
test('native Edit View menu and old rail mark removed, personal avatar controls present',()=>{
  const main=read('main.js'),html=read('index.html');
  assert.match(main,/Menu\.setApplicationMenu\(null\)/);
  assert.doesNotMatch(html, /rail-mark/);
  assert.match(html, /id="avatar-trigger"/);
  assert.match(html, /id="avatar-file"/);
  assert.match(html, /src="avatar\.js"/);
  assert.match(read('renderer.js'),/preferencesButton\('移除頭像'/);
});
test('original cat based icons provided, readable PNG and ICO assets',()=>{
  const png=fs.readFileSync(path.join(base,'assets','marke-icon.png'));
  const ico=fs.readFileSync(path.join(base,'assets','marke-icon.ico'));
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.deepEqual([...ico.subarray(0,4)],[0,0,1,0]);
  assert.match(JSON.parse(read('package.json')).scripts['package:win'],/--icon=assets\/marke-icon\.ico/);
});
