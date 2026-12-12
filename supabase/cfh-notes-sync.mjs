import {spaceDirection} from './cfh-notes-model.mjs';
import {repairLegacyChecklist} from './cfh-notes-repair.mjs';
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)
 ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);

// Merge independent note fields and checklist rows against their common saved version.
export function mergeNote(base,local,remote){
 if(canonical(local)===canonical(base))return remote;
 if(canonical(remote)===canonical(base)||local==null||remote==null||base==null)return local;
 const result={...remote};
 for(const key of new Set([...Object.keys(base),...Object.keys(local)])){
  if(canonical(local[key])===canonical(base[key]))continue;
  if(key==='items'&&Array.isArray(local.items)&&Array.isArray(remote.items)){
   const b=new Map((base.items||[]).map(x=>[x.id,x])),l=new Map(local.items.map(x=>[x.id,x])),r=new Map(remote.items.map(x=>[x.id,x]));
   const order=canonical([...l.keys()])===canonical([...b.keys()])?[...r.keys(),...l.keys()]:[...l.keys(),...r.keys()];
   // Keep concurrent additions immediately before their permanent space marker.
   if(local.permanentSpace===true||remote.permanentSpace===true){
    const remoteOrder=[...r.keys()];
    for(const [idx,id] of remoteOrder.entries()){
     if(b.has(id)||l.has(id))continue;
     const following=remoteOrder.slice(idx+1).find(next=>b.has(next)||l.has(next));
     const preceding=remoteOrder.slice(0,idx).reverse().find(next=>b.has(next)||l.has(next));
     const explicit=r.get(id)?.spaceAnchorId;
     const down=explicit?spaceDirection(r.get(explicit))==='down':preceding&&r.get(preceding)?.spaceMarker&&spaceDirection(r.get(preceding))==='down';
     const anchor=explicit||(down?preceding:following);
     if(!anchor||!r.get(anchor)?.spaceMarker||!order.includes(anchor)||(!down&&spaceDirection(r.get(anchor))==='down'))continue;
     const at=order.indexOf(id);if(at>=0)order.splice(at,1);
     const atAnchor=order.indexOf(anchor);
     if(down){let offset=1;while(offset+atAnchor<order.length&&remoteOrder.slice(remoteOrder.indexOf(anchor)+1,idx).includes(order[atAnchor+offset]))offset++;order.splice(atAnchor+offset,0,id);}else order.splice(atAnchor,0,id);
    }
   }
   result.items=[...new Set(order)].map(id=>mergeNote(b.get(id),l.get(id),r.get(id))).filter(Boolean);
  }else if(local[key]===undefined)delete result[key];else result[key]=local[key];
 }
 return result;
}

// Apply checkbox fields independently of text, preserving live row identities.
export function mergeRemoteChecks(base,draft,remote){
 const previous=new Map((base.items||[]).map(item=>[item.id,item]));
 const incoming=new Map((remote.items||[]).map(item=>[item.id,item]));
 const changed=[];
 for(const item of draft.items||[]){
  const prior=previous.get(item.id),next=incoming.get(item.id);
  if(!prior||!next)continue;
  if(!!item.checked===!!prior.checked&&!!next.checked!==!!prior.checked){
   item.checked=!!next.checked;
   if('pinInCompleted' in next)item.pinInCompleted=next.pinInCompleted;
   prior.checked=item.checked;
   if('pinInCompleted' in next)prior.pinInCompleted=next.pinInCompleted;
   changed.push(item.id);
  }
 }
 return changed;
}

export function createNotesSync(key,{changed,status,localMedia}){
 const cache=key+':sync';
 function load(name,fallback){
  try{return JSON.parse(localStorage.getItem(name))??fallback;}catch{return fallback;}
 }
 let state=load(cache,null);
 if(!state){
  const notes=load(key,[]).filter(note=>typeof note?.id==='string');
  const prefs=Object.fromEntries(['labels','order'].map(name=>[name,load(key+':'+name,null)]).filter(([,value])=>value!==null));
  const pending=Object.fromEntries([...notes.map(note=>[note.id,note]),...Object.entries(prefs).map(([name,value])=>['@'+name,value])]
   .map(([id,payload])=>[id,{payload,removed:[],seed:true}]));
  state={notes,prefs,pending};
 }
 let client,owner,busy=false,again=false,timer,firstQueued=0,retryTimer,retryDelay=1000,realtimeReady=false,channel=null,needsPull=true,lastStatus='Sync pending';
 function report(value){lastStatus=value;status(value);}
 const uploaded=new Set();
 const historyClosures=new Map();
 let remoteEpoch=0;
 const bucket=()=>client.storage.from('cfh-note-media');
 const path=id=>owner+'/'+id;
 function commit(next){
  localStorage.setItem(cache,JSON.stringify(next));
  state=next;
 }
 function schedule(immediate=false,pull=false){
  if(pull)needsPull=true;
  if(!client||!navigator.onLine)return;
  clearTimeout(timer);
  if(document.hidden){firstQueued=0;if(Object.keys(state.pending).length)void sync();return;}
  const now=Date.now();
  if(!firstQueued)firstQueued=now;
  const entries=Object.values(state.pending);
  const wait=!needsPull&&entries.length?Math.max(0,Math.min(...entries.map(e=>e.notBefore||0))-now):0;
  timer=setTimeout(()=>{firstQueued=0;void sync();},Math.max(wait,immediate?0:150));
 }
 function retry(){
  if(retryTimer||!navigator.onLine||document.hidden)return;
  retryTimer=setTimeout(()=>{retryTimer=null;schedule(true);},retryDelay);
  retryDelay=Math.min(retryDelay*2,60000);
 }
 function wake(){
  clearTimeout(retryTimer);retryTimer=null;retryDelay=1000;schedule(true,true);
 }
 const originals=load(key,[]);
 function repairNotes(notes){
  return notes.map(note=>{
   const result=repairLegacyChecklist(note,Array.isArray(originals)?originals:[]);
   if(result.changed){
    const backupKey=key+':checklist-repair-backups-v1',backups=load(backupKey,{});
    if(!backups[note.id]){backups[note.id]=note;localStorage.setItem(backupKey,JSON.stringify(backups));}
   }
   return result.note;
  });
 }
 function saveNotes(notes,{typing=false}={}){
  notes=repairNotes(structuredClone(notes));
  const before=new Map(state.notes.map(note=>[note.id,note]));
  const after=new Map(notes.map(note=>[note.id,note]));
  const pending={...state.pending};
  for(const id of new Set([...before.keys(),...after.keys()])){
   const old=before.get(id),note=after.get(id);
   if(canonical(old)===canonical(note))continue;
   const keep=new Set((note?.attachments||[]).map(media=>media.id));
   const removed=[...(pending[id]?.removed||[]),...(old?.attachments||[]).map(media=>media.id)];
   pending[id]={base:pending[id]?.base??old??null,payload:note??null,notBefore:typing?Date.now()+2000:0,removed:[...new Set(removed.filter(media=>!keep.has(media)))]};
  }
  if(canonical(notes)===canonical(state.notes))return;
  commit({...state,notes,pending});
  report('Sync pending');
  schedule();
 }
 async function sync(){
  if(!client||!navigator.onLine){report('Sync pending');return;}
  if(busy){again=true;return;}
  clearTimeout(retryTimer);retryTimer=null;
  const pull=(needsPull||!realtimeReady)&&!document.hidden;
  if(pull)needsPull=false;
  if(!pull&&!Object.keys(state.pending).length&&!historyClosures.size)return;
  busy=true;report('Syncing…');
  try{
   const table=()=>client.from('cfh_notes');
   for(const [id,entry] of Object.entries(state.pending)){
    if(!document.hidden&&(entry.notBefore||0)>Date.now())continue;
    try{
     for(const media of entry.payload?.attachments||[]){
      if(uploaded.has(media.id))continue;
      const blob=await localMedia(media.id);
      if(!blob)continue;
      const {error}=await bucket().upload(path(media.id),blob,{contentType:blob.type||'application/octet-stream'});
      if(error&&Number(error.statusCode)!==409&&!['Duplicate','ResourceAlreadyExists','KeyAlreadyExists'].includes(error.error))throw error;
      uploaded.add(media.id);
     }
     if(state.pending[id]!==entry)continue;
     const {error}=await table().upsert({owner_id:owner,id,payload:entry.payload},{ignoreDuplicates:!!entry.seed});
     if(error)throw error;
     if(entry.removed.length){
      const {error:removeError}=await bucket().remove(entry.removed.map(path));
      if(removeError)throw removeError;
     }
     if(state.pending[id]===entry){
      const pending={...state.pending};
      delete pending[id];
      commit({...state,pending});
     }
    }catch(error){console.warn('Note upload:',error.message);}
   }
   for(const [id,request] of historyClosures){
    if(state.pending[id])continue;
    const {error}=await client.rpc('cfh_flush_checklist_history',{p_note_id:id});
    if(error)throw error;
    if(historyClosures.get(id)===request)historyClosures.delete(id);
   }
   if(!pull){
    report(Object.keys(state.pending).length||!navigator.onLine?'Sync pending':'Synced');
    if(Object.keys(state.pending).length){if(Object.values(state.pending).every(e=>(e.notBefore||0)>Date.now()))schedule();else retry();}else retryDelay=1000;
    return;
   }
   const epoch=remoteEpoch;
   const remote=new Map();
   for(let offset=0;;offset+=250){
    const {data,error}=await table().select('id,payload').eq('owner_id',owner).order('id').range(offset,offset+249);
    if(error)throw error;
    for(const row of data)remote.set(row.id,row.payload);
    if(data.length<250)break;
   }
   if(epoch!==remoteEpoch){needsPull=true;again=true;return;}
   for(const [id,entry] of Object.entries(state.pending))remote.set(id,entry.payload);
   const notes=[],prefs={};
   for(const [id,payload] of remote){
    if(id.startsWith('@'))prefs[id.slice(1)]=payload;
    else if(payload)notes.push(payload);
   }
   const repaired=repairNotes(notes),pending={...state.pending};
   for(let index=0;index<notes.length;index++)if(repaired[index]!==notes[index]){
    pending[repaired[index].id]={payload:repaired[index],removed:[]};again=true;
   }
   const updated=canonical(repaired)!==canonical(state.notes)||canonical(prefs)!==canonical(state.prefs);
   commit({notes:repaired,prefs,pending});
   report(Object.keys(pending).length||!navigator.onLine?'Sync pending':'Synced');
   if(updated)changed();
   if(Object.keys(pending).length)retry();else retryDelay=1000;
  }catch(error){
   if(pull)needsPull=true;
   console.warn('Notes sync:',error.message);
   report('Sync pending');retry();
  }finally{
   busy=false;
   if(again){again=false;schedule();}
  }
 }
 const repaired=repairNotes(state.notes);
 if(repaired.some((note,index)=>note!==state.notes[index]))saveNotes(repaired);
 return {
  read:()=>structuredClone(state.notes),
  getStatus:()=>lastStatus,
  saveNotes,
  flushChecklistHistory(id){
   if(!id)return;
   historyClosures.set(id,Symbol());
   schedule(true);
  },
  flush(){
   const pending={...state.pending};
   for(const [id,entry] of Object.entries(pending))if(entry.notBefore)pending[id]={...entry,notBefore:0};
   commit({...state,pending});schedule(true);
  },
  pref:name=>state.prefs[name],
  savePref(name,value){
   commit({...state,prefs:{...state.prefs,[name]:value},pending:{...state.pending,['@'+name]:{payload:value,removed:[]}}});
   report('Sync pending');schedule();
  },
  async download(id){
   if(!client||!navigator.onLine)return;
   const {data,error}=await bucket().download(path(id));
   if(!error)return data;
  },
  start(connection,id){
   if(client)return;
   client=connection;owner=id;
   function disconnect(){if(channel){const old=channel;channel=null;realtimeReady=false;client.removeChannel?.(old);}}
   function connect(){
    if(channel||document.hidden||!navigator.onLine)return;
    const current=client.channel('cfh-notes:'+owner);channel=current;
    current.on('postgres_changes',{event:'*',schema:'public',table:'cfh_notes',filter:'owner_id=eq.'+owner},event=>{
     if(channel!==current||document.hidden)return;
     const row=event?.new;
     const local=row?.id?.startsWith('@')?state.prefs[row.id.slice(1)]:state.notes.find(n=>n.id===row?.id);
     if(row?.id&&canonical(row.payload)===canonical(local??null))return;
     if(!row?.id){schedule(false,true);return;}
     remoteEpoch++;
     const pending={...state.pending},prefs={...state.prefs};
     let notes=state.notes;
     if(row.id.startsWith('@')){
      if(!pending[row.id])prefs[row.id.slice(1)]=row.payload;
     }else{
      let payload=row.payload;
      if(pending[row.id]){
       const entry=pending[row.id];
       payload=mergeNote(entry.base,entry.payload,payload);
       pending[row.id]={...entry,base:row.payload,payload};
      }
      notes=repairNotes([...notes.filter(n=>n.id!==row.id),...(payload?[payload]:[])]);
     }
     commit({notes,prefs,pending});changed();
     if(pending[row.id])schedule();
    }).subscribe(result=>{if(channel!==current)return;realtimeReady=result==='SUBSCRIBED';if(realtimeReady)wake();});
   }
   window.addEventListener('online',()=>{connect();if(document.hidden){if(Object.keys(state.pending).length)void sync();}else wake();});
   window.addEventListener('offline',()=>{disconnect();clearTimeout(timer);firstQueued=0;clearTimeout(retryTimer);retryTimer=null;report('Sync pending');});
   function suspend(){disconnect();clearTimeout(timer);firstQueued=0;clearTimeout(retryTimer);retryTimer=null;if(Object.keys(state.pending).length&&navigator.onLine)void sync();}
   document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else{connect();wake();}});
   window.addEventListener('pagehide',suspend);
   // Realtime is primary; only reconcile periodically in the foreground.
   setInterval(()=>{if(!document.hidden&&!realtimeReady)schedule(false,true);},15000);
   setInterval(()=>{if(!document.hidden&&realtimeReady)schedule(false,true);},300000);
   connect();
   wake();
  }
 };
}
