// The edge gesture is reserved for iOS; Android's hardware Back is unchanged.
export function edgeBackDecision(dx,dy,width){
 if(dx<0||Math.abs(dy)>Math.max(24,dx*.65))return 'cancel';
 return dx>=Math.min(110,width*.32)?'commit':'cancel';
}
export function installEdgeBack({doc=document,win=window}={}){
 if(win.CFH_NATIVE||!(/iPad|iPhone|iPod/.test(win.navigator.userAgent)||(win.navigator.platform==='MacIntel'&&win.navigator.maxTouchPoints>1)))return;
 const visible=n=>n&&!n.hidden&&!n.closest('[hidden]')&&n.getClientRects().length&&win.getComputedStyle(n).visibility!=='hidden';
 const get=id=>doc.getElementById(id);
 const resolve=()=>{
  const dialogs=[...doc.querySelectorAll('dialog[open]')].filter(visible);
  const d=dialogs.at(-1);
  if(d)return {node:d,back:()=>{if(d.id==='cfhNotesMorePanel'){const back=d.querySelector('.cfh-note-options-head button[aria-label="Back to note options"]');if(back){back.click();return;}}if(d.id.startsWith('cfhNotes')){win.cfhHandleNotesBack?.();return;}if(d.id==='cfhWatchlistDialog'){win.cfhHandleWatchlistBack?.();return;}if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();}};
  const overlays=[...doc.querySelectorAll('.cfh-portfolio-overlay,.cfh-card-panel-overlay,.cfh-editor-overlay,.month-modal,.test-modal,#cfhNotesEditor')].filter(visible);
  overlays.sort((a,b)=>(parseInt(win.getComputedStyle(a).zIndex)||0)-(parseInt(win.getComputedStyle(b).zIndex)||0));
  const overlay=overlays.at(-1);
  if(overlay)return {node:overlay,back:()=>{if(overlay.id==='cfhNotesEditor')win.cfhHandleNotesBack?.();else if(overlay.id==='cfhCardPanel')win.cfhCardPanelClose?.();else if(overlay.id==='cfhEditorOverlay')win.cfhEditorClose?.();else if(overlay.id==='cfhMoneyModal')win.cfhHandleManageMoneyBack?.();else overlay.click();}};
  const settings=get('cfhMorePage');
  if(visible(settings)){const detail=settings.querySelector('details[open]');return {node:settings,back:()=>{if(detail)detail.open=false;else win.showAppPage?.(win.cfhLastHomePage||'gcash',false);}};}
  for(const id of ['cfhNotesPage','cfhCashPage','cfhPortfolioPage']){const page=get(id);if(visible(page))return {node:page,back:()=>win.showAppPage?.(win.cfhLastHomePage||'gcash',false)};}
  return null;
 };
 let gesture=null,blockedClick=0;
 const reset=()=>{if(!gesture)return;const {node,transform,transition}=gesture;node.style.transform=transform;node.style.transition=transition;doc.documentElement.classList.remove('cfh-edge-back-active');gesture=null;};
 doc.addEventListener('touchstart',e=>{
  reset();if(e.touches.length!==1||e.touches[0].clientX>22||e.target.closest('input,textarea,select,button,a,[contenteditable=true],canvas,.cfh-note-check-row,.cfh-note-drag-handle'))return;
  const route=resolve();if(!route)return;const t=e.touches[0];gesture={...route,x:t.clientX,y:t.clientY,transform:route.node.style.transform,transition:route.node.style.transition,active:false};
 },{capture:true,passive:true});
 doc.addEventListener('touchmove',e=>{
  if(!gesture)return;if(e.touches.length!==1){reset();return;}const t=e.touches[0],dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;
  if(!gesture.active){if(Math.abs(dy)>16&&Math.abs(dy)>dx){reset();return;}if(dx<12)return;gesture.active=true;doc.documentElement.classList.add('cfh-edge-back-active');}
  if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();
  gesture.node.style.transition='none';gesture.node.style.transform='translateX('+Math.max(0,dx)+'px) '+gesture.transform;
 },{capture:true,passive:false});
 doc.addEventListener('touchend',e=>{
  if(!gesture)return;const g=gesture,t=e.changedTouches[0];if(!g.active||!t){reset();return;}
  if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();blockedClick=Date.now()+350;
  const commit=edgeBackDecision(t.clientX-g.x,t.clientY-g.y,win.innerWidth)==='commit';
  reset();if(commit)g.back();
 },{capture:true,passive:false});
 doc.addEventListener('touchcancel',reset,{capture:true,passive:true});
 doc.addEventListener('click',e=>{if(Date.now()<blockedClick){e.preventDefault();e.stopImmediatePropagation();}},true);
}
if(typeof document!=='undefined'){const style=document.createElement('style');style.textContent='html.cfh-ios-note-open.cfh-edge-back-active #cfhNotesPage{visibility:visible}html.cfh-edge-back-active body::before{display:none}';document.head.append(style);installEdgeBack();}
