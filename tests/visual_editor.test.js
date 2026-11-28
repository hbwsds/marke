'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'..');const read=x=>fs.readFileSync(path.join(base,x),'utf8');
const image=require('../image_editor.js');const poster=require('../poster_engine.js');const qr=require('../qr_v5.js');
test('v0.14.5 package, menu, avatars and new poster scripts are routed correctly',()=>{
  assert.equal(require('../package.json').version,'0.15.0');
  const html=read('index.html'),main=read('main.js');
  for(const file of ['image_editor.js','poster_engine.js','qr_v5.js']){
    assert.match(html,new RegExp('src="'+file.replace('.','\\.')+'"'));
    assert.ok(main.includes("'"+file+"'"),'protocol allow list missing '+file);
  }
  assert.match(html,/id="poster-image-file"/);
  assert.match(html,/id="poster-show-qr"/);
  assert.match(main,/resolveProfileDir\(app\.getPath\('appData'\)\)/);
  assert.match(read('renderer.js'),/indexedDB\.open\('OpenKnotes_Reader',2\)/);
  assert.match(read('avatar.js'),/await window\.MarkeImageEditor\.avatarModal/);
});
test('avatar cover coordinates never allow blank areas, and zoom increases coverage',()=>{
  assert.deepEqual(image.coverBox(800,600,300,300),{x:-50,y:0,width:400,height:300,offsetX:0,offsetY:0});
  const a=image.coverBox(800,600,300,300,2,1000,-1000);
  assert.equal(a.x,0);assert.equal(a.y,-300);assert.equal(a.width,800);assert.equal(a.height,600);
});
test('avatar image validation forbids external URIs and executable payloads',()=>{
  assert.equal(image.safeImageDataUrl('https://example.com/test.png'),false);
  assert.equal(image.safeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='),false);
  assert.equal(image.safeImageDataUrl('data:image/png;base64,AAAA'),true);
});
test('poster has seven independent templates and three output canvas ratios',()=>{
  assert.equal(poster.TEMPLATES.length,7);assert.equal(poster.SIZES.length,3);
  assert.deepEqual(poster.SIZES.map(x=>[x.width,x.height]),[[1080,1920],[1080,1350],[1080,1080]]);
  assert.equal(poster.configure({fontSize:999,lineHeight:0,zoom:999}).fontSize,80);
  assert.equal(poster.configure({fontSize:999,lineHeight:0,zoom:999}).zoom,4);
  assert.equal(poster.validateLink('https://example.com/books'),true);
  assert.equal(poster.validateLink('javascript:alert(1)'),false);
});
test('QR encoder uses standard v5 matrix and checks length',()=>{
  const m=qr.encode('https://example.com/test');
  assert.equal(m.length,37);assert.ok(m.every(row=>row.length===37));
  for(const [x,y] of [[0,0],[30,0],[0,30]])assert.equal(m[y][x],true);
  assert.throws(()=>qr.encode('a'.repeat(107)),/106/);
  assert.throws(()=>qr.encode(''),/106/);
});
test('the existing five classic share styles remain intact',()=>{
  const old=require('../share_card.js');assert.equal(old.THEMES.length,5);
  assert.match(read('renderer.js'),/\.\.\.OpenKnotesShareCard\.THEMES/);
  assert.match(read('renderer.js'),/MarkePoster\.generate/);
});
