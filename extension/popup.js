'use strict';
document.getElementById('start').addEventListener('click',async()=>{
 const status=document.getElementById('msg');status.textContent='';
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id||!globalThis.MarkeNotebookParser?.isNotebookUrl(tab.url)){
   status.textContent='請先打開 Amazon Kindle Notebook（例如 read.amazon.com/notebook 或 read.amazon.co.jp/notebook），再點擊此按鈕。';return;
  }
  await chrome.scripting.executeScript({target:{tabId:tab.id},files:['notebook_parser.js','panel.js']});
  window.close();
 }catch(e){status.textContent='無法開啟工具：'+(e.message||String(e));}
});
