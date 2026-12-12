import {createLabelManager,installLabelManagerStyles} from './cfh-notes-label-manager.mjs';
import {installNotesSearchScroll,installNotesDrawerGestures} from './cfh-notes-navigation.mjs';
import {createSelectionMenu} from './cfh-notes-menu.mjs';
import {formatReminderDate,createReminderDateField} from './cfh-reminder-date.mjs';
import {createSheetDismissal} from './cfh-sheet-dismiss.mjs';
import {createNoteSelection,updateSelectedNotes} from './cfh-notes-selection.mjs';
import {createLabelPicker,createDeleteConfirmation,installOptionsGestures} from './cfh-notes-labels.mjs';
import {copyNoteData,copyNoteBatch,noteShareText,canRestoreChecklist,nameTotals} from './cfh-notes-tools.mjs';
import {createNoteFind} from './cfh-notes-find.mjs';
import {createNoteHistory} from './cfh-notes-history.mjs';
import {createNoteImage} from './cfh-notes-image.mjs';
import {displayNoteMath,checklistMathResults,displayMathResults,noteMathResults} from './cfh-notes-math.mjs';
import {createNotesSync,mergeNote,mergeRemoteChecks} from './cfh-notes-sync.mjs';
import {createChecklist} from './cfh-notes-checklist.mjs';
import {startRecordingWave} from './cfh-notes-wave.mjs';
import {noteContent,normalizeNoteContent,makeNoteText,applyNoteFormat,contentText,noteColorLayout,checklistColorParts,stripNoteColorTags,noteCardBackground,noteSectionRows} from './cfh-notes-content.mjs';
import {createNoteFlow} from './cfh-notes-editor.mjs';
import {noteMatches,compareNotes,changeNoteState,checklistFromText,removeLabel,customNoteIds,reorderVisibleNotes,hasPinTag,stripPinTag,isPinnedRow,pinEditAllowed,isSpaceMarker} from './cfh-notes-model.mjs';
const KEY='cfh_notes_v1',$=id=>document.getElementById(id),uid=()=>crypto.randomUUID();
let drag=null,ignoreNoteClickUntil=0;
let editorSnapshot=null;
let createdInEditor=false,activeId=null,draft=null,saveTimer,filter='all',view='grid',sort='custom',selectedColor='yellow',toastTimer,lockedY=0,bodyStyle=null;
const colors={white:'#ffffff',yellow:'#fff5c2',mint:'#d8f6e9',lavender:'#e9e6fa',rose:'#ffe1e4',blue:'#dcedff'};
const paths={lock:'M6 10h12v11H6ZM8 10V6a4 4 0 0 1 8 0v4M12 14v3',check:'M5 12l4 4L19 6',noColor:'M4 4l16 16M9 5l3-3 6 8a7 7 0 0 1-1 9M6 9a7 7 0 0 0 8 12',camera:'M3 7h4l2-3h6l2 3h4v14H3ZM8 13a4 4 0 1 0 8 0 4 4 0 0 0-8 0',pinFilled:'M9 3h6l-1 6 3 4v2h-4v6l-1 2-1-2v-6H7v-2l3-4Z',pin:'M9 3h6l-1 6 3 4v2H7v-2l3-4ZM12 15v7',unarchive:'M3 4h18v4H3ZM5 8v13h14V8M12 18v-7m-3 3 3-3 3 3',listView:'M3 4h18v6H3ZM3 14h18v6H3Z',gridView:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',close:'M5 5l14 14M19 5L5 19',notes:'M9 21h6M10 17h4M8.5 14.2a7 7 0 1 1 7 0c-.8.6-1.2 1.3-1.4 2.8H9.9c-.2-1.5-.6-2.2-1.4-2.8Z',reminders:'M6 8a6 6 0 0 1 12 0v7l2 3H4l2-3ZM10 21h4',reminderSet:'M6 8a6 6 0 0 1 12 0v7l2 3H4l2-3ZM10 21h4M9 11h6M12 8v6',label:'M3 5h11l7 7-7 7H3Z',add:'M12 4v16M4 12h16',archive:'M3 4h18v4H3ZM5 8v13h14V8M12 10v7m-3-3 3 3 3-3',deleted:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',settings:'m10 3 4 0 1 3 3 1 3 3-2 3v3l-3 2-1 3h-5l-1-3-3-1-2-4 2-2V7l4-1ZM9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0',help:'M12 17v.1M9 9a3 3 0 1 1 5 2l-2 2v1M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0',image:'M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M7 7h.1',drawing:'m4 16 12-12 4 4L8 20l-5 1ZM14 6l4 4',audio:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8',list:'M3 3h18v18H3ZM7 12l3 3 7-7',text:'M3 5h12M9 5v15M15 12h7M18.5 12v8'};
Object.assign(paths,{keyboard:'M3 5h18v14H3ZM6 9h1m3 0h1m3 0h1m3 0h1M6 12h1m3 0h1m3 0h1m3 0h1M8 16h8',listPlus:'M3 5h12M3 10h12M3 15h7M17 12v8m-4-4h8',person:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21v-2a8 8 0 0 1 16 0v2',calculator:'M5 3h14v18H5ZM8 6h8v4H8ZM8 14h1m6 0h1m-8 4h1m6 0h1',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2',textLock:'M3 5h12M9 5v14M5 19h8M14 14h7v7h-7ZM15 14v-2a2.5 2.5 0 0 1 5 0v2'});
function svg(name){const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');if(name==='more'){for(const y of [5,12,19]){const dot=document.createElementNS(n.namespaceURI,'circle');dot.setAttribute('cx','12');dot.setAttribute('cy',String(y));dot.setAttribute('r','1.75');dot.style.fill='currentColor';dot.style.stroke='none';n.append(dot);}return n;}const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',paths[name]||paths.notes);if(name==='pinFilled'){p.style.fill='currentColor';p.style.stroke='none';}n.append(p);return n;}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function button(text,fn,cls=''){const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;}
let notesClient,notesOwner;
const sharedLockMarker='shared-v1',unlockPermit=Symbol('verified note');
const notesSync=createNotesSync(KEY,{
 changed:()=>{if($('cfhNotesEditor').hidden)render();else applyRemoteNote();},
 status:text=>{$('cfhNotesEditorStatus').textContent=text;},
 localMedia:id=>mediaOp('readonly',id)
});
export function startNotesSync(client,owner){notesClient=client;notesOwner=owner;notesSync.start(client,owner);}
function read(){return notesSync.read();}
function write(items,options){try{notesSync.saveNotes(items,options);$('cfhNotesEditorStatus').textContent=notesSync.getStatus();return true;}catch{$('cfhNotesEditorStatus').textContent='Could not save. Free device storage and try again.';toast('Could not save. Your changes are still open.');return false;}}
function prefs(){try{localStorage.setItem(KEY+':view',JSON.stringify({view,sort}));}catch{}}
try{const p=JSON.parse(localStorage.getItem(KEY+':view')||'{}');view=p.view==='list'?'list':'grid';sort=['custom','updated','created'].includes(p.sort)?p.sort:'custom';}catch{}
function labels(){try{const list=notesSync.pref('labels');if(Array.isArray(list))return list.filter(l=>typeof l.id==='string'&&typeof l.name==='string');}catch{}return[{id:'banks',name:'Banks'},{id:'house',name:'House'}];}
function saveLabels(list){try{notesSync.savePref('labels',list);return true;}catch{toast('Could not save labels.');return false;}}
function toast(text){$('cfhNotesToast').textContent=text;$('cfhNotesToast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('cfhNotesToast').hidden=true,3500);}
function lock(){if(bodyStyle!==null)return;lockedY=window.scrollY;bodyStyle=document.body.getAttribute('style')||'';Object.assign(document.body.style,{position:'fixed',top:-lockedY+'px',width:'100%',overflow:'hidden'});}
function unlock(){if(['cfhNotesMorePanel','cfhNotesDrawer','cfhNotesCreateMenu','cfhNotesUtility','cfhNotesDrawing','cfhNotesRecording','cfhNotesImageViewer','cfhNotesSortMenu'].some(id=>$(id).open)||!$('cfhNotesEditor').hidden)return;if(bodyStyle!==null){document.body.setAttribute('style',bodyStyle);bodyStyle=null;window.scrollTo(0,lockedY);}}
function showDialog(id){lock();$(id).showModal();}
function outsideClose(d,dismiss=()=>d.close()){let outsideStart=false;const outside=e=>{const r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};d.addEventListener('pointerdown',e=>{outsideStart=outside(e);},true);d.addEventListener('pointercancel',()=>{outsideStart=false;},true);d.addEventListener('click',e=>{const shouldClose=outsideStart&&outside(e);outsideStart=false;if(shouldClose)dismiss();});d.addEventListener('close',()=>{outsideStart=false;unlock();});}
for(const id of ['cfhNotesDrawer','cfhNotesCreateMenu','cfhNotesUtility','cfhNotesSortMenu'])outsideClose($(id));
function filterNotes(value){selection.clear();filter=value;$('cfhNotesDrawer').close();render();}
function drawer(){const host=$('cfhNotesDrawerItems');host.replaceChildren();function row(label,icon,value){const b=button('',()=>filterNotes(value),'cfh-notes-drawer-row');b.append(svg(icon),el('span','',label));if(filter===value)b.setAttribute('aria-current','page');host.append(b);}
 row('Notes','notes','all');row('Reminders','reminders','reminders');host.append(el('hr'));const heading=button('Labels',()=>editLabels(),'cfh-notes-label-heading');heading.setAttribute('aria-label','Manage labels');host.append(heading);for(const label of labels()){row(label.name,'label','label:'+label.id);host.lastElementChild.classList.add('cfh-notes-label-row');}const add=button('',()=>editLabels(true),'cfh-notes-drawer-row cfh-notes-label-row');add.append(svg('add'),el('span','','Create new label'));host.append(add,el('hr'));row('Archive','archive','archive');row('Deleted','deleted','deleted');for(const [text,icon,fn]of [['Settings','settings',settings],['Help & feedback','help',help]]){const b=button('',fn,'cfh-notes-drawer-row');b.append(svg(icon),el('span','',text));host.append(b);}showDialog('cfhNotesDrawer');$('cfhNotesMenuButton').setAttribute('aria-expanded','true');}
function menus(which){const menu=$('cfhNotesSortMenu');if(which==='sort'){cancelDrag();if(menu.open)menu.close();else{syncSortChoices();showDialog('cfhNotesSortMenu');$('cfhNotesSortButton').setAttribute('aria-expanded','true');}return;}if(menu.open)menu.close();if(which==='menu')drawer();}
Object.assign(paths,{palette:'M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h4a4 4 0 0 0 4-4c0-4-5-6-9-6ZM7 8h.01M11 6h.01M16 8h.01M6 13h.01',more:'M12 4v.01M12 12v.01M12 20v.01'});
$('cfhNotesMoreButton').replaceChildren(svg('more'));
const selection=createNoteSelection($('cfhNotesPage'),{icon:svg,action:selectionAction});
const selectionMenu=createSelectionMenu(document);
installNotesSearchScroll($('cfhNotesPage'));
installNotesDrawerGestures($('cfhNotesPage'),$('cfhNotesDrawer'),{open:()=>{cancelDrag();drawer();}});
function manualIds(notes=read()){
 let saved;try{saved=notesSync.pref('order');}catch{}
 if(!Array.isArray(saved)){
  saved=notes.slice().sort((a,b)=>compareNotes(a,b,'updated')).map(n=>n.id);

 }
 return customNoteIds(notes,saved);
}
function syncSortChoices(){
 $('cfhNotesSort').value=sort;
 for(const button of document.querySelectorAll('[data-note-sort]'))button.setAttribute('aria-checked',String(button.dataset.noteSort===sort));
}
$('cfhNotesSortMenu').addEventListener('close',()=>{$('cfhNotesSortButton').setAttribute('aria-expanded','false');$('cfhNotesSortButton').focus({preventScroll:true});});
function saveManualOrder(ids){
 try{notesSync.savePref('order',reorderVisibleNotes(manualIds(),ids));return true;}
 catch{toast('Order could not be saved. Free device storage and try again.');return false;}
}
function sameGroup(card){return [...card.parentElement.children].filter(n=>n.dataset.noteId&&n.dataset.pinned===card.dataset.pinned);}
function keyboardMove(card,direction){
 const group=sameGroup(card),ids=group.map(n=>n.dataset.noteId),from=ids.indexOf(card.dataset.noteId),to=from+direction;
 if(to<0||to>=ids.length)return;ids.splice(to,0,ids.splice(from,1)[0]);
 if(saveManualOrder(ids)){const id=card.dataset.noteId;render();[...$('cfhNotesList').querySelectorAll('[data-note-id]')].find(n=>n.dataset.noteId===id)?.focus({preventScroll:true});}
}
function cancelDrag(){
 if(!drag)return;const old=drag;drag=null;clearTimeout(old.timer);if(old.frame)cancelAnimationFrame(old.frame);old.ghost?.remove();old.card.classList.remove('cfh-note-drag-placeholder');old.card.removeAttribute('aria-grabbed');document.body.classList.remove('cfh-note-dragging');
}
function finishDrag(commit){
 if(!drag)return;const held=drag.held,active=drag.active,originalIds=drag.originalIds||[],ids=active?sameGroup(drag.card).map(n=>n.dataset.noteId):[];cancelDrag();
 if(held)ignoreNoteClickUntil=Date.now()+500;
 if(active){ignoreNoteClickUntil=Date.now()+500;const changed=ids.some((id,i)=>id!==originalIds[i]);if(commit&&changed&&saveManualOrder(ids))selection.clear();render();}
}
function placeDraggedNote(x,y){
 if(!drag?.active)return;drag.x=x;drag.y=y;drag.ghost.style.left=(x-drag.offsetX)+'px';drag.ghost.style.top=(y-drag.offsetY)+'px';
 const target=document.elementFromPoint(x,y)?.closest('[data-note-id]');
 if(!target||target===drag.card||target.parentElement!==drag.grid||target.dataset.pinned!==drag.card.dataset.pinned)return;
 const rect=target.getBoundingClientRect(),list=drag.grid.classList.contains('is-list');
 const before=list?y<rect.top+rect.height/2:x<rect.left+rect.width/2;
 if(before){if(drag.card.nextElementSibling!==target)drag.grid.insertBefore(drag.card,target);}
 else if(target.nextElementSibling!==drag.card)drag.grid.insertBefore(drag.card,target.nextElementSibling);
}
function beginNoteDrag(){
 if(!drag||sort!=='custom'||!drag.card.isConnected)return;const rect=drag.card.getBoundingClientRect();drag.active=true;drag.originalIds=sameGroup(drag.card).map(n=>n.dataset.noteId);
 drag.offsetX=drag.startX-rect.left;drag.offsetY=drag.startY-rect.top;drag.grid=drag.card.parentElement;
 drag.ghost=drag.card.cloneNode(true);drag.ghost.classList.add('cfh-note-drag-ghost');drag.ghost.removeAttribute('tabindex');drag.ghost.setAttribute('aria-hidden','true');
 Object.assign(drag.ghost.style,{width:rect.width+'px',height:rect.height+'px',left:rect.left+'px',top:rect.top+'px'});
 for(const control of drag.ghost.querySelectorAll('button,input,audio'))control.tabIndex=-1;
 document.body.append(drag.ghost);drag.card.classList.add('cfh-note-drag-placeholder');drag.card.setAttribute('aria-grabbed','true');document.body.classList.add('cfh-note-dragging');ignoreNoteClickUntil=Date.now()+500;
 const scroll=()=>{if(!drag?.active)return;const height=window.innerHeight,edge=65,dy=drag.y<edge?-Math.ceil((edge-drag.y)/5):drag.y>height-edge?Math.ceil((drag.y-height+edge)/5):0;
  if(dy){window.scrollBy(0,Math.max(-18,Math.min(18,dy)));placeDraggedNote(drag.x,drag.y);}drag.frame=requestAnimationFrame(scroll);};
 drag.frame=requestAnimationFrame(scroll);
}
function armNoteDrag(card,x,y,type){
 cancelDrag();drag={card,startX:x,startY:y,x,y,type,active:false,held:false};drag.timer=setTimeout(()=>{if(!drag)return;drag.held=true;selection.add(card.dataset.noteId);ignoreNoteClickUntil=Date.now()+500;},500);
}
function moveNoteDrag(x,y){
 if(!drag)return;if(!drag.active){if(Math.hypot(x-drag.startX,y-drag.startY)>8){if(drag.held&&sort==='custom'){beginNoteDrag();placeDraggedNote(x,y);}else cancelDrag();}return;}placeDraggedNote(x,y);
}
function bindNoteDrag(card){
 card.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
 card.addEventListener('touchstart',e=>{if(e.touches.length!==1){finishDrag(false);return;}if(e.target.closest('button,input,audio'))return;const t=e.touches[0];armNoteDrag(card,t.clientX,t.clientY,'touch');},{passive:true});
 card.addEventListener('touchmove',e=>{if(!drag||drag.card!==card||drag.type!=='touch')return;if(e.touches.length!==1){finishDrag(false);return;}if(drag.active&&e.cancelable)e.preventDefault();const t=e.touches[0];moveNoteDrag(t.clientX,t.clientY);if(drag?.active&&e.cancelable)e.preventDefault();},{passive:false});
 card.addEventListener('touchend',e=>{if(drag?.card!==card||drag.type!=='touch')return;if(drag.active&&e.cancelable)e.preventDefault();finishDrag(true);},{passive:false});
 card.addEventListener('touchcancel',()=>{if(drag?.card===card)finishDrag(false);});
 card.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button!==0||e.target.closest('button,input,audio'))return;armNoteDrag(card,e.clientX,e.clientY,'pointer');});
 card.addEventListener('contextmenu',e=>{e.preventDefault();});
}
window.addEventListener('pointermove',e=>{if(drag?.type==='pointer'){if(drag.active)e.preventDefault();moveNoteDrag(e.clientX,e.clientY);}},{passive:false});
window.addEventListener('pointerup',()=>{if(drag?.type==='pointer')finishDrag(true);});
window.addEventListener('pointercancel',()=>{if(drag?.type==='pointer')finishDrag(false);});
window.addEventListener('blur',()=>finishDrag(false));document.addEventListener('visibilitychange',()=>{if(document.hidden)finishDrag(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(drag){e.preventDefault();finishDrag(false);}else if(selection.active&&!document.querySelector('dialog[open]')){e.preventDefault();selection.clear();}}});

installLabelManagerStyles(document);
function utility(title){$('cfhNotesUtilityClose').hidden=false;delete $('cfhNotesUtility').dataset.copyToken;$('cfhNotesUtility').classList.remove('cfh-note-color-picker','cfh-notes-label-manager','cfh-note-unlock');$('cfhNotesUtilityBody').removeAttribute('role');$('cfhNotesUtilityBody').removeAttribute('aria-label');$('cfhNotesDrawer').close();$('cfhNotesUtilityTitle').textContent=title;$('cfhNotesUtilityBody').replaceChildren();showDialog('cfhNotesUtility');return $('cfhNotesUtilityBody');}
function editLabels(create=false){
 const host=utility('Labels');$('cfhNotesUtility').classList.add('cfh-notes-label-manager');
 const valid=(name,id)=>{if(labels().some(l=>l.id!==id&&l.name.toLocaleLowerCase()===name.toLocaleLowerCase())){toast('That label already exists.');return false;}return true;};
 createLabelManager(host,{getLabels:labels,focusNew:create,
  create:name=>{if(!valid(name))return null;const label={id:uid(),name};return saveLabels([...labels(),label])?label:null;},
  rename:(id,name)=>{if(!valid(name,id))return false;const list=labels();if(!list.some(l=>l.id===id))return false;if(!saveLabels(list.map(l=>l.id===id?{...l,name}:l)))return false;render();return true;},
  remove:id=>{const current=labels();if(!current.some(l=>l.id===id))return false;const previous=read();if(!write(removeLabel(previous,id)))return false;if(!saveLabels(current.filter(l=>l.id!==id))){write(previous);return false;}if(filter==='label:'+id)filter='all';render();toast('Label deleted. Notes kept.');return true;}
 });
}
function settings(){
 const host=utility('Notes settings'),panel=el('div','cfh-notes-global-settings');
 host.append(panel);
 panel.append(el('h3','','Display'));
 const layout=button('',()=>{view=view==='grid'?'list':'grid';prefs();render();refreshLayout();},'cfh-notes-settings-row');
 const layoutLabel=el('span','','Notes layout'),layoutValue=el('strong');
 layout.append(svg('gridView'),layoutLabel,layoutValue);
 function refreshLayout(){layoutValue.textContent=view==='grid'?'Grid':'List';layout.setAttribute('aria-label','Notes layout: '+layoutValue.textContent+'. Switch layout');}
 refreshLayout();panel.append(layout);
 panel.append(el('h3','','Account recovery'));
 const emailRow=el('div','cfh-notes-settings-row'),email=el('span','cfh-notes-settings-email','Checking registered email…');
 emailRow.append(svg('lock'),el('span','','Recovery email'),email);panel.append(emailRow);
 const ctx=recoveryContext(host);
 ctx.user().then(user=>{if(ctx.active()&&panel.isConnected)email.textContent=user.email||'Not registered';}).catch(()=>{if(panel.isConnected)email.textContent='Unavailable offline';});
 const auth=button('',()=>showAuthenticatorSetup(),'cfh-notes-settings-row');auth.append(svg('lock'),el('span','','Authenticator setup'),el('strong','','›'));panel.append(auth);
 panel.append(el('p','cfh-notes-settings-hint','Passwords, section colors, totals and pinned-line protection are configured separately in each note.'));
}
function help(){
 const host=utility('Help & feedback'),panel=el('div','cfh-notes-help-sections');host.append(panel);
 const sections=[
 ['Create and organize notes','Tap the note button to create text, a checklist, an image, a drawing or an audio attachment. Pin important notes, assign labels and use search to find notes.'],
 ['Formatting and checklists','Use the formatting toolbar to style text. Use tick boxes to create a checklist, check off completed tasks and drag checklist items to reorder them.'],
 ['Colors and screenshots','Choose a default note color from the palette. Enable Multi-color background in the note settings to display section color tags such as [Rose] and [/Rose]. Exported note screenshots include the note background.'],
 ['Totals and pinned lines','Enable Show totals on the right in the individual note settings. Use [Pin] to mark a line and enable Lock pinned positions or Lock pinned text in that note to protect it.'],
 ['PIN, pattern and recovery','Choose a six-digit PIN or a pattern separately for each note. If forgotten, use the recovery option for that note and verify your registered email or configured authenticator as prompted. Manage authenticator setup in Notes settings.'],
 ['Sync and reminders','Notes save as you type and sync with devices signed into the same account. Attachments also sync. Reminder dates appear in the app; notification delivery is not enabled yet.'],
 ['Archive and deleted notes','Archived notes are stored separately. Deleted notes remain in Deleted until you restore them or permanently delete them.'],
 ['Report a problem','Share the app version, a description of the problem and a screenshot in your Cashflow Hub chat. Do not include passwords, verification codes or authenticator setup keys.']
 ];
 for(const [title,description] of sections){const details=el('details','cfh-notes-help-section');details.append(el('summary','',title),el('p','',description));panel.append(details);}
}
function reminderText(value){return formatReminderDate(value);}
function render(){selectionMenu.close();cancelDrag();const host=$('cfhNotesList');if(!host)return;host.replaceChildren();const q=$('cfhNotesSearch').value.trim(),all=read(),positions=new Map(manualIds(all).map((id,i)=>[id,i])),matches=all.filter(n=>noteMatches(n,filter,q)).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(sort==='custom'?positions.get(a.id)-positions.get(b.id):compareNotes(a,b,sort)));syncSortChoices();host.classList.toggle('is-custom-order',sort==='custom');$('cfhNotesLayout').setAttribute('aria-label',view==='grid'?'Switch to list view':'Switch to grid view');$('cfhNotesLayout').setAttribute('aria-pressed',String(view==='list'));$('cfhNotesLayout').replaceChildren(svg(view==='grid'?'listView':'gridView'));
 selection.refresh(matches);
 if(!matches.length){host.append(el('p','cfh-notes-empty',q?'No matching notes.':filter==='deleted'?'No deleted notes.':filter==='archive'?'No archived notes.':filter==='reminders'?'Notes with reminder dates appear here.':'Your notes will appear here. Tap the note button to start.'));return;}
 const section=(label,items)=>{if(!items.length)return;host.append(el('div','cfh-notes-section-title',label));const grid=el('div','cfh-notes-grid'+(view==='list'?' is-list':''));for(const n of items){const card=el('article','cfh-note-card');card.tabIndex=0;card.role='button';card.setAttribute('aria-label',(n.passwordLock?'Unlock note ':'Open note ')+(n.title||'Untitled'));card.style.background=noteCardBackground({...n,multiColorBackground:n.multiColorBackground===true},colors);card.dataset.noteId=n.id;card.dataset.pinned=String(!!n.pinned);bindNoteDrag(card);card.onclick=e=>{if(Date.now()<ignoreNoteClickUntil)return;if(selection.active){e.preventDefault();selection.toggle(n.id);return;}if(!e.target.closest('button,input,audio'))open(n.id);};card.onkeydown=e=>{if(e.target===card&&sort==='custom'&&e.altKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();keyboardMove(card,['ArrowUp','ArrowLeft'].includes(e.key)?-1:1);return;}if(e.target===card&&['Enter',' '].includes(e.key)){e.preventDefault();if(selection.active||e.shiftKey)selection.toggle(n.id);else open(n.id);}};const top=el('div','cfh-note-card-top');if(n.passwordLock||n.title)top.append(el('h3','',n.title||'Untitled'));if(n.pinned){const pinButton=button('',()=>{if(selection.active)return;const items=read(),i=items.findIndex(x=>x.id===n.id);if(i>=0){items[i]={...items[i],pinned:false};if(write(items))render();}},'cfh-note-pin');pinButton.append(svg('pinFilled'));pinButton.setAttribute('aria-label','Unpin note');top.append(pinButton);}card.append(top);
 if(n.passwordLock){card.classList.add('is-locked');const lock=svg('lock');lock.classList.add('cfh-note-card-lock');card.append(lock);grid.append(card);continue;}
 if(n.attachments?.length){const media=n.attachments[0];if(media.type==='image'){const img=el('img','cfh-note-media-preview');img.alt='Note image';loadMedia(media.id).then(blob=>{if(blob&&img.isConnected){const u=URL.createObjectURL(blob);img.src=u;img.onload=()=>URL.revokeObjectURL(u);}}).catch(()=>{});card.append(img);}else card.append(el('p','cfh-note-media-label','Audio attachment'));}
 if(n.kind==='list'){const previewItems=(n.items||[]).filter(item=>!isSpaceMarker(item,n)).map(item=>({...item,text:stripPinTag(stripNoteColorTags(item.text,colors)).trim()}));const calculations=checklistMathResults(previewItems);for(const item of previewItems.filter(item=>!item.checked).slice(0,7)){const line=el('div','cfh-note-check-row'+(item.checked?' is-checked':'')),check=el('input');check.type='checkbox';check.checked=!!item.checked;check.setAttribute('aria-label',item.text);check.disabled=!!n.deletedAt;check.onchange=()=>{const items=read(),note=items.find(x=>x.id===n.id);if(note){note.items=note.items.map(i=>i.id===item.id?{...i,checked:check.checked}:i);note.updatedAt=Date.now();if(write(items))render();}};if(selection.active)check.disabled=true;line.append(check,el('span','',displayMathResults(item.text,calculations.get(item.id))));card.append(line);}}else if(n.body)card.append(el('p','',displayNoteMath(stripPinTag(stripNoteColorTags(n.body,colors)))));
 if(n.bodyAfter)card.append(el('p','',displayNoteMath(stripPinTag(stripNoteColorTags(n.bodyAfter,colors)))));
 const label=labels().find(l=>l.id===n.labelId);if(label)card.append(el('span','cfh-note-tag',label.name));if(n.reminder)card.append(el('span','cfh-note-reminder'+(new Date(n.reminder).getTime()<=Date.now()?' is-due':''),'◷ '+reminderText(n.reminder)));card.append(el('small','',new Date(n.updatedAt||n.createdAt||Date.now()).toLocaleDateString()));grid.append(card);}host.append(grid);};
 if(filter==='all'){section('Pinned',matches.filter(n=>n.pinned));section('Notes',matches.filter(n=>!n.pinned));}else section(filter==='archive'?'Archive':filter==='deleted'?'Deleted':filter==='reminders'?'Reminders':labels().find(l=>'label:'+l.id===filter)?.name||'Notes',matches);selection.refresh(matches);
}
let maxSaveTimer;
function saveDraft(typing=false){clearTimeout(saveTimer);clearTimeout(maxSaveTimer);maxSaveTimer=null;if(!draft)return true;captureNoteFlow();draft.title=$('cfhNotesTitle').value;draft.body=$('cfhNotesBody').value;draft.bodyAfter=$('cfhNotesBodyAfter').value;draft.labelId=$('cfhNotesLabel').value;draft.reminder=$('cfhNotesReminder').value;draft.color=selectedColor;recordUndo();if(!draft.title.trim()&&!draft.body.trim()&&!draft.bodyAfter.trim()&&!draft.items?.some(i=>i.text.trim())&&!draft.attachments?.length&&createdInEditor){if(activeId&&!write(read().filter(n=>n.id!==activeId)))return false;activeId=null;$('cfhNotesDelete').hidden=true;return true;}const snapshot=JSON.stringify(draft);if(snapshot===editorSnapshot){if(!typing)notesSync.flush();return true;}const items=read(),now=Date.now();const remote=items.find(n=>n.id===activeId);if(!activeId){activeId=draft.id;draft.createdAt=now;}draft.updatedAt=now;const i=items.findIndex(n=>n.id===activeId);const saved=remote&&editorSnapshot?mergeNote(JSON.parse(editorSnapshot),draft,remote):draft;if(i>=0)items[i]=saved;else items.push(saved);if(!write(items,{typing}))return false;if(!typing)notesSync.flush();editorSnapshot=JSON.stringify(draft);$('cfhNotesDelete').hidden=false;if($('cfhNotesEditor').hidden)render();return true;}
const noteFlow=createNoteFlow($('cfhNotesAudioAttachments'),{changed:()=>scheduleSave(true)});
const checklist=createChecklist($('cfhNotesChecklist'),$('cfhNotesAddItem'),{changed:(typing=false)=>scheduleSave(typing),id:uid,palette:colors,colorsChanged:paintLiveChecklist});
const colorPreview=el('div','cfh-note-color-preview');
colorPreview.hidden=true;
$('cfhNotesDescriptionFlow').after(colorPreview);
const colorEditor=$('cfhNotesAudioAttachments');
const colorChecklist=$('cfhNotesChecklist');
const colorBox=$('cfhNotesEditorBox');
const colorScroll=colorBox.querySelector('.cfh-note-editor-content');
// iOS can expose the layout viewport behind the visual viewport while typing.
const iosNotes=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standaloneNotes=iosNotes&&(navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches);
const noteStatusBar=standaloneNotes?el('div','cfh-note-status-bar-fill'):null;
if(noteStatusBar){
 noteStatusBar.hidden=true;
 noteStatusBar.setAttribute('aria-hidden','true');
 document.body.append(noteStatusBar);
}
let noteThemeOriginal=null;
function syncNoteSafeArea(){
 if(!iosNotes||$('cfhNotesEditor').hidden)return;
 const fallback=colors[selectedColor]||colors.white;
 const active=colorBox.classList.contains('cfh-note-live-colors')||colorBox.classList.contains('cfh-note-color-preview-active');
 const shade=key=>active?(colorBox.style.getPropertyValue(key).match(/#[0-9a-f]{6}/i)?.[0]||fallback):fallback;
 const top=shade('--cfh-note-top-color'),bottom=shade('--cfh-note-bottom-color');
 const root=document.documentElement,theme=document.querySelector('meta[name="theme-color"]');
 if(noteThemeOriginal===null)noteThemeOriginal=theme?.getAttribute('content')||'';
 root.classList.add('cfh-ios-note-open');
 root.style.setProperty('--cfh-ios-note-top',top);
 root.style.setProperty('--cfh-ios-note-bottom',bottom);
 if(noteStatusBar)noteStatusBar.hidden=false;
 if(theme&&theme.content!==top)theme.content=top;
}
function restoreNoteSafeArea(){
 if(!iosNotes)return;
 const root=document.documentElement;
 root.classList.remove('cfh-ios-note-open');
 if(noteStatusBar)noteStatusBar.hidden=true;
 root.style.removeProperty('--cfh-ios-note-top');root.style.removeProperty('--cfh-ios-note-bottom');
 const theme=document.querySelector('meta[name="theme-color"]');
 if(theme&&noteThemeOriginal!==null)theme.content=noteThemeOriginal;
 noteThemeOriginal=null;
}
function syncColorChrome(){
 if($('cfhNotesEditor').hidden)return;
 const live=colorBox.classList.contains('cfh-note-live-colors');
 if(colorPreview.hidden&&!live){colorBox.style.removeProperty('--cfh-note-pin-color');syncNoteSafeArea();return;}
 const rows=live?[...colorChecklist.querySelectorAll('[data-color-background]')].filter(row=>!row.closest('[hidden]')):[...colorPreview.querySelectorAll('.cfh-note-color-row')];
 const fallback=colors[selectedColor]||colors.white;
 const bounds=colorScroll.getBoundingClientRect();
 const at=y=>rows.find(row=>{const rect=row.getBoundingClientRect();return rect.bottom>y&&rect.top<=y;})||(y<rows[0]?.getBoundingClientRect().top?rows[0]:rows.at(-1));
 const colorAt=y=>{const row=at(y);if(!row)return fallback;const rect=row.getBoundingClientRect();return (row.dataset.colorBottom&&y>=rect.top+rect.height/2?row.dataset.colorBottom:row.dataset.colorBackground)||fallback;};
 const topColor=colorAt(bounds.top+1);
 colorBox.style.setProperty('--cfh-note-pin-color',topColor.match(/^#[0-9a-f]{6}$/i)?topColor:(topColor.match(/#[0-9a-f]{6}/i)?.[0]||fallback));
 colorBox.style.setProperty('--cfh-note-top-color',topColor);
 colorBox.style.setProperty('--cfh-note-bottom-color',colorAt(bounds.bottom-1));syncNoteSafeArea();
}
colorScroll.addEventListener('scroll',syncColorChrome,{passive:true});
window.addEventListener('resize',syncColorChrome);
function paintLiveChecklist(active,first,last){
 if(!draft||draft.kind!=='list')return;
 colorBox.classList.toggle('cfh-note-live-colors',active);
 if(!active){colorBox.style.removeProperty('--cfh-note-pin-color');syncNoteSafeArea();}
 if(active){
  colorBox.style.setProperty('--cfh-note-first-color',first);
  colorBox.style.setProperty('--cfh-note-last-color',last);
  syncColorChrome();
 }
}
function colorSourceParts(){
 if(draft.kind!=='list')return noteContent(draft).map((part,index)=>({...part,sourceIndex:index}));
 return checklistColorParts(draft.items,colors);
}
function revealColorSource(focus=false){
 if(draft?.kind==='list'){checklist.repaint();return;}
 colorPreview.hidden=true;
 colorBox.classList.remove('cfh-note-color-preview-active');
 for(const variable of ['--cfh-note-pin-color','--cfh-note-top-color','--cfh-note-bottom-color','--cfh-note-first-color','--cfh-note-last-color'])colorBox.style.removeProperty(variable);
 syncNoteSafeArea();if(focus){if(draft?.kind==='list')colorChecklist.querySelector('textarea')?.focus();else noteFlow.focusEnd();}
}
function updateColorPreview(){
 if(draft?.kind==='list'){colorPreview.hidden=true;colorBox.classList.remove('cfh-note-color-preview-active');checklist.repaint();return;}
 colorBox.classList.remove('cfh-note-live-colors');
 if(!draft||$('cfhNotesEditor').hidden||colorEditor.contains(document.activeElement)||colorChecklist.contains(document.activeElement)){revealColorSource();return;}
 const parts=colorSourceParts(),fallbackColor=colors[selectedColor]||colors.white;
 const hasTags=parts.some(p=>p.format?.background||hasPinTag(p.text)||stripNoteColorTags(p.text,colors)!==String(p.text||''));
 const layout=hasTags?noteSectionRows(parts,colors,fallbackColor,draft.multiColorBackground===true):null;
 if(!layout){revealColorSource();return;}
 colorPreview.replaceChildren();
 const checks=[...colorEditor.querySelectorAll('[data-note-inline-check]')];
 const sourceChecks=parts.filter(part=>part.type==='check');
 const visibleItems=parts.filter(part=>part.itemId).map(part=>({...draft.items.find(item=>item.id===part.itemId),text:part.text}));
 const calculations=draft.showRightTotal===true?checklistMathResults(visibleItems):new Map();
 const totals=draft.showRightTotal===true?nameTotals(visibleItems,draft.matchFirstName===true):new Map();
 const fallback=colors[selectedColor]||colors.white;
 for(const group of layout){
  const cells=group.map(cell=>({...cell,parts:cell.parts.filter(part=>!(part.type==='check'&&part.itemId&&part.checked&&draft.checkedExpanded===false))}));
  // A row that only contained hidden checked items must not reserve space.
  const hasContent=cell=>cell.parts.some(part=>part.type==='text'?part.text.trim():part.type!=='check'||!part.itemId||(!part.divider&&part.text.trim()));
  // Keep an intentional divider-only group unless its actual checklist rows were hidden.
  const hiddenItems=group.some(cell=>cell.parts.some(part=>part.type==='check'&&part.itemId&&part.checked&&draft.checkedExpanded===false));
  if(draft.kind==='list'&&!cells.some(hasContent)&&(hiddenItems||!cells.some(cell=>cell.parts.some(part=>part.divider))))continue;
  const paint=cells.map(cell=>cell.color||fallback);
  const background=paint.length===1?paint[0]:'linear-gradient(to right,'+paint.map((color,i)=>color+' '+(i*100/paint.length)+'% '+((i+1)*100/paint.length)+'%').join(',')+')';
  const row=el('div','cfh-note-color-row');if(cells[0]?.split){row.dataset.colorBottom=cells[0].split[1];}row.style.gridTemplateColumns='repeat('+cells.length+',minmax(0,1fr))';row.dataset.colorBackground=cells[0]?.split?.[0]||background;
  for(const cell of cells){
   const section=el('div','cfh-note-color-section');
   section.style.background=cell.split?'linear-gradient(to bottom, '+cell.split[0]+' 50%, '+cell.split[1]+' 50%)':cell.color||fallback;section.classList.add('is-colored');if(!cell.parts.length)section.append(el('br'));
   for(const original of cell.parts){
    const part=original.text!==undefined?{...original,text:stripPinTag(original.text)}:original;
    if(part.type==='text'){
     if(draft.kind==='list'&&!part.text.trim())continue;
     let start=0;
     if(/^= /m.test(part.text)){section.append(makeNoteText({...part,text:displayNoteMath(part.text)}));continue;}
     for(const result of noteMathResults(part.text)){
      section.append(makeNoteText({...part,text:part.text.slice(start,result.offset)}));
      section.append(el('span','cfh-note-color-math',' '+result.text+' '));
      start=result.offset;
     }
     section.append(makeNoteText({...part,text:part.text.slice(start)}));
    }else if(part.type==='check'){
     if(part.itemId&&!part.divider&&!part.text.trim())continue;
     if(part.divider){section.append(el('hr'));continue;}
     const line=el('div','cfh-note-color-check'),check=el('input'),label=el('span','',part.itemId?displayMathResults(part.text,calculations.get(part.itemId)):displayNoteMath(part.text));
     check.type='checkbox';if(draft.kind==='text')check.classList.add('cfh-note-round-check');check.checked=part.checked;check.disabled=!!draft.deletedAt;check.setAttribute('aria-label','Complete '+part.text);
     label.classList.toggle('is-checked',part.checked);applyNoteFormat(label,part.format);
     check.onchange=()=>{
      if(part.itemId){
       const item=draft.items.find(item=>item.id===part.itemId);if(!item)return;
       item.checked=check.checked;checklist.render(draft);
      }else{
       const source=checks[sourceChecks.findIndex(value=>value.sourceIndex===part.sourceIndex)]?.querySelector('input[type=checkbox]');
       if(!source)return;source.checked=check.checked;
      }
      saveDraft();updateColorPreview();
     };
     line.append(check,label);if(totals.has(part.itemId))line.append(el('span','cfh-note-color-total',totals.get(part.itemId)));section.append(line);
    }else if(part.type==='audio')section.append(button('Audio recording',()=>revealColorSource(true)));
   }
   row.append(section);
  }
  colorPreview.append(row);
 }
 const rows=[...colorPreview.children];
 const first=rows[0]?.dataset.colorBackground||fallback,last=rows.at(-1)?.dataset.colorBottom||rows.at(-1)?.dataset.colorBackground||fallback;
 if(draft.kind==='list'&&draft.items.some(item=>item.checked&&!item.divider)){
  const toggle=button(draft.checkedExpanded===false?'Show checked items':'Hide checked items',()=>{
   draft.checkedExpanded=draft.checkedExpanded===false;checklist.render(draft);saveDraft();updateColorPreview();
  },'cfh-note-color-checked-toggle');
  toggle.setAttribute('aria-expanded',String(draft.checkedExpanded!==false));colorPreview.append(toggle);
 }
 colorPreview.hidden=false;
 colorBox.style.setProperty('--cfh-note-first-color',first);
 colorBox.style.setProperty('--cfh-note-last-color',last);
 colorBox.classList.add('cfh-note-color-preview-active');
 syncColorChrome();
}
colorPreview.addEventListener('click',event=>{if(!event.target.closest('input,button'))revealColorSource(true);});
for(const host of [colorEditor,colorChecklist])host.addEventListener('focusout',()=>setTimeout(()=>{if(!draft||$('cfhNotesEditor').hidden||colorEditor.contains(document.activeElement)||colorChecklist.contains(document.activeElement))return;saveDraft();updateColorPreview();},0));

$('cfhNotesEditor').addEventListener('focusout',()=>setTimeout(()=>{
 if(!draft||$('cfhNotesEditor').hidden)return;
 const field=document.activeElement;
 if(field&&$('cfhNotesEditor').contains(field)&&(field.matches('textarea,input[type=text],input:not([type]),[contenteditable=true]')||field.closest('[contenteditable=true]')))return;
 if(deferredRemote)applyRemoteNote();
},0));
function captureNoteFlow(){
 const host=$('cfhNotesAudioAttachments');
 if(!draft||draft.kind==='list'||host.dataset.noteId!==draft.id)return;
 noteFlow.refreshSmartTotals();
 const next=noteFlow.read(draft.attachments||[]),body=contentText(next);
 if(!pinEditAllowed({...draft,body:contentText(noteContent(draft))},{...draft,body})){toast('Pinned line is protected.');renderAttachments();return;}
 draft.content=next;
 draft.body=body;draft.bodyAfter='';
 $('cfhNotesBody').value=draft.body;$('cfhNotesBodyAfter').value='';
}
function fitNoteBody(){
 if($('cfhNotesEditor').hidden||draft?.kind==='list')return;
 const host=$('cfhNotesAudioAttachments'),width=host.clientWidth||host.getBoundingClientRect().width;
 const ctx=document.createElement('canvas').getContext?.('2d');if(ctx)ctx.font='16px Arial';
 for(const player of host.querySelectorAll('[data-audio-id]')){
  const next=player.nextSibling,word=next?.nodeType===3?next.nodeValue.replace(/\u200b/g,'').trimStart().split(/\s/)[0]:'';
  const wordWidth=word?(ctx?ctx.measureText(word).width:word.length*8):0;
  player.style.width=width&&(!word||wordWidth+226>width)?'100%':'220px';
 }
 host.dataset.empty=String(!host.querySelector('[data-audio-id]')&&!host.textContent.replace(/\u200b/g,'').length);
}
window.addEventListener('resize',fitNoteBody);
$('cfhNotesEditorBox').querySelector('.cfh-note-editor-content').addEventListener('click',event=>{
 if($('cfhNotesEditor').hidden||!draft||draft.kind==='list')return;
 if(event.target===event.currentTarget||event.target===$('cfhNotesDescriptionFlow'))noteFlow.focusEnd();
});
function scheduleSave(typing=true){
 undoButton.disabled=false;redoButton.disabled=true;
 // Persist the complete local draft immediately; the upload queue debounces typing.
 saveDraft(typing!==false);
}

function open(id,kind='text',verifiedLock=null){selection.clear();noteFind.close();if(draft&&!saveDraft())return;const n=id?read().find(x=>x.id===id):null;if(n?.passwordLock&&verifiedLock!==unlockPermit){unlockNote(n);return;}deferredRemote=false;savedFormatRange=null;createdInEditor=!n;activeId=n?.id||null;draft=n?structuredClone(n):{id:uid(),kind,items:[],attachments:[],pinned:false,color:'white',createdAt:Date.now()};selectedColor=draft.color||'white';$('cfhNotesTitle').value=draft.title||'';$('cfhNotesBody').value=draft.body||'';$('cfhNotesBodyAfter').value=draft.bodyAfter||'';const select=$('cfhNotesLabel');select.replaceChildren(new Option('No label',''),...labels().map(l=>new Option(l.name,l.id)));select.value=draft.labelId||'';$('cfhNotesReminder').value=draft.reminder||'';$('cfhNotesEditor').hidden=false;requestAnimationFrame(fitNoteBody);document.body.classList.add('cfh-notes-editor-open');editorPanel();syncEditorViewport();lock();paint();renderChecklist();renderAttachments();$('cfhNotesDelete').hidden=!n;$('cfhNotesDelete').textContent=draft.deletedAt?'Delete permanently':'Delete';$('cfhNotesRestore').hidden=!draft.deletedAt;$('cfhNotesArchive').hidden=!!draft.deletedAt;$('cfhNotesArchive').replaceChildren(svg(draft.archived?'unarchive':'archive'));$('cfhNotesArchive').setAttribute('aria-label',draft.archived?'Unarchive note':'Archive note');$('cfhNotesEditorStatus').textContent=notesSync.getStatus();paintPin();if(n){captureNoteFlow();Object.assign(draft,{title:$('cfhNotesTitle').value,body:$('cfhNotesBody').value,bodyAfter:$('cfhNotesBodyAfter').value,labelId:select.value,reminder:$('cfhNotesReminder').value,color:selectedColor});}editorSnapshot=n?JSON.stringify(draft):null;noteHistory.select(draft.id,undoValue());updateUndoButtons();if(!id)setTimeout(()=>$('cfhNotesTitle').focus(),50);}
let deferredRemote=false;
function applyRemoteNote(){
 if(!activeId||!draft||!editorSnapshot)return;
 const remote=read().find(n=>n.id===activeId);
 if(!remote)return; // Do not silently discard an open draft on remote deletion.
 const base=JSON.parse(editorSnapshot);
 if(JSON.stringify(remote)===editorSnapshot&&!deferredRemote)return;
 const focused=document.activeElement;
 if(focused&&$('cfhNotesEditor').contains(focused)&&(focused.matches('textarea,input[type=text],input:not([type]),[contenteditable=true]')||focused.closest('[contenteditable=true]'))){
  if(draft.kind==='list'&&remote.kind==='list'){
   const changed=mergeRemoteChecks(base,draft,remote);
   if(changed.length){editorSnapshot=JSON.stringify(base);checklist.refreshChecks(changed);}
  }
  deferredRemote=true;return;
 }
 deferredRemote=false;
 captureNoteFlow();
 Object.assign(draft,{title:$('cfhNotesTitle').value,body:$('cfhNotesBody').value,bodyAfter:$('cfhNotesBodyAfter').value,labelId:$('cfhNotesLabel').value,reminder:$('cfhNotesReminder').value,color:selectedColor});
 const next=mergeNote(base,draft,remote);
 const field=document.activeElement, row=field?.closest('[data-check-id]'), rowId=row?.dataset.checkId;
 const selection=[field?.selectionStart,field?.selectionEnd],scroll=colorScroll.scrollTop;
 const localDirty=JSON.stringify(draft)!==editorSnapshot;
 const itemsChanged=JSON.stringify(draft.items)!==JSON.stringify(next.items)||draft.kind!==next.kind||draft.checkedExpanded!==next.checkedExpanded;
 const contentChanged=draft.kind!==next.kind||JSON.stringify(draft.content)!==JSON.stringify(next.content)||JSON.stringify(draft.attachments)!==JSON.stringify(next.attachments);
 // Keep the currently typed plain-text editor intact until blur if its content changes.
 if(contentChanged&&draft.kind==='text'&&$('cfhNotesAudioAttachments').contains(field)&&document.activeElement===field){
  field.addEventListener('blur',()=>applyRemoteNote(),{once:true});return;
 }
 draft=structuredClone(next);selectedColor=draft.color||'white';
 for(const [id,value] of [['cfhNotesTitle',draft.title],['cfhNotesBody',draft.body],['cfhNotesBodyAfter',draft.bodyAfter],['cfhNotesLabel',draft.labelId],['cfhNotesReminder',draft.reminder]]){
  const input=$(id);if(input.value!==(value||''))input.value=value||'';
 }
 paint();paintPin();
 // Checklist handlers capture the old note object, so rebind them to the merged draft.
 if(draft.kind==='list'||itemsChanged)renderChecklist();
 if(contentChanged)renderAttachments();
 if(rowId&&field?.tagName==='TEXTAREA'){
  const replacement=[...$('cfhNotesChecklist').querySelectorAll('[data-check-id]')].find(r=>r.dataset.checkId===rowId)?.querySelector('textarea');
  replacement?.focus({preventScroll:true});if(replacement&&selection[0]!=null)replacement.setSelectionRange(...selection);
 }else if(field?.isConnected&&selection[0]!=null)field.setSelectionRange?.(...selection);
 colorScroll.scrollTop=scroll;
 editorSnapshot=JSON.stringify(remote);
 if(localDirty){saveDraft(false);}else{editorSnapshot=JSON.stringify(draft);noteHistory.select(draft.id,undoValue());updateUndoButtons();}
}
function paint(){colorBox.style.removeProperty('--cfh-note-pin-color');$('cfhNotesEditorBox').style.background=colors[selectedColor]||'white';$('cfhNotesEditorBox').style.setProperty('--cfh-note-background',colors[selectedColor]||'#ffffff');document.querySelectorAll('.cfh-note-color').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.noteColor===selectedColor)));syncNoteSafeArea();}
function renderChecklist(){
 colorBox.classList.toggle('cfh-note-colors-disabled',draft?.multiColorBackground!==true);
 colorBox.classList.remove('cfh-note-live-colors','cfh-note-color-preview-active');colorPreview.hidden=true;
 const isList=draft?.kind==='list';$('cfhNotesBody').hidden=true;$('cfhNotesBodyAfter').hidden=true;
 $('cfhNotesAudioAttachments').setAttribute('contenteditable',String(!isList));
 $('cfhNotesChecklistMode').textContent='Use checklist';checklist.render(draft);
 if(!isList)requestAnimationFrame(fitNoteBody);
}
function addItem(){checklist.add();}
function close(){if(noteFind.close())return true;checklist.cancelMove();noteFlow.cancelMove();clearTimeout(saveTimer);if(!saveDraft())return false;notesSync.flushChecklistHistory(activeId);$('cfhNotesEditor').hidden=true;document.body.classList.remove('cfh-notes-editor-open');restoreNoteSafeArea();editorPanel();document.activeElement?.blur();for(const n of $('cfhNotesEditorBox').querySelectorAll('.cfh-note-editor-content [data-media-url]')){if(n.tagName==='AUDIO')n.pause();URL.revokeObjectURL(n.dataset.mediaUrl);}draft=null;activeId=null;unlock();render();return true;}
function paintPin(){const control=$('cfhNotesPinButton');control.replaceChildren(svg(draft.pinned?'pinFilled':'pin'));control.setAttribute('aria-label',draft.pinned?'Unpin note':'Pin note');control.setAttribute('aria-pressed',String(!!draft.pinned));}
function pin(){if(!draft)return;draft.pinned=!draft.pinned;paintPin();saveDraft();}
function color(c){if(colors[c]){selectedColor=c;paint();saveDraft();checklist.repaint();}}
function stateAction(action,confirmed=false){if((action==='delete'||action==='permanent')&&!confirmed){if(!draft)return;editorPanel('More');const id=draft.id,body=optionsPage(action==='permanent'?'Delete permanently?':'Delete this note?');createDeleteConfirmation(body,{permanent:action==='permanent',cancel:showNoteOptions,remove:()=>{if(draft?.id===id)stateAction(action,true);}});return;}noteFind.close();checklist.cancelMove();noteFlow.cancelMove();clearTimeout(saveTimer);if(!saveDraft()||!activeId)return;const items=read(),i=items.findIndex(n=>n.id===activeId);if(i<0)return;if(action==='permanent'){const media=items[i].attachments||[];items.splice(i,1);if(!write(items))return;for(const attachment of media)deleteMedia(attachment.id).catch(()=>{});}else{items[i]=changeNoteState(items[i],action);if(!write(items))return;}$('cfhNotesEditor').hidden=true;document.body.classList.remove('cfh-notes-editor-open');restoreNoteSafeArea();editorPanel();document.activeElement?.blur();for(const n of $('cfhNotesEditorBox').querySelectorAll('.cfh-note-editor-content [data-media-url]')){if(n.tagName==='AUDIO')n.pause();URL.revokeObjectURL(n.dataset.mediaUrl);}draft=null;activeId=null;unlock();render();}
let dbPromise;function db(){return dbPromise||=(new Promise((resolve,reject)=>{const request=indexedDB.open('cfh_notes_media_v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('media');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);}));}
async function mediaOp(mode,id,value){const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('media',mode),store=tx.objectStore('media');const req=value===undefined?(mode==='readonly'?store.get(id):store.delete(id)):store.put(value,id);let result;req.onsuccess=()=>result=req.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Attachment save failed'));});}
async function loadMedia(id){
 const cached=await mediaOp('readonly',id);
 if(cached)return cached;
 const blob=await notesSync.download(id);
 if(blob)await mediaOp('readwrite',id,blob).catch(()=>{});
 return blob;
}
const deleteMedia=id=>mediaOp('readwrite',id);
async function attach(blob,type,name,duration=0){
 const id=uid(),destination=draft?.id;await mediaOp('readwrite',id,blob);
 if(destination&&draft?.id!==destination){deleteMedia(id).catch(()=>{});return;}
 if(!draft){open(null);draft.title=name||'';$('cfhNotesTitle').value=draft.title;}
 captureNoteFlow();draft.content=noteContent(draft);draft.attachments||=[];draft.attachments.push({id,type,name,...(duration>0?{duration}:{})});
 if(type==='audio')draft.content.push({type:'text',text:draft.content.length?'\n':''},{type:'audio',id},{type:'text',text:' '});
 renderAttachments();if(!saveDraft())throw Error('Note could not be saved');
}
function removeAttachment(id){
 if(!draft)return false;captureNoteFlow();const previous=draft.attachments||[],content=draft.content;
 draft.attachments=previous.filter(m=>m.id!==id);draft.content=normalizeNoteContent(noteContent(draft),draft.attachments);renderAttachments();
 if(!saveDraft()){draft.attachments=previous;draft.content=content;renderAttachments();return false;}
 deleteMedia(id).catch(()=>{});return true;
}
function audioPlayer(media,load){
 const wrapper=el('span','cfh-note-audio-bar'),audio=el('audio');audio.hidden=true;audio.preload='metadata';
 wrapper.dataset.audioId=media.id;wrapper.setAttribute('role','group');wrapper.setAttribute('aria-label',media.name||'Audio recording');
 const icon=playing=>{const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');n.innerHTML=playing?'<circle cx="12" cy="12" r="9"/><path d="M9 8v8m6-8v8"/>':'<circle cx="12" cy="12" r="9"/><path fill="currentColor" stroke="none" d="m10 8 6 4-6 4Z"/>';return n;};
 const play=button('',async()=>{try{if(audio.paused!==false||audio.ended){for(const other of $('cfhNotesAudioAttachments').querySelectorAll('audio'))if(other!==audio)other.pause();await audio.play();}else audio.pause();}catch{toast('This audio could not be played.');}},'cfh-note-audio-control');play.setAttribute('aria-label','Play recording');play.replaceChildren(icon(false));
 const progress=el('input','cfh-note-audio-progress');progress.type='range';progress.min='0';progress.max='1000';progress.step='1';progress.value='0';progress.disabled=true;progress.setAttribute('aria-label','Audio playback position');
 const time=seconds=>{const value=Math.max(0,Math.floor(Number(seconds)||0));return Math.floor(value/60)+':'+String(value%60).padStart(2,'0');};
 const duration=()=>Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:Number(media.duration)||0;
 const label=el('span','cfh-note-audio-duration',time(duration()));
 const update=()=>{const total=duration(),current=Number(audio.currentTime)||0,playing=audio.paused===false&&!audio.ended;play.replaceChildren(icon(playing));play.setAttribute('aria-label',playing?'Pause recording':'Play recording');play.setAttribute('aria-pressed',String(playing));progress.disabled=!total;progress.value=String(total?Math.min(1000,Math.round(current/total*1000)):0);progress.style.setProperty('--audio-progress',progress.value/10+'%');progress.setAttribute('aria-valuetext',time(current)+' of '+time(total));label.textContent=time(total);};
 progress.oninput=()=>{const total=duration();if(!total)return;try{audio.currentTime=Number(progress.value)/1000*total;update();}catch{toast('Audio is still loading.');}};
 for(const event of ['loadedmetadata','durationchange','timeupdate','play','pause','ended'])audio.addEventListener(event,update);
 audio.addEventListener('error',()=>{play.setAttribute('aria-label','Retry playing recording');});
 const remove=button('',()=>removeAttachment(media.id),'cfh-note-audio-control');remove.setAttribute('aria-label','Delete recording');remove.title='Delete recording';remove.append(svg('deleted'));
 wrapper.append(play,progress,label,remove,audio);noteFlow.bindAudio(wrapper);void load(media,audio);update();return wrapper;
}
function renderAttachments(){const host=$('cfhNotesAttachments'),audioHost=$('cfhNotesAudioAttachments');for(const n of $('cfhNotesEditorBox').querySelectorAll('.cfh-note-editor-content [data-media-url]')){if(n.tagName==='AUDIO')n.pause();URL.revokeObjectURL(n.dataset.mediaUrl);}host.replaceChildren();audioHost.replaceChildren();const images=(draft.attachments||[]).filter(m=>m.type==='image'),audio=(draft.attachments||[]).filter(m=>m.type==='audio');const load=(media,n)=>loadMedia(media.id).then(blob=>{if(!blob||!n.isConnected)return;const url=URL.createObjectURL(blob);n.src=url;n.dataset.mediaUrl=url;}).catch(()=>toast('Could not load attachment.'));
 if(images.length){const gallery=el('div','cfh-note-image-gallery'+(images.length===1?' is-single':''));let index=0;while(index<images.length){const remaining=images.length-index,count=remaining===1?1:remaining===3?3:2,row=el('div','cfh-note-image-row');row.style.setProperty('--image-columns',String(count));for(const media of images.slice(index,index+count)){const tile=button('',()=>openImage(media.id),'cfh-note-photo'),img=el('img');tile.dataset.mediaId=media.id;tile.setAttribute('aria-label','Open photo '+(images.indexOf(media)+1));img.alt=media.name||'Attached photo';tile.append(img);row.append(tile);void load(media,img);}gallery.append(row);index+=count;}host.append(gallery);}
 const byId=new Map(audio.map(m=>[m.id,m]));
 audioHost.dataset.noteId=draft.id;audioHost.hidden=draft.kind==='list'&&!audio.length;
 const parts=noteContent(draft);draft.content=parts;
 for(const part of parts){if(part.type==='text'){if(draft.kind!=='list')audioHost.append(makeNoteText(part));}else if(part.type==='check'){if(draft.kind!=='list')audioHost.append(makeInlineCheck(part));}else if(byId.has(part.id))audioHost.append(audioPlayer(byId.get(part.id),load));}
 if(draft.kind!=='list'){audioHost.append(document.createTextNode('\u200b'));noteFlow.renderMath();}
 fitNoteBody();updateColorPreview();
}
let viewerMediaId=null,viewerUrl=null,viewerLoad=0;
const viewerImages=()=>draft?.attachments?.filter(m=>m.type==='image')||[];
function releaseViewerImage(){viewerLoad++;if(viewerUrl)URL.revokeObjectURL(viewerUrl);viewerUrl=null;$('cfhNotesFullImage').removeAttribute('src');}
function openImage(id){document.activeElement?.blur();viewerMediaId=id;$('cfhNotesImageMenu').hidden=true;$('cfhNotesImageMore').setAttribute('aria-expanded','false');if(!$('cfhNotesImageViewer').open)$('cfhNotesImageViewer').showModal();void renderImageViewer();}
async function renderImageViewer(){releaseViewerImage();const token=viewerLoad,images=viewerImages(),index=images.findIndex(m=>m.id===viewerMediaId);if(index<0){$('cfhNotesImageViewer').close();return;}$('cfhNotesImageCount').textContent=(index+1)+' of '+images.length;$('cfhNotesImagePrevious').disabled=index===0;$('cfhNotesImageNext').disabled=index===images.length-1;const img=$('cfhNotesFullImage');img.hidden=true;$('cfhNotesImageStatus').textContent='Loading photo…';try{const blob=await loadMedia(viewerMediaId);if(token!==viewerLoad||!$('cfhNotesImageViewer').open)return;if(!blob)throw Error();viewerUrl=URL.createObjectURL(blob);img.src=viewerUrl;img.alt=images[index].name||'Attached photo';img.hidden=false;$('cfhNotesImageStatus').textContent='';}catch{if(token===viewerLoad)$('cfhNotesImageStatus').textContent='Photo unavailable on this device.';}}
function changeImage(offset){const images=viewerImages(),index=images.findIndex(m=>m.id===viewerMediaId),next=images[index+offset];if(next){viewerMediaId=next.id;void renderImageViewer();}}
$('cfhNotesImageBack').onclick=()=>$('cfhNotesImageViewer').close();$('cfhNotesImagePrevious').onclick=()=>changeImage(-1);$('cfhNotesImageNext').onclick=()=>changeImage(1);
$('cfhNotesImageMore').onclick=()=>{const menu=$('cfhNotesImageMenu');menu.hidden=!menu.hidden;$('cfhNotesImageMore').setAttribute('aria-expanded',String(!menu.hidden));};
$('cfhNotesImageDelete').onclick=()=>{if(!viewerMediaId||!confirm('Delete this photo from the note?'))return;const images=viewerImages(),index=images.findIndex(m=>m.id===viewerMediaId);if(!removeAttachment(viewerMediaId))return;$('cfhNotesImageMenu').hidden=true;$('cfhNotesImageMore').setAttribute('aria-expanded','false');const next=viewerImages();if(!next.length)$('cfhNotesImageViewer').close();else{viewerMediaId=next[Math.min(index,next.length-1)].id;void renderImageViewer();}};
$('cfhNotesImageViewer').addEventListener('close',()=>{releaseViewerImage();viewerMediaId=null;unlock();});
$('cfhNotesImageViewer').addEventListener('cancel',e=>{if(!$('cfhNotesImageMenu').hidden){e.preventDefault();$('cfhNotesImageMenu').hidden=true;$('cfhNotesImageMore').setAttribute('aria-expanded','false');}});
let viewerTouch=null;const imageStage=$('cfhNotesImageViewer').querySelector('.cfh-note-image-stage');imageStage.addEventListener('touchstart',e=>{viewerTouch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{passive:true});imageStage.addEventListener('touchend',e=>{if(!viewerTouch)return;const touch=e.changedTouches[0],dx=touch.clientX-viewerTouch.x,dy=touch.clientY-viewerTouch.y;viewerTouch=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4)changeImage(dx<0?1:-1);},{passive:true});imageStage.addEventListener('touchcancel',()=>viewerTouch=null,{passive:true});

async function imageBlob(file){const bitmap=await createImageBitmap(file);const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image could not be saved')),'image/jpeg',.85));}
function syncNotesNavSpace(){const nav=document.querySelector('.cfh-bottom-nav'),height=nav?.getBoundingClientRect().height;if(height>0)document.documentElement.style.setProperty('--cfh-notes-nav-space',Math.ceil(height)+'px');}
syncNotesNavSpace();window.addEventListener('resize',syncNotesNavSpace);if(typeof ResizeObserver!=='undefined'){const nav=document.querySelector('.cfh-bottom-nav');if(nav)new ResizeObserver(syncNotesNavSpace).observe(nav);}
function createMenu(){syncNotesNavSpace();document.body.classList.add('cfh-notes-create-open');menus();const menu=$('cfhNotesCreateMenu');showDialog('cfhNotesCreateMenu');$('cfhNotesCreateButton').setAttribute('aria-expanded','true');}
for(const [title,name]of [['Image','image'],['Drawing','drawing'],['Audio','audio'],['List','list'],['Text','text']]){const b=button('',()=>{$('cfhNotesCreateMenu').close();if(name==='image')$('cfhNotesImageFile').click();else if(name==='audio')$('cfhNotesAudioFile').click();else if(name==='drawing')draw();else{open(null,name);if(name==='list')addItem();}},'cfh-notes-create-choice');b.append(svg(name),el('span','',title));$('cfhNotesCreateChoices').append(b);}
$('cfhNotesCreateClose').replaceChildren(svg('close'));
$('cfhNotesCreateMenu').addEventListener('close',()=>{document.body.classList.remove('cfh-notes-create-open');$('cfhNotesCreateButton').setAttribute('aria-expanded','false');});$('cfhNotesCreateClose').onclick=()=>$('cfhNotesCreateMenu').close();
$('cfhNotesImageFile').onchange=async e=>{const files=[...(e.target.files||[])];e.target.value='';if(!files.length)return;if(!draft)open(null);const destination=draft.id;for(const file of files){if(!file.type.startsWith('image/')||file.size>25*1024*1024){toast('Choose images smaller than 25 MB each.');continue;}try{const blob=await imageBlob(file);if(draft?.id!==destination)break;await attach(blob,'image',file.name);}catch{toast('Image could not be saved. Check device storage.');}}};
$('cfhNotesAudioFile').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;if(!file.type.startsWith('audio/')||file.size>25*1024*1024){toast('Choose an audio file smaller than 25 MB.');return;}try{await attach(file,'audio',file.name);}catch{toast('Audio could not be saved. Check device storage.');}};
const canvas=$('cfhNotesCanvas'),ctx=canvas.getContext('2d');let drawing=false;
function draw(){ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);showDialog('cfhNotesDrawing');}
function point(e){const r=canvas.getBoundingClientRect();return[(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];}
canvas.onpointerdown=e=>{e.preventDefault();drawing=true;canvas.setPointerCapture(e.pointerId);const [x,y]=point(e);ctx.beginPath();ctx.moveTo(x,y);ctx.lineWidth=Number($('cfhNotesDrawSize').value);ctx.strokeStyle=$('cfhNotesDrawInk').value;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineTo(x+.1,y+.1);ctx.stroke();};canvas.onpointermove=e=>{if(!drawing)return;e.preventDefault();ctx.lineTo(...point(e));ctx.stroke();};canvas.onpointerup=canvas.onpointercancel=()=>drawing=false;
$('cfhNotesDrawClear').onclick=()=>{ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);};$('cfhNotesDrawCancel').onclick=()=>$('cfhNotesDrawing').close();$('cfhNotesDrawing').addEventListener('close',unlock);$('cfhNotesDrawSave').onclick=async()=>{const b=$('cfhNotesDrawSave');b.disabled=true;try{const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error();$('cfhNotesDrawing').close();await attach(blob,'image','Drawing');}catch{toast('Drawing could not be saved.');}finally{b.disabled=false;}};
$('cfhNotesDrawer').addEventListener('close',()=>{$('cfhNotesMenuButton').setAttribute('aria-expanded','false');});
$('cfhNotesUtilityClose').onclick=()=>$('cfhNotesUtility').close();$('cfhNotesAddItem').onclick=addItem;$('cfhNotesChecklistMode').onclick=()=>{if(!draft||draft.kind==='list')return;captureNoteFlow();if((draft.lockPinnedText||draft.lockPinnedPositions)&&hasPinTag(draft.body)){toast('Turn off pin protection before converting.');return;}if(!canRestoreChecklist(draft)){
 const parts=draft.content||[],items=[];
 let text='';
 const addText=()=>{items.push(...checklistFromText(text,uid));text='';};
 for(const part of parts){
  if(part.type==='text')text+=part.text;
  else if(part.type==='check'){
   addText();
   const item=checklistFromText(part.text,uid)[0];
   if(item)items.push({...item,checked:part.checked});
  }
 }
 addText();
 draft.items=items;
}draft.kind='list';renderChecklist();renderAttachments();saveDraft();};$('cfhNotesArchive').onclick=()=>stateAction(draft.archived?'unarchive':'archive');$('cfhNotesRestore').onclick=()=>stateAction('restore');
for(const id of ['cfhNotesTitle','cfhNotesBody','cfhNotesBodyAfter','cfhNotesReminder'])$(id).addEventListener('input',scheduleSave);$('cfhNotesLabel').onchange=scheduleSave;
$('cfhNotesEditor').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();if(noteFind.close())return;if(!closeEditorPanel())close();}});document.addEventListener('click',e=>{if(!e.target.closest('.cfh-notes-head'))menus();});
window.cfhHandleNotesBack=()=>{if(noteFind.close())return true;if(checklist.cancelMove())return true;if(noteFlow.cancelMove())return true;if(drag){cancelDrag();render();return true;}if($('cfhNotesImageViewer').open&&!$('cfhNotesImageMenu').hidden){$('cfhNotesImageMenu').hidden=true;$('cfhNotesImageMore').setAttribute('aria-expanded','false');return true;}for(const id of ['cfhNotesMorePanel','cfhNotesSortMenu','cfhNotesImageViewer','cfhNotesRecording','cfhNotesAttachmentPanel','cfhNotesDrawing','cfhNotesUtility','cfhNotesCreateMenu','cfhNotesDrawer'])if($(id).open){$(id).close();return true;}if(!$('cfhNotesEditor').hidden){if(!closeEditorPanel())close();return true;}if(selection.active){selection.clear();return true;}return false;};
const editorPanels=['Attachment','Color','Text','More'];
const formattingPanel=$('cfhNotesTextPanel');
const formatBody=$('cfhNotesAudioAttachments');
const formatOptions=[
 ['h1','H1','Heading 1','fontSize','6'],['h2','H2','Heading 2','fontSize','5'],
 ['body','Aa','Body text','fontSize','3'],['b','B','Bold','bold'],['i','I','Italic','italic'],
 ['u','U','Underline','underline'],['s','S','Strikethrough','strikeThrough']
];
const formatBar=el('div','cfh-note-format-bar');
formatBar.setAttribute('role','group');formatBar.setAttribute('aria-label','Text formatting');
const formatButtons=formatOptions.map(([key,label,name,command,value])=>{
 const control=button(label,()=>formatSelection(key,command,value));
 control.dataset.format=key;control.setAttribute('aria-label',name);
 control.addEventListener('pointerdown',event=>event.preventDefault());
 formatBar.append(control);return control;
});
const formatClose=button('×',()=>editorPanel());
formatClose.setAttribute('aria-label','Close formatting');formatBar.append(formatClose);
formattingPanel.prepend(formatBar);
$('cfhNotesMorePanel').prepend($('cfhNotesChecklistMode'));
$('cfhNotesTextButton').setAttribute('aria-label','Text formatting');
$('cfhNotesTextButton').addEventListener('pointerdown',event=>event.preventDefault());
let savedFormatRange=null,formatItemField=null;
$('cfhNotesChecklist').addEventListener('focusin',event=>{
 if(event.target.tagName==='TEXTAREA')formatItemField=event.target;
 updateFormattingToolbar();
});
document.addEventListener('selectionchange',()=>{
 const selection=window.getSelection();
 if(selection?.rangeCount&&formatBody.contains(selection.getRangeAt(0).commonAncestorContainer)){
  savedFormatRange=selection.getRangeAt(0).cloneRange();
 }
 if(!formattingPanel.hidden)updateFormattingToolbar();
});
function activeFormatItem(){
 const row=formatItemField?.isConnected&&formatItemField.closest('[data-check-id]');
 return row&&draft?.items?.find(item=>item.id===row.dataset.checkId);
}
function selectedNoteFontSize(range){
 if(!range||!formatBody.contains(range.commonAncestorContainer))return '';
 if(range.collapsed)return document.queryCommandValue('fontSize');
 const root=range.commonAncestorContainer;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let node=root.nodeType===Node.TEXT_NODE?root:walker.nextNode();
 while(node){
  if(node.length&&range.intersectsNode(node)
   &&!(node===range.startContainer&&range.startOffset===node.length)
   &&!(node===range.endContainer&&range.endOffset===0)){
   const font=node.parentElement.closest('font[size]');
   return font&&formatBody.contains(font)?font.getAttribute('size'):'3';
  }
  node=walker.nextNode();
 }
 return document.queryCommandValue('fontSize');
}
function updateFormattingToolbar(){
 const list=draft?.kind==='list',item=list&&activeFormatItem();
 const rangeValid=savedFormatRange&&formatBody.contains(savedFormatRange.commonAncestorContainer);
 const sizes={'6':'h1','5':'h2','3':'body'};
 const selection=window.getSelection();
 const currentRange=selection?.rangeCount?selection.getRangeAt(0):null;
 const range=currentRange&&formatBody.contains(currentRange.commonAncestorContainer)?currentRange:savedFormatRange;
 const textSize=sizes[selectedNoteFontSize(range)]||'body';
 for(const [index,[key,,,command]] of formatOptions.entries()){
  const control=formatButtons[index],isSize=command==='fontSize';
  control.disabled=!!list&&!item;
  const active=list?(isSize?(item?.format?.size||'body')===key:!!item?.format?.[key])
   :isSize?textSize===key
   :!!rangeValid&&document.queryCommandState(command);
  control.setAttribute('aria-pressed',String(active));
 }
}
function formatSelection(key,command,value){
 if(!draft)return;
 if(draft.kind==='list'){
  const item=activeFormatItem();
  if(!item||draft.lockPinnedText&&isPinnedRow(item))return;
  item.format??={};
  if(command==='fontSize')item.format.size=key;
  else item.format[key]=!item.format[key];
  applyNoteFormat(formatItemField,item.format);
  if(item.checked&&item.format.u)formatItemField.style.textDecorationLine='underline line-through';
  const area=formatItemField.closest('.cfh-note-editor-content'),scroll=area.scrollTop;
  formatItemField.style.height='0px';
  formatItemField.style.height=Math.max(24,formatItemField.scrollHeight)+'px';
  area.scrollTop=scroll;
  scheduleSave();
 }else{
  if(!savedFormatRange||!formatBody.contains(savedFormatRange.commonAncestorContainer))noteFlow.focusEnd();
  else{
   const range=savedFormatRange.cloneRange();
   formatBody.focus({preventScroll:true});
   const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
  }
  document.execCommand(command,false,value);
  const selection=window.getSelection();
  if(selection?.rangeCount&&formatBody.contains(selection.getRangeAt(0).commonAncestorContainer)){
   savedFormatRange=selection.getRangeAt(0).cloneRange();
  }
  scheduleSave();
 }
 updateFormattingToolbar();
}
const formatStyle=el('style');
formatStyle.textContent=`
 #cfhNotesEditorBox #cfhNotesTextPanel{padding:0;display:block;border-bottom:1px solid rgba(30,26,66,.1);position:relative;max-height:none;overflow-x:auto}
 #cfhNotesEditorBox .cfh-note-format-bar{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));align-items:center;gap:2px;padding:5px 8px;background:var(--cfh-note-background,#fff);color:#1e1a42;box-sizing:border-box;min-height:54px}
 #cfhNotesEditorBox #cfhNotesTextPanel .cfh-note-format-bar button{padding:2px;min-width:0;min-height:44px;border-radius:12px;background:transparent;color:inherit;font-size:clamp(14px,5vw,23px);font-weight:700}
 #cfhNotesEditorBox #cfhNotesTextPanel .cfh-note-format-bar button[aria-pressed=true]{background:rgba(30,26,66,.12)}
 .cfh-note-format-bar [data-format=i]{font-style:italic}
 .cfh-note-format-bar [data-format=u]{text-decoration:underline}
 .cfh-note-format-bar [data-format=s]{text-decoration:line-through}
 #cfhNotesAudioAttachments font[size="6"]{font-size:1.65em;font-weight:700}
 #cfhNotesAudioAttachments font[size="5"]{font-size:1.3em;font-weight:700}
 #cfhNotesAudioAttachments font[size="3"]{font-size:1em}
`;
document.head.append(formatStyle);
// Fixed-size center-out fill and an independent exterior ripple.
document.addEventListener('change',event=>{
 const target=event.target;
 if(!(target instanceof HTMLInputElement)||target.type!=='checkbox'||target.disabled||!target.closest('.cfh-note-check-row,.cfh-note-inline-check,.cfh-note-color-check'))return;
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||typeof target.animate!=='function')return;
 const rect=target.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const checked=target.checked,style=getComputedStyle(target),radius=style.borderRadius;
 const node=el('span','cfh-note-check-fill');node.setAttribute('aria-hidden','true');
 Object.assign(node.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',borderRadius:radius,pointerEvents:'none',boxSizing:'border-box',border:'1px solid '+(checked?'#00F8B9':style.borderColor),background:'transparent',zIndex:'2147483647',overflow:'hidden'});
 const fill=el('span');Object.assign(fill.style,{position:'absolute',inset:'0',background:'#00F8B9',display:'grid',placeItems:'center'});
 const mark=el('span');Object.assign(mark.style,{width:'30%',height:'55%',boxSizing:'border-box',border:'solid #1B1844',borderWidth:'0 2px 2px 0',transform:'translateY(-1px) rotate(45deg)'});fill.append(mark);node.append(fill);
 // On surviving inputs the fill is rendered over the native checked background.
 // On replaced inputs the fixed overlay finishes at the original touch location.
 document.body.append(node);
 const frames=checked?[{clipPath:'circle(0% at 50% 50%)'},{clipPath:'circle(75% at 50% 50%)'}]:[{clipPath:'circle(75% at 50% 50%)'},{clipPath:'circle(0% at 50% 50%)'}];
 const animation=fill.animate(frames,{duration:checked?300:220,easing:'ease-out',fill:'forwards'});
 mark.animate(checked?[{opacity:0},{opacity:0,offset:.45},{opacity:1}]:[{opacity:1},{opacity:0}],{duration:checked?300:180,fill:'forwards'});
 let surface=target.parentElement,background='#fff';
 while(surface){const paint=getComputedStyle(surface);if(paint.backgroundColor!=='rgba(0, 0, 0, 0)'&&paint.backgroundColor!=='transparent'){background=paint.backgroundColor;break;}surface=surface.parentElement;}
 const cover=el('span');Object.assign(cover.style,{position:'absolute',inset:'0',background});node.prepend(cover);
 animation.onfinish=animation.oncancel=()=>node.remove();
 if(checked){const ripple=el('span');Object.assign(ripple.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',borderRadius:radius,pointerEvents:'none',boxSizing:'border-box',border:'3px solid #00F8B9',zIndex:'2147483646'});ripple.setAttribute('aria-hidden','true');document.body.append(ripple);const a=ripple.animate([{transform:'scale(1)',opacity:.9},{transform:'scale(1.85)',opacity:0}],{duration:450,easing:'ease-out'});a.onfinish=a.oncancel=()=>ripple.remove();}
},true);
function popupNoteColor(){
 const box=$('cfhNotesEditorBox');
 return (box.classList.contains('cfh-note-live-colors')||box.classList.contains('cfh-note-color-preview-active'))&&box.style.getPropertyValue('--cfh-note-bottom-color').trim()||colors[selectedColor]||'#fff';
}
function editorPanel(which){if(which==='Text'){revealColorSource();updateFormattingToolbar();}for(const name of editorPanels){const panel=$('cfhNotes'+name+'Panel'),trigger=$('cfhNotes'+name+'Button');panel.hidden=name!==which;if(name==='More'){if(name===which&&!panel.open){const shade=popupNoteColor();document.activeElement?.blur();showNoteOptions();panel.style.setProperty('--cfh-note-background',shade);panel.showModal();}else if(name!==which&&panel.open)panel.close();}if(name==='Attachment'){if(name===which&&!panel.open){const shade=popupNoteColor();document.activeElement?.blur();panel.style.setProperty('--cfh-note-background',shade);panel.showModal();}else if(name!==which&&panel.open)panel.close();}trigger.setAttribute('aria-expanded',String(name===which));trigger.setAttribute('aria-controls',panel.id);}}
function closeEditorPanel(){if(!editorPanels.some(name=>!$('cfhNotes'+name+'Panel').hidden))return false;editorPanel();return true;}
function syncEditorViewport(){const viewport=window.visualViewport;if(viewport){$('cfhNotesEditor').style.setProperty('--cfh-note-viewport-height',viewport.height+'px');$('cfhNotesEditor').style.setProperty('--cfh-note-viewport-top',viewport.offsetTop+'px');}syncColorChrome();}
window.visualViewport?.addEventListener('resize',syncEditorViewport);window.visualViewport?.addEventListener('scroll',syncEditorViewport);window.addEventListener('resize',syncEditorViewport);
for(const name of editorPanels)$('cfhNotes'+name+'Button').onclick=()=>editorPanel($('cfhNotes'+name+'Panel').hidden?name:undefined);
$('cfhNotesBack').onclick=close;$('cfhNotesPinButton').onclick=pin;
const attachSheet=$('cfhNotesAttachmentPanel');outsideClose(attachSheet);attachSheet.addEventListener('close',()=>{attachSheet.hidden=true;$('cfhNotesAttachmentButton').setAttribute('aria-expanded','false');});
for(const choice of document.querySelectorAll('[data-note-attach]')){const type=choice.dataset.noteAttach,text=choice.textContent;choice.replaceChildren(svg(type==='recording'?'audio':type),el('span','',text));choice.onclick=()=>{editorPanel();if(type==='drawing')draw();else if(type==='recording')void startRecording();else if(type==='list'){if(draft.kind!=='list')$('cfhNotesChecklistMode').onclick();if(!draft.items?.length)addItem();}else $(type==='camera'?'cfhNotesCameraFile':'cfhNotesImageFile').click();};}
$('cfhNotesCameraFile').onchange=$('cfhNotesImageFile').onchange;
let stopRecordingWave=null;
let audioRecorder=null,audioStream=null,recordToken=0,recordChunks=[],recordBytes=0,recordTimer=null,recordLimitTimer=null,keepRecording=false,recordStarted=0;
function releaseMicrophone(){stopRecordingWave?.();stopRecordingWave=null;clearInterval(recordTimer);clearTimeout(recordLimitTimer);audioStream?.getTracks().forEach(track=>track.stop());audioStream=null;}
async function startRecording(){const token=++recordToken;keepRecording=false;$('cfhNotesRecordingStatus').textContent='Preparing microphone…';$('cfhNotesRecordingSave').disabled=true;showDialog('cfhNotesRecording');try{if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error('Recording is not supported on this device.');const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(token!==recordToken||!$('cfhNotesRecording').open){stream.getTracks().forEach(track=>track.stop());return;}audioStream=stream;recordChunks=[];recordBytes=0;audioRecorder=new MediaRecorder(stream);const recorder=audioRecorder;recorder.ondataavailable=e=>{if(e.data.size){recordChunks.push(e.data);recordBytes+=e.data.size;if(recordBytes>24*1024*1024)stopRecording(true);}};recorder.onstop=async()=>{const save=keepRecording,blob=new Blob(recordChunks,{type:recorder.mimeType||'audio/webm'});releaseMicrophone();audioRecorder=null;if(save&&blob.size&&blob.size<=25*1024*1024){try{await attach(blob,'audio','Recording',Math.max(0,(Date.now()-recordStarted)/1000));}catch{toast('Recording could not be saved. Check device storage.');}}else if(save)toast('Recording was empty or too large.');};recorder.onerror=()=>{stopRecording(false);toast('Recording stopped because of a microphone error.');};recorder.start(1000);stopRecordingWave=startRecordingWave($('cfhNotesRecordingWave'),stream);recordStarted=Date.now();recordTimer=setInterval(()=>{const seconds=Math.floor((Date.now()-recordStarted)/1000);$('cfhNotesRecordingStatus').textContent='Recording · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');},500);recordLimitTimer=setTimeout(()=>{toast('Recording reached the 10-minute limit and was saved.');stopRecording(true);},10*60*1000);$('cfhNotesRecordingStatus').textContent='Recording · 0:00';$('cfhNotesRecordingSave').disabled=false;}catch(error){releaseMicrophone();if(token===recordToken){$('cfhNotesRecordingStatus').textContent=error.name==='NotAllowedError'?'Microphone permission was denied. Allow access and try again.':error.message;$('cfhNotesRecordingSave').disabled=true;}}}
function stopRecording(save){keepRecording=save;if(audioRecorder?.state==='recording')audioRecorder.stop();else releaseMicrophone();$('cfhNotesRecording').close();}
$('cfhNotesRecordingSave').onclick=()=>stopRecording(true);$('cfhNotesRecordingCancel').onclick=()=>stopRecording(false);$('cfhNotesRecording').addEventListener('close',()=>{recordToken++;if(audioRecorder?.state==='recording'){keepRecording=false;audioRecorder.stop();}releaseMicrophone();unlock();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&audioRecorder?.state==='recording')stopRecording(true);});

Object.assign(window,{cfhNotesMenu:menus,cfhNotesFilter:filterNotes,cfhNotesToggleLayout:()=>{view=view==='grid'?'list':'grid';prefs();render();},cfhNotesSetSort:value=>{if(['custom','updated','created'].includes(value)){sort=value;prefs();menus();render();if(value==='custom')toast('Hold and drag notes to rearrange.');}},cfhNotesRender:render,cfhNotesOpen:open,cfhNotesClose:close,cfhNotesTogglePin:pin,cfhNotesSetColor:color,cfhNotesDelete:()=>stateAction(draft?.deletedAt?'permanent':'delete'),cfhNotesCreateMenu:createMenu});
render();

document.addEventListener('visibilitychange',()=>{if(document.hidden&&draft){clearTimeout(saveTimer);saveDraft();}});window.addEventListener('pagehide',()=>{if(draft)saveDraft();});

// Each note keeps its own undo and redo stacks while the app stays open.
const noteHistory=createNoteHistory();let restoringUndo=false;
function undoValue(){const value=structuredClone(draft);delete value.updatedAt;delete value.createdAt;delete value.passwordLock;delete value.showDateTime;delete value.numberFirst;delete value.permanentSpace;delete value.matchFirstName;delete value.showRightTotal;delete value.showColorTags;delete value.multiColorBackground;delete value.lockPinnedPositions;delete value.lockPinnedText;return JSON.stringify(value);}
function updateUndoButtons(){undoButton.disabled=!noteHistory.canUndo();redoButton.disabled=!noteHistory.canRedo();}
function recordUndo(){if(!draft||restoringUndo)return;noteHistory.record(undoValue());updateUndoButtons();}
function restoreUndo(direction){
 if(!draft||!saveDraft())return;
 const value=noteHistory.move(direction);if(value===null)return;restoringUndo=true;
 try{const security=draft.passwordLock,next={...JSON.parse(value),createdAt:draft.createdAt,lockPinnedPositions:draft.lockPinnedPositions,lockPinnedText:draft.lockPinnedText,multiColorBackground:draft.multiColorBackground,showDateTime:draft.showDateTime,numberFirst:draft.numberFirst,permanentSpace:draft.permanentSpace,matchFirstName:draft.matchFirstName,showRightTotal:draft.showRightTotal,showColorTags:draft.showColorTags};if(!pinEditAllowed(draft,next)){noteHistory.move(direction==='undo'?'redo':'undo');toast('Pinned line is protected.');return;}draft=next;if(security)draft.passwordLock=security;else delete draft.passwordLock;selectedColor=draft.color||'white';
 $('cfhNotesTitle').value=draft.title||'';$('cfhNotesBody').value=draft.body||'';$('cfhNotesBodyAfter').value=draft.bodyAfter||'';
 $('cfhNotesLabel').value=draft.labelId||'';$('cfhNotesReminder').value=draft.reminder||'';
 paint();paintPin();renderChecklist();renderAttachments();saveDraft();
 }finally{restoringUndo=false;updateUndoButtons();}
}
function footerIcon(label,path,action){const control=button('',action,'cfh-note-icon-button');control.setAttribute('aria-label',label);control.title=label;const icon=svg('camera');icon.firstChild.setAttribute('d',path);control.append(icon);control.addEventListener('pointerdown',event=>event.preventDefault());return control;}
const undoButton=footerIcon('Undo','M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12',()=>restoreUndo('undo'));
const redoButton=footerIcon('Redo','m15 5 5 5-5 5M20 10H10a6 6 0 0 0 0 12',()=>restoreUndo('redo'));
undoButton.id='cfhNotesUndoButton';$('cfhNotesMoreButton').before(undoButton,redoButton);updateUndoButtons();
const captureButton=footerIcon('Save whole note as image',paths.camera,async()=>{
 if(!draft||captureButton.disabled||!saveDraft())return;
 document.activeElement?.blur();editorPanel();captureButton.disabled=true;captureButton.setAttribute('aria-busy','true');toast('Creating note image…');
 const note=structuredClone(draft),name=(note.title||'Note').replace(/[^a-zA-Z0-9 _-]/g,'').trim().slice(0,70)||'Note';
 try{const blob=await createNoteImage(note,colors[note.color]||'#fff',loadMedia,colors);
 if(window.cfhSaveNoteImage){const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});const result=await window.cfhSaveNoteImage({content:base64,fileName:name+'.png'});if(result.saved)toast('Saved to Pictures / Cashflow Hub.');}
 else{const file=new File([blob],name+'.png',{type:'image/png'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});}else{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);toast('Note image downloaded.');}}
 }catch(error){if(error?.name!=='AbortError')toast('Could not create note image. '+(error?.message||'Try again.'));}finally{captureButton.disabled=false;captureButton.removeAttribute('aria-busy');}
});
$('cfhNotesTextButton').after(captureButton);
const footerStyle=el('style');footerStyle.textContent=`
#cfhNotesEditorBox .cfh-note-editor-toolbar{flex-wrap:nowrap}
#cfhNotesEditorBox .cfh-note-editor-toolbar .cfh-note-icon-button{flex:0 0 36px;min-width:36px;width:36px;padding:6px}
#cfhNotesEditorBox .cfh-notes-editor-status{display:block;flex:1;min-width:0;margin:0 2px;text-align:right;font-size:11px;line-height:1.2;overflow-wrap:normal}
#cfhNotesEditorBox #cfhNotesUndoButton{margin-left:0}
#cfhNotesEditorBox .cfh-note-editor-toolbar button:disabled{opacity:.3}
`;document.head.append(footerStyle);

// Note actions use a modal bottom sheet, independent of the formatting footer.
const oldMorePanel=$('cfhNotesMorePanel'),moreFields=el('div');moreFields.hidden=true;
moreFields.append(...oldMorePanel.childNodes);$('cfhNotesEditorBox').append(moreFields);
let optionsBackAction=showNoteOptions;
const noteOptions=el('dialog','cfh-note-options');noteOptions.id='cfhNotesMorePanel';noteOptions.hidden=true;noteOptions.setAttribute('aria-label','Note options');oldMorePanel.replaceWith(noteOptions);const noteOptionsHome=noteOptions.parentNode;
const noteOptionsDismissal=createSheetDismissal(noteOptions);
function fitNotePopup(dialog){
 let height=0,frame=0,animation=null;
 const measure=()=>{
  frame=0;
  if(!dialog.open||dialog.hidden){height=0;animation?.cancel();animation=null;return;}
  animation?.cancel();animation=null;
  const next=dialog.getBoundingClientRect().height;
  if(height&&next&&Math.abs(next-height)>2&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&dialog.animate){
   animation=dialog.animate([{height:height+'px'},{height:next+'px'}],{duration:180,easing:'ease-out'});
   animation.onfinish=()=>{animation=null;};
  }
  height=next;
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
 const observer=new MutationObserver(schedule);
 observer.observe(dialog,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['open','hidden']});
 dialog.addEventListener('close',()=>{height=0;animation?.cancel();animation=null;});
}
for(const dialog of [noteOptions,$('cfhNotesUtility'),$('cfhNotesAttachmentPanel'),$('cfhNotesCreateMenu'),$('cfhNotesSortMenu')])fitNotePopup(dialog);

outsideClose(noteOptions,()=>noteOptions.dataset.reminderPage==='true'?noteOptionsDismissal.dismiss():noteOptions.close());
noteOptions.addEventListener('cancel',event=>{if(noteOptions.dataset.reminderPage==='true'){event.preventDefault();noteOptionsDismissal.dismiss();}});
noteOptions.addEventListener('close',()=>{noteOptions.hidden=true;$('cfhNotesMoreButton').setAttribute('aria-expanded','false');});
Object.assign(paths,{lock:'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM15 15l6 6',copy:'M8 3h13v15H8ZM3 7v15h13',share:'M18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 10l7-4M8 14l7 4'});
function optionsPage(title,main=false,backAction=showNoteOptions,background=selectedColor){
 noteOptions.style.removeProperty('height');delete noteOptions.dataset.securityPage;
 noteOptionsDismissal.cancel();noteOptions.dataset.reminderPage=String(title==='Reminder');
 optionsBackAction=backAction;
 const parent=$('cfhNotesEditor').hidden?document.body:noteOptionsHome;if(noteOptions.parentNode!==parent)parent.append(noteOptions);
 noteOptions.setAttribute('aria-label',title);
 noteOptions.dataset.labelsPage=String(title==='Labels');
 noteOptions.dataset.backToMenu=String(['Reminder','Labels','Delete this note?','Delete selected notes?','Delete permanently?','Delete this label?'].includes(title));
 noteOptions.style.setProperty('--cfh-note-background',$('cfhNotesEditor').hidden?(colors[background]||'#fff'):(noteOptions.open?noteOptions.style.getPropertyValue('--cfh-note-background')||popupNoteColor():popupNoteColor()));noteOptions.replaceChildren();
 const head=el('div','cfh-note-options-head');
 if(!main&&!['Reminder','Labels'].includes(title)){const back=button('‹',backAction);back.setAttribute('aria-label','Back to note options');head.append(back);}
 head.append(el('h2','',title));noteOptions.append(head);
 const body=el('div','cfh-note-options-body');noteOptions.append(body);return body;
}
function optionsRow(body,label,icon,action){const row=button('',action,'cfh-note-options-row');row.append(svg(icon),el('span','',label));body.append(row);return row;}
function showNoteOptions(){
 if(!draft)return;if(!saveDraft())return;
 const date=new Date(draft.updatedAt||draft.createdAt||NaN);
 const edited=Number.isFinite(date.getTime())?'Edited '+new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(date):'Edited date unavailable';
 const body=optionsPage(edited,true);
 const reminderRow=optionsRow(body,'Reminder',draft.reminder?'reminderSet':'reminders',showNoteReminder);reminderRow.setAttribute('aria-description',draft.reminder?'Reminder set':'No reminder');
 optionsRow(body,'Find in note','search',showFindInNote);
 optionsRow(body,'Make a copy','copy',duplicateOpenNote);
 optionsRow(body,'Send','share',showSendNote);
 optionsRow(body,'Labels','label',showNoteLabels);
 if(activeId)optionsRow(body,draft.deletedAt?'Delete permanently':'Delete','deleted',()=>stateAction(draft.deletedAt?'permanent':'delete'));
 if(draft.deletedAt)optionsRow(body,'Restore','unarchive',()=>stateAction('restore'));
 if(draft.kind!=='list'){
  optionsRow(body,'Insert checklist item','check',insertInlineChecks);
  const mode=$('cfhNotesChecklistMode');
  optionsRow(body,canRestoreChecklist(draft)?'Restore checklist':'Convert to checklist','list',()=>{editorPanel();mode.onclick();});
 }
 optionsRow(body,'Settings','settings',showNoteSettings);
}
function makeInlineCheck(part={}){
 const row=el('span','cfh-note-inline-check');row.dataset.noteInlineCheck='';row.contentEditable='false';
 const check=el('input'),text=el('input');
 check.type='checkbox';check.checked=!!part.checked;check.setAttribute('aria-label','Mark item complete');
 text.type='text';text.value=part.text||'';text.setAttribute('aria-label','Checklist item');
 check.disabled=!!draft?.deletedAt;text.readOnly=check.disabled||!!(draft?.lockPinnedText&&hasPinTag(part.text));
 check.onchange=()=>scheduleSave();
 text.oninput=()=>scheduleSave();
 text.onkeydown=event=>{
  if((event.key!=='Enter'&&(event.key!=='Backspace'||text.value))||event.isComposing||text.readOnly)return;
  event.preventDefault();
  if(!text.value.trim()){
   const range=document.createRange();range.setStartBefore(row);range.collapse(true);
   row.remove();focusNoteRange(range);scheduleSave();return;
  }
  const next=makeInlineCheck();row.after(next);next.querySelector('input[type=text]').focus();scheduleSave();
 };
 row.append(check,text);return row;
}
function focusNoteRange(range){
 formatBody.focus({preventScroll:true});
 const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
}
function noteOptionsRange(){
 return savedFormatRange&&formatBody.contains(savedFormatRange.commonAncestorContainer)?savedFormatRange.cloneRange():null;
}
function insertInlineChecks(){
 revealColorSource();const range=noteOptionsRange();
 if(range?.collapsed&&range.startContainer.nodeType===Node.TEXT_NODE){
  const node=range.startContainer,position=range.startOffset;
  const start=node.data.lastIndexOf('\n',position-1)+1,end=node.data.indexOf('\n',position);
  if(node.data.slice(start,end<0?node.length:end).replace(/\u200b/g,'').trim()){
   range.setStart(node,start);range.setEnd(node,end<0?node.length:end);
  }
 }
 if(range&&!range.collapsed&&[...formatBody.querySelectorAll('[data-audio-id],[data-note-inline-check]')].some(node=>range.intersectsNode(node))){
  toast('Select text only.');return;
 }
 editorPanel();
 if(!range){noteFlow.focusEnd();return insertInlineAt(window.getSelection().getRangeAt(0));}
 insertInlineAt(range);
}
function insertInlineAt(range){
 const lines=range.collapsed?['']:range.toString().split('\n').filter(line=>line.trim());
 const rows=(lines.length?lines:['']).map(text=>makeInlineCheck({text}));
 range.deleteContents();
 const fragment=document.createDocumentFragment();fragment.append(...rows,document.createTextNode('​'));
 range.insertNode(fragment);
 rows[0].querySelector('input[type=text]').focus();scheduleSave();
}
function showNoteSettings(){
 const body=optionsPage('Settings');
 const group=label=>{const section=el('div','cfh-note-settings-group');section.append(el('h3','cfh-note-settings-label',label));body.append(section);return section;};
 const toggle=(host,key,label,icon,after,defaultOn=false)=>{
  const enabled=()=>defaultOn?draft[key]!==false:draft[key]===true;
  const row=optionsRow(host,label,icon,()=>{if(!saveDraft())return;draft[key]=!enabled();row.setAttribute('aria-checked',String(enabled()));row.blur();after?.();renderChecklist();if(key==='multiColorBackground'){updateColorPreview();requestAnimationFrame(()=>{if(noteOptions.open)noteOptions.style.setProperty('--cfh-note-background',popupNoteColor());});}if(key.startsWith('lockPinned'))renderAttachments();saveDraft();});
  row.setAttribute('role','switch');row.setAttribute('aria-checked',String(enabled()));return row;
 };
 if(draft.kind==='list'){
  const input=group('Input');
  toggle(input,'numberFirst','Number First','keyboard',null,true);
  toggle(input,'permanentSpace','Permanent blank space [Space]','listPlus');
 }
 const totals=group('Totals');
 if(draft.kind==='list')toggle(totals,'matchFirstName','Match First Name','person');
 toggle(totals,'showRightTotal','Show totals on the right','calculator',()=>{window.getSelection()?.removeAllRanges();savedFormatRange=null;});
 const display=group('Display');
 if(draft.kind==='list')toggle(display,'showDateTime','Show date and time','clock');
 toggle(display,'multiColorBackground','Multi-color background','palette');
 const protection=group('Protection');
 toggle(protection,'lockPinnedPositions','Lock pinned positions','pin',()=>{if(draft.lockPinnedPositions)for(const item of draft.items||[])if(isPinnedRow(item))item.pinInCompleted=!!item.checked;});
 toggle(protection,'lockPinnedText','Lock pinned text','textLock');
 optionsRow(protection,draft.passwordLock?'Remove note password':'Set note password','lock',()=>showPasswordSettings(body));
}
async function notePasswordHash(password,salt){
 const encoder=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:600000},key,256);
 return Array.from(new Uint8Array(bits),byte=>byte.toString(16).padStart(2,'0')).join('');
}

// Legacy shared locks remain readable; new or changed locks always store a per-note salt and hash.
const sharedSecurity=()=>notesSync.pref('noteSecurity');
function currentCredential(note){return note.passwordLock?.hash===sharedLockMarker?sharedSecurity():note.passwordLock;}
function lockoutKey(note){return KEY+':lockout:'+String(notesOwner||'local')+':'+(note.passwordLock?.hash===sharedLockMarker?'shared':note.id);}
function attempts(note){try{return JSON.parse(localStorage.getItem(lockoutKey(note)))||{};}catch{return {};}}
function setAttempts(note,value){localStorage.setItem(lockoutKey(note),JSON.stringify(value));}
async function verifyCredential(note,value){
 const a=attempts(note);if(a.until>Date.now())throw Error('Too many attempts. Try again in '+Math.ceil((a.until-Date.now())/60000)+' minute(s).');
 const credential=currentCredential(note);if(!credential?.salt||!credential?.hash)throw Error('Security settings unavailable. Sync your account or use recovery.');
 if(await notePasswordHash(value,credential.salt)===credential.hash){if(currentCredential(note)?.hash!==credential.hash)throw Error('Security changed. Try again.');setAttempts(note,{});return true;}
 const count=(a.until?0:a.count||0)+1;setAttempts(note,count>=5?{until:Date.now()+300000,count:0}:{count});
 if(count>=5)throw Error('Five incorrect attempts. Locked for 5 minutes.');return false;
}
function credentialField(type,label,{automatic=false,onComplete=()=>{}}={}){
 if(type!=='pattern'){const input=el('input');input.type='password';input.required=true;input.autocomplete='off';input.setAttribute('aria-label',label);if(type==='pin'){input.inputMode='numeric';input.maxLength=6;input.pattern='[0-9]{6}';input.oninput=()=>{input.value=input.value.replace(/\D/g,'').slice(0,6);if(automatic&&input.value.length===6)onComplete(input.value);};}return {node:input,value:()=>input.value,clear:()=>{input.value='';},busy:v=>input.disabled=v};}
 const wrap=el('div','cfh-pattern-wrap'),grid=el('div','cfh-pattern-grid'),status=el('p','cfh-pattern-status','Connect at least 4 dots'),nodes=[],sequence=[];
 const trace=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS(trace.namespaceURI,'polyline');trace.setAttribute('viewBox','0 0 300 300');trace.setAttribute('aria-hidden','true');trace.classList.add('cfh-pattern-trace');line.setAttribute('fill','none');line.setAttribute('stroke','#00a887');line.setAttribute('stroke-width','5');line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');trace.append(line);grid.append(trace);
 let dragging=false,blocked=false,patternError='';status.setAttribute('role','status');
 const update=()=>{nodes.forEach((b,i)=>b.classList.toggle('is-selected',sequence.includes(i+1)));status.textContent=patternError||(sequence.length?sequence.length+' dots selected':'Connect at least 4 dots');status.classList.toggle('is-error',!!patternError);line.setAttribute('points',sequence.map(n=>[50+100*((n-1)%3),50+100*Math.floor((n-1)/3)].join(',')).join(' '));};
 const add=n=>{if(sequence.includes(n))return;patternError='';const prev=sequence.at(-1);if(prev){const a=[(prev-1)%3,Math.floor((prev-1)/3)],b=[(n-1)%3,Math.floor((n-1)/3)];const dx=b[0]-a[0],dy=b[1]-a[1];if(dx%2===0&&dy%2===0){const middle=(a[1]+dy/2)*3+a[0]+dx/2+1;if(!sequence.includes(middle))sequence.push(middle);}}sequence.push(n);update();};
 for(let n=1;n<=9;n++){const b=button('',()=>{if(!dragging&&!blocked)add(n);},'cfh-pattern-dot');b.dataset.dot=String(n);b.setAttribute('aria-label',label+' dot '+n);nodes.push(b);grid.append(b);}
 const track=e=>{const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-dot]');if(hit&&grid.contains(hit))add(Number(hit.dataset.dot));};
 grid.onpointerdown=e=>{if(e.button!==0||blocked)return;dragging=true;patternError='';sequence.length=0;update();grid.setPointerCapture(e.pointerId);track(e);e.preventDefault();};
 grid.onpointermove=e=>{if(dragging)track(e);};grid.onpointerup=e=>{if(!dragging)return;track(e);dragging=false;if(automatic&&sequence.length)onComplete(sequence.join(''));};grid.onpointercancel=()=>{dragging=false;sequence.length=0;update();};
 wrap.append(grid,status);if(!automatic)wrap.append(button('Clear pattern',()=>{sequence.length=0;update();}));
 return {node:wrap,value:()=>sequence.join(''),clear:()=>{sequence.length=0;update();},busy:v=>{blocked=v;},showError:message=>{patternError=message;update();}};
}
function securityTitle(body,title){
 const dialog=body.closest('dialog');if(dialog===noteOptions){const back=dialog.querySelector('.cfh-note-options-head button');if(back)back.onclick=showNoteSettings;const heading=dialog.querySelector('h2');if(heading)heading.textContent=title;dialog.setAttribute('aria-label',title);dialog.dataset.securityPage='true';}
 else $('cfhNotesUtilityTitle').textContent=title;
}
const credentialName=type=>type==='pin'?'PIN':type==='pattern'?'pattern':'password';
function credentialForm(body,type,label,submit){
 const form=el('form','cfh-security-form'),error=el('p','cfh-note-options-error');error.setAttribute('role','status');let busy=false;
 const valid=()=>form.isConnected&&body.contains(form)&&body.closest('dialog')?.open;
 async function attempt(value){
  if(busy||!valid())return;busy=true;field.busy(true);error.textContent='';
  try{if(type==='pin'&&!/^\d{6}$/.test(value)||type==='pattern'&&value.length<4||!value)throw Error(type==='pattern'?'Connect at least 4 dots.':'Enter a valid '+credentialName(type)+'.');
   if(!await submit(value,valid))throw Error('Incorrect '+credentialName(type)+'.');
  }catch(err){if(valid()){if(type==='pattern')field.showError(err.message||'Could not verify credential.');else error.textContent=err.message||'Could not verify credential.';field.node.classList.add('cfh-credential-wrong');await new Promise(r=>setTimeout(r,420));field.clear();field.node.classList.remove('cfh-credential-wrong');}}
  finally{busy=false;field.busy(false);if(valid()&&type!=='pattern')field.node.focus();}
 }
 const field=credentialField(type,label,{automatic:type!=='password',onComplete:attempt});
 form.append(field.node,error);form.onsubmit=e=>{e.preventDefault();void attempt(field.value());};
 if(type==='password'){const action=el('button','cfh-note-options-primary','Continue');action.type='submit';form.append(action);}
 body.append(form);if(type!=='pattern')field.node.focus();
}
function chooseCredential(body,done,title='Set note protection'){
 securityTitle(body,title);
 body.replaceChildren(el('p','cfh-note-options-hint','Choose a lock for this note. This is an in-app lock, not encryption.'));
 for(const type of ['pin','pattern'])body.append(button(type==='pin'?'6-digit PIN':'Pattern',()=>{
  securityTitle(body,'Set '+credentialName(type));body.replaceChildren(el('p','cfh-note-options-hint',type==='pin'?'Enter a six-digit PIN.':'Draw your pattern.'));
  credentialForm(body,type,'New '+credentialName(type),async (value,valid)=>{if(!valid())return false;
   securityTitle(body,'Confirm '+credentialName(type));body.replaceChildren(el('p','cfh-note-options-hint','Enter the same '+credentialName(type)+' again.'));
   credentialForm(body,type,'Confirm '+credentialName(type),async (repeat,valid)=>{
    if(value!==repeat)throw Error(type==='pattern'?"Patterns don't match. Try again.":"PINs don't match. Try again.");
    const salt=uid(),hash=await notePasswordHash(value,salt);if(!valid())throw Error('Security setup was closed.');
    await done({type,salt,hash},valid);return true;
   });return true;
  });
 }));
}
function openVerifiedNote(note){$('cfhNotesUtility').close();open(note.id,'text',unlockPermit);}
// Recovery challenges use Supabase Auth, not locally generated or stored secrets.
function recoveryContext(body){
 const owner=notesOwner,client=notesClient,dialog=body.closest('dialog');
 const active=()=>!!owner&&!!client&&navigator.onLine&&body.isConnected&&dialog?.open&&notesOwner===owner&&notesClient===client;
 async function user(){if(!active())throw Error('Connect to the internet and sign in first.');const {data,error}=await client.auth.getUser();if(error||data.user?.id!==owner||!active())throw Error('Could not verify your signed-in account.');return data.user;}
 async function factors(){await user();const {data,error}=await client.auth.mfa.listFactors();if(error)throw error;if(!active())throw Error('Recovery closed.');return (data.totp||[]).filter(f=>f.status==='verified');}
 return {owner,client,active,user,factors};
}
function recoveryCodeField(body,label,verify,extra=[]){
 const field=el('input','cfh-recovery-code');field.type='text';field.inputMode='numeric';field.maxLength=6;field.autocomplete='one-time-code';field.placeholder='000000';field.setAttribute('aria-label',label);
 const error=el('p','cfh-note-options-error');error.setAttribute('role','status');let busy=false;
 field.oninput=async()=>{field.value=field.value.replace(/\D/g,'').slice(0,6);if(busy||field.value.length!==6)return;busy=true;field.disabled=true;for(const control of extra)control.disabled=true;error.textContent='';
  try{await verify(field.value,()=>body.contains(field)&&body.closest('dialog')?.open);}
  catch(e){if(body.contains(field)){error.textContent=e.message||'Verification failed.';field.value='';}}
  finally{busy=false;field.disabled=false;for(const control of extra)control.disabled=false;}
 };
 const controls=el('div','cfh-recovery-controls');controls.append(field,error,...extra);body.append(controls);field.focus();
}
function emailRecoveryChallenge(body,ctx,done){
 securityTitle(body,'Email verification');
 const send=button('Send verification code',request),error=el('p','cfh-note-options-error');error.setAttribute('role','status');
 body.replaceChildren(el('p','cfh-note-options-hint','Verify your registered account email.'),send,error);
 let nextSend=0;
 async function request(){
  if(Date.now()<nextSend){error.textContent='Wait a minute before requesting another code.';return;}send.disabled=true;error.textContent='';
  try{const user=await ctx.user();if(!user.email)throw Error('No registered email.');const email=user.email;
   const {error:sendError}=await ctx.client.auth.signInWithOtp({email,options:{shouldCreateUser:false}});if(sendError)throw sendError;if(!ctx.active()||!body.contains(send))return;nextSend=Date.now()+60000;
   body.replaceChildren(el('p','cfh-note-options-hint','Enter the six-digit code sent to your registered email.'));
   const resend=button('Resend code',()=>{if(Date.now()<nextSend){toast('Wait a minute before requesting another code.');return;}body.replaceChildren(send,error);void request();});
   recoveryCodeField(body,'Email verification code',async(code,valid)=>{const {data,error:otpError}=await ctx.client.auth.verifyOtp({email,token:code,type:'email'});if(otpError||data.user?.id!==ctx.owner)throw Error('Incorrect or expired code.');if(!valid()||!ctx.active())throw Error('Recovery closed.');await ctx.user();if(valid()&&ctx.active())await done();},[resend]);
  }catch(e){if(ctx.active()&&body.contains(send))error.textContent=e.message||'Could not send code.';}finally{send.disabled=false;}
 }
}
async function verifyTotp(ctx,factorId,code){
 await ctx.user();const {data:challenge,error:challengeError}=await ctx.client.auth.mfa.challenge({factorId});if(challengeError)throw challengeError;
 const {error}=await ctx.client.auth.mfa.verify({factorId,challengeId:challenge.id,code});if(error)throw Error('Incorrect or expired authenticator code.');
 await ctx.user();
}
function authenticatorChallenge(body,ctx,factors,done){
 securityTitle(body,'Authenticator verification');body.replaceChildren(el('p','cfh-note-options-hint','Enter the current six-digit code from Authy or your authenticator.'));
 let factorId=factors[0]?.id;
 if(factors.length>1){const select=el('select');select.setAttribute('aria-label','Authenticator');for(const [i,f] of factors.entries())select.append(new Option(f.friendly_name||'Authenticator '+(i+1),f.id));select.onchange=()=>factorId=select.value;body.append(select);}
 recoveryCodeField(body,'Authenticator code',async(code,valid)=>{await verifyTotp(ctx,factorId,code);if(!valid()||!ctx.active())throw Error('Recovery closed.');await done();});
}
async function showAuthenticatorSetup(){
 const body=utility('Authenticator setup'),ctx=recoveryContext(body),error=el('p','cfh-note-options-error');error.setAttribute('role','status');
 body.append(el('p','','Checking authenticator setup…'));
 try{
  const factors=await ctx.factors();if(!ctx.active())return;body.replaceChildren();
  if(factors.length){body.append(el('p','','Authenticator is enabled for this account.'),button('Test authenticator',()=>authenticatorChallenge(body,ctx,factors,()=>{if(ctx.active())body.replaceChildren(el('p','','Authenticator verified successfully.'));})),button('Back to Notes settings',settings));return;}
  body.append(el('p','','Set up Authy once to recover protected notes. You can scan a QR code or enter a setup key manually.'),button('Set up authenticator',()=>emailRecoveryChallenge(body,ctx,async()=>{
   if(!ctx.active())return;const existing=await ctx.factors();if(existing.length){authenticatorChallenge(body,ctx,existing,()=>{if(ctx.active())body.replaceChildren(el('p','','Authenticator verified successfully.'));});return;}
   body.replaceChildren(el('p','','Preparing authenticator…'));const marker=body.firstChild;
   const {data,error:enrollError}=await ctx.client.auth.mfa.enroll({factorType:'totp',friendlyName:'Cashflow Hub Notes '+new Date().toISOString(),issuer:'Cashflow Hub'});
   if(enrollError){if(ctx.active()&&body.contains(marker))body.replaceChildren(el('p','cfh-note-options-error',enrollError.message),button('Back',showAuthenticatorSetup));return;}
   if(!ctx.active()||!body.contains(marker))return;
   securityTitle(body,'Scan QR code');body.replaceChildren(el('p','','Scan this QR code in Twilio Authy Authenticator.'));
   const image=el('img','cfh-authenticator-qr');image.alt='Authenticator setup QR code';image.src=data.totp.qr_code;body.append(image);
   const manual=el('details','cfh-authenticator-manual'),summary=el('summary','','Enter setup key manually'),key=el('code','cfh-authenticator-key',data.totp.secret);manual.append(summary,key);body.append(manual);
   const cancel=button('Cancel setup',async()=>{cancel.disabled=true;try{await ctx.user();const result=await ctx.client.auth.mfa.unenroll({factorId:data.id});if(result.error)throw result.error;if(ctx.active())showAuthenticatorSetup();}catch(e){toast(e.message||'Could not cancel setup.');cancel.disabled=false;}});
   recoveryCodeField(body,'Authenticator confirmation code',async(code,valid)=>{await verifyTotp(ctx,data.id,code);if(!valid()||!ctx.active())return;body.replaceChildren(el('p','','Authenticator successfully enabled.'),button('Back to Notes settings',settings));},[cancel]);
  })));
 }catch(e){if(ctx.active()||body.closest('dialog')?.open)body.replaceChildren(el('p','cfh-note-options-error',e.message||'Authenticator setup unavailable.'),button('Back to Notes settings',settings));}
}
async function recoverNote(note,body,done){
 securityTitle(body,'Recover note');
 const ctx=recoveryContext(body),original=JSON.stringify(note.passwordLock);
 body.replaceChildren(el('p','','Checking recovery methods…'));const marker=body.firstChild;
 const alive=()=>ctx.active()&&body.contains(marker);
 const reset=()=>{
  if(!ctx.active())throw Error('Recovery closed.');
  const verifiedAt=Date.now();
  chooseCredential(body,async (credential,valid)=>{if(!valid()||!ctx.active()||Date.now()-verifiedAt>300000)throw Error('Recovery expired. Start again.');const latest=read().find(n=>n.id===note.id);if(!latest||JSON.stringify(latest.passwordLock)!==original)throw Error('Note protection changed. Start recovery again.');await done(credential,valid);setAttempts(note,{});},'Reset note protection');
 };
 try{
  const factors=await ctx.factors();if(!alive())return;
  body.replaceChildren(el('p','cfh-note-options-hint','Choose a recovery method. Only this note will be reset.'));
  if(factors.length)body.append(button('Authenticator app',()=>authenticatorChallenge(body,ctx,factors,reset)));
  body.append(button(factors.length?'Email verification + authenticator':'Email verification',()=>emailRecoveryChallenge(body,ctx,async()=>{
   const current=await ctx.factors();if(!ctx.active())return;
   if(current.length)authenticatorChallenge(body,ctx,current,reset);
   else if(factors.length)throw Error('Authenticator configuration changed. Start recovery again.');
   else reset();
  })));
 }catch(e){if(body.contains(marker))body.replaceChildren(el('p','cfh-note-options-error',e.message||'Recovery unavailable.'));}
}
function unlockNote(note){
 const body=utility('Unlock note'),credential=currentCredential(note),type=credential?.type||'password';
 const dialog=$('cfhNotesUtility');dialog.classList.add('cfh-note-unlock');$('cfhNotesUtilityClose').hidden=true;
 const form=el('form'),error=el('p','cfh-note-options-error');error.setAttribute('role','status');
 let busy=false;const valid=()=>dialog.open&&form.isConnected&&body.contains(form);
 async function attempt(value){
  if(busy||!valid())return;
  busy=true;field.busy(true);error.textContent='';
  try{
   if(type==='pattern'&&value.length<4)throw Error('Connect at least 4 dots.');
   if(!await verifyCredential(note,value))throw Error('Incorrect '+type+'.');
   if(valid()){
    if(note.passwordLock?.hash===sharedLockMarker){const credential=currentCredential(note),items=read(),target=items.find(n=>n.id===note.id);if(!credential?.hash||!target||target.passwordLock?.hash!==sharedLockMarker)throw Error('Note protection changed. Try again.');target.passwordLock={...credential};target.updatedAt=Date.now();if(!write(items))throw Error('Could not save note protection.');openVerifiedNote(target);}
    else openVerifiedNote(note);
   }
  }catch(err){
   if(valid()){if(type==='pattern')field.showError(err.message||'Could not unlock note.');else error.textContent=err.message||'Could not unlock note.';field.node.classList.add('cfh-credential-wrong');await new Promise(resolve=>setTimeout(resolve,420));field.clear();field.node.classList.remove('cfh-credential-wrong');}
  }finally{busy=false;field.busy(false);if(valid()&&type!=='pattern')field.node.focus();}
 }
 const field=credentialField(type,type==='pin'?'6-digit PIN':type==='pattern'?'Pattern':'Password',{automatic:type!=='password',onComplete:attempt});
 form.append(field.node,error);
 form.onsubmit=e=>{e.preventDefault();if(type==='password'||type==='pin'&&field.value().length===6||type==='pattern'&&field.value().length>=4)void attempt(field.value());};
 if(type==='password'){const submit=el('button','cfh-note-options-primary','Unlock');submit.type='submit';form.append(submit);}
 body.append(form);
 const recovery=type==='pin'?'Forgot PIN?':type==='pattern'?'Forgot pattern?':'Forgot password?';
 body.append(button(recovery,()=>recoverNote(note,body,async (credential,valid)=>{
  if(!valid()||!dialog.open)throw Error('Recovery closed.');
  const items=read(),target=items.find(n=>n.id===note.id);if(!target)throw Error('Note unavailable.');
  target.passwordLock=credential;target.updatedAt=Date.now();if(!write(items))throw Error('Could not save recovered lock.');
  openVerifiedNote(target);
 })));
 if(type!=='pattern')field.node.focus();
}
function showPasswordSettings(body){
 const note=draft,lock=note.passwordLock;
 const valid=()=>draft===note&&noteOptions.open&&body.isConnected&&JSON.stringify(note.passwordLock)===JSON.stringify(lock);
 const finish=(credential,fieldValid)=>{if(!valid()||!fieldValid())throw Error('Security settings changed or closed.');note.passwordLock=credential;if(!saveDraft()){if(lock)note.passwordLock=lock;else delete note.passwordLock;throw Error('Could not save note lock.');}showNoteSettings();};
 if(!lock){chooseCredential(body,finish);return;}
 const type=currentCredential(note)?.type||'password',name=credentialName(type);
 securityTitle(body,'Note protection');
 body.replaceChildren();
 optionsRow(body,'Remove protection','lock',()=>{
  securityTitle(body,'Remove protection');body.replaceChildren(el('p','cfh-note-options-hint','Enter your current '+name+'.'));
  credentialForm(body,type,'Current '+name,async(value,fieldValid)=>{if(!await verifyCredential(note,value))return false;if(!valid()||!fieldValid())throw Error('Security settings closed.');delete note.passwordLock;if(!saveDraft()){note.passwordLock=lock;throw Error('Could not save.');}showNoteSettings();return true;});
 });
 optionsRow(body,'Change PIN or pattern','settings',()=>{
  securityTitle(body,'Verify current '+name);body.replaceChildren();
  credentialForm(body,type,'Current '+name,async(value,fieldValid)=>{if(!await verifyCredential(note,value))return false;if(!valid()||!fieldValid())throw Error('Security settings closed.');chooseCredential(body,finish,'Change protection');return true;});
 });
 optionsRow(body,'Forgot '+name+'?','help',()=>recoverNote(note,body,finish));
}
function reminderFields(body,{value,hasReminder=!!value,save}){
 const label=el('label','','Date and time'),field=createReminderDateField(document,value),input=field.input;label.append(field.element);
 body.append(label,el('p','cfh-note-options-hint','Reminder dates appear in the app. Notification delivery for notes is not enabled.'));
 const error=el('p','cfh-note-options-error');error.setAttribute('role','status');body.append(error);
 body.append(button('Save reminder',()=>{if(input.value&&!Number.isFinite(new Date(input.value).getTime())){error.textContent='Choose a valid date and time.';return;}save(input.value);},'cfh-note-options-primary'));
 if(hasReminder)body.append(button('Remove reminder',()=>save('')));
}
function showNoteReminder(){
 reminderFields(optionsPage('Reminder'),{value:$('cfhNotesReminder').value,save:value=>{
  $('cfhNotesReminder').value=value;if(saveDraft()){toast(value?'Reminder saved.':'Reminder removed.');showNoteOptions();}
 }});
}
function showNoteLabels(){
 const body=optionsPage('Labels',false,()=>editorPanel());
 createLabelPicker(body,{
  getLabels:labels,getSelected:()=>$('cfhNotesLabel').value,
  select:id=>{const target=$('cfhNotesLabel'),previous=target.value;target.replaceChildren(new Option('No label',''),...labels().map(l=>new Option(l.name,l.id)));target.value=id;if(saveDraft())return true;target.value=previous;draft.labelId=previous;return false;},
  requestDelete:showDeleteLabel,
  create:name=>{const current=labels(),existing=current.find(l=>l.name.toLocaleLowerCase()===name.toLocaleLowerCase());if(existing)return existing;const label={id:uid(),name};return saveLabels([...current,label])?label:null;}
 });
}
function showDeleteLabel(label){
 const body=optionsPage('Delete this label?'),noteId=draft?.id;
 createDeleteConfirmation(body,{labelName:label.name,cancel:showNoteLabels,remove:()=>{
  if(!draft||draft.id!==noteId||!saveDraft())return;
  const current=labels();if(!current.some(l=>l.id===label.id)){showNoteLabels();return;}
  if(!write(removeLabel(read(),label.id)))return;
  if(draft.labelId===label.id){draft.labelId='';$('cfhNotesLabel').value='';editorSnapshot=JSON.stringify(draft);}
  if(!saveLabels(current.filter(l=>l.id!==label.id)))return;
  const selected=$('cfhNotesLabel').value;$('cfhNotesLabel').replaceChildren(new Option('No label',''),...labels().map(l=>new Option(l.name,l.id)));$('cfhNotesLabel').value=selected;
  if(filter==='label:'+label.id)filter='all';render();showNoteLabels();toast('Label deleted. Notes kept.');
 }});
}
async function duplicateOpenNote(){
 if(!draft||!saveDraft())return;const source=structuredClone(draft),body=optionsPage('Making a copy');body.append(el('p','','Copying note and attachments…'));
 let copy;
 try{copy=await copyNoteData(source,{id:uid,loadMedia,saveMedia:(id,blob)=>mediaOp('readwrite',id,blob),removeMedia:deleteMedia});
  if(!write([...read(),copy])){await Promise.allSettled((copy.attachments||[]).map(m=>deleteMedia(m.id)));showNoteOptions();return;}
  editorPanel();if(draft?.id===source.id)open(copy.id);else render();toast('Note copied.');
 }catch(error){toast(error.message||'Could not copy note.');if(noteOptions.open)showNoteOptions();}
}
function showFindInNote(){revealColorSource();noteFind.open();}
function showSendNote(){
 const body=optionsPage('Send'),text=noteShareText(draft);body.append(el('p','cfh-note-options-hint','Share the title and unchecked note text, including name totals. Images and recordings stay in the note.'));
 const share=button('Share note text',async()=>{share.disabled=true;try{const options={title:draft.title||'Note',text};if(window.cfhShareNote)await window.cfhShareNote(options);else if(navigator.share)await navigator.share(options);else{await copyNoteText(text);toast('Note text copied.');}}catch(error){if(error.name!=='AbortError')toast('Could not share. Try Copy text.');}finally{share.disabled=false;}},'cfh-note-options-primary');
 body.append(share,button('Copy text',async()=>{try{await copyNoteText(text);toast('Note text copied.');}catch{toast('Could not copy. Select the text below to copy it.');const field=el('textarea');field.value=text;field.readOnly=true;field.setAttribute('aria-label','Note text to copy');body.append(field);field.focus();field.select();}}));
}
async function copyNoteText(text){if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text);const field=el('textarea');field.value=text;field.style.cssText='position:fixed;left:-10000px;top:0';document.body.append(field);try{field.select();if(!document.execCommand('copy'))throw Error('Copy unavailable');}finally{field.remove();}}
const noteOptionsStyle=el('style');noteOptionsStyle.textContent=`
#cfhNotesPage .cfh-note-card.is-locked{position:relative}
#cfhNotesPage .cfh-note-card-lock{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:64px;height:64px;fill:none;stroke:#1b1844;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
#cfhNotesEditorBox #cfhNotesPinButton[aria-pressed=true]{background:color-mix(in srgb,var(--cfh-note-pin-color,var(--cfh-note-background,#fff)) 88%,#1b1844)!important;color:#1b1844}
#cfhNotesEditorBox #cfhNotesPinButton[aria-pressed=false]{background:transparent!important;color:#1b1844}
#cfhNotesUtilityClose[hidden]{display:none!important}
#cfhNotesUtility,#cfhNotesAttachmentPanel,#cfhNotesCreateMenu,#cfhNotesSortMenu{height:fit-content;min-height:0;max-height:85dvh;overflow-y:auto}
#cfhNotesUtility.cfh-note-unlock{position:fixed;inset:0;margin:auto;height:fit-content;min-height:0;max-height:85dvh;padding:20px;box-sizing:border-box}
#cfhNotesUtility.cfh-note-unlock h2{margin:0 0 8px}
.cfh-notes-global-settings,.cfh-notes-help-sections{display:grid;gap:8px;min-width:0}
.cfh-notes-global-settings h3{font-size:14px;font-weight:600;margin:12px 0 0;opacity:.7}
.cfh-notes-global-settings h3:first-child{margin-top:0}
#cfhNotesUtilityBody .cfh-notes-settings-row{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;padding:9px 0;margin:0;text-align:left;background:transparent;color:inherit;border:0;border-bottom:1px solid rgba(127,127,127,.2);border-radius:0;font-size:15px;box-sizing:border-box}
.cfh-notes-settings-row svg{width:22px;height:22px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7}
.cfh-notes-settings-row strong,.cfh-notes-settings-email{margin-left:auto;max-width:50%;overflow-wrap:anywhere;text-align:right;font-size:13px}
#cfhNotesUtilityBody .cfh-notes-settings-hint{font-size:13px;opacity:.7;margin:4px 0 0}
.cfh-notes-help-section{border-bottom:1px solid rgba(127,127,127,.22);padding:0 0 4px}
.cfh-notes-help-section summary{cursor:pointer;padding:10px 0;min-height:24px;font-weight:600}
#cfhNotesUtilityBody .cfh-notes-help-section p{font-size:14px;line-height:1.5;margin:0 0 10px}
#cfhNotesUtility.cfh-note-unlock #cfhNotesUtilityBody{display:grid;gap:8px;min-height:0;height:auto;align-content:start}
#cfhNotesUtility.cfh-note-unlock form{gap:6px;min-height:0}
#cfhNotesUtility.cfh-note-unlock .cfh-pattern-grid{width:min(100%,240px);margin:0 auto}
#cfhNotesUtility.cfh-note-unlock p{margin:0}
#cfhNotesUtility.cfh-note-unlock .cfh-note-options-error:empty{display:none}
#cfhNotesUtility.cfh-note-unlock #cfhNotesUtilityBody>button{margin:0;min-height:44px}
.cfh-credential-wrong .cfh-pattern-dot.is-selected::after{background:#d32f2f;box-shadow:0 0 0 7px #d32f2f33}
.cfh-credential-wrong .cfh-pattern-trace polyline{stroke:#d32f2f}
input.cfh-credential-wrong{border-color:#d32f2f!important;color:#d32f2f!important}

.cfh-pattern-grid{position:relative;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:0;aspect-ratio:1;max-width:240px;margin:12px auto;touch-action:none}.cfh-pattern-trace{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.cfh-pattern-grid .cfh-pattern-dot{position:relative;z-index:1}.cfh-pattern-grid .cfh-pattern-dot{display:grid;place-items:center;width:56px;height:56px;margin:auto;border:0;border-radius:50%;background:transparent}.cfh-pattern-dot::after{content:'';width:13px;height:13px;border-radius:50%;background:#1b1844}.cfh-pattern-dot.is-selected::after{background:#00c49a;box-shadow:0 0 0 7px #00c49a33}.cfh-pattern-wrap{text-align:center}.cfh-pattern-wrap p{font-size:13px}.cfh-pattern-status.is-error{color:#a3273d;text-align:center}

#cfhNotesMorePanel.cfh-note-options{height:fit-content;min-height:0;box-sizing:border-box;position:fixed;inset:auto 0 0;margin:0 auto;width:min(100%,560px);max-width:100%;max-height:85dvh;overflow:auto;border:0;border-radius:26px 26px 0 0;padding:14px 20px calc(14px + env(safe-area-inset-bottom,0px));background:var(--cfh-note-background,#fff);color:#1b1844;box-shadow:0 -6px 28px #0002}
#cfhNotesMorePanel[hidden]{display:none!important}
#cfhNotesEditorBox.cfh-note-live-colors .cfh-note-editor-content{padding:0;background:var(--cfh-note-last-color,var(--cfh-note-background))}
#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesTitle{box-sizing:border-box;padding:14px 22px 18px;background:var(--cfh-note-first-color)}
#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesAttachments{background:var(--cfh-note-first-color);padding:0 22px;box-sizing:border-box}
#cfhNotesEditorBox.cfh-note-live-colors .cfh-note-editor-header{background:var(--cfh-note-top-color,var(--cfh-note-first-color))}
#cfhNotesEditorBox.cfh-note-live-colors .cfh-note-editor-footer,#cfhNotesEditorBox.cfh-note-live-colors .cfh-note-editor-panel,#cfhNotesEditorBox.cfh-note-live-colors .cfh-note-format-bar{background:var(--cfh-note-bottom-color,var(--cfh-note-last-color))}
#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist .cfh-note-check-row{padding:7px 22px;background:var(--cfh-check-row-paint,var(--cfh-check-row-color));--cfh-note-background:var(--cfh-check-row-color)}
#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist .cfh-check-remove{right:22px}
#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist #cfhNotesAddItem,#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist .cfh-check-completed-toggle{background:var(--cfh-check-row-color);margin:0;width:100%;padding:7px 22px}
#cfhNotesEditorBox.cfh-note-live-colors #cfhNotesChecklist #cfhNotesAddItem{padding-left:52px}
.cfh-note-color-preview{display:flex;flex:1 0 auto;flex-direction:column;min-width:0;font:16px/1.5 Arial,sans-serif;color:#1B1844;white-space:pre-wrap;overflow-wrap:anywhere}
#cfhNotesEditorBox.cfh-note-color-preview-active .cfh-note-editor-content{padding:0;background:var(--cfh-note-last-color,var(--cfh-note-background))}
#cfhNotesEditorBox.cfh-note-color-preview-active #cfhNotesTitle{box-sizing:border-box;padding:14px 22px 18px;background:var(--cfh-note-first-color,var(--cfh-note-background))}
#cfhNotesEditorBox.cfh-note-color-preview-active #cfhNotesDescriptionFlow{display:none!important}
#cfhNotesEditorBox.cfh-note-color-preview-active .cfh-note-editor-header{background:var(--cfh-note-top-color,var(--cfh-note-background))}
#cfhNotesEditorBox.cfh-note-color-preview-active .cfh-note-editor-footer,#cfhNotesEditorBox.cfh-note-color-preview-active .cfh-note-editor-panel{background:var(--cfh-note-bottom-color,var(--cfh-note-background))}
#cfhNotesEditorBox.cfh-note-colors-disabled [data-note-background]{background-color:transparent!important}
html.cfh-ios-note-open{background:var(--cfh-ios-note-top,#fff)!important}html.cfh-ios-note-open body{background:linear-gradient(to bottom,var(--cfh-ios-note-top,#fff) 0px,var(--cfh-ios-note-top,#fff) env(safe-area-inset-top,0px),var(--cfh-ios-note-bottom,#fff) env(safe-area-inset-top,0px))!important}html.cfh-ios-note-open #cfhNotesPage{visibility:hidden}html.cfh-ios-note-open body::before{content:"";position:fixed;inset:0;z-index:10010;pointer-events:none;background:linear-gradient(to bottom,var(--cfh-ios-note-top,#fff) 0px,var(--cfh-ios-note-top,#fff) max(env(safe-area-inset-top),1px),var(--cfh-ios-note-bottom,#fff) max(env(safe-area-inset-top),1px));height:100lvh}html.cfh-ios-note-open #cfhNotesEditor{background:var(--cfh-ios-note-bottom,#fff)}html.cfh-ios-safe-area #cfhNotesEditorBox .cfh-note-editor-header{padding-top:calc(8px + env(safe-area-inset-top,0px));background:var(--cfh-ios-note-top,var(--cfh-note-background,#fff));box-shadow:0 calc(-1 * env(safe-area-inset-top,0px)) 0 var(--cfh-ios-note-top,#fff)}
.cfh-note-status-bar-fill[hidden]{display:none!important}
.cfh-note-status-bar-fill{
 position:fixed;
 inset:0 0 auto;
 height:env(safe-area-inset-top,0px);
 z-index:20020;
 pointer-events:none;
 background-color:var(--cfh-ios-note-top,#fff);
}
#cfhNotesEditorBox .cfh-note-editor-header,#cfhNotesEditorBox .cfh-note-editor-footer{transition:background-color .15s ease}
.cfh-note-color-checked-toggle{background:var(--cfh-note-last-color,var(--cfh-note-background));color:inherit;border:0;margin:0;padding:10px 22px;text-align:left}
.cfh-note-color-preview[hidden]{display:none!important}
.cfh-note-color-preview-active #cfhNotesAudioAttachments,.cfh-note-color-preview-active #cfhNotesChecklist,.cfh-note-color-preview-active #cfhNotesAddItem{display:none!important}
.cfh-note-color-row{display:grid;flex:0 0 auto;gap:0;margin:0}.cfh-note-color-row:last-of-type{flex-grow:0}
.cfh-note-color-section{min-width:0}
.cfh-note-color-section.is-colored{padding:0 22px;white-space:pre-wrap;min-height:0;box-sizing:border-box}
.cfh-note-color-section font[size="6"]{font-size:1.65em;font-weight:700}
.cfh-note-color-section font[size="5"]{font-size:1.3em;font-weight:700}
.cfh-note-color-check{display:flex;align-items:center;gap:10px;min-height:40px;white-space:normal}
.cfh-note-color-check input{appearance:none;position:relative;box-sizing:border-box;flex:0 0 20px;width:20px;height:20px;margin:0;padding:0;border:1.6px solid #1B1844;border-radius:2px;background:transparent;cursor:pointer}.cfh-note-color-check input:checked{background:#00F8B9;border-color:#00F8B9}.cfh-note-color-check input:checked::after{content:'';position:absolute;left:5px;top:1px;width:6px;height:11px;border:solid #1B1844;border-width:0 2px 2px 0;transform:rotate(45deg)}
.cfh-note-color-check input.cfh-note-round-check{border-radius:50%;border:1px solid currentColor;background:transparent;color:inherit}
.cfh-note-color-check input.cfh-note-round-check:checked{background:#00F8B9;border-color:#00F8B9}
.cfh-note-color-check input.cfh-note-round-check:checked::after{left:50%;top:50%;box-sizing:border-box;width:6px;height:11px;border-color:#1B1844;transform:translate(-50%,-60%) rotate(45deg)}
.cfh-note-color-check .is-checked{text-decoration:line-through}
.cfh-note-color-total{margin-left:auto;color:#087959;font-size:11px;text-align:right;flex-shrink:0}
.cfh-note-color-math{color:#087959;font-weight:600}
.cfh-smart-total{display:inline;white-space:normal;color:inherit;user-select:none;-webkit-user-select:none;touch-action:none}
.cfh-smart-total strong{color:#087959}
.cfh-smart-total button.cfh-smart-token{display:inline-block!important;width:auto!important;height:auto!important;max-width:none;vertical-align:baseline;line-height:inherit;font:inherit;color:inherit;background:transparent;border:0;border-radius:3px;padding:0 2px;margin:0;min-width:0;min-height:0;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.cfh-smart-total .cfh-smart-token.is-excluded{text-decoration:line-through;opacity:.5}
.cfh-smart-total button.cfh-smart-token:focus,.cfh-smart-total button.cfh-smart-token:focus-visible{outline:none!important;box-shadow:none!important;border:0!important}
.cfh-smart-total button.cfh-smart-token.is-pressed{background:#00F8B9!important;outline:2px solid #00F8B9!important;outline-offset:0}
.cfh-note-inline-check{display:flex;align-items:center;gap:8px;min-height:1lh;margin:0;padding:0}
.cfh-note-inline-check input[type=checkbox]{appearance:none;flex:0 0 auto;width:20px;height:20px;box-sizing:border-box;margin:0;padding:0;border:1px solid currentColor;border-radius:50%;display:grid;place-items:center;color:inherit}
.cfh-note-inline-check input[type=checkbox]:checked{background:#00F8B9;border-color:#00F8B9;color:#1B1844}
.cfh-note-inline-check input[type=checkbox]:checked::after{content:'';box-sizing:border-box;width:6px;height:11px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-1px) rotate(45deg);justify-self:center;align-self:center}
.cfh-note-inline-check input[type=text]{flex:1;min-width:0;height:1lh;box-sizing:border-box;margin:0;padding:0;border:0;background:transparent;font:inherit;color:inherit}
.cfh-note-inline-check input:checked + input{text-decoration:line-through}
#cfhNotesMorePanel button[role=switch]:hover{background:transparent}
#cfhNotesMorePanel button[role=switch]:active{background:#1b184411}
#cfhNotesMorePanel button[role=switch]:focus-visible{background:transparent;outline:2px solid #009d7b;outline-offset:-2px}
#cfhNotesMorePanel [role=switch]::after{content:'Off';margin-left:auto}
#cfhNotesMorePanel [role=switch][aria-checked=true]::after{content:'On'}
#cfhNotesMorePanel form,#cfhNotesUtility form{display:grid;gap:10px}
#cfhNotesMorePanel[data-reminder-page="true"].is-closing{pointer-events:none;animation:cfhNoteSheetOut .18s ease-in both}
#cfhNotesMorePanel[data-reminder-page="true"].is-closing::backdrop{animation:cfhNoteBackdropOut .18s ease-in both}
@keyframes cfhNoteSheetOut{from{transform:translateY(0);opacity:1}to{transform:translateY(100%);opacity:0}}
@keyframes cfhNoteBackdropOut{from{background:#1b184466}to{background:transparent}}
@media(prefers-reduced-motion:reduce){#cfhNotesMorePanel.is-closing,#cfhNotesMorePanel.is-closing::backdrop{animation:none}}

#cfhNotesMorePanel::backdrop{background:#1b184466}
.cfh-note-options-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.cfh-note-options-head h2{flex:1;min-width:0;max-width:none;width:auto;margin:0;white-space:nowrap;font:600 clamp(15px,4.5vw,18px)/1.4 Arial,sans-serif}
#cfhNotesMorePanel .cfh-note-options-head button{flex:0 0 36px;width:36px;min-width:36px;padding:4px;margin:0}
#cfhNotesMorePanel button{border:0;background:transparent;color:inherit;padding:12px;border-radius:10px;font:16px/1.4 Arial,sans-serif;cursor:pointer}
#cfhNotesMorePanel .cfh-note-options-row{display:flex;align-items:center;gap:16px;width:100%;padding:8px 4px;text-align:left;min-height:42px}
.cfh-note-options-row svg{width:24px;height:24px;flex:0 0 24px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#cfhNotesMorePanel button:hover,#cfhNotesMorePanel button:focus-visible{background:#1b184411}
.cfh-note-options-body{display:grid;gap:2px}
.cfh-note-settings-group{display:grid;gap:2px;padding:6px 0}.cfh-note-settings-group+.cfh-note-settings-group{border-top:1px solid #1b18441a}.cfh-note-settings-label{margin:0;padding:5px 4px;font-size:12px;font-weight:600;color:#1b184499} .cfh-note-settings-group .cfh-note-options-row span{min-width:0}
#cfhNotesMorePanel input,#cfhNotesMorePanel select,#cfhNotesMorePanel textarea{box-sizing:border-box;width:100%;min-width:0;padding:12px;border:1px solid #1b184433;border-radius:10px;background:#ffffff77;color:#1b1844;font:16px Arial,sans-serif}
#cfhNotesMorePanel label{display:grid;gap:8px}
#cfhNotesMorePanel .cfh-reminder-date-field{position:relative;display:block;min-width:0}
#cfhNotesMorePanel .cfh-reminder-date-display{display:block;box-sizing:border-box;width:100%;min-height:46px;padding:12px;border:1px solid #1b184433;border-radius:10px;background:#ffffff77;color:#1b1844;font:16px/1.4 Arial,sans-serif}
#cfhNotesMorePanel .cfh-reminder-date-field input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
#cfhNotesMorePanel .cfh-reminder-date-field:focus-within .cfh-reminder-date-display{outline:2px solid #00ad85;outline-offset:2px}
#cfhNotesMorePanel[data-reminder-page="true"] .cfh-note-options-body{gap:10px}
#cfhNotesMorePanel[data-reminder-page="true"] .cfh-note-options-hint,#cfhNotesMorePanel[data-reminder-page="true"] .cfh-note-options-error,#cfhNotesMorePanel[data-reminder-page="true"] .cfh-note-options-body button{margin:0}
#cfhNotesMorePanel[data-reminder-page="true"] .cfh-note-options-error:empty{display:none}


#cfhNotesMorePanel .cfh-note-options-primary{background:#00e5ad;color:#1b1844;font-weight:600}
.cfh-note-options-hint{font:13px/1.5 Arial,sans-serif;color:#514a65}
.cfh-note-options-error{font-size:13px;color:#a3273d}
.cfh-authenticator-qr{display:block;width:min(100%,240px);height:auto;aspect-ratio:1;margin:0 auto;background:#fff;padding:8px;box-sizing:border-box}
.cfh-recovery-controls{display:grid;gap:8px;min-width:0}
#cfhNotesUtility .cfh-recovery-code,#cfhNotesMorePanel .cfh-recovery-code{display:block;width:100%;max-width:none;min-width:0;box-sizing:border-box;text-align:center;margin:0;font-variant-numeric:tabular-nums;letter-spacing:3px}
#cfhNotesUtility .cfh-recovery-controls>button,#cfhNotesMorePanel .cfh-recovery-controls>button{width:100%;margin:0}
#cfhNotesUtility:has(.cfh-recovery-controls) #cfhNotesUtilityBody{display:grid;gap:8px;min-height:0;height:auto;align-content:start}
#cfhNotesUtility:has(.cfh-recovery-controls) #cfhNotesUtilityBody>p,#cfhNotesMorePanel:has(.cfh-recovery-controls) .cfh-note-options-body>p{margin:0}
#cfhNotesUtility:has(.cfh-recovery-controls) #cfhNotesUtilityClose{margin:8px 0 0;width:100%}
#cfhNotesUtility .cfh-recovery-controls .cfh-note-options-error,#cfhNotesMorePanel .cfh-recovery-controls .cfh-note-options-error{margin:0}
.cfh-authenticator-manual{margin:0 0 4px}
#cfhNotesMorePanel:has(.cfh-recovery-controls) .cfh-note-options-body{gap:8px}
.cfh-authenticator-key{display:block;overflow-wrap:anywhere;margin:8px 0;user-select:all}
#cfhNotesMorePanel[data-security-page=true] .cfh-note-options-error:empty,#cfhNotesUtility .cfh-note-options-error:empty{display:none}
#cfhNotesMorePanel[data-security-page=true] .cfh-security-form{gap:6px}
#cfhNotesMorePanel[data-security-page=true] .cfh-pattern-grid{width:min(100%,220px);margin:0 auto}
#cfhNotesMorePanel[data-security-page=true] .cfh-pattern-wrap p{margin:0 0 8px}
#cfhNotesMorePanel[data-security-page=true] .cfh-note-options-hint{margin:0 0 6px}
#cfhNotesMorePanel .cfh-note-label-list{display:grid;gap:0;max-height:45dvh;overflow:auto;margin-top:8px}
#cfhNotesMorePanel[data-labels-page="true"]{padding-bottom:calc(8px + env(safe-area-inset-bottom,0px))}
#cfhNotesMorePanel[data-labels-page="true"] .cfh-note-options-error{margin:0}
#cfhNotesMorePanel[data-labels-page="true"] .cfh-note-options-error:empty{display:none}

#cfhNotesMorePanel .cfh-note-label-row{display:flex;align-items:center;gap:8px;min-height:44px;padding:2px 4px;touch-action:pan-y;position:relative}
#cfhNotesMorePanel .cfh-note-label-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:1;min-width:0;min-height:44px;cursor:pointer}
#cfhNotesMorePanel .cfh-note-label-row.is-delete-visible .cfh-note-label-toggle{padding-right:40px;box-sizing:border-box}
#cfhNotesMorePanel .cfh-note-label-delete{position:absolute;right:-7px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:44px;min-width:44px;height:44px;padding:0;margin:0;line-height:1;box-sizing:border-box;background:transparent;color:#a3273d}
.cfh-note-label-delete svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#cfhNotesMorePanel .cfh-note-label-delete[hidden]{display:none!important}
.cfh-note-label-row span{overflow-wrap:anywhere;min-width:0}
#cfhNotesMorePanel .cfh-note-label-row input{width:22px;height:22px;min-width:22px;padding:0;margin:0;accent-color:#009d7b;flex:0 0 22px}
#cfhNotesMorePanel .cfh-note-label-create{text-align:left;overflow-wrap:anywhere;min-height:44px}
.cfh-note-delete-actions{display:flex;gap:12px;margin-top:12px}
#cfhNotesMorePanel .cfh-note-delete-actions button{flex:1;min-width:0;min-height:46px;border:1px solid #1b184466;border-radius:12px;background:transparent}
#cfhNotesMorePanel .cfh-note-delete-actions .cfh-note-delete-confirm{background:#a3273d;border-color:#a3273d;color:#fff;font-weight:600}
.cfh-note-options-controls{display:flex;flex-wrap:wrap;gap:5px}
.cfh-note-find-preview{white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.6 Arial,sans-serif}
`;document.head.append(noteOptionsStyle);

installOptionsGestures(noteOptions,{back:()=>optionsBackAction(),dismiss:()=>{if(noteOptions.dataset.reminderPage==='true')noteOptionsDismissal.dismiss();else $('cfhNotesEditor').hidden?noteOptions.close():editorPanel();},canGoBack:()=>noteOptions.dataset.backToMenu==='true',canSwipeFromFields:()=>noteOptions.dataset.labelsPage==='true'});

const noteFind=createNoteFind($('cfhNotesEditorBox'),{getNote:()=>draft,saveNote:saveDraft,closePanels:()=>editorPanel(),loadMedia});



let copyingSelectedNotes=false;
async function duplicateSelectedNotes(ids){
 if(copyingSelectedNotes)return;
 const sources=structuredClone(read().filter(note=>ids.includes(note.id)&&!note.passwordLock));if(!sources.length)return;
 copyingSelectedNotes=true;const token=uid(),body=utility('Making copies');$('cfhNotesUtility').dataset.copyToken=token;body.append(el('p','','Copying selected notes and attachments…'));
 try{
  const copies=await copyNoteBatch(sources,{id:uid,loadMedia,saveMedia:(id,blob)=>mediaOp('readwrite',id,blob),removeMedia:deleteMedia,commit:copies=>write([...read(),...copies])});
  selection.clear();render();toast(copies.length===1?'Note copied.':copies.length+' notes copied.');
 }catch(error){toast(error.message||'Could not copy the selected notes.');}
 finally{copyingSelectedNotes=false;const panel=$('cfhNotesUtility');if(panel.dataset.copyToken===token){delete panel.dataset.copyToken;if(panel.open)panel.close();}}
}

function selectionAction(action,ids){
 const targets=()=>read().filter(note=>ids.includes(note.id));
 const apply=patch=>{if(!write(updateSelectedNotes(read(),ids,patch)))return false;render();return true;};
 const done=patch=>{if(apply(patch)){$('cfhNotesUtility').close();selection.clear();}};
 if(action==='pin'){const pinned=!targets().every(note=>note.pinned);if(apply({pinned}))selection.clear();return;}
 if(action==='reminder'){
  const notes=targets();if(!notes.length)return;
  const first=notes[0].reminder||'',value=notes.every(n=>(n.reminder||'')===first)?first:'';
  const back=()=>{noteOptions.close();selectionAction('more',ids);};
  const body=optionsPage('Reminder',false,back,notes[0].color||'white');
  reminderFields(body,{value,hasReminder:notes.some(n=>n.reminder),save:reminder=>{
   if(apply({reminder})){noteOptions.close();selection.clear();toast(reminder?'Reminder saved.':'Reminder removed.');}
  }});
  $('cfhNotesUtility').close();noteOptions.hidden=false;lock();noteOptions.showModal();return;
 }
 if(action==='labels'){
  const notes=targets();if(!notes.length)return;
  const background=notes[0].color||'white';
  const back=()=>noteOptions.close();
  let labelsChanged=false;
  noteOptions.addEventListener('close',()=>{if(labelsChanged)selection.clear();},{once:true});
  const create=name=>{const current=labels(),existing=current.find(l=>l.name.toLocaleLowerCase()===name.toLocaleLowerCase());if(existing)return existing;const label={id:uid(),name};return saveLabels([...current,label])?label:null;};
  const showLabels=()=>{
   const body=optionsPage('Labels',false,back,background);
   createLabelPicker(body,{getLabels:labels,getSelected:()=>{const notes=targets(),label=notes[0]?.labelId||'';return notes.every(n=>(n.labelId||'')===label)?label:'';},select:labelId=>{const saved=apply({labelId});if(saved)labelsChanged=true;return saved;},create,requestDelete:showDelete});
  };
  const showDelete=label=>{
   const body=optionsPage('Delete this label?',false,showLabels,background);
   createDeleteConfirmation(body,{labelName:label.name,cancel:showLabels,remove:()=>{
    const current=labels();if(!current.some(l=>l.id===label.id)){showLabels();return;}
    const previous=read();if(!write(removeLabel(previous,label.id)))return;
    if(!saveLabels(current.filter(l=>l.id!==label.id))){write(previous);return;}
    if(filter==='label:'+label.id)filter='all';render();showLabels();toast('Label deleted. Notes kept.');
   }});
  };
  showLabels();$('cfhNotesUtility').close();noteOptions.hidden=false;lock();noteOptions.showModal();return;
 }
 if(action==='more'){
  const notes=targets();if(!notes.length)return;
  const hasDeleted=notes.some(note=>note.deletedAt);
  selectionMenu.open(document.querySelector('.cfh-notes-selection [data-note-action="more"]'),[
   {label:'Archive',disabled:hasDeleted||notes.every(note=>note.archived),select:()=>{if(apply({archived:true})){selection.clear();render();}}},
   {label:'Delete',disabled:hasDeleted,select:()=>{
    const body=optionsPage(notes.length>1?'Delete selected notes?':'Delete this note?',false,()=>noteOptions.close(),notes[0].color||'white');
    createDeleteConfirmation(body,{count:notes.length,cancel:()=>noteOptions.close(),remove:()=>{if(apply(note=>changeNoteState(note,'delete'))){noteOptions.close();selection.clear();render();}}});
    noteOptions.hidden=false;lock();noteOptions.showModal();
   }},
   {label:'Make a copy',select:()=>duplicateSelectedNotes(ids)}
  ]);return;
 }
 const body=utility(action==='color'?'Note color':action[0].toUpperCase()+action.slice(1));
 if(action==='color'){
  $('cfhNotesUtility').classList.add('cfh-note-color-picker');body.setAttribute('role','group');body.setAttribute('aria-label','Note color');
  const notes=targets(),current=notes[0]?.color||'white',common=notes.length>0&&notes.every(note=>(note.color||'white')===current);
  for(const [name,value]of Object.entries(colors)){
   const checked=common&&name===current,choice=button('',()=>done({color:name}),'cfh-selection-color');
   choice.style.background=name==='white'?'transparent':value;choice.dataset.noteColorChoice=name;
   choice.setAttribute('aria-label',name==='white'?'No color':name[0].toUpperCase()+name.slice(1));choice.setAttribute('aria-pressed',String(checked));choice.title=choice.getAttribute('aria-label');
   if(name==='white')choice.append(svg('noColor'));
   if(checked){const mark=el('span','cfh-color-choice-check');mark.setAttribute('aria-hidden','true');mark.append(svg('check'));choice.append(mark);}
   body.append(choice);
  }
  return;
 }

}
const selectionStyle=el('style');selectionStyle.textContent=`
#cfhNotesPage .cfh-notes-selection{position:fixed;top:calc(16px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(392px,calc(100% - 28px));margin:0;box-sizing:border-box;z-index:20;display:flex;align-items:center;gap:4px;padding:8px;background:#e9e6fa;border-radius:14px;color:#1b1844}
.cfh-notes-selection[hidden],.cfh-notes-head[hidden]{display:none!important}
.cfh-notes-selection button{display:grid;place-items:center;flex:0 0 clamp(30px,9vw,38px);width:clamp(30px,9vw,38px);height:42px;margin:0;padding:5px;background:transparent;color:inherit}
.cfh-notes-selection span{flex:1;min-width:0;font:600 14px Arial,sans-serif}
.cfh-notes-selection svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cfh-notes-selecting .cfh-note-card input,.cfh-notes-selecting .cfh-note-card button{pointer-events:none}
.cfh-note-card.is-selected{outline:3px solid #00c99a;outline-offset:-3px;box-shadow:0 0 0 2px #00f8b955}
.cfh-note-card{-webkit-touch-callout:none;user-select:none}
.cfh-selection-color{border:1px solid #1b184444!important;color:#1b1844!important;min-height:44px}
#cfhNotesUtility.cfh-note-color-picker{width:calc(100% - 48px);max-width:340px;border:0;border-radius:24px;padding:24px;background:#17221f;color:#e3ece9}
#cfhNotesUtility.cfh-note-color-picker h2{font-size:21px;margin:0 0 18px}
#cfhNotesUtility.cfh-note-color-picker #cfhNotesUtilityBody{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px 16px;justify-items:center;padding:8px 0}
#cfhNotesUtility.cfh-note-color-picker .cfh-selection-color{position:relative;display:grid;place-items:center;width:62px;height:62px;min-width:44px;min-height:44px;padding:0;margin:0;border:1px solid #c8d7d080!important;border-radius:50%;box-sizing:border-box}
#cfhNotesUtility.cfh-note-color-picker .cfh-selection-color[aria-pressed="true"]{outline:2px solid #00f8b9;outline-offset:2px}
#cfhNotesUtility.cfh-note-color-picker .cfh-selection-color[data-note-color-choice="white"]{color:#e3ece9!important}
#cfhNotesUtility.cfh-note-color-picker svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#cfhNotesUtility.cfh-note-color-picker .cfh-color-choice-check{position:absolute;right:-5px;top:-5px;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#00f8b9;color:#17221f}
#cfhNotesUtility.cfh-note-color-picker .cfh-color-choice-check svg{width:16px;height:16px;stroke-width:2.3}
#cfhNotesUtility.cfh-note-color-picker #cfhNotesUtilityClose{display:none}

#cfhNotesUtility .cfh-note-label-row,#cfhNotesUtility .cfh-note-label-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;width:100%}
#cfhNotesUtility .cfh-note-label-row input{width:22px;height:22px;margin:0;accent-color:#009d7b}
#cfhNotesUtility .cfh-note-delete-actions{display:flex;gap:12px}
#cfhNotesUtility .cfh-note-delete-actions button{flex:1;border:1px solid #1b184466;border-radius:12px;min-height:46px;background:transparent}
#cfhNotesUtility .cfh-note-delete-actions .cfh-note-delete-confirm{background:#a3273d;color:white;border-color:#a3273d}
`;document.head.append(selectionStyle);

