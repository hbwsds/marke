'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const share=require('../share_card');
const fakeCtx={font:'',measureText(t){return {width:Array.from(t).length*26};}};
test('share offers five original styles and keeps universal card dimensions',()=>{
  assert.equal(share.THEMES.length,5);
  assert.equal(share.WIDTH,1080);assert.equal(share.HEIGHT,1440);
  assert.equal(new Set(share.THEMES.map(x=>x.id)).size,5);
});
test('wrap text keeps all short CJK content',()=>{
  const t='無論身在何處，都要閱讀。';
  const w=share.wrapLines(fakeCtx,t,100,20);
  assert.equal(w.overflow,false);assert.equal(w.lines.join(''),t);
});
test('long text reports truncation instead of silently losing words',()=>{
  const w=share.textLayout(fakeCtx,'書'.repeat(4000),{maxWidth:836,maxHeight:735,fontFamily:'serif'});
  assert.equal(w.overflow,true);
  assert.ok(w.lines.at(-1).endsWith('…'));
});
test('file name sanitizes reserved windows characters',()=>{
 assert.equal(share.safeFileName('  日記: 旅行/我的*書?  '),'日記 旅行我的書');
});
test('text normalizes line endings',()=>{
 assert.equal(share.cleanText(' 你好\r\n世界\r!  '),'你好\n世界\n!');
});
