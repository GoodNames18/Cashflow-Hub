export function noteMatches(note,filter='all',query='',now=Date.now()){
 const q=query.trim().toLocaleLowerCase();if(q&&(note.passwordLock||!`${note.title||''} ${note.body||''} ${note.bodyAfter||''} ${(note.items||[]).filter(i=>!isSpaceMarker(i,note)).map(i=>i.text).join(' ')}`.toLocaleLowerCase().includes(q)))return false;
 if(filter==='deleted')return !!note.deletedAt;if(note.deletedAt)return false;
 if(filter==='archive')return !!note.archived;if(note.archived)return false;
 if(filter==='reminders')return !!note.reminder;if(filter==='pinned')return !!note.pinned;
 if(filter.startsWith('label:'))return note.labelId===filter.slice(6);return true;
}
export function compareNotes(a,b,sort='updated'){if(sort==='title')return String(a.passwordLock?'Locked note':a.title||a.body||'').localeCompare(String(b.passwordLock?'Locked note':b.title||b.body||''));return (Number(b[sort==='created'?'createdAt':'updatedAt'])||0)-(Number(a[sort==='created'?'createdAt':'updatedAt'])||0);}
export function changeNoteState(note,action,now=Date.now()){const next={...note,updatedAt:now};if(action==='delete')next.deletedAt=now;else if(action==='restore')delete next.deletedAt;else if(action==='archive')next.archived=true;else if(action==='unarchive')next.archived=false;else throw Error('Unknown note action');return next;}
export const isSpaceMarker=(item,note)=>note?.permanentSpace===true&&!item?.divider&&!item?.checked&&/^\s*\[space(?:up|down)?\]\s*$/i.test(item?.text||'');
export const spaceDirection=item=>/^\s*\[spacedown\]\s*$/i.test(item?.text||'')?'down':'up';
export function insertAtSpace(items,marker,item){
 const index=items.indexOf(marker);if(index<0)return false;
 markChecklistCreated(items,item);if(marker.spaceMarker)item.spaceAnchorId=marker.id;items.splice(index+(spaceDirection(marker)==='down'?1:0),0,item);return true;
}
export function createChecklistItem(text,id){return {id:id(),text,checked:false,...(text.trim()?{createdAt:Date.now()}:{})};}
export function checklistFromText(text,id=()=>crypto.randomUUID()){return String(text).split('\n').map(t=>t.trim()).filter(Boolean).map(text=>createChecklistItem(text,id));}
export function removeLabel(notes,labelId){return notes.map(n=>n.labelId===labelId?{...n,labelId:''}:n);}

// Manual order lives separately from content dates. New notes appear first.
export function customNoteIds(notes,saved=[]){
 const ids=new Set(notes.map(n=>n.id));const known=[...new Set((Array.isArray(saved)?saved:[]).filter(id=>ids.has(id)))];const seen=new Set(known);
 return [...notes.filter(n=>!seen.has(n.id)).sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0)).map(n=>n.id),...known];
}
export function reorderVisibleNotes(allIds,visibleIds){
 const visible=[...new Set(visibleIds)].filter(id=>allIds.includes(id)),members=new Set(visible);let index=0;
 return allIds.map(id=>members.has(id)?visible[index++]:id);
}

// A row's original timestamp belongs to the current nonblank entry.
export function setChecklistText(item,text,now=Date.now(),items=[]){
 const wasBlank=!item.text?.trim(),isBlank=!text.trim();
 if(isBlank){
  delete item.createdAt;
  delete item.addedOrder;
  delete item.conversionCreatedAt;
  delete item.originalDateUnavailable;
  delete item.recoveredFromCheckboxText;
 }else if(wasBlank){
  item.createdAt=now;
  item.addedOrder=nextChecklistOrder(items);
  delete item.conversionCreatedAt;
  delete item.originalDateUnavailable;
  delete item.recoveredFromCheckboxText;
 }
 item.text=text;
 return item;
}

// Navigation history is separate from the nonblank entry order used by totals.
export function ensureChecklistCreationOrder(items=[]){
 let next=items.reduce((max,item)=>Math.max(max,Number(item.creationOrder)||0,Number(item.addedOrder)||0),0);
 const assigned=new Set(items.map(item=>item.creationOrder).filter(Number.isFinite));
 for(const item of items){
  if(item.divider||item.spaceMarker||Number.isFinite(item.creationOrder))continue;
  const legacy=Number(item.addedOrder);
  item.creationOrder=legacy>0&&!assigned.has(legacy)?legacy:++next;
  assigned.add(item.creationOrder);
 }
}
export function markChecklistCreated(items,item){
 ensureChecklistCreationOrder(items);
 item.creationOrder=items.reduce((max,row)=>Math.max(max,Number(row.creationOrder)||0),0)+1;
 return item;
}
export function previousCreatedChecklist(items,item){
 ensureChecklistCreationOrder(items);
 const candidates=items.filter(other=>other.id!==item.id&&!other.divider&&!other.spaceMarker);
 const previous=candidates.filter(other=>other.creationOrder<item.creationOrder).sort((a,b)=>b.creationOrder-a.creationOrder)[0];
 return previous||candidates.sort((a,b)=>a.creationOrder-b.creationOrder)[0]||null;
}
// Once assigned, row addition order survives dragging, editing and undo/redo.
function nextChecklistOrder(items){return items.reduce((max,item)=>Math.max(max,Number(item.addedOrder)||0),0)+1;}
export function ensureChecklistOrder(items=[]){
 let next=nextChecklistOrder(items);
 const missing=items.filter(item=>item.text?.trim()&&!item.spaceMarker&&!Number.isFinite(item.addedOrder));
 missing.sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
 for(const item of missing)item.addedOrder=next++;
}


export const hasPinTag=text=>/\[pin\]/i.test(String(text||''));
export const stripPinTag=text=>String(text||'').replace(/\[pin\]/gi,'');
export const isPinnedRow=item=>!!item?.pinned||hasPinTag(item?.text);
export function pinEditAllowed(before,after){
 if(!before.lockPinnedText&&!before.lockPinnedPositions)return true;
 if(before.kind!==after.kind)return !(before.kind==='list'?(before.items||[]).some(isPinnedRow):hasPinTag(before.body));
 if(before.kind==='list'){
  const previous=before.items||[],next=after.items||[];
  for(const item of previous.filter(isPinnedRow)){
   const target=next.find(x=>x.id===item.id);
   if(before.lockPinnedText&&(!target||target.text!==item.text||JSON.stringify(target.format||{})!==JSON.stringify(item.format||{})))return false;
   if(before.lockPinnedPositions&&target){
    const a=previous.indexOf(item),b=next.indexOf(target);
    for(const other of previous){const j=next.findIndex(x=>x.id===other.id);if(j>=0&&other!==item&&(previous.indexOf(other)<a)!==(j<b))return false;}
   }
  }
  return true;
 }
 const a=String(before.body||'').split('\n'),b=String(after.body||'').split('\n');
 const pins=a.map((line,i)=>({line,i})).filter(x=>hasPinTag(x.line));
 if(before.lockPinnedText){
  const counts=new Map();for(const line of b)counts.set(line,(counts.get(line)||0)+1);
  for(const {line} of pins){if(!counts.get(line))return false;counts.set(line,counts.get(line)-1);}
 }
 if(before.lockPinnedPositions){
  for(const {line,i} of pins){
   if(b.includes(line)&&b[i]!==line)return false;
   if(!b.includes(line)&&b.some((value,j)=>j!==i&&hasPinTag(value)&&!a.includes(value)))return false;
  }
 }
 return true;
}
