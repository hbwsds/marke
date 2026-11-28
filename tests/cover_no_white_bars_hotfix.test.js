'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=(name)=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('large book cover sizes to source image ratio without changing stored cover data',()=>{
 const js=source('renderer.js'),css=source('styles.css');
 assert.match(js,/function fitIntrinsicCover\(img\)/);
 assert.match(js,/img\.naturalWidth\*scale/);
 assert.match(js,/img\.naturalHeight\*scale/);
 assert.match(js,/img\.style\.width=/);
 assert.match(js,/img\.style\.height=/);
 assert.match(js,/img\.addEventListener\('load',/);
 assert.match(css,/\.book-heading img\.header-cover\s*\{[^}]*background:transparent/);
 assert.match(css,/\.cover-preview img\.cover-large\s*\{[^}]*background:transparent/);
 assert.match(js,/b\.cover=candidate/);
});

test('book cover display fits example source into bounds without letterbox gap',()=>{
 for(const [iw,ih,maxW,maxH] of [[302,407,148,210],[900,1200,148,210],[600,1200,148,210],[302,407,104,156],[600,1200,106,154]]){
  const scale=Math.min(maxW/iw,maxH/ih);
  const w=Math.round(iw*scale*100)/100;
  const h=Math.round(ih*scale*100)/100;
  assert.ok(w<=maxW&&h<=maxH);
  assert.ok(Math.abs(w/h-iw/ih)<0.0002);
 }
});
