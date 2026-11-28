'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),fsp=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {scanKindleSqliteMtp}=require('../kindle_sqlite_mtp');
const {fakeKindle}=require('./helpers/fake_kindle_mtp');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('RC2: on MTP zero/unknown reported size, attempt safe local copy instead of skipping',()=>{
 const ps=source('kindle_sqlite_mtp_read.ps1');
 assert.match(ps,/function MtpSize/);
 assert.match(ps,/ExtendedProperty\('System\.Size'\)/);
 assert.match(ps,/if\(\$size -le 0\)\{\$unknown\+\+\}/);
 assert.doesNotMatch(ps,/if\(\$sz -le 0 -or \$sz -gt/);
 assert.match(ps,/\$attempted\+\+\s+\$name=/);
 assert.match(ps,/if\(\$expected -gt \$MaxBytes\)/);
 assert.match(ps,/HasMobiHeader/);
 assert.match(ps,/return \$false/);
 assert.match(ps,/mobiCopiedNames/);
 assert.match(ps,/\$folder\.CopyHere\(\$Item,1044\)/);
 assert.match(ps,/Emit 'copied' \$deviceName '' \$copied \$books\.Count/);
 // Pass 1 lists books without copying them; pass 2 copies only the requested ones.
 assert.match(ps,/\[ValidateSet\('list','copy'\)\]\[string\]\$Mode='list'/);
 assert.match(ps,/Emit 'listed' \$deviceName '' 0 \$books\.Count/);
 assert.match(ps,/\$book=\$byRel\[\$rel\]/);
});

test('RC2: show MTP discovery and copy counts instead of silently claiming all books are KFX',()=>{
 const r=source('renderer.js');
 assert.match(r,/documents 裡有 \$\{mtp\.found\} 本 MOBI／AZW3/);
 assert.match(r,/這次新複製 \$\{mtp\.copied\} 本/);
 assert.match(r,/複製失敗 \$\{mtp\.failed\} 本/);
 assert.match(r,/還有 \$\{mtp\.pending\} 本書這次來不及檢查/);
 assert.match(r,/Windows Shell 未列出 documents/);
 assert.match(r,/原書已取得，但尚無可核對引文/);
 assert.match(r,/openKindleImportPreview\(\{review,summary\}\)/);
 assert.match(r,/await window\.openKnotesBackups\.save/);
});

test('RC2: a copied MOBI is passed to parser, telemetry remains intact, and temporary PC copy is removed',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'marke-rc2-test-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 let seen=[];const calls=[];
 const exec=fakeKindle({device:'Kindle Demo',calls,failCopy:['Broken.mobi'],books:[
  {rel:'Own Book.mobi',data:Buffer.alloc(180,65)},{rel:'Broken.mobi',data:Buffer.alloc(180,66)},{rel:'Other.mobi',data:Buffer.alloc(180,67)}]});
 const result=await scanKindleSqliteMtp({forceWindows:true,exec,tmpRoot:temp,
  parser:()=>[{asin:'123',guid:'Book:AB12',records:[{type:'highlight'}]}],
  readBook:file=>/Own Book\.mobi$/.test(file)?{asin:'123',title:'Own Book'}:{asin:'999',title:'Other'},
  converter:(groups,mobiFiles)=>{seen=mobiFiles;return [{title:'Own Book',author:'Somebody',asin:'123',entries:[],totals:{highlights:0,notes:0,recoveredHighlights:0}}];}});
 assert.equal(result.found,true);
 // Even a failed partial copy with nonzero bytes must not reach the parser.
 assert.equal(seen.length,1);
 assert.match(seen[0],/Own Book\.mobi$/);
 assert.equal(result.mobiCopied,1);
 assert.deepEqual(result.mtpDetails,{found:3,annotated:1,reused:0,copied:1,checked:2,failed:1,tooLarge:0,unknownSize:0,pending:0,ready:1,unresolved:0});
 assert.deepEqual(calls.map(c=>c.mode),['list','copy']);
 assert.equal(fs.readdirSync(temp).length,0);
});

test('RC2: if Windows Shell sees no MOBI, diagnostic is explicit and no book is guessed',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'marke-rc2-zero-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const exec=fakeKindle({device:'Kindle',books:[]});
 const res=await scanKindleSqliteMtp({forceWindows:true,exec,tmpRoot:temp,parser:()=>[],converter:()=>[]});
 assert.equal(res.found,true);
 assert.equal(res.mobiCopied,0);
 assert.equal(res.mtpDetails.found,0);
 assert.equal(res.totals.recoveredHighlights,0);
});

test('release: official profile and version 0.18.0 (RC isolated folders retired)',()=>{
 const m=source('main.js'),pkg=require('../package.json');
 assert.doesNotMatch(m,/Marke_v0180_RC1_USERDATA_ONLY|Marke_v0180_RC1_Chromium_ONLY/);
 assert.match(source('profile_dir.js'),/LEGACY_FOLDER = 'Open Knotes'/);
 assert.equal(pkg.version,'0.18.0');
 assert.match(source('index.html'),/rail-version">0\.18\.0</);
});
