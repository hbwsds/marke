'use strict';
const { app, BrowserWindow, protocol, net, session, ipcMain, shell, Menu, dialog, clipboard, nativeImage, safeStorage } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {scanKindleCovers} = require('./kindle_covers');
const {lookupOnlineCover,lookupAmazonCover,lookupNotebookCover} = require('./online_covers');
const {scanKindleMtp} = require('./kindle_mtp');
const {scanKindleSqliteMtp,parseKindleSqliteFile} = require('./kindle_sqlite_mtp');
const {NotionService} = require('./notion_service');
const {makeClient:makeNotionOAuthClient}=require('./notion_oauth_client');
const {CloudBackupService} = require('./cloud_backup_service');
const {readGoogleDesktopOAuthConfig} = require('./google_desktop_oauth_config');
// Release profile: %APPDATA%\Marke, set before ready. A library from before 0.18.0
// (%APPDATA%\Open Knotes, the project's earlier name) is copied over on the first
// start and the old folder is kept as a backup (see profile_dir.js). IndexedDB stays
// in the same folder (default sessionData), and the internal openknotes:// origin is
// unchanged, so the stored books, highlights and notes come along as they are.
const {resolveProfileDir} = require('./profile_dir');
const profile = resolveProfileDir(app.getPath('appData'));
if (profile.error) console.warn('Märke: could not copy the Open Knotes library; using it in place this time.', profile.error);
app.setPath('userData', profile.dir);
app.setName('Märke');
const BookActions = require('./book_actions');
const AmazonRegions = require('./amazon_regions');
// Copies of Kindle books that carry highlights, plus an index of which Kindle file is which book,
// so later USB scans only copy books that are new or changed.
const kindleBookCacheDir = () => path.join(app.getPath('userData'), 'kindle-book-cache');
// Use Chromium networking for cloud APIs so OAuth token exchange and uploads follow
// the same system proxy settings as the browser. Keep secrets in the main process.
const cloudFetch = (url, options) => net.fetch(url, options);
const notion = new NotionService({app,safeStorage,fetchImpl:cloudFetch});
const notionOAuth=makeNotionOAuthClient({fetchImpl:cloudFetch,shell});
// A newly authorized credential is held in memory only while the reader chooses
// a destination page. No OAuth credentials are ever sent to the renderer.
let pendingNotionApproval=null;
const NOTION_APPROVAL_MAX_AGE_MS=10*60*1000;
function getPendingNotionApproval(){
  if(pendingNotionApproval&&Date.now()-pendingNotionApproval.createdAt>NOTION_APPROVAL_MAX_AGE_MS)
    pendingNotionApproval=null;
  return pendingNotionApproval;
}

const cloud = new CloudBackupService({app,safeStorage,shell,fetchImpl:cloudFetch});
// v0.8: validate the generated PNG before writing or copying.
function validatedPngData(dataUrl) {
  if (typeof dataUrl !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl))
    throw Error('分享圖片格式不是 PNG');
  if (dataUrl.length > 18 * 1024 * 1024) throw Error('分享圖片過大');
  const buffer=Buffer.from(dataUrl.slice('data:image/png;base64,'.length),'base64');
  if (buffer.length < 33 || buffer.length > 12*1024*1024 ||
      !buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
      buffer.toString('ascii',12,16)!=='IHDR') throw Error('PNG 資料不正確');
  const w=buffer.readUInt32BE(16),h=buffer.readUInt32BE(20);
  if(w<320||h<320||w>2400||h>3600||w*h>8e6)throw Error('PNG 尺寸不正確');
  return buffer;
}


// Browser storage stays in the app's existing default userData directory; do not rename it.
const backupFilePrefix = 'open-knotes-auto-';
let backupQueue = Promise.resolve();
function backupDir() { return path.join(app.getPath('userData'), 'backups'); }
function authorized(event) { return event.senderFrame?.url === 'openknotes://local/index.html'; }
async function writeBackup(serialized) {
  if (typeof serialized !== 'string' || Buffer.byteLength(serialized, 'utf8') > 45 * 1024 * 1024)
    throw new Error('備份資料格式不正確或超過 45 MB');
  const obj = JSON.parse(serialized);
  if (!obj || !Array.isArray(obj.books) || obj.books.length > 100000)
    throw new Error('備份內容缺少書庫');
  const folder = backupDir();
  await fs.mkdir(folder, { recursive: true });
  const d = new Date().toISOString().replace('T','_').replace(/[:.]/g,'-').replace('Z','');
  const filename = `${backupFilePrefix}${d}-${process.pid}.json`;
  const dest = path.join(folder, filename);
  const tmp = path.join(folder, filename + '.' + process.pid + '.tmp');
  try {
    await fs.writeFile(tmp, serialized, { encoding: 'utf8', flag: 'w' });
    await fs.rename(tmp, dest);
  } finally { await fs.rm(tmp, { force: true }).catch(() => {}); }
  // Keep the most recent 24 snapshots, to allow recovery from accidental edits/deletion.
  const all = (await fs.readdir(folder)).filter(x => /^open-knotes-auto-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}-\d+\.json$/.test(x)).sort().reverse();
  for (const old of all.slice(24)) await fs.rm(path.join(folder, old), { force: true });
  return { ok:true, filename, folder };
}


// A stable, isolated origin ensures IndexedDB works across app updates.
protocol.registerSchemesAsPrivileged([{
  scheme: 'openknotes',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
}]);

async function chooseLocalImage(event,title) {
    if (!authorized(event)) throw Error('不允許的請求來源');
    const win = BrowserWindow.fromWebContents(event.sender);
    const choice = await dialog.showOpenDialog(win, {
      title,
      properties: ['openFile'],
      filters: [{name:'圖片',extensions:['png','jpg','jpeg','webp','gif']}]
    });
    if (choice.canceled || !choice.filePaths?.[0]) return {canceled:true};
    const target = choice.filePaths[0];
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size === 0 || stat.size > 5 * 1024 * 1024)
      throw Error('圖片必須小於 5 MB');
    const data = await fs.readFile(target);
    const isPng = data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const isJpeg = data[0]===0xff && data[1]===0xd8 && data[2]===0xff;
    const isGif = data.subarray(0,6).toString('ascii').match(/^GIF8[79]a$/);
    const isWebp = data.subarray(0,4).toString('ascii')==='RIFF' && data.subarray(8,12).toString('ascii')==='WEBP';
    const mime = isPng?'image/png':isJpeg?'image/jpeg':isGif?'image/gif':isWebp?'image/webp':null;
    if (!mime) throw Error('不支援此圖片格式，請使用 PNG、JPG、GIF 或 WebP');
    return {dataUrl:'data:'+mime+';base64,'+data.toString('base64')};
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 780, minHeight: 500,
    title: 'Märke · 書痕',
    icon: path.join(__dirname, 'assets', 'marke-icon.ico'),
    backgroundColor: '#f5f7f8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== 'openknotes://local/index.html') event.preventDefault();
  });
  win.loadURL('openknotes://local/index.html');
}

app.whenReady().then(async () => {
  await notion.init();
  await cloud.init();
  ipcMain.handle('cloud:status',event=>{if(!authorized(event))throw Error('不允許的來源');return cloud.status();});
  ipcMain.handle('cloud:connect',(event,provider,clientId,clientSecret)=>{if(!authorized(event))throw Error('不允許的來源');return cloud.connect(provider,clientId,clientSecret);});
  // Re-authorize with a desktop OAuth application that the user previously
  // registered in Google Cloud. Never attempt to break DPAPI-encrypted legacy
  // tokens; open Google's system browser and obtain a fresh grant instead.
  ipcMain.handle('cloud:connect-google-desktop-json',async event=>{
    if(!authorized(event))throw Error('不允許的來源');
    const parent=BrowserWindow.fromWebContents(event.sender);
    const chosen=await dialog.showOpenDialog(parent,{
      title:'選擇 Google Cloud 下載的桌面 OAuth 用戶端 JSON',
      properties:['openFile'],
      filters:[{name:'Google OAuth 桌面應用程式 JSON',extensions:['json']}]
    });
    if(chosen.canceled||!chosen.filePaths?.[0])return {canceled:true};
    const {clientId,clientSecret}=await readGoogleDesktopOAuthConfig(chosen.filePaths[0]);
    // Credentials from the local file stay entirely in Electron's main
    // process. The only IPC return value is cloud.status() (no tokens/secrets).
    const status=await cloud.connect('google',clientId,clientSecret);
    return {canceled:false,status};
  });
  ipcMain.handle('cloud:reuse-existing',async(event,provider)=>{
    if(!authorized(event))throw Error('不允許的來源');
    if(!['google','onedrive'].includes(provider))throw Error('無效的雲端服務');
    const parent=BrowserWindow.fromWebContents(event.sender);
    const appData=app.getPath('appData');
    // A deliberately shallow search only for this app's old encrypted auth filename.
    // Never scan backups, books or arbitrary user files, and never read credentials
    // before the owner explicitly approves reusing the selected profile.
    const matches=[];
    let folders=[];
    try{folders=await fs.readdir(appData,{withFileTypes:true});}catch{}
    for(const folder of folders.slice(0,300)){
      if(!folder.isDirectory()||!/marke|mär|knote/i.test(folder.name))continue;
      const target=path.join(appData,folder.name,'marke-cloud-credentials.json');
      if(path.resolve(target)===path.resolve(cloud.filename))continue;
      try{const stat=await fs.stat(target);if(stat.isFile()&&stat.size>=20&&stat.size<512*1024)matches.push({target,mtime:stat.mtimeMs});}catch{}
    }
    matches.sort((a,b)=>b.mtime-a.mtime);
    let selected='';
    if(matches.length){
      const choice=await dialog.showMessageBox(parent,{
        type:'question',buttons:['沿用找到的登入','手動選擇授權檔','取消'],defaultId:0,cancelId:2,noLink:true,
        title:'已找到舊版 Marke 登入資料',
        message:`在舊版 Marke 中找到本機加密授權。是否沿用 ${provider==='google'?'Google Drive':'OneDrive'} 登入？`,
        detail:'只讀取加密 OAuth 憑證，不會複製舊書庫或修改舊版設定。登入狀態會先向官方平台驗證。'
      });
      if(choice.response===2)return {canceled:true};
      if(choice.response===0)selected=matches[0].target;
    }
    if(!selected){
      const chosen=await dialog.showOpenDialog(parent,{
        title:'選擇舊版 Marke 的本機加密 OAuth 授權檔',
        defaultPath:appData,properties:['openFile'],
        filters:[{name:'Marke 本機加密雲端授權檔',extensions:['json']}]
      });
      if(chosen.canceled||!chosen.filePaths?.[0])return {canceled:true};
      selected=chosen.filePaths[0];
      const decision=await dialog.showMessageBox(parent,{
        type:'question',buttons:['確認沿用','取消'],defaultId:1,cancelId:1,noLink:true,
        title:'確認沿用舊版雲端登入',
        message:`只將這份檔案中的 ${provider==='google'?'Google Drive':'OneDrive'} 授權遷入目前的書痕？`,
        detail:'原本的登入資料及書庫保持不變；只在本機讀取並重新加密保存授權。'
      });
      if(decision.response!==0)return {canceled:true};
    }
    const status=await cloud.reuseExistingConnection(provider,selected);
    return {canceled:false,status};
  });
  ipcMain.handle('cloud:disconnect',(event,provider)=>{if(!authorized(event))throw Error('不允許的來源');return cloud.disconnect(provider);});
  ipcMain.handle('cloud:list',(event,provider)=>{if(!authorized(event))throw Error('不允許的來源');return cloud.list(provider);});
  ipcMain.handle('cloud:upload',(event,provider,serialized)=>{if(!authorized(event))throw Error('不允許的來源');return cloud.upload(provider,serialized);});
  ipcMain.handle('cloud:read',(event,provider,fileId)=>{if(!authorized(event))throw Error('不允許的來源');return cloud.read(provider,fileId);});
  ipcMain.handle('cloud:download',(event,provider,fileId)=>{if(!authorized(event))throw Error('不允許的來源');return cloud.saveLocal(provider,fileId,BrowserWindow.fromWebContents(event.sender),dialog);});
  ipcMain.handle('notion:oauth-start',event=>{
    if(!authorized(event))throw Error('不允許的來源');
    pendingNotionApproval=null;
    return notionOAuth.start();
  });
  ipcMain.handle('notion:oauth-finish',async(event,parent)=>{
    if(!authorized(event))throw Error('不允許的來源');
    const existing=getPendingNotionApproval();
    if(existing)return {status:'choose_page',pages:existing.pages,warning:existing.warning};
    const result=await notionOAuth.finish();
    if(result.status!=='authorized')return result;
    // Backwards compatibility for the old explicit-page client.
    if(parent)return {status:'connected',notion:await notion.connectOAuth({...result,parent})};
    const approval={credentials:{access_token:result.access_token,refresh_token:result.refresh_token},
      createdAt:Date.now(),pages:[],warning:''};
    // Network failure to list pages must NOT lose the authorized token.
    // The user can still paste an explicitly shared page URL as a fallback.
    try{approval.pages=await notion.oauthPageChoices(result.access_token);}
    catch(e){approval.warning='頁面清單讀取失敗，可改為手動貼上已授權頁面的網址：'+String(e.message||e).slice(0,130);}
    pendingNotionApproval=approval;
    const clearTimer=setTimeout(()=>{
      if(pendingNotionApproval===approval)pendingNotionApproval=null;
    },NOTION_APPROVAL_MAX_AGE_MS);
    clearTimer.unref?.();
    return {status:'choose_page',pages:approval.pages,warning:approval.warning};
  });
  ipcMain.handle('notion:oauth-complete',async(event,page)=>{
    if(!authorized(event))throw Error('不允許的來源');
    const approval=getPendingNotionApproval();
    if(!approval)throw Error('登入階段已逾時，請重新連接 Notion');
    if(typeof page!=='string'||page.length>400)throw Error('請選擇有效的目標頁面');
    // connectOAuth verifies that the chosen page is accessible to this token,
    // and only then persists the encrypted credential to the isolated profile.
    const result=await notion.connectOAuth({...approval.credentials,parent:page});
    pendingNotionApproval=null;
    return {status:'connected',notion:result};
  });
  ipcMain.handle('notion:oauth-cancel',event=>{
    if(!authorized(event))throw Error('不允許的來源');
    pendingNotionApproval=null;
    return notionOAuth.cancel();
  });
  ipcMain.handle('notion:status', event => {if(!authorized(event)) throw Error('不允許的來源');return notion.status();});
  ipcMain.handle('notion:connect', (event, data) => {if(!authorized(event)) throw Error('不允許的來源');return notion.connect(data);});
  ipcMain.handle('notion:enable', (event, on) => {if(!authorized(event)) throw Error('不允許的來源');return notion.enable(on);});
  ipcMain.handle('notion:disconnect', event => {if(!authorized(event)) throw Error('不允許的來源');return notion.disconnect();});
  ipcMain.handle('notion:sync', (event, books, manual, mode='api') => {if(!authorized(event)) throw Error('不允許的來源');if(!['api','oauth'].includes(mode))throw Error('無效的 Notion 授權方式');if(mode==='oauth'&&!manual)throw Error('Notion OAuth 不允許自動匯出');return notion.sync(books,Boolean(manual),mode);});
  ipcMain.handle('notion:sync-single', (event, book, mode) => {
    if(!authorized(event))throw Error('不允許的來源');
    if(!['api','oauth'].includes(mode))throw Error('無效的 Notion 授權方式');
    if(!book||typeof book.id!=='string'||!Array.isArray(book.entries)||book.deletedAt)throw Error('請選擇有效的單本書籍');
    return notion.sync([book],true,mode);
  });
  // Reuse one validated native image picker, with separate titles for avatar and author photographs.
  ipcMain.handle('profile:choose-image',event=>chooseLocalImage(event,'選擇 Märke 個人頭像'));
  ipcMain.handle('author:choose-image',event=>chooseLocalImage(event,'選擇 Märke 作者照片'));
  ipcMain.handle('poster:choose-image', async (event) => {
    if (!authorized(event)) throw Error('不允許的請求來源');
    const win = BrowserWindow.fromWebContents(event.sender);
    const choice = await dialog.showOpenDialog(win, {
      title: '選擇 Märke 海報背景圖片', properties: ['openFile'],
      filters: [{name:'圖片',extensions:['png','jpg','jpeg','webp','gif']}]
    });
    if (choice.canceled || !choice.filePaths?.[0]) return {canceled:true};
    const target=choice.filePaths[0],stat=await fs.stat(target);
    if (!stat.isFile() || !stat.size || stat.size>6*1024*1024) throw Error('背景圖片必須小於 6 MB');
    const data=await fs.readFile(target);
    const isPng=data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const isJpeg=data[0]===0xff&&data[1]===0xd8&&data[2]===0xff;
    const isGif=/^GIF8[79]a$/.test(data.subarray(0,6).toString('ascii'));
    const isWebp=data.subarray(0,4).toString('ascii')==='RIFF'&&data.subarray(8,12).toString('ascii')==='WEBP';
    const mime=isPng?'image/png':isJpeg?'image/jpeg':isGif?'image/gif':isWebp?'image/webp':null;
    if(!mime)throw Error('背景圖片格式不支援');
    return {dataUrl:`data:${mime};base64,${data.toString('base64')}`};
  });
  // v0.13.0: no native Edit / View menu bar; shortcuts remain handled by Chromium.
  Menu.setApplicationMenu(null);
  // Locally render the selected book to PDF; no network calls and no remote HTML.
  ipcMain.handle('book:save-pdf', async(event, rawBook, suggestedName) => {
    if(!authorized(event))throw Error('不允許的來源');
    if(!rawBook || typeof rawBook.title!=='string' || !Array.isArray(rawBook.entries) || rawBook.entries.length>20000)
      throw Error('書籍資料格式不正確');
    const lightweight={title:rawBook.title.slice(0,200),author:String(rawBook.author||'').slice(0,120),reviewText:String(rawBook.reviewText||'').slice(0,50000),entries:rawBook.entries.map(e=>({
      type:e.type==='note'?'note':'highlight',text:String(e.text||'').slice(0,40000),chapter:String(e.chapter||'').slice(0,500),
      date:String(e.date||'').slice(0,60),page:String(e.page||'').slice(0,60),location:String(e.location||'').slice(0,100)
    }))};
    const html=BookActions.toHtml(lightweight);
    if(Buffer.byteLength(html,'utf8')>12*1024*1024)throw Error('書摘太多，請改用 HTML 匯出');
    const parent=BrowserWindow.fromWebContents(event.sender);
    const result=await dialog.showSaveDialog(parent,{title:'導出書籍 PDF',defaultPath:BookActions.fileName(suggestedName||rawBook.title)+'.pdf',filters:[{name:'PDF',extensions:['pdf']}],properties:['createDirectory','showOverwriteConfirmation']});
    if(result.canceled||!result.filePath)return {canceled:true};
    const pdfWindow=new BrowserWindow({show:false,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
    try{
      pdfWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      await pdfWindow.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
      const pdf=await pdfWindow.webContents.printToPDF({printBackground:true,pageSize:'A4',margins:{marginType:'default'}});
      const dest=result.filePath.toLowerCase().endsWith('.pdf')?result.filePath:result.filePath+'.pdf';
      await fs.writeFile(dest,pdf);
      return {saved:true};
    }finally{if(!pdfWindow.isDestroyed())pdfWindow.destroy();}
  });
  ipcMain.handle('share:save-png', async (event, pngDataUrl, suggestedName) => {
    if(!authorized(event)) throw Error('不允許的請求來源');
    const bytes=validatedPngData(pngDataUrl);
    const safeName=String(suggestedName||'閱讀書摘').replace(/[\\/:*?"<>|\x00-\x1f]/g,'').slice(0,70)||'閱讀書摘';
    const win=BrowserWindow.fromWebContents(event.sender);
    const result=await dialog.showSaveDialog(win,{title:'儲存閱讀書摘圖片',defaultPath:safeName.replace(/\.png$/i,'')+'.png',filters:[{name:'PNG 圖片',extensions:['png']}],properties:['createDirectory','showOverwriteConfirmation']});
    if(result.canceled||!result.filePath)return {canceled:true};
    const target=result.filePath.toLowerCase().endsWith('.png')?result.filePath:result.filePath+'.png';
    await fs.writeFile(target,bytes);
    return {saved:true};
  });
  ipcMain.handle('share:copy-png',async (event,pngDataUrl) => {
    if(!authorized(event)) throw Error('不允許的請求來源');
    const bytes=validatedPngData(pngDataUrl);
    const picture=nativeImage.createFromBuffer(bytes);
    if(picture.isEmpty())throw Error('PNG 無法解碼');
    clipboard.writeImage(picture);
    return {copied:true};
  });
  ipcMain.handle('backups:write', async (event, serialized) => {
    if (!authorized(event)) throw new Error('不允許的請求來源');
    const job = backupQueue.catch(() => {}).then(() => writeBackup(serialized));
    backupQueue = job;
    return job;
  });
  ipcMain.handle('backups:open', async event => {
    if (!authorized(event)) throw new Error('不允許的請求來源');
    const folder=backupDir(); await fs.mkdir(folder, {recursive:true});
    const error=await shell.openPath(folder);
    if (error) throw new Error(error);
    return {ok:true};
  });
  // Read ONLY a hand-reviewed Marke Lab TEST SQLite database. Does not write
  // back to the Lab database or the official Marke IndexedDB profile.
  ipcMain.handle('lab:test-library:open', async event => {
    if(!authorized(event)) throw Error('不允許的請求來源');
    const parent=BrowserWindow.fromWebContents(event.sender);
    const choice=await dialog.showOpenDialog(parent,{title:'選擇 Marke Lab v0.3.4 已核對的測試 SQLite',properties:['openFile'],filters:[{name:'Marke Lab 測試 SQLite',extensions:['sqlite3']}]});
    if(choice.canceled||!choice.filePaths?.[0])return {canceled:true};
    return require('./lab_test_db_reader').read(choice.filePaths[0]);
  });
  ipcMain.handle('amazon:open-notebook', async (event, region) => {
    if(!authorized(event))throw Error('不允許的請求來源');
    // Only the fixed Notebook addresses in amazon_regions.js can be opened.
    if(region!==undefined&&!AmazonRegions.byId(region))throw Error('不支援的 Amazon 地區');
    await shell.openExternal(AmazonRegions.notebookUrl(region));
    return {opened:true};
  });
  ipcMain.handle('kindle:scan', async event => {
    if (!authorized(event)) throw new Error('不允許的請求來源');
    // Prefer the newer SQLite database. Old My Clippings may exist but contain no current notes.
    const sqlite=await scanKindleSqliteMtp({cacheDir:kindleBookCacheDir()});
    if(sqlite.found)return sqlite;
    // Legacy USB disk-letter Kindle devices, read only.
    let older=null;
    for (const letter of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
      const filepath = `${letter}:\\documents\\My Clippings.txt`;
      try {
        const stat = await fs.stat(filepath);
        if (!stat.isFile() || stat.size === 0) continue;
        if (stat.size > 35 * 1024 * 1024) continue;
        const data = await fs.readFile(filepath);
        const content=data[0]===255&&data[1]===254?data.subarray(2).toString('utf16le'):
          data.toString('utf8').replace(/^\uFEFF/, '');
        older={found:true,drive:`${letter}:`,modified:stat.mtimeMs,size:stat.size,content};
        break;
      }catch(err){ if(!['ENOENT','ENOTDIR','EACCES','EPERM','EINVAL'].includes(err.code))continue; }
    }
    // An older MTP Kindle can expose only My Clippings. Return diagnostic even when it does.
    const clips=older?{found:false,mtpStatus:'skipped_legacy_present'}:await scanKindleMtp();
    const legacy=older||clips.found&&clips;
    if(legacy)return {...legacy,sqliteMtpStatus:sqlite.mtpStatus||'unknown',sqliteError:sqlite.error||'沒有收到 SQLite 診斷'};
    // A visible Kindle with an unreadable DB should NEVER report only a missing clipping file.
    const secondary=clips.error&&!older?'；傳統書摘掃描：'+clips.error:'';
    return {found:false,mtpStatus:sqlite.mtpStatus||'unknown',error:
      '新版 Kindle SQLite 同步失敗：'+(sqlite.error||'未知錯誤')+secondary+
      '。可先將 ksdk_annotation_v1.db 複製到電腦，再點「從檔案匯入新版 Kindle 資料庫」。'};
  });
  // RC3 diagnostic: no writing to Kindle or any Marke book database. A native
  // file picker supplies user-copied MOBI references. Both sets are compared against
  // ONE KSDK copy from the current MTP session (not yesterday's database).
  let lastMtpMobiReport=null;
  ipcMain.handle('kindle:diagnose-mtp-mobi', async event => {
    if(!authorized(event))throw Error('不允許的請求來源');
    const win=BrowserWindow.fromWebContents(event.sender);
    lastMtpMobiReport=null;
    const selected=await dialog.showOpenDialog(win,{title:'選擇從 Kindle 手動複製到電腦的 MOBI／AZW3 原書（可多選）',
      properties:['openFile','multiSelections'],filters:[{name:'MOBI／AZW3 原書',extensions:['mobi','azw3','prc']}]});
    if(selected.canceled||!selected.filePaths?.length)return {canceled:true};
    const reference=selected.filePaths.filter(x=>/\.(mobi|prc|azw3)$/i.test(x)).slice(0,12);
    if(!reference.length)throw Error('沒有選取有效的 MOBI 原書');
    const result=await scanKindleSqliteMtp({diagnosticReferenceFiles:reference,cacheDir:kindleBookCacheDir()});
    if(!result.found){lastMtpMobiReport=null;return {found:false,error:result.error||'MTP 掃描失敗'};}
    lastMtpMobiReport=result.diagnosticReport||null;
    return {found:true,diagnosticText:result.diagnosticText||'',
      mtpDetails:result.mtpDetails,totals:result.totals,diagnosticAvailable:!!lastMtpMobiReport};
  });
  ipcMain.handle('kindle:save-mtp-mobi-report', async event => {
    if(!authorized(event))throw Error('不允許的請求來源');
    if(!lastMtpMobiReport)throw Error('請先執行本次 MTP／MOBI 診斷');
    const win=BrowserWindow.fromWebContents(event.sender);
    const chosen=await dialog.showSaveDialog(win,{title:'儲存 Kindle MTP 原書一致性診斷（不含書摘原文）',
      defaultPath:'Marke_MTP_MOBI_Diagnostic.json',
      filters:[{name:'JSON 診斷報告',extensions:['json']} ]});
    if(chosen.canceled||!chosen.filePath)return {canceled:true};
    if(!/\.json$/i.test(chosen.filePath))throw Error('報告必須儲存為 JSON');
    const payload=JSON.stringify(lastMtpMobiReport,null,2);
    if(Buffer.byteLength(payload,'utf8')>3*1024*1024)throw Error('診斷報告異常過大');
    await fs.writeFile(chosen.filePath,payload,{encoding:'utf8',flag:'w'});
    return {saved:true,path:chosen.filePath};
  });
  ipcMain.handle('kindle:import-sqlite-file', async event => {
    if(!authorized(event))throw new Error('不允許的請求來源');
    const win=BrowserWindow.fromWebContents(event.sender);
    const selected=await dialog.showOpenDialog(win,{title:'選擇從 Kindle 複製到電腦的 ksdk_annotation_v1.db',
      properties:['openFile'],filters:[{name:'Kindle SQLite 註記資料庫',extensions:['db']}]});
    if(selected.canceled||!selected.filePaths?.length)return {canceled:true};
    const dbPath=selected.filePaths[0];
    if(path.basename(dbPath).toLowerCase()!=='ksdk_annotation_v1.db')throw new Error('請選擇 ksdk_annotation_v1.db（先從 Kindle 複製到電腦資料夾）。');
    // Matching MOBI file(s) are optional; cancellation imports notes only.
    const choice=await dialog.showMessageBox(win,{type:'question',title:'是否提供自有 MOBI 原書？',
      message:'若有從 USB 傳入 Kindle 的無 DRM MOBI，可選取原書來還原劃線。沒有也可以匯入筆記。',
      buttons:['只匯入資料庫','選擇 MOBI 原書'],defaultId:0,cancelId:0,noLink:true});
    let bookPaths=[];
    if(choice.response===1){
      const books=await dialog.showOpenDialog(win,{title:'選擇 MOBI／AZW3 原書（可多選，或取消）',
        properties:['openFile','multiSelections'],filters:[{name:'MOBI／AZW3 電子書',extensions:['mobi','azw3','prc']}]});
      if(!books.canceled)bookPaths=books.filePaths.filter(p=>/\.(mobi|prc|azw3)$/i.test(p)).slice(0,12);
    }
    return parseKindleSqliteFile(dbPath,bookPaths,{drive:'SQLite:本機匯入'});
  });
  // Online cover lookups are explicit user actions, never part of background Kindle sync.
  // The service accepts only titles/authors or a user-pasted official Amazon URL/ASIN.
  ipcMain.handle('covers:online-lookup', async (event, book) => {
    if (!authorized(event)) throw Error('不允許的請求來源');
    return lookupOnlineCover(book, {fetchImpl:cloudFetch});
  });
  ipcMain.handle('notebook:cover', async (event, asin, coverUrl) => {
    if(!authorized(event))throw Error('不允許的請求來源');
    return lookupNotebookCover(asin,coverUrl,{fetchImpl:cloudFetch});
  });
  ipcMain.handle('covers:amazon-lookup', async (event, asinOrUrl) => {
    if (!authorized(event)) throw Error('不允許的請求來源');
    return lookupAmazonCover(asinOrUrl, {fetchImpl:cloudFetch});
  });
  ipcMain.handle('kindle:covers', async (event, drive, books) => {
    if (!authorized(event)) throw new Error('不允許的請求來源');
    // Only a Kindle drive with the existing clipping file is eligible.
    // Scan reads files; it never writes to the Kindle.
    // MTP clipping support does not imply access to cover cache files.
    if (typeof drive === 'string' && drive.startsWith('MTP:'))
      return {found:true,covers:[],limited:false};
    return scanKindleCovers(drive, books);
  });
  protocol.handle('openknotes', request => {
    const url = new URL(request.url);
    if (url.hostname !== 'local') return new Response('Not found', { status: 404 });
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!['index.html', 'styles.css', 'renderer.js', 'reader_oauth_config.js', 'amazon_regions.js', 'lab_mobi_bridge.js', 'kindle_rc_safety.js', 'kindle_parser.js', 'chapter_tools.js', 'book_authors.js', 'library_utils.js', 'notebook_import.js', 'share_card.js', 'section_data.js', 'book_actions.js', 'book_detail.js', 'reading_units.js', 'entry_sort.js', 'avatar.js', 'i18n.js', 'image_editor.js', 'poster_engine.js', 'qr_v5.js', 'assets/marke-icon.png'].includes(name)) {
      return new Response('Not found', { status: 404 });
    }
    let file = name;
    // Publisher OAuth IDs live in a git-ignored reader_oauth_config.local.js,
    // written before packaging (locally or by GitHub Actions from repository secrets).
    if (name === 'reader_oauth_config.js' && fsSync.existsSync(path.join(__dirname, 'reader_oauth_config.local.js')))
      file = 'reader_oauth_config.local.js';
    return net.fetch(pathToFileURL(path.join(__dirname, file)).toString());
  });
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
