'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const js=fs.readFileSync(path.join(__dirname,'..','renderer.js'),'utf8');
test('sidebar Kindle sync shows toast without duplicating result in the library status strip',()=>{
  assert.match(js,/const result=await scanConnectedKindle\(false,false\)/);
  assert.match(js,/if\(result\)quickSyncToast\(result\.message,!result\.ok\)/);
  assert.match(js,/async function scanConnectedKindle\(silent=false,showRailStatus=true\)/);
  assert.match(js,/if\(!silent&&showRailStatus\)setStatus\(message,true,4500\)/);
  assert.match(js,/if\(showRailStatus\|\|lastAutoBackupError\)setStatus\(message,!!lastAutoBackupError\)/);
});
test('Kindle scan keeps its normal status API for other entry points',()=>{
  assert.match(js,/scanConnectedKindle\(true\)/);
  assert.match(js,/if\(!silent&&showRailStatus\)setStatus\('正在尋找已連接的 Kindle/);
  assert.match(js,/quickSyncToastTimer=setTimeout\(\(\)=>\{toast.hidden=true;\},isError\?4500:5500\)/);
});
