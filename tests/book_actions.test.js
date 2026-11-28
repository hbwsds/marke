const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../book_actions');
const b={title:'海伯利安 <试>',author:'Dan & Sons',entries:[{id:'a',type:'highlight',text:'<script>alert(1)</script>\n第二行',chapter:'第一章',date:'2024-01-01',location:'15-16'},{id:'b',type:'note',text:'我的感想 & 记号'}]};
test('exports retain title, author, text, meta and notes',()=>{
 for(const result of [A.toTxt(b),A.toMarkdown(b),A.toHtml(b)]){
  assert.match(result,/海伯利安/);assert.match(result,/Dan/);assert.match(result,/第一章/);assert.match(result,/我的感想/);assert.match(result,/2024-01-01/);
 }
});
test('HTML escapes imported book text',()=>{
 const html=A.toHtml(b);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/&amp;/);
});
test('illegal file name characters stripped',()=>assert.equal(A.fileName('test/1:*?'), 'test1'));
test('counts and share info',()=>{assert.deepEqual(A.countByType(b),{total:2,highlights:1,notes:1});assert.match(A.bookInfo(b),/1 條書摘/);});
test('a book can still be shared without copying old Knotes cloud links',()=>{
 assert.match(A.bookInfo(b),/《海伯利安/);
 assert.doesNotMatch(A.bookInfo(b),/knotesapp.cn/);
});
