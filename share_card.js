'use strict';
/** Original Open Knotes offline quotation-card renderer, no Knotes proprietary code/assets. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OpenKnotesShareCard = api;
})(typeof globalThis !== 'undefined' ? globalThis : null, () => {
  const WIDTH = 1080, HEIGHT = 1440;
  const THEMES = [
    {id:'paper',name:'暖紙',description:'溫潤典藏',swatch:'linear-gradient(150deg,#f6f0e5,#decfba)'},
    {id:'night',name:'深夜',description:'夜航墨藍 · 原創星圖',swatch:'radial-gradient(ellipse at 90% 10%,#697b99 0%,transparent 48%),linear-gradient(145deg,#141a34,#283851 75%,#3c4a5b)'},
    {id:'minimal',name:'留白',description:'紙序象牙 · 極簡印刷',swatch:'radial-gradient(circle at 85% 76%,#d5dcd0,transparent 43%),linear-gradient(140deg,#fffefa,#f3f0e7)'},
    {id:'mountain',name:'山影',description:'霧岫地形 · 山色層疊',swatch:'linear-gradient(165deg,#f0f1ec 12%,#e3e8df 46%,#bdcbc4 79%,#8ca39c)'},
    {id:'teal',name:'青綠',description:'潮汐植影 · 森綠紙紋',swatch:'radial-gradient(ellipse at 80% 15%,#427968,transparent 51%),linear-gradient(150deg,#123f38,#27695b 70%,#315c53)'}
  ];  function cleanText(raw) { return String(raw ?? '').replace(/\r\n?/g,'\n').replace(/[\t\u00a0]+/g,' ').trim(); }
  function safeFileName(text) {
    return (cleanText(text).replace(/[\\/:*?"<>|\x00-\x1f]/g,'').replace(/[. ]+$/g,'').slice(0,58)||'閱讀書摘');
  }
  function roundRect(ctx,x,y,w,h,r){
    if(typeof ctx.roundRect === 'function')ctx.roundRect(x,y,w,h,r);
    else {ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);}
  }
  function wrapLines(ctx,text,maxWidth,maxLines=Infinity){
    const result=[];let overflow=false;
    const paragraphs=cleanText(text).split('\n');
    for(let p=0;p<paragraphs.length;p++){
      const para=paragraphs[p];
      if(!para){if(result.length<maxLines)result.push('');else overflow=true;continue;}
      let line='';
      for(const char of Array.from(para)){
        const candidate=line+char;
        if(line && ctx.measureText(candidate).width>maxWidth){
          if(result.length<maxLines)result.push(line);else {overflow=true;break;}
          line=(char===' ' ? '' : char);
        }else line=candidate;
      }
      if(overflow)break;
      if(result.length<maxLines)result.push(line);else {overflow=true;break;}
    }
    return {lines:result,overflow};
  }
  function textLayout(ctx,text,{maxWidth,maxHeight,fontFamily,minFont=27,maxFont=54}){
    for(let fontSize=maxFont;fontSize>=minFont;fontSize-=2){
      ctx.font=`${fontSize}px ${fontFamily}`;
      const lineHeight=Math.round(fontSize*1.66);
      const result=wrapLines(ctx,text,maxWidth,Math.floor(maxHeight/lineHeight));
      if(!result.overflow) return {...result,fontSize,lineHeight};
    }
    const fontSize=minFont,lineHeight=Math.round(fontSize*1.66);
    ctx.font=`${fontSize}px ${fontFamily}`;
    const result=wrapLines(ctx,text,maxWidth,Math.floor(maxHeight/lineHeight));
    if(result.overflow && result.lines.length){
      let last=result.lines[result.lines.length-1];
      while(last.length && ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1);
      result.lines[result.lines.length-1]=last+'…';
    }
    return {...result,fontSize,lineHeight};
  }
  function drawCover(ctx, img, palette){
    const x=826,y=140,w=130,h=182;
    ctx.save();ctx.beginPath();roundRect(ctx,x,y,w,h,9);ctx.clip();
    if(img){
      const scale=Math.max(w/img.width,h/img.height), iw=img.width*scale, ih=img.height*scale;
      ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
    }else{
      ctx.fillStyle=palette.coverBg;ctx.fillRect(x,y,w,h);
      ctx.fillStyle=palette.coverFg;ctx.font='bold 23px sans-serif';ctx.textAlign='center';
      ctx.fillText('閱讀',x+w/2,y+75);ctx.fillText('筆記',x+w/2,y+108);
    }
    ctx.restore();
    ctx.strokeStyle=palette.frame;ctx.lineWidth=2;ctx.beginPath();roundRect(ctx,x,y,w,h,9);ctx.stroke();
  }
  function paletteFor(theme){
    if(theme==='night')return {ink:'#f7f5ee',sub:'#c6d2da',line:'#7387a4',frame:'#9daac0',coverBg:'#293b56',coverFg:'#eff2ee'};
    if(theme==='teal')return {ink:'#fffaf0',sub:'#dcece3',line:'#accfc1',frame:'#a5c5b5',coverBg:'#1e6256',coverFg:'#e9f6ed'};
    if(theme==='mountain')return {ink:'#283b3d',sub:'#546a67',line:'#a5b6af',frame:'#95aca5',coverBg:'#c2cfca',coverFg:'#344e4a'};
    if(theme==='minimal')return {ink:'#293431',sub:'#63746b',line:'#b2beb4',frame:'#c6d1c5',coverBg:'#e5e9df',coverFg:'#475a51'};
    return {ink:'#2e2923',sub:'#746b60',line:'#b9a894',frame:'#d3c5ae',coverBg:'#ded0b9',coverFg:'#78644f'};
  }
  // Bespoke Märke backgrounds: generated entirely by Canvas. No Knotes assets, images,
  // or proprietary background patterns are included. Decoration stays away from the quote.
  function grain(ctx,seed,count,color){
    let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
    ctx.fillStyle=color;
    for(let i=0;i<count;i++){
      const x=rand()*WIDTH,y=rand()*HEIGHT,r=rand()>.93?2:1;
      ctx.fillRect(x,y,r,r);
    }
  }
  function softSpot(ctx,x,y,r,inner,outer){
    const g=ctx.createRadialGradient(x,y,1,x,y,r);
    g.addColorStop(0,inner);g.addColorStop(1,outer);
    ctx.fillStyle=g;ctx.fillRect(Math.max(0,x-r),Math.max(0,y-r),2*r,2*r);
  }
  function strokePath(ctx,points,col,width){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i];const [px,py]=points[i-1];
      ctx.quadraticCurveTo(px,py,(px+x)/2,(py+y)/2);
    }
    ctx.lineTo(...points[points.length-1]);ctx.lineWidth=width;ctx.strokeStyle=col;ctx.stroke();
  }
  function paintBackground(ctx,theme){
    if(theme==='night'){
      // 夜航：ink-indigo, faint atmospheric silk and a tiny invented star chart.
      const g=ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
      g.addColorStop(0,'#121a32');g.addColorStop(.5,'#202f49');g.addColorStop(1,'#29374b');
      ctx.fillStyle=g;ctx.fillRect(0,0,WIDTH,HEIGHT);
      softSpot(ctx,965,205,540,'rgba(145,154,174,.23)','rgba(145,154,174,0)');
      softSpot(ctx,160,1320,550,'rgba(102,136,159,.13)','rgba(102,136,159,0)');
      ctx.save();ctx.translate(780,1000);ctx.rotate(-.38);
      for(let i=0;i<7;i++){
        ctx.strokeStyle=`rgba(179,195,198,${.025+i*.008})`;ctx.lineWidth=28-i*2;
        ctx.beginPath();ctx.ellipse(0,0,280+i*54,580+i*64,0,-1.2,.46);ctx.stroke();
      }
      ctx.restore();
      // A restrained navigation chart, unlike the old scattered-star background.
      ctx.strokeStyle='rgba(225,223,202,.19)';ctx.lineWidth=1.6;
      const pts=[[730,1046],[887,983],[1010,1080],[963,1220],[804,1266]];
      ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.stroke();
      for(let i=0;i<pts.length;i++){
        const [x,y]=pts[i];ctx.beginPath();ctx.arc(x,y,3.6,0,Math.PI*2);ctx.fillStyle='rgba(246,232,201,.64)';ctx.fill();
      }
      ctx.strokeStyle='rgba(240,230,204,.24)';ctx.lineWidth=1.1;
      ctx.beginPath();ctx.arc(885,1130,178,-.3,2.65);ctx.stroke();
      ctx.beginPath();ctx.arc(885,1130,210,.7,3.12);ctx.stroke();
      grain(ctx,2008,980,'rgba(234,243,238,.12)');
    } else if(theme==='minimal'){
      // 紙序：ivory paper with a restrained Bauhaus-like print register.
      const g=ctx.createLinearGradient(50,0,930,HEIGHT);
      g.addColorStop(0,'#fffefa');g.addColorStop(.55,'#f8f7f2');g.addColorStop(1,'#f0f2ed');
      ctx.fillStyle=g;ctx.fillRect(0,0,WIDTH,HEIGHT);
      softSpot(ctx,980,1095,480,'rgba(184,200,182,.30)','rgba(184,200,182,0)');
      softSpot(ctx,85,120,325,'rgba(229,214,194,.16)','rgba(229,214,194,0)');
      ctx.strokeStyle='rgba(113,132,119,.18)';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(65,82);ctx.lineTo(1010,82);ctx.stroke();
      ctx.beginPath();ctx.moveTo(65,1350);ctx.lineTo(1010,1350);ctx.stroke();
      ctx.fillStyle='#a1b09e';ctx.fillRect(72,135,5,98);
      ctx.strokeStyle='rgba(115,137,124,.17)';ctx.lineWidth=2;
      for(let i=0;i<6;i++){
        const x=886+i*24;
        ctx.beginPath();ctx.moveTo(x,918);ctx.bezierCurveTo(x-152,1030,x+66,1140,x-22,1260);ctx.stroke();
      }
      ctx.strokeStyle='rgba(98,120,104,.27)';ctx.beginPath();ctx.arc(956,1164,86,0,Math.PI*2);ctx.stroke();
      grain(ctx,43,750,'rgba(105,112,103,.09)');
    } else if(theme==='mountain'){
      // 雲岫：abstract mist / layered hand-built ridges. No stock photos.
      const g=ctx.createLinearGradient(0,0,0,HEIGHT);
      g.addColorStop(0,'#f1f2ed');g.addColorStop(.65,'#e4e9e4');g.addColorStop(1,'#c3d0c8');
      ctx.fillStyle=g;ctx.fillRect(0,0,WIDTH,HEIGHT);
      softSpot(ctx,1000,240,420,'rgba(251,253,242,.65)','rgba(251,253,242,0)');
      softSpot(ctx,90,870,510,'rgba(255,255,248,.42)','rgba(255,255,248,0)');
      const layers=[
        {start:1100,col:'rgba(113,151,139,.14)',pts:[[0,80],[165,-25],[320,60],[492,-58],[665,18],[840,-46],[1080,35]]},
        {start:1204,col:'rgba(87,126,120,.17)',pts:[[0,-15],[185,-91],[375,-16],[574,-108],[780,-10],[970,-75],[1080,-28]]},
        {start:1326,col:'rgba(78,110,106,.20)',pts:[[0,-62],[180,-113],[368,-63],[595,-149],[781,-83],[975,-131],[1080,-97]]}
      ];
      for(const l of layers){
        ctx.fillStyle=l.col;ctx.beginPath();ctx.moveTo(0,HEIGHT);ctx.lineTo(0,l.start+l.pts[0][1]);
        for(let i=1;i<l.pts.length;i++){
          const prev=l.pts[i-1],cur=l.pts[i];ctx.quadraticCurveTo(prev[0],l.start+prev[1],(prev[0]+cur[0])/2,l.start+(prev[1]+cur[1])/2);
        }
        const last=l.pts.at(-1);ctx.lineTo(last[0],l.start+last[1]);ctx.lineTo(WIDTH,HEIGHT);ctx.closePath();ctx.fill();
      }
      // Atmospheric contour echo follows the lower right only.
      for(let j=0;j<7;j++){
        const y=935+j*30;
        strokePath(ctx,[[720,y+35],[800,y-35],[880,y+13],[960,y-33],[1080,y-5]],'rgba(68,114,104,.075)',1.5);
      }
      ctx.strokeStyle='rgba(108,145,136,.23)';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(85,145);ctx.lineTo(215,145);ctx.stroke();
      grain(ctx,788,850,'rgba(66,90,87,.08)');
    } else if(theme==='teal'){
      // 潮汐植影：deep jade, organic ripples and drawn botanical branches.
      const g=ctx.createLinearGradient(50,0,950,HEIGHT);
      g.addColorStop(0,'#103b35');g.addColorStop(.54,'#17534b');g.addColorStop(1,'#286b5e');
      ctx.fillStyle=g;ctx.fillRect(0,0,WIDTH,HEIGHT);
      softSpot(ctx,970,50,590,'rgba(131,178,144,.27)','rgba(131,178,144,0)');
      softSpot(ctx,30,1350,580,'rgba(112,179,165,.18)','rgba(112,179,165,0)');
      ctx.save();ctx.translate(790,1060);ctx.rotate(.25);
      for(let i=0;i<8;i++){
        ctx.strokeStyle=`rgba(205,233,199,${.055+i*.008})`;
        ctx.lineWidth=1.7;
        ctx.beginPath();ctx.ellipse(0,0,255+i*31,410+i*40,0,-.8,1.2);ctx.stroke();
      }
      ctx.restore();
      function branch(x,y,mirror=1){
        ctx.strokeStyle='rgba(226,232,199,.25)';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x-45*mirror,y-160,x+75*mirror,y-295,x+20*mirror,y-455);ctx.stroke();
        for(let k=0;k<7;k++){
          const xx=x+20*mirror-k*5*mirror,yy=y-45-k*60;
          ctx.save();ctx.translate(xx,yy);ctx.rotate((k%2?1:-1)*.65);
          ctx.beginPath();ctx.ellipse(16*mirror,0,39,11,0,0,Math.PI*2);
          ctx.strokeStyle='rgba(213,232,205,.16)';ctx.lineWidth=1.4;ctx.stroke();ctx.restore();
        }
      }
      branch(1035,685,1);branch(100,1450,-1);
      grain(ctx,431,1000,'rgba(234,252,221,.10)');
    } else {
      ctx.fillStyle='#f3eee4';ctx.fillRect(0,0,WIDTH,HEIGHT);
      ctx.fillStyle='#eee4d5';ctx.fillRect(36,36,1008,1368);
      ctx.strokeStyle='#c5b39c';ctx.lineWidth=2;ctx.strokeRect(62,62,956,1316);
      ctx.fillStyle='rgba(190,172,147,.12)';for(let i=0;i<22;i++)ctx.fillRect(70,120+i*54,945,1);
    }
  }
  function drawFooter(ctx,theme,book,colors){
    const x=114, y=1218;
    ctx.strokeStyle=colors.line;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(958,y);ctx.stroke();
    ctx.fillStyle=colors.ink;ctx.font='bold 33px "Microsoft YaHei", "PingFang SC", sans-serif';ctx.textAlign='left';
    const title=cleanText(book.title)||'未命名書籍';
    let t=title;while(ctx.measureText(t).width>840&&t.length>1)t=t.slice(0,-1);
    if(t!==title)t=t+'…';ctx.fillText('《'+t+'》',x,1279);
    ctx.fillStyle=colors.sub;ctx.font='25px "Microsoft YaHei", sans-serif';
    let author=cleanText(book.author)||'作者未提供';while(ctx.measureText(author).width>840&&author.length>1)author=author.slice(0,-1);
    ctx.fillText(author,x,1325);
    ctx.font='20px "Microsoft YaHei",sans-serif';ctx.textAlign='right';ctx.fillText('Märke · 書痕',958,1376);
  }
  function drawCard(ctx,book,entry,theme,coverImage=null){
    if(!THEMES.some(x=>x.id===theme))theme='paper';
    const colors=paletteFor(theme);
    ctx.save();ctx.clearRect(0,0,WIDTH,HEIGHT);paintBackground(ctx,theme);
    ctx.fillStyle=colors.sub;ctx.textAlign='left';ctx.font='bold 25px "Microsoft YaHei",sans-serif';
    ctx.fillText(entry.type==='book'?'BOOK SHARE  /  書籍分享':entry.type==='note'?'READING NOTE  /  筆記':'BOOK HIGHLIGHT  /  書摘',116,187);
    ctx.strokeStyle=colors.line;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(116,227);ctx.lineTo(755,227);ctx.stroke();
    drawCover(ctx,coverImage,colors);
    ctx.fillStyle=colors.line;ctx.font='bold 144px Georgia,serif';ctx.fillText('“',108,414);
    const quote=cleanText(entry.text)||'（沒有內容）';
    const fontFamily='"Noto Serif CJK SC","Source Han Serif SC","Songti SC","Microsoft YaHei",serif';
    const relatedNotes=Array.isArray(entry.relatedNotes)?entry.relatedNotes.filter(x=>typeof x==='string'&&x.trim()).slice(0,12):[];
    const text= textLayout(ctx,quote,{maxWidth:836,maxHeight:relatedNotes.length?495:735,fontFamily});
    ctx.fillStyle=colors.ink;ctx.textAlign='left';ctx.textBaseline='top';
    ctx.font=`${text.fontSize}px ${fontFamily}`;
    let y=420;
    for(const line of text.lines){ctx.fillText(line,119,y);y+=text.lineHeight;}
    let noteTruncated=false;
    if(relatedNotes.length){
      const top=Math.min(1080,Math.max(y+25,680)),height=Math.min(1100-top,340);
      ctx.fillStyle=theme==='night'?'rgba(233,223,255,.10)':theme==='teal'?'rgba(255,255,255,.16)':'rgba(131,110,163,.09)';
      ctx.beginPath();roundRect(ctx,108,top,866,height,16);ctx.fill();
      ctx.fillStyle=colors.sub;ctx.textBaseline='top';ctx.font='bold 24px "Microsoft YaHei", sans-serif';
      ctx.fillText(`我的筆記  ·  ${relatedNotes.length}`,136,top+20);
      const content=relatedNotes.join('\n\n');
      const notefont='"Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      const layout=textLayout(ctx,content,{maxWidth:792,maxHeight:Math.max(20,height-80),fontFamily:notefont,minFont:20,maxFont:28});
      noteTruncated=layout.overflow;
      ctx.fillStyle=colors.ink;ctx.font=`${layout.fontSize}px ${notefont}`;
      let ny=top+62;for(const line of layout.lines){ctx.fillText(line,136,ny);ny+=layout.lineHeight;}
    }
    drawFooter(ctx,theme,book,colors);
    ctx.restore();
    return {truncated:text.overflow||noteTruncated,fontSize:text.fontSize,lines:text.lines.length,width:WIDTH,height:HEIGHT};
  }
  function loadCover(src){
    return new Promise(resolve=>{
      if(!/^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(String(src||'')))return resolve(null);
      const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src=src;
    });
  }
  async function generate(book,entry,theme){
    const canvas=document.createElement('canvas');canvas.width=WIDTH;canvas.height=HEIGHT;
    const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('你的顯示環境不支援 Canvas');
    const cover=await loadCover(book.cover);
    const meta=drawCard(ctx,book,entry,theme,cover);
    return {...meta,dataUrl:canvas.toDataURL('image/png')};
  }
  return {WIDTH,HEIGHT,THEMES,cleanText,safeFileName,wrapLines,textLayout,paintBackground,drawCard,generate};
});
