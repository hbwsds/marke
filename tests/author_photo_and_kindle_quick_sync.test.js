
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const Sections=require('../section_data');
const sample='data:image/jpeg;base64,'+Buffer.from('sample image data').toString('base64');
test('author images are normalized, retained and safely ignored when invalid',()=>{
 const orig=Sections.normalizeWorkspace({collections:[],authorImages:{'  Test Author  ':{src:sample,shape:'portrait'},'Other':{src:'javascript:danger',shape:'square'}}});
 assert.equal(orig.authorImages['test author'].shape,'portrait');
 assert.equal(orig.authorImages['test author'].src,sample);
 assert.equal(Object.hasOwn(orig.authorImages,'other'),false);
 assert.equal(Sections.normalizeWorkspace(orig).authorImages['test author'].src,sample);
 assert.deepEqual(Object.keys(Sections.normalizeWorkspace({}).authorImages),[]);
});
test('author photo upload uses the existing native image dialog and local backup workspace',()=>{
 const js=read('renderer.js');assert.match(js,/function renderAuthors\(host\)/);
 assert.match(js,/window\.openKnotesAuthor\?\.chooseImage/);
 assert.match(read('main.js'),/author:choose-image/);
 assert.match(read('preload.js'),/author:choose-image/);
 assert.match(js,/window\.MarkeImageEditor\.authorModal/);
 assert.match(js,/workspace\.authorImages\[key\]/);
 assert.match(js,/authorImages:incoming\.authorImages/);
 assert.match(read('section_data.js'),/authorImages:\s*normalizeAuthorImages/);
 assert.match(js,/function makePayload/);
});
test('one-click quick Kindle scan wired to existing deduplicating pipeline',()=>{
 const html=read('index.html'),js=read('renderer.js');
 assert.match(html,/id="kindle-quick-sync"/);
 assert.match(js,/addEventListener\('click',quickSyncKindle\)/);
 assert.match(js,/await scanConnectedKindle\(false,false\)/);
 assert.match(js,/mergeBooks\(parsed\.books,\{notify:true\}\)/);
 assert.match(js,/if\(result\.entriesAdded\|\|result\.booksAdded\|\|matchedChapters\)await save\(\)/);
 assert.ok(read('main.js').includes('My Clippings.txt'));
});
test('legacy profile store and app origin are unchanged',()=>{
 assert.match(read('main.js'),/app\.setPath\('userData', legacyUserData\)/);
 assert.match(read('renderer.js'),/indexedDB\.open\('OpenKnotes_Reader',2\)/);
 assert.equal(require('../package.json').version,'0.15.0');
});
test('author cropper offers both square and portrait, plus drag and zoom',()=>{
 const editor=require('../image_editor');assert.equal(typeof editor.authorModal,'function');
 const js=read('image_editor.js');
 for(const feature of ['portrait','square','pointermove','zoom','toDataURL'])assert.ok(js.includes(feature));
});
