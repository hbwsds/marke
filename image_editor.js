'use strict';
/* Märke v0.13.4: offline canvas helpers shared by avatar and poster editors. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;if(root)root.MarkeImageEditor=api;})(typeof globalThis!=='undefined'?globalThis:null,()=>{
  const LIMIT=6*1024*1024;
  const SUPPORTED=['image/png','image/jpeg','image/webp','image/gif'];
  function safeImageDataUrl(data){return typeof data==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(data)&&data.length<LIMIT*1.4;}
  function readFile(file){return new Promise((resolve,reject)=>{
    if(!file||!SUPPORTED.includes(file.type))return reject(Error('請選擇 JPG、PNG、WebP 或 GIF 圖片'));
    if(!file.size||file.size>LIMIT)return reject(Error('圖片必須小於 6 MB'));
    const r=new FileReader();r.onerror=()=>reject(Error('無法讀取圖片'));r.onload=()=>resolve(String(r.result));r.readAsDataURL(file);
  });}
  function decode(dataUrl){return new Promise((resolve,reject)=>{
    if(!safeImageDataUrl(dataUrl))return reject(Error('圖片格式不支援或尺寸過大'));
    const img=new Image();img.onload=()=>{
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>35e6)return reject(Error('圖片像素過大，請使用較小的圖片'));
      resolve(img);
    };img.onerror=()=>reject(Error('無法解析圖片內容'));img.src=dataUrl;
  });}
  function coverBox(iw,ih,w,h,zoom=1,offsetX=0,offsetY=0){
    if(!(iw>0&&ih>0&&w>0&&h>0))throw Error('圖片尺寸不正確');
    const ratio=Math.max(w/iw,h/ih)*Math.max(1,Math.min(5,Number(zoom)||1));
    const dw=iw*ratio,dh=ih*ratio;
    const mx=Math.max(0,(dw-w)/2),my=Math.max(0,(dh-h)/2);
    const dx=Math.max(-mx,Math.min(mx,Number(offsetX)||0));
    const dy=Math.max(-my,Math.min(my,Number(offsetY)||0));
    return {x:(w-dw)/2+dx,y:(h-dh)/2+dy,width:dw,height:dh,offsetX:dx,offsetY:dy};
  }
  function drawCover(ctx,img,w,h,zoom=1,dx=0,dy=0){const box=coverBox(img.naturalWidth||img.width,img.naturalHeight||img.height,w,h,zoom,dx,dy);ctx.drawImage(img,box.x,box.y,box.width,box.height);return box;}
  function avatarModal(dataUrl){return decode(dataUrl).then(image=>new Promise(resolve=>{
    const previousFocus=document.activeElement;
    const overlay=document.createElement('div');overlay.className='marke-crop-overlay';
    overlay.innerHTML=`<section class="marke-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-heading">
       <header class="marke-crop-heading"><h2 id="crop-heading">編輯頭像</h2><button type="button" class="marke-crop-x" data-action="cancel" aria-label="關閉">×</button></header>
       <div class="marke-crop-main"><div class="marke-crop-left"><label>拖曳圖片調整取景</label><canvas class="marke-crop-canvas" width="340" height="340" aria-label="可拖曳的頭像裁切區"></canvas><div class="marke-crop-zoom"><button type="button" data-action="smaller" aria-label="縮小">−</button><input type="range" min="1" max="4" step="0.02" value="1" aria-label="縮放頭像"><button type="button" data-action="larger" aria-label="放大">＋</button></div></div>
       <div class="marke-crop-right"><label>圓形預覽</label><canvas width="170" height="170" class="marke-crop-preview" aria-label="圓形頭像預覽"></canvas><p>可拖曳位置，也可用滑鼠滾輪或下方滑桿縮放。</p></div></div>
       <footer class="marke-crop-footer"><button class="btn" type="button" data-action="reset">重設</button><span></span><button class="btn" type="button" data-action="cancel">取消</button><button class="btn primary" type="button" data-action="ok">確認</button></footer></section>`;
    document.body.append(overlay);
    const canvas=overlay.querySelector('.marke-crop-canvas'),ctx=canvas.getContext('2d');
    const preview=overlay.querySelector('.marke-crop-preview'),pctx=preview.getContext('2d');
    const range=overlay.querySelector('input[type=range]');
    let zoom=1,dx=0,dy=0,drag=null,done=false;
    function paint(){
      const box=coverBox(image.naturalWidth,image.naturalHeight,340,340,zoom,dx,dy);
      dx=box.offsetX;dy=box.offsetY;
      ctx.clearRect(0,0,340,340);ctx.drawImage(image,box.x,box.y,box.width,box.height);
      ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=2;ctx.strokeRect(1,1,338,338);
      ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=1;
      for(let i=1;i<3;i++){ctx.beginPath();ctx.moveTo(340*i/3,0);ctx.lineTo(340*i/3,340);ctx.moveTo(0,340*i/3);ctx.lineTo(340,340*i/3);ctx.stroke();}
      pctx.clearRect(0,0,170,170);pctx.save();pctx.beginPath();pctx.arc(85,85,84,0,Math.PI*2);pctx.clip();pctx.drawImage(image,box.x/2,box.y/2,box.width/2,box.height/2);pctx.restore();
      range.value=String(zoom);
    }
    function finish(val){if(done)return;done=true;overlay.removeEventListener('keydown',onKey);overlay.remove();if(previousFocus?.isConnected)previousFocus.focus();resolve(val);}
    function onKey(e){if(e.key==='Escape'){e.preventDefault();finish(null);}if(e.key==='Tab'){const buttons=[...overlay.querySelectorAll('button,input')];const first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
    overlay.addEventListener('keydown',onKey);
    overlay.addEventListener('click',e=>{if(e.target===overlay)finish(null);});
    overlay.querySelectorAll('[data-action]').forEach(btn=>btn.addEventListener('click',()=>{
      switch(btn.dataset.action){case 'cancel':finish(null);return;case 'smaller':zoom=Math.max(1,zoom-.15);break;case 'larger':zoom=Math.min(4,zoom+.15);break;case 'reset':zoom=1;dx=dy=0;break;
        case 'ok':{const output=document.createElement('canvas');output.width=output.height=256;output.getContext('2d').drawImage(canvas,0,0,340,340,0,0,256,256);finish(output.toDataURL('image/png'));return;}}
      paint();
    }));
    range.addEventListener('input',()=>{zoom=Number(range.value);paint();});
    canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,dx,dy};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(!drag)return;const rect=canvas.getBoundingClientRect();dx=drag.dx+(e.clientX-drag.x)*340/rect.width;dy=drag.dy+(e.clientY-drag.y)*340/rect.height;paint();});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,()=>{drag=null;});
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(1,Math.min(4,zoom+(e.deltaY<0?.10:-.10)));paint();},{passive:false});
    paint();overlay.querySelector('[data-action="ok"]').focus();
  }));}
  function authorModal(dataUrl,initialShape='portrait'){
   return decode(dataUrl).then(image=>new Promise(resolve=>{
    const previousFocus=document.activeElement;
    const overlay=document.createElement('div');overlay.className='marke-crop-overlay';
    overlay.innerHTML=`<section class="marke-crop-dialog marke-author-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="author-crop-heading">
      <header class="marke-crop-heading"><h2 id="author-crop-heading">編輯作者照片</h2><button type="button" class="marke-crop-x" data-action="cancel" aria-label="關閉">×</button></header>
      <div class="marke-crop-main"><div class="marke-crop-left"><label>拖曳照片調整取景</label><canvas class="marke-author-crop-canvas" width="360" height="450" aria-label="可拖曳的作者照片裁切區"></canvas><div class="marke-crop-zoom"><button type="button" data-action="smaller" aria-label="縮小">−</button><input type="range" min="1" max="4" step="0.02" value="1" aria-label="縮放作者照片"><button type="button" data-action="larger" aria-label="放大">＋</button></div></div>
      <div class="marke-crop-right"><label>裁切比例</label><select class="marke-author-shape" aria-label="作者照片比例"><option value="portrait">直式長方形（4:5）</option><option value="square">正方形（1:1）</option></select><label>預覽</label><canvas width="160" height="200" class="marke-author-preview" aria-label="作者照片預覽"></canvas><p>拖曳圖片，或使用滑桿、滾輪調整大小。確認後才會儲存。</p></div></div>
      <footer class="marke-crop-footer"><button class="btn" type="button" data-action="reset">重設</button><span></span><button class="btn" type="button" data-action="cancel">取消</button><button class="btn primary" type="button" data-action="ok">確認</button></footer></section>`;
    document.body.append(overlay);
    const canvas=overlay.querySelector('.marke-author-crop-canvas'),ctx=canvas.getContext('2d');
    const preview=overlay.querySelector('.marke-author-preview'),pctx=preview.getContext('2d');
    const selector=overlay.querySelector('.marke-author-shape'),range=overlay.querySelector('input[type=range]');
    let shape=initialShape==='square'?'square':'portrait',zoom=1,dx=0,dy=0,drag=null,done=false;
    selector.value=shape;
    function paint(){
      const w=360,h=shape==='square'?360:450;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const box=coverBox(image.naturalWidth,image.naturalHeight,w,h,zoom,dx,dy);dx=box.offsetX;dy=box.offsetY;
      ctx.clearRect(0,0,w,h);ctx.drawImage(image,box.x,box.y,box.width,box.height);
      ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=2;ctx.strokeRect(1,1,w-2,h-2);
      ctx.strokeStyle='rgba(255,255,255,.42)';ctx.lineWidth=1;
      for(let i=1;i<3;i++){ctx.beginPath();ctx.moveTo(w*i/3,0);ctx.lineTo(w*i/3,h);ctx.moveTo(0,h*i/3);ctx.lineTo(w,h*i/3);ctx.stroke();}
      preview.height=shape==='square'?160:200;
      pctx.clearRect(0,0,160,preview.height);pctx.drawImage(image,box.x*160/w,box.y*160/w,box.width*160/w,box.height*160/w);
      range.value=String(zoom);
    }
    function finish(result){if(done)return;done=true;overlay.removeEventListener('keydown',onKey);overlay.remove();if(previousFocus?.isConnected)previousFocus.focus();resolve(result);}
    function onKey(e){if(e.key==='Escape'){e.preventDefault();finish(null);}if(e.key==='Tab'){const focusables=[...overlay.querySelectorAll('button,input,select')],first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
    overlay.addEventListener('keydown',onKey);overlay.addEventListener('click',e=>{if(e.target===overlay)finish(null);});
    overlay.querySelectorAll('[data-action]').forEach(button=>button.addEventListener('click',()=>{
      switch(button.dataset.action){case 'cancel':finish(null);return;case 'smaller':zoom=Math.max(1,zoom-.15);break;case 'larger':zoom=Math.min(4,zoom+.15);break;case 'reset':zoom=1;dx=dy=0;break;
       case 'ok':{
        const output=document.createElement('canvas');output.width=shape==='square'?480:480;output.height=shape==='square'?480:600;
        output.getContext('2d').drawImage(canvas,0,0,canvas.width,canvas.height,0,0,output.width,output.height);
        finish({src:output.toDataURL('image/jpeg',.82),shape});return;
       }}paint();
    }));
    selector.addEventListener('change',()=>{shape=selector.value;zoom=1;dx=dy=0;paint();});
    range.addEventListener('input',()=>{zoom=Number(range.value);paint();});
    canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,dx,dy};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(!drag)return;const rect=canvas.getBoundingClientRect();dx=drag.dx+(e.clientX-drag.x)*canvas.width/rect.width;dy=drag.dy+(e.clientY-drag.y)*canvas.height/rect.height;paint();});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;});
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(1,Math.min(4,zoom+(e.deltaY<0?.10:-.10)));paint();},{passive:false});
    paint();overlay.querySelector('[data-action="ok"]').focus();
   }));
  }
  // Book covers: keep source pixel dimensions if untouched; crop at source resolution.
  // The original book cover stays intact until the enclosing metadata form is saved.
  function bookCoverModal(dataUrl){return decode(dataUrl).then(image=>new Promise(resolve=>{
    const previousFocus=document.activeElement;
    const overlay=document.createElement('div');overlay.className='marke-crop-overlay';
    overlay.innerHTML=`<section class="marke-crop-dialog marke-book-cover-dialog" role="dialog" aria-modal="true" aria-labelledby="book-cover-heading">
      <header class="marke-crop-heading"><h2 id="book-cover-heading">編輯書籍封面</h2><button type="button" class="marke-crop-x" data-action="cancel" aria-label="關閉">×</button></header>
      <div class="marke-crop-main"><div class="marke-crop-left"><label>拖曳封面調整位置</label><canvas class="marke-book-cover-canvas" width="320" height="450" aria-label="可拖曳的書籍封面裁切區"></canvas><div class="marke-crop-zoom"><button type="button" data-action="smaller" aria-label="縮小">−</button><input type="range" min="1" max="4" step="0.02" value="1" aria-label="縮放書籍封面"><button type="button" data-action="larger" aria-label="放大">＋</button></div></div>
      <div class="marke-crop-right"><label>封面比例</label><select class="marke-book-cover-shape" aria-label="封面裁切比例"><option value="original">保留原圖比例</option><option value="two-three">直式 2:3</option><option value="three-four">直式 3:4</option></select><label>預覽</label><canvas class="marke-book-cover-preview" width="150" height="210" aria-label="最終封面預覽"></canvas><p>拖曳位置或使用滑桿、滾輪縮放。選「保留原圖比例」且不移動時不會重新壓縮封面。</p><p class="book-cover-error" role="alert" hidden></p></div></div>
      <footer class="marke-crop-footer"><button class="btn" type="button" data-action="reset">重設位置</button><span></span><button class="btn" type="button" data-action="cancel">取消</button><button class="btn primary" type="button" data-action="ok">確認</button></footer>
    </section>`;
    document.body.append(overlay);
    const canvas=overlay.querySelector('.marke-book-cover-canvas'),ctx=canvas.getContext('2d');
    const preview=overlay.querySelector('.marke-book-cover-preview'),pctx=preview.getContext('2d');
    const selector=overlay.querySelector('select'),range=overlay.querySelector('input[type=range]');
    const error=overlay.querySelector('.book-cover-error');
    let shape='original',zoom=1,dx=0,dy=0,drag=null,done=false;
    const bounds=()=>{
      const ratio=shape==='two-three'?1.5:shape==='three-four'?4/3:image.naturalHeight/image.naturalWidth;
      return {w:320,h:Math.max(100,Math.min(680,Math.round(320*ratio)))};
    };
    function paint(){
      const {w,h}=bounds();if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const box=coverBox(image.naturalWidth,image.naturalHeight,w,h,zoom,dx,dy);dx=box.offsetX;dy=box.offsetY;
      ctx.clearRect(0,0,w,h);ctx.drawImage(image,box.x,box.y,box.width,box.height);
      ctx.lineWidth=1;ctx.strokeStyle='rgba(255,255,255,.7)';
      for(let i=1;i<=2;i++){
        ctx.beginPath();ctx.moveTo(i*w/3,0);ctx.lineTo(i*w/3,h);ctx.moveTo(0,i*h/3);ctx.lineTo(w,i*h/3);ctx.stroke();
      }
      const ratio=w/h;preview.width=150;preview.height=Math.max(45,Math.round(150/ratio));
      pctx.clearRect(0,0,preview.width,preview.height);
      pctx.drawImage(image,box.x*150/w,box.y*150/w,box.width*150/w,box.height*150/w);
      range.value=String(zoom);return box;
    }
    function exportResult(){
      const {w,h}=bounds(),box=coverBox(image.naturalWidth,image.naturalHeight,w,h,zoom,dx,dy);
      if(shape==='original'&&zoom===1&&Math.abs(dx)<.001&&Math.abs(dy)<.001)return dataUrl;
      // Determine visible source pixels and never enlarge beyond source resolution.
      const visibleW=image.naturalWidth*w/box.width;
      const visibleH=image.naturalHeight*h/box.height;
      let scale=Math.min(1,2600/visibleW,3600/visibleH);
      for(let attempt=0;attempt<9;attempt++){
        const out=document.createElement('canvas');out.width=Math.max(1,Math.round(visibleW*scale));out.height=Math.max(1,Math.round(visibleH*scale));
        const c=out.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);
        const xFactor=out.width/w,yFactor=out.height/h;
        c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
        c.drawImage(image,box.x*xFactor,box.y*yFactor,box.width*xFactor,box.height*yFactor);
        for(const quality of [.94,.87,.78]){
          const url=out.toDataURL('image/jpeg',quality);
          if(url.length<3000000)return url;
        }
        scale*=.78;
      }
      throw Error('裁切後的圖片仍然過大，請選擇較小的圖片');
    }
    function finish(result){if(done)return;done=true;overlay.removeEventListener('keydown',onKey);overlay.remove();if(previousFocus?.isConnected)previousFocus.focus();resolve(result);}
    function onKey(e){if(e.key==='Escape'){e.preventDefault();finish(null);}if(e.key==='Tab'){
      const nodes=[...overlay.querySelectorAll('button,input,select')],first=nodes[0],last=nodes.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }}
    overlay.addEventListener('keydown',onKey);overlay.addEventListener('click',e=>{if(e.target===overlay)finish(null);});
    overlay.querySelectorAll('[data-action]').forEach(button=>button.addEventListener('click',()=>{
      switch(button.dataset.action){
        case 'cancel':finish(null);return;
        case 'smaller':zoom=Math.max(1,zoom-.15);break;
        case 'larger':zoom=Math.min(4,zoom+.15);break;
        case 'reset':shape='original';selector.value=shape;zoom=1;dx=dy=0;break;
        case 'ok':try{finish(exportResult());return;}catch(e){error.hidden=false;error.textContent=e.message;return;}
      }paint();
    }));
    selector.addEventListener('change',()=>{shape=selector.value;zoom=1;dx=dy=0;paint();});
    range.addEventListener('input',()=>{zoom=Number(range.value);paint();});
    canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,dx,dy};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(!drag)return;const rect=canvas.getBoundingClientRect();dx=drag.dx+(e.clientX-drag.x)*canvas.width/rect.width;dy=drag.dy+(e.clientY-drag.y)*canvas.height/rect.height;paint();});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;});
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(1,Math.min(4,zoom+(e.deltaY<0?.10:-.10)));paint();},{passive:false});
    paint();overlay.querySelector('[data-action="ok"]').focus();
  }));}

  return {LIMIT,readFile,decode,coverBox,drawCover,avatarModal,authorModal,bookCoverModal,safeImageDataUrl};
});
