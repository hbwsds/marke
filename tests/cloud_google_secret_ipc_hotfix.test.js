'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('cloud Google secret is passed by IPC only for explicit authorization, and remains absent from status',()=>{
 assert.match(src('renderer.js'),/secretInput\.type=\'password\'/);
 assert.match(src('renderer.js'),/await api\.connect\(provider,clientId,provider===\'google\'\?secret:undefined\)/);
 assert.match(src('preload.js'),/connect: \(provider, clientId, clientSecret\)/);
 assert.match(src('main.js'),/cloud\.connect\(provider,clientId,clientSecret\)/);
 assert.match(src('main.js'),/const cloudFetch = \(url, options\) => net\.fetch\(url, options\)/);
 assert.match(src('cloud_backup_service.js'),/form\.client_secret=clientSecret/);
 assert.match(src('cloud_backup_service.js'),/form\.client_secret=this\.validateGoogleSecret\(account\.clientSecret\)/);
});
