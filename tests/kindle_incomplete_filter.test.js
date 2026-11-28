'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const read=x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8');
test('all app persistent data is under isolated TEST_ONLY userData',()=>{
 const m=read('main.js');
 assert.match(m,/app\.setPath\('userData', isolatedTestUserData\)/);
 assert.match(m,/Marke_Kindle_Integration_TEST_ONLY/);
 assert.doesNotMatch(m,/app\.setPath\('userData', legacyUserData\)/);
});
test('no incomplete Kindle SQLite books enter merge and fallback goes to Amazon Notebook',()=>{
 const r=read('renderer.js');
 assert.match(r,/!MarkeLabMobiBridge\.isDisplayableKindleScan/);
 assert.match(r,/if\(missing\.length\)showAmazonNotebookFallback/);
 assert.match(r,/read\.amazon\.co\.jp\/notebook/);
 assert.match(read('main.js'),/shell\.openExternal\('https:\/\/read\.amazon\.co\.jp\/notebook'\)/);
});
test('dedicated Lab integration asks permission and does not auto-write',()=>{
 const r=read('renderer.js');
 assert.match(r,/if\(!confirm\(summary\)\)return/);
 assert.match(r,/if\(plan\.noteConflict\)/);
 assert.match(r,/MarkeLabMobiBridge\.apply/);
 assert.match(r,/const ok=await save\(\)/);
});
