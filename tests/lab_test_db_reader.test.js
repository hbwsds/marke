'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');const reader=require('../lab_test_db_reader');
function fixture(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'marke-lab-reader-'));
 const dbpath=path.join(root,'Marke_Lab_TEST_ONLY.sqlite3');
 fs.writeFileSync(path.join(root,'.marke_lab_TEST_ONLY.json'),JSON.stringify({schema:'marke-lab-test-library/0.3.3',db_name:'Marke_Lab_TEST_ONLY.sqlite3',sandbox_uuid:'123'}));
 const db=new DatabaseSync(dbpath);db.exec('PRAGMA application_id=1296843074');
 db.exec('CREATE TABLE test_highlights (key TEXT, book_id TEXT, title TEXT, author TEXT, asin TEXT, annotation_id TEXT, note_id TEXT, start_pos TEXT, end_pos TEXT, quote_text TEXT, note_text TEXT, source_sha256 TEXT, created_utc TEXT, modified_utc TEXT)');
 db.prepare('INSERT INTO test_highlights VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('B|highlight|kindle.highlight-1','B','Book','Writer','123','kindle.highlight-1',null,'1','23','Quote',null,'a'.repeat(64),'2026','2026');
 db.exec('PRAGMA application_id=1296843074');db.close();
 return {root,dbpath};
}
test('read exact marked LAB TEST_ONLY SQLite, never modify DB',()=>{
 const f=fixture();
 try{
  // Numeric id is the MLAB signature 0x4d4c4142.
  const before=fs.readFileSync(f.dbpath);
  const data=reader.read(f.dbpath);assert.equal(data.count,1);assert.equal(data.rows[0].title,'Book');
  const after=fs.readFileSync(f.dbpath);assert.deepEqual(after,before);
 }finally{fs.rmSync(f.root,{recursive:true,force:true});}
});
test('reject unmarked database even when tables appear correct',()=>{
 const f=fixture();try{fs.rmSync(path.join(f.root,'.marke_lab_TEST_ONLY.json'));assert.throws(()=>reader.read(f.dbpath));}
 finally{fs.rmSync(f.root,{recursive:true,force:true});}
});
