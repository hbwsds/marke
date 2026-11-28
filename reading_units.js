'use strict';
/** Grouping and user-controlled relationships for Open Knotes. No Knotes proprietary code. */
(function(root, factory){
  const api=factory();
  if(typeof module!=='undefined' && module.exports)module.exports=api;
  if(root)root.OpenKnotesReadingUnits=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
  const clean=s=>String(s??'').trim().replace(/\s+/g,' ');
  const key=e=>String(e?.sourceKey||e?.id||'');
  function position(e){
    const match=/#?\s*(\d+)\s*(?:-\s*(\d+))?/.exec(String(e?.location||''));
    return match?[Number(match[1]),Number(match[2]||match[1])]:null;
  }
  function overlap(a,b){return !!(a&&b&&a[0]<=b[1]&&b[0]<=a[1]);}
  function sameContext(h,n){
    if(clean(h.chapter)!==clean(n.chapter))return false;
    if(h.date && n.date && h.date!==n.date)return false;
    return !!(h.date||n.date||h.chapter||n.chapter);
  }
  function build(entries){
    const records=Array.isArray(entries)?entries.filter(e=>e&&typeof e.text==='string'):[];
    const highlights=records.filter(e=>e.type!=='note');
    const byKey=new Map();
    const unitByEntry=new Map();
    highlights.forEach(h=>{const u={highlight:h,notes:[],inferred:new Set(),index:records.indexOf(h)};
      unitByEntry.set(h,u);if(key(h))byKey.set(key(h),u);if(h.id)byKey.set(h.id,u);
    });
    const unattached=[];
    records.forEach((note,i)=>{
      if(note.type!=='note')return;
      let target=null,inferred=false;
      if(note.parentHighlightKey){target=byKey.get(String(note.parentHighlightKey))||null;}
      if(!target&&!note.parentHighlightKey&&!note.linkDisabled){
        const earlier=records.slice(Math.max(0,i-9),i).filter(e=>e.type!=='note');
        const notePos=position(note);
        if(notePos){
          const hit=earlier.reverse().find(h=>sameContext(h,note)&&overlap(position(h),notePos));
          if(hit)target=unitByEntry.get(hit);
        }else{
          const prev=records[i-1];
          const previousHighlight=prev?.type!=='note'?prev:unitByEntry.get(prev)?.highlight;
          // Conservative fallback for old Knotes HTML: a note immediately following a highlight
          // in the same dated chapter is only a *suggestion*, never stored as a fact.
          if(previousHighlight && !position(previousHighlight) && sameContext(previousHighlight,note) && i>0){
            target=unitByEntry.get(previousHighlight);
          }
        }
        inferred=!!target;
      }
      if(target){target.notes.push(note);unitByEntry.set(note,target);if(inferred)target.inferred.add(note.id);}else{
        const u={highlight:null,notes:[note],inferred:new Set(),index:i};unattached.push(u);unitByEntry.set(note,u);
      }
    });
    return [...unitByEntry.values(),...unattached].filter((u,i,arr)=>arr.indexOf(u)===i).sort((a,b)=>a.index-b.index);
  }
  return {build,key,position,overlap};
});
