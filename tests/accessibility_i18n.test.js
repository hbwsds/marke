'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('24 px bold reading mode option is persisted and only applies to reading content',()=>{
  const js=read('renderer.js'),css=read('styles.css');
  assert.match(js,/\[14,16,18,24\]/);
  assert.match(js,/dataset\.readerLarge=font===24\?'true':'false'/);
  assert.match(css,/data-reader-large="true"/);
  assert.match(css,/font-size:24px!important/);
  assert.match(css,/font-weight:700!important/);
  assert.match(css,/\.book-review-text/);
  assert.match(css,/\.reading-unit \.entry\.note \.txt/);
});
test('language selector has four independent interface language options',()=>{
  const js=read('renderer.js'),html=read('index.html'),main=read('main.js');
  for(const lang of ['zh-Hant','en','ja','sv'])assert.ok(js.includes(`'${lang}'`));
  assert.match(html,/src="i18n\.js"/);
  assert.match(main,/'i18n\.js'/);
  assert.match(js,/\.setLanguage\(localeSelect\.value\)/);
  assert.match(read('i18n.js'),/marke-ui-language-v1/);
  assert.match(js,/indexedDB\.open\('OpenKnotes_Reader',2\)/);
});
test('translation texts are available for English, Japanese and Swedish',()=>{
  const messages={};
  const storage=new Map();
  const ctx={window:messages,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},document:{documentElement:{lang:'',dataset:{}},addEventListener(){}},MutationObserver:class{},NodeFilter:{SHOW_TEXT:4}};
  vm.runInNewContext(read('i18n.js'),ctx);
  const i18n=messages.MarkeI18n;
  for(const [lang,expected] of [['en','Preferences'],['ja','設定'],['sv','Inställningar']]){
   i18n.setLanguage(lang);
   assert.equal(i18n.t('偏好設定'),expected);
   assert.notEqual(i18n.t('正文大小'),'正文大小');
   assert.notEqual(i18n.t('介面語言'),'介面語言');
   assert.equal(i18n.t('User book title that should stay intact'),'User book title that should stay intact');
  }
  assert.equal(storage.get('marke-ui-language-v1'),'sv');
  i18n.setLanguage('zh-Hant');assert.equal(i18n.t('偏好設定'),'偏好設定');
});
