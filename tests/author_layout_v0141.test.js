'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('author portrait renders left of author metadata',()=>{
 const js=read('renderer.js');
 const start=js.indexOf('function renderAuthors(host)');
 const end=js.indexOf('function renderTagView(host)', start);
 const chunk=js.slice(start,end);
 assert.match(chunk,/const profile=el\('div','author-photo-panel'\)/);
 assert.match(chunk,/const heading=sectionHeader\(author\.name/);
 assert.match(chunk,/head\.append\(profile,heading\)/);
 assert.match(chunk,/host\.append\(head\);[\s\S]*appendBookTiles\(host,author\.books\)/);
 assert.match(chunk,/chooseAuthorPhoto\(author\.name\)/);
 assert.match(chunk,/authorPhotoPlaceholder\(\)/);
});

test('author profile responsive grid keeps photo left, title right and avoids mobile overflow',()=>{
 const css=read('styles.css');
 assert.match(css,/\.author-profile-heading\{display:grid;grid-template-columns:144px minmax\(0,1fr\)/);
 assert.match(css,/\.author-profile-heading \.section-head\{grid-column:2;grid-row:1/);
 assert.match(css,/\.author-photo-panel\{grid-column:1;grid-row:1/);
 assert.match(css,/@media\(max-width:440px\)/);
});

test('author layout update preserves store paths and author cropping',()=>{
 assert.match(read('renderer.js'),/indexedDB\.open\('OpenKnotes_Reader',2\)/);
 assert.match(read('main.js'),/app\.setPath\('userData', legacyUserData\)/);
 assert.match(read('renderer.js'),/window\.MarkeImageEditor\.authorModal/);
 assert.equal(require('../package.json').version,'0.15.0');
});
