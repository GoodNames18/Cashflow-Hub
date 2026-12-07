import {noteMathResults,parseSmartTotal,serializeSmartTotal,smartTotal,smartTotalChain} from './cfh-notes-math.mjs';
import {normalizeNoteContent,readNoteContent} from './cfh-notes-content.mjs';

export function createNoteFlow(host,{changed}){
 let move=null;
 const selection=()=>window.getSelection?.();
 const inside=range=>range&&host.contains(range.commonAncestorContainer);
 function caretAfter(node){
  const range=document.createRange();range.setStartAfter(node);range.collapse(true);
  const s=selection();s?.removeAllRanges();s?.addRange(range);
 }
 function cancelMove(){
  if(!move)return false;
  const old=move;move=null;if(old.frame)cancelAnimationFrame(old.frame);
  old.atom.classList.remove('is-moving');old.ghost?.remove();old.marker?.remove();return true;
 }
 function rangeAt(x,y){
  let range=document.caretRangeFromPoint?.(x,y);
  if(!range&&document.caretPositionFromPoint){const p=document.caretPositionFromPoint(x,y);if(p){range=document.createRange();range.setStart(p.offsetNode,p.offset);range.collapse(true);}}
  if(!inside(range))return null;
  const node=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
  const atom=node?.closest?.('[data-audio-id]');
  if(atom){range=document.createRange();const r=atom.getBoundingClientRect();if(x<r.left+r.width/2)range.setStartBefore(atom);else range.setStartAfter(atom);range.collapse(true);}
  return range;
 }
 function updateMove(x,y){
  if(!move)return;
  if(!move.active&&Math.hypot(x-move.x,y-move.y)<4)return;
  if(!move.active){
   move.active=true;move.atom.classList.add('is-moving');
   move.ghost=move.atom.cloneNode(true);move.ghost.classList.add('cfh-note-audio-ghost');move.ghost.setAttribute('aria-hidden','true');move.ghost.removeAttribute('data-audio-id');
   move.ghost.style.width=move.atom.getBoundingClientRect().width+'px';
   move.marker=document.createElement('span');move.marker.className='cfh-note-audio-drop-marker';move.marker.setAttribute('aria-hidden','true');document.body.append(move.ghost,move.marker);
  }
  move.lastX=x;move.lastY=y;move.range=rangeAt(x,y);
  move.ghost.style.left=(x+12)+'px';move.ghost.style.top=(y-20)+'px';
  move.marker.hidden=!move.range;
  if(move.range){const r=move.range.getBoundingClientRect();Object.assign(move.marker.style,{left:r.left+'px',top:r.top+'px',height:Math.max(24,r.height)+'px'});}
 }
 function finishMove(commit){
  if(!move)return;const {atom,active,range}=move;cancelMove();
  if(commit&&active&&inside(range)&&!atom.contains(range.startContainer)){
   range.insertNode(atom);caretAfter(atom);changed();
  }
 }
 function bindAudio(atom){
  atom.setAttribute('contenteditable','false');atom.dataset.audioId=atom.dataset.audioId||'';
  const grip=document.createElement('button');grip.type='button';grip.className='cfh-note-audio-grip';grip.textContent='⠿';grip.setAttribute('aria-label','Drag to move recording');grip.title='Drag to move recording';grip.setAttribute('aria-keyshortcuts','Alt+ArrowLeft Alt+ArrowRight');atom.prepend(grip);
  grip.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;e.preventDefault();cancelMove();
   move={atom,pointer:e.pointerId,x:e.clientX,y:e.clientY};grip.setPointerCapture?.(e.pointerId);
   const scroll=()=>{if(!move)return;if(move.active){const area=host.closest('.cfh-note-editor-content'),r=area.getBoundingClientRect(),y=move.lastY;
    const dy=y<r.top+35?-10:y>r.bottom-35?10:0;if(dy){area.scrollTop+=dy;updateMove(move.lastX,move.lastY);}}
    move.frame=requestAnimationFrame(scroll);};move.frame=requestAnimationFrame(scroll);
  });
  grip.addEventListener('pointermove',e=>{if(move?.pointer===e.pointerId){e.preventDefault();updateMove(e.clientX,e.clientY);}});
  grip.addEventListener('pointerup',e=>{if(move?.pointer===e.pointerId){e.preventDefault();finishMove(true);}});
  grip.addEventListener('pointercancel',()=>finishMove(false));grip.addEventListener('lostpointercapture',()=>finishMove(false));
  grip.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();
   const target=e.key==='ArrowLeft'?atom.previousSibling:atom.nextSibling;if(!target)return;
   if(e.key==='ArrowLeft')target.before(atom);else target.after(atom);changed();grip.focus();
  });
  atom.addEventListener('dragstart',e=>e.preventDefault());
 }

 function smartAtom(model){
  const atom=document.createElement('span');atom.className='cfh-smart-total';atom.contentEditable='false';
  const ops=['+','−','×','÷'];
  for(const type of ['pointerdown','touchstart','click'])atom.addEventListener(type,e=>{if(e.target.closest('.cfh-smart-token'))return;e.preventDefault();e.stopPropagation();if(document.activeElement===host)host.blur();},{passive:false});
  const result=document.createElement('strong');atom.append(result);
  const controls=[];
  const paint=()=>{
   atom.dataset.smartTotal=serializeSmartTotal(model);
   result.textContent=smartTotal(model)+' = ';
   for(const {b,item,index} of controls){
    if(item){b.textContent=item.raw;b.classList.toggle('is-excluded',item.excluded);b.setAttribute('aria-pressed',String(item.excluded));b.setAttribute('aria-label',(item.excluded?'Include ':'Exclude ')+item.raw);}
    else{b.textContent=model.operators[index];b.setAttribute('aria-label','Hold and slide to change '+model.operators[index]);}
   }
  };
  const control=(item,index)=>{
   const b=document.createElement('button');b.type='button';b.className='cfh-smart-token';controls.push({b,item,index});
   let gesture=null,lastHandled=0;
   const opIndex=()=>Math.max(0,ops.indexOf(model.operators[index]));
   const commit=value=>{if(item)item.excluded=!item.excluded;else model.operators[index]=value;paint();changed();};
   const start=(y,id)=>{
    if(gesture)return;
    gesture={y,id,start:Date.now(),index:opIndex(),selected:opIndex()};b.classList.add('is-pressed');
    // Focus a non-editable button instead of the containing note editor.
    if(document.activeElement===host)host.blur();
    b.focus({preventScroll:true});
    const selection=window.getSelection?.();if(selection?.anchorNode&&host.contains(selection.anchorNode))selection.removeAllRanges();
   };
   const move=y=>{if(!gesture||item)return;const delta=Math.round((gesture.y-y)/24);gesture.selected=Math.max(0,Math.min(3,gesture.index+delta));b.textContent=ops[gesture.selected];};
   const finish=(y,cancel=false)=>{
    if(!gesture)return;
    if(!cancel)move(y);
    const g=gesture;gesture=null;lastHandled=Date.now();b.classList.remove('is-pressed');
    if(cancel){paint();return;}
    if(item){if(Math.abs(y-g.y)<18)commit();}
    else if(g.selected!==g.index)commit(ops[g.selected]);
    else if(Date.now()-g.start>=350)commit(ops[(g.index+1)%4]);
    else commit(ops[(g.index+1)%4]);
   };
   // Handle physical touch directly: Android WebView may cancel pointer events
   // in a contenteditable host while its text selection machinery is active.
   b.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;e.preventDefault();e.stopPropagation();const t=e.changedTouches[0];start(t.clientY,t.identifier);},{passive:false});
   b.addEventListener('touchmove',e=>{const t=[...e.changedTouches].find(t=>t.identifier===gesture?.id);if(t){e.preventDefault();e.stopPropagation();move(t.clientY);}},{passive:false});
   b.addEventListener('touchend',e=>{const t=[...e.changedTouches].find(t=>t.identifier===gesture?.id);if(t){e.preventDefault();e.stopPropagation();finish(t.clientY);}},{passive:false});
   b.addEventListener('touchcancel',()=>finish(0,true));
   b.addEventListener('blur',()=>{if(gesture)finish(0,true);b.classList.remove('is-pressed');});
   b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(e.pointerType==='touch'||e.button!==0)return;start(e.clientY,e.pointerId);b.setPointerCapture?.(e.pointerId);});
   b.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'&&gesture?.id===e.pointerId)move(e.clientY);});
   b.addEventListener('pointerup',e=>{if(e.pointerType!=='touch'&&gesture?.id===e.pointerId){e.preventDefault();e.stopPropagation();finish(e.clientY);}});
   b.addEventListener('pointercancel',e=>{if(e.pointerType!=='touch'&&gesture?.id===e.pointerId)finish(0,true);});
   b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(Date.now()-lastHandled<700)return;if(item)commit();else commit(ops[(opIndex()+1)%4]);});
   b.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();});
   b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '||!item&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();commit(item?undefined:ops[(opIndex()+(e.key==='ArrowDown'?3:1))%4]);lastHandled=Date.now();}});
   return b;
  };
  model.amounts.forEach((item,i)=>{
   if(i)atom.append(document.createTextNode(' '),control(null,i-1),document.createTextNode(' '));
   atom.append(control(item,i));
  });
  paint();return atom;
 }

 function restoreSmartAtoms(){
  const anchors=[];const text=readNoteContent(host,(node,offset)=>anchors.push({node,offset})).map(p=>p.text??'').join('');
  for(const match of [...text.matchAll(/^= [^\n]+$/gm)].reverse()){
   const raw=match[0].replace(/[\u200b\t ]+$/,'');
   const model=parseSmartTotal(raw);if(!model)continue;
   const end=match.index+raw.length;
   const a=anchors.find(a=>a.offset<=match.index&&a.offset+a.node.length>=end);
   if(!a)continue;
   const range=document.createRange();range.setStart(a.node,match.index-a.offset);range.setEnd(a.node,end-a.offset);range.deleteContents();range.insertNode(smartAtom(model));
  }
 }
 function refreshSmartTotals(){
  restoreSmartAtoms();
  const atoms=[];
  const text=readNoteContent(host,()=>{},(node,offset)=>atoms.push({node,offset})).map(p=>p.text??'').join('');
  const chain=new Map(smartTotalChain(text,atoms.map(({node,offset})=>({offset,raw:node.dataset.smartTotal}))).entries.map(entry=>[entry.offset,entry.model]));
  for(const {node,offset} of atoms){
   const model=parseSmartTotal(node.dataset.smartTotal);
   if(!model)continue;
   const next=chain.get(offset);
   if(next&&serializeSmartTotal(next)!==node.dataset.smartTotal)node.replaceWith(smartAtom(next));
  }
 }
 function insertSmartTotal(){
  const s=selection(),r=s?.rangeCount?s.getRangeAt(0):null;if(!inside(r)||!r.collapsed)return false;
  const anchors=[],totals=[];const text=readNoteContent(host,(n,offset)=>anchors.push({node:n,offset}),(node,offset)=>totals.push({offset,raw:node.dataset.smartTotal})).map(p=>p.text??'').join('');
  // Android IMEs can report null input data and leave the caret on a paragraph
  // element rather than inside the text node containing the newly typed equals.
  for(const {node,offset} of anchors.reverse()){
   for(let pos=node.data.lastIndexOf('=');pos>=0;pos=pos===0?-1:node.data.lastIndexOf('=',pos-1)){
    const end=offset+pos+1,start=text.lastIndexOf('\n',end-2)+1;
    if(!/^[ \t\u200b]*=$/.test(text.slice(start,end))||!/^[ \t\u200b]*(?:\n|$)/.test(text.slice(end)))continue;
    if(r.comparePoint(node,pos+1)>0)continue;
    const gap=document.createRange();gap.setStart(node,pos+1);gap.setEnd(r.startContainer,r.startOffset);
    if(!/^[ \t\u200b]*$/.test(gap.toString())||gap.cloneContents().querySelector('br,div,p,li,[data-smart-total]'))continue;
    const amounts=smartTotalChain(text.slice(0,start),totals.filter(t=>t.offset<start)).amounts;if(!amounts.length)return false;
    const model={amounts:amounts.map(raw=>({raw,excluded:false})),operators:amounts.slice(1).map(()=>'+')};
    const atom=smartAtom(model);const replace=document.createRange();replace.setStart(node,pos);replace.setEnd(r.startContainer,r.startOffset);replace.deleteContents();replace.insertNode(atom);
    const tail=document.createTextNode('\u200b');atom.after(tail);caretAfter(tail);return true;
   }
  }
  return false;
 }
 host.addEventListener('input',e=>{if(!e.isComposing&&!e.target.closest?.('[data-audio-id]')){if(!e.inputType||e.inputType.startsWith('insert'))insertSmartTotal();changed();}});
 host.addEventListener('compositionend',()=>{insertSmartTotal();changed();});
 host.addEventListener('paste',e=>{
  e.preventDefault();const text=e.clipboardData?.getData('text/plain')||'';
  // insertText preserves the native keyboard's undo stack and caret.
  const s=selection(),r=s?.rangeCount?s.getRangeAt(0):null;if(!inside(r))return;
  if(!r.collapsed&&[...host.querySelectorAll('[data-audio-id]')].some(n=>r.intersectsNode(n)))return;
  if(document.execCommand?.('insertText',false,text))return;
  r.deleteContents();const n=document.createTextNode(text);r.insertNode(n);caretAfter(n);changed();
 });
 host.addEventListener('beforeinput',e=>{
  if(e.inputType?.startsWith('format')){e.preventDefault();return;}
  if(e.inputType==='insertFromDrop'){e.preventDefault();return;}
  const s=selection(),r=s?.rangeCount?s.getRangeAt(0):null;if(!inside(r))return;
  if(!r.collapsed){if([...host.querySelectorAll('[data-audio-id]')].some(n=>r.intersectsNode(n)))e.preventDefault();return;}
  if(!e.inputType?.startsWith('delete'))return;
  const backwards=e.inputType.includes('Backward'),node=r.startContainer,offset=r.startOffset;
  let adjacent=node.nodeType===3?(backwards&&/^\u200b*$/.test(node.data.slice(0,offset))?node.previousSibling:!backwards&&offset===node.length?node.nextSibling:null):node.childNodes[backwards?offset-1:offset];
  while(backwards&&adjacent?.nodeType===Node.TEXT_NODE&&/^\u200b*$/.test(adjacent.data))adjacent=adjacent.previousSibling;
  if(adjacent?.dataset?.audioId)e.preventDefault();
  if(adjacent?.hasAttribute?.('data-smart-total')){e.preventDefault();adjacent.remove();changed();return;}
  if(backwards&&adjacent?.hasAttribute?.('data-note-math-result')){
   const expression=adjacent.previousSibling;
   if(expression?.nodeType!==Node.TEXT_NODE||!expression.data.endsWith('='))return;
   e.preventDefault();
   expression.deleteData(expression.length-1,1);
   caretAfter(expression);
   adjacent.remove();
   changed();
  }
 });
 host.addEventListener('keydown',e=>{if(e.key==='Escape'&&cancelMove()){e.preventDefault();e.stopPropagation();}});
 window.addEventListener('blur',cancelMove);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelMove();});
 return {
  bindAudio,cancelMove,refreshSmartTotals,
  renderMath(){
   refreshSmartTotals();
   const stale=new Set(host.querySelectorAll('[data-note-math-result]'));
   const anchors=[];
   const text=readNoteContent(host,(node,offset)=>anchors.push({node,offset})).map(part=>part.text??'').join('');
   let index=anchors.length-1;
   for(const result of noteMathResults(text).reverse()){
    while(index>=0&&anchors[index].offset>=result.offset)index--;
    if(index<0)break;
    const {node,offset}=anchors[index];
    const position=result.offset-offset;
    if(node.nodeValue[position-1]!=='=')continue;
    const existing=position===node.length&&node.nextSibling?.hasAttribute?.('data-note-math-result')?node.nextSibling:null;
    const marker=existing||document.createElement('span');
    const output=' '+result.text+(/^[^\s]/.test(text.slice(result.offset))?' ':'');
    if(marker.textContent!==output)marker.textContent=output;
    if(existing){
     stale.delete(marker);
     continue;
    }
    marker.dataset.noteMathResult='';
    marker.contentEditable='false';
    const s=selection(),range=s?.rangeCount?s.getRangeAt(0):null;
    const atEquals=range?.collapsed&&range.startContainer===node&&range.startOffset===position;
    node.splitText(position).before(marker);
    if(atEquals)caretAfter(marker);
   }
   for(const marker of stale)marker.remove();
  },
  read:attachments=>normalizeNoteContent(readNoteContent(host),attachments),
  focusEnd(){host.focus({preventScroll:true});const r=document.createRange();r.selectNodeContents(host);r.collapse(false);const s=selection();s?.removeAllRanges();s?.addRange(r);},
 };
}
