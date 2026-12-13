import {parseCashbackRows,cashbackSummary,roundMoney} from './cfh-cashback-model.mjs';
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const peso=n=>new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n);
const activityActions={Added:'added',Edited:'edited',Deleted:'deleted',Restored:'restored'};
const activityChannels={gcash:'GCash',maya:'Maya',cash:'Cash',bank:'Bank'};
const activityNames={Notes:'Note',Calendar:'Calendar entry',Settings:'Setting',Investments:'Investment',Installments:'Installment',Cashback:'Cashback',Sync:'Sync'};
function activityIcon(category){return ({Notes:'✎',Transactions:'₱',Calendar:'▦',Settings:'⚙',Sync:'↻'})[category]||'•';}
function moneyFlowExpense(row){
 if(row.category!=='Transactions'||row.label!=='money_flow')return null;
 const current=row.action==='Deleted'?row.before_data:row.after_data;
 const category=typeof current?.category==='string'?current.category.trim():'';
 if(!category||category.toLowerCase()==='income')return null;
 const description=typeof current?.description==='string'?current.description.trim():'';
 return {description,category};
}
export function activitySubtitle(row){
 const expense=moneyFlowExpense(row);
 if(expense)return 'Money Flow · Expenses · '+expense.category;
 if(row.category!=='Transactions'||!Object.hasOwn(historyTabs,row.label))return '';
 const current=(row.action==='Deleted'?row.before_data:row.after_data)??row.before_data;
 const category=String(current?.category??'').trim();
 return [historyTabs[row.label],category].filter(Boolean).join(' · ');
}
export function activityText(row){
 const action=Object.hasOwn(activityActions,row.action)?activityActions[row.action]:'updated';
 if(row.category==='Transactions'){
  const current=(row.action==='Deleted'?row.before_data:row.after_data)??row.before_data;
  const rawChannel=String(current?.category??'').trim().toLowerCase();
  const expense=moneyFlowExpense(row);
  const description=String(current?.description??'').trim();
  const category=String(current?.category??'').trim();
  const knownChannel=Object.hasOwn(activityChannels,rawChannel)?activityChannels[rawChannel]:'';
  const tab=Object.hasOwn(historyTabs,row.label)?historyTabs[row.label]:'';
  const channel=expense?(expense.description||expense.category):
   (row.label==='cash_in_out'&&knownChannel?knownChannel:description||knownChannel||category||tab||'Transaction');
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
const historyTabs={cash_in_out:'Cash In/Out',life_log:'Life Log',twice_as_nyce:'TwiceAsNyce',printing:'Printing',money_flow:'Money Flow',konek2card:'Konek2Card',rental:'Rental'};
const calendarFields={title:'Title',date:'Date',time:'Time',allDay:'All-day',deadline:'Deadline',repeat:'Repeat',repeatInterval:'Repeat interval',repeatUnit:'Repeat unit',repeatUntil:'Repeat until',notes:'Notes'};
function activityDetails(row){
 const before=row.before_data||{},after=row.after_data||{};
 const details=[];
 const compare=(key,label,format=String)=>{
  const previous=before[key],next=after[key];
  const display=value=>value===null||value===undefined||value===''?'—':format(value);
  if(row.action==='Edited'&&previous!==next)details.push([label,display(previous)+' → '+display(next)]);
  else{
   const value=row.action==='Deleted'?previous:next??previous;
   if(value!==null&&value!==undefined&&value!=='')details.push([label,display(value)]);
  }
 };
 if(row.category==='Transactions'){
  if(Object.hasOwn(historyTabs,row.label))details.push(['Money tab',historyTabs[row.label]]);
  compare('category','Category');
  compare('description','Description');
  compare('amount','Amount',v=>typeof v==='number'?peso(v):String(v));
 }
 if(row.category==='Calendar')for(const [key,label] of Object.entries(calendarFields)){
  if(row.action!=='Edited'||key==='title'||before[key]!==after[key])compare(key,label,v=>typeof v==='boolean'?(v?'Yes':'No'):String(v));
 }
 if(row.category==='Notes'){
  const fields=after.note_id?after:before;
  if(fields.note_id){
   if(fields.locked)return [['Note','Locked note']];
   const changes=[fields.title_changed&&'Title',fields.text_changed&&'Text',fields.checklist_changed&&'Checklist'].filter(Boolean);
   return [['Note','Checking note title…'],...(row.action==='Edited'&&changes.length?[['Changed',changes.join(', ')]]:[])];
  }
 }
 return details;
}
const activityStyles=`
.cfh-global-dialog.cfh-activity-feed{position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100%;max-height:none;box-sizing:border-box;border-radius:0;padding:calc(12px + env(safe-area-inset-top,0px)) max(16px,calc((100% - 540px)/2)) calc(16px + env(safe-area-inset-bottom,0px));color:#1B1844;background:var(--card,#fff);overscroll-behavior:contain}
.cfh-activity-feed .cfh-activity-header{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;min-height:48px}
.cfh-activity-feed .cfh-activity-header h2{margin:0;text-align:center;font-size:20px}
.cfh-activity-feed .cfh-activity-header button{width:44px;min-height:44px;margin:0;padding:0;background:transparent;border:0;font-size:28px}
.cfh-activity-filters{display:flex;gap:6px;overflow-x:auto;padding-block:8px}
.cfh-activity-feed .cfh-activity-filters button{width:auto;flex:none;min-height:40px;padding:6px 12px;border-radius:20px;background:#fff;font-size:13px}
.cfh-activity-feed .cfh-activity-filters button[aria-pressed="true"]{background:#00F8B9;border-color:#00F8B9}
.cfh-activity-date-row{display:flex;align-items:center;gap:8px;min-width:0;margin:2px 0 10px}
.cfh-activity-date-picker{position:relative;display:flex;align-items:center;min-width:0;flex:0 1 auto;min-height:40px;padding:0 12px;border:1px solid #ddd;border-radius:10px;white-space:nowrap;font-size:13px;cursor:pointer}
.cfh-activity-date-picker:focus-within{outline:2px solid #1B1844;outline-offset:2px}
.cfh-activity-feed .cfh-activity-date-picker input[type=date]{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.cfh-activity-feed .cfh-activity-date-row button{width:auto;min-height:40px;margin:0;background:transparent;font-size:13px}
.cfh-activity-feed .cfh-activity-date-row button[hidden]{display:none}
.cfh-activity-feed .cfh-activity-note-status{grid-column:1 / -1;margin:0;font-size:13px}

.cfh-activity-feed [role=status]:empty{display:none}
.cfh-activity-feed h3{margin:18px 0 4px;font-size:16px}
.cfh-activity-feed article{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:9px;align-items:center;min-height:48px;padding:7px 0;box-sizing:border-box;font-size:14px}
.cfh-activity-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#dcfbf1;font-size:16px}
.cfh-activity-feed details{border-bottom:1px solid #ddd}
.cfh-activity-feed details>summary{display:grid;grid-template-columns:32px minmax(0,1fr) auto 12px;gap:9px;align-items:center;min-height:48px;padding:7px 0;box-sizing:border-box;font-size:14px;list-style:none;cursor:pointer}
.cfh-activity-feed details>summary::-webkit-details-marker{display:none}
.cfh-activity-feed details>summary::after{content:'›';text-align:center}
.cfh-activity-feed details[open]>summary::after{transform:rotate(90deg)}
.cfh-activity-feed dl{margin:0 0 10px 41px;font-size:13px;display:grid;grid-template-columns:minmax(76px,auto) minmax(0,1fr);gap:6px 10px}
.cfh-activity-feed dt{font-weight:600}.cfh-activity-feed dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}
.cfh-activity-summary-copy{min-width:0;overflow-wrap:anywhere}
.cfh-activity-summary-copy small{margin-top:2px;font-size:12px;line-height:1.3}
.cfh-activity-feed time{color:#59556d;font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
`;
export function mountGlobalFeatures(client,owner,queue){if(document.getElementById('cfhActivityButton'))return;
 const style=el('style');style.textContent='.cfh-cashback-progress{display:block;width:100%;min-width:0;height:12px;margin:0;appearance:none;-webkit-appearance:none;border:none;border-radius:999px;overflow:hidden;background:#e4e6eb}.cfh-cashback-progress::-webkit-progress-bar{background:#e4e6eb}.cfh-cashback-progress::-webkit-progress-value{background:#00F8B9;border-radius:999px}.cfh-cashback-progress::-moz-progress-bar{background:#00F8B9;border-radius:999px}.cfh-global-dialog{width:min(94vw,520px);max-height:85dvh;border:0;border-radius:20px;padding:20px;color:var(--text,#1b1844);background:var(--card,#fff);overflow:auto}.cfh-global-dialog::backdrop{background:#1b184466}.cfh-global-dialog input,.cfh-global-dialog select,.cfh-global-dialog button,.cfh-cashback-inline input,.cfh-cashback-inline select,.cfh-cashback-inline button{box-sizing:border-box;width:100%;margin:5px 0;padding:10px;border:1px solid #ddd;border-radius:10px;background:var(--card,#fff);color:inherit}.cfh-global-dialog button,.cfh-cashback-inline button{background:#00F8B9;color:#1b1844;font-weight:600}.cfh-global-dialog article,.cfh-cashback-inline article{padding:12px 0;border-bottom:1px solid #ddd;overflow-wrap:anywhere}.cfh-global-dialog pre{white-space:pre-wrap;font-size:12px}.cfh-global-dialog small,.cfh-cashback-inline small{display:block;color:var(--muted,#666)}';style.textContent+=activityStyles;document.head.append(style);
 function button(label,fn){const b=el('button',label);b.type='button';b.onclick=fn;return b;}
 function dialog(title){const d=el('dialog');d.className='cfh-global-dialog';d.setAttribute('aria-label',title);d.append(el('h2',title),button('Close',()=>d.close()));d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d;}
 window.cfhHandleGlobalFeaturesBack=()=>{const d=document.querySelector('.cfh-global-dialog[open]');if(!d)return false;d.close();return true;};
 const settings=document.getElementById('cfhMorePage');const card=el('details');card.className='cfh-calendar-card cfh-settings-list';const summary=el('summary','Activity History');summary.id='cfhActivityButton';card.append(summary);settings?.append(card);summary.onclick=e=>{e.preventDefault();openHistory();};
 async function openHistory(){
  const d=el('dialog');
  d.className='cfh-global-dialog cfh-activity-feed';
  d.setAttribute('aria-labelledby','cfhActivityTitle');
  const header=el('div');
  header.className='cfh-activity-header';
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
  date.id='cfhActivityDate';
  const dateRow=el('div');
  dateRow.className='cfh-activity-date-row';
  const dateLabel=el('label');
  dateLabel.className='cfh-activity-date-picker';
  dateLabel.htmlFor=date.id;
  const dateText=el('span','All dates ▾');
  dateLabel.append(dateText,date);
  const clear=button('Clear',()=>{date.value='';applyDate();date.focus();});
  clear.hidden=true;
  dateRow.append(dateLabel,clear);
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
  d.append(header,filters,dateRow,status,list,more);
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
    const disclosure=el('details');
    const article=el('summary');
    const mark=el('span',activityIcon(row.category));
    mark.className='cfh-activity-icon';
    mark.setAttribute('aria-hidden','true');
    const timestamp=el('time',timeFormat.format(time));
    timestamp.dateTime=time.toISOString();
    const title=el('strong',activityText(row));
    const subtitle=activitySubtitle(row);
    const copy=subtitle?el('span'):title;
    if(subtitle){
     copy.className='cfh-activity-summary-copy';
     copy.append(title,el('small',subtitle));
    }
    article.append(mark,copy,timestamp);
    const fields=activityDetails(row);
    const detailList=el('dl');
    let noteTitle=null;
    for(const [label,value] of fields){
     const dd=el('dd',value);
     detailList.append(el('dt',label),dd);
     if(row.category==='Notes'&&label==='Note'&&value==='Checking note title…')noteTitle=dd;
    }
    if(noteTitle){
     let request=0;
     const rendered=[];
     disclosure.addEventListener('toggle',async()=>{
      const revision=++request;
      for(const node of rendered.splice(0))node.remove();
      noteTitle.textContent='Checking note title…';
      if(!disclosure.open)return;
      const noteId=row.after_data?.note_id||row.before_data?.note_id;
      const addDetail=(label,value)=>{
       const key=el('dt',label),content=el('dd',value);
       rendered.push(key,content);
       detailList.append(key,content);
      };
      const addStatus=text=>{
       const message=el('dd',text);
       message.className='cfh-activity-note-status';
       rendered.push(message);
       detailList.append(message);
      };
      try{
       const [name,change]=await Promise.all([
        client.rpc('cfh_history_note_title',{p_id:noteId}),
        client.from('cfh_note_activity_details').select('changes').eq('activity_id',row.id).maybeSingle()
       ]);
       if(request!==revision||!disclosure.open||!disclosure.isConnected)return;
       noteTitle.textContent=name.error?'Note title unavailable':name.data||'Untitled, locked, or deleted note';
       if(change.error){addStatus('Entry details unavailable.');return;}
       const entries=change.data?.changes?.entries;
       if(!Array.isArray(entries)||!entries.length){addStatus('Entry text wasn’t recorded or is unavailable.');return;}
       for(const entry of entries){
        const before=entry.before??'',after=entry.after??'';
        addDetail(entry.label,before&&after?'Before: '+before+'\nAfter: '+after:after||before);
       }
       if(change.data.changes.omitted>0)addDetail('More changes',String(change.data.changes.omitted)+' additional changes');
      }catch{
       if(request===revision&&disclosure.open&&disclosure.isConnected){
        noteTitle.textContent='Note title unavailable';
        addStatus('Entry details unavailable.');
       }
      }
     });
    }
    disclosure.append(article,fields.length?detailList:el('p','Details weren’t recorded.'));
    list.append(disclosure);
   }
   before=data.at(-1)?.id??before;
  }
  function applyDate(){
   dateText.textContent=date.value?headingFormat.format(new Date(date.value+'T12:00:00+08:00'))+' ▾':'All dates ▾';
   clear.hidden=!date.value;
   void load();
  }
  date.onchange=applyDate;
  void load();
 }
 let failed=false;queue?.onChange(()=>{const next=!!queue.error;if(next!==failed){failed=next;void client.rpc('cfh_log_sync_event',{p_action:next?'Sync failed':'Sync recovered'});}});window.addEventListener('online',()=>void client.rpc('cfh_log_sync_event',{p_action:'Online'}));
 const moneySettings=el('details');
 moneySettings.className='cfh-calendar-card cfh-settings-list';
 const cashbackSettings=el('div');
 cashbackSettings.style.padding='0 14px 12px';
 const cashbackRow=el('div');
 cashbackRow.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px';
 const cashbackLabel=el('strong','EastWest 8.88% Tracker');
 cashbackLabel.style.fontSize='clamp(11px,3.5vw,15px)';
 const syncStatus=el('p');
 syncStatus.setAttribute('role','status');
 let refreshCashback;
 const sync=button('Sync Google Sheets',()=>{
  if(refreshCashback)void refreshCashback();
  else if(!attachCashback(true))syncStatus.textContent='Cashback tracker is unavailable.';
 });
 sync.style.cssText='flex:0 0 auto;width:auto;min-height:40px;margin:0;padding:6px 10px;white-space:nowrap;font-size:clamp(11px,3.4vw,14px)';
 syncStatus.style.cssText='margin:6px 0 0;font-size:13px';
 cashbackRow.append(cashbackLabel,sync);
 cashbackSettings.append(cashbackRow,syncStatus);
 moneySettings.append(el('summary','Money'),cashbackSettings);
 settings?.append(moneySettings);
 function mountCashback(d){d.className='cfh-cashback-inline';d.append(el('h2','8.88% Cashback Tracker'));const status=el('p','Loading…'),totals=el('div'),list=el('div');let rows=[],live=false,editing=null,statements=[],selectedStatement=null;const summary=el('div');
 const cacheKey='cfh:cashback:v1:'+owner;
 let saving=false;
 const shortDate=value=>pickerDate(value).replace(/^([A-Za-z]{3})[A-Za-z]* (\d{1,2}), \d{4}$/, '$1 $2');
 const statementFormat=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'Asia/Manila'});
 const statementDate=value=>{
  // Require an explicit year so older imports never acquire a guessed year.
  if(!/\b(?:19|20)\d{2}\b/.test(value))return value;
  const parsed=new Date(value);
  return Number.isNaN(parsed.getTime())?value:statementFormat.format(parsed);
 };
 const pickerDate=value=>{
  const numeric=/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(value.trim());
  if(!numeric)return statementDate(value);
  const [,month,day,year]=numeric.map(Number);
  const date=new Date(Date.UTC(2000+year,month-1,day));
  return date.getUTCMonth()===month-1&&date.getUTCDate()===day?statementFormat.format(date):value;
 };
 const picker=el('dialog'),choices=el('div'),pickerHeading=el('h3','Select statement');
 picker.className='cfh-global-dialog';
 pickerHeading.id='cfhEastWestStatementHeading';
 picker.setAttribute('aria-labelledby',pickerHeading.id);
 picker.append(pickerHeading,choices,button('Close',()=>picker.close()));
 const cycle=button('Statement ▾',()=>picker.showModal());
 cycle.setAttribute('aria-haspopup','dialog');
 cycle.style.cssText='width:100%;min-width:0;padding:8px 2px;font-size:14px;font-weight:750;border:0;background:transparent;color:#1b1844;white-space:normal';
 cycle.setAttribute('aria-label','Select statement');
 cycle.disabled=true;
 const compactPeso=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:0,maximumFractionDigits:2});
 summary.style.cssText='display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.75fr) minmax(0,1fr);align-items:center;gap:6px;padding:10px 8px;touch-action:pan-y;user-select:none;border:1px solid #d7d8df;border-radius:12px';
 totals.style.display='contents';
 summary.append(cycle,totals);
 d.append(status,summary,picker);const form=el('form');const date=el('input'),amount=el('input'),description=el('input'),valid=el('select');date.type='date';date.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date());amount.type='number';amount.step='.01';amount.placeholder='Amount';description.placeholder='Merchant / description';for(const val of ['Valid','Not valid'])valid.append(el('option',val));const eligibilityPlaceholder=el('option','Choose eligibility');eligibilityPlaceholder.value='';valid.append(eligibilityPlaceholder);const save=el('button','Add transaction');save.type='submit';form.append(date,amount,description,valid,save);
 const add=button('+ Add transaction',()=>{
  editing=null;
  if(!live||saving||editDialog.open)return;
  form.reset();
  date.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date());
  save.textContent='Add transaction';
  openForm('Add transaction');
  amount.focus();
 });
 add.disabled=true;
 form.style.display='none';
 const actionBar=el('div');
 actionBar.style.cssText='position:fixed;z-index:59;left:50%;transform:translateX(-50%);bottom:var(--cfh-bottom-nav-height,calc(98px + env(safe-area-inset-bottom)));width:min(100%,520px);box-sizing:border-box;padding:8px 16px;background:var(--card,#fff);border-top:1px solid #d7d8df;pointer-events:none';
 add.style.width='100%';
 add.style.pointerEvents='auto';
 actionBar.append(add);
 d.style.paddingBottom='72px';
 const editDialog=el('dialog');
 editDialog.className='cfh-global-dialog';
 const editHeading=el('h3','Edit transaction');
 editHeading.id='cfhEastWestEditHeading';
 editDialog.setAttribute('aria-labelledby',editHeading.id);
 const editError=el('p');
 editError.setAttribute('role','status');
 editDialog.append(editHeading,form,editError,button('Cancel',()=>{if(!saving)editDialog.close();}));
 editDialog.oncancel=e=>{if(saving)e.preventDefault();};
 d.append(list,actionBar,editDialog);save.disabled=true;
 editDialog.addEventListener('close',()=>{
  editing=null;
  form.style.display='none';

  actionBar.hidden=false;
 });
 const openForm=title=>{
  editHeading.textContent=title;
  editError.textContent='';
  actionBar.hidden=true;
  form.style.display='';
  editDialog.showModal();
 };
 const closeForm=()=>{
  if(editDialog.open)editDialog.close();
  form.style.display='none';
  actionBar.hidden=false;
 };
 function render(){const selected=selectedStatement??parseCashbackRows(rows).find(c=>c.id==='open');list.replaceChildren();totals.replaceChildren();if(!selected)return;const s=cashbackSummary(selected.rows);const progressCell=el('div'),remainingCell=el('div');
 const progress=el('progress');
 progress.max=1250;
 progress.value=s.capped;
 progress.setAttribute('aria-label','Cashback earned toward the statement cap');
 progress.className='cfh-cashback-progress';
 progressCell.style.cssText='display:grid;min-width:0;gap:5px;padding-inline:8px;border-inline:1px solid #d7d8df;font-size:clamp(13px,3.8vw,17px);font-weight:750;text-align:center';
 progressCell.append(el('strong',compactPeso.format(s.capped)+' / ₱1,250'),progress);
 remainingCell.style.cssText='min-width:0;text-align:right;font-size:clamp(13px,3.6vw,16px);overflow-wrap:anywhere';
 remainingCell.append(el('strong',compactPeso.format(s.remaining)),el('div','remaining'));
 totals.append(progressCell,remainingCell);
 list.append(el('h3','Recent activity'));
 const groups=[selected,...statements.filter(statement=>statement!==selected)];
 for(const statement of groups){
  const card=el('details'),header=el('summary'),body=el('div');
  card.open=statement===selected;
  card.style.cssText='border:1px solid #d7d8df;border-radius:12px;margin-bottom:8px;overflow:hidden';
  header.style.cssText='padding:12px;background:#eefaf6;color:#1b1844;font-weight:700;cursor:pointer';
  header.textContent=(statement.key||statement.date)+(statement===statements[0]?' · Current':'')+' · '+statement.rows.length+' transactions';
  body.style.padding='0 12px';
  card.append(header,body);
  list.append(card);
  renderStatementTransactions(statement,body);
 }
 }
 function renderStatementTransactions(statement,container){
 let showAll=true;
 function renderRows(){
 container.replaceChildren();
 const heading=el('h4','Transactions');
 const transactions=[...statement.rows].reverse();
 const activityHeader=el('div');
 activityHeader.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px';
 activityHeader.append(heading);
 container.append(activityHeader);
 if(transactions.length>3){
  const toggle=button(showAll?'Show less':'See all',()=>{
   showAll=!showAll;
   renderRows();
   container.querySelector('button')?.focus();
  });
  toggle.setAttribute('aria-expanded',String(showAll));
  toggle.style.cssText='width:auto;background:transparent;color:#007a5f;padding:8px 0;border:0;margin:0';
  activityHeader.append(toggle);
 }
 if(!transactions.length)container.append(el('p','No transactions in this statement.'));
 for(const r of showAll?transactions:transactions.slice(0,3)){const a=el('article');const icon=el('span','▤'),info=el('div'),dateLabel=el('small',shortDate(r.date));
 a.style.cssText='display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px 0';
 icon.setAttribute('aria-hidden','true');
 icon.style.cssText='display:grid;place-items:center;height:32px;border-radius:8px;background:#efeff2;color:#1b1844';
 dateLabel.style.display='block';
 info.append(el('strong',r.description||'Transaction'),dateLabel);
 const amounts=el('div'),cashback=el('strong',(r.cashback>0?'+':'')+peso(r.cashback)),spent=el('strong',r.amount===null?'—':peso(r.amount));
 amounts.style.cssText='display:grid;text-align:right;white-space:nowrap;color:#1b1844';
 cashback.style.cssText='color:#087a50;border-bottom:1px solid #d7d8df;padding-bottom:3px';
 spent.style.paddingTop='3px';
 cashback.setAttribute('aria-label',cashback.textContent+' cashback');
 spent.setAttribute('aria-label',spent.textContent+' transaction amount');
 amounts.append(cashback,spent);
 a.append(icon,info,amounts);
 if(showAll){const detail=el('small',r.status);detail.style.gridColumn='2 / -1';a.append(detail);}
 if(live){
 const editTransaction=()=>{
  if(!live||sync.disabled||saving||editDialog.open)return;
  editing={row:r.row,expected:rows[r.row-1]};
  const parsed=new Date(pickerDate(r.date));
  date.value=Number.isNaN(parsed.getTime())?'':[
   parsed.getFullYear(),String(parsed.getMonth()+1).padStart(2,'0'),String(parsed.getDate()).padStart(2,'0')
  ].join('-');
  amount.value=r.amount??'';
  description.value=r.description;
  valid.value=['Valid','Not valid'].includes(r.status)?r.status:'';
  for(const input of [date,amount,description,valid])input.required=false;
  editing.initial={date:date.value,amount:amount.value,description:description.value,status:valid.value};
  save.textContent='Save changes';
  openForm('Edit transaction');
 };
 const editButton=button((r.description||'Transaction')+' ✎',editTransaction);
 editButton.setAttribute('aria-label','Edit '+(r.description||'transaction')+' from '+shortDate(r.date));
 editButton.style.cssText='display:inline;width:auto;min-height:32px;padding:0;margin:0;background:transparent;color:inherit;border:0;box-shadow:none;font:inherit;text-align:left';
 info.firstChild.replaceChildren(editButton);
 }
 container.append(a);}}
 renderRows();
 }
 function setRows(v,latest=false,savedRow){
  const previous=latest?undefined:selectedStatement?.key;
  rows=v;
  const byDate=new Map();
  for(const record of parseCashbackRows(rows)){
   
   const key=pickerDate(record.date);
   const existing=byDate.get(key);
   if(existing)existing.rows.push(...record.rows);
   else byDate.set(key,{...record,key,rows:[...record.rows]});
  }
  statements=[...byDate.values()].reverse().sort((a,b)=>{
   if(a.id==='open'||b.id==='open')return a.id==='open'?-1:1;
   if(!/\b\d{4}\b/.test(a.key)||!/\b\d{4}\b/.test(b.key))return 0;
   return (Date.parse(b.key)-Date.parse(a.key))||0;
  });
  selectedStatement=(savedRow&&statements.find(statement=>statement.rows.some(r=>r.row===savedRow)))||statements.find(statement=>statement.key===previous)||statements[0];
  refreshPicker();
  render();
 }
 function refreshPicker(){
  cycle.disabled=!selectedStatement;
  cycle.textContent=selectedStatement?selectedStatement.key.replace(/^([A-Za-z]{3})[A-Za-z]* (\d{1,2}), \d{4}$/, '$1 $2')+' ▾':'Statement ▾';
  choices.replaceChildren();
  for(const statement of statements){
   const selected=statement===selectedStatement;
   const option=button(statement.key+(selected?' ✓':''),()=>{
    selectedStatement=statement;
    picker.close();
    refreshPicker();
    render();
    cycle.focus({preventScroll:true});
    list.scrollIntoView({block:'start'});
   });
   option.setAttribute('aria-pressed',String(selected));
   option.style.cssText='width:100%;text-align:left;margin-bottom:6px;color:#1b1844;background:'+(selected?'#c8faed':'#f1f0f6');
   choices.append(option);
  }
 }
 function cacheRows(value){
  try{localStorage.setItem(cacheKey,JSON.stringify(value));}catch{}
 }
 let holdTimer,holdPoint,suppressClick=false;
 const cancelHold=()=>{clearTimeout(holdTimer);holdPoint=null;};
 summary.addEventListener('pointerdown',event=>{
  cancelHold();
  if(!event.isPrimary||event.button!==0)return;
  suppressClick=false;
  holdPoint=[event.clientX,event.clientY];
  holdTimer=setTimeout(()=>{
   holdPoint=null;
   suppressClick=true;
   void refresh(true);
  },550);
 });
 summary.addEventListener('pointermove',event=>{
  if(holdPoint&&Math.hypot(event.clientX-holdPoint[0],event.clientY-holdPoint[1])>10)cancelHold();
 });
 for(const event of ['pointerup','pointercancel','pointerleave'])summary.addEventListener(event,cancelHold);
 summary.addEventListener('click',event=>{
  if(event.detail&&suppressClick){
   suppressClick=false;
   event.preventDefault();
   event.stopImmediatePropagation();
  }
 },true);
 summary.addEventListener('contextmenu',event=>event.preventDefault());

 async function refresh(latest=false){
  if(sync.disabled||saving){
   if(latest)setRows(rows,true);
   return;
  }
  sync.disabled=true;
  save.disabled=add.disabled=true;
  status.textContent=rows.length?'Refreshing…':'Loading…';
  syncStatus.textContent='Syncing…';
  try{
   const {data,error}=await client.functions.invoke('cfh-cashback',{body:{action:'read'}});
   if(error||!Array.isArray(data?.rows))throw Error('Google Sheets unavailable');
   live=true;
   setRows(data.rows,latest);
   cacheRows(data.rows);
   status.textContent='Synced with Google Sheets';
  }catch{
   live=false;
   let snapshot;
   try{
    const {data}=await client.from('cfh_cashback_snapshot').select('rows').eq('owner_id',owner).maybeSingle();
    snapshot=Array.isArray(data?.rows)?data.rows:undefined;
   }catch{}
   setRows(snapshot??rows,latest);
   status.textContent=(snapshot||rows.length)?'Saved data · Read-only':'Google Sheets not connected';
   closeForm();
  }finally{
   save.disabled=add.disabled=!live;
   syncStatus.textContent=status.textContent;
   sync.disabled=false;
  }
 }
 form.onsubmit=async e=>{e.preventDefault();if(!live||save.disabled)return;saving=true;save.disabled=true;editError.textContent='';try{const fields={date:date.value,amount:amount.value,description:description.value,status:valid.value};if(!editing&&!amount.value&&!description.value.trim())throw Error('Enter an amount or description.');const changes=editing?Object.fromEntries(Object.entries(fields).filter(([key,value])=>value.trim()&&value!==editing.initial[key])):fields;const {data,error}=await client.functions.invoke('cfh-cashback',{body:{action:editing?'edit':'add',row:editing?.row,expected:editing?.expected??null,...changes}});if(error||!data?.rows)throw Error('Save could not be verified. Refresh before retrying.');setRows(data.rows,false,data.savedRow);cacheRows(data.rows);editing=null;save.textContent='Add transaction';amount.value=description.value='';closeForm();summary.scrollIntoView({block:'start'});status.textContent='Saved to Google Sheets';void client.rpc('cfh_log_sync_event',{p_action:'Cashback saved'});}catch(e){if(editDialog.open)editError.textContent=e.message;else status.textContent=e.message;}finally{saving=false;save.disabled=add.disabled=!live;}};
 refreshCashback=refresh;
 try{
  const cached=JSON.parse(localStorage.getItem(cacheKey)||'null');
  if(Array.isArray(cached))setRows(cached);
 }catch{}
 void refresh();
 }
 function attachCashback(force=false){
  const page=document.getElementById('cfhCashPage'),panel=document.getElementById('moneyPanel-eastwest');
  if(!page||!panel||(!force&&(page.hidden||panel.hidden))||panel.querySelector('.cfh-cashback-inline'))return;
  panel.querySelector('.money-card-empty')?.remove();
  const section=el('section');panel.append(section);mountCashback(section);return true;
 }
 const observe=new MutationObserver(()=>attachCashback());
 observe.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 attachCashback();
}
