import { createClient } from './vendor/supabase-js.mjs';
import { CashflowStore, CFH_PROJECT_URL, CFH_PUBLISHABLE_KEY } from './cfh-store.mjs?v=transaction-edit1';
import { CashflowSnapshot, openHistoryCache } from './cfh-snapshot.mjs?v=offline-home1';
import { CashflowReadApi } from './cfh-read-api.mjs?v=offline-home1';
import { CashflowWriteApi } from './cfh-write-api.mjs?v=transaction-edit1';
import { loadCashflowSettings } from './cfh-settings.mjs?v=offline-home1';
import { startCalendarSync } from './cfh-calendar-sync.mjs?v=external1';
import {startPortfolioSync} from './cfh-portfolio.mjs?v=holding-delete1';
import {mountOfflineStatus} from './cfh-offline-status.mjs';
import {CashflowOfflineQueue,openOfflineQueue,mountHomeSyncStatus} from './cfh-offline-queue.mjs?v=offline-home1';
import {mountGlobalFeatures} from './cfh-global-features.mjs';
const enabled=true;
if(enabled) {
  let resolveReady,rejectReady;
  const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
  ready.catch(()=>{});
  window.cashflowDatabase={request:async(params,options)=>{
    const api=await ready;
    if(api.reads.handles(params.action)){
      if(params.action==='testDashboard' && options?.refreshKonekBalances){
        await api.refreshSettings();
      }
      return api.reads.request(params,!!options?.skipCache,{requireNetwork:!!options?.refreshKonekBalances});
    }
    if(api.writes.handles(params.action))return api.writes.request(params);
    if(params.action==='restoreRevisions')return {success:true,revisions:{}};
    throw new Error('This action is not supported. Refresh the app and try again.');
  }};
  const client=createClient(CFH_PROJECT_URL,CFH_PUBLISHABLE_KEY,{
    global:{fetch:(url,options={})=>fetch(url,{...options,signal:options.signal||AbortSignal.timeout(15000)})},
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  const store=new CashflowStore(client);
  async function start() {
    await store.requireOwner({allowOffline:true});

    void import('./cfh-notes.mjs?v=notes2').then(module=>module.startNotesSync(client,'161ecab1-d1d7-4fef-a089-a7300b9da774')).catch(console.warn);
    startPortfolioSync(client,'161ecab1-d1d7-4fef-a089-a7300b9da774');
    const settings=await loadCashflowSettings(client);
    let cache=null;
    try {cache=await openHistoryCache();} catch(error){console.warn('History cache unavailable',error);}
    const snapshot=new CashflowSnapshot(store,cache);
    const reads=new CashflowReadApi(snapshot,settings.referenceCells,settings.konekSeed);
    let settingsRequest;
    function refreshSettings(){
      if(!settingsRequest)settingsRequest=loadCashflowSettings(client,{force:true}).then(fresh=>{
        const changed=JSON.stringify(reads.konekSeed)!==JSON.stringify(fresh.konekSeed);
        reads.referenceCells=fresh.referenceCells;
        reads.konekSeed=fresh.konekSeed;
        if(changed)snapshot.emit('konek2card');
      }).finally(()=>{settingsRequest=null;});
      return settingsRequest;
    }
    const outbox=await new CashflowOfflineQueue(store,reads,await openOfflineQueue(),{settings:refreshSettings}).init();
    snapshot.pendingRecords=tab=>outbox.records(tab);
    snapshot.pendingView=(tab,records)=>outbox.view(tab,records);
    mountOfflineStatus(outbox);
    mountGlobalFeatures(client,store.cachedOwner()?.id||'161ecab1-d1d7-4fef-a089-a7300b9da774',outbox);
    void navigator.storage?.persist?.().catch(()=>{});
    const writes=new CashflowWriteApi(store,reads,{testOnly:false,allowFinancial:true});
    writes.outbox=outbox;
    window.cfhHomeOfflineQueue=outbox;
    mountHomeSyncStatus(outbox);
    snapshot.onChange(tab=>window.dispatchEvent(new CustomEvent('cashflow-data-changed',{detail:{tab}})));
    resolveReady({reads,writes,refreshSettings});
    if(navigator.onLine!==false)void refreshSettings().catch(console.warn);
    if(!window.cfhCalendarSyncStarted){window.cfhCalendarSyncStarted=true;void startCalendarSync(client,'161ecab1-d1d7-4fef-a089-a7300b9da774').catch(console.warn);}
    client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){try{localStorage.removeItem('cfh-home-verified-owner-v1');}catch{}}});
    const tabs=['cash_in_out','life_log','twice_as_nyce','printing','money_flow','konek2card','rental'];
    // Warm every tab from its persistent cache; each cached load refreshes in the background.
    await Promise.allSettled(tabs.map(tab=>snapshot.load(tab)));
    let checking=false,lastFull=0,lastCheck=0;
    const pageTabs={lifeLog:'life_log',twice:'twice_as_nyce',printing:'printing',gcash:'cash_in_out',expenses:'money_flow',test:'konek2card',rental:'rental'};
    async function checkUpdates(force=false) {
      const now=Date.now();
      if(checking||document.hidden||navigator.onLine===false||(!force&&now-lastCheck<14000))return;
      const active=pageTabs[window.cfhLastHomePage];
      const home=!['notes','crypto','calendar','cash','more'].some(page=>document.body.classList.contains('cfh-'+page+'-active'));
      if(!home&&!force)return;
      checking=true;lastCheck=now;
      try {
        const full=force||now-lastFull>=120000;
        if(full){lastFull=now;await refreshSettings().catch(console.warn);}
        const selected=full?tabs:active?[active]:[];
        for(let i=0;i<selected.length&&!document.hidden;i+=2)
          await Promise.allSettled(selected.slice(i,i+2).map(tab=>snapshot.refreshChanges(tab)));
      }finally{checking=false;}
    }
    window.setInterval(()=>checkUpdates(),15000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdates(true);});
    window.addEventListener('online',()=>checkUpdates(true));
    

  }
  try {await start();} catch(error) {
    const overlay=document.createElement('div');
    overlay.style.cssText='position:fixed;inset:0;z-index:10000;background:#f5f5fa;display:grid;place-items:center;padding:24px';
    overlay.innerHTML='<form style="max-width:360px;width:100%;display:grid;gap:16px"><h2>Cashflow Hub</h2><p>Sign in with your Cashflow Hub app account.</p><input name="email" type="email" autocomplete="username" placeholder="Email" required><input name="password" type="password" autocomplete="current-password" placeholder="Password" required><button>Sign in</button><p role="status"></p></form>';
    const cachedOwner=store.cachedOwner();
    if(cachedOwner){
      overlay.querySelector('p').textContent=error.message+' Connect to the internet once, then tap Try again.';
      overlay.querySelectorAll('input').forEach(input=>{input.required=false;input.hidden=true;});
      overlay.querySelector('button').textContent='Try again';
    }
    document.body.append(overlay);
    const form=overlay.querySelector('form'),button=form.querySelector('button'),status=form.querySelector('[role=status]');
    form.addEventListener('submit',async(event)=>{
      event.preventDefault();button.disabled=true;status.textContent='Signing in…';
      try {
        if(!cachedOwner)await store.signIn(form.elements.email.value,form.elements.password.value);
        form.elements.password.value='';await start();overlay.remove();
      }catch(error){status.textContent=error.message;button.disabled=false;}
    });
  }
}

