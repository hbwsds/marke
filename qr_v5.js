'use strict';
/* Self-contained QR byte-mode encoder: QR Code version 5, ECC level L, mask 0.
   ISO/IEC 18004 standard algorithms; capacity 106 UTF-8 bytes. No third-party requests. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;if(root)root.MarkeQr=api;})(typeof globalThis!=='undefined'?globalThis:null,()=>{
  const SIZE=37,DATA=108,ECC=26;
  function mul(x,y){let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11d);z^=((y>>>i)&1)*x;}return z&255;}
  function ecc(data){
    let gen=[1],power=1;
    for(let i=0;i<ECC;i++){const out=Array(gen.length+1).fill(0);for(let j=0;j<gen.length;j++){out[j]^=gen[j];out[j+1]^=mul(gen[j],power);}gen=out;power=mul(power,2);}
    let result=Array(ECC).fill(0);
    for(const b of data){const factor=b^result.shift();result.push(0);for(let j=0;j<ECC;j++)result[j]^=mul(gen[j+1],factor);}
    return result;
  }
  function encode(text){
    const bytes=Array.from(new TextEncoder().encode(String(text)));
    if(!bytes.length||bytes.length>106)throw Error('QR Code 連結過長（最多 106 UTF-8 位元組）');
    const bits=[];function append(value,n){for(let i=n-1;i>=0;i--)bits.push((value>>>i)&1);}
    append(4,4);append(bytes.length,8);bytes.forEach(b=>append(b,8));append(0,Math.min(4,DATA*8-bits.length));while(bits.length%8)bits.push(0);
    const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
    while(data.length<DATA)data.push(data.length%2===0?0xec:0x11);
    const words=data.concat(ecc(data));
    const matrix=Array.from({length:SIZE},()=>Array(SIZE).fill(false));
    const reserved=Array.from({length:SIZE},()=>Array(SIZE).fill(false));
    function set(x,y,v){if(x<0||y<0||x>=SIZE||y>=SIZE)return;matrix[y][x]=!!v;reserved[y][x]=true;}
    for(const [x0,y0] of [[0,0],[SIZE-7,0],[0,SIZE-7]]){
      for(let dy=-1;dy<=7;dy++)for(let dx=-1;dx<=7;dx++){
        const x=x0+dx,y=y0+dy;
        const dark=dx>=0&&dx<=6&&dy>=0&&dy<=6&&(dx===0||dx===6||dy===0||dy===6||(dx>=2&&dx<=4&&dy>=2&&dy<=4));
        set(x,y,dark);
      }
    }
    for(let i=8;i<SIZE-8;i++){set(i,6,i%2===0);set(6,i,i%2===0);}
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(30+dx,30+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
    // ECC level L has format ECL bits 01. Mask 0: (x + y) % 2 == 0.
    const fmtData=(1<<3)|0;let rem=fmtData;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);
    const fmt=((fmtData<<10)|rem)^0x5412;
    function bit(i){return (fmt>>>i)&1;}
    for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
    for(let i=9;i<15;i++)set(14-i,8,bit(i));
    for(let i=0;i<8;i++)set(SIZE-1-i,8,bit(i));
    for(let i=8;i<15;i++)set(8,SIZE-15+i,bit(i));
    set(8,SIZE-8,true);
    let k=0;
    for(let right=SIZE-1;right>=1;right-=2){
      if(right===6)right=5;
      for(let vert=0;vert<SIZE;vert++){
        const y=((right+1)&2)?vert:SIZE-1-vert;
        for(let dx=0;dx<2;dx++){
          const x=right-dx;
          if(reserved[y][x])continue;
          const b=(k<words.length*8)?(words[k>>>3]>>>(7-(k&7)))&1:0;k++;
          matrix[y][x]=!!(b^(((x+y)%2)===0));
        }
      }
    }
    return matrix;
  }
  function draw(ctx,text,x,y,size=160){const grid=encode(text),unit=size/(SIZE+8);ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size);ctx.fillStyle='#19241e';for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++)if(grid[r][c])ctx.fillRect(x+(c+4)*unit,y+(r+4)*unit,Math.ceil(unit),Math.ceil(unit));}
  return {SIZE,DATA,encode,draw};
});
