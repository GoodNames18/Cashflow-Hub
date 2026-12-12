import {numberValue} from './cfh-number-format.mjs';
import {readOrderImage,warmOrderReader} from './cfh-order-ocr.mjs';
import {expectedAnnouncements,mergeAnnouncements} from './cfh-market-announcements.mjs';
import {dividendBreakdown,expectedDividendNet,dividendNet,latestDividends,dividendReceiptState,confirmDividendReceipt,reopenDividendReceipt,dividendHistoryTab,dividendHistoryTotals,sortDividendHistory,withDividendIncome} from './cfh-dividend-receipts.mjs';
import {mountCryptoNav} from './cfh-crypto-nav.mjs';
import {holdingSortChoices,validHoldingSort,sortHoldings} from './cfh-portfolio-sort.mjs';
import {resolvePurchaseFees} from './cfh-portfolio-fees.mjs';
import {stockLogos} from './cfh-stock-logos.mjs';
import {stockCompanies,DRAFT_TTL,recentPurchases,symbolMatches,activeDraft,purchaseDateLabel} from './cfh-portfolio-catalog.mjs';
import {portfolio,validateRecord,money,marketPhase,cashMovement} from './cfh-portfolio-model.mjs';
import {parsePseStocksResponse,liveStockQuoteRows} from './cfh-stock-prices.mjs';
const OWNER='161ecab1-d1d7-4fef-a089-a7300b9da774',KEY='cfh-portfolio-v1:'+OWNER;
let state;try{state=JSON.parse(localStorage.getItem(KEY)||'null');}catch{}state||={rows:[],pending:[]};state.rows||=[];state.pending||=[];
const DRAFT_KEY=KEY+':draft',BROKERS_KEY=KEY+':brokers',STOCK_PRICES_KEY=KEY+':stock-prices';
let watchlist=[];try{const saved=JSON.parse(localStorage.getItem(KEY+':watchlist')||'[]');if(Array.isArray(saved))watchlist=[...new Set(saved.filter(s=>Object.hasOwn(stockCompanies,s)))];}catch{}
const WATCHLIST_KEY=KEY+':watchlist';
const preferenceKeys={watchlist:WATCHLIST_KEY,brokers:BROKERS_KEY};
function setPortfolioPreference(name,items){
 localStorage.setItem(preferenceKeys[name],JSON.stringify(items));
 localStorage.setItem(preferenceKeys[name]+':pending',JSON.stringify(items));
 void sync();
}
async function syncPortfolioPreferences(){
 const table=()=>client.from('cfh_portfolio_preferences');
 const {data,error}=await table().select('name,items').eq('owner_id',OWNER);
 if(error)throw error;
 for(const [name,key] of Object.entries(preferenceKeys)){
  const pending=localStorage.getItem(key+':pending');
  const remote=data.find(row=>row.name===name);
  if(pending!==null){
   const {error}=await table().upsert({owner_id:OWNER,name,items:JSON.parse(pending)});
   if(error)throw error;
   if(localStorage.getItem(key+':pending')===pending)localStorage.removeItem(key+':pending');
  }else if(remote){
   localStorage.setItem(key,JSON.stringify(remote.items));
   if(name==='watchlist')watchlist=[...new Set(remote.items.filter(symbol=>Object.hasOwn(stockCompanies,symbol)))];
  }else{
   const saved=JSON.parse(localStorage.getItem(key)||'[]');
   if(!Array.isArray(saved)||!saved.length)continue;
   const {error}=await table().upsert({owner_id:OWNER,name,items:saved},{ignoreDuplicates:true});
   if(error)throw error;
  }
 }
}
let watchSort='name',watchDescending=false,watchEditing=false;
let marketFeed={news:[],dividends:[],companyIds:{},warnings:[]},marketFeedBusy=false,marketFeedError='',marketFeedCheckedAt=0,marketFeedSymbols='',marketFeedTimer=null;try{const saved=JSON.parse(localStorage.getItem(KEY+':market-feed')||'null');if(saved&&Array.isArray(saved.news)&&Array.isArray(saved.dividends))marketFeed=saved;}catch{}
let feeMode='auto',balanceBroker='',balancesHidden=false,balancePortfolio=null,balanceCloseTimer=null;
let holdingSort='symbol',confirmationRecordId=null;
let draft;try{draft=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null');}catch{}
let portfolioRetryTimer;
let asset='stock',client,busy=false,channel,refreshRequested=false,editingId=null,portfolioView='portfolio',dividendStatus='upcoming',snapshotTrigger=null;
let liveStockPrices=new Map(),lastStockPriceAt=null,livePriceTimer=null,livePriceBusy=false,snapshotScrollY=0;
try{const saved=JSON.parse(localStorage.getItem(STOCK_PRICES_KEY)||'null');if(saved&&Number.isFinite(Date.parse(saved.fetched_at))){liveStockPrices=parsePseStocksResponse(saved);lastStockPriceAt=saved.fetched_at;}}catch{}
function stockPriceStatus(now=new Date()){
 const phase=marketPhase(now,'stock');
 const label=globalThis.navigator?.onLine===false?'Offline · Saved prices':phase.open?'Last prices':phase.label.startsWith('Market recess')?'Market recess':'Market closed';
 if(!liveStockPrices.size||!lastStockPriceAt)return phase.open?'Waiting for live PSE prices…':label+' · No saved prices yet';
 const updated=new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'}).format(new Date(lastStockPriceAt));
 return label+' · Last updated '+updated;
}
function saveStockPrices(data){
 const prices=parsePseStocksResponse(data);
 if(!prices.size)throw Error('No stock prices returned; keeping last update.');
 const at=Number.isFinite(Date.parse(data?.fetched_at))?data.fetched_at:new Date().toISOString();
 for(const [symbol,quote]of prices)liveStockPrices.set(symbol,{...quote,at:quote.at||at});
 lastStockPriceAt=at;
 try{localStorage.setItem(STOCK_PRICES_KEY,JSON.stringify({fetched_at:at,stocks:[...liveStockPrices.values()].map(q=>({symbol:q.symbol,price:q.price,as_of:q.at}))}));}catch(error){console.warn('Could not save stock prices on this device:',error.message);}
}
const $=id=>document.getElementById(id),peso=v=>v===null?'—':new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(v);
function stockLogo(symbol){const img=document.createElement('img');img.className='cfh-stock-logo';img.alt=symbol+' logo';img.loading='lazy';img.width=40;img.height=40;const fallback='images/stocks/unknown.svg';img.src=stockLogos[symbol]||fallback;img.onerror=()=>{img.onerror=null;img.src=fallback;};return img;}
function openHoldingSnapshot(h,trigger){
 const modal=$('cfhHoldingSnapshotModal');snapshotTrigger=trigger;modal.hidden=true;
 const brokerName=h.broker||'Broker',isDragonFi=brokerName.trim().toLowerCase()==='dragonfi';
 const brokerLabel=$('cfhStockSnapshotBroker'),brokerLogo=$('cfhStockSnapshotBrokerLogo');
 brokerLabel.textContent=brokerName;brokerLabel.hidden=isDragonFi;
 if(brokerLogo)brokerLogo.hidden=!isDragonFi;
 $('cfhStockSnapshotSymbol').textContent=h.symbol;
 const oldStockLogo=$('cfhStockSnapshotLogo'),nextStockLogo=stockLogo(h.symbol);
 nextStockLogo.id='cfhStockSnapshotLogo';oldStockLogo.replaceWith(nextStockLogo);
 $('cfhStockSnapshotGain').textContent=peso(h.gain);
 $('cfhStockSnapshotPercent').textContent=h.percent===null?'—':h.percent.toFixed(2)+'%';
 const changeClass=h.gain<0?'is-loss':h.gain>0?'is-gain':'';
 $('cfhStockSnapshotGain').className=changeClass;
 $('cfhStockSnapshotPercent').className=changeClass;
 $('cfhStockSnapshotMarketValue').textContent=h.value===null?'—':peso(h.value);
 $('cfhStockSnapshotShares').textContent=h.shares.toLocaleString('en-PH',{maximumFractionDigits:8});
 $('cfhStockSnapshotMarketPrice').textContent=h.price===null?'—':peso(h.price);
 $('cfhStockSnapshotAverageCost').textContent=h.shares?peso(h.cost/h.shares):'—';
 modal.setAttribute('aria-label','Stock snapshot for '+h.symbol);
 if(!document.body.classList.contains('cfh-stock-snapshot-open')){
  snapshotScrollY=window.scrollY||window.pageYOffset||0;
  document.body.dataset.cfhSnapshotScrollY=String(snapshotScrollY);
  document.body.style.position='fixed';document.body.style.top=(-snapshotScrollY)+'px';
  document.body.style.left='0';document.body.style.right='0';document.body.style.width='100%';
 }
 document.body.classList.add('cfh-stock-snapshot-open');
 modal.hidden=false;
 modal.querySelector('[data-portfolio-close="cfhHoldingSnapshotModal"]')?.focus({preventScroll:true});
}
function persist(){localStorage.setItem(KEY,JSON.stringify(state));}
function status(value){if($('cfhPortfolioSync'))$('cfhPortfolioSync').textContent=value;}
let balanceWalletTemplate=null;
function brokerLogoNode(name){
 if(!balanceWalletTemplate)balanceWalletTemplate=document.querySelector('.cfh-balance-profile .cfh-balance-logo svg').cloneNode(true);
 if(/^(DragonFi|COL)/i.test(name)){const img=document.createElement('img');img.src=/^COL/i.test(name)?'images/stocks/COL.jpg':'images/dragonfi-symbol.svg';img.alt='';return img;}
 if(!name)return balanceWalletTemplate.cloneNode(true);
 const text=document.createElement('span');text.textContent=name.slice(0,2).toUpperCase();return text;
}
function brokerTheme(name){return /^COL(?: Financial)?$/i.test(name.trim())?'col':/^DragonFi Lite/i.test(name.trim())?'lite':/^DragonFi$/i.test(name.trim())?'dragonfi':'all';}
function bindStockDelete(row,holding){
 let timer,origin,opened=false;
 const cancel=()=>{clearTimeout(timer);origin=null;};
 const open=()=>{cancel();opened=true;if(row.isConnected)showStockDelete(holding);};
 row.addEventListener('pointerdown',event=>{
  cancel();opened=false;
  if(!event.isPrimary||event.button!==0||event.target.closest('button'))return;
  origin=[event.clientX,event.clientY];
  timer=setTimeout(open,550);
 });
 row.addEventListener('pointermove',event=>{
  if(origin&&Math.hypot(event.clientX-origin[0],event.clientY-origin[1])>10)cancel();
 });
 for(const type of ['pointerup','pointercancel','pointerleave'])row.addEventListener(type,cancel);
 row.addEventListener('contextmenu',event=>{
  if(event.target.closest('button'))return;
  event.preventDefault();if(!opened)open();
 });
 row.addEventListener('click',event=>{
  if(opened){event.preventDefault();event.stopPropagation();opened=false;}
 },true);
 row.parentElement?.addEventListener('keydown',event=>{
  if(event.key==='Delete'&&event.target===row.parentElement){event.preventDefault();open();}
 });
}
function showStockDelete(holding){
 if(document.querySelector('.cfh-stock-delete-dialog[open]'))return;
 if(!client||!navigator.onLine){alert('Connect to the internet to delete a stock holding.');return;}
 if(busy){alert('Portfolio is syncing. Try again in a moment.');return;}
 const brokers=holding.brokers||[holding.broker];
 const purchases=state.rows.filter(r=>r.asset==='stock'&&r.kind==='purchase'&&r.symbol===holding.symbol&&brokers.includes(r.broker));
 if(!purchases.length)return;
 const dialog=document.createElement('dialog');
 dialog.className='cfh-stock-delete-dialog';
 dialog.setAttribute('aria-labelledby','cfhStockDeleteTitle');
 const title=document.createElement('h2');title.id='cfhStockDeleteTitle';title.textContent='Delete '+holding.symbol+'?';
 const summary=document.createElement('p');summary.textContent=holding.shares.toLocaleString('en-PH')+' shares · '+brokers.join(', ');
 const note=document.createElement('p');note.textContent='This removes '+purchases.length+' purchase '+(purchases.length===1?'record':'records')+' from Cashflow Hub. You can restore the holding from Recently Deleted.';
 const message=document.createElement('p');message.setAttribute('role','status');
 const buttons=document.createElement('div');
 const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Cancel';
 const confirm=document.createElement('button');confirm.type='button';confirm.textContent='Delete holding';confirm.className='cfh-stock-delete-confirm';
 buttons.append(dismiss,confirm);dialog.append(title,summary,note,message,buttons);document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dismiss.onclick=()=>dialog.close();
 dialog.addEventListener('cancel',event=>{if(confirm.disabled)event.preventDefault();});
 confirm.onclick=async()=>{
  if(busy){message.textContent='Portfolio is syncing. Try again in a moment.';return;}
  busy=true;confirm.disabled=true;dismiss.disabled=true;message.textContent='Deleting…';
  try{
   const ids=new Set(purchases.map(r=>r.id));
   // Pending purchases must be synced first so every deleted record can be restored.
   if(purchases.some(row=>state.pending.includes(row.id)))throw Error('Wait for purchases to finish syncing before deleting this holding.');
   const {data,error}=await client.from('cfh_portfolio_records').delete().eq('owner_id',OWNER)
    .eq('payload->>kind','purchase').eq('payload->>asset','stock').eq('payload->>symbol',holding.symbol).in('id',[...ids]).select('id');
   if(error)throw error;
   const removed=new Set(data.map(r=>r.id));
   if(purchases.some(row=>!state.pending.includes(row.id)&&!removed.has(row.id)))throw Error('The server did not confirm every purchase was deleted.');
   state.rows=state.rows.filter(row=>!ids.has(row.id));state.pending=state.pending.filter(id=>!ids.has(id));
   persist();render();status(holding.symbol+' holding deleted');dialog.close();
  }catch(error){message.textContent=error.message||'Could not delete this holding. Try again.';console.warn('Delete stock holding:',error.message);confirm.disabled=false;dismiss.disabled=false;}
  finally{busy=false;refreshRequested=false;void sync();}
 };
 dialog.showModal();dismiss.focus();
}
function render(){
 if($('cfhMoneyModal')&&!$('cfhMoneyModal').hidden)renderMoney();
 if(!$('cfhPortfolioPage'))return;
 const base=portfolio(state.rows,asset),phase=marketPhase(new Date(),asset);
 const liveRows=asset==='stock'?liveStockQuoteRows(base.holdings,liveStockPrices,lastStockPriceAt||new Date().toISOString()):[];
 const allRows=[...rowsWithDividendIncome(),...liveRows];
 const p=portfolio(allRows,asset,balanceBroker);balancePortfolio=p;
 $('cfhBalanceBroker').textContent=balanceBroker||'All Brokers';
 document.querySelector('.cfh-balance-card').dataset.brokerTheme=brokerTheme(balanceBroker);
 document.querySelector('.cfh-balance-profile .cfh-balance-logo').replaceChildren(brokerLogoNode(balanceBroker));
 if(asset==='stock'&&$('cfhMarketPriceStatus'))$('cfhMarketPriceStatus').textContent=stockPriceStatus();
 $('cfhPortfolioMarket').textContent=phase.label;$('cfhPortfolioMarket').classList.toggle('is-open',phase.open);
 for(const [id,value]of [['cfhPortfolioBalance',p.balance],['cfhPortfolioInvested',p.invested],['cfhPortfolioGain',p.gain]])$(id).textContent=balancesHidden?'••••':peso(value);
 $('cfhPortfolioGain').className=p.gain<0?'is-loss':p.gain>0?'is-gain':'';
 $('cfhPortfolioGain').parentElement.className=p.gain<0?'is-loss':p.gain>0?'is-gain':'';
 $('cfhPortfolioGainPercent').textContent=balancesHidden||p.percent===null?'':` (${p.percent.toFixed(2)}%)`;
 document.querySelectorAll('[data-portfolio-asset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.portfolioAsset===asset)));
 $('cfhHoldingSortLabel').hidden=asset!=='stock';if(asset!=='stock'){$('cfhHoldingSortMenu').hidden=true;$('cfhHoldingSort').setAttribute('aria-expanded','false');}
 const table=$('cfhPortfolioHoldings');table.replaceChildren();
 if(!p.holdings.length){const empty=document.createElement('p');empty.className='cfh-portfolio-empty';empty.textContent='No '+(asset==='stock'?'stocks':'crypto')+' recorded yet. Tap Invest to add your broker purchase.';table.append(empty);}
 let previousBroker=null;
 for(const h of asset==='stock'?sortHoldings(p.holdings,holdingSort,state.rows):p.holdings){
 if(asset==='stock'&&holdingSort==='broker'&&h.broker!==previousBroker){const heading=document.createElement('h3');heading.className='cfh-broker-partition';heading.textContent=h.broker;table.append(heading);previousBroker=h.broker;}
 const item=document.createElement('div');item.className='cfh-holding-item';
 const row=document.createElement('div');row.className='cfh-portfolio-holding';row.setAttribute('role','group');row.setAttribute('aria-label','Stock holding: '+h.symbol);
 const toggle=document.createElement('button');toggle.type='button';toggle.className='cfh-holding-toggle';toggle.textContent='›';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Show details for '+h.symbol);
 const name=document.createElement('span'),symbol=document.createElement('strong'),broker=document.createElement('small');symbol.textContent=h.symbol;broker.textContent=h.broker;const labels=document.createElement('span');labels.append(symbol,broker);name.className='cfh-holding-name';name.append(stockLogo(h.symbol),labels);
 const price=document.createElement('span'),value=document.createElement('strong'),qty=document.createElement('small');value.textContent=peso(h.price);qty.textContent=h.shares.toLocaleString('en-PH',{maximumFractionDigits:8})+' '+(asset==='stock'?'shares':'units');price.append(value,qty);
 const gain=document.createElement('span'),amount=document.createElement('strong'),percent=document.createElement('small');amount.textContent=peso(h.gain);amount.className=h.gain<0?'is-loss':h.gain>0?'is-gain':'';percent.textContent=h.percent===null?'Quote unavailable':h.percent.toFixed(2)+'%';gain.append(amount,percent);
 const external=document.createElement('button');external.type='button';external.className='cfh-holding-external';external.setAttribute('aria-label',(asset==='stock'?'View':'Search')+' '+h.symbol+(asset==='stock'?' stock snapshot':' price'));external.title=asset==='stock'?'View stock snapshot':'Search quote on the web';external.dataset.holdingSymbol=h.symbol;external.innerHTML='<svg viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M10 3h5v5M15 3 8 10M13 10v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/></svg>';external.addEventListener('click',()=>{if(asset==='stock'){openHoldingSnapshot(h,external);return;}window.open('https://www.google.com/search?q='+encodeURIComponent(h.symbol+' crypto price'),'_blank','noopener,noreferrer');});
 row.append(toggle,name,price,gain,external);
 const details=document.createElement('div');details.className='cfh-holding-details';details.hidden=true;
 function detailLine(labelText,valueText,helpText){
  const line=document.createElement('div');line.className='cfh-holding-detail-row';
  const label=document.createElement('span');label.className='cfh-holding-detail-label';label.append(document.createTextNode(labelText));
  const info=document.createElement('button');info.type='button';info.className='cfh-holding-info';info.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14m0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16"/><path d="m8.93 6.588-2.29.29-.082.38.45.082c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.176-.492.246-.686.246-.275 0-.375-.193-.304-.533zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0"/></svg>';info.setAttribute('aria-label','Show information about '+labelText);info.setAttribute('aria-expanded','false');
  const tip=document.createElement('span');tip.className='cfh-holding-info-tip';tip.hidden=true;tip.textContent=helpText;
  info.addEventListener('click',event=>{event.stopPropagation();const show=tip.hidden;table.querySelectorAll('.cfh-holding-info-tip').forEach(el=>el.hidden=true);table.querySelectorAll('.cfh-holding-info').forEach(el=>el.setAttribute('aria-expanded','false'));tip.hidden=!show;info.setAttribute('aria-expanded',String(show));});
  label.append(info,tip);
  const val=document.createElement('strong');val.className='cfh-holding-detail-value';val.textContent=valueText;
  line.append(label,val);details.append(line);
 }
 detailLine('Market Value',h.value===null?'—':peso(h.value),h.sellingFees>0?'Price × quantity, less estimated selling charges of '+peso(h.sellingFees)+'. Applies to COL Financial, DragonFi and DragonFi Lite.':'Current value of your stock position (price × quantity).');
 detailLine('Avg Cost',h.shares?peso(h.cost/h.shares):'—','Volume weighted average execution price. Purchase fees are included.');
 function toggleDetails(){
  details.hidden=!details.hidden;item.classList.toggle('is-expanded',!details.hidden);toggle.textContent=details.hidden?'›':'⌄';toggle.setAttribute('aria-expanded',String(!details.hidden));toggle.setAttribute('aria-label',(details.hidden?'Show':'Hide')+' details for '+h.symbol);window.syncActivePageHeight?.();
 }
 item.tabIndex=0;item.setAttribute('aria-label','Toggle details for '+h.symbol);
 item.addEventListener('click',event=>{if(event.target.closest('.cfh-holding-name, .cfh-holding-external'))return;toggleDetails();});
 item.addEventListener('keydown',event=>{if(event.target!==item)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleDetails();}});
 toggle.addEventListener('click',event=>{event.stopPropagation();toggleDetails();});
 item.append(row,details);if(asset==='stock')bindStockDelete(row,h);table.append(item);
}
 renderHistoryView();
 window.syncActivePageHeight?.();
}
let investmentScrollLock=null;
function lockInvestmentBackground(){if(investmentScrollLock)return;investmentScrollLock={y:window.scrollY,style:document.body.getAttribute('style')};document.body.classList.add('cfh-investment-open');Object.assign(document.body.style,{position:'fixed',top:`-${investmentScrollLock.y}px`,left:'0',right:'0',width:'100%'});}
function unlockInvestmentBackground(){if(!investmentScrollLock)return;const {y,style}=investmentScrollLock;investmentScrollLock=null;document.body.classList.remove('cfh-investment-open');if(style===null)document.body.removeAttribute('style');else document.body.setAttribute('style',style);window.scrollTo(0,y);}
let orderImageScan;
function cancelOrderImageScan(){
 orderImageScan?.abort();
 orderImageScan=null;
 $('cfhOrderImagePick').disabled=false;
}
function close(id){if(id==='cfhMoneyModal'){unlockInvestmentBackground();$(id).hidden=true;$('cfhBalanceManage').focus({preventScroll:true});return;}if(id==='cfhBalanceModal'){const modal=$(id);if(modal.hidden||balanceCloseTimer)return;modal.classList.add('is-closing');balanceCloseTimer=setTimeout(()=>{modal.hidden=true;modal.classList.remove('is-closing');balanceCloseTimer=null;unlockInvestmentBackground();$('cfhBalanceSwitch').focus({preventScroll:true});},220);return;}if(id==='cfhHoldingSnapshotModal'){const modal=$(id);if(modal.hidden)return;modal.hidden=true;document.body.classList.remove('cfh-stock-snapshot-open');const y=numberValue(document.body.dataset.cfhSnapshotScrollY||snapshotScrollY||0);document.body.style.position='';document.body.style.top='';document.body.style.left='';document.body.style.right='';document.body.style.width='';delete document.body.dataset.cfhSnapshotScrollY;snapshotScrollY=0;const trigger=snapshotTrigger;snapshotTrigger=null;window.scrollTo(0,y);const symbol=modal.getAttribute('aria-label')?.replace(/^Stock snapshot for /,'');const current=[...document.querySelectorAll('.cfh-holding-external')].find(button=>button.dataset.holdingSymbol===symbol)||trigger;if(current?.isConnected)current.focus({preventScroll:true});return;}if(id==='cfhPortfolioModal'){cancelOrderImageScan();if(!purchaseBeingEdited)saveDraft();purchaseBeingEdited=null;}if(['cfhPortfolioModal','cfhBalanceModal','cfhPortfolioValueModal','cfhDividendReceiptModal'].includes(id))unlockInvestmentBackground();$(id).hidden=true;document.querySelector('[data-cfh-dest="crypto"]')?.focus({preventScroll:true});}
function localSave(row){validateRecord(row);row.id=editingId||crypto.randomUUID();if(row.kind==='dividend'&&!row.recordId)row.recordId=row.id;row.at=new Date().toISOString();const previous={rows:state.rows.slice(),pending:state.pending.slice()};
 if(!state.rows.some(r=>r.id===row.id)){state.rows.push(row);state.pending.push(row.id);}
 try{persist();}catch(e){state=previous;throw Error('Could not save on this device. Free some storage and try again.');}
 editingId=null;render();status('Saved on device · Sync pending');void sync();
}
let purchaseBeingEdited;
function saveDraft(){if(purchaseBeingEdited)return;const f=$('cfhPortfolioForm');draft={...Object.fromEntries(new FormData(f)),asset,feeMode,expiresAt:Date.now()+DRAFT_TTL};try{localStorage.setItem(DRAFT_KEY,JSON.stringify(draft));}catch{}}
function clearDraft(){draft=null;try{localStorage.removeItem(DRAFT_KEY);}catch{}}
function populateBrokers(selected=''){const select=$('cfhPortfolioBroker');let custom=[];try{custom=JSON.parse(localStorage.getItem(BROKERS_KEY)||'[]');}catch{}const names=[...new Set(['COL Financial','DragonFi','DragonFi Lite (Maya)',...(Array.isArray(custom)?custom:[]),...state.rows.map(r=>r.broker),selected].filter(n=>typeof n==='string'&&n&&n!=='__add__'))];select.replaceChildren(new Option('Choose broker',''),...names.map(n=>new Option(n,n)),new Option('＋ Add broker','__add__'));select.value=selected;}
function hideSuggestions(){$('cfhPortfolioSuggestions').hidden=true;$('cfhPortfolioSymbol').setAttribute('aria-expanded','false');}
function showSuggestions(){const input=$('cfhPortfolioSymbol'),box=$('cfhPortfolioSuggestions');box.replaceChildren();for(const symbol of symbolMatches(input.value,state.rows,$('cfhPortfolioForm').elements.asset.value)){const button=document.createElement('button');button.type='button';button.role='option';const label=document.createElement('strong');label.textContent=symbol;const company=document.createElement('small');company.textContent=stockCompanies[symbol]||'';button.append(label,company);button.onclick=()=>{input.value=symbol;saveDraft();input.focus();hideSuggestions();};box.append(button);}box.hidden=!box.childElementCount;input.setAttribute('aria-expanded',String(!box.hidden));box.scrollTop=0;}
function openInvest(){purchaseBeingEdited=null;$('cfhPortfolioModalTitle').textContent='Record investment';cancelOrderImageScan();if(asset==='stock')warmOrderReader();const f=$('cfhPortfolioForm');f.reset();$('cfhOrderImageControls').hidden=asset!=='stock';$('cfhOrderImageStatus').hidden=true;const saved=activeDraft(draft,asset);editingId=crypto.randomUUID();f.elements.asset.value=asset;populateBrokers(saved?.broker||'');const d=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));f.elements.date.value=d.year+'-'+d.month+'-'+d.day;if(saved)for(const name of ['date','symbol','shares','price','fees','notes','purchaseType'])f.elements[name].value=saved[name]||(name==='purchaseType'?'market':'');else clearDraft();feeMode=saved?(saved.feeMode||(saved.fees!==''?'manual':'auto')):'auto';$('cfhPurchaseTypeLabel').hidden=asset!=='stock';f.elements.shares.step='any';$('cfhPortfolioAddBroker').hidden=true;$('cfhPortfolioNewBroker').value='';hideSuggestions();$('cfhPortfolioFormStatus').textContent='';updateTotal();lockInvestmentBackground();$('cfhPortfolioModal').hidden=false;f.elements.broker.focus({preventScroll:true});}
function editPurchase(row){
 cancelOrderImageScan();
 purchaseBeingEdited=row;
 const form=$('cfhPortfolioForm');
 form.reset();
 form.elements.asset.value=row.asset;
 populateBrokers(row.broker);
 for(const field of ['date','symbol','shares','price','fees','notes'])form.elements[field].value=row[field]??'';
 const ipo=(row.notes||'').match(/^IPO allocation(?: · |$)/);
 form.elements.purchaseType.value=ipo?'ipo':'market';
 if(ipo)form.elements.notes.value=row.notes.slice(ipo[0].length);
 feeMode='manual';
 $('cfhPortfolioModalTitle').textContent='Edit purchase';
 $('cfhOrderImageControls').hidden=true;
 $('cfhPurchaseTypeLabel').hidden=row.asset!=='stock';
 $('cfhPortfolioAddBroker').hidden=true;
 $('cfhPortfolioNewBroker').value='';
 $('cfhPortfolioFormStatus').textContent='';
 hideSuggestions();
 updateTotal();
 lockInvestmentBackground();
 $('cfhPortfolioModal').hidden=false;
 form.elements.broker.focus({preventScroll:true});
}
async function updatePurchase(before,patch){
 if(!client||!navigator.onLine)throw Error('Connect to the internet to edit this purchase.');
 const after={...before,...patch};
 validateRecord(after);
 const record=()=>client.from('cfh_portfolio_records');
 const {data:current,error:readError}=await record().select('payload').eq('owner_id',OWNER).eq('id',before.id).maybeSingle();
 if(readError)throw readError;
 if(!current||Object.keys({...before,...current.payload}).some(key=>key!=='id'&&before[key]!==current.payload[key])){
  throw Error('This purchase changed or is still syncing. Reopen it from History and try again.');
 }
 const {data,error}=await record().update({payload:after})
  .eq('owner_id',OWNER).eq('id',before.id).eq('payload',JSON.stringify(current.payload)).select('id').maybeSingle();
 if(error)throw error;
 if(!data)throw Error('This purchase changed or is still syncing. Reopen it from History and try again.');
}
function updateTotal(){const f=$('cfhPortfolioForm');$('cfhPurchaseDateText').textContent=purchaseDateLabel(f.elements.date.value);const resolved=resolvePurchaseFees({asset:f.elements.asset.value,broker:f.elements.broker.value,date:f.elements.date.value,shares:f.elements.shares.value,price:f.elements.price.value,purchaseType:f.elements.purchaseType.value},feeMode,f.elements.fees.value);f.elements.fees.value=resolved.value;$('cfhFeeLabel').textContent=feeMode==='manual'?'Invoice fees (₱)':'Estimated fees (₱)';$('cfhFeeHelp').textContent=feeMode==='manual'?'Using your invoice fee. It stays unchanged when purchase details change.':resolved.estimate.message;$('cfhUseFeeEstimate').hidden=feeMode!=='manual'||resolved.estimate.amount===null;const n=numberValue(f.elements.shares.value)*numberValue(f.elements.price.value)+numberValue(f.elements.fees.value||0);$('cfhPortfolioTotal').textContent=peso(money(n));}

const moneyBrokers=['COL Financial','DragonFi','DragonFi Lite (Maya)'];
let moneyBroker='',moneyAction=null,moneyFilter='all',moneySaveId=null;
function openMoney(){
 moneyBroker=balanceBroker;moneyAction=null;moneyFilter='all';$('cfhMoneyForm').hidden=true;
 const modal=$('cfhMoneyModal');lockInvestmentBackground();modal.hidden=false;renderMoney();$('cfhMoneyBack').focus({preventScroll:true});
}
function rowsWithDividendIncome(){return asset==='stock'?withDividendIncome(state.rows,currentDividends(),manilaToday()):state.rows;}
function renderMoney(){
 const cashRows=rowsWithDividendIncome();
 const brokerNames=[...new Set([...moneyBrokers,...cashRows.filter(row=>row.asset===asset).flatMap(row=>[row.broker,row.toBroker]).filter(Boolean),moneyBroker].filter(Boolean))];
 $('cfhMoneyBroker').replaceChildren(new Option('All Brokers',''),...brokerNames.map(name=>new Option(name,name)));
 $('cfhMoneyBroker').value=moneyBroker;$('cfhMoneyBrokerName').textContent=moneyBroker||'All Brokers';$('cfhMoneyFilter').value=moneyFilter;
 $('cfhMoneyLogo').replaceChildren(brokerLogoNode(moneyBroker));
 $('cfhMoneyCard').dataset.brokerTheme=brokerTheme(moneyBroker);
 $('cfhMoneyBalance').textContent=balancesHidden?'••••':peso(portfolio(cashRows,asset,moneyBroker).cashAvailable);
 const estimated=cashRows.filter(row=>row.dividendEstimated&&(!moneyBroker||row.broker===moneyBroker)).reduce((sum,row)=>sum+row.price,0);
 $('cfhMoneyEstimatedIncome').textContent=!balancesHidden&&estimated>0?'Includes '+peso(estimated)+' in estimated dividend income.':'';
 const box=$('cfhMoneyHistory');box.replaceChildren();
 const rows=cashRows.filter(r=>r.kind==='cash'&&r.asset===asset&&(!moneyBroker||r.broker===moneyBroker||r.toBroker===moneyBroker)&& (moneyFilter==='all'||(r.cashSource==='dividend'?moneyFilter==='dividend':r.action===moneyFilter))).slice().sort((a,b)=>String(b.at).localeCompare(String(a.at))||String(b.id).localeCompare(String(a.id)));
 for(const r of rows){
  const isDividend=r.cashSource==='dividend';
  const card=document.createElement('details');card.className='cfh-money-history-card';
  const header=document.createElement('summary');
  const icon=document.createElement('span');icon.className='cfh-money-history-icon '+(r.action||'opening');icon.textContent=r.action==='deposit'?'↓':r.action==='withdraw'?'↑':'⇄';
  const info=document.createElement('span');info.className='cfh-money-history-info';const title=document.createElement('strong'),broker=document.createElement('span'),date=document.createElement('small');title.textContent=isDividend?((r.dividendSymbol||'')+' Dividend Income').trim():(r.action||'Starting balance').toUpperCase();broker.textContent=r.action==='transfer'?r.broker+' → '+r.toBroker:r.broker;date.textContent=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'}).format(new Date(r.at));info.append(title,broker,date);
  const right=document.createElement('span');right.className='cfh-money-history-amount';const value=document.createElement('strong'),status=document.createElement('small');value.textContent=balancesHidden?'••••':peso(r.price);status.textContent=isDividend?(r.dividendEstimated?'Estimated':'Confirmed'):state.pending.includes(r.id)?'Sync pending':'Recorded';right.append(value,status);
  const arrow=document.createElement('span');arrow.textContent='›';arrow.className='cfh-money-chevron';header.append(icon,info,right,arrow);card.append(header);
  const detail=document.createElement('p');detail.textContent=isDividend?(balancesHidden||!r.dividendShares?'Stock cash dividend.':r.dividendShares+' shares × '+new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:2,maximumFractionDigits:8}).format(r.dividendRate)+' per share · Tax '+peso(r.dividendTax)+' · Net '+peso(r.price)+(r.dividendEstimated?' (estimated).':'.')):r.action==='transfer'?'Cash moved from '+r.broker+' to '+r.toBroker+'. Combined cash is unchanged.':r.action==='withdraw'?'Cash withdrawn from '+r.broker+'.':r.action==='deposit'?'Cash deposited into '+r.broker+'.':'Starting cash balance recorded for '+r.broker+'.';card.append(detail);box.append(card);
 }
 if(!rows.length){const empty=document.createElement('p');empty.className='cfh-portfolio-empty';empty.textContent='No cash records yet.';box.append(empty);}
}
function openMoneyAction(action){
 moneyAction=action;moneySaveId=crypto.randomUUID();const form=$('cfhMoneyForm');form.reset();form.hidden=false;
 $('cfhMoneyActionTitle').textContent=action==='deposit'?'Deposit':action==='withdraw'?'Withdraw':'Transfer';
 $('cfhMoneyFromLabel').textContent=action==='deposit'?'Broker':'From broker';
 $('cfhMoneyToWrap').hidden=action!=='transfer';$('cfhMoneyTo').required=action==='transfer';
 const names=[...new Set([...moneyBrokers,...state.rows.filter(r=>r.asset===asset).flatMap(r=>[r.broker,r.toBroker]).filter(Boolean)])];
 for(const id of ['cfhMoneyFrom','cfhMoneyTo'])$(id).replaceChildren(new Option('Choose broker',''),...names.map(n=>new Option(n,n)));
 $('cfhMoneyFrom').value=moneyBroker;updateMoneyChoices();$('cfhMoneyFormStatus').textContent='';$('cfhMoneySave').disabled=false;form.scrollIntoView({block:'nearest',behavior:'smooth'});$('cfhMoneyFrom').focus({preventScroll:true});
}
function updateMoneyChoices(){for(const option of $('cfhMoneyTo').options)option.disabled=!!option.value&&option.value===$('cfhMoneyFrom').value;if($('cfhMoneyTo').value===$('cfhMoneyFrom').value)$('cfhMoneyTo').value='';$('cfhMoneyAvailable').textContent=$('cfhMoneyFrom').value?'Cash balance: '+(balancesHidden?'••••':peso(portfolio(rowsWithDividendIncome(),asset,$('cfhMoneyFrom').value).cashAvailable)):'';}
function mountMoney(){
 window.cfhHandleManageMoneyBack=()=>{if($('cfhMoneyModal').hidden)return false;close('cfhMoneyModal');return true;};
 $('cfhMoneyBack').onclick=()=>close('cfhMoneyModal');
 $('cfhMoneyBroker').onchange=e=>{moneyBroker=e.target.value;renderMoney();};
 $('cfhMoneyFilter').onchange=e=>{moneyFilter=e.target.value;renderMoney();};
 for(const button of document.querySelectorAll('[data-money-action]'))button.onclick=()=>openMoneyAction(button.dataset.moneyAction);
 $('cfhMoneyCancel').onclick=()=>{$('cfhMoneyForm').hidden=true;moneyAction=null;};
 $('cfhMoneyFrom').onchange=updateMoneyChoices;
 $('cfhMoneyForm').onsubmit=e=>{e.preventDefault();const button=$('cfhMoneySave');if(button.disabled)return;button.disabled=true;try{
  const row=cashMovement(rowsWithDividendIncome(),{asset,action:moneyAction,broker:$('cfhMoneyFrom').value,toBroker:$('cfhMoneyTo').value,amount:$('cfhMoneyAmount').value.replace(/,/g,'')},moneySaveId);
  editingId=moneySaveId;localSave(row);$('cfhMoneyForm').hidden=true;moneyAction=null;renderMoney();
 }catch(error){$('cfhMoneyFormStatus').textContent=error.message;button.disabled=false;}};
 for(const type of ['touchstart','touchmove','touchend','pointerdown','pointermove','pointerup'])$('cfhMoneyModal').addEventListener(type,e=>e.stopPropagation(),{passive:true});
}

function openValue(kind,h){editingId=crypto.randomUUID();const f=$('cfhPortfolioValueForm');f.reset();f.elements.kind.value=kind;f.elements.broker.value=h?.broker||'';f.elements.symbol.value=h?.symbol||'';f.elements.price.value=h?.price??'';f.elements.price.min='0';$('cfhPortfolioValueTitle').textContent=kind==='cash'?'Manage Money':'Record latest price';$('cfhPortfolioValueSymbol').hidden=kind==='cash';$('cfhPortfolioValuePriceLabel').textContent=kind==='cash'?'Cash available at broker (₱)':'Latest price per share / unit (₱)';$('cfhPortfolioValueStatus').textContent='';lockInvestmentBackground();$('cfhPortfolioValueModal').hidden=false;f.elements.broker.focus({preventScroll:true});}
function renderPurchases(box, editable=false){
 box.replaceChildren();
 const rows=editable?state.rows.filter(row=>row.kind==='purchase').sort((a,b)=>b.date.localeCompare(a.date)||String(b.at).localeCompare(String(a.at))):recentPurchases(state.rows,asset);
 for(const r of rows){const item=document.createElement('article');item.className='cfh-investment-card';const monogram=stockLogo(r.symbol);const details=document.createElement('div');details.className='cfh-investment-details';const title=document.createElement('strong');title.className='cfh-investment-title';title.textContent=r.symbol;const broker=document.createElement('span');broker.className='cfh-investment-broker';broker.textContent=' · '+r.broker;title.append(broker);const buy=document.createElement('p');buy.className='cfh-investment-buy';const side=document.createElement('span');side.className='cfh-investment-side';side.textContent='BUY';buy.append(side,document.createTextNode(' @ '+peso(r.price)+' · '+r.shares.toLocaleString('en-PH',{maximumFractionDigits:8})+' '+(r.asset==='stock'?'shares':'units')));details.append(title,buy);const badge=document.createElement('span');badge.className='cfh-investment-completed';badge.textContent='Completed';const meta=document.createElement('div');meta.className='cfh-investment-meta';const info=document.createElement('time');info.dateTime=r.date;info.textContent=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(r.date+'T12:00:00Z'));const total=document.createElement('span');total.textContent='Fees '+peso(r.fees)+' · Total '+peso(money(r.shares*r.price+r.fees));const summary=document.createElement('div');summary.className='cfh-investment-summary';summary.append(info,document.createTextNode(' · '),total);meta.append(summary);if(r.notes){const note=document.createElement('small');note.textContent=r.notes;meta.append(note);}item.append(monogram,details);if(editable){const edit=document.createElement('button');edit.type='button';edit.className='cfh-purchase-edit';edit.textContent='Edit';edit.setAttribute('aria-label','Edit '+r.symbol+' purchase');edit.onclick=()=>editPurchase(r);const actions=document.createElement('div');actions.className='cfh-investment-actions';actions.append(badge,edit);item.append(actions);}else item.append(badge);item.append(meta);box.append(item);}
 if(!rows.length){const empty=document.createElement('p');empty.className='cfh-portfolio-empty';empty.textContent='No purchases recorded.';box.append(empty);}
}
function manilaToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function currentDividends(){const existing=latestDividends(state.rows);return [...existing,...expectedAnnouncements(state.rows,marketFeed.dividends,existing,manilaToday())];}
function updateDividendReceiptViewport(){
 const modal=$('cfhDividendReceiptModal');if(!modal||modal.hidden)return;
 const viewport=window.visualViewport;
 modal.style.setProperty('--receipt-height',(viewport?.height||window.innerHeight)+'px');
 modal.style.setProperty('--receipt-top',(viewport?.offsetTop||0)+'px');
}
function openDividendReceipt(row){
 confirmationRecordId=row.recordId||row.id;const f=$('cfhDividendReceiptForm');f.reset();
 $('cfhDividendReceiptIdentity').textContent=row.symbol+' · '+row.broker;
 const breakdown=dividendBreakdown(row);$('cfhDividendReceiptGross').textContent=peso(breakdown.gross);f.elements.tax.value=breakdown.tax.toFixed(2);$('cfhDividendReceiptExpected').textContent=peso(breakdown.net);f.elements.amount.value=breakdown.net.toFixed(2);f.elements.paidDate.value=manilaToday();f.elements.paidDate.max=manilaToday();
 $('cfhDividendReceiptStatus').textContent=row.grossEstimate?'Estimated withholding tax is 10%. Adjust it to match your broker’s notice before confirming.':'';updateDividendReceipt();lockInvestmentBackground();$('cfhDividendReceiptModal').hidden=false;f.querySelector('.cfh-dividend-receipt-fields').scrollTop=0;updateDividendReceiptViewport();f.elements.amount.focus({preventScroll:true});
}
function updateDividendReceipt(event){
 const f=$('cfhDividendReceiptForm'),row=currentDividends().find(r=>(r.recordId||r.id)===confirmationRecordId);if(!row)return;
 try{const breakdown=dividendBreakdown(row,f.elements.tax.value.replace(/,/g,''));$('cfhDividendReceiptExpected').textContent=peso(breakdown.net);if(event?.target===f.elements.tax)f.elements.amount.value=breakdown.net.toFixed(2);const text=f.elements.amount.value.trim(),amount=numberValue(text);$('cfhDividendReceiptDifference').textContent=text!==''&&Number.isFinite(amount)?peso(money(amount-breakdown.net)):'—';$('cfhDividendReceiptStatus').textContent='';}catch(error){$('cfhDividendReceiptExpected').textContent='—';$('cfhDividendReceiptDifference').textContent='—';$('cfhDividendReceiptStatus').textContent=error.message;}
 $('cfhDividendReceiptDateText').textContent=purchaseDateLabel(f.elements.paidDate.value);
}
function saveDividendReceipt(e){
 e.preventDefault();const f=e.target,button=f.querySelector('[type=submit]');button.disabled=true;
 try{const row=currentDividends().find(r=>(r.recordId||r.id)===confirmationRecordId);if(!row)throw Error('Dividend record was not found.');const confirmed=confirmDividendReceipt(row,{amount:f.elements.amount.value.replace(/,/g,''),paidDate:f.elements.paidDate.value,reference:f.elements.reference.value,tax:f.elements.tax.value.replace(/,/g,'')});editingId=crypto.randomUUID();localSave({...confirmed,id:editingId});close('cfhDividendReceiptModal');confirmationRecordId=null;selectDividendStatus('paid',true);}
 catch(error){$('cfhDividendReceiptStatus').textContent=error.message;}finally{button.disabled=false;}
}
function selectDividendStatus(next,force=false){
 if(!['paid','upcoming'].includes(next)||(!force&&dividendStatus===next))return;
 dividendStatus=next;renderHistoryView();window.syncActivePageHeight?.();window.scrollTo({top:0,behavior:'instant'});
}
function moveDividendToUpcoming(row,button){
 if(!window.confirm('Move '+row.symbol+' back to Upcoming? Its confirmed receipt will no longer count toward Paid totals.'))return;
 button.disabled=true;
 try{
  const latest=currentDividends().find(r=>(r.recordId||r.id)===(row.recordId||row.id));
  if(!latest||latest.status!=='paid')throw Error('This dividend is no longer confirmed.');
  const reopened=reopenDividendReceipt(latest);editingId=null;
  localSave(reopened);selectDividendStatus('upcoming');
 }catch(error){window.alert(error.message);button.disabled=false;}
}
const exDividendEnabledKey='cfh-ex-dividend-reminders-enabled';
const exDividendScheduleKey='cfh-ex-dividend-reminders-v1';
function syncExDividendReminders(){
 const panel=$('cfhExDividendReminders'),control=$('cfhExDividendRemindersEnabled');
 if(!panel||!control||!window.CFH_NATIVE)return;
 panel.hidden=false;
 $('cfhCryptoSettings').hidden=false;
 const enabled=localStorage.getItem(exDividendEnabledKey)==='true';
 control.checked=enabled;
 const symbols=new Set(watchlist);
 for(const row of state.rows)if(row.kind==='purchase'&&row.asset==='stock')symbols.add(row.symbol);
 const entries=enabled?marketFeed.dividends.filter(row=>symbols.has(row.symbol)&&row.exDate>manilaToday())
  .map(({symbol,exDate})=>({symbol,exDate}))
  .sort((a,b)=>a.exDate.localeCompare(b.exDate)||a.symbol.localeCompare(b.symbol)):[];
 const signature=JSON.stringify([...new Map(entries.map(row=>[row.symbol+'|'+row.exDate,row])).values()].slice(0,400));
 if(localStorage.getItem(exDividendScheduleKey)===signature)return;
 localStorage.setItem(exDividendScheduleKey,signature);
 window.dispatchEvent(new Event('cfh-native-schedule-change'));
}
function renderDividends(){
 syncExDividendReminders();
 const box=$('cfhPortfolioDividendList');if(!box)return;box.replaceChildren();
 const today=manilaToday(),rows=sortDividendHistory(currentDividends().filter(r=>dividendHistoryTab(r,today)===dividendStatus),dividendStatus);
 const total=document.createElement('p');total.className='cfh-dividend-list-total';const totals=dividendHistoryTotals(rows);total.textContent=dividendStatus==='paid'?'Confirmed receipts · '+peso(totals.confirmed)+(totals.estimated?' · Estimated · '+peso(totals.estimated):''):'Expected dividends · Net after tax · '+peso(totals.estimated);box.append(total);
 const due=rows.filter(r=>['overdue','due'].includes(dividendReceiptState(r,manilaToday()))).length;
 if(due){const reminder=document.createElement('p');reminder.className='cfh-dividend-receipt-reminder';reminder.setAttribute('role','status');reminder.textContent=due+' dividend payment'+(due===1?' needs':'s need')+' confirmation. Check your broker before confirming receipt.';box.append(reminder);}
 for(const r of rows){
 if(dividendStatus==='paid'){
  const estimated=r.status!=='paid';
  const item=document.createElement('details');item.className='cfh-dividend-card';
  const header=document.createElement('summary');header.className='cfh-dividend-header';
  const arrow=document.createElement('span');arrow.className='cfh-dividend-chevron';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';
  const details=document.createElement('div');details.className='cfh-dividend-heading';
  const identity=document.createElement('div');identity.className='cfh-dividend-identity';
  const title=document.createElement('strong');title.textContent=r.symbol;identity.append(stockLogo(r.symbol),title);
  const broker=document.createElement('span');broker.className='cfh-dividend-broker';broker.textContent=r.broker;
  const chips=document.createElement('div');chips.className='cfh-dividend-chips';
  const qty=document.createElement('span');qty.textContent=r.shares.toLocaleString('en-PH',{maximumFractionDigits:8})+' Qty';
  const rate=document.createElement('span');rate.textContent=peso(r.displayedRate??r.perShare)+' Dividend';chips.append(qty,rate);identity.append(broker);details.append(identity,chips);
  const amount=document.createElement('strong');amount.className='cfh-dividend-total';amount.textContent=(estimated?'Est. ':'')+peso(dividendNet(r));header.append(arrow,details,amount);
  const body=document.createElement('div');body.className='cfh-dividend-body';
  const formatDate=value=>value?new Intl.DateTimeFormat('en-US',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'—';
  for(const [label,value] of [['Gross Amount',peso(r.grossAmount??r.shares*r.perShare)],['Withholding Tax',peso(estimated?dividendBreakdown(r).tax:r.tax||0)],[estimated?'Estimated Net':'Net Received',peso(dividendNet(r))],['Quantity',r.shares.toLocaleString('en-PH',{maximumFractionDigits:8})],['Dividend Rate',peso(r.displayedRate??r.perShare)],['Ex-Date',formatDate(r.exDate)],[r.receivedNetAmount!==undefined?'Receipt Date':'Payment Date',formatDate(r.status==='paid'?(r.paidDate||r.paymentDate):r.paymentDate)]]){
   const row=document.createElement('div');row.className='cfh-dividend-detail-row';const key=document.createElement('span');key.textContent=label;const val=document.createElement('span');val.textContent=value;row.append(key,val);body.append(row);
  }
  if(r.receivedNetAmount!==undefined){for(const [label,value] of [['Scheduled Payment Date',formatDate(r.paymentDate)],['Expected Amount',peso(expectedDividendNet(r))],['Actually Received',peso(r.receivedNetAmount)],['Difference',(r.varianceAmount>0?'+':'')+peso(r.varianceAmount)],['Reference',r.reference||'—']]){const line=document.createElement('div');line.className='cfh-dividend-detail-row';const key=document.createElement('span'),val=document.createElement('span');key.textContent=label;val.textContent=value;line.append(key,val);body.append(line);}}
  if(estimated){const badge=document.createElement('small');badge.className='cfh-dividend-receipt-state';badge.textContent='Estimated — Double-check broker';details.append(badge);}
  item.append(header,body);
  if(estimated){const note=document.createElement('p');note.className='cfh-dividend-receipt-state';note.textContent='Scheduled payment date passed. This is not a confirmed receipt. Double-check your broker and correct the actual amount, date and tax.';body.append(note);if(r.sourceUrl&&/^https:\/\/edge\.pse\.com\.ph\//.test(r.sourceUrl)){const link=document.createElement('a');link.href=r.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='PSE EDGE announcement ↗';body.append(link);}const paid=document.createElement('button');paid.type='button';paid.className='cfh-dividend-mark-paid';paid.textContent='Confirm / Correct Receipt';paid.onclick=()=>openDividendReceipt(r);body.append(paid);}
  if(!estimated){const reopen=document.createElement('button');reopen.type='button';reopen.className='cfh-dividend-reopen';reopen.textContent='Move to Upcoming';reopen.onclick=()=>moveDividendToUpcoming(r,reopen);body.append(reopen);}
  box.append(item);continue;
 }
  const item=document.createElement('article');item.className='cfh-dividend-card cfh-dividend-calendar-card';
  const header=document.createElement('div');header.className='cfh-dividend-calendar-header';
  const identity=document.createElement('div');identity.className='cfh-dividend-company';
  const title=document.createElement('strong');title.textContent=r.symbol;
  const company=document.createElement('span');company.textContent=stockCompanies[r.symbol]||r.symbol;
  const broker=document.createElement('small');broker.textContent=r.broker;
  identity.append(title,company,broker);
  const cash=document.createElement('span');cash.className='cfh-dividend-cash-badge';cash.textContent='Cash';
  header.append(stockLogo(r.symbol),identity,cash);
  const body=document.createElement('div');body.className='cfh-dividend-calendar-body';
  const date=document.createElement('div');date.className='cfh-dividend-date-tile';
  const label=document.createElement('span');label.textContent='Payment Date';
  const day=document.createElement('strong'),month=document.createElement('span');
  const scheduled=r.paymentDate?new Date(r.paymentDate+'T12:00:00Z'):null;
  day.textContent=scheduled?String(scheduled.getUTCDate()):'—';month.textContent=scheduled?new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'}).format(scheduled):'—';date.append(label,day,month);
  const info=document.createElement('div');info.className='cfh-dividend-calendar-info';
  const formatDate=value=>value?new Intl.DateTimeFormat('en-US',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'—';
  const addRow=(label,value)=>{const row=document.createElement('div');row.className='cfh-dividend-detail-row';const key=document.createElement('span'),val=document.createElement('strong');key.textContent=label;val.textContent=value;row.append(key,val);info.append(row);};
  const rate=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:2,maximumFractionDigits:8}).format(r.displayedRate??r.perShare);
  const breakdown=dividendBreakdown(r);addRow('Gross Amount',peso(breakdown.gross));addRow('Withholding Tax',peso(breakdown.tax));addRow('Expected Net',peso(breakdown.net));addRow('Dividend Rate',rate+' per share');addRow('Ex-Dividend Date',formatDate(r.exDate));addRow('Record Date',formatDate(r.recordDate));
  body.append(date,info);
  const footer=document.createElement('div');footer.className='cfh-dividend-calendar-footer';
  const qty=document.createElement('span');qty.textContent=r.shares.toLocaleString('en-PH',{maximumFractionDigits:8})+' shares';
  const amount=document.createElement('strong');amount.textContent=(r.status==='paid'?'Received ':'Expected net ')+peso(dividendNet(r));footer.append(qty,amount);
  item.append(header,body,footer);
  const actions=document.createElement('div');
  actions.className='cfh-dividend-calendar-actions';
  if(r.sourceUrl&&/^https:\/\/edge\.pse\.com\.ph\//.test(r.sourceUrl)){
   const note=document.createElement('small');
   note.className='cfh-dividend-receipt-state cfh-dividend-tax-note';
   note.textContent='Estimated tax uses 10% unless a tax amount is recorded. Verify it against your broker’s notice when confirming. Eligibility is based on purchases before the ex-date.';
   item.append(note);
   const link=document.createElement('a');
   link.href=r.sourceUrl;
   link.target='_blank';
   link.rel='noopener noreferrer';
   link.className='cfh-dividend-source-button';
   link.textContent='PSE EDGE ↗';
   actions.append(link);
  }
  if(r.receivedNetAmount!==undefined){const receipt=document.createElement('details');receipt.className='cfh-dividend-receipt-details';const summary=document.createElement('summary');summary.textContent='Receipt details';receipt.append(summary);const content=document.createElement('div');content.className='cfh-dividend-calendar-info';for(const [label,value] of [['Receipt Date',formatDate(r.paidDate)],['Expected Amount',peso(expectedDividendNet(r))],['Actually Received',peso(r.receivedNetAmount)],['Difference',(r.varianceAmount>0?'+':'')+peso(r.varianceAmount)],['Reference',r.reference||'—']]){const line=document.createElement('div');line.className='cfh-dividend-detail-row';const key=document.createElement('span'),val=document.createElement('strong');key.textContent=label;val.textContent=value;line.append(key,val);content.append(line);}receipt.append(content);item.append(receipt);}
  const paid=document.createElement('button');
  paid.type='button';
  paid.className='cfh-dividend-mark-paid';
  paid.textContent='Confirm Received';
  paid.onclick=()=>openDividendReceipt(r);
  actions.append(paid);
  item.append(actions);

  box.append(item);
 }
 if(!rows.length){const empty=document.createElement('p');empty.className='cfh-portfolio-empty';empty.textContent=dividendStatus==='paid'?'No paid dividends recorded yet.':'No upcoming dividends recorded yet.';box.append(empty);}
}
function renderWatchlist(){
 const section=$('cfhMarketWatchlist');if(!section)return;section.hidden=portfolioView!=='market';
 const list=$('cfhWatchlistRows');list.replaceChildren();$('cfhWatchlistCount').textContent=watchlist.length+' symbols';
 $('cfhWatchlistEdit').setAttribute('aria-pressed',String(watchEditing));$('cfhWatchlistEdit').setAttribute('aria-label',watchEditing?'Finish editing watchlist':'Edit watchlist');
 const symbols=[...watchlist].sort((a,b)=>{let diff=watchSort==='price'?(liveStockPrices.get(a)?.price??-1)-(liveStockPrices.get(b)?.price??-1):a.localeCompare(b);return watchDescending?-diff:diff;});
 for(const symbol of symbols){const row=document.createElement('div');row.className='cfh-watch-row';const name=document.createElement('div');name.className='cfh-watch-name';name.append(stockLogo(symbol));const labels=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=symbol;small.textContent=stockCompanies[symbol];labels.append(strong,small);name.append(labels);const price=document.createElement('strong');price.textContent=peso(liveStockPrices.get(symbol)?.price??null);const action=document.createElement('span');action.textContent='—';action.title='Daily change is unavailable from the current price feed';if(watchEditing){const remove=document.createElement('button');remove.type='button';remove.textContent='−';remove.setAttribute('aria-label','Remove '+symbol);remove.onclick=()=>{watchlist=watchlist.filter(s=>s!==symbol);setPortfolioPreference('watchlist',watchlist);renderWatchlist();};action.replaceChildren(remove);}row.append(name,price,action);list.append(row);}
 if(!symbols.length){const empty=document.createElement('p');empty.textContent='Add stocks to follow their prices here.';list.append(empty);}
}
const menuViews=['purchases','activity','deleted'];
let activityView='activity',activityRequest=0,activityRows=[];
const activityDate=new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'});
const activityFields={asset:'Asset',broker:'Broker',toBroker:'To broker',symbol:'Symbol',date:'Purchase date',shares:'Shares / units',
 price:'Price / amount',fees:'Fees',notes:'Notes',action:'Cash action',status:'Status',paymentDate:'Payment date',
 paidDate:'Paid date',perShare:'Dividend per share',tax:'Tax',expectedNetAmount:'Expected net',receivedNetAmount:'Received net',
 varianceAmount:'Difference',reference:'Reference'};
function activityValue(value){
 if(Array.isArray(value))return value.join(', ')||'—';
 return value===undefined||value===null||value===''?'—':String(value);
}
function renderPortfolioActivity(rows,deleted){
 const box=$('cfhPortfolioActivityItems');
 box.replaceChildren();
 if(!rows.length){box.textContent=deleted?'No purchases to restore.':'No activity recorded yet.';return;}
 const groups=new Map();
 for(const row of rows){
  const data=row.after_data??row.before_data;
  const key=deleted?JSON.stringify([row.occurred_at,data.asset,data.symbol]):row.id;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 for(const group of groups.values()){
  const row=group[0],data=row.after_data??row.before_data;
  const card=document.createElement('article'),title=document.createElement('strong'),time=document.createElement('time');
  const subject=row.source==='watchlist'?'Watchlist':row.source==='brokers'?'Custom brokers':
   [data.asset==='stock'?'Stocks':'Crypto',data.symbol||data.broker,data.kind==='cash'?data.action||'cash balance':data.kind].join(' · ');
  title.textContent=(row.imported?'Earlier record':row.operation)+' · '+subject+(group.length>1?' · '+group.length+' purchases':'');
  time.dateTime=row.occurred_at;time.textContent=activityDate.format(new Date(row.occurred_at));
  card.append(title,time);
  for(const entry of group){
   const detail=document.createElement('p');
   if(entry.source!=='record')detail.textContent=activityValue(entry.before_data)+' → '+activityValue(entry.after_data);
   else{
    const before=entry.before_data,after=entry.after_data,record=after??before;
    const changes=before&&after?Object.entries(activityFields).filter(([key])=>before[key]!==after[key])
     .map(([key,label])=>label+' '+activityValue(before[key])+' → '+activityValue(after[key])):[];
    detail.textContent=changes.length?changes.join(' · '):
     Object.entries(activityFields).filter(([key])=>!['asset','symbol'].includes(key)&&record[key]!==undefined)
      .map(([key,label])=>label+' '+activityValue(record[key])).join(' · ');
   }
   card.append(detail);
  }
  if(deleted){
   const button=document.createElement('button');button.type='button';button.textContent=group.length>1?'Restore holding':'Restore purchase';
   button.onclick=async()=>{
    button.disabled=true;
    try{
     const {error}=await client.rpc('cfh_restore_portfolio',{activity_ids:group.map(entry=>entry.id)});
     if(error)throw error;
     await loadPortfolioActivity();void sync();
    }catch(error){$('cfhPortfolioActivityStatus').textContent=error.message;button.disabled=false;}
   };
   card.append(button);
  }
  box.append(card);
 }
}
function selectMenuView(view){
 if(view===activityView)return;
 activityView=view;
 activityRequest++;
 activityRows=[];
 $('cfhPortfolioActivityItems').replaceChildren();
 document.querySelectorAll('[data-portfolio-menu]').forEach(tab=>tab.setAttribute('aria-pressed',String(tab.dataset.portfolioMenu===view)));
 renderPortfolioMenu();
 void loadPortfolioActivity();
}
function renderPortfolioMenu(){
 const editing=activityView==='purchases';
 $('cfhPortfolioEditablePurchases').hidden=!editing;
 $('cfhPortfolioActivityItems').hidden=editing;
 $('cfhPortfolioActivityStatus').hidden=editing;
 if(editing){
  $('cfhPortfolioActivityMore').hidden=true;
  renderPurchases($('cfhPortfolioEditablePurchases'),true);
 }
}
async function loadPortfolioActivity(more=false){
 if(activityView==='purchases')return;
 const request=++activityRequest,deleted=activityView==='deleted',message=$('cfhPortfolioActivityStatus');
 const moreButton=$('cfhPortfolioActivityMore');
 if(!more)moreButton.hidden=true;
 if(!client||!navigator.onLine){message.textContent='Connect and sign in to view portfolio activity.';return;}
 const offset=more?activityRows.length:0;
 message.textContent='Loading…';
 try{
  const query=deleted?client.rpc('cfh_recently_deleted_portfolio'):
   client.from('cfh_portfolio_activity').select('id,occurred_at,operation,source,record_id,before_data,after_data,imported').eq('owner_id',OWNER);
  if(!deleted)query.order('occurred_at',{ascending:false});
  const {data,error}=await query.order('id',{ascending:false}).range(offset,offset+49);
  if(request!==activityRequest)return;
  if(error)throw error;
  activityRows=more?[...activityRows,...data]:data;
  renderPortfolioActivity(activityRows,deleted);
  moreButton.hidden=data.length<50;
  message.textContent='';
 }catch(error){if(request===activityRequest)message.textContent=error.message||'Could not load portfolio activity.';}
}
function renderHistoryView(){
 const page=$('cfhPortfolioHistoryView');if(!page)return;
 $('cfhMarketNews').hidden=portfolioView!=='news';
 for(const id of ['cfhPortfolioMarket','cfhMarketPriceStatus']){const node=$(id);if(node)node.hidden=portfolioView!=='portfolio';}
 page.hidden=portfolioView==='portfolio';
 const dashboard=$('cfhPortfolioDashboard');if(dashboard)dashboard.hidden=portfolioView!=='portfolio';
 const title=$('cfhPortfolioTitle');if(title)title.parentElement.hidden=portfolioView==='market';if(title)title.textContent=portfolioView==='dividends'?'Dividend History':portfolioView==='history'?'History':portfolioView==='market'?'Market':portfolioView==='news'?'News':portfolioView==='menu'?'Manage':'Portfolio';
 document.querySelectorAll('[data-portfolio-page]').forEach(b=>{const selected=b.dataset.portfolioPage===portfolioView;b.setAttribute('aria-pressed',String(selected));if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 $('cfhPortfolioMenu').hidden=portfolioView!=='menu';
 if(portfolioView==='menu')renderPortfolioMenu();
 const tx=$('cfhPortfolioTransactions'),divs=$('cfhPortfolioDividendSection');
 if(tx)tx.hidden=portfolioView!=='history';
 if(divs)divs.hidden=portfolioView!=='dividends';
 document.querySelectorAll('[data-dividend-status]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dividendStatus===dividendStatus)));
 const statusTabs=$('cfhPortfolioDividendStatuses');if(statusTabs)statusTabs.hidden=portfolioView!=='dividends';
 renderPurchases($('cfhPortfolioTransactions'));
 renderDividends();
 renderWatchlist();
 renderMarketNews();
}
function selectPortfolioView(view){portfolioView=view;if(view==='menu')void loadPortfolioActivity();if(view==='dividends')dividendStatus='upcoming';renderHistoryView();if(view==='market')void refreshStockPrices();if(['news','dividends','portfolio'].includes(view))void refreshMarketNews();window.syncActivePageHeight?.();}
function openBalancePanel(title){clearTimeout(balanceCloseTimer);balanceCloseTimer=null;$('cfhBalanceModal').classList.remove('is-closing');const panel=$('cfhBalanceModal');panel.classList.toggle('is-breakdown',title==='Investment Breakdown');if(title==='Investment Breakdown')panel.dataset.brokerTheme=brokerTheme(balanceBroker);else delete panel.dataset.brokerTheme;$('cfhBalanceModalTitle').textContent=title;const heading=$('cfhBalanceModalTitle').parentElement;heading.hidden=!title;const dialog=$('cfhBalanceModal').querySelector('[role=dialog]');if(title){dialog.setAttribute('aria-labelledby','cfhBalanceModalTitle');dialog.removeAttribute('aria-label');}else{dialog.removeAttribute('aria-labelledby');dialog.setAttribute('aria-label','Choose broker');}$('cfhBalanceModalContent').replaceChildren();lockInvestmentBackground();$('cfhBalanceModal').hidden=false;$('cfhBalanceModal').querySelector('button').focus({preventScroll:true});return $('cfhBalanceModalContent');}
function breakdown(){
 const box=openBalancePanel('Investment Breakdown'),p=balancePortfolio;
 const top=document.createElement('div');top.className='cfh-breakdown-assets';
 const chart=document.createElement('div');chart.className='cfh-breakdown-donut';chart.setAttribute('role','img');chart.setAttribute('aria-label',balancesHidden?'Balances hidden':'Recorded '+(asset==='stock'?'stocks':'crypto')+' and cash allocation');
 const total=p.value===null?null:p.value+p.cashAvailable;
 if(!balancesHidden&&total>0&&p.value>=0&&p.cashAvailable>=0){const share=p.value/total*100;chart.style.background=`conic-gradient(#00F8B9 0% ${share}%,#1B1844 ${share}% 100%)`;}
 top.append(chart);
 const legend=document.createElement('div');legend.className='cfh-breakdown-legend';
 for(const [label,value,kind] of [[asset==='stock'?'Stocks':'Crypto',p.value,'assets'],['Cash',p.cashAvailable,'cash'],['Funds',null,'funds']]){const row=document.createElement('div');row.className='cfh-breakdown-row';const name=document.createElement('span'),dot=document.createElement('i'),amount=document.createElement('strong');dot.className='cfh-breakdown-dot '+kind;name.append(dot,document.createTextNode(label));amount.textContent=balancesHidden?'••••':peso(value);row.append(name,amount);legend.append(row);}top.append(legend);box.append(top);
}

function switchBalanceBroker(){
 const box=openBalancePanel(''),names=[...new Set(state.rows.filter(r=>r.asset===asset).map(r=>r.broker).filter(Boolean))].sort();
 const order=[balanceBroker,...['',...names].filter(name=>name!==balanceBroker)];
 for(const [i,name] of order.entries()){
  if(i===1){const divider=document.createElement('div');divider.className='cfh-broker-choice-divider';divider.textContent='Brokers';box.append(divider);}
  const button=document.createElement('button');button.type='button';button.dataset.balanceBroker=name;button.dataset.brokerTheme=brokerTheme(name);button.className='cfh-broker-choice';button.setAttribute('aria-pressed',String(name===balanceBroker));
  const logo=document.createElement('span');logo.className='cfh-broker-choice-logo';
  logo.append(brokerLogoNode(name));
  const details=document.createElement('span'),title=document.createElement('strong'),amount=document.createElement('small'),value=document.createElement('b');title.textContent=name||'All Brokers';const p=portfolio(name?state.rows.filter(r=>r.broker===name):state.rows,asset);value.textContent=balancesHidden?'••••':peso(p.invested);amount.append(document.createTextNode('Total Money '),value);details.append(title,amount);button.append(logo,details);
  if(name===balanceBroker){const check=document.createElement('span');check.className='cfh-broker-choice-check';check.textContent='✓';check.setAttribute('aria-label','Selected');button.append(check);}
  button.onclick=()=>{balanceBroker=name;render();close('cfhBalanceModal');};box.append(button);
 }
}

function openDividendModal(){
 const f=$('cfhPortfolioDividendForm');f.reset();f.elements.asset.value='stock';f.elements.status.value='upcoming';f.elements.paymentDate.value='';
 const names=[...new Set(['COL Financial','DragonFi','DragonFi Lite (Maya)',...state.rows.map(r=>r.broker)].filter(Boolean))];
 $('cfhDividendBroker').replaceChildren(new Option('Choose broker',''),...names.map(n=>new Option(n,n)));
 $('cfhDividendSymbol').value='';
 $('cfhPortfolioDividendFormStatus').textContent='';$('cfhPortfolioDividendTotal').textContent=peso(0);
 $('cfhPortfolioDividendModal').hidden=false;$('cfhDividendBroker').focus({preventScroll:true});
}
function updateDividendTotal(){
 const f=$('cfhPortfolioDividendForm'),gross=numberValue(f.elements.shares.value)*numberValue(f.elements.perShare.value),tax=numberValue(f.elements.tax.value||0);
 $('cfhPortfolioDividendTotal').textContent=peso(money(Math.max(0,gross-tax)));
}
function saveDividend(e){
 e.preventDefault();const f=e.target;
 try{
  localSave({kind:'dividend',asset:'stock',broker:f.elements.broker.value.trim(),symbol:f.elements.symbol.value.trim().toUpperCase(),shares:numberValue(f.elements.shares.value),perShare:numberValue(f.elements.perShare.value),tax:numberValue(f.elements.tax.value||0),paymentDate:f.elements.paymentDate.value,status:f.elements.status.value,notes:f.elements.notes.value.trim()});
  close('cfhPortfolioDividendModal');f.reset();renderHistoryView();
 }catch(error){$('cfhPortfolioDividendFormStatus').textContent=error.message;}
}
export function mountPortfolio(){
 if(!$('cfhPortfolioPage')||window.cfhPortfolioMounted)return;window.cfhPortfolioMounted=true;
 const mainNav=document.querySelector('.cfh-bottom-nav');
 const syncCryptoNavHeight=()=>{if(mainNav)$('cfhPortfolioPage').style.setProperty('--crypto-main-nav-height',`${mainNav.getBoundingClientRect().height}px`);};
 if(mainNav&&typeof ResizeObserver!=='undefined')new ResizeObserver(syncCryptoNavHeight).observe(mainNav);
 window.addEventListener('resize',syncCryptoNavHeight);syncCryptoNavHeight();
 mountCryptoNav(document,window);
 const sheetHandle=$('cfhBalanceModal').querySelector('.cfh-sheet-handle');let sheetStartY=null;sheetHandle.addEventListener('pointerdown',e=>{sheetStartY=e.clientY;sheetHandle.setPointerCapture(e.pointerId);});sheetHandle.addEventListener('pointerup',e=>{if(sheetStartY!==null&&e.clientY-sheetStartY>40)close('cfhBalanceModal');sheetStartY=null;});sheetHandle.addEventListener('pointercancel',()=>{sheetStartY=null;});for(const type of ['touchstart','touchmove','touchend','pointerdown','pointermove','pointerup'])$('cfhBalanceModal').addEventListener(type,e=>e.stopPropagation(),{passive:true});
 const watchDialog=$('cfhWatchlistDialog');let watchDraft=[],watchEditorTrigger=null;
 function renderWatchEditor(){
  const query=$('cfhWatchSymbol').value.trim().toUpperCase(),box=$('cfhWatchlistEditorRows');box.replaceChildren();
  const matches=query?Object.keys(stockCompanies).filter(symbol=>symbol.includes(query)||stockCompanies[symbol].toUpperCase().includes(query)):watchDraft;
  const symbols=query?matches.slice(0,50):matches;$('cfhWatchlistEditorStatus').textContent=query?(matches.length?'Search results'+(matches.length>50?' · First 50 shown':''):'No matching stocks'):watchDraft.length+' symbols';
  for(const symbol of symbols){const row=document.createElement('div');row.className='cfh-watch-editor-row';const info=document.createElement('div'),name=document.createElement('strong'),company=document.createElement('small');name.textContent=symbol;company.textContent=stockCompanies[symbol];info.append(name,company);const selected=watchDraft.includes(symbol),button=document.createElement('button');button.type='button';button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="'+(selected?'M6 6l12 12M18 6L6 18':'M12 5v14M5 12h14')+'"/></svg>';button.className=selected?'':'is-add';button.setAttribute('aria-label',(selected?'Remove ':'Add ')+symbol);button.onclick=()=>{watchDraft=selected?watchDraft.filter(s=>s!==symbol):[...watchDraft,symbol];if(!selected){$('cfhWatchSymbol').value='';$('cfhWatchSymbol').blur();}renderWatchEditor();};row.append(stockLogo(symbol),info,button);box.append(row);}
 }
 function openWatchEditor(trigger){watchEditorTrigger=trigger;watchDraft=[...watchlist];$('cfhWatchSymbol').value='';renderWatchEditor();lockInvestmentBackground();watchDialog.showModal();$('cfhWatchlistClose').focus({preventScroll:true});}
 $('cfhWatchlistEdit').onclick=()=>openWatchEditor($('cfhWatchlistEdit'));
 function handleWatchlistBack(){if(!watchDialog.open)return false;if($('cfhWatchSymbol').value){$('cfhWatchSymbol').value='';$('cfhWatchSymbol').blur();renderWatchEditor();}else watchDialog.close();return true;}
 window.cfhHandleWatchlistBack=handleWatchlistBack;
 $('cfhWatchlistClose').onclick=handleWatchlistBack;
 watchDialog.addEventListener('cancel',e=>{e.preventDefault();handleWatchlistBack();});
 $('cfhWatchlistSave').onclick=()=>{setPortfolioPreference('watchlist',watchDraft);watchlist=[...watchDraft];watchDialog.close();renderWatchlist();void refreshStockPrices();};
 watchDialog.addEventListener('close',()=>{unlockInvestmentBackground();watchEditorTrigger?.focus({preventScroll:true});});
 for(const button of document.querySelectorAll('[data-watch-view]'))button.onclick=()=>{const grid=button.dataset.watchView==='grid';$('cfhMarketWatchlist').classList.toggle('is-grid',grid);document.querySelectorAll('[data-watch-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));window.syncActivePageHeight?.();};
 for(const button of document.querySelectorAll('[data-watch-sort]'))button.onclick=()=>{const next=button.dataset.watchSort;watchDescending=watchSort===next?!watchDescending:false;watchSort=next;renderWatchlist();};
 $('cfhWatchlistForm').onsubmit=e=>{e.preventDefault();const symbol=$('cfhWatchSymbol').value.trim().toUpperCase();if(Object.hasOwn(stockCompanies,symbol)){if(!watchDraft.includes(symbol))watchDraft.push(symbol);$('cfhWatchSymbol').value='';$('cfhWatchSymbol').blur();}renderWatchEditor();};
 $('cfhWatchSymbol').oninput=renderWatchEditor;
 $('cfhMarketNewsRefresh').onclick=()=>void refreshMarketNews(true);
 $('cfhPortfolioInvestButton').onclick=openInvest;$('cfhPortfolioBreakdown').onclick=breakdown;$('cfhBalanceManage').onclick=openMoney;$('cfhBalanceSwitch').onclick=switchBalanceBroker;$('cfhBalanceVisibility').onclick=()=>{balancesHidden=!balancesHidden;$('cfhBalanceVisibility').setAttribute('aria-pressed',String(balancesHidden));$('cfhBalanceVisibility').setAttribute('aria-label',balancesHidden?'Show balances':'Hide balances');render();};
 document.querySelectorAll('[data-portfolio-menu]').forEach(button=>button.onclick=()=>selectMenuView(button.dataset.portfolioMenu));
 $('cfhPortfolioActivityMore').onclick=()=>void loadPortfolioActivity(true);
 document.querySelectorAll('[data-portfolio-page]').forEach(b=>b.onclick=()=>{selectPortfolioView(b.dataset.portfolioPage);window.scrollTo({top:0,behavior:'auto'});});
 document.querySelectorAll('[data-dividend-status]').forEach(b=>b.onclick=()=>{dividendStatus=b.dataset.dividendStatus;renderHistoryView();});
 let sectionTouch=null,sectionSwipeUntil=0;
 const swipeSurface=document;
 swipeSurface.addEventListener('touchstart',e=>{
  const control=e.target.closest('button,input,select,textarea,a');
  if($('cfhPortfolioPage').hidden||!['dividends','menu'].includes(portfolioView)||e.touches.length!==1||e.target.closest('.cfh-portfolio-overlay,#cfhCryptoNav,.cfh-bottom-nav')||(control&&!control.matches('[data-dividend-status],[data-portfolio-menu]'))){sectionTouch=null;return;}
  const t=e.touches[0];sectionTouch={x:t.clientX,y:t.clientY,horizontal:false,view:portfolioView};e.stopPropagation();
 },{passive:true,capture:true});
 swipeSurface.addEventListener('touchmove',e=>{
  if(!sectionTouch)return;
  if(e.touches.length!==1){sectionTouch=null;return;}
  const t=e.touches[0],dx=t.clientX-sectionTouch.x,dy=t.clientY-sectionTouch.y;
  if(!sectionTouch.horizontal&&Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)*1.4){sectionTouch=null;return;}
  if(Math.abs(dx)>=8&&Math.abs(dx)>Math.abs(dy)*1.15)sectionTouch.horizontal=true;
  if(sectionTouch.horizontal){if(e.cancelable)e.preventDefault();e.stopPropagation();}
 },{passive:false,capture:true});
 swipeSurface.addEventListener('touchend',e=>{
  if(!sectionTouch)return;
  const start=sectionTouch;sectionTouch=null;const t=e.changedTouches[0];
  if(start.view!==portfolioView||!t)return;
  const dx=t.clientX-start.x,dy=t.clientY-start.y;
  if(Math.abs(dx)<24||(!start.horizontal&&Math.abs(dx)<Math.abs(dy)*1.15))return;
  if(e.cancelable)e.preventDefault();e.stopPropagation();sectionSwipeUntil=Date.now()+400;
  if(portfolioView==='menu'){
   const next=menuViews[menuViews.indexOf(activityView)+(dx<0?1:-1)];
   if(next)selectMenuView(next);
   return;
  }
  const next=dx<0?'upcoming':'paid';
  selectDividendStatus(next);
 },{passive:false,capture:true});
 swipeSurface.addEventListener('touchcancel',()=>{sectionTouch=null;},{passive:true,capture:true});
 swipeSurface.addEventListener('click',e=>{if(Date.now()<sectionSwipeUntil){e.preventDefault();e.stopImmediatePropagation();}},true);

 mountMoney();
 $('cfhExDividendRemindersEnabled').onchange=event=>{
  localStorage.setItem(exDividendEnabledKey,String(event.target.checked));
  syncExDividendReminders();
  if(event.target.checked)void refreshMarketNews(true);
 };
 window.addEventListener('resize',updateDividendReceiptViewport);
 window.visualViewport?.addEventListener('resize',updateDividendReceiptViewport);
 window.visualViewport?.addEventListener('scroll',updateDividendReceiptViewport);
 $('cfhDividendReceiptForm').onsubmit=saveDividendReceipt;$('cfhDividendReceiptForm').oninput=updateDividendReceipt;for(const type of ['touchstart','touchmove','touchend','pointerdown','pointermove','pointerup'])$('cfhDividendReceiptModal').addEventListener(type,e=>e.stopPropagation(),{passive:true});
 $('cfhPortfolioDividendForm').onsubmit=saveDividend;
 $('cfhPortfolioDividendForm').oninput=updateDividendTotal;
 for(const b of document.querySelectorAll('[data-portfolio-asset]'))b.onclick=()=>{asset=b.dataset.portfolioAsset;render();if(asset==='stock'||portfolioView==='market')void refreshStockPrices();};
 for(const b of document.querySelectorAll('[data-portfolio-close]'))b.onclick=()=>close(b.dataset.portfolioClose);
 for(const id of ['cfhPortfolioModal','cfhPortfolioValueModal','cfhPortfolioDividendModal','cfhHoldingSnapshotModal','cfhBalanceModal','cfhDividendReceiptModal','cfhMoneyModal']){$(id).onclick=e=>{if(e.target===$(id))close(id);};$(id).onkeydown=e=>{if(e.key==='Escape')close(id);if(e.key==='Tab'){const nodes=[...$(id).querySelectorAll('button,input,select,textarea')].filter(n=>n.getClientRects().length);if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus();}}};}
 for(const type of ['touchstart','touchmove','touchend','pointerdown','pointermove','pointerup'])$('cfhPortfolioModal').addEventListener(type,e=>e.stopPropagation(),{passive:true});
 const sortTrigger=$('cfhHoldingSort'),sortMenu=$('cfhHoldingSortMenu'),sortWrap=$('cfhHoldingSortLabel');
 function closeSortMenu(focus=false){sortMenu.hidden=true;sortTrigger.setAttribute('aria-expanded','false');if(focus)sortTrigger.focus({preventScroll:true});}
 function openSortMenu(last=false){sortMenu.hidden=false;sortTrigger.setAttribute('aria-expanded','true');const buttons=[...sortMenu.children];(last?buttons.at(-1):buttons.find(b=>b.getAttribute('aria-checked')==='true')||buttons[0])?.focus({preventScroll:true});}
 for(const [value,label]of holdingSortChoices){const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitemradio');button.setAttribute('aria-checked',String(value===holdingSort));button.textContent=label;button.onclick=()=>{holdingSort=validHoldingSort(value);for(const child of sortMenu.children)child.setAttribute('aria-checked',String(child===button));closeSortMenu(true);render();};sortMenu.append(button);}
 sortTrigger.onclick=()=>{if(sortMenu.hidden)openSortMenu();else closeSortMenu();};
 sortTrigger.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();openSortMenu(e.key==='ArrowUp');}if(e.key==='Escape')closeSortMenu(true);};
 sortMenu.onkeydown=e=>{const buttons=[...sortMenu.children],index=buttons.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSortMenu(true);}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}else if(e.key==='Tab')closeSortMenu();};
 document.addEventListener('click',e=>{if(!sortWrap.contains(e.target))closeSortMenu();});
 sortWrap.addEventListener('focusout',e=>{if(!sortWrap.contains(e.relatedTarget))closeSortMenu();});
 $('cfhOrderImagePick').onclick=()=>{warmOrderReader();$('cfhOrderImage').click();};
 $('cfhOrderImage').onchange=async event=>{
  const input=event.currentTarget,file=input.files?.[0];input.value='';if(!file)return;
  const session=editingId,form=$('cfhPortfolioForm'),button=$('cfhOrderImagePick'),status=$('cfhOrderImageStatus');
  cancelOrderImageScan();
  const scan=new AbortController();
  orderImageScan=scan;
  const snapshot=JSON.stringify([...new FormData(form)]);
  button.disabled=true;status.hidden=false;status.textContent='Reading screenshot…';
  try{
   const parsed=await readOrderImage(file,stockCompanies,scan.signal);
   if(orderImageScan!==scan||session!==editingId||$('cfhPortfolioModal').hidden)return;
   if(snapshot!==JSON.stringify([...new FormData(form)])){status.textContent='The form changed while reading. Choose the screenshot again to apply it.';return;}
   for(const field of ['symbol','shares','price','fees','date'])form.elements[field].value=parsed[field];
   form.elements.broker.value=parsed.broker||'';
   form.elements.purchaseType.value='market';
   $('cfhPortfolioAddBroker').hidden=true;feeMode='manual';
   hideSuggestions();updateTotal();saveDraft();
   status.textContent=form.elements.broker.value?'Screenshot fields filled. Review them before saving.':'Screenshot fields filled. Choose the broker and review before saving.';
  }catch(error){if(orderImageScan===scan&&session===editingId&&!$('cfhPortfolioModal').hidden)status.textContent=error.message||'Could not read the screenshot.';}
  finally{if(orderImageScan===scan){orderImageScan=null;button.disabled=false;}}
 };
 $('cfhPortfolioForm').elements.date.onchange=()=>{updateTotal();saveDraft();};
 $('cfhPortfolioForm').oninput=e=>{if(e.target.name==='fees')feeMode='manual';updateTotal();saveDraft();};
 $('cfhUseFeeEstimate').onclick=()=>{feeMode='auto';updateTotal();saveDraft();};
 $('cfhPortfolioForm').elements.purchaseType.onchange=()=>{feeMode='auto';updateTotal();saveDraft();};
 $('cfhPortfolioBroker').onchange=()=>{const adding=$('cfhPortfolioBroker').value==='__add__';$('cfhPortfolioAddBroker').hidden=!adding;if(adding)$('cfhPortfolioNewBroker').focus();updateTotal();saveDraft();};
 $('cfhPortfolioAddBrokerButton').onclick=()=>{const name=$('cfhPortfolioNewBroker').value.trim();if(!name)return;populateBrokers(name);const names=[...$('cfhPortfolioBroker').options].map(o=>o.value).filter(v=>v&&v!=='__add__');try{setPortfolioPreference('brokers',names);}catch{}$('cfhPortfolioAddBroker').hidden=true;updateTotal();saveDraft();};
 $('cfhPortfolioSymbol').addEventListener('input',showSuggestions);$('cfhPortfolioSymbol').onfocus=showSuggestions;
 $('cfhPortfolioSymbol').onkeydown=e=>{if(e.key==='ArrowDown'&&!$('cfhPortfolioSuggestions').hidden){e.preventDefault();$('cfhPortfolioSuggestions').firstElementChild?.focus();}if(e.key==='Escape'){e.stopPropagation();hideSuggestions();}};
 $('cfhPortfolioSuggestions').onkeydown=e=>{const buttons=[...$('cfhPortfolioSuggestions').children],i=buttons.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}if(e.key==='Escape'){e.stopPropagation();hideSuggestions();$('cfhPortfolioSymbol').focus();hideSuggestions();}};
 document.addEventListener('click',e=>{if(e.target!==$('cfhPortfolioSymbol')&&!$('cfhPortfolioSuggestions').contains(e.target))hideSuggestions();});
 window.addEventListener('pagehide',()=>{if(!$('cfhPortfolioModal').hidden)saveDraft();});
 $('cfhPortfolioForm').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget,fields=form.elements,submit=form.querySelector('[type=submit]');
  const before=purchaseBeingEdited;
  submit.disabled=true;
  try{
   if(!fields.broker.value||fields.broker.value==='__add__')throw Error('Choose or add a broker.');
   if(fields.fees.value==='')throw Error('Enter the invoice fee, including 0 if none was charged.');
   const notes=fields.notes.value.trim();
   const purchase={kind:'purchase',asset:fields.asset.value,broker:fields.broker.value.trim(),symbol:fields.symbol.value.trim().toUpperCase(),
    date:fields.date.value,shares:numberValue(fields.shares.value),price:numberValue(fields.price.value),fees:numberValue(fields.fees.value),
    notes:fields.purchaseType.value==='ipo'?'IPO allocation'+(notes?' · '+notes:''):notes};
   if(before){
    await updatePurchase(before,purchase);
    if(purchaseBeingEdited===before)close('cfhPortfolioModal');
    void sync();
   }else{
    localSave(purchase);
    close('cfhPortfolioModal');
    clearDraft();
    form.reset();
   }
  }catch(error){$('cfhPortfolioFormStatus').textContent=error.message;}
  finally{submit.disabled=false;}
 };
 $('cfhPortfolioValueForm').onsubmit=e=>{e.preventDefault();const f=e.target;try{localSave({kind:f.elements.kind.value,asset,broker:f.elements.broker.value.trim(),symbol:f.elements.symbol.value.trim().toUpperCase(),price:numberValue(f.elements.price.value)});close('cfhPortfolioValueModal');}catch(error){$('cfhPortfolioValueStatus').textContent=error.message;}};
 window.cfhPortfolioRender=()=>{holdingSort='symbol';for(const [i,button] of [...$('cfhHoldingSortMenu').children].entries())button.setAttribute('aria-checked',String(holdingSortChoices[i]?.[0]===holdingSort));render();if(client){void sync();void refreshMarketNews();}if(asset==='stock'||portfolioView==='market')void refreshStockPrices();};render();status(state.pending.length?'Saved on device · Sync pending':'Connecting portfolio sync…');
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.body.classList.contains('cfh-crypto-active')){render();void refreshMarketNews();if(asset==='stock'||portfolioView==='market')void refreshStockPrices();}});
}
function renderMarketNews(){
 const list=$('cfhMarketNewsList'),node=$('cfhMarketNewsStatus');if(!list||!node)return;list.replaceChildren();
 const date=marketFeed.fetched_at&&Number.isFinite(Date.parse(marketFeed.fetched_at))?new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(new Date(marketFeed.fetched_at)):null;
 const text=navigator.onLine===false?('Offline · '+(date?'Last checked '+date:'No saved announcements yet')):marketFeedBusy?'Checking PSE announcements…':marketFeedError||(date?'Last checked '+date:'Announcements load when connected.');node.textContent=text;
 const dividendStatus=$('cfhDividendAnnouncementStatus');if(dividendStatus)dividendStatus.textContent=text+(marketFeed.warnings?.length?' · '+marketFeed.warnings.join(' '):'');
 $('cfhMarketNewsRefresh').disabled=marketFeedBusy;
 for(const row of marketFeed.news){if(!/^https:\/\/edge\.pse\.com\.ph\/openDiscViewer\.do\?edge_no=[a-f0-9]{32}$/.test(row.url||''))continue;const link=document.createElement('a');link.className='cfh-news-source';link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';const company=document.createElement('small'),title=document.createElement('strong'),date=document.createElement('span');company.textContent=row.company;title.textContent=row.title;date.textContent=row.published+' · PSE EDGE';link.append(company,title,date);list.append(link);}
 if(!list.childElementCount){const empty=document.createElement('p');empty.textContent=marketFeedBusy?'Loading announcements…':'No announcements loaded yet. Use Refresh to check.';list.append(empty);}
 if(marketFeed.warnings?.length){const warning=document.createElement('p');warning.textContent=marketFeed.warnings.join(' ');warning.className='cfh-news-warning';list.append(warning);}
}
async function refreshMarketNews(force=false){
 if(!client||marketFeedBusy||document.hidden||!navigator.onLine||!document.body.classList.contains('cfh-crypto-active'))return;
 const symbols=[...new Set(state.rows.filter(r=>r.kind==='purchase'&&r.asset==='stock').map(r=>r.symbol))].sort(),key=symbols.join('|');
 if(!force&&key===marketFeedSymbols&&Date.now()-marketFeedCheckedAt<600000)return;
 marketFeedBusy=true;marketFeedSymbols=key;marketFeedError='';renderMarketNews();
 try{const {data,error}=await client.functions.invoke('cfh-market-news',{body:{symbols}});if(error)throw error;if(!Array.isArray(data?.news)||!Array.isArray(data?.dividends))throw Error('Unexpected announcement response');
 marketFeed={...data,dividends:mergeAnnouncements(marketFeed.dividends,data.dividends,manilaToday(),data.checkedSymbols||[])};localStorage.setItem(KEY+':market-feed',JSON.stringify(marketFeed));marketFeedCheckedAt=Date.now();marketFeedSymbols=key;
 }catch(error){marketFeedError='Could not refresh announcements · Showing last saved data.';marketFeedCheckedAt=Date.now()-540000;console.warn('Market announcements:',error.message);}
 finally{marketFeedBusy=false;render();window.syncActivePageHeight?.();}
}
async function refreshStockPrices(){
 if(document.hidden||(asset!=='stock'&&portfolioView!=='market')||!document.body.classList.contains('cfh-crypto-active'))return;
 render();
 if(!client||livePriceBusy||!navigator.onLine)return;
 // The provider can return the latest closing quote outside trading hours too.
 const symbols=[...new Set([...portfolio(state.rows,'stock').holdings.map(h=>h.symbol),...watchlist])];
 const node=$('cfhMarketPriceStatus');
 if(!symbols.length){if(node)node.textContent='Add a stock holding to see live PSE prices.';return;}
 livePriceBusy=true;
 if(node&&!liveStockPrices.size)node.textContent='Loading live PSE prices…';
 try{
  const {data,error}=await client.functions.invoke('cfh-stock-prices',{body:{symbols}});
  if(error)throw error;
  saveStockPrices(data);
  render();
 }catch(error){
  if(node)node.textContent=liveStockPrices.size?'Could not refresh · '+stockPriceStatus():'Live prices unavailable · '+(error.message||'try again later');
  console.warn('PSE price refresh:',error.message);
 }finally{livePriceBusy=false;}
}
function scheduleStockPriceRefresh(){
 clearInterval(livePriceTimer);
 livePriceTimer=setInterval(()=>{if(asset==='stock'||portfolioView==='market')void refreshStockPrices();},180000);
 clearInterval(marketFeedTimer);marketFeedTimer=setInterval(()=>void refreshMarketNews(),60000);
}
async function sync(){
 if(busy){refreshRequested=true;return;}
 if(!client||!navigator.onLine){if(state.pending.length)status('Saved on device · Sync pending');return;}clearTimeout(portfolioRetryTimer);busy=true;
 try{
  for(const id of state.pending.slice()){const row=state.rows.find(r=>r.id===id);if(!row)continue;const {error}=await client.from('cfh_portfolio_records').insert({owner_id:OWNER,id,payload:row});if(error&&error.code!=='23505')throw error;state.pending=state.pending.filter(x=>x!==id);persist();}
  const remote=[];for(let start=0;;start+=500){const {data,error}=await client.from('cfh_portfolio_records').select('id,payload').eq('owner_id',OWNER).order('created_at',{ascending:true}).order('id',{ascending:true}).range(start,start+499);if(error)throw error;remote.push(...data);if(data.length<500)break;}
  const pendingIds=new Set(state.pending);
  const map=new Map(state.rows.filter(r=>pendingIds.has(r.id)).map(r=>[r.id,r]));for(const r of remote){try{validateRecord(r.payload);map.set(r.id,{...r.payload,id:r.id});}catch{}}
  state.rows=[...map.values()];persist();await syncPortfolioPreferences();render();void refreshMarketNews();status(state.pending.length?'Saved on device · Sync pending':'Portfolio synced');
 }catch(error){status('Saved on device · Sync pending. Reconnect to retry.');console.warn('Portfolio sync:',error.message);portfolioRetryTimer=setTimeout(()=>{if(!document.hidden&&navigator.onLine)void sync();},15000);}finally{busy=false;if(refreshRequested){refreshRequested=false;void sync();}}
}
export function startPortfolioSync(c,owner){if(owner!==OWNER)throw Error('Portfolio account mismatch');if(client)return;client=c;mountPortfolio();void sync();scheduleStockPriceRefresh();void refreshStockPrices();
 const connect=()=>{
  if(document.hidden||!navigator.onLine||channel)return;
  const refresh=()=>void sync();
  channel=client.channel('cfh-portfolio:'+OWNER)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'cfh_portfolio_records',filter:'owner_id=eq.'+OWNER},refresh)
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'cfh_portfolio_records',filter:'owner_id=eq.'+OWNER},refresh)
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'cfh_portfolio_records'},refresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'cfh_portfolio_preferences',filter:'owner_id=eq.'+OWNER},refresh)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'cfh_portfolio_activity',filter:'owner_id=eq.'+OWNER},()=>{if(portfolioView==='menu')void loadPortfolioActivity();})
   .subscribe(s=>{if(s==='SUBSCRIBED'){refresh();if(portfolioView==='menu')void loadPortfolioActivity();}});
 };
 // Catch up if the device missed a realtime event while connected.
 setInterval(()=>{if(!document.hidden&&navigator.onLine&&(state.pending.length||document.body.classList.contains('cfh-crypto-active'))){void sync();if(portfolioView==='menu')void loadPortfolioActivity();}},120000);
 const disconnect=()=>{if(channel){void client.removeChannel(channel);channel=null;}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)disconnect();else{connect();void sync();}});window.addEventListener('online',()=>{connect();void sync();});window.addEventListener('offline',disconnect);window.addEventListener('pagehide',disconnect);window.addEventListener('pageshow',()=>{connect();void sync();});connect();
}
mountPortfolio();
