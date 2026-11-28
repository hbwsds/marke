'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'..');const poster=require('../poster_engine.js');
test('v0.13.6 adds four original editorial poster templates without losing any existing template',()=>{
 const ids=poster.TEMPLATES.map(t=>t.id);
 for(const id of ['poster-minimal','poster-vertical','poster-photo','poster-circle','poster-lyric','poster-column','poster-collage'])assert.ok(ids.includes(id),id);
 assert.equal(new Set(ids).size,7);
 for(const id of ['poster-circle','poster-lyric','poster-column','poster-collage'])assert.ok(poster.EDITORIAL_IDS.has(id));
});
test('poster image source is cover by default and allows upload or none, with bounded photo transformations',()=>{
 assert.equal(poster.configure().imageMode,'cover');
 assert.equal(poster.configure({imageMode:'upload'}).imageMode,'upload');
 assert.equal(poster.configure({imageMode:'none'}).imageMode,'none');
 assert.equal(poster.configure({imageMode:'unexpected'}).imageMode,'cover');
 assert.equal(poster.configure({zoom:1000,panX:-1000,panY:1000}).zoom,4);
});
test('HTML has user-facing cover upload and reset controls, while the old local database remains unchanged',()=>{
 const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
 const js=fs.readFileSync(path.join(base,'renderer.js'),'utf8');
 for(const id of ['poster-image-mode','poster-pick-image','poster-clear-image','poster-reset-image','poster-image-status'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(js,/activePosterImage/);assert.match(js,/indexedDB\.open\('OpenKnotes_Reader',2\)/);
 assert.equal(require('../package.json').version,'0.15.0');
});
