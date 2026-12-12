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
