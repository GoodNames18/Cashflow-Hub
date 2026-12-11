import {formatTextField} from './cfh-number-format.mjs';
import {checklistMathResults} from './cfh-notes-math.mjs';
import {nameTotals} from './cfh-notes-tools.mjs';
import {applyNoteFormat,checklistRowColors} from './cfh-notes-content.mjs';
import {createChecklistItem,reorderVisibleNotes,setChecklistText,ensureChecklistOrder,ensureChecklistCreationOrder,markChecklistCreated,previousCreatedChecklist,isPinnedRow,stripPinTag,isSpaceMarker,insertAtSpace,spaceDirection} from './cfh-notes-model.mjs';

const timestampFormat=new Intl.DateTimeFormat('en-PH',{
 month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true
});

export function numberFirstKeyboard(value,note,manual=null){
 return note?.numberFirst!==false&&(manual==='decimal'||(manual!=='text'&&/^[+-]?[\d,.]*$/.test(value)));
}
export function isAppleTouchKeyboard(nav){
 return /iPad|iPhone|iPod/i.test(nav?.userAgent||'')||(/Mac/i.test(nav?.platform||'')&&nav?.maxTouchPoints>1);
}
export function showChecklistTotals(note){return note?.showRightTotal===true&&note?.showDateTime!==true;}

function itemTimestamp(item){
 const date=new Date(item.createdAt);
 if(!Number.isFinite(item.createdAt)||!Number.isFinite(date.getTime()))return 'Date unavailable';
 const parts=timestampFormat.formatToParts(date);
 const datePart=type=>parts.find(part=>part.type===type).value;
 return datePart('hour')+':'+datePart('minute')+' '+datePart('dayPeriod').toUpperCase()+' · '
  +datePart('month')+' '+datePart('day')+', '+datePart('year');
}

export function checklistNameCompletion(value,items,excludeId){
 const match=/^([+-]?[\d,.]+[km]?\s+)([\p{L}][\p{L} '\-]*)$/iu.exec(value);
 if(!match)return null;
 const prefix=match[2],lower=prefix.toLocaleLowerCase();
 const names=new Map();
 for(const item of items||[]){
  if(item.id===excludeId||item.divider)continue;
  const previous=/^[+-]?[\d,.]+[km]?\s+([\p{L}][\p{L} '\-]*)$/iu.exec(item.text?.trim()||'');
  if(!previous)continue;
  const name=previous[1],key=name.toLocaleLowerCase(),existing=names.get(key);
  names.set(key,{name,count:(existing?.count||0)+1});
 }
 const candidates=[...names.values()].filter(item=>item.name.toLocaleLowerCase().startsWith(lower));
 candidates.sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
 const name=candidates[0]?.name;
 const capitalized=prefix[0].toLocaleUpperCase()+prefix.slice(1);
 const suggested=match[1]+capitalized+(name?.slice(prefix.length)||'');
 const accepted=name?match[1]+name:suggested;
 return {value:suggested,start:match[1].length+capitalized.length,...(accepted!==suggested&&suggested.length>match[1].length+capitalized.length?{accepted}:{})};
}

export function createChecklist(host,addButton,{changed,id,palette={},colorsChanged=()=>{}}){
 let note=null,moving=null,swipe=null,suppressSwipeClick=false,hold=null,rowMenu=null,dateOffset=0;
 const style=document.createElement('style');
 style.textContent=`
  #cfhNotesChecklist .cfh-note-check-row{touch-action:pan-y pinch-zoom}
  #cfhNotesChecklist .cfh-check-entry{display:flex;align-items:baseline;flex-wrap:wrap;gap:3px 7px;flex:1;min-width:0}
  #cfhNotesChecklist .cfh-check-keyboard{display:none;flex:0 0 auto;min-height:30px;padding:3px 8px;border:1px solid #8888;border-radius:8px;background:transparent;color:inherit;font-size:12px;touch-action:manipulation}
  #cfhNotesChecklist .cfh-note-check-row:focus-within .cfh-check-keyboard:not([hidden]){display:inline-flex;align-items:center}
  #cfhNotesChecklist .cfh-check-entry textarea{flex:1 1 120px;min-width:0;width:120px}
  #cfhNotesChecklist .is-editing .cfh-check-entry{padding-right:28px}
  #cfhNotesChecklist .is-editing .cfh-check-entry textarea{padding-right:0}
  #cfhNotesChecklist .cfh-check-math-result{font:600 16px/24px Arial,sans-serif;color:#087959;white-space:pre-wrap;overflow-wrap:anywhere}
  #cfhNotesChecklist .cfh-check-math-result[hidden]{display:none}
  #cfhNotesChecklist .cfh-check-name-total{font:11px/1.5 Arial,sans-serif;color:#007b61;white-space:nowrap}
  #cfhNotesChecklist .cfh-check-name-total[hidden]{display:none}
  #cfhNotesChecklist.is-pinned-timestamps .cfh-check-name-total,#cfhNotesChecklist.is-pinned-timestamps .cfh-check-math-result{display:none}

  #cfhNotesChecklist .cfh-check-fixed{padding-top:2px;text-align:center;color:#514a65;font-size:13px}
  .cfh-check-drag-ghost .cfh-check-drag-text{
   min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;
   font:400 16px/24px Arial,sans-serif;color:#1b1844;margin:0;
  }
  .cfh-check-row-menu{border:0;border-radius:16px;padding:16px;color:#1b1844;background:#fff;width:min(300px,85vw)}
  .cfh-check-row-menu::backdrop{background:#1b184455}
  .cfh-check-row-menu button{display:block;width:100%;margin:4px 0;text-align:left}
  #cfhNotesChecklist .cfh-check-timestamp-slot{
   display:block;position:absolute;z-index:2;top:0;bottom:0;right:0;max-width:100%;
   overflow:hidden;pointer-events:none;visibility:hidden;
   transition:visibility 0s linear 200ms;
  }
  #cfhNotesChecklist.is-revealing-timestamps .cfh-check-timestamp-slot{
   visibility:visible;transition-delay:0s;
  }
  #cfhNotesChecklist.is-pinned-timestamps .cfh-check-timestamp-slot{visibility:visible;transition:none}
  #cfhNotesChecklist.is-pinned-timestamps .is-editing .cfh-check-timestamp-slot{right:26px}
  #cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist.is-pinned-timestamps .cfh-check-timestamp-slot{right:22px}
  #cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist.is-pinned-timestamps .is-editing .cfh-check-timestamp-slot{right:48px}
  #cfhNotesChecklist.is-pinned-timestamps .cfh-check-timestamp{transform:none;transition:none}
  #cfhNotesChecklist .cfh-check-timestamp-slot:has(.cfh-check-timestamp:empty){display:none}
  #cfhNotesChecklist .cfh-check-timestamp{
   display:block;box-sizing:border-box;height:100%;padding:7px 0 0 6px;text-align:right;white-space:nowrap;
   background:var(--cfh-check-row-paint,var(--cfh-note-background,#fff));
   line-height:24px;font-size:11px;color:#514a65;
   transform:translateX(100%);transition:transform 200ms ease-out;
  }
  #cfhNotesChecklist.is-revealing-timestamps .cfh-check-timestamp{
   transform:translateX(clamp(0px,calc(100% - var(--cfh-check-swipe,0px)),100%));
   transition:none;
  }`;
 document.head.append(style);
 const blanks=new Map();
 let fitFrame=null;
 function paintRows(){
  if(!note||note.kind!=='list')return;
  const fallback=palette[note.color]||'#ffffff',layout=checklistRowColors(note.items,palette,fallback,note.multiColorBackground===true);
  const pending=host.querySelector('.cfh-check-pending');
  let last=layout.last;
  for(const row of host.querySelectorAll('[data-check-id]')){
   const data=layout.rows.get(row.dataset.checkId)||layout.rows.get(row.dataset.blankFor);
   const color=data?.color||last;
   const split=layout.rows.has(row.dataset.checkId)?data?.split:null;
   row.style.setProperty('--cfh-check-row-color',color);
   row.style.setProperty('--cfh-check-row-paint',split?'linear-gradient(to bottom, '+split[0]+' 50%, '+split[1]+' 50%)':color);
   row.dataset.colorBackground=split?.[0]||color;
   if(split)row.dataset.colorBottom=split[1];else delete row.dataset.colorBottom;
   const field=row.querySelector('textarea');
   if(data&&field){
    const item=note.items.find(item=>item.id===row.dataset.checkId);
    if(item){field.readOnly=textLocked(item);const fixed=positionLocked(item)||item.divider;const prior=!!row.dataset.fixed;if(fixed!==prior){if(fixed)row.dataset.fixed='true';else delete row.dataset.fixed;row.querySelector('.cfh-check-grip')?.replaceWith(makeGrip(item,row,fixed));}row.querySelector('.cfh-check-remove').disabled=textLocked(item);}
   }
   if(data&&field&&field!==document.activeElement){
    const value=data.text;
    if(value!==undefined&&layout.rows.has(row.dataset.checkId)&&field.value!==stripPinTag(value))field.value=stripPinTag(value);
   }
   if(row.closest('.cfh-check-pending'))last=split?.[1]||color;
  }
  const first=pending?.querySelector('[data-check-id]')?.dataset.colorBackground||fallback;
  for(const control of host.querySelectorAll('#cfhNotesAddItem,.cfh-check-completed-toggle')){control.style.setProperty('--cfh-check-row-color',last);control.dataset.colorBackground=last;}
  colorsChanged(layout.hasColors,first,last);
 }
 function queueFit(){
  if(fitFrame!==null)return;
  fitFrame=requestAnimationFrame(()=>{
   fitFrame=null;paintRows();refreshTotals();
   const fields=[...host.querySelectorAll('textarea')].filter(field=>!field.closest('[hidden]'));
   const area=host.closest('.cfh-note-editor-content'),scroll=area?.scrollTop;
   for(const field of fields)field.style.height='0px';
   const heights=fields.map(field=>Math.max(24,field.scrollHeight)+'px');
   fields.forEach((field,index)=>field.style.height=heights[index]);
   if(area)area.scrollTop=scroll;
  });
 }
 let manualBlankId=null,checkRenderTimer=null;
 const positionLocked=item=>note?.lockPinnedPositions===true&&isPinnedRow(item);
 const textLocked=item=>note?.lockPinnedText===true&&isPinnedRow(item);
 const inCompleted=item=>item.checked&&!item.divider&&(!positionLocked(item)||item.pinInCompleted);
 const hasDivider=()=>note?.items?.some(item=>item.divider);
 function cancelHold(){
  if(!hold)return;
  clearTimeout(hold.timer);hold=null;
 }
 function showRowMenu(item){
  cancelHold();endSwipe();cancelMove();rowMenu?.close();
  const menu=document.createElement('dialog');menu.className='cfh-check-row-menu';
  menu.setAttribute('aria-label','Checklist row options');
  function action(label,apply){
   const button=document.createElement('button');button.type='button';button.textContent=label;
   button.onclick=()=>{menu.close();if(apply){apply();changed();render(note);}};
   menu.append(button);
  }
  if(isSpaceMarker(item,note)){action('Add entries above space',()=>{item.text='[SpaceUp]';});action('Add entries below space',()=>{item.text='[SpaceDown]';});action('Remove permanent space',()=>{note.items=note.items.filter(row=>row!==item);});}
  else if(!textLocked(item)&&!positionLocked(item))action(item.divider?'Remove divider':'Make divider',()=>{
   if(item.divider)delete item.divider;
   else item.divider=true;
  });
  if(note.permanentSpace===true&&!item.text?.trim()&&!textLocked(item)&&!positionLocked(item))action('Make permanent space',()=>{item.text='[Space]';item.spaceMarker=true;delete item.createdAt;delete item.addedOrder;delete item.creationOrder;});
  action('Cancel');
  document.body.append(menu);rowMenu=menu;
  menu.addEventListener('close',()=>{if(rowMenu===menu)rowMenu=null;menu.remove();});
  document.activeElement?.blur();window.getSelection?.()?.removeAllRanges();
  menu.showModal();
 }
 host.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||e.target.tagName!=='TEXTAREA')return;
  const row=e.target.closest('[data-check-id]');
  const item=note?.items?.find(item=>item.id===row?.dataset.checkId||item.id===row?.dataset.blankFor&&isSpaceMarker(item,note));
  if(!item)return;
  cancelHold();
  hold={pointer:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
   if(moving?.active)return;
   suppressSwipeClick=true;showRowMenu(item);
  },3000)};
 },true);
 window.addEventListener('pointermove',e=>{
  if(hold?.pointer===e.pointerId&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>8)cancelHold();
 });
 for(const event of ['pointerup','pointercancel'])window.addEventListener(event,e=>{
  if(hold?.pointer===e.pointerId)cancelHold();
 });
 // Android can cancel pointer events when native text selection begins.
 // Keep the timer tied to the physical touch as well as the pointer.
 host.addEventListener('touchstart',e=>{
  if(e.touches.length!==1){cancelHold();return;}
  const field=e.target.closest('textarea');
  const row=field?.closest('[data-check-id]');
  const item=note?.items?.find(item=>item.id===row?.dataset.checkId||item.id===row?.dataset.blankFor&&isSpaceMarker(item,note));
  if(!item)return;
  cancelHold();
  const touch=e.touches[0];
  hold={touch:touch.identifier,x:touch.clientX,y:touch.clientY,timer:setTimeout(()=>{
   suppressSwipeClick=true;showRowMenu(item);
  },3000)};
 },{passive:true});
 host.addEventListener('touchmove',e=>{
  if(hold?.touch===undefined)return;
  const touch=[...e.touches].find(touch=>touch.identifier===hold.touch);
  if(!touch||Math.hypot(touch.clientX-hold.x,touch.clientY-hold.y)>12)cancelHold();
 },{passive:true});
 for(const event of ['touchend','touchcancel'])window.addEventListener(event,()=>cancelHold(),{passive:true});
 host.addEventListener('contextmenu',e=>{if(e.target.closest('textarea'))e.preventDefault();});
 host.addEventListener('keydown',e=>{
  if(e.key!=='ContextMenu'&&!(e.shiftKey&&e.key==='F10'))return;
  const row=e.target.closest('[data-check-id]');
  const item=note?.items?.find(item=>item.id===row?.dataset.checkId||item.id===row?.dataset.blankFor&&isSpaceMarker(item,note));
  if(item){e.preventDefault();showRowMenu(item);}
 });
 function moveGroup(row){
  const rows=[];
  for(let previous=row.previousElementSibling;previous&&!previous.dataset.fixed;previous=previous.previousElementSibling)rows.unshift(previous);
  rows.push(row);
  for(let next=row.nextElementSibling;next&&!next.dataset.fixed;next=next.nextElementSibling)rows.push(next);
  return rows;
 }
 function spaceRow(marker){
  const item={id:id(),text:'',checked:false};
  const row=makeRow(item,marker);row.dataset.spaceMarker='true';
  row.querySelector('textarea').setAttribute('aria-label','Permanent blank checklist space');
  blanks.set(marker.id,item);return row;
 }
 function insertBlank(divider,dividerRow){
  const item={id:id(),text:'',checked:false};
  const row=makeRow(item,divider);
  blanks.set(divider.id,item);dividerRow.before(row);queueFit();
 }

 function endSwipe(reset=true){
  const revealed=swipe?.revealed||dateOffset>0;
  swipe=null;
  if(reset){dateOffset=0;host.classList.remove('is-revealing-timestamps');host.style.removeProperty('--cfh-check-swipe');}
  return revealed;
 }
 host.addEventListener('pointerdown',e=>{
  suppressSwipeClick=false;
  if(note?.showDateTime===true||e.pointerType!=='touch'||!e.isPrimary||moving||!e.target.closest('[data-check-id]')
    ||e.target.closest('.cfh-check-grip,.cfh-check-remove,.cfh-check-keyboard'))return;
  swipe={pointer:e.pointerId,x:e.clientX,y:e.clientY,startOffset:dateOffset,revealed:false};
 });
 window.addEventListener('pointermove',e=>{
  if(swipe?.pointer!==e.pointerId)return;
  const dx=swipe.x-e.clientX,dy=Math.abs(swipe.y-e.clientY);
  if(!swipe.revealed){
   if(dy>10&&dy>=Math.abs(dx)){endSwipe(false);return;}
   if(!swipe.startOffset&&dx<0)return;
   if(Math.abs(dx)<12||Math.abs(dx)<dy*1.3)return;
   swipe.revealed=true;
   host.classList.add('is-revealing-timestamps');
   swipe.width=Math.max(1,...[...host.querySelectorAll('.cfh-check-timestamp')].map(label=>label.getBoundingClientRect().width));
  }
  e.preventDefault();
  dateOffset=Math.max(0,Math.min(swipe.width,swipe.startOffset+dx));
  host.style.setProperty('--cfh-check-swipe',dateOffset+'px');
 },{passive:false});
 window.addEventListener('pointerup',e=>{
  if(swipe?.pointer!==e.pointerId)return;
  suppressSwipeClick=!!endSwipe();
  if(suppressSwipeClick)e.preventDefault();
 },{passive:false});
 host.addEventListener('click',e=>{
  if(!suppressSwipeClick||e.detail===0)return;
  suppressSwipeClick=false;
  e.preventDefault();e.stopImmediatePropagation();
 },true);
 window.addEventListener('pointercancel',e=>{
  if(swipe?.pointer===e.pointerId)endSwipe();
 });
 addButton.replaceChildren();const plus=document.createElement('span');plus.textContent='＋';plus.setAttribute('aria-hidden','true');addButton.append(plus);addButton.setAttribute('aria-label','Add list item');
 const rowFor=item=>[...host.querySelectorAll('[data-check-id]')].find(row=>row.dataset.checkId===item.id);
 function fit(field){const area=host.closest('.cfh-note-editor-content'),y=area?.scrollTop;field.style.height='0px';field.style.height=Math.max(24,field.scrollHeight)+'px';if(area)area.scrollTop=y;}
 function focusItem(item,end=true){if(!item)return;const field=rowFor(item)?.querySelector('textarea');if(!field)return;field.focus();const at=end?field.value.length:0;field.setSelectionRange?.(at,at);}
 function cancelMove(){
  if(!moving)return false;const old=moving;moving=null;if(old.frame)cancelAnimationFrame(old.frame);
  old.ghost?.remove();old.marker?.remove();old.row.classList.remove('is-moving');return true;
 }
 function finishMove(commit){
  if(!moving)return;const {active,rows,row,dropIndex}=moving,ids=active?rows.filter(n=>n!==row).map(n=>n.dataset.checkId):[];
  if(active&&dropIndex!==null&&dropIndex!==undefined)ids.splice(dropIndex,0,row.dataset.checkId);else commit=false;
  cancelMove();if(!active)return;
  if(commit){const map=new Map(note.items.map(item=>[item.id,item]));note.items=reorderVisibleNotes(note.items.map(item=>item.id),ids).map(key=>map.get(key));changed();}
  render(note);
 }
 function place(x,y){
  if(!moving)return;
  if(!moving.active&&Math.hypot(x-moving.x,y-moving.y)<5)return;
  if(!moving.active){
   endSwipe();cancelHold();document.activeElement?.blur();
   moving.active=true;moving.row.classList.add('is-moving');
   const source=moving.row.querySelector('textarea'),bounds=moving.row.getBoundingClientRect();
   moving.ghost=document.createElement('div');moving.ghost.className='cfh-check-drag-ghost';
   moving.ghost.setAttribute('aria-hidden','true');
   const text=document.createElement('div');text.className='cfh-check-drag-text';
   text.textContent=source.value||' ';text.style.cssText=source.style.cssText;
   // The preview uses ordinary text so Android cannot clip a cloned text field.
   text.style.height='auto';text.style.padding='0';text.style.width='auto';text.style.flex='1';text.style.lineHeight='1.5';
   const box=document.createElement('span');box.className='cfh-check-drag-box';box.style.cssText='box-sizing:border-box;width:20px;height:20px;flex:0 0 20px;border:1.5px solid currentColor;border-radius:3px';
   moving.ghost.style.alignItems='center';moving.ghost.style.gap='12px';moving.ghost.append(box);
   moving.ghost.append(text);moving.ghost.style.width=bounds.width+'px';
   moving.ghost.style.background=getComputedStyle(host.closest('#cfhNotesEditorBox')).getPropertyValue('--cfh-note-background')||'#fff';
   moving.marker=document.createElement('span');moving.marker.className='cfh-check-drop-marker';
   moving.marker.setAttribute('aria-hidden','true');document.body.append(moving.ghost,moving.marker);
   moving.offsetX=x-bounds.left;
  }
  moving.lastX=x;moving.lastY=y;
  const viewport=window.visualViewport;
  const left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0;
  const width=viewport?.width||window.innerWidth,height=viewport?.height||window.innerHeight;
  const preview=moving.ghost.getBoundingClientRect();
  moving.ghost.style.left=Math.max(left+4,Math.min(x-moving.offsetX,left+width-preview.width-4))+'px';
  moving.ghost.style.top=Math.max(top+4,Math.min(y-15,top+height-preview.height-4))+'px';
  // Keep the captured grip in its original DOM position until pointerup.
  // Reparenting its row during a touch drag can lose Android pointer capture.
  const rows=moving.rows.filter(row=>row!==moving.row),area=host.closest('.cfh-note-editor-content'),bounds=area.getBoundingClientRect();
  const valid=x>=bounds.left-32&&x<=bounds.right+32;
  moving.dropIndex=valid?rows.findIndex(row=>{const r=row.getBoundingClientRect();return y<r.top+r.height/2;}):null;
  if(moving.dropIndex===-1)moving.dropIndex=rows.length;
  moving.marker.hidden=!valid;
  if(valid){const groupRect=moving.group.getBoundingClientRect(),target=rows[moving.dropIndex],last=rows.at(-1),top=target?target.getBoundingClientRect().top:last?last.getBoundingClientRect().bottom:moving.row.getBoundingClientRect().top;
   Object.assign(moving.marker.style,{left:groupRect.left+'px',top:top+'px',width:groupRect.width+'px'});
  }
 }
 function bindGrip(grip,row){
  grip.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();cancelMove();moving={row,group:row.parentElement,rows:moveGroup(row),pointer:e.pointerId,x:e.clientX,y:e.clientY,dropIndex:null};grip.setPointerCapture?.(e.pointerId);
   const scroll=()=>{if(!moving)return;if(moving.active){const area=host.closest('.cfh-note-editor-content'),r=area.getBoundingClientRect(),y=moving.lastY,dy=y<r.top+35?-10:y>r.bottom-35?10:0;if(dy){area.scrollTop+=dy;place(moving.lastX,moving.lastY);}}moving.frame=requestAnimationFrame(scroll);};moving.frame=requestAnimationFrame(scroll);
  });
  grip.addEventListener('contextmenu',e=>e.preventDefault());
  grip.addEventListener('keydown',e=>{
   if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();
   const rows=moveGroup(row),from=rows.indexOf(row),to=from+(e.key==='ArrowUp'?-1:1);if(to<0||to>=rows.length)return;
   const ids=rows.map(r=>r.dataset.checkId);ids.splice(to,0,ids.splice(from,1)[0]);const map=new Map(note.items.map(item=>[item.id,item]));note.items=reorderVisibleNotes(note.items.map(item=>item.id),ids).map(key=>map.get(key));changed();const key=row.dataset.checkId;render(note);rowFor({id:key})?.querySelector('.cfh-check-grip')?.focus();
  });
 }
 function makeGrip(item,row,fixed){
  const grip=document.createElement(item.checked||fixed?'span':'button');grip.className='cfh-check-grip';
  if(!item.checked&&!fixed){grip.type='button';grip.setAttribute('aria-label','Move list item');grip.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');grip.innerHTML='<svg viewBox="0 0 12 18" aria-hidden="true"><circle cx="3" cy="3" r="1.5"/><circle cx="9" cy="3" r="1.5"/><circle cx="3" cy="9" r="1.5"/><circle cx="9" cy="9" r="1.5"/><circle cx="3" cy="15" r="1.5"/><circle cx="9" cy="15" r="1.5"/></svg>';bindGrip(grip,row);}else{
   grip.setAttribute('aria-hidden','true');
   if(positionLocked(item)||item.divider){grip.classList.add('cfh-check-fixed');grip.textContent=positionLocked(item)?'📌':'—';}
  }
  return grip;
 }
 function refreshTotals(){const cleanItems=note?.items?.map(item=>({...item,text:stripPinTag(checklistRowColors([item],palette,'').rows.get(item.id).text)}));const calculations=showChecklistTotals(note)?checklistMathResults(cleanItems):new Map();for(const row of host.querySelectorAll('[data-check-id]')){const output=row.querySelector('.cfh-check-math-result'),field=row.querySelector('textarea'),values=calculations.get(row.dataset.checkId)||[];if(!output||!field)continue;output.textContent=values.map(v=>v.text).join(' · ');output.hidden=!values.length;if(values.length){const font=getComputedStyle(field).font,key=field.value+'|'+font;if(field.dataset.mathMeasured===key)continue;field.dataset.mathMeasured=key;const measure=document.createElement('span');measure.textContent=field.value;measure.style.cssText='position:fixed;visibility:hidden;white-space:pre;font:'+font;document.body.append(measure);const width=Math.max(24,measure.getBoundingClientRect().width+4);measure.remove();field.style.flex='0 1 '+width+'px';field.style.width=width+'px';field.style.maxWidth='100%';}else{delete field.dataset.mathMeasured;field.style.removeProperty('flex');field.style.removeProperty('width');field.style.removeProperty('max-width');}}const totals=showChecklistTotals(note)?nameTotals(cleanItems,note.matchFirstName===true):new Map();for(const row of host.querySelectorAll('[data-check-id]')){const label=row.querySelector('.cfh-check-name-total');if(label){label.textContent=totals.get(row.dataset.checkId)||'';label.hidden=!label.textContent;}}}
 function makeRow(item,blankFor=null){
  const row=document.createElement('div');row.className='cfh-note-check-row'+(item.checked?' is-checked':'');row.dataset.checkId=item.id;if(blankFor)row.dataset.blankFor=blankFor.id;
  const fixed=!!(positionLocked(item)||item.divider||blankFor);
  if(fixed)row.dataset.fixed='true';
  let grip=makeGrip(item,row,fixed);
  const check=document.createElement('input');check.type='checkbox';check.checked=!!item.checked;check.disabled=!!(blankFor||item.divider);check.setAttribute('aria-label',(item.checked?'Uncheck ':'Complete ')+(item.text||'item'));
  const text=document.createElement('textarea');text.rows=1;text.placeholder='';text.setAttribute('aria-label','List item');text.value=item.text||'';text.readOnly=textLocked(item);applyNoteFormat(text,item.format);
  text.autocapitalize='words';text.autocomplete='off';
  let completion=null,manualKeyboard=null;
  const keyboard=document.createElement('button');keyboard.type='button';keyboard.className='cfh-check-keyboard';
  const apple=isAppleTouchKeyboard(globalThis.navigator);
  const amountOnly=()=>/^[+-]?[\d,.]*$/.test(text.value);
  function updateKeyboard(){
   const numeric=numberFirstKeyboard(text.value,note,manualKeyboard);
   text.inputMode=numeric?'decimal':'text';text.enterKeyHint=numeric?'next':'enter';
   keyboard.hidden=!apple||note.numberFirst===false||text.readOnly;keyboard.textContent=numeric?'ABC / Space':'123';keyboard.setAttribute('aria-label',numeric?'Switch to letters and insert space':'Switch to numeric keyboard');
  }
  updateKeyboard();
  keyboard.onpointerdown=e=>e.preventDefault();
  keyboard.onmousedown=e=>e.preventDefault();
  keyboard.onclick=()=>{
   if(text.readOnly||note.numberFirst===false)return;
   const numeric=text.inputMode==='decimal',start=text.selectionStart??text.value.length,end=text.selectionEnd??start;
   manualKeyboard=numeric?'text':'decimal';
   if(numeric&&amountOnly()&&/\d/.test(text.value)){
    text.value+=' ';text.setSelectionRange(text.value.length,text.value.length);text.oninput({inputType:'insertText'});
   }else{updateKeyboard();text.setSelectionRange(start,end);}
   const a=text.selectionStart,b=text.selectionEnd;
   text.focus({preventScroll:true});text.setSelectionRange(a,b);
   // Safari may retain the existing keyboard until the field is refocused.
   text.blur();text.focus({preventScroll:true});text.setSelectionRange(a,b);
  };
  function acceptCompletion(){
   if(!completion||text.selectionStart!==completion.start||text.selectionEnd!==completion.end)return false;
   text.value=completion.accepted??text.value;
   completion=null;
   text.setSelectionRange(text.value.length,text.value.length);
   item.text=text.value;
   queueFit();
   return true;
  }
  text.addEventListener('beforeinput',e=>{
   if(!e.isComposing&&e.inputType==='insertText'&&e.data===' '&&acceptCompletion()){
    e.preventDefault();text.value+=' ';text.setSelectionRange(text.value.length,text.value.length);
    text.oninput({inputType:'insertText'});return;
   }
   if(completion&&e.inputType?.startsWith('delete')&&text.selectionStart===completion.start&&text.selectionEnd===completion.end){
    e.preventDefault();text.value=text.value.slice(0,completion.start);completion=null;
    text.setSelectionRange(text.value.length,text.value.length);
    text.oninput({inputType:'deleteContentBackward'});
   }
  });
  if(item.checked&&item.format?.u)text.style.textDecorationLine='underline line-through';
  check.onchange=()=>{if(positionLocked(item)){item.pinInCompleted=!!item.pinInCompleted;}item.checked=check.checked;changed();const current=note;clearTimeout(checkRenderTimer);const finish=()=>{checkRenderTimer=null;if(note!==current||host.closest('#cfhNotesEditor')?.hidden)return;const focused=host.contains(document.activeElement)&&document.activeElement===check;render(current);if(focused)rowFor(item)?.querySelector('input')?.focus({preventScroll:true});};const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(reduced)finish();else checkRenderTimer=setTimeout(finish,check.checked?460:460);};
  text.oninput=(event={})=>{
   if(textLocked(item)){text.value=item.text;return;}
   if(!event.isComposing)formatTextField(text,true);
   completion=null;
   if(!event.isComposing&&!event.inputType?.startsWith('delete')&&text.selectionStart===text.value.length&&text.selectionEnd===text.value.length){
    const result=checklistNameCompletion(text.value,note.items,item.id);
    if(result){
     text.value=result.value;
     text.setSelectionRange(result.start,result.value.length);
     if(result.start<result.value.length)completion={start:result.start,end:result.value.length,accepted:result.accepted};
    }
   }
   if(manualKeyboard==='decimal'&&event.inputType==='insertText'&&event.data===' ')manualKeyboard='text';
   updateKeyboard();
   setChecklistText(item,text.value,Date.now(),note.items);
   timestamp.textContent=item.text.trim()?itemTimestamp(item):'';
   text.setAttribute('aria-description',timestamp.textContent);
   if(blankFor){
    if(!item.text.trim()){fit(text);return;}
    const anchor=blankFor,permanent=isSpaceMarker(anchor,note),dividerRow=rowFor(anchor);
    if(!permanent&&!dividerRow)return;
    if(!insertAtSpace(note.items,anchor,item))return;
    blankFor=null;delete row.dataset.blankFor;delete row.dataset.spaceMarker;check.disabled=false;delete row.dataset.fixed;
    row.classList.add('is-editing');text.setAttribute('aria-label','List item');
    const liveGrip=makeGrip(item,row,false);grip.replaceWith(liveGrip);grip=liveGrip;
    if(permanent){const placeholder=spaceRow(anchor);if(spaceDirection(anchor)==='down')row.before(placeholder);else row.after(placeholder);}else insertBlank(anchor,dividerRow);
    timestamp.textContent=itemTimestamp(item);
    text.setAttribute('aria-description',timestamp.textContent);
   }
   if(!event.isComposing&&isSpaceMarker(item,note)&&!textLocked(item)&&!positionLocked(item)){
    item.spaceMarker=true;delete item.createdAt;delete item.addedOrder;delete item.creationOrder;
    const replacement=spaceRow(item);row.replaceWith(replacement);changed();replacement.querySelector('textarea').focus({preventScroll:true});return;
   }
   if(item.spaceMarker){delete item.spaceMarker;}
   check.setAttribute('aria-label',(item.checked?'Uncheck ':'Complete ')+(item.text||'item'));queueFit();changed(true);};
  let explicitNewline=false;
  text.addEventListener('compositionend',()=>text.oninput({inputType:'insertText'}));
  const split=()=>{
   if(textLocked(item)||positionLocked(item))return;
   if(acceptCompletion()){changed();return;}
   if(text.inputMode==='decimal'&&amountOnly()&&/\d/.test(text.value)){
    if(apple)manualKeyboard='text';text.value+=' ';text.oninput({inputType:'insertText'});
    text.blur();text.focus({preventScroll:true});text.setSelectionRange(text.value.length,text.value.length);return;
   }
   if(blankFor)return;const start=text.selectionStart??text.value.length,end=text.selectionEnd??start,tail=text.value.slice(end);setChecklistText(item,text.value.slice(0,start),Date.now(),note.items);text.value=item.text;timestamp.textContent=item.text.trim()?itemTimestamp(item):'';text.setAttribute('aria-description',timestamp.textContent);fit(text);changed();add(item,tail);};
  text.addEventListener('beforeinput',e=>{if(!e.isComposing&&!explicitNewline&&['insertLineBreak','insertParagraph'].includes(e.inputType)){e.preventDefault();split();}});
  text.onkeyup=()=>explicitNewline=false;
  text.onkeydown=e=>{
   explicitNewline=e.key==='Enter'&&e.shiftKey;
   if(e.isComposing||e.keyCode===229)return;
   if(e.key===' '&&acceptCompletion()){
    e.preventDefault();text.value+=' ';text.setSelectionRange(text.value.length,text.value.length);
    text.oninput({inputType:'insertText'});return;
   }
   if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();split();}
   else if(e.key==='Backspace'&&!text.value){e.preventDefault();if(!blankFor)remove(item,true);}
  };
  const removeButton=document.createElement('button');removeButton.type='button';removeButton.className='cfh-check-remove';removeButton.textContent='×';removeButton.setAttribute('aria-label','Delete list item');removeButton.onpointerdown=e=>e.preventDefault();removeButton.onclick=()=>{if(!blankFor)remove(item);};
  text.onfocus=()=>{updateKeyboard();if(!textLocked(item)&&text.value!==item.text){text.value=item.text||'';text.setSelectionRange(text.value.length,text.value.length);}if(!blankFor)row.classList.add('is-editing');fit(text);};text.onblur=()=>{
   row.classList.remove('is-editing');paintRows();fit(text);
   if(hasDivider()&&!item.pinned&&!item.divider&&!item.text.trim()&&row.isConnected&&!blankFor&&!Number.isFinite(item.creationOrder)){
    row.remove();
   }
  };
  const timestamp=document.createElement('span');timestamp.className='cfh-check-timestamp';
  timestamp.textContent=blankFor||!item.text?.trim()?'':itemTimestamp(item);timestamp.setAttribute('aria-hidden','true');
  text.setAttribute('aria-description',timestamp.textContent);
  const timestampSlot=document.createElement('span');timestampSlot.className='cfh-check-timestamp-slot';
  timestampSlot.append(timestamp);
  const entry=document.createElement('div');entry.className='cfh-check-entry';const total=document.createElement('span');total.className='cfh-check-name-total';total.hidden=true;const math=document.createElement('output');math.className='cfh-check-math-result';math.setAttribute('aria-label','Calculation result');math.hidden=true;entry.append(text,keyboard,math,total);row.append(grip,check,entry,removeButton,timestampSlot);queueFit();return row;
 }
 function render(current){
  endSwipe();cancelHold();cancelMove();blanks.clear();if(note!==current){manualBlankId=null;clearTimeout(checkRenderTimer);checkRenderTimer=null;}note=current;host.classList.toggle('is-pinned-timestamps',note?.showDateTime===true);host.replaceChildren();if(note?.kind!=='list'){addButton.hidden=true;return;}
  note.items||=[];for(const item of note.items){if(isSpaceMarker(item,note)){item.spaceMarker=true;delete item.createdAt;delete item.addedOrder;delete item.creationOrder;}else if(item.spaceMarker)delete item.spaceMarker;}ensureChecklistOrder(note.items);ensureChecklistCreationOrder(note.items);const pending=document.createElement('div');pending.className='cfh-check-pending';
  const divided=hasDivider();
  for(const item of note.items.filter(item=>!inCompleted(item))){
   if(divided&&item.id!==manualBlankId&&!item.divider&&!item.pinned&&!item.text?.trim()&&!Number.isFinite(item.creationOrder))continue;
   if(isSpaceMarker(item,note)){pending.append(spaceRow(item));continue;}
   const row=makeRow(item);
   pending.append(row);
   if(item.divider&&!isSpaceMarker(note.items[note.items.indexOf(item)-1],note))insertBlank(item,row);
  }
  addButton.hidden=!!divided;host.append(pending,addButton);paintRows();
  const checked=note.items.filter(inCompleted);if(!checked.length)return;
  const toggle=document.createElement('button');toggle.type='button';toggle.className='cfh-check-completed-toggle';const expanded=note.checkedExpanded!==false;toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-controls','cfhNotesCheckedItems');
  toggle.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';const label=document.createElement('span');label.textContent=checked.length+' checked '+(checked.length===1?'item':'items');toggle.append(label);
  const completed=document.createElement('div');completed.id='cfhNotesCheckedItems';completed.hidden=!expanded;completed.className='cfh-check-completed';for(const item of checked)completed.append(makeRow(item));
  toggle.onclick=()=>{note.checkedExpanded=!expanded;changed();render(note);host.querySelector('.cfh-check-completed-toggle')?.focus({preventScroll:true});};host.append(toggle,completed);paintRows();
 }
 function remove(item,byBackspace=false){
  if(textLocked(item))return;
  const peers=note.items.filter(i=>!isSpaceMarker(i,note)&&!!inCompleted(i)===!!inCompleted(item)),index=peers.indexOf(item),next=byBackspace?previousCreatedChecklist(note.items,item):peers[index+1]||peers[index-1];
  const row=rowFor(item),refresh=item.divider||inCompleted(item);
  if(byBackspace&&!next)return;
  note.items=note.items.filter(i=>i!==item);
  if(byBackspace&&next&&inCompleted(next)&&note.checkedExpanded===false){note.checkedExpanded=true;render(note);}
  else if(refresh)render(note);else row?.remove();
  queueFit();changed();if(next){focusItem(next);if(byBackspace)rowFor(next)?.scrollIntoView({block:'nearest'});}else addButton.focus();
 }
 function add(after=null,text=''){
  if(!note||note.kind!=='list')return;
  const index=after?note.items.indexOf(after):-1,previous=note.items[index-1];
  if(!text&&isSpaceMarker(previous,note)&&spaceDirection(previous)==='down'){focusItem(blanks.get(previous.id),false);return;}
  const next=after&&note.items[index+1];
  if(!text&&isSpaceMarker(next,note)){focusItem(blanks.get(next.id),false);return;}
  if(!text&&hasDivider()){
   const start=after?note.items.indexOf(after)+1:0;
   const divider=note.items.slice(start).find(item=>item.divider);
   if(divider){const marker=note.items[note.items.indexOf(divider)-1];if(isSpaceMarker(marker,note)){focusItem(blanks.get(marker.id),false);return;}const item=blanks.get(divider.id);if(item){markChecklistCreated(note.items,item);note.items.splice(note.items.indexOf(divider),0,item);manualBlankId=item.id;changed();render(note);focusItem(item,false);}return;}
  }
  note.items||=[];ensureChecklistCreationOrder(note.items);const item=markChecklistCreated(note.items,createChecklistItem(text,id));
  if(!text)manualBlankId=item.id;
  if(index>=0)note.items.splice(index+1,0,item);else note.items.push(item);ensureChecklistCreationOrder(note.items);changed();render(note);focusItem(item,false);
 }
 addButton.onclick=()=>add();
 window.addEventListener('pointermove',e=>{if(moving?.pointer===e.pointerId){e.preventDefault();place(e.clientX,e.clientY);}},{passive:false});
 window.addEventListener('pointerup',e=>{if(moving?.pointer===e.pointerId){e.preventDefault();if(moving.active)place(e.clientX,e.clientY);finishMove(true);}},{passive:false});
 window.addEventListener('pointercancel',e=>{if(moving?.pointer===e.pointerId)finishMove(false);});
 host.addEventListener('keydown',e=>{if(e.key==='Escape'&&moving){e.preventDefault();e.stopPropagation();finishMove(false);}},{capture:true});
 window.addEventListener('blur',()=>{cancelHold();endSwipe();finishMove(false);});document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelHold();endSwipe();finishMove(false);}});
 window.addEventListener('resize',()=>{if(!host.closest('#cfhNotesEditor')?.hidden)queueFit();});
 function refreshChecks(ids){
  for(const id of ids){
   const item=note?.items?.find(item=>item.id===id);let row=item&&rowFor(item);
   if(!row&&item&&!inCompleted(item)&&!isSpaceMarker(item,note)){row=makeRow(item);host.querySelector('.cfh-check-pending')?.append(row);}
   if(!row)continue;
   if(!inCompleted(item)&&row.closest('.cfh-check-completed')&&!row.contains(document.activeElement))host.querySelector('.cfh-check-pending')?.append(row);
   const check=row.querySelector('input[type=checkbox]'),text=row.querySelector('textarea');
   if(check){check.checked=!!item.checked;check.setAttribute('aria-label',(item.checked?'Uncheck ':'Complete ')+(item.text||'item'));}
   row.classList.toggle('is-checked',!!item.checked);
   if(text)text.style.textDecorationLine=item.checked?(item.format?.u?'underline line-through':'line-through'):(item.format?.u?'underline':'');
  }
  // Keep the focused row and keyboard in place; regroup completed rows on blur.
  queueFit();
 }
 return {render,add,refreshChecks,repaint:queueFit,cancelMove:()=>{cancelHold();if(rowMenu?.open){rowMenu.close();return true;}if(endSwipe())return true;if(!moving)return false;finishMove(false);return true;}};
}

