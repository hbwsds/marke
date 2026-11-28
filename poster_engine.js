'use strict';
/* Märke v0.13.5 — offline literary poster templates + cover-first editorial layouts. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;if(root)root.MarkePoster=api;})(typeof globalThis!=='undefined'?globalThis:null,()=>{
  const SIZES=[{id:'story',name:'直式 9:16',width:1080,height:1920},
    {id:'feed',name:'社群 4:5',width:1080,height:1350},
    {id:'square',name:'方形 1:1',width:1080,height:1080}];
  const TEMPLATES=[
    {id:'poster-minimal',name:'紙上留白',description:'典雅橫排',swatch:'linear-gradient(145deg,#f5f0e7,#cbbda9)'},
    {id:'poster-vertical',name:'墨綠詩箋',description:'東方直排',swatch:'linear-gradient(140deg,#17382e,#527c64)'},
    {id:'poster-photo',name:'光影片語',description:'照片海報',swatch:'linear-gradient(145deg,#304b43,#8caa93)'},
    {id:'poster-circle',name:'圓窗詩頁',description:'圓圖直排',swatch:'radial-gradient(circle at 50% 46%,#9cbbaf 0 34%,#f8f7f3 35% 100%)'},
    {id:'poster-lyric',name:'留白歌頁',description:'上圖下文',swatch:'linear-gradient(180deg,#a9c3bf 0 51%,#faf9f6 52%)'},
    {id:'poster-column',name:'縱讀海報',description:'縱書下圖',swatch:'linear-gradient(180deg,#fafaf6 0 53%,#9bada7 54%)'},
    {id:'poster-collage',name:'漂浮拼貼',description:'現代雜誌',swatch:'linear-gradient(125deg,#fbfaf7 0 38%,#90aea8 39% 70%,#f7f5ee 71%)'}
  ];
  function configure(o={}){
    return {template:TEMPLATES.some(t=>t.id===o.template)?o.template:'poster-minimal',
      size:SIZES.some(t=>t.id===o.size)?o.size:'feed',
      fontSize:Math.max(30,Math.min(80,Number(o.fontSize)||48)),
      lineHeight:Math.max(1.2,Math.min(2.4,Number(o.lineHeight)||1.65)),
      align:o.align==='center'?'center':'left',
      showBook:o.showBook!==false,showAuthor:o.showAuthor!==false,
      showNotes:!!o.showNotes,showQR:!!o.showQR,
      url:String(o.url||'').trim(),background:typeof o.background==='string'?o.background:null,
      zoom:Math.max(1,Math.min(4,Number(o.zoom)||1)),
      panX:Math.max(-1,Math.min(1,Number(o.panX)||0)),
      panY:Math.max(-1,Math.min(1,Number(o.panY)||0)),
      imageMode:['cover','upload','none'].includes(o.imageMode)?o.imageMode:'cover',
      text:String(o.text||'').slice(0,15000)};
  }
  function sizeFor(id){return SIZES.find(x=>x.id===id)||SIZES[1];}
  function cropText(ctx,text,maxWidth,maxLines){
    const chars=Array.from(String(text||'').replace(/\r\n?/g,'\n'));
    const rows=[];let current='',overflow=false;
    for(const ch of chars){if(ch==='\n'){if(rows.length>=maxLines){overflow=true;break;}rows.push(current);current='';continue;}
      const next=current+ch;if(current&&ctx.measureText(next).width>maxWidth){if(rows.length>=maxLines){overflow=true;break;}rows.push(current);current=ch;}else current=next;
    }
    if(current||!rows.length){if(rows.length<maxLines)rows.push(current);else overflow=true;}
    if(overflow&&rows.length){let last=rows.at(-1);while(last&&ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1);rows[rows.length-1]=last+'…';}
    return {rows,overflow};
  }
  function drawBackground(ctx,w,h,kind,img,o){
    if(kind==='poster-minimal'){
      ctx.fillStyle='#f5f0e8';ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#d4c8b9';ctx.lineWidth=2;ctx.strokeRect(50,50,w-100,h-100);
      ctx.fillStyle='#c1a58a';ctx.fillRect(108,128,100,6);
    }else if(kind==='poster-vertical'){
      const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#153b30');g.addColorStop(1,'#2c5444');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='rgba(215,230,214,.22)';ctx.lineWidth=2;ctx.strokeRect(50,50,w-100,h-100);
    }else{
      const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#2e5a53');g.addColorStop(.54,'#688d7f');g.addColorStop(1,'#b4bd9e');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#ffffff0e';for(let i=0;i<7;i++){ctx.beginPath();ctx.arc(960,190+i*160,180+i*30,0,2*Math.PI);ctx.fill();}
    }
    if(img){const base=Math.max(w/img.naturalWidth,h/img.naturalHeight)*o.zoom;
      const dw=img.naturalWidth*base,dh=img.naturalHeight*base;
      const mx=Math.max(0,(dw-w)/2),my=Math.max(0,(dh-h)/2);
      ctx.drawImage(img,(w-dw)/2+o.panX*mx,(h-dh)/2+o.panY*my,dw,dh);
      ctx.fillStyle=kind==='poster-minimal'?'rgba(248,245,238,.88)':kind==='poster-vertical'?'rgba(12,37,28,.70)':'rgba(10,28,28,.46)';ctx.fillRect(0,0,w,h);
    }
    if(kind==='poster-photo'){
      const grad=ctx.createLinearGradient(0,h*.30,0,h);grad.addColorStop(0,'#0c211900');grad.addColorStop(1,'#0c2119a8');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    }
  }
  function writeRows(ctx,text,x,y,maxWidth,maxHeight,fontSize,lineFactor,align='left',color='#152f28'){
    ctx.textBaseline='top';ctx.textAlign=align;ctx.fillStyle=color;
    const base='"Noto Serif CJK TC","Source Han Serif TC","Microsoft JhengHei","PingFang TC",serif';
    let size=fontSize,rows={rows:[],overflow:true},step=0;
    for(;size>=25;size-=2){ctx.font=`${size}px ${base}`;step=Math.max(size+10,Math.ceil(size*lineFactor));rows=cropText(ctx,text,maxWidth,Math.max(1,Math.floor(maxHeight/step)));if(!rows.overflow)break;}
    for(const line of rows.rows){ctx.fillText(line,x,y);y+=step;}
    return {overflow:rows.overflow,lastY:y,fontSize:size};
  }
  function writeVertical(ctx,text,w,h,o,color){
    const family='"Noto Serif CJK TC","Source Han Serif TC","Microsoft JhengHei",serif';
    let size=o.fontSize;
    const top=240,bottom=h-310;
    let chars=Array.from(String(text||'').replace(/\r\n?/g,'\n'));
    // Keep international-language quotations readable in horizontal form.
    if(chars.filter(x=>/[A-Za-z]/.test(x)).length>Math.max(10,chars.length*.25))return writeRows(ctx,text,w-110,top,w-220,bottom-top,size,o.lineHeight,'right',color);
    const step=Math.max(size+5,size*o.lineHeight),columnStep=size*1.65;
    const maxRows=Math.max(1,Math.floor((bottom-top)/step)),maxCols=Math.max(1,Math.floor((w-225)/columnStep));
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${size}px ${family}`;
    let col=0,row=0;let truncated=false;
    for(const c of chars){if(c==='\n'){col++;row=0;continue;}
      if(row>=maxRows){row=0;col++;}if(col>=maxCols){truncated=true;break;}
      ctx.fillText(c,w-150-col*columnStep,top+size/2+row*step);row++;
    }
    if(truncated)ctx.fillText('…',w-150-(maxCols-1)*columnStep,Math.min(bottom,top+(maxRows-1)*step));
    return {overflow:truncated};
  }
  const EDITORIAL_IDS=new Set(['poster-circle','poster-lyric','poster-column','poster-collage']);
  const serif='"Noto Serif CJK TC","Source Han Serif TC","Microsoft JhengHei",serif';
  const sans='"Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",sans-serif';
  function imageRect(ctx,img,x,y,w,h,o,shape='rect'){
    ctx.save();ctx.beginPath();
    if(shape==='circle')ctx.arc(x+w/2,y+h/2,Math.min(w,h)/2,0,Math.PI*2);
    else if(shape==='round'&&typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,16);
    else ctx.rect(x,y,w,h);
    ctx.clip();
    ctx.fillStyle=o.imageMode==='none'?'#fafaf7':'#d6e0dc';ctx.fillRect(x,y,w,h);
    if(!img&&o.imageMode==='none'){ctx.restore();return;}
    if(img){
      const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
      const scale=Math.max(w/iw,h/ih)*o.zoom;
      const dw=iw*scale,dh=ih*scale;
      const mx=Math.max(0,(dw-w)/2),my=Math.max(0,(dh-h)/2);
      ctx.drawImage(img,x+(w-dw)/2+o.panX*mx,y+(h-dh)/2+o.panY*my,dw,dh);
    }else{
      // No artificial cover and no user text are sent to any server.
      const g=ctx.createLinearGradient(x,y,x+w,y+h);
      g.addColorStop(0,'#dce8e0');g.addColorStop(1,'#a7bcb2');
      ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
      ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(x+w*.3,y+h*.28);ctx.lineTo(x+w*.5,y+h*.18);ctx.lineTo(x+w*.7,y+h*.28);ctx.moveTo(x+w*.3,y+h*.28);ctx.lineTo(x+w*.3,y+h*.72);ctx.quadraticCurveTo(x+w*.47,y+h*.65,x+w*.5,y+h*.75);ctx.quadraticCurveTo(x+w*.54,y+h*.65,x+w*.7,y+h*.72);ctx.lineTo(x+w*.7,y+h*.28);ctx.stroke();
    }
    ctx.restore();
  }
  function verticalArea(ctx,text,{right,top,width,height,size=48,color='#293730',spacing=1.6}){
    const cleaned=String(text||'').replace(/\r\n?/g,'\n');
    // For longer Latin quotations avoid rotating letters one by one.
    const latin=(cleaned.match(/[a-zA-Z]/g)||[]).length;
    if(latin>Math.max(9,cleaned.length*.28)){
      return writeRows(ctx,cleaned,right-width,top,width,height,size,spacing,'left',color);
    }
    let fontSize=Math.min(68,Math.max(26,size));
    let step,column,maxRows,maxCols;
    for(;fontSize>=26;fontSize-=2){
      step=Math.max(fontSize+5,fontSize*spacing);
      column=fontSize*1.65;
      maxRows=Math.max(1,Math.floor((height-fontSize*.4)/step));
      maxCols=Math.max(1,Math.floor((width-fontSize*.4)/column));
      if(Array.from(cleaned).length<=maxRows*maxCols)break;
    }
    fontSize=Math.max(26,fontSize);step=Math.max(fontSize+5,fontSize*spacing);column=fontSize*1.65;
    maxRows=Math.max(1,Math.floor((height-fontSize*.4)/step));maxCols=Math.max(1,Math.floor((width-fontSize*.4)/column));
    ctx.font=`${fontSize}px ${serif}`;ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign='center';
    let row=0,col=0,overflow=false;
    for(const char of Array.from(cleaned)){
      if(char==='\n'){if(row){col++;row=0;}continue;}
      if(row>=maxRows){col++;row=0;}
      if(col>=maxCols){overflow=true;break;}
      ctx.fillText(char,right-fontSize/2-col*column,top+fontSize/2+row*step);
      row++;
    }
    if(overflow)ctx.fillText('…',right-fontSize/2-(maxCols-1)*column,top+fontSize/2+(maxRows-1)*step);
    return {overflow,fontSize};
  }
  function editorialFooter(ctx,w,h,book,entry,o,notes){
    const y=h-(notes?310:160);
    ctx.strokeStyle='#d8d9d2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(80,y);ctx.lineTo(w-80,y);ctx.stroke();
    if(notes){
      ctx.fillStyle='#52645c';ctx.font=`bold 24px ${sans}`;ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText('我的筆記',83,y+15);
      const layout=writeRows(ctx,notes,83,y+56,w-166,104,28,1.45,'left','#384640');
      if(layout.overflow)entry.__notesOverflow=true;
    }
    const metaY=notes? h-145:y+24;
    const textX=o.showQR?225:83;
    ctx.fillStyle='#304239';ctx.textAlign='left';ctx.textBaseline='top';
    if(o.showBook){ctx.font=`bold 32px ${sans}`;ctx.fillText('《'+Array.from(String(book.title||'未命名書籍')).slice(0,24).join('')+'》',textX,metaY);}
    if(o.showAuthor){ctx.fillStyle='#77817c';ctx.font=`25px ${sans}`;ctx.fillText(Array.from(String(book.author||'作者未提供')).slice(0,34).join(''),textX,metaY+48);}
    ctx.fillStyle='#6c8076';ctx.textAlign='right';ctx.font=`22px ${sans}`;ctx.fillText('Märke · 書痕',w-80,h-63);
    if(o.showQR){if(!validateLink(o.url))throw Error('請輸入以 https:// 開頭的有效連結');if(!globalThis.MarkeQr)throw Error('QR Code 元件未載入');globalThis.MarkeQr.draw(ctx,o.url,80,h-162,120);}
    return y;
  }
  function drawEditorial(ctx,w,h,book,entry,o,img){
    ctx.fillStyle='#fafaf7';ctx.fillRect(0,0,w,h);
    const ink='#28342f';
    const quote=o.text||String(entry.text||'');
    const notes=o.showNotes&&Array.isArray(entry.relatedNotes)
      ? entry.relatedNotes.filter(x=>typeof x==='string'&&x.trim()).slice(0,3).join('；') : '';
    const bottom=h-(notes?310:160)-32;
    let layout={overflow:false};
    if(o.template==='poster-circle'){
      const d=Math.min(w*.62,Math.max(240,bottom*.49));
      imageRect(ctx,img,(w-d)/2,74,d,d,o,'circle');
      ctx.fillStyle='#a9b7ae';ctx.font=`bold 23px ${sans}`;ctx.textAlign='center';ctx.textBaseline='top';ctx.fillText('A PASSAGE TO REMEMBER',w/2,d+92);
      const top=d+145;
      layout=verticalArea(ctx,quote,{right:w-119,top,width:w-238,height:Math.max(95,bottom-top),size:o.fontSize,color:ink,spacing:o.lineHeight});
    }else if(o.template==='poster-lyric'){
      const box={x:70,y:66,w:w-140,h:Math.min(bottom*.51,780)};
      imageRect(ctx,img,box.x,box.y,box.w,box.h,o,'rect');
      const top=box.y+box.h+60;
      layout=writeRows(ctx,quote,o.align==='center'?w/2:85,top,w-170,Math.max(95,bottom-top),o.fontSize,o.lineHeight,o.align,ink);
    }else if(o.template==='poster-column'){
      const verticalH=Math.max(195,(bottom-95)*.47);
      layout=verticalArea(ctx,quote,{right:w-104,top:77,width:w-205,height:verticalH,size:o.fontSize,color:ink,spacing:o.lineHeight});
      const top=verticalH+125;
      imageRect(ctx,img,75,top,w-150,Math.max(120,bottom-top),o,'rect');
    }else{
      ctx.strokeStyle='#d0d8d0';ctx.lineWidth=1.8;
      for(const [x,y,len] of [[80,55,160],[w-180,70,100],[85,bottom-30,120]]){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len*.70,y-len*.70);ctx.stroke();}
      const box={x:160,y:84,w:w-260,h:Math.min(bottom*.53,685)};
      imageRect(ctx,img,box.x,box.y,box.w,box.h,o,'rect');
      const top=box.y+box.h+61;
      layout=writeRows(ctx,quote,o.align==='center'?w/2:w-110,top,w-260,Math.max(95,bottom-top),o.fontSize,o.lineHeight,o.align==='center'?'center':'right',ink);
    }
    editorialFooter(ctx,w,h,book,entry,o,notes);
    return {overflow:!!layout.overflow||!!entry.__notesOverflow};
  }
  function validateLink(value){try{const u=new URL(value);return u.protocol==='https:'&&!!u.hostname;}catch{return false;}}
  async function generate(book,entry,options={}){
    const o=configure(options);const {width:w,height:h}=sizeFor(o.size);
    const cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas 無法使用');
    let img=null;
    if(o.background){if(!globalThis.MarkeImageEditor)throw Error('找不到圖片處理模組');img=await globalThis.MarkeImageEditor.decode(o.background);}
    ctx.save();
    if(EDITORIAL_IDS.has(o.template)){
      const quoteInput={...entry};const layout=drawEditorial(ctx,w,h,book,quoteInput,o,img);
      ctx.restore();return {width:w,height:h,truncated:!!layout.overflow,dataUrl:cv.toDataURL('image/png')};
    }
    drawBackground(ctx,w,h,o.template,img,o);
    const ink=o.template==='poster-minimal'?'#312e28':'#f6f3e8';
    const sub=o.template==='poster-minimal'?'#857c6c':'#ccded3';
    ctx.fillStyle=sub;ctx.font='bold 27px "Microsoft JhengHei",sans-serif';ctx.textAlign='left';ctx.textBaseline='top';
    ctx.fillText(entry.type==='note'?'READING NOTES  /  閱讀筆記':'HIGHLIGHTS  /  閱讀書摘',110,143);
    ctx.strokeStyle=o.template==='poster-minimal'?'#c8bca9':'#ffffff66';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(110,204);ctx.lineTo(w-110,204);ctx.stroke();
    const quote=o.text||String(entry.text||'');
    let layout;
    const notes=Array.isArray(entry.relatedNotes)&&o.showNotes?entry.relatedNotes.filter(x=>typeof x==='string'&&x.trim()).slice(0,5).join('\n') : '';
    const qRSpace=o.showQR?130:0;
    const reserveNotes=notes?Math.min(250,h*.18):0;
    const maxTextH=h-520-reserveNotes-qRSpace;
    if(o.template==='poster-vertical')layout=writeVertical(ctx,quote,w,h-reserveNotes-qRSpace,o,ink);
    else{
      const align=o.align==='center'?'center':'left';
      ctx.fillStyle=sub;ctx.font='bold 108px Georgia,serif';ctx.fillText('“',102,246);
      layout=writeRows(ctx,quote,align==='center'?w/2:115,360,w-230,maxTextH,o.fontSize,o.lineHeight,align,ink);
    }
    if(notes){
      const y=h-365-qRSpace;
      ctx.fillStyle=o.template==='poster-minimal'?'#e4dbce':'#ffffff24';ctx.fillRect(104,y-17,w-208,220);
      ctx.font='bold 26px "Microsoft JhengHei",sans-serif';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle=sub;ctx.fillText('我的筆記',127,y);
      const noteLayout=writeRows(ctx,notes,127,y+45,w-260,155,29,1.6,'left',ink);
      layout.overflow=layout.overflow||noteLayout.overflow;
    }
    const footY=h-190;
    ctx.strokeStyle=o.template==='poster-minimal'?'#c9bba8':'#ffffff55';ctx.beginPath();ctx.moveTo(110,footY-55);ctx.lineTo(w-110,footY-55);ctx.stroke();
    const shorten=(str,n)=>Array.from(String(str||'')).slice(0,n).join('')+(Array.from(String(str||'')).length>n?'…':'');
    ctx.textAlign='left';ctx.textBaseline='top';
    if(o.showBook){ctx.fillStyle=ink;ctx.font='bold 33px "Microsoft JhengHei",sans-serif';ctx.fillText('《'+shorten(book.title||'未命名書籍',24)+'》',110,footY);}
    if(o.showAuthor){ctx.fillStyle=sub;ctx.font='26px "Microsoft JhengHei",sans-serif';ctx.fillText(shorten(book.author||'作者未提供',33),110,footY+51);}
    ctx.fillStyle=sub;ctx.font='23px "Microsoft JhengHei",sans-serif';ctx.textAlign='right';ctx.fillText('Märke · 書痕',w-110,h-93);
    if(o.showQR){if(!validateLink(o.url))throw Error('請輸入以 https:// 開頭的有效連結');if(!globalThis.MarkeQr)throw Error('QR Code 元件未載入');globalThis.MarkeQr.draw(ctx,o.url,w-251,h-317,145);}
    ctx.restore();return {width:w,height:h,truncated:!!layout.overflow,dataUrl:cv.toDataURL('image/png')};
  }
  return {SIZES,TEMPLATES,EDITORIAL_IDS,configure,sizeFor,cropText,validateLink,generate};
});
