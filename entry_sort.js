'use strict';
/** Sort reading groups for display without changing saved notes or their relationships. */
(function(root,factory){
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.MarkeEntrySort=api;
})(typeof globalThis!=='undefined'?globalThis:null,()=>{
 const MODES=Object.freeze(['original','time-asc','time-desc','notes-first']);
 function dateValue(raw){
   const text=String(raw||'').trim();
   if(!text)return null;
   // Kindle and imported HTML dates may be ISO or Chinese/Japanese dates.
   const normalized=text.replace(/[年月./]/g,'-').replace(/日/g,'');
   const m=/(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(normalized);
   if(m){
     const y=Number(m[1]),mo=Number(m[2]),day=Number(m[3]);
     const t=Date.UTC(y,mo-1,day),d=new Date(t);
     return d.getUTCFullYear()===y&&d.getUTCMonth()===mo-1&&d.getUTCDate()===day?t:null;
   }
   const fallback=Date.parse(text);
   return Number.isFinite(fallback)?fallback:null;
 }
 function groupDate(group){
   // The quoted highlight date, not the date a linked note was written, controls order.
   const entry=group?.highlight||group?.notes?.[0];
   return dateValue(entry?.date||entry?.recordedAt);
 }
 function hasLinkedNotes(group){return !!(group?.highlight && Array.isArray(group.notes)&&group.notes.length);}
 function sortUnits(groups,mode='original'){
   if(!Array.isArray(groups))return [];
   const kind=MODES.includes(mode)?mode:'original';
   const decorated=groups.map((group,index)=>({group,index,date:groupDate(group)}));
   if(kind==='original')return decorated.map(x=>x.group);
   decorated.sort((a,b)=>{
     if(kind==='notes-first'){
       const delta=Number(hasLinkedNotes(b.group))-Number(hasLinkedNotes(a.group));
       return delta||a.index-b.index;
     }
     if(a.date===null||b.date===null){
       if(a.date===null && b.date!==null)return 1;
       if(b.date===null && a.date!==null)return -1;
       return a.index-b.index;
     }
     const diff=kind==='time-asc'?a.date-b.date:b.date-a.date;
     return diff||a.index-b.index;
   });
   return decorated.map(x=>x.group);
 }
 return {MODES,dateValue,groupDate,hasLinkedNotes,sortUnits};
});
