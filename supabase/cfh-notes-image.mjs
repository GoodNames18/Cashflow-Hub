import {nameTotals} from './cfh-notes-tools.mjs';
import {noteContent,checklistRowColors,noteSectionRows,stripNoteColorTags} from './cfh-notes-content.mjs';
import {displayNoteMath,checklistMathResults,displayMathResults} from './cfh-notes-math.mjs';

const pause=()=>new Promise(resolve=>setTimeout(resolve,0));

// Render from note data so offscreen rows are included and editor controls never appear.
export async function createNoteImage(note,background,loadMedia,palette={}){
 const width=480,pad=24,commands=[],bands=[],probe=document.createElement('canvas'),ctx=probe.getContext('2d');
 if(!ctx)throw Error('Image export is unavailable.');
 let y=pad,ticks=0;
 const exportItems=(note.items||[]).map((item,index)=>({...item,id:item.id??'export-row-'+index}));
 const listLayout=note.kind==='list'?checklistRowColors(exportItems,palette,background,note.multiColorBackground===true):null;
 const textParts=note.kind==='list'?null:noteContent(note);
 const textLayout=textParts?noteSectionRows(textParts,palette,background,note.multiColorBackground===true):null;
 const visible=exportItems.filter(item=>!item.checked&&(item.divider||item.text?.trim()));
 const first=listLayout?(listLayout.rows.get(visible[0]?.id)?.split?.[0]||listLayout.rows.get(visible[0]?.id)?.color):textLayout?.[0]?.[0]?.color;
 let lastColor=first||background;
 function band(top,bottom,color,x=0,w=width){if(bottom>top)bands.push({top,bottom,color:color||background,x,w});}
const resources=[];let canvas;
 async function breathe(){if(++ticks%24===0)await pause();}
 try{
 function text(value,format={},indent=0){
  const size=format.size==='h1'?30:format.size==='h2'?25:19,line=size*1.45;
  ctx.font=`${format.i?'italic ':''}${format.b||format.size==='h1'||format.size==='h2'?'700':'400'} ${size}px Arial`;
  const font=ctx.font,max=width-pad*2-indent;
  for(const paragraph of String(value).split('\n')){
   let row='';
   function flush(){commands.push({type:'text',text:row,x:pad+indent,y,font,size,format});y+=line;row='';}
   for(const word of paragraph.split(/(\s+)/)){
    if(ctx.measureText(row+word).width<=max){row+=word;continue;}
    if(row.trim())flush();
    for(const char of word){if(ctx.measureText(row+char).width>max&&row)flush();row+=char;}
   }
   flush();
  }
 }
 if(note.title){text(note.title,{size:'h1',b:true});y+=16;}
 for(const media of note.attachments||[]){
  if(media.type!=='image')continue;
  const blob=await loadMedia(media.id);if(!blob)throw Error('An attached image is unavailable.');
  let image;
  if(typeof createImageBitmap==='function'){
   image=await createImageBitmap(blob,{resizeWidth:width-pad*2,resizeQuality:'medium'});resources.push(()=>image.close());
  }else{
   const url=URL.createObjectURL(blob);image=new Image();resources.push(()=>{image.src='';URL.revokeObjectURL(url);});
   await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('An attached image could not be read.'));image.src=url;});
  }
  const h=(width-pad*2)*(image.height||image.naturalHeight)/(image.width||image.naturalWidth);
  commands.push({type:'image',image,x:pad,y,w:width-pad*2,h});y+=h+16;await breathe();
 }
 if(note.kind==='list'){
  const cleanItems=exportItems.map(item=>({...item,text:listLayout.rows.get(item.id)?.text||''}));const totals=nameTotals(cleanItems),calculations=checklistMathResults(cleanItems);
  band(0,y,lastColor);
  for(const item of cleanItems){await breathe();if(item.checked||(!item.divider&&!item.text?.trim()&&!listLayout.rows.get(item.id)?.split))continue;
   const info=listLayout.rows.get(item.id),start=y;
   if(item.divider){commands.push({type:'divider',y:y+12});y+=28;}
   else{commands.push({type:'box',x:pad,y:y+4});text(displayMathResults(item.text,calculations.get(item.id))+(totals.has(item.id)?' ('+totals.get(item.id)+')':''),item.format||{},32);y+=10;}
   if(info?.split){const middle=(start+y)/2;band(start,middle,info.split[0]);band(middle,y,info.split[1]);lastColor=info.split[1];}else{lastColor=info?.color||background;band(start,y,lastColor);}

  }
 }else{
  // Adjacent spans retain their style and share a line until an explicit newline.
  band(0,y,lastColor);
  const lineHeight=44;
  for(const group of textLayout||[[{parts:textParts}]]){
   const start=y,cellWidth=width/group.length,ends=[];
   for(const [index,cell] of group.entries()){
   y=start;const left=index*cellWidth+pad,right=(index+1)*cellWidth-pad;let x=left;
   for(const part of cell.parts){
   if(part.type==='audio'){if(x!==left){y+=lineHeight;x=left;}commands.push({type:'text',text:'♫ Recording',x:left,y,font:'400 19px Arial',size:19,format:{}});y+=lineHeight;continue;}
   if(part.type==='check'){if(part.checked)continue;if(x!==left){y+=lineHeight;x=left;}commands.push({type:'box',x:left,y:y+4});x=left+32;}
   await breathe();const f=part.format||{},size=f.size==='h1'?30:f.size==='h2'?25:19;
   const font=`${f.i?'italic ':''}${f.b||f.size==='h1'||f.size==='h2'?'700':'400'} ${size}px Arial`;ctx.font=font;
   for(const token of displayNoteMath(stripNoteColorTags(part.text,palette)).split(/(\n|\s+)/)){
    if(token.includes('\n')){for(const c of token){if(c==='\n'){y+=lineHeight;x=left;}}continue;}
    const tokenWidth=ctx.measureText(token).width;
    if(tokenWidth<=right-left){if(x+tokenWidth>right){y+=lineHeight;x=left;}commands.push({type:'text',text:token,x,y,font,size,format:f});x+=tokenWidth;}
    else{let run='';const flush=()=>{if(run){commands.push({type:'text',text:run,x,y,font,size,format:f});x+=ctx.measureText(run).width;run='';}};
     for(const char of token){if(x+ctx.measureText(run+char).width>right){flush();y+=lineHeight;x=left;}run+=char;}flush();}
    await breathe();
   }
   if(part.type==='check'){y+=lineHeight;x=left;}
   }ends.push(y+lineHeight);
   }
   y=Math.max(...ends);
   for(const [index,cell] of group.entries()){if(cell.split){const mid=(start+y)/2;band(start,mid,cell.split[0],index*cellWidth,cellWidth);band(mid,y,cell.split[1],index*cellWidth,cellWidth);}else band(start,y,cell.color||background,index*cellWidth,cellWidth);}
   lastColor=group.at(-1)?.split?.[1]||group.at(-1)?.color||background;
  }
 }
 band(y,y+pad,lastColor);
 const height=Math.ceil(y+pad),scale=Math.min(1,Math.sqrt(4000000/(width*height)),8192/height);
 if(scale<.5)throw Error('This note is too long for a single image.');
 await pause();canvas=document.createElement('canvas');canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
 const out=canvas.getContext('2d');if(!out)throw Error('Image export is unavailable.');out.scale(scale,scale);out.fillStyle=background;out.fillRect(0,0,width,height);for(const b of bands){out.fillStyle=b.color;out.fillRect(b.x,b.top,b.w,b.bottom-b.top);}out.fillStyle='#1e1a42';out.strokeStyle='#1e1a42';out.lineWidth=1.5;out.textBaseline='top';
 for(const c of commands){
  await breathe();
  if(c.type==='image'){out.drawImage(c.image,c.x,c.y,c.w,c.h);continue;}
  if(c.type==='box'){out.strokeRect(c.x,c.y,19,19);continue;}
  if(c.type==='divider'){out.beginPath();out.moveTo(pad,c.y);out.lineTo(width-pad,c.y);out.stroke();continue;}
  out.font=c.font;out.fillText(c.text,c.x,c.y);
  const end=c.x+out.measureText(c.text).width;
  for(const offset of [c.format.u?c.size*1.08:null,c.format.s?c.size*.55:null])if(offset!==null){out.beginPath();out.moveTo(c.x,c.y+offset);out.lineTo(end,c.y+offset);out.stroke();}
 }
 return await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Image encoding took too long. Please try again.')),15000);
  try{canvas.toBlob(blob=>{clearTimeout(timer);if(blob?.size>8)resolve(blob);else reject(Error('The image was empty. No file was saved.'));},'image/png');}
  catch(error){clearTimeout(timer);reject(error);}
 });
 }finally{if(canvas){canvas.width=1;canvas.height=1;}probe.width=1;probe.height=1;for(const release of resources)release();}
}

