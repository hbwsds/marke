'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {matchBook,readMobi,imageMime,normalize,scanKindleCoversRoot}=require('../kindle_covers');
const {bookKey,merge}=require('../library_utils');

function mobiFake(image){
  // A tiny PalmDB with one header record and one image record.
  const rec0=Buffer.alloc(420),tablesize=78+2*8;
  rec0.write('MOBI',16,'ascii');rec0.writeUInt32BE(232,20); // EXTH at 16+232
  rec0.writeUInt32BE(1,108); // first image record
  const data=[
    [100,'Mike Israetel'],
    [503,'复兴饮食 2.0'],
    [113,'B00BOOKONE'],
    [501,'EBOK'],
    [201,Buffer.from([0,0,0,0])]
  ];
  let p=16+232+12;
  for(const [key,raw] of data){
    const bytes=Buffer.isBuffer(raw)?raw:Buffer.from(raw,'utf8');
    rec0.writeUInt32BE(key,p);rec0.writeUInt32BE(bytes.length+8,p+4);bytes.copy(rec0,p+8);p+=8+bytes.length;
  }
  const exth=16+232;rec0.write('EXTH',exth,'ascii');rec0.writeUInt32BE(p-exth,exth+4);rec0.writeUInt32BE(data.length,exth+8);
  const header=Buffer.alloc(tablesize);
  header.writeUInt16BE(2,76);header.writeUInt32BE(tablesize,78);header.writeUInt32BE(tablesize+rec0.length,86);
  return Buffer.concat([header,rec0,image]);
}

test('reads embedded cover and EXTH metadata from AZW3/MOBI without changing the file',async()=>{
 const file=path.join(os.tmpdir(),'open-knotes-cover-fixture-'+process.pid+'.azw3');
 const image=fs.readFileSync(path.join(__dirname,'fixtures','test-cover.jpg'));
 await fsp.writeFile(file,mobiFake(image));
 try{
   const before=await fsp.readFile(file),parsed=await readMobi(file);
   assert.equal(parsed.title,'复兴饮食 2.0');
   assert.equal(parsed.author,'Mike Israetel');
   assert.equal(parsed.asin,'B00BOOKONE');
   assert.equal(parsed.type,'EBOK');
   assert.deepEqual(parsed.image,image);
   assert.deepEqual(await fsp.readFile(file),before);
 }finally{await fsp.rm(file,{force:true});}
});
test('finds matching title and author, rejects different author and vague title',()=>{
 const targets=[{id:'1',title:'复兴饮食 2.0',author:'Mike Israetel'},{id:'2',title:'其他书籍',author:'Author X'}];
 assert.equal(matchBook({title:'复兴饮食 2.0',author:'Mike Israetel'},targets)?.id,'1');
 assert.equal(matchBook({title:'复兴饮食 2.0',author:'Someone Else'},targets),null);
 assert.equal(matchBook({title:'未知',author:'Mike Israetel'},targets),null);
});
test('matches book renamed by the user via original aliases',()=>{
 const original={title:'复兴饮食 2.0',author:'Mike Israetel'};
 const edited={id:'1',title:'繁體版書名',author:'Mike Israetel',aliases:[bookKey(original)]};
 assert.equal(matchBook(original,[edited])?.id,'1');
});
test('non-image or unsafe inputs are rejected',()=>{
 assert.equal(imageMime(Buffer.from('TEXT FILE')),'');
 assert.equal(normalize('《复兴 饮食》'),normalize('复兴饮食'));
});

test('scans a mounted-device-like directory and takes its cached cover',async()=>{
 const root=await fsp.mkdtemp(path.join(os.tmpdir(),'openknotes-kindleroot-'));
 try{
  const dir=path.join(root,'documents','Mike Israetel');
  const thumbs=path.join(root,'system','thumbnails');
  await fsp.mkdir(dir,{recursive:true});await fsp.mkdir(thumbs,{recursive:true});
  const image=fs.readFileSync(path.join(__dirname,'fixtures','test-cover.jpg'));
  await fsp.writeFile(path.join(root,'documents','My Clippings.txt'),'Sample');
  await fsp.writeFile(path.join(dir,'sample.azw3'),mobiFake(image));
  await fsp.writeFile(path.join(thumbs,'thumbnail_B00BOOKONE_EBOK_portrait.jpg'),image);
  const base=[{id:'1',title:'复兴饮食 2.0',author:'Mike Israetel',hasCover:false},
    {id:'2',title:'不相關書名',author:'Other',hasCover:false}];
  const result=await scanKindleCoversRoot(root,base);
  assert.equal(result.found,true);assert.equal(result.covers.length,1);
  assert.equal(result.covers[0].id,'1');
  assert.equal(result.covers[0].mime,'image/jpeg');
  assert.deepEqual(Buffer.from(result.covers[0].base64,'base64'),image);
  assert.equal(result.unmatched,1);
  const after=await scanKindleCoversRoot(root,[{...base[0],hasCover:true}]);
  assert.equal(after.covers.length,0);
 }finally{await fsp.rm(root,{recursive:true,force:true});}
});
