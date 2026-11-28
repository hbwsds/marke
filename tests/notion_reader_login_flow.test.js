'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {NotionService}=require('../notion_service');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const PAGE_ONE='1a111111-1111-4111-8111-111111111111';
const PAGE_TWO='2b222222-2222-4222-8222-222222222222';

test('OAuth destination lookup only returns minimal page titles and IDs, not credentials',async()=>{
  const svc=new NotionService({app:{getPath:()=>'/tmp/unused'},safeStorage:{}});
  let transport;
  svc.request=async(token,method,url,body)=>{
    transport={token,method,url,body};
    return {results:[
      {object:'page',id:PAGE_ONE,properties:{title:{type:'title',title:[{plain_text:'讀者的 書摘'}]}},secret:'sensitive page data'},
      {object:'database',id:'db',title:[{plain_text:'Not a page'}]},
      {object:'page',id:PAGE_TWO,properties:{Name:{type:'title',title:[{plain_text:'備份'}]}},in_trash:false},
      {object:'page',id:'3c333333-3333-4333-8333-333333333333',in_trash:true}
    ]};
  };
  const pages=await svc.oauthPageChoices('fake-short-lived-test-token');
  assert.deepEqual(pages,[{id:PAGE_ONE,title:'讀者的 書摘'},{id:PAGE_TWO,title:'備份'}]);
  assert.equal(transport.method,'POST');assert.equal(transport.url,'/search');
  assert.equal(transport.token,'fake-short-lived-test-token');
  assert.equal(JSON.stringify(pages).includes('fake-short-lived-test-token'),false);
  assert.equal(JSON.stringify(pages).includes('sensitive'),false);
});

test('Notion reader OAuth flow is connected end-to-end, page choice completes only in main',()=>{
  const main=read('main.js'),preload=read('preload.js'),ui=read('renderer.js');
  assert.match(preload,/oauthComplete: page => ipcRenderer.invoke\('notion:oauth-complete',page\)/);
  assert.match(main,/ipcMain.handle\('notion:oauth-complete'/);
  assert.match(main,/pendingNotionApproval/);
  assert.match(main,/NOTION_APPROVAL_MAX_AGE_MS=10\*60\*1000/);
  assert.match(main,/if\(!authorized\(event\)\)throw Error\('不允許的來源'\)/);
  assert.match(main,/notion.connectOAuth\(\{\.\.\.approval.credentials,parent:page\}\)/);
  assert.match(ui,/notionReaderCheckAuthorization/);
  assert.match(ui,/使用 Notion 登入/);
  assert.match(ui,/確認頁面並完成連接/);
  assert.match(ui,/改用另一個 Notion 帳號登入/);
  assert.match(ui,/readerAdvanced\(card,'進階 · 使用 Notion 內部連接密鑰'/);
});

test('OAuth remains manual export only; no background upload after reader authorization',()=>{
  const main=read('main.js'),service=read('notion_service.js');
  assert.match(main,/if\(mode==='oauth'&&!manual\)throw Error/);
  assert.match(service,/if\(mode!=='api'\|\|!this.config.enabled/);
  assert.match(service,/encryptedToken/);
});
