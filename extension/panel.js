'use strict';
(async()=>{
 const P=globalThis.MarkeNotebookParser;
 if(!P||!P.validSourceHost())return;
 const id='marke-notebook-importer-v1';
 if(document.getElementById(id)){document.getElementById(id).style.display='block';return;}
 const host=document.createElement('div');host.id=id;
 host.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483647;width:320px;max-width:calc(100vw - 32px);font-family:system-ui,sans-serif;color:#203f35';
 const shadow=host.attachShadow({mode:'open'});
 const assetUrl=chrome.runtime.getURL('icons/marke-48.png');
 const css=document.createElement('style');css.textContent=`
  *{box-sizing:border-box}
  section{position:relative;background:#f9fcf7;border:1px solid #b4cbb9;box-shadow:0 9px 35px #173e2930;border-radius:15px;overflow:hidden}
  .top{display:flex;align-items:center;gap:10px;padding:15px 38px 13px 15px;background:#edf4ec;border-bottom:1px solid #d2e0d2}
  .cat{width:43px;height:43px;border-radius:12px;flex-shrink:0;display:block}
  h2{font-size:17px;line-height:1.1;font-weight:760;margin:0;color:#204b36}
  .sub{font-size:11px;line-height:1.45;margin:4px 0 0;color:#617d68;font-weight:550}
  .inner{padding:14px 15px 15px}
  .tip{font-size:12px;line-height:1.55;color:#54705f;margin:0 0 11px}
  .actions{display:flex;gap:7px;flex-wrap:wrap}
  button{padding:9px 10px;border-radius:8px;border:1px solid #adc5b3;background:#fff;color:#2b6247;cursor:pointer;font-size:12px;font-weight:650}
  button.primary{background:#276247;border-color:#276247;color:white}
  button:hover:not(:disabled){filter:brightness(.96)}button:disabled{opacity:.55;cursor:wait}
  #status{font-size:12px;line-height:1.6;white-space:pre-wrap;max-height:120px;overflow:auto;color:#506e5b;background:#eef5ea;padding:9px 10px;border:1px solid #dae7d8;border-radius:9px;margin:12px 0 0}
  progress{width:100%;height:9px;margin:10px 0 0;accent-color:#2c704f}
  #close{position:absolute;top:10px;right:12px;border:0;background:transparent;font-size:21px;line-height:1;cursor:pointer;padding:3px 5px;color:#5d7766}
  .fine{color:#849989;font-size:10px;margin-top:9px;line-height:1.4}
 `;
 const wrap=document.createElement('section');wrap.innerHTML=`
  <button id="close" aria-label="關閉匯出面板">×</button>
  <div class="top"><img class="cat" src="${assetUrl}" alt="Märke 小貓標誌"><div><h2>Märke</h2><p class="sub">Kindleanteckningar · 閱讀筆記匯出</p></div></div>
  <div class="inner"><p class="tip">把 Amazon Notebook 的畫線與筆記匯出成 JSON，保存在自己的電腦。</p>
   <div class="actions"><button id="one" class="primary">匯出目前這本</button><button id="all">匯出整個書庫</button><button id="cancel" hidden>取消</button></div>
   <progress id="progress" value="0" max="1" hidden></progress>
   <p id="status" role="status">準備就緒。請先在左側選擇書籍。</p>
   <div class="fine">本機匯出 · 不需要提供帳號密碼</div>
  </div>`;
 shadow.append(css,wrap);document.body.append(host);
 const $=name=>shadow.getElementById(name),state={busy:false,cancelled:false,controller:null};
 $('close').onclick=()=>{if(state.busy)state.cancelled=true;host.remove();};
 $('cancel').onclick=()=>{state.cancelled=true;state.controller?.abort();$('status').textContent='正在取消…';};
 function report(msg,current=0,total=0){$('status').textContent=msg;$('progress').hidden=!(total>0);if(total>0){$('progress').max=total;$('progress').value=current;}}
 function setBusy(value){state.busy=value;$('one').disabled=value;$('all').disabled=value;$('cancel').hidden=!value;}
 async function fetchHtml(url){
  if(state.cancelled)throw Error('已取消');
  for(let i=0;i<3;i++){
   const c=new AbortController();state.controller=c;
   try{
    const res=await fetch(url,{method:'GET',credentials:'same-origin',redirect:'follow',signal:c.signal,headers:{Accept:'text/html'}});
    if(!res.ok)throw Error('HTTP '+res.status);
    if(new URL(res.url).origin!==location.origin)throw Error('Amazon 登入已失效，請重新登入 Notebook');
    const html=await res.text();if(html.length>8e6)throw Error('Amazon 回應內容過大');return new DOMParser().parseFromString(html,'text/html');
   }catch(e){if(state.cancelled)throw Error('已取消');if(i===2)throw e;await new Promise(r=>setTimeout(r,800*(i+1)));}
   finally{state.controller=null;}
  }
 }
 function download(data,name){
  const json=JSON.stringify(data,null,2)+'\n';
  const url=URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
  const a=document.createElement('a');a.download=name;a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
 }
 const filename=s=>`marke-kindle-notebook-${s}-${new Date().toISOString().slice(0,10)}.json`;
 async function single(){
  const doc=document;
  let data=P.parseBookDetails(doc);
  if(!data.asin){report('請先在 Notebook 左側點選一本書，讓右側顯示劃線與筆記。');return;}
  if(!data.highlights.length){
   report('目前畫面沒有可讀取的書摘。請確認右側已載入內容後重試。');return;
  }
  // The selected book may not be present in a filtered/virtualized library list.
  const shelf=P.parseBookList(doc).books.find(b=>b.asin===data.asin);
  if(shelf)data={...shelf,...data,coverUrl:data.coverUrl||shelf.coverUrl};
  if(!data.title){report('找不到書名，請重新整理 Amazon Notebook 再試。');return;}
  download(P.makePayload([data]),filename(data.asin));report(`已匯出《${data.title}》\n${data.highlights.length} 組劃線／筆記。`);
 }
 async function all(){
  const books=[],warnings=[],seen=new Set(),cursors=new Set();
  report('正在取得 Amazon Notebook 書籍清單…');
  let page=await fetchHtml(new URL('/notebook',location.origin));
  for(let index=0;index<50;index++){
   const result=P.parseBookList(page);
   for(const b of result.books){if(!seen.has(b.asin)){seen.add(b.asin);books.push(b);}}
   if(!result.cursor)break;
   if(cursors.has(result.cursor))throw Error('Amazon 書庫分頁重複，為避免無限搜尋已停止。');
   cursors.add(result.cursor);
   if(index===49)throw Error('書庫分頁超過安全上限 50 頁。');
   // Amazon's cursor is already URL encoded; encoding again breaks pagination.
   page=await fetchHtml(new URL('/notebook?library=list&token='+result.cursor+'&',location.origin));
   report(`已找到 ${books.length} 本書，正在讀取清單…`);
   if(books.length>2000)throw Error('書庫超過安全上限 2000 本，請改用單本匯出。');
  }
  if(!books.length)throw Error('找不到書籍。請確認你已登入 Amazon Notebook。');
  let errors=0;const result=[];
  for(let i=0;i<books.length;i++){
   if(state.cancelled)throw Error('已取消');
   const b=books[i];report(`正在讀取 ${i+1}/${books.length}：《${b.title}》`,i,books.length);
   try{
    const doc=await fetchHtml(new URL('/notebook?asin='+encodeURIComponent(b.asin)+'&contentLimitState=&',location.origin));
    if(!doc.querySelector('h3.kp-notebook-metadata, input[id="kp-notebook-asin"]'))throw Error('Amazon 回傳登入或驗證頁面，請先在 Notebook 登入');
    const detail=P.parseBookDetails(doc,b);
    if(!detail.title||!detail.asin||detail.asin!==b.asin)throw Error('Amazon 頁面不是預期的書籍內容（可能登入失效或頁面更新）');
    result.push({...b,...detail,coverUrl:detail.coverUrl||b.coverUrl});errors=0;
   }catch(e){errors++;warnings.push(`《${b.title}》：${e.message}`);if(errors>=3)throw Error('連續 3 本書取得失敗，已停止以免重複請求。'+warnings.at(-1));}
   await new Promise(r=>setTimeout(r,350));
  }
  if(!result.length)throw Error('沒有成功匯出任何書籍');
  const payload=P.makePayload(result,warnings);
  download(payload,filename('library'));
  report(`已匯出 ${result.length} 本書、${result.reduce((n,b)=>n+b.highlights.length,0)} 組註記。${warnings.length?'有 '+warnings.length+' 本失敗，詳情保存在 JSON 的 warnings。':''}`,result.length,books.length);
 }
 async function run(fn){if(state.busy)return;state.cancelled=false;setBusy(true);
  try{await fn();}catch(e){report('匯出未完成：'+String(e?.message||e).slice(0,250));}
  finally{setBusy(false);state.controller=null;}
 }
 $('one').onclick=()=>run(single);$('all').onclick=()=>run(all);
})();
