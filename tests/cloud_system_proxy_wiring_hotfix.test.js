'use strict';
const {test} = require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
test('Cloud backups and Notion use the Chromium proxy-aware networking channel',()=>{
  const main=fs.readFileSync(path.join(__dirname,'..','main.js'),'utf8');
  assert.match(main,/const cloudFetch\s*=\s*\(url,\s*options\)\s*=>\s*net\.fetch\(url,\s*options\)/);
  assert.match(main,/new CloudBackupService\(\{app,safeStorage,shell,fetchImpl:cloudFetch\}\)/);
  assert.match(main,/new NotionService\(\{app,safeStorage,fetchImpl:cloudFetch\}\)/);
});
