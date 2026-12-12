import {money,validateRecord} from './cfh-portfolio-model.mjs';
// Automatic PSE cash-dividend estimates use 10%; user-entered tax and paid receipts stay intact.
export function hasEstimatedDividendTax(row){return row.status==='upcoming'&&row.grossEstimate===true&&Number(row.tax||0)===0;}
export function dividendTax(row){return hasEstimatedDividendTax(row)?money(money(row.shares*row.perShare)*.10):(row.tax??0);}
export function dividendBreakdown(row,tax=dividendTax(row)){
 const gross=money(row.shares*row.perShare),text=String(tax).trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(text)||!Number.isFinite(Number(text))||Number(text)<0||Number(text)>gross)throw Error('Enter withholding tax from 0 to the gross amount, with at most two decimal places.');
 return {gross,tax:money(Number(text)),net:money(gross-Number(text))};
}
export function expectedDividendNet(row){return hasEstimatedDividendTax(row)?dividendBreakdown(row).net:(row.expectedNetAmount??money(row.shares*row.perShare-row.tax));}
export function dividendNet(row){return row.status==='paid'?(row.receivedNetAmount??expectedDividendNet(row)):expectedDividendNet(row);}
export function latestDividends(records){
 const map=new Map();
 for(const row of records.filter(r=>r.kind==='dividend'&&r.asset==='stock')){
  const key=row.recordId||row.id,prev=map.get(key);
  const compare=(a,b)=>String(a.at||'').localeCompare(String(b.at||''))||String(a.confirmedAt||'').localeCompare(String(b.confirmedAt||''))||(Number(a.status==='paid')-Number(b.status==='paid'))||String(a.id||'').localeCompare(String(b.id||''));
  if(!prev||compare(row,prev)>0)map.set(key,row);
 }
 return [...map.values()];
}
export function dividendReceiptState(row,today){return row.status==='paid'?'paid':row.paymentDate<today?'overdue':row.paymentDate===today?'due':'expected';}
// Display overdue estimates under Paid without creating a receipt or changing stored records.
export function dividendHistoryTab(row,today){return row.status==='paid'||(row.verification!=='user_reopened'&&dividendReceiptState(row,today)==='overdue')?'paid':'upcoming';}
export function dividendHistoryTotals(rows){return {confirmed:money(rows.filter(row=>row.status==='paid').reduce((sum,row)=>sum+dividendNet(row),0)),estimated:money(rows.filter(row=>row.status!=='paid').reduce((sum,row)=>sum+dividendNet(row),0))};}
function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;}
export function confirmDividendReceipt(row,{amount,paidDate,reference='',tax},now=new Date()){
 validateRecord(row);
 if(row.status!=='upcoming')throw Error('This dividend has already been confirmed.');
 const text=String(amount).trim();
 if(!/^\d+(?:\.\d{1,2})?$/.test(text)||!Number.isFinite(Number(text))||Number(text)<=0||Number(text)>1e12)throw Error('Enter the amount received, greater than 0 and with at most two decimal places.');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 if(!validDate(paidDate)||paidDate>today)throw Error('Choose the actual receipt date, today or earlier.');
 if(typeof reference!=='string'||reference.trim().length>120)throw Error('Reference must be 120 characters or less.');
 const breakdown=tax===undefined?(hasEstimatedDividendTax(row)?dividendBreakdown(row):null):dividendBreakdown(row,tax);
 const expectedNetAmount=breakdown?breakdown.net:expectedDividendNet(row),receivedNetAmount=money(Number(text));
 const confirmed={...row,...(breakdown?{tax:breakdown.tax}:{}),status:'paid',recordId:row.recordId||row.id,expectedNetAmount,receivedNetAmount,varianceAmount:money(receivedNetAmount-expectedNetAmount),paidDate,confirmedAt:now.toISOString(),reference:reference.trim(),verification:'user_confirmed'};
 validateRecord(confirmed);return confirmed;
}

// Append a new revision; the original receipt remains in activity history.
export function reopenDividendReceipt(row){
 validateRecord(row);
 if(row.status!=='paid')throw Error('Only confirmed dividends can be moved to Upcoming.');
 const {receivedNetAmount,varianceAmount,paidDate,confirmedAt,reference,expectedNetAmount,...pending}=row;
 const reopened={...pending,status:'upcoming',recordId:row.recordId||row.id,verification:'user_reopened'};
 validateRecord(reopened);return reopened;
}

// Confirmation time determines history order; original receipt and payment dates stay untouched.
export function sortDividendHistory(rows,tab){
 const key=r=>r.status==='paid'?(r.confirmedAt||r.paidDate||r.paymentDate):r.paymentDate;
 return [...rows].sort((a,b)=>tab==='upcoming'?a.paymentDate.localeCompare(b.paymentDate):String(key(b)||'').localeCompare(String(key(a)||''))||String(b.recordId||b.id||'').localeCompare(String(a.recordId||a.id||'')));
}

// Project one cash credit per entitlement from its latest receipt or scheduled estimate.
export function withDividendIncome(records, dividends, today, startDate='2026-12-12'){
 const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
 const openings=new Map();
 const linked=new Map();
 const unmatched=new Set();
 for(const row of records){
  if(row.asset!=='stock'||row.kind!=='cash')continue;
  if(!row.action&&Number.isFinite(Date.parse(row.at))){
   const date=dayFormat.format(new Date(row.at));
   if(date>(openings.get(row.broker)||''))openings.set(row.broker,date);
  }
  if(row.cashSource==='dividend'&&row.dividendRecordId){
   linked.set(JSON.stringify([row.broker,row.dividendRecordId]),row);
   unmatched.add(row);
  }
 }
 const entitlements=new Map();
 for(const row of latestDividends(dividends)){
  const key=JSON.stringify([row.broker,row.symbol,row.exDate||'',row.paymentDate,Number(row.perShare).toFixed(8)]);
  const previous=entitlements.get(key);
  if(!previous||String(row.at||'')>String(previous.at||''))entitlements.set(key,row);
 }
 const entries=[];
 for(const row of entitlements.values()){
  const receiptId=row.recordId||row.id;
  const existing=linked.get(JSON.stringify([row.broker,receiptId]));
  if(existing)unmatched.delete(existing);
  const paid=row.status==='paid';
  const date=paid?(row.paidDate||row.paymentDate):row.paymentDate;
  if(!date||date>today||row.verification==='user_reopened')continue;
  // A recorded balance is a broker cash snapshot, including earlier credits.
  if(!existing&&(date<startDate||date<=(openings.get(row.broker)||'')))continue;
  const price=paid?money(row.receivedNetAmount??row.netAmount??dividendNet(row)):expectedDividendNet(row);
  if(!Number.isFinite(price)||price<=0)continue;
  entries.push({...existing,id:existing?.id||'dividend-cash:'+receiptId,
   kind:'cash',asset:'stock',broker:row.broker,action:'deposit',price,
   at:existing?.at||date+'T00:00:00+08:00',cashSource:'dividend',dividendRecordId:receiptId,
   dividendSymbol:row.symbol,dividendEstimated:!paid,
   dividendShares:row.shares,dividendRate:row.perShare,dividendTax:money(dividendTax(row))});
 }
 for(const row of unmatched)entries.push(row);
 return [...records.filter(row=>!(row.asset==='stock'&&row.kind==='cash'&&row.cashSource==='dividend'&&row.dividendRecordId)),...entries];
}
