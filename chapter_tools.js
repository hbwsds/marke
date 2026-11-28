'use strict';
/** Märke original chapter matching utilities. Only explicit chapter data or user-defined ranges are trusted. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.MarkeChapters=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
  const clean=value=>String(value??'').replace(/\u00a0/g,' ').trim();
  const validNumber=value=>{
    const s=clean(value);
    if(!/^\d{1,9}$/.test(s))return null;
    const n=Number(s);return Number.isSafeInteger(n)&&n>=1?n:null;
  };
  function span(entry,kind){
    if(kind==='page'){
      const raw=clean(entry?.page);
      const m=/^(?:第\s*)?(\d+)(?:\s*[頁页])?$/.exec(raw);
      const n=validNumber(m?.[1]);return n===null?null:{start:n,end:n};
    }
    if(kind!=='location')return null;
    const raw=clean(entry?.location);
    const m=/^(?:位置\s*)?(?:Location\s*)?#?\s*(\d+)\s*(?:[-–—]\s*#?\s*(\d+))?$/i.exec(raw);
    if(!m)return null;
    const start=validNumber(m[1]),end=validNumber(m[2]||m[1]);
    return start!==null&&end!==null&&start<=end?{start,end}:null;
  }
  function validateRange(input){
    if(!input||typeof input!=='object')return null;
    const kind=input.kind==='page'?'page':input.kind==='location'?'location':null;
    const start=validNumber(input.start),end=validNumber(input.end);
    const chapter=clean(input.chapter).slice(0,120);
    if(!kind||start===null||end===null||start>end||!chapter)return null;
    const id=typeof input.id==='string'&&/^[\w-]{1,90}$/.test(input.id)?input.id:'';
    return {id,kind,start,end,chapter};
  }
  function normalizeRanges(raw){
    if(!Array.isArray(raw))return [];
    return raw.slice(0,500).map(validateRange).filter(Boolean).map((rule,i)=>({...rule,id:rule.id||`legacy-rule-${i}`}));
  }
  function covers(entry,rule){
    const p=span(entry,rule.kind);
    // Do not label a highlight spanning across an unknown chapter boundary.
    return !!p&&p.start>=rule.start&&p.end<=rule.end;
  }
  function resolveChapter(book,entry){
    const original=clean(entry?.chapter);
    if(original)return {name:original,source:'original'};
    const ranges=normalizeRanges(book?.chapterRanges);
    for(let i=ranges.length-1;i>=0;i--){
      if(covers(entry,ranges[i]))return {name:ranges[i].chapter,source:'range',rule:ranges[i]};
    }
    return {name:'',source:'none'};
  }
  function preview(book,rule,overwrite=false){
    const valid=validateRange(rule);
    if(!valid)return {matched:0,eligible:0,protected:0};
    let matched=0,eligible=0,protectedCount=0;
    for(const entry of book?.entries||[]){
      if(!covers(entry,valid))continue;
      matched++;
      if(clean(entry.chapter)&&!overwrite)protectedCount++;else eligible++;
    }
    return {matched,eligible,protected:protectedCount};
  }
  function applyRule(book,rule,{overwrite=false}={}){
    const checked=validateRange(rule);
    if(!checked)throw Error('章節名稱或位置範圍不正確');
    if(!book||!Array.isArray(book.entries))throw Error('書籍沒有記錄');
    const old=normalizeRanges(book.chapterRanges);
    if(old.length>=500)throw Error('每本書最多 500 條章節對照');
    checked.id=checked.id||`rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
    const counts=preview(book,checked,overwrite);
    old.push(checked);book.chapterRanges=old;
    for(const entry of book.entries){
      if(covers(entry,checked)&&(!clean(entry.chapter)||overwrite))entry.chapter=checked.chapter;
    }
    return {...counts,rule:checked};
  }
  function applySelected(book,ids,chapter,{overwrite=true}={}){
    const name=clean(chapter).slice(0,120);
    if(!name)throw Error('請填寫章節名稱');
    if(!book||!Array.isArray(book.entries))throw Error('書籍沒有記錄');
    const chosen=ids instanceof Set?ids:new Set(ids||[]);
    let changed=0,protectedCount=0;
    for(const entry of book.entries){
      if(!chosen.has(entry.id))continue;
      if(clean(entry.chapter)&&!overwrite){protectedCount++;continue;}
      if(entry.chapter!==name){entry.chapter=name;changed++;}
    }
    return {changed,protected:protectedCount};
  }
  function hydrateFromRanges(book){
    if(!book||!Array.isArray(book.entries))return 0;
    let added=0;
    for(const entry of book.entries){
      if(clean(entry.chapter))continue;
      const candidate=resolveChapter(book,entry);
      if(candidate.source==='range') {entry.chapter=candidate.name;added++;}
    }
    return added;
  }
  return {clean,span,validateRange,normalizeRanges,covers,resolveChapter,preview,applyRule,applySelected,hydrateFromRanges};
});
