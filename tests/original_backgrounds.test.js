'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const card=require('../share_card');
const fs=require('node:fs'),path=require('node:path');
test('four redesigned themes retain their stable IDs but have original design descriptors',()=>{
  const themes=Object.fromEntries(card.THEMES.map(t=>[t.id,t]));
  assert.deepEqual(['night','minimal','mountain','teal'].filter(id=>!themes[id]),[]);
  for(const id of ['night','minimal','mountain','teal']){
    assert.ok(themes[id].swatch.includes('gradient('));
    assert.ok(themes[id].description.length>=8);
  }
});
test('backgrounds are generated procedurally, without bundled Knotes image assets',()=>{
  const js=fs.readFileSync(path.join(__dirname,'../share_card.js'),'utf8');
  assert.match(js,/function paintBackground\(/);
  assert.match(js,/function grain\(/);
  assert.match(js,/function softSpot\(/);
  assert.doesNotMatch(js,/https?:\/\//);
  assert.equal(typeof card.paintBackground,'function');
});
