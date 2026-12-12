import {parseCashbackRows,cashbackSummary,roundMoney} from './cfh-cashback-model.mjs';
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const peso=n=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n);
const activityActions={Added:'added',Edited:'edited',Deleted:'deleted',Restored:'restored'};
const activityChannels={gcash:'GCash',maya:'Maya',cash:'Cash',bank:'Bank'};
const activityNames={Notes:'Note',Calendar:'Calendar entry',Settings:'Setting',Investments:'Investment',Installments:'Installment',Cashback:'Cashback',Sync:'Sync'};
function activityIcon(category){return ({Notes:'✎',Transactions:'₱',Calendar:'▦',Settings:'⚙',Sync:'↻'})[category]||'•';}
export function activityText(row){
 const action=Object.hasOwn(activityActions,row.action)?activityActions[row.action]:'updated';
 if(row.category==='Transactions'){
  const current=row.action==='Deleted'?row.before_data:row.after_data;
  const rawChannel=String(current?.category??'').trim().toLowerCase();
  const channel=Object.hasOwn(activityChannels,rawChannel)?activityChannels[rawChannel]:'Transaction';
  const amount=current?.amount;
  if(typeof amount!=='number'||!Number.isFinite(amount))return channel+' '+action;
  const format=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:0,maximumFractionDigits:2});
  const previous=row.before_data?.amount;
  const change=row.action==='Edited'&&typeof previous==='number'&&Number.isFinite(previous)&&previous!==amount;
  return channel+' · '+(change?format.format(previous)+' → '+format.format(amount)+' edited':format.format(amount)+' '+action);
 }
 if(row.category==='Calendar'){
  if(row.label==='Calendar task'||row.label==='Calendar event')return row.label+' '+action;
  return 'Calendar updated';
 }
 if(row.category==='Sync'&&['Offline','Online','Sync failed','Sync recovered'].includes(row.action))return row.action;
 return (Object.hasOwn(activityNames,row.category)?activityNames[row.category]:'Activity')+' '+action;
}
const activityStyles=`
.cfh-global-dialog.cfh-activity-feed{position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100%;max-height:none;box-sizing:border-box;border-radius:0;padding:calc(12px + env(safe-area-inset-top,0px)) max(16px,calc((100% - 540px)/2)) calc(16px + env(safe-area-inset-bottom,0px));color:#1B1844;background:var(--card,#fff);overscroll-behavior:contain}
.cfh-activity-feed header{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;min-height:48px}
.cfh-activity-feed header h2{margin:0;text-align:center;font-size:20px}
.cfh-activity-feed header button{width:44px;min-height:44px;margin:0;padding:0;background:transparent;border:0;font-size:28px}
.cfh-activity-filters{display:flex;gap:6px;overflow-x:auto;padding-block:8px}
.cfh-activity-feed .cfh-activity-filters button{width:auto;flex:none;min-height:40px;padding:6px 12px;border-radius:20px;background:#fff;font-size:13px}
.cfh-activity-feed .cfh-activity-filters button[aria-pressed="true"]{background:#00F8B9;border-color:#00F8B9}
.cfh-activity-feed input[type=date]{display:block;width:auto;max-width:100%;min-height:38px}
.cfh-activity-feed [role=status]:empty{display:none}
.cfh-activity-feed h3{margin:18px 0 4px;font-size:16px}
.cfh-activity-feed article{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:9px;align-items:center;min-height:48px;padding:7px 0;box-sizing:border-box;font-size:14px}
.cfh-activity-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#dcfbf1;font-size:16px}
.cfh-activity-feed time{color:#59556d;font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
`;
export function mountGlobalFeatures(client,owner,queue){if(document.getElementById('cfhActivityButton'))return;
 const style=el('style');style.textContent='.cfh-global-dialog{width:min(94vw,520px);max-height:85dvh;border:0;border-radius:20px;padding:20px;color:var(--text,#1b1844);background:var(--card,#fff);overflow:auto}.cfh-global-dialog::backdrop{background:#1b184466}.cfh-global-dialog input,.cfh-global-dialog select,.cfh-global-dialog button,.cfh-cashback-inline input,.cfh-cashback-inline select,.cfh-cashback-inline button{box-sizing:border-box;width:100%;margin:5px 0;padding:10px;border:1px solid #ddd;border-radius:10px;background:var(--card,#fff);color:inherit}.cfh-global-dialog button,.cfh-cashback-inline button{background:#00F8B9;color:#1b1844;font-weight:600}.cfh-global-dialog article,.cfh-cashback-inline article{padding:12px 0;border-bottom:1px solid #ddd;overflow-wrap:anywhere}.cfh-global-dialog pre{white-space:pre-wrap;font-size:12px}.cfh-global-dialog small,.cfh-cashback-inline small{display:block;color:var(--muted,#666)}';style.textContent+=activityStyles;document.head.append(style);
 function button(label,fn){const b=el('button',label);b.type='button';b.onclick=fn;return b;}
 function dialog(title){const d=el('dialog');d.className='cfh-global-dialog';d.setAttribute('aria-label',title);d.append(el('h2',title),button('Close',()=>d.close()));d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d;}
 window.cfhHandleGlobalFeaturesBack=()=>{const d=document.querySelector('.cfh-global-dialog[open]');if(!d)return false;d.close();return true;};
 const settings=document.getElementById('cfhMorePage');const card=el('details');card.className='cfh-calendar-card cfh-settings-list';const summary=el('summary','Activity History');summary.id='cfhActivityButton';card.append(summary);settings?.append(card);summary.onclick=e=>{e.preventDefault();openHistory();};
 async function openHistory(){
  const d=el('dialog');
  d.className='cfh-global-dialog cfh-activity-feed';
  d.setAttribute('aria-labelledby','cfhActivityTitle');
  const header=el('header');
  const back=button('‹',()=>d.close());
  back.setAttribute('aria-label','Back to Settings');
  const title=el('h2','Activity History');
  title.id='cfhActivityTitle';
  header.append(back,title);
  const filters=el('div');
  filters.className='cfh-activity-filters';
  filters.setAttribute('role','group');
  filters.setAttribute('aria-label','Activity category');
  const categories=[['All',''],['Notes','Notes'],['Money','Transactions'],['Calendar','Calendar'],['Settings','Settings'],['Investments','Investments'],['Installments','Installments'],['Sync','Sync'],['Cashback','Cashback']];
  let selected='',before=null,token=0,lastDay='';
  const date=el('input');
  date.type='date';
  date.setAttribute('aria-label','Filter by date');
  const status=el('p');
  status.setAttribute('role','status');
  const list=el('div');
  const more=button('Load more',()=>load(false));
  more.hidden=true;
  for(const [name,value] of categories){
   const chip=button(name,()=>{
    selected=value;
    for(const b of filters.children)b.setAttribute('aria-pressed',String(b===chip));
    void load();
   });
   chip.setAttribute('aria-pressed',String(!value));
   filters.append(chip);
  }
  d.append(header,filters,date,status,list,more);
  d.addEventListener('close',()=>{token++;d.remove();summary.focus();});
  document.body.append(d);
  d.showModal();
  const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
  const headingFormat=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',month:'long',day:'numeric',year:'numeric'});
  const timeFormat=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true});
  async function load(reset=true){
   const t=++token;
   if(reset){before=null;lastDay='';list.replaceChildren();}
   more.hidden=true;
   status.textContent='Loading…';
   let q=client.from('cfh_global_activity').select('id,occurred_at,category,action,label,before_data,after_data').eq('owner_id',owner).order('id',{ascending:false}).limit(50);
   if(before)q=q.lt('id',before);
   if(selected)q=q.eq('category',selected);
   if(date.value){
    const start=new Date(date.value+'T00:00:00+08:00');
    q=q.gte('occurred_at',start.toISOString()).lt('occurred_at',new Date(+start+86400000).toISOString());
   }
   let data,error;
   try{({data,error}=await q);}catch(e){error=e;}
   if(t!==token)return;
   if(error||!data){status.textContent='History unavailable. Try again online.';more.hidden=reset;return;}
   status.textContent=data.length?'':reset?'No activity found.':'End of activity.';
   more.hidden=data.length<50;
   const now=Date.now();
   for(const row of data){
    const time=new Date(row.occurred_at);
    if(!Number.isFinite(+time))continue;
    const day=dayFormat.format(time);
    if(day!==lastDay){
     lastDay=day;
     list.append(el('h3',day===dayFormat.format(now)?'Today':day===dayFormat.format(now-86400000)?'Yesterday':headingFormat.format(time)));
    }
    const article=el('article');
    const mark=el('span',activityIcon(row.category));
    mark.className='cfh-activity-icon';
    mark.setAttribute('aria-hidden','true');
    const timestamp=el('time',timeFormat.format(time));
    timestamp.dateTime=time.toISOString();
    article.append(mark,el('strong',activityText(row)),timestamp);
    list.append(article);
   }
   before=data.at(-1)?.id??before;
  }
  date.onchange=()=>void load();
  void load();
 }
 let failed=false;queue?.onChange(()=>{const next=!!queue.error;if(next!==failed){failed=next;void client.rpc('cfh_log_sync_event',{p_action:next?'Sync failed':'Sync recovered'});}});window.addEventListener('online',()=>void client.rpc('cfh_log_sync_event',{p_action:'Online'}));
 function mountCashback(d){d.className='cfh-cashback-inline';d.append(el('h2','8.88% Cashback Tracker'));const status=el('p','Loading…'),cycle=el('select'),totals=el('div'),list=el('div');let rows=[],live=false,editing=null;const sync=button('Sync Google Sheets',()=>refresh());d.append(status,sync,cycle,totals);const form=el('form');const date=el('input'),amount=el('input'),description=el('input'),valid=el('select');date.type='date';date.required=true;date.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date());amount.type='number';amount.step='.01';amount.required=true;amount.placeholder='Amount';description.placeholder='Merchant / description';description.required=true;for(const val of ['Valid','Not valid'])valid.append(el('option',val));const save=el('button','Add transaction');save.type='submit';form.append(date,amount,description,valid,save);d.append(form,list);save.disabled=true;
 function render(){const cycles=parseCashbackRows(rows);const selected=cycles.find(c=>String(c.id)===cycle.value)||cycles.at(-1);list.replaceChildren();totals.replaceChildren();if(!selected)return;const s=cashbackSummary(selected.rows);totals.append(el('strong','Cashback '+peso(s.capped)+' / ₱1,250'),el('p','Spend '+peso(s.spend)+' · Remaining eligible spend '+peso(s.remaining)),el('small',selected.status||'Not marked received'));for(const r of [...selected.rows].reverse()){const a=el('article');a.append(el('strong',r.description||'Transaction'),el('p',r.date+' · '+peso(r.amount)+' · '+peso(r.cashback)),el('small',r.status));if(live&&['Valid','Not valid'].includes(r.status))a.append(button('Edit',()=>{editing=r.row;date.value=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:new Date(r.date).toISOString().slice(0,10);amount.value=r.amount;description.value=r.description;valid.value=r.status;save.textContent='Save changes';form.scrollIntoView({block:'nearest'});}));list.append(a);}}
 function setRows(v){rows=v;const cycles=parseCashbackRows(rows);cycle.replaceChildren();for(const c of [...cycles].reverse()){const o=el('option',c.date+' · '+(c.status||'Unconfirmed'));o.value=String(c.id);cycle.append(o);}render();}cycle.onchange=render;
 async function refresh(){sync.disabled=true;try{const {data,error}=await client.functions.invoke('cfh-cashback',{body:{action:'read'}});if(error||!data?.rows)throw Error('Google Sheets authorization required or unavailable');live=true;setRows(data.rows);status.textContent='Synced with Google Sheets';}catch{live=false;const {data}=await client.from('cfh_cashback_snapshot').select('rows,updated_at').eq('owner_id',owner).maybeSingle();if(data)setRows(data.rows);status.textContent='Google Sheets not connected · Showing imported snapshot (read-only)';}finally{save.disabled=!live;sync.disabled=false;}}
 form.onsubmit=async e=>{e.preventDefault();if(!live)return;save.disabled=true;try{const {data,error}=await client.functions.invoke('cfh-cashback',{body:{action:editing?'edit':'add',row:editing,expected:editing?rows[editing-1]:null,date:date.value,amount:Number(amount.value),description:description.value,status:valid.value}});if(error||!data?.rows)throw Error('Save could not be verified. Refresh before retrying.');setRows(data.rows);editing=null;save.textContent='Add transaction';amount.value=description.value='';status.textContent='Saved to Google Sheets';void client.rpc('cfh_log_sync_event',{p_action:'Cashback saved'});}catch(e){status.textContent=e.message;live=false;}finally{save.disabled=!live;}};void refresh();}
 function attachCashback(){
  const page=document.getElementById('cfhCashPage'),panel=document.getElementById('moneyPanel-eastwest');
  if(!page||!panel||page.hidden||panel.hidden||panel.querySelector('.cfh-cashback-inline'))return;
  panel.querySelector('.money-card-empty')?.remove();
  const section=el('section');panel.append(section);mountCashback(section);
 }
 const observe=new MutationObserver(attachCashback);
 observe.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 attachCashback();
}
