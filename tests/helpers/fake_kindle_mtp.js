'use strict';
// Stands in for kindle_sqlite_mtp_read.ps1 in tests:
//   -Mode list  writes the annotation database and books.json, reports 'listed'
//   -Mode copy  copies the requested books into books/<n>/<name>, reports 'copied'
const fs=require('node:fs/promises'),path=require('node:path');
const EMPTY_DB=Buffer.concat([Buffer.from('SQLite format 3\0'),Buffer.alloc(128)]);
function fakeKindle({device='Kindle Test',db=null,books=[],failCopy=[],calls=[]}={}){
 const dataOf=async b=>b.data??await fs.readFile(b.source);
 return async(_cmd,args)=>{
  const dest=args.at(-1);
  const mode=args.includes('-Mode')?args[args.indexOf('-Mode')+1]:'list';
  if(mode==='list'){
   calls.push({mode:'list'});
   await fs.writeFile(path.join(dest,'ksdk_annotation_v1.db'),db?(Buffer.isBuffer(db)?db:await fs.readFile(db)):EMPTY_DB);
   const list=[];
   for(const b of books){const data=await dataOf(b);list.push({rel:b.rel,name:b.rel.split('/').pop(),size:b.size??data.length,modified:b.modified??'2026-11-01T00:00:00Z'});}
   await fs.writeFile(path.join(dest,'books.json'),'﻿'+JSON.stringify(list));
   return {stdout:JSON.stringify({status:'listed',device,mobiFound:books.length}),stderr:''};
  }
  const wanted=JSON.parse(await fs.readFile(args[args.indexOf('-CopyList')+1],'utf8'));
  calls.push({mode:'copy',rels:wanted});
  const names=[];
  for(let i=0;i<wanted.length;i++){
   const b=books.find(x=>x.rel===wanted[i]);if(!b)continue;
   const slot=path.join(dest,'books',String(i));await fs.mkdir(slot,{recursive:true});
   const data=await dataOf(b),name=b.rel.split('/').pop();
   // A failed CopyHere can leave a partial file behind; it is not reported as copied.
   if(failCopy.includes(b.rel)){await fs.writeFile(path.join(slot,name),data.subarray(0,50));continue;}
   await fs.writeFile(path.join(slot,name),data);names.push(b.rel);
  }
  return {stdout:JSON.stringify({status:'copied',device,mobiCopiedNames:names,mobiAttempted:wanted.length,mobiFailed:wanted.length-names.length}),stderr:''};
 };
}
module.exports={fakeKindle};
