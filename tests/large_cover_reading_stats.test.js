
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {imageDimensions,bestAvailableCover}=require('../kindle_covers');
const U=require('../library_utils');
const base=path.join(__dirname,'..');
const read=name=>fs.readFileSync(path.join(base,name),'utf8');
test('display cover is larger, unclipped and responsive',()=>{
 const css=read('styles.css');assert.match(css,/width:148px;height:210px/);
 assert.match(css,/object-fit:contain/);
 assert.match(css,/@media\(max-width:690px\)/);
});
test('reader retains source pixels when under safe local-data cap',()=>{
 const src=read('renderer.js');
 assert.match(src,/reader\.readAsDataURL\(file\)/);
 assert.match(src,/if\(safeCover\(url\)\)return url/);
 assert.doesNotMatch(src,/280\/bitmap\.width/);
 const big='data:image/jpeg;base64,'+'A'.repeat(500000);
 assert.equal(U.safeCover(big),big);
 assert.equal(U.safeCover('data:image/svg+xml;base64,AAAA'),'');
});
test('chooses higher resolution cover over smaller thumbnail',()=>{
 const png=(w,h)=>{const p=Buffer.alloc(32);Buffer.from('89504e470d0a1a0a','hex').copy(p);p.writeUInt32BE(w,16);p.writeUInt32BE(h,20);return p;};
 const low=png(150,200),high=png(1000,1500);
 assert.deepEqual(imageDimensions(high),{width:1000,height:1500});
 assert.equal(bestAvailableCover([low,high]),high);
});
test('reading metrics have correct empty state and are not based on clipping timestamps',()=>{
 const src=read('renderer.js');
 assert.match(src,/book-reading-metrics/);
 assert.match(src,/尚未同步/);
 assert.doesNotMatch(src,/readingStats\s*=\s*e\.date/);
});
