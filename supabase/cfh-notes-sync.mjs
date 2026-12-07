import {repairLegacyChecklist} from './cfh-notes-repair.mjs';
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)
 ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);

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
  timer=setTimeout(()=>{firstQueued=0;void sync();},immediate?0:Math.min(150,Math.max(0,750-(now-firstQueued))));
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
 function saveNotes(notes){
  notes=repairNotes(notes);
  const before=new Map(state.notes.map(note=>[note.id,note]));
  const after=new Map(notes.map(note=>[note.id,note]));
  const pending={...state.pending};
  for(const id of new Set([...before.keys(),...after.keys()])){
   const old=before.get(id),note=after.get(id);
   if(canonical(old)===canonical(note))continue;
   const keep=new Set((note?.attachments||[]).map(media=>media.id));
   const removed=[...(pending[id]?.removed||[]),...(old?.attachments||[]).map(media=>media.id)];
   pending[id]={payload:note??null,removed:[...new Set(removed.filter(media=>!keep.has(media)))]};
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
  if(!pull&&!Object.keys(state.pending).length)return;
  busy=true;report('Syncing…');
  try{
   const table=()=>client.from('cfh_notes');
   for(const [id,entry] of Object.entries(state.pending)){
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
   if(!pull){
    report(Object.keys(state.pending).length||!navigator.onLine?'Sync pending':'Synced');
    if(Object.keys(state.pending).length)retry();else retryDelay=1000;
    return;
   }
   const remote=new Map();
   for(let offset=0;;offset+=250){
    const {data,error}=await table().select('id,payload').eq('owner_id',owner).order('id').range(offset,offset+249);
    if(error)throw error;
    for(const row of data)remote.set(row.id,row.payload);
    if(data.length<250)break;
   }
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
     schedule(false,true);
    }).subscribe(result=>{if(channel!==current)return;realtimeReady=result==='SUBSCRIBED';if(realtimeReady)wake();});
   }
   window.addEventListener('online',()=>{connect();if(document.hidden){if(Object.keys(state.pending).length)void sync();}else wake();});
   window.addEventListener('offline',()=>{disconnect();clearTimeout(timer);firstQueued=0;clearTimeout(retryTimer);retryTimer=null;report('Sync pending');});
   function suspend(){disconnect();clearTimeout(timer);firstQueued=0;clearTimeout(retryTimer);retryTimer=null;if(Object.keys(state.pending).length&&navigator.onLine)void sync();}
   document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else{connect();wake();}});
   window.addEventListener('pagehide',suspend);
   // Realtime is primary; only reconcile periodically in the foreground.
   setInterval(()=>{if(!document.hidden&&!realtimeReady)schedule(false,true);},60000);
   setInterval(()=>{if(!document.hidden&&realtimeReady)schedule(false,true);},300000);
   connect();
   wake();
  }
 };
}
