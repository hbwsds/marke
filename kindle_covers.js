'use strict';
/* Read-only Kindle cover discovery. No book files are modified. */
const fs = require('node:fs/promises');
const path = require('node:path');
const {bookKey} = require('./library_utils');

const MAX_BOOK_FILES = 2400;
const MAX_VISITS = 17000;
const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_EXTS = new Set(['.jpg','.jpeg','.png','.webp']);
const BOOK_EXTS = new Set(['.mobi','.azw','.azw3','.prc']);
function normalize(str){
  return String(str || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu,'');
}
function matchBook(meta, targets){
  const title=normalize(meta.title), author=normalize(meta.author);
  if(!title || title.length < 2) return null;
  let best=null, score=0;
  for(const t of targets){
    const tt=normalize(t.title),aa=normalize(t.author);
    const originalHash = bookKey({title:meta.title,author:meta.author});
    const known = Array.isArray(t.aliases) && t.aliases.includes(originalHash);
    const exact = title === tt;
    const partial = Math.min(title.length,tt.length)>=4 &&
      (title.startsWith(tt)||tt.startsWith(title)) &&
      Math.min(title.length,tt.length)/Math.max(title.length,tt.length) >= .84;
    if(!exact&&!partial&&!known) continue;
    const authorMatch = !!(author && aa && (author === aa ||
        (author.length>3&&aa.length>3&&(author.includes(aa)||aa.includes(author)))));
    // Avoid matching the wrong author when titles are identical, except for the
    // original metadata identity saved as an alias after a user rename.
    if(author && aa && !authorMatch && !known) continue;
    const s = (known?120:exact?100:78)+(authorMatch?20:0);
    if(s>score){score=s;best=t;}
  }
  return best;
}
function imageMime(buf){
  if(buf.length>3 && buf[0]===0xff && buf[1]===0xd8 && buf[2]===0xff)return 'image/jpeg';
  if(buf.length>8 && buf.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return 'image/png';
  if(buf.length>12 && buf.toString('ascii',0,4)==='RIFF' && buf.toString('ascii',8,12)==='WEBP')return 'image/webp';
  return '';
}
/** Parse dimensions for trusted local candidates; returns zero for unknown formats. */
function imageDimensions(data){
  if(!Buffer.isBuffer(data))return {width:0,height:0};
  const mime=imageMime(data);
  if(mime==='image/png' && data.length>=24){
    const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
    return width>0&&height>0&&width<=16384&&height<=16384?{width,height}:{width:0,height:0};
  }
  if(mime==='image/jpeg'){
    let offset=2;
    while(offset+10<data.length){
      if(data[offset]!==0xFF)break;
      let type=data[offset+1];offset+=2;
      while(type===0xFF&&offset<data.length)type=data[offset++];
      if(type===0xDA||type===0xD9)break;
      if(offset+2>data.length)break;
      const length=data.readUInt16BE(offset);
      if(length<2||offset+length>data.length)break;
      if(([0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF].includes(type))&&length>=7){
        const height=data.readUInt16BE(offset+3),width=data.readUInt16BE(offset+5);
        if(width>0&&height>0)return {width,height};
      }
      offset+=length;
    }
  }
  if(mime==='image/webp' && data.length>=30 && data.toString('ascii',12,16)==='VP8X'){
    const width=1+data.readUIntLE(24,3),height=1+data.readUIntLE(27,3);
    return {width,height};
  }
  return {width:0,height:0};
}
function bestAvailableCover(candidates){
  return candidates.filter(buf=>buf&&imageMime(buf)).sort((a,b)=>{
    const aa=imageDimensions(a),bb=imageDimensions(b);
    const areaA=aa.width*aa.height,areaB=bb.width*bb.height;
    if(areaA&&areaB&&areaA!==areaB)return areaB-areaA;
    if(areaA&&!areaB)return -1;
    if(areaB&&!areaA)return 1;
    return b.length-a.length;
  })[0]||null;
}
async function readAt(handle, offset, length){
  if(length<0||length>MAX_IMAGE||offset<0)return null;
  const buf=Buffer.allocUnsafe(length);
  const {bytesRead}=await handle.read(buf,0,length,offset);
  return bytesRead===length?buf:null;
}
function decode(data){
  // Most Kindle metadata uses UTF-8. Fall back gracefully for legacy MOBI.
  const utf8=data.toString('utf8').replace(/\u0000/g,'').trim();
  return utf8.includes('\uFFFD')? data.toString('latin1').replace(/\u0000/g,'').trim() : utf8;
}
/** Read MOBI/AZW/AZW3/PalmDB metadata + cover; bounded reads, no text/DRM decoding. */
async function readMobi(bookFile){
  const handle=await fs.open(bookFile,'r');
  try{
    const st=await handle.stat();
    if(st.size<128)return null;
    const head=await readAt(handle,0,78);if(!head)return null;
    const count=head.readUInt16BE(76);
    if(!count||count>20000)return null;
    const tbl=await readAt(handle,0,78+count*8);if(!tbl)return null;
    const offsets=[];
    for(let i=0;i<count;i++){
      const off=tbl.readUInt32BE(78+i*8);
      if(off<78+count*8||off>=st.size|| (i && off<=offsets[i-1]))return null;
      offsets.push(off);
    }
    const first=offsets[0],limit=Math.min(st.size,offsets[1]||st.size)-first;
    if(limit<160||limit>MAX_IMAGE)return null;
    const record0=await readAt(handle,first,limit);
    if(!record0||record0.toString('ascii',16,20)!=='MOBI')return null;
    const mobiLen=record0.readUInt32BE(20);
    if(mobiLen<116||mobiLen>limit-16)return null;
    let exth=null;
    const exthOffset=16+mobiLen;
    if(exthOffset+12<=limit&&record0.toString('ascii',exthOffset,exthOffset+4)==='EXTH'){
      const exthLength=record0.readUInt32BE(exthOffset+4),n=record0.readUInt32BE(exthOffset+8);
      if(exthLength>=12&&n<1500&&exthOffset+exthLength<=limit){
        exth=new Map();let p=exthOffset+12;
        for(let i=0;i<n&&p+8<=exthOffset+exthLength;i++){
          const key=record0.readUInt32BE(p),len=record0.readUInt32BE(p+4);
          if(len<8||p+len>exthOffset+exthLength)break;
          if(!exth.has(key))exth.set(key,record0.subarray(p+8,p+len));
          p+=len;
        }
      }
    }
    const exthStr=n=>exth?.has(n)?decode(exth.get(n)):'';
    const titleOffset=record0.readUInt32BE(84),titleLen=record0.readUInt32BE(88);
    const fallbackTitle=(titleLen>0&&titleLen<=1000&&titleOffset+titleLen<=limit)?decode(record0.subarray(titleOffset,titleOffset+titleLen)):'';
    const title=exthStr(503)||exthStr(99)||fallbackTitle||path.basename(bookFile,path.extname(bookFile));
    const author=exthStr(100);
    const asin=exthStr(113)||exthStr(504);
    const type=exthStr(501)||'EBOK';
    let image=null;
    for(const exthId of [201,202]){
      const value=exth?.get(exthId);
      if(!value||value.length<4)continue;
      const index=record0.readUInt32BE(108)+value.readUInt32BE(0);
      if(index<=0||index>=count)continue;
      const start=offsets[index],end=offsets[index+1]||st.size;
      if(end<=start||end-start>MAX_IMAGE)continue;
      const data=await readAt(handle,start,end-start);
      if(data && imageMime(data)){image=data;break;}
    }
    return {title,author,asin,type,image};
  }finally{await handle.close();}
}
async function safeImageAt(p){
  try{
    const st=await fs.stat(p);
    if(!st.isFile()||st.size<80||st.size>MAX_IMAGE)return null;
    const data=await fs.readFile(p);
    return imageMime(data)?data:null;
  }catch{return null;}
}
async function cachedThumbnail(root,meta,cacheNames){
  if(!meta.asin || !/^[\w-]{5,100}$/.test(meta.asin))return null;
  const candidate=`thumbnail_${meta.asin}_${meta.type}_portrait.jpg`;
  const names=cacheNames.filter(n=>n===candidate||n.startsWith(`thumbnail_${meta.asin}_`) && n.endsWith('_portrait.jpg'));
  for(const name of names){
    const data=await safeImageAt(path.join(root,'system','thumbnails',name));
    if(data)return data;
  }
  return null;
}
async function discoverFiles(root){
  // The device may contain thousands of directories and books; scan boundedly.
  const queue=[{dir:path.join(root,'documents'),depth:0}],out=[];
  let visits=0,skipped=0;
  while(queue.length && visits<MAX_VISITS && out.length<MAX_BOOK_FILES){
    const {dir,depth}=queue.shift();let items;
    try{items=await fs.readdir(dir,{withFileTypes:true});}catch{continue;}
    for(const item of items){
      if(++visits>=MAX_VISITS)break;
      if(item.isSymbolicLink())continue;
      const p=path.join(dir,item.name),ext=path.extname(item.name).toLowerCase();
      if(item.isDirectory()){
        if(depth<4 && !item.name.startsWith('.') && !/\.sdr$/i.test(item.name))queue.push({dir:p,depth:depth+1});
        continue;
      }
      if(!item.isFile())continue;
      if(BOOK_EXTS.has(ext))out.push(p);
    }
  }
  return {files:out,limited:visits>=MAX_VISITS||out.length>=MAX_BOOK_FILES};
}
async function scanKindleCoversRoot(root,books){
  if(!Array.isArray(books)||books.length>1000)throw Error('書庫資料不正確');
  const targets=books.filter(b=>b&&typeof b.id==='string' && b.id.length<128 &&
    typeof b.title==='string' && b.title.length<400 && !b.hasCover)
    .map(b=>({id:b.id,title:b.title,author:String(b.author||'').slice(0,200),aliases:b.aliases}));
  const clipping=path.join(root,'documents','My Clippings.txt');
  const stat=await fs.stat(clipping).catch(()=>null);
  if(!stat?.isFile())return {found:false,covers:[],reason:'找不到 My Clippings.txt'};
  if(!targets.length)return {found:true,covers:[],scanned:0,limited:false,reason:'所有書籍都有封面'};
  const thumbnails=await fs.readdir(path.join(root,'system','thumbnails')).catch(()=>[]);
  const {files,limited}=await discoverFiles(root);
  const matched=new Set(),covers=[];
  let scanned=0;
  for(const file of files){
    if(matched.size===targets.length)break;
    let info;try{info=await readMobi(file);}catch{continue;}
    scanned++;
    if(!info)continue;
    const target=matchBook(info,targets.filter(x=>!matched.has(x.id)));
    if(!target)continue;
    const candidates=[];
    // Embedded full-size artwork is often sharper than Kindle's thumbnail cache.
    if(info.image)candidates.push(info.image);
    const stem=file.slice(0,-path.extname(file).length);
    for(const name of ['cover.jpg','cover.jpeg','cover.png']){
      const img=await safeImageAt(path.join(stem+'.sdr',name));if(img)candidates.push(img);
    }
    const thumb=await cachedThumbnail(root,info,thumbnails);
    if(thumb)candidates.push(thumb);
    const img=bestAvailableCover(candidates);
    if(img){covers.push({id:target.id,mime:imageMime(img),base64:img.toString('base64')});matched.add(target.id);}
  }
  return {found:true,covers,scanned,limited,unmatched:targets.length-matched.size};
}
async function scanKindleCovers(drive,books){
  if(!/^[D-Z]:$/i.test(drive))throw Error('Kindle 磁碟代號不正確');
  return scanKindleCoversRoot(drive+'\\',books);
}
module.exports={normalize,matchBook,imageMime,imageDimensions,bestAvailableCover,readMobi,discoverFiles,scanKindleCovers,scanKindleCoversRoot};
