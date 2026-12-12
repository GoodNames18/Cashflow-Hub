import { createNotificationReader } from '../supabase/functions/cfh-push/kernel.ts';
function key(date){return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');}
function idFor(value){let n=2166136261;for(const char of value)n=Math.imul(n^char.charCodeAt(0),16777619);return (n>>>0)%2147483646+1;}
const issuerIcons = [
 [/^metrobank\b/i, 'metrobank'], [/^(rcbc|rizal commercial banking)\b/i, 'rcbc'],
 [/^china\s?bank\b/i, 'chinabank'], [/^union\s?bank\b/i, 'unionbank'],
 [/^east\s?west\b/i, 'eastwest'], [/^atome\b/i, 'atome'],
 [/^(bpi|bank of the philippine islands)\b/i, 'bpi'], [/^(bdo|banco de oro)\b/i, 'bdo'], [/^security\s?bank\b/i, 'security_bank'],
 [/^hsbc\b/i, 'hsbc'], [/^(pnb|philippine national bank)\b/i, 'pnb'], [/^(aub|asia united bank)\b/i, 'aub'], [/^maya\b/i, 'maya'],
];
function issuerIcon(title){
 if (!/ — (Statement|Due date)$/i.test(title)) return null;
 const issuer=issuerIcons.find(([prefix])=>prefix.test(title));
 return issuer?'cfh_bank_'+issuer[1]:null;
}
function addExDividendJobs(jobs,snapshot,now){
 const saved=snapshot['cfh-ex-dividend-reminders-v1'];
 if(!saved)return;
 let rows;
 try{rows=JSON.parse(saved);}catch{return;}
 if(!Array.isArray(rows))return;
 const seen=new Set();
 for(const row of rows.slice(0,400)){
  if(!row||!(/^[A-Z0-9][A-Z0-9.-]{0,11}$/).test(row.symbol)||!(/^\d{4}-\d{2}-\d{2}$/).test(row.exDate))continue;
  const day=Date.parse(row.exDate+'T00:00:00Z');
  if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==row.exDate)continue;
  const id='ex-dividend:'+row.symbol+':'+row.exDate;
  if(seen.has(id))continue;
  seen.add(id);
  let prior=day-86400000;
  while([0,6].includes(new Date(prior).getUTCDay()))prior-=86400000;
  const at=new Date(prior+3600000); // 09:00 Manila = 01:00 UTC.
  if(at<=now)continue;
  const stamp=at.getTime();
  if(!jobs.has(stamp))jobs.set(stamp,{at,entries:[]});
  const title=row.symbol+' · Ex-dividend reminder';
  const body='Ex-date: '+row.exDate+'. Review the stock and market schedule.';
  jobs.get(stamp).entries.push({entry:{id,title,date:row.exDate,page:'crypto',body},before:1});
 }
}
export function reminderJobs(snapshot,now=new Date()){
  const jobs=new Map(),used=new Set(),visibleIds=new Set(),seen=new Set(),entriesForDate=createNotificationReader(snapshot);
  // Refilled whenever the app opens or a synced schedule changes.
  for(let offset=0;offset<=400;offset++){
   const occurrence=new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset);
   for(const entry of entriesForDate(key(occurrence))){
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time||''))continue;
    for(const before of entry.days){
     if(!Number.isInteger(before)||before<0||before>7)continue;
     const [h,m]=entry.time.split(':').map(Number),at=new Date(occurrence.getFullYear(),occurrence.getMonth(),occurrence.getDate()-before,h,m);
     if(at<=now)continue;
     const stamp=at.getTime(),identity=JSON.stringify([entry.id,entry.date,before,stamp]);if(seen.has(identity))continue;seen.add(identity);
     if(!jobs.has(stamp))jobs.set(stamp,{at,entries:[]});
     jobs.get(stamp).entries.push({entry,before});
    }
   }
  }
  addExDividendJobs(jobs,snapshot,now);
  // Keep one wake-up per time; Android publishes each item as its own notification.
  const notifications=Array.from(jobs.values()).sort((a,b)=>a.at-b.at).slice(0,400).map(job=>{
   const titles=job.entries.map(({entry,before})=>entry.body||entry.title+' · '+(before===0?'Today':before+' days before'));
   let id=idFor('cfh|'+job.at.toISOString());while(used.has(id))id=id%2147483646+1;used.add(id);
   const items=job.entries.map(({entry,before},index)=>{
    let visibleId=-idFor(JSON.stringify(['cfh-item',job.at.toISOString(),entry.id,entry.date,before]));
    while(visibleIds.has(visibleId))visibleId=visibleId===-2147483646?-1:visibleId-1;
    visibleIds.add(visibleId);
    const largeIcon=issuerIcon(entry.title);
    return {id:visibleId,title:entry.title,body:titles[index],...(largeIcon?{largeIcon}:{})};
   });
   return {id,title:job.entries.length===1?job.entries[0].entry.title:'Cashflow Hub · '+job.entries.length+' reminders',body:titles.join('\n'),largeBody:titles.join('\n'),smallIcon:'ic_stat_reminder',largeIcon:(items.length===1&&items[0].largeIcon)||'cfh_app_icon',channelId:'cfh-reminders',schedule:{at:job.at,allowWhileIdle:true},extra:{page:job.entries.every(({entry})=>entry.page==='crypto')?'crypto':'calendar',...(items.length>1?{cfhItems:items}:{})}};
  });
  return notifications;
}
