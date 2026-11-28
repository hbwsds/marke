'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const BookAuthors=require('../book_authors.js'),Sections=require('../section_data.js'),U=require('../library_utils.js');
const file=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
test('legacy author is one intact name, not split on punctuation',()=>{
 assert.deepEqual(BookAuthors.forBook({author:'Doe, John'}),['Doe, John']);
 assert.deepEqual(BookAuthors.forBook({author:'王小明'}),['王小明']);
});
test('multiple authors are normalized and listed independently',()=>{
 const b={title:'合作作品',author:'作者甲、作者乙',authors:['作者甲','作者乙','作者乙'],entries:[]};
 assert.deepEqual(BookAuthors.forBook(b),['作者甲','作者乙']);
 assert.deepEqual(Sections.authors([b]).map(x=>x.name),['作者乙','作者甲'].sort((a,b)=>a.localeCompare(b,'zh-Hant')));
 for(const group of Sections.authors([b]))assert.equal(group.books[0],b);
 assert.equal(BookAuthors.hasAuthor(b,'作者乙'),true);
});
test('edited authors survive importing an older single-author backup',()=>{
 const books=[];const uid=()=>String(Math.random());
 U.merge(books,[{title:'作品',author:'第一作者',entries:[]}],uid);
 const book=books[0];const oldKey=U.bookKey(book);
 book.authors=['第一作者','第二作者'];book.author=BookAuthors.display(book.authors);book.authorsEdited=true;
 book.aliases=[...new Set([...U.aliases(book),oldKey])];
 U.merge(books,[{title:'作品',author:'第一作者',entries:[]}],uid);
 assert.equal(books.length,1);assert.deepEqual(book.authors,['第一作者','第二作者']);
 assert.equal(Sections.authors(books).length,2);
});
test('new backups with multiple authors preserve explicit names',()=>{
 const books=[];U.merge(books,[{title:'作品',author:'甲、乙',authors:['甲','乙'],authorsEdited:true,entries:[]}],()=> 'id');
 assert.deepEqual(books[0].authors,['甲','乙']);
 assert.equal(books[0].authorsEdited,true);
});
test('renderer exposes multi-author controls and uses crop editor',()=>{
 const renderer=file('renderer.js'),index=file('index.html'),main=file('main.js'),editor=file('image_editor.js');
 assert.match(renderer,/authorValues\.push\(''\)/);
 assert.match(renderer,/b\.authors=newAuthors;b\.authorsEdited=true/);
 assert.match(renderer,/bookCoverModal\(source\)/);
 assert.match(editor,/function bookCoverModal\(dataUrl\)/);
 assert.match(editor,/保留原圖比例/);
 assert.match(index,/book_authors\.js/);assert.match(main,/book_authors\.js/);
});
