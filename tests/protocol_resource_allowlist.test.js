'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const main=fs.readFileSync(path.join(root,'main.js'),'utf8');
function allowedResources(){
 const start=main.indexOf("protocol.handle('openknotes',");
 assert.ok(start>=0,'custom protocol handler is registered');
 const end=main.indexOf('session.defaultSession.setPermissionRequestHandler',start);
 assert.ok(end>start,'protocol handler block found');
 const block=main.slice(start,end);
 const match=block.match(/if\s*\(\s*!\[(.*?)\]\.includes\(name\)\s*\)/s);
 assert.ok(match,'static custom-protocol resource allowlist found');
 return new Set([...match[1].matchAll(/'([^']+)'/g)].map(m=>m[1]));
}
test('every locally referenced renderer script and stylesheet is served by the custom openknotes protocol',()=>{
 const allowed=allowedResources();
 const referenced=[...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
 for(const file of referenced){
  if(/^(?:https?:|data:|#)/.test(file))continue;
  assert.ok(allowed.has(file),`${file} must be on the openknotes://local allowlist`);
  assert.ok(fs.statSync(path.join(root,file)).isFile(),`${file} must exist in release archive`);
 }
 assert.ok(allowed.has('lab_mobi_bridge.js'),'Lab bridge must be loadable');
 assert.ok(allowed.has('notebook_import.js'),'Amazon Notebook JSON adapter must be loadable');
});
test('Lab bridge registers its browser global before renderer accesses it',()=>{
 const context=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(root,'lab_mobi_bridge.js'),'utf8'),context,{filename:'lab_mobi_bridge.js'});
 assert.equal(typeof context.MarkeLabMobiBridge?.fromReviewedRows,'function');
 assert.equal(typeof context.MarkeLabMobiBridge?.isIncompleteLegacyKindle,'function');
});
test('both Amazon Notebook JSON and Lab SQLite import actions are wired',()=>{
 assert.match(html,/id="notebook-files"/);
 assert.match(html,/id="lab-import-reviewed"/);
 const renderer=fs.readFileSync(path.join(root,'renderer.js'),'utf8');
 assert.match(renderer,/\$\('notebook-files'\)\.addEventListener\('change'/);
 assert.match(renderer,/\$\('lab-import-reviewed'\)\.addEventListener\('click'/);
});
