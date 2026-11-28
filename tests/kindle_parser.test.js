'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parse} = require('../kindle_parser');
const sample = '\uFEFF範例之書 (測試作者)\r\n- 您在第 7 页（位置 #100-102）的标注 | 添加于 2026年11月15日星期日 上午9:10:11\r\n\r\n第一句。\r\n==========\r\n範例之書 (測試作者)\r\n- 您在第 7 页（位置 #100）的笔记 | 添加于 2026年11月15日星期日 上午9:10:12\r\n\r\n自己的心得。\r\n==========\r\n';
test('parse UTF-8 BOM, CRLF, highlight and note, page and location',()=>{
 const a=parse(sample);
 assert.deepEqual(a.totals, {books:1,entries:2,highlights:1,notes:1,skipped:0});
 assert.equal(a.books[0].title,'範例之書');
 assert.equal(a.books[0].author,'測試作者');
 assert.equal(a.books[0].entries[0].date,'2026-11-15');
 assert.equal(a.books[0].entries[0].page,'7');
 assert.equal(a.books[0].entries[0].location,'#100-102');
 assert.equal(a.books[0].entries[1].type,'note');
});
test('import source keys deterministic',()=>{
 assert.deepEqual(parse(sample).books[0].entries.map(e=>e.sourceKey),parse(sample).books[0].entries.map(e=>e.sourceKey));
});
test('skip bookmarks without losing highlights',()=>{
 const a=parse('一本書 (甲)\n- 您的书签 | 添加于 2026年11月15日\n\n書籤\n==========\n'+sample);
 assert.equal(a.totals.skipped,1);
 assert.equal(a.totals.entries,2);
});
test('reject unsupported files safely',()=>assert.throws(()=>parse('a random text file'),/沒有辨識到/));
