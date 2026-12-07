// Notes store text and audio positions as data, never editable HTML.
const formatKeys=['size','b','i','u','s'];
const isColor=value=>/^#[0-9a-f]{6}$/i.test(value||'');
function normalizeFormat(format){
 const size=['h1','h2','body'].includes(format?.size)?format.size:null;
 return {...(isColor(format?.background)?{background:format.background}:{}),...Object.fromEntries(formatKeys.flatMap(k=>k==='size'?(size?[[k,size]]:[]):format?.[k]===true?[[k,true]]:[]))};
}
export function applyNoteFormat(node,format){
 const f=normalizeFormat(format);
 node.style.fontSize={h1:'1.65em',h2:'1.3em',body:'1em'}[f.size]||'';
 node.style.fontWeight=f.b||f.size==='h1'||f.size==='h2'?'700':'';
 node.style.fontStyle=f.i?'italic':'';
 node.style.textDecorationLine=[f.u?'underline':'',f.s?'line-through':''].filter(Boolean).join(' ');
}
export function makeNoteText(part){
 const text=document.createTextNode(part.text);
 if(!part.format)return text;
 let node=text;
 for(const [key,tag] of [['b','b'],['i','i'],['u','u'],['s','strike']]){
  if(part.format[key]){const wrapper=document.createElement(tag);wrapper.append(node);node=wrapper;}
 }
 if(part.format.size){
  const font=document.createElement('font');
  font.size={h1:'6',h2:'5',body:'3'}[part.format.size];
  font.append(node);node=font;
 }
 if(part.format.background){
  const section=document.createElement('span');
  section.dataset.noteBackground=part.format.background;
  section.style.backgroundColor=part.format.background;
  section.append(node);node=section;
 }
 return node;
}
export function normalizeNoteContent(parts,attachments=[]){
 const allowed=new Set(attachments.filter(m=>m.type==='audio').map(m=>m.id)),seen=new Set(),out=[];
 for(const part of parts||[]){
  if(part?.type==='text'&&typeof part.text==='string'){
   const text=part.text.replace(/\u200b/g,'');if(!text)continue;
   const format=normalizeFormat(part.format),hasFormat=Object.keys(format).length>0,previous=out.at(-1);
   if(previous?.type==='text'&&JSON.stringify(previous.format||{})===JSON.stringify(format))previous.text+=text;
   else out.push({type:'text',text,...(hasFormat?{format}:{})});
  }else if(part?.type==='check'&&typeof part.text==='string'){
   out.push({type:'check',text:part.text,checked:part.checked===true});
  }else if(part?.type==='audio'&&allowed.has(part.id)&&!seen.has(part.id)){seen.add(part.id);out.push({type:'audio',id:part.id});}
 }
 return out;
}
export function noteContent(note){
 if(Array.isArray(note.content))return normalizeNoteContent(note.content,note.attachments);
 const audio=(note.attachments||[]).filter(m=>m.type==='audio'),parts=[];
 if(note.body)parts.push({type:'text',text:note.body+(audio.length&&!note.body.endsWith('\n')?'\n':'')});
 audio.forEach((m,i)=>{if(i)parts.push({type:'text',text:'\n'});parts.push({type:'audio',id:m.id});});
 if(note.bodyAfter)parts.push({type:'text',text:(audio.length?' ':'')+note.bodyAfter});
 return normalizeNoteContent(parts,note.attachments);
}
export function contentText(parts){return parts.map(p=>p.type==='text'?p.text:p.type==='check'?'\n'+p.text+'\n':'').join('');}
// Preserve browser-created paragraph breaks, but do not read player labels.
export function readNoteContent(host,onText,onSmart){
 const out=[];let offset=0;const text=(value,node,format)=>{if(value){if(node)onText?.(node,offset);out.push({type:'text',text:value,...(format&&Object.keys(format).length?{format}:{})});offset+=value.length;}};
 const block=node=>node?.nodeType===1&&/^(DIV|P|LI)$/.test(node.tagName)&&!node.dataset?.audioId;
 function children(parent,format){
  const nodes=[...parent.childNodes].filter(node=>!node.hasAttribute?.('data-note-math-result'));
  // A solitary BR inside an empty browser paragraph is a caret placeholder.
  if(parent!==host&&block(parent)&&nodes.length===1&&nodes[0].tagName==='BR')return;
  nodes.forEach((node,i)=>{if(i&&(block(node)||block(nodes[i-1])))text('\n');walk(node,format);});
 }
 function walk(node,format){
  if(node.nodeType===3){text(node.nodeValue,node,format);return;}
  if(node.nodeType!==1)return;
  if(node.hasAttribute?.('data-note-math-result'))return;
  if(node.hasAttribute?.('data-smart-total')){onSmart?.(node,offset);text(node.dataset.smartTotal,null,format);return;}
  if(node.dataset?.noteInlineCheck!==undefined){
   out.push({type:'check',text:node.querySelector('input[type=text]').value,checked:node.querySelector('input[type=checkbox]').checked});
   if(onText){out.push({type:'text',text:'\n'});offset++;}
   return;
  }
  if(node.dataset?.audioId){out.push({type:'audio',id:node.dataset.audioId});return;}
  if(node.tagName==='BR'){text('\n');return;}
  const next={...format};
  if(isColor(node.dataset?.noteBackground))next.background=node.dataset.noteBackground;
  const mark={B:'b',STRONG:'b',I:'i',EM:'i',U:'u',S:'s',STRIKE:'s',DEL:'s'}[node.tagName];
  if(mark)next[mark]=true;
  if(node.tagName==='FONT'){
   const size={'6':'h1','5':'h2','3':'body'}[node.getAttribute('size')];
   if(size)next.size=size;
  }
  children(node,next);
 }
 children(host,{});return out;
}

// Color tags are stored verbatim, so editing or removing a tag never loses note content.
export function noteColorLayout(parts,palette,{sideBySide:allowColumns=true}={}){
 const segments=[];let source='';
 for(const part of parts||[]){
  const value=part.type==='text'?part.text:'\uFFFC';
  segments.push({part,start:source.length,end:source.length+value.length});
  source+=value;
 }
 const tokens=[...source.matchAll(/\[(\/?)([a-z]+|#[0-9a-f]{6})\]/gi)].filter(match=>/^#/.test(match[2])||Object.hasOwn(palette,match[2].toLowerCase()));
 const slice=(start,end)=>segments.flatMap(({part,start:a,end:b})=>{
  if(b<=start||a>=end)return [];
  return part.type==='text'?[{...part,text:part.text.slice(Math.max(0,start-a),Math.min(b,end)-a)}]:[part];
 });
 const groups=[];let cursor=0,lastClose=-1,hasColors=false;
 const plain=(start,end)=>{if(start<end)groups.push([{parts:slice(start,end)}]);};
 for(let i=0;i<tokens.length-1;i++){
  const open=tokens[i],close=tokens[i+1];
  if(open[1]||!close[1]||open[2].toLowerCase()!==close[2].toLowerCase())continue;
  const between=source.slice(cursor,open.index),sideBySide=allowColumns&&lastClose===cursor&&/^[ \t]*$/.test(between);
  if(!sideBySide)plain(cursor,open.index);
  let start=open.index+open[0].length,end=close.index;
  if(source[start]==='\n')start++;
  if(end>start&&source[end-1]==='\n')end--;
  const key=open[2].toLowerCase(),cell={color:key.startsWith('#')?key:palette[key],parts:slice(start,end)};
  if(sideBySide)groups.at(-1).push(cell);else groups.push([cell]);
  cursor=close.index+close[0].length;lastClose=cursor;hasColors=true;i++;
 }
 if(!hasColors)return null;
 plain(cursor,source.length);
 return groups.filter(group=>group.some(cell=>cell.color||cell.parts.some(part=>part.type!=='text'||part.text.trim())));
}

export function checklistColorParts(items,palette){
 return (items||[]).flatMap(item=>{
  const original=item.text||'';
  const tags=[...original.matchAll(/\[(\/?)([a-z]+|#[0-9a-f]{6})\]/gi)].filter(match=>match[2].startsWith('#')||Object.hasOwn(palette,match[2].toLowerCase()));
  let text=original;
  for(const match of tags.slice().reverse())text=text.slice(0,match.index)+text.slice(match.index+match[0].length);
  if(tags.length&&!text.trim()&&!item.divider)return [{type:'text',text:original+'\n'}];
  const row={type:'check',text:tags.length?text.trim():text,checked:!!item.checked,itemId:item.id,format:item.format,divider:item.divider};
  if(!tags.length)return [row,{type:'text',text:'\n'}];
  // An opening tag on a row includes that row; a closing tag includes it too.
  const before=[],after=[];
  for(const tag of tags){
   if(!tag[1])before.push(tag[0]);else after.push(tag[0]);
  }
  if(before.length&&after.length&&tags[0][1]){
   // A divider marks the end of the preceding section.
   if(item.divider)return [row,{type:'text',text:tags.map(tag=>tag[0]).join(' ')+'\n'}];
   // A closing/opening pair starts the next section on this row.
   return [{type:'text',text:tags.map(tag=>tag[0]).join(' ')},row,{type:'text',text:'\n'}];
  }
  return [{type:'text',text:before.join(' ')},row,{type:'text',text:after.join(' ')+'\n'}];
 });
}

// Resolve colors in stored order, including completed rows and blank entries.
export function checklistRowColors(items,palette,fallback,enabled=true){
 const rows=new Map();let active=fallback,hasColors=false,last=fallback;
 for(const item of items||[]){
  const raw=item.text||'';
  const tags=[...raw.matchAll(/\[(\/?)([a-z]+|#[0-9a-f]{6})\]/gi)].filter(m=>m[2].startsWith('#')||Object.hasOwn(palette,m[2].toLowerCase()));
  let color=active;
  const transition=tags.findIndex((tag,i)=>tag[1]&&tags[i+1]&&!tags[i+1][1]&&/^\s*$/.test(raw.slice(tag.index+tag[0].length,tags[i+1].index)));
  const resolve=tag=>tag[2].startsWith('#')?tag[2].toLowerCase():palette[tag[2].toLowerCase()];
  let split=transition>=0?[resolve(tags[transition]),resolve(tags[transition+1])]:null;
  for(const token of tags){
   const key=token[2].toLowerCase(),value=key.startsWith('#')?key:palette[key];
   hasColors=true;
   if(!token[1]){active=value;if(!item.divider||!tags[0][1])color=value;}
   else active=fallback;
  }
  if(isColor(item.format?.background)){color=item.format.background;split=null;hasColors=true;}
  const text=raw.replace(/\[(\/?)([a-z]+|#[0-9a-f]{6})\]/gi,(tag,slash,key)=>key.startsWith('#')||Object.hasOwn(palette,key.toLowerCase())?'':tag);
  rows.set(item.id,{color:enabled?color:fallback,...(enabled&&split?{split}:{}),text:tags.length?text.trim():text});last=enabled?(split?.[1]||color):fallback;
 }
 return {rows,hasColors:enabled&&hasColors,last,active:enabled?active:fallback};
}

// Recognized tags only: leave unrelated bracketed content untouched.
export function stripNoteColorTags(text,palette){
 return String(text||'').replace(/\[(\/?)([a-z]+|#[0-9a-f]{6})\]/gi,(tag,slash,key)=>key.startsWith('#')||Object.hasOwn(palette,key.toLowerCase())?'':tag);
}
export function noteCardBackground(note,palette){
 const fallback=palette[note.color]||palette.white||'#ffffff';
 if(note.multiColorBackground===false)return fallback;
 const raw=note.kind==='list'?(note.items||[]).map(item=>item.text||'').join('\n'):[note.body||'',note.bodyAfter||''].join('\n');
 const found=[];
 for(const match of raw.matchAll(/\[([a-z]+|#[0-9a-f]{6})\]/gi)){
  const key=match[1].toLowerCase(),color=key.startsWith('#')?key:Object.hasOwn(palette,key)?palette[key]:null;
  if(color&&!found.includes(color.toLowerCase()))found.push(color.toLowerCase());
 }
 if(!found.length)return fallback;
 if(found.length===1)return found[0];
 return 'linear-gradient(to bottom, '+found.join(', ')+')';
}


// Full-width text sections: a transition belongs to one row, split top/bottom.
export function noteSectionRows(parts,palette,fallback,enabled){
 const lines=[];let line=[];
 const flush=()=>{lines.push(line);line=[];};
 for(const part of parts||[]){
  if(part.type!=='text'){if(line.length)flush();line.push(part);flush();continue;}
  const chunks=part.text.split('\n');
  chunks.forEach((text,i)=>{if(i)flush();if(text)line.push({...part,text});});
 }
 if(line.length)flush();
 const source=lines.map((parts,id)=>({id,text:parts.map(p=>p.text||'').join(''),format:parts.find(p=>p.format?.background)?.format}));
 const layout=checklistRowColors(source,palette,fallback,enabled);
 return lines.map((parts,id)=>{
  const {color,split}=layout.rows.get(id);
  return [{color,...(split?{split}:{}),parts:parts.map(part=>part.text===undefined?part:{...part,text:stripNoteColorTags(part.text,palette)})}];
 });
}
