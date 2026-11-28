'use strict';
// Parse a COPY of a Kindle annotation SQLite database, never the live MTP source.
// Only user-authored NOTE/HIGHLIGHT records are considered (not popular highlights).
const fs=require('node:fs');
const path=require('node:path');

function shortPos(value){
 const n=value&&typeof value==='object'?value.shortPosition:value;
 return Number.isSafeInteger(n)&&n>=0?n:(typeof n==='string'&&/^\d{1,9}$/.test(n)?Number(n):null);
}
function epochToDate(ms){
 const n=Number(ms);
 return Number.isFinite(n)&&n>=0&&n<8640000000000000?new Date(n).toISOString().slice(0,10):'';
}
function stringMeta(raw){
 if(typeof raw==='object'&&raw&&!Array.isArray(raw))return raw;
 if(typeof raw==='string'){try{const x=JSON.parse(raw);if(x&&typeof x==='object'&&!Array.isArray(x))return x;}catch{}}
 return {};
}
function unpackRecord(row){
 try{
  if(!row||typeof row.serialized_payload!=='string'||row.serialized_payload.length>350000)return null;
  const p=JSON.parse(row.serialized_payload);
  if(!p||!['NOTE','HIGHLIGHT'].includes(p.type)||!p.book_data)return null;
  const meta=stringMeta(p.json_metadata),book=p.book_data;
  const asin=String(book.asin||'').slice(0,100),guid=String(book.guid||'').slice(0,220);
  if(!asin&&!guid)return null;
  const start=shortPos(p.start_position),end=shortPos(p.end_position);
  const text=p.type==='NOTE'?String(meta.note_text||'').trim():'';
  if(p.type==='NOTE'&&!text)return null;
  return {id:String(row.annotation_id||'').slice(0,200),type:p.type.toLowerCase(),asin,guid,
   start,end,text,date:epochToDate(p.created_time||row.created_time),time:Number(p.last_modified||row.modified_time)||0};
 }catch{return null;}
}
function readAnnotations(dbPath){
 const stat=fs.statSync(dbPath);
 if(!stat.isFile()||stat.size<100||stat.size>50*1024*1024)throw Error('Kindle 註記資料庫大小異常');
 const {DatabaseSync}=require('node:sqlite');
 const db=new DatabaseSync(dbPath,{readOnly:true,enableForeignKeyConstraints:false});
 try{
  const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name));
  if(!tables.has('nonsyncable_annotations')||!tables.has('local_edit'))throw Error('不支援這個 Kindle 註記資料庫版本');
  const records=new Map();
  const add=(r,priority)=>{
   const p=unpackRecord(r);if(!p)return;
   const key=p.id||[p.guid,p.type,p.start,p.end,p.text].join('|');
   const prior=records.get(key);
   if(!prior||priority>=prior.priority)records.set(key,{p,priority});
  };
  // Local edits take precedence over the replicated, on-device view.
  for(const r of db.prepare('SELECT annotation_id, serialized_payload FROM nonsyncable_annotations LIMIT 100000').all())add(r,1);
  if(tables.has('server_view'))for(const r of db.prepare('SELECT annotation_id, serialized_payload FROM server_view LIMIT 100000').all())add(r,2);
  for(const r of db.prepare('SELECT annotation_id,action,serialized_payload FROM local_edit LIMIT 100000').all()){
   // Action = 2 is a deletion in observed dataset; do not restore it.
   if(r.action===2){records.delete(String(r.annotation_id));continue;}
   add(r,3);
  }
  const byBook=new Map();
  for(const {p} of records.values()){
   const key=p.asin||p.guid;
   if(!byBook.has(key))byBook.set(key,{asin:p.asin,guid:p.guid,records:[]});
   byBook.get(key).records.push(p);
  }
  return [...byBook.values()].map(b=>({...b,records:b.records.sort((a,c)=>(a.start??0)-(c.start??0))}));
 }finally{db.close();}
}
function palmUnpack(buf,limit=8192){
 const out=[];let i=0;
 while(i<buf.length&&out.length<limit){
  const c=buf[i++];
  if(c===0||(c>=9&&c<=127)){out.push(c);continue;}
  if(c<=8){for(let j=0;j<c&&i<buf.length;j++)out.push(buf[i++]);continue;}
  if(c>=192){out.push(32,c^128);continue;}
  if(i>=buf.length)break;
  const next=buf[i++],pair=((c&63)<<8)|next,dist=pair>>3,plen=(pair&7)+3;
  if(!dist||dist>out.length)throw Error('MOBI 壓縮內容損壞');
  for(let j=0;j<plen;j++)out.push(out[out.length-dist]);
 }
 return Buffer.from(out);
}
// ---------------------------------------------------------------------------
// AZW3 (KF8) support. An AZW3 stores each chapter as a "skeleton" (the outer HTML
// tags) followed by its "fragments" (the body text). The Kindle reader inserts the
// fragments back into the skeleton and counts highlight positions in that
// reassembled order. Slicing the stored order instead shifts every highlight by
// the length of the closing tags (typically 16 bytes, about five CJK characters),
// which is why quotes from AZW3 books used to lose their last few characters.
// ---------------------------------------------------------------------------
const KF8_NULL=0xFFFFFFFF;
function readVarWidth(buf,pos,end){
 let value=0,consumed=0;
 for(;;){
  if(pos+consumed>=end||consumed>4)throw Error('AZW3 索引資料損壞');
  const v=buf[pos+consumed++];
  value=value*128+(v&0x7f);
  if(v&0x80)return [consumed,value];
 }
}
function countBits(n){let c=0;for(;n;n>>=1)c+=n&1;return c;}
function readIndexTags(cbCount,tagTable,d,start,end){
 const heads=[];let cbi=0,dataStart=start+cbCount;
 for(const [tag,perEntry,mask,endFlag] of tagTable){
  if(endFlag===1){cbi++;continue;}
  let value=d[start+cbi]&mask;
  if(!value)continue;
  if(value===mask){
   if(countBits(mask)>1){const [c,v]=readVarWidth(d,dataStart,end);dataStart+=c;heads.push([tag,null,v,perEntry]);}
   else heads.push([tag,1,null,perEntry]);
  }else{
   let m=mask;while(!(m&1)){m>>=1;value>>=1;}
   heads.push([tag,value,null,perEntry]);
  }
 }
 const out={};
 for(const [tag,count,byteLen,perEntry] of heads){
  const values=[];
  if(count!==null){for(let i=0;i<count*perEntry;i++){const [c,v]=readVarWidth(d,dataStart,end);dataStart+=c;values.push(v);}}
  else{let used=0;while(used<byteLen){const [c,v]=readVarWidth(d,dataStart,end);dataStart+=c;used+=c;values.push(v);}}
  out[tag]=values;
 }
 return out;
}
function readKf8Index(record,first){
 const head=record(first);
 if(!head||head.toString('ascii',0,4)!=='INDX')throw Error('AZW3 索引缺失');
 const hlen=head.readUInt32BE(4),count=head.readUInt32BE(24);
 if(count>2000||head.toString('ascii',hlen,hlen+4)!=='TAGX')throw Error('AZW3 索引格式不支援');
 const tagxLen=head.readUInt32BE(hlen+4),cbCount=head.readUInt32BE(hlen+8),tags=[];
 for(let i=12;i+3<tagxLen;i+=4){const p=hlen+i;tags.push([head[p],head[p+1],head[p+2],head[p+3]]);}
 const entries=[];
 for(let r=1;r<=count;r++){
  const d=record(first+r);
  if(!d||d.toString('ascii',0,4)!=='INDX')throw Error('AZW3 索引紀錄缺失');
  const idxt=d.readUInt32BE(20),n=d.readUInt32BE(24);
  if(idxt+4+2*n>d.length)throw Error('AZW3 索引紀錄損壞');
  const pos=[];for(let j=0;j<n;j++)pos.push(d.readUInt16BE(idxt+4+2*j));pos.push(idxt);
  for(let j=0;j<n;j++){
   const s=pos[j],e=pos[j+1],labelLen=d[s];
   if(s+1+labelLen>e)throw Error('AZW3 索引紀錄損壞');
   entries.push({label:d.toString('latin1',s+1,s+1+labelLen),tags:readIndexTags(cbCount,tags,d,s+1+labelLen,e)});
  }
 }
 return entries;
}
// Rebuild the text in the order the Kindle reads it: fragments inserted into their skeletons.
function assembleKf8(text,skeletons,fragments){
 const parts=[];let next=0,end=0;
 for(const skel of skeletons){
  const [skelPos,skelLen]=skel.tags[6]||[],count=(skel.tags[1]||[])[0];
  if(!Number.isSafeInteger(skelPos)||!Number.isSafeInteger(skelLen)||!Number.isSafeInteger(count))throw Error('AZW3 骨架表不完整');
  let base=skelPos+skelLen,piece=text.subarray(skelPos,base);
  for(let i=0;i<count;i++){
   const frag=fragments[next++];
   if(!frag||!/^\d+$/.test(frag.label))throw Error('AZW3 片段表不完整');
   const insert=Number(frag.label)-skelPos,len=(frag.tags[6]||[])[1];
   if(!(insert>=0&&insert<=piece.length)||!Number.isSafeInteger(len)||base+len>text.length)throw Error('AZW3 片段位置異常');
   piece=Buffer.concat([piece.subarray(0,insert),text.subarray(base,base+len),piece.subarray(insert)]);
   base+=len;
  }
  parts.push(piece);end=Math.max(end,base);
 }
 if(next!==fragments.length)throw Error('AZW3 片段數量不一致');
 // Later flows (CSS, SVG) follow the text unchanged, so overall offsets stay aligned.
 return Buffer.concat([...parts,text.subarray(end)]);
}
function getMobi(file){
 const size=fs.statSync(file).size;if(size<100||size>24*1024*1024)return null;
 const data=fs.readFileSync(file);
 if(data.toString('ascii',60,68)!=='BOOKMOBI')return null;
 const n=data.readUInt16BE(76);if(n<2||n>50000||78+n*8>data.length)return null;
 const offsets=[];for(let i=0;i<n;i++)offsets.push(data.readUInt32BE(78+i*8));
 offsets.push(data.length);if(offsets.some((v,i)=>v<0||v>data.length||(i&&v<offsets[i-1])))return null;
 const record=i=>i>=0&&i<n?data.subarray(offsets[i],offsets[i+1]):null;
 const first=record(0);
 if(first.toString('ascii',16,20)!=='MOBI'||first.length<240)return null;
 // Encrypted (DRM) books cannot be read; refuse them instead of decoding noise.
 if(first.readUInt16BE(12)!==0)return null;
 const exthOff=16+first.readUInt32BE(20),metadata={};let kf8Boundary=null;
 if(exthOff+12<first.length&&first.toString('ascii',exthOff,exthOff+4)==='EXTH'){
  let pos=exthOff+12,count=first.readUInt32BE(exthOff+8);
  for(let i=0;i<Math.min(count,300);i++){
   if(pos+8>first.length)break;
   const id=first.readUInt32BE(pos),len=first.readUInt32BE(pos+4);
   if(len<8||pos+len>first.length)break;
   if([100,113,503].includes(id))metadata[id]=first.subarray(pos+8,pos+len).toString('utf8');
   if(id===121&&len===12)kf8Boundary=first.readUInt32BE(pos+8);
   pos+=len;
  }
 }
 if(!metadata[503])return null;
 // A combined MOBI+AZW3 file: newer Kindles read the AZW3 half, so its positions refer to that text.
 let header=first,base=0;
 if(kf8Boundary!==null&&kf8Boundary!==KF8_NULL&&kf8Boundary>0&&kf8Boundary<n-1){
  const k8=record(kf8Boundary);
  if(k8&&k8.length>=0x100&&k8.toString('ascii',16,20)==='MOBI'){header=k8;base=kf8Boundary;}
 }
 const compression=header.readUInt16BE(0),textLen=header.readUInt32BE(4),recCount=header.readUInt16BE(8),recSize=header.readUInt16BE(10),encoding=header.readUInt32BE(28);
 if(header.readUInt16BE(12)!==0||![1,2].includes(compression)||base+recCount>=n||textLen>35*1024*1024||recSize>65536||encoding!==65001)return null;
 let bytes=[];
 for(let i=1;i<=recCount;i++){
  const chunk=record(base+i);
  const decoded=compression===2?palmUnpack(chunk,recSize):chunk;
  // Kindle PalmDOC text records have trailing extra metadata: strip it.
  bytes.push(decoded.subarray(0,Math.min(recSize,decoded.length)));
 }
 const fullText=Buffer.concat(bytes);
 // A copied MOBI can have a valid BOOKMOBI header yet be truncated after its last
 // readable records. Refuse incomplete PalmDOC text instead of silently losing late highlights.
 if(fullText.length<textLen)return null;
 let text=fullText.subarray(0,textLen),format='mobi';
 const version=header.length>=0x28?header.readUInt32BE(0x24):0;
 if(version>=8&&header.length>=0x100){
  const fragIdx=header.readUInt32BE(0xF8),skelIdx=header.readUInt32BE(0xFC);
  if(fragIdx!==KF8_NULL&&skelIdx!==KF8_NULL){
   // If the AZW3 tables cannot be read, refuse the book rather than return shifted quotes.
   try{text=assembleKf8(text,readKf8Index(record,base+skelIdx),readKf8Index(record,base+fragIdx));format='azw3';}
   catch{return null;}
  }
 }
 return {title:metadata[503].trim(),author:String(metadata[100]||'').trim(),asin:String(metadata[113]||'').trim(),bytes:text,format};
}
function htmlEntities(t){return t.replace(/&(?:nbsp|amp|lt|gt|quot|apos|#(\d+)|#x([0-9a-f]+));/gi,(x,dec,hex)=>{
 if(dec||hex){const n=parseInt(dec||hex,hex?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):x;}
 return {'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"}[x.toLowerCase()]||x;
});}
function extractMobiHighlight(book,start,end){
 if(!book?.bytes||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>book.bytes.length||end-start>35000)return '';
 const buf=book.bytes;let a=start,b=end;
 // Kindle locations may fall inside UTF-8 multibyte codepoints.
 while(a>0&&(buf[a]&192)===128)a--;
 while(b<buf.length&&(buf[b]&192)===128)b++;
 let text=buf.subarray(a,b).toString('utf8');
 // The first offset can point into an HTML attribute; discard the attribute tail.
 const gt=text.indexOf('>'),lt=text.indexOf('<');
 if(gt>=0&&gt<45&&(lt===-1||lt>gt))text=text.slice(gt+1);
 text=htmlEntities(text.replace(/<[^>]*>/gs,'').replace(/\s+/g,' ').trim());
 return text.length>=2&&!text.includes('\uFFFD')?text:'';
}
function matchMobiRecord(book,record){
 const recAsin=String(record.asin||'').toLowerCase(),recGuid=String(record.guid||'').toLowerCase();
 // A conflicting MOBI ASIN is proof of a different edition: never fall back
 // to loose name matching, which could attach the wrong quote to a Kindle entry.
 if(book.asin&&recAsin)return book.asin.toLowerCase()===recAsin;
 if(recGuid){const prefix=recGuid.split(':')[0].replace(/[^a-z0-9]/g,'');
  const name=String(book.title||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return prefix.length>7&&name.startsWith(prefix);
 }
 return false;
}
// A Kindle NOTE can be anchored *inside* its highlighted text.  Observed
// KSDK records include [16765,16977] attached to highlight [16549,16977].
// The old equality test (highlight.end === note.start) silently lost it.
// Only accept a unique, fully-contained range from the same book edition;
// ambiguous or out-of-range notes are NEVER attached by nearest position.
function findNoteParent(note,highlights){
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 if(!integer(note?.start)||!integer(note?.end)||note.end<note.start)return null;
 const candidates=(highlights||[]).filter(h=>
  integer(h.start)&&integer(h.end)&&h.end>h.start&&
  (!h.guid||!note.guid||h.guid===note.guid)&&
  note.start>=h.start&&note.start<=h.end&&note.end>=note.start&&note.end<=h.end);
 return candidates.length===1?candidates[0]:null;
}
function annotationBooks(groups,mobiPaths=[]){
 const mobis=[];
 for(const file of mobiPaths){try{const parsed=getMobi(file);if(parsed)mobis.push(parsed);}catch{}}
 return groups.map(group=>{
  const mobi=mobis.find(m=>matchMobiRecord(m,group));
  const highlights=group.records.filter(r=>r.type==='highlight');
  const entries=[];
  for(const r of highlights){
   const text=mobi?extractMobiHighlight(mobi,r.start,r.end):'';
   if(!text)continue;
   entries.push({type:'highlight',text,location:r.start!=null?(r.end!=null?`#${r.start}-${r.end}`:`#${r.start}`):'',date:r.date,
    sourceKey:`kindle-sqlite:${group.asin}:${r.id}:highlight`});
  }
  const rawNotes=group.records.filter(r=>r.type==='note');
  const recovered=new Map(entries.filter(e=>e.type==='highlight').map(e=>[e.sourceKey,e]));
  let linkedNotes=0,unlinkedNotes=0;
  for(const r of rawNotes){
   const parent=findNoteParent(r,highlights);
   const parentHighlightKey=parent?`kindle-sqlite:${group.asin}:${parent.id}:highlight`:'';
   // Notes whose quote was not recovered, or whose location matches multiple
   // highlights, remain in KSDK only. No orphan note or blank book is created.
   if(!parentHighlightKey||!recovered.has(parentHighlightKey)){unlinkedNotes++;continue;}
   const location=r.end!=null?`#${r.end}`:'';
   entries.push({type:'note',text:r.text,location,date:r.date,parentHighlightKey,
    sourceKey:`kindle-sqlite:${group.asin}:${r.id}:note`});
   linkedNotes++;
  }
  return {title:mobi?.title||'',author:mobi?.author||'',asin:group.asin,guid:group.guid,entries,
   totals:{highlights:highlights.length,notes:rawNotes.length,
    recoveredHighlights:entries.filter(e=>e.type==='highlight').length,linkedNotes,unlinkedNotes}};
 });
}
module.exports={readAnnotations,getMobi,extractMobiHighlight,annotationBooks,matchMobiRecord,findNoteParent,unpackRecord,shortPos};
