'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
class Element {
 constructor(tag,cls='',text=''){this.tag=tag;this.className=cls;this.textContent=text;this.children=[];this.attrs={};this.classList={add:(...x)=>{this.className+=' '+x.join(' ')}};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(key,value){this.attrs[key]=value;}
 addEventListener(key,callback){if(typeof callback!=='function')throw Error('event handler required');}
}
function find(node,predicate){return (predicate(node)?[node]:[]).concat(...(node.children||[]).map(ch=>find(ch,predicate)));}
const src=fs.readFileSync(path.join(__dirname,'..','renderer.js'),'utf8');
const snippet=src.slice(src.indexOf('function readerOAuthConfig(provider){'),src.indexOf('function renderLocalAccount(host)'));
function render(provider,config={}){
 const host=new Element('main');
 const env={host,cloudProvider:provider,cloudUiBusy:false,cloudFiles:[],cloudMessage:'',
  cloudState:{encryptionReady:true,google:{connected:false},onedrive:{connected:false}},
  notionState:{apiConnected:false,oauthConnected:false},notionMessage:'',
  window:{markeCloud:{},openKnotesNotion:{},MarkeReaderOAuthConfig:config},
  el:(tag,cls='',text='')=>new Element(tag,cls,text),
  settingsCard:(parent,text)=>{const e=new Element('section','preferences-card',text);parent.append(e);return e;},
  preferencesButton:(text,callback)=>{const e=new Element('button','btn',text);e.addEventListener('click',callback);return e;},
  cloudProviderLabel:p=>p==='google'?'Google Drive':'Microsoft OneDrive',
  displayCloudMessage:()=>{},localStorage:{setItem(){}},cloudAction:async()=>{},renderSettingsInto:()=>{},
  tr:x=>x,library:[],selected:null,confirm:()=>false,$:()=>({click(){}})};
 vm.runInNewContext(snippet+'\nrenderCloudBackup(host);renderReaderNotion(host);',env,{timeout:1000});
 return host;
}
test('reader sync page divides cloud and Notion with compact provider options',()=>{
 const root=render('google');
 const cards=find(root,x=>x.tag==='section'&&x.className.includes('reader-sync-card'));
 assert.equal(cards.length,2);
 const choices=find(root,x=>x.className.includes('reader-provider-choice'));
 assert.equal(choices.length,2);
 assert.equal(find(root,x=>x.tag==='details'&&x.className.includes('reader-sync-advanced')).length,2);
});
test('ordinary readers do not need Client ID visible before advanced details are expanded',()=>{
 const root=render('google');
 const advanced=find(root,x=>x.tag==='details'&&x.className.includes('reader-sync-advanced'));
 assert.ok(advanced.length>0);assert.ok(advanced.every(x=>!x.open));
 assert.ok(find(root,x=>x.tag==='button'&&x.textContent==='先下載本機 JSON 備份').length>0);
});
test('OneDrive self-setup uses client ID alone, never Google client secret',()=>{
 const root=render('onedrive');
 assert.equal(find(root,x=>x.tag==='input'&&x.type==='password').length,1); // Notion advanced token only.
 const id=find(root,x=>x.tag==='input'&&x.attrs['aria-label']==='OAuth Client ID');
 assert.equal(id.length,1);assert.equal(id[0].type,'text');
});
test('publisher provisioned IDs enable direct reader login without extra fields',()=>{
 const root=render('onedrive',{onedrive:{clientId:'01234567-89ab-cdef-0123-456789abcdef'}});
 assert.ok(find(root,x=>x.tag==='button'&&x.textContent==='連接 Microsoft OneDrive').length>0);
});
