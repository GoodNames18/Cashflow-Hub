import test from 'node:test';
import assert from 'node:assert/strict';
import {createNotesSync} from '../../supabase/cfh-notes-sync.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('sync status waits for database confirmation and stays pending offline or on failure',async()=>{
 const old=Object.fromEntries(['localStorage','navigator','window','document','setTimeout','clearTimeout','setInterval'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const data=new Map(),events={},timers=[],statuses=[];let finish,fail=false;
 try{
  const define=(key,value)=>Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  define('localStorage',{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)});
  define('navigator',{onLine:true});define('window',{addEventListener:(k,fn)=>events[k]=fn});define('document',{hidden:false,addEventListener(){}});
  define('setTimeout',fn=>{timers.push(fn);return timers.length;});define('clearTimeout',()=>{});define('setInterval',()=>{});
  const rows=[];
  const client={channel(){return {on(){return this;},subscribe(){}};},from(){return {
   upsert(row){return new Promise(resolve=>{finish=()=>{if(!fail)rows.push({id:row.id,payload:row.payload});resolve({error:fail?Error('upload failed'):null});};});},
   select(){return {eq(){return this;},order(){return this;},range:async()=>({data:rows,error:null})};}
  };}};
  const sync=createNotesSync('test-notes',{status:s=>statuses.push(s),changed(){},localMedia(){}});
  sync.start(client,'owner');sync.saveNotes([{id:'a',title:'first'}]);assert.equal(sync.getStatus(),'Sync pending');
  timers.at(-1)();assert.equal(sync.getStatus(),'Syncing…');assert.ok(!statuses.includes('Synced'));
  finish();await tick();assert.equal(sync.getStatus(),'Synced');
  navigator.onLine=false;events.offline();assert.equal(sync.getStatus(),'Sync pending');
  sync.saveNotes([{id:'a',title:'second'}]);timers.at(-1)();await tick();assert.equal(sync.getStatus(),'Sync pending');
  navigator.onLine=true;fail=true;events.online();timers.at(-1)();assert.equal(sync.getStatus(),'Syncing…');finish();await tick();assert.equal(sync.getStatus(),'Sync pending');
  fail=false;events.online();timers.at(-1)();finish();await tick();assert.equal(sync.getStatus(),'Synced');
 }finally{for(const [key,descriptor]of Object.entries(old)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
});

test('realtime local edits avoid full reads, background flush disconnects, resume reconciles',async t=>{
 const old=Object.fromEntries(['localStorage','navigator','window','document','setTimeout','clearTimeout','setInterval'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 t.after(()=>{for(const [key,d] of Object.entries(old)){if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];}});
 const define=(key,value)=>Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 const data=new Map(),win=new EventTarget(),doc=new EventTarget(),timers=new Map(),rows=new Map();let id=0,reads=0,writes=0,disconnects=0,signal;
 doc.hidden=false;define('localStorage',{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)});
 define('navigator',{onLine:true});define('window',win);define('document',doc);
 define('setTimeout',fn=>{timers.set(++id,fn);return id;});define('clearTimeout',id=>timers.delete(id));define('setInterval',()=>{});
 const run=async()=>{const list=[...timers.values()];timers.clear();for(const fn of list)fn();await tick();};
 const client={channel(){return {on(_a,_b,fn){signal=fn;return this;},subscribe(fn){fn('SUBSCRIBED');return this;}};},removeChannel(){disconnects++;},from(){return {
  async upsert(row){writes++;rows.set(row.id,{id:row.id,payload:row.payload});signal?.({new:row});return {error:null};},
  select(){reads++;return {eq(){return this;},order(){return this;},range:async()=>({data:[...rows.values()],error:null})};}
 };}};
 const sync=createNotesSync('delta',{changed(){},status(){},localMedia(){}});
 sync.start(client,'owner');await run();assert.equal(reads,1);
 sync.saveNotes([{id:'a',title:'one'}]);await run();assert.equal(writes,1);assert.equal(reads,1);
 sync.saveNotes([{id:'a',title:'one'}]);await run();assert.equal(writes,1);
 sync.saveNotes([{id:'a',title:'two'}]);doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));await tick();
 assert.equal(writes,2);assert.equal(reads,1);assert.equal(disconnects,1);
 rows.set('b',{id:'b',payload:{id:'b',title:'remote'}});
 doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));await run();assert.equal(reads,2);assert.equal(sync.read().find(n=>n.id==='b').title,'remote');
});

test('concurrent edits merge independent checklist rows and independent fields',async()=>{
 const {mergeNote}=await import('../../supabase/cfh-notes-sync.mjs');
 const base={id:'a',title:'old',items:[{id:'1',text:'one',checked:false},{id:'2',text:'two',checked:false}]};
 const local=structuredClone(base),remote=structuredClone(base);
 local.items[0].checked=true;
 remote.items[1].text='changed';remote.items.push({id:'3',text:'new',checked:false});
 const merged=mergeNote(base,local,remote);
 assert.equal(merged.items[0].checked,true);assert.equal(merged.items[1].text,'changed');assert.equal(merged.items[2].id,'3');
 remote.items[0].text='edited';assert.deepEqual(mergeNote(base,local,remote).items[0],{id:'1',text:'edited',checked:true});
});

test('typing saves locally without aliasing and uploads only the final entry after two seconds',async t=>{
 const keys=['localStorage','navigator','window','document','setTimeout','clearTimeout','setInterval'];
 const old=Object.fromEntries(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const originalNow=Date.now;let now=10000;
 t.after(()=>{Date.now=originalNow;for(const [k,d] of Object.entries(old)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 Date.now=()=>now;
 const define=(k,v)=>Object.defineProperty(globalThis,k,{value:v,writable:true,configurable:true});
 let id=0,signal;const timers=new Map(),data=new Map(),rows=new Map(),writes=[];
 const doc=new EventTarget();doc.hidden=false;
 define('localStorage',{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)});
 define('window',new EventTarget());define('document',doc);define('navigator',{onLine:true});
 define('setTimeout',(fn,ms)=>{timers.set(++id,{fn,due:now+ms});return id;});define('clearTimeout',k=>timers.delete(k));define('setInterval',()=>{});
 const advance=async ms=>{now+=ms;for(const [k,v] of [...timers])if(v.due<=now){timers.delete(k);v.fn();}await tick();};
 const client={channel(){return {on(a,b,fn){signal=fn;return this;},subscribe(fn){fn('SUBSCRIBED');}};},from(){return {
 async upsert(row){writes.push(structuredClone(row.payload));rows.set(row.id,row);signal({new:row});return {error:null};},
 select(){return {eq(){return this;},order(){return this;},range:async()=>({data:[...rows.values()],error:null})};}
 };}};
 const sync=createNotesSync('typing',{changed(){},status(){},localMedia(){}});
 sync.start(client,'owner');await advance(0);
 const draft={id:'note',kind:'list',items:[{id:'r',text:'1,500',checked:false}]};
 sync.saveNotes([draft],{typing:true});await advance(500);
 draft.items[0].text='1,500 ';assert.equal(sync.read()[0].items[0].text,'1,500');
 sync.saveNotes([draft],{typing:true});await advance(500);
 draft.items[0].text='1,500 Vergel';sync.saveNotes([draft],{typing:true});
 assert.equal(JSON.parse(data.get('typing:sync')).notes[0].items[0].text,'1,500 Vergel');
 await advance(1999);assert.equal(writes.length,0);
 await advance(1);assert.equal(writes.length,1);assert.equal(writes[0].items[0].text,'1,500 Vergel');
 draft.items[0].text='1,500 Vergel paid';sync.saveNotes([draft],{typing:true});sync.flush();await advance(0);
 assert.equal(writes.length,2);assert.equal(writes[1].items[0].text,'1,500 Vergel paid');
});

test('remote checkbox updates preserve the active row object and unsent text',async()=>{
 const {mergeRemoteChecks,mergeNote}=await import('../../supabase/cfh-notes-sync.mjs');
 const base={items:[{id:'a',text:'1500',checked:false},{id:'b',text:'other',checked:false}]};
 const draft=structuredClone(base),remote=structuredClone(base),active=draft.items[0];
 active.text='1500 Vergel';remote.items[0].checked=true;remote.items[1].checked=true;
 assert.deepEqual(mergeRemoteChecks(base,draft,remote),['a','b']);
 assert.equal(draft.items[0],active);assert.equal(active.text,'1500 Vergel');assert.equal(active.checked,true);
 assert.equal(mergeNote(base,draft,remote).items[0].text,'1500 Vergel');
 remote.items[1].checked=false;
 assert.deepEqual(mergeRemoteChecks(base,draft,remote),['b']);assert.equal(draft.items[1].checked,false);
});
