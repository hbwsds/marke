'use strict';
// Strictly read-only adapter for hand-reviewed Marke Lab TEST_ONLY SQLite.
const fs=require('node:fs');
const path=require('node:path');
const LAB_ID=0x4d4c4142;
const NAME='Marke_Lab_TEST_ONLY.sqlite3';
function read(source){
 const selected=fs.realpathSync(source);
 if(path.basename(selected)!==NAME)throw Error('請選 Lab 專用測試書庫 Marke_Lab_TEST_ONLY.sqlite3');
 const st=fs.statSync(selected);
 if(!st.isFile()||st.size<100||st.size>75*1024*1024)throw Error('SQLite 大小異常');
 const folder=path.dirname(selected),marker=path.join(folder,'.marke_lab_TEST_ONLY.json');
 const conf=JSON.parse(fs.readFileSync(marker,'utf8'));
 if(conf.schema!=='marke-lab-test-library/0.3.3'||conf.db_name!==NAME||!conf.sandbox_uuid)
  throw Error('非 Marke v0.3.3/v0.3.4 實驗專用書庫，已拒絕');
 const {DatabaseSync}=require('node:sqlite');
 const db=new DatabaseSync(selected,{readOnly:true});
 try{
  if(db.prepare('PRAGMA application_id').get().application_id!==LAB_ID)throw Error('SQLite 應用識別不符');
  const check=db.prepare('PRAGMA quick_check').all();
  if(check.length!==1||Object.values(check[0])[0]!=='ok')throw Error('SQLite 完整性檢查未通過');
  const table=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='test_highlights'").get();
  if(!table)throw Error('缺少實驗畫線表');
  const fields=new Set(db.prepare('PRAGMA table_info(test_highlights)').all().map(x=>x.name));
  const wanted=['key','book_id','title','author','asin','annotation_id','note_id','start_pos','end_pos','quote_text','note_text','source_sha256','created_utc','modified_utc'];
  if(wanted.some(x=>!fields.has(x)))throw Error('Lab 資料結構不符');
  const count=db.prepare('SELECT COUNT(*) AS n FROM test_highlights').get().n;
  if(count>1000)throw Error('單次最多 1000 條，請分批');
  const rows=db.prepare('SELECT '+wanted.join(',')+' FROM test_highlights ORDER BY book_id, CAST(start_pos AS INTEGER)').all();
  return {rows,source:'Marke Lab manually reviewed TEST_ONLY',count};
 }finally{db.close();}
}
module.exports={read};
