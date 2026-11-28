'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const renderer=fs.readFileSync(path.join(root,'renderer.js'),'utf8');
const styles=fs.readFileSync(path.join(root,'styles.css'),'utf8');
test('sage theme appears alongside existing light and dark modes',()=>{
  assert.match(renderer,/\['light','淺色'\],\['sage','🌿 護眼綠'\],\['dark','深色'\]/);
  assert.match(renderer,/\['light','sage','dark'\]\.includes\(choice\)/);
  assert.match(renderer,/localStorage\.setItem\('open-knotes-theme',k\)/);
});
test('sage theme recolors main reading regions without changing share card output',()=>{
  for(const selector of ['.icon-rail','.reading-unit','.reading-unit-notes','.bookbtn.active','.book-tab.active','.preferences-row']){
    assert.ok(styles.includes(`[data-theme="sage"] ${selector}`),`missing ${selector}`);
  }
  assert.ok(!fs.readFileSync(path.join(root,'share_card.js'),'utf8').includes('sage'));
});
