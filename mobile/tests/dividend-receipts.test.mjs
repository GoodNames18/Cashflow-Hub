import test from 'node:test';import assert from 'node:assert/strict';
import {expectedDividendNet,dividendNet,latestDividends,dividendReceiptState,confirmDividendReceipt} from '../../supabase/cfh-dividend-receipts.mjs';
import {validateRecord} from '../../supabase/cfh-portfolio-model.mjs';
const now=new Date('2026-10-22T09:00:00Z');
const pending={id:'col-payment',kind:'dividend',asset:'stock',broker:'COL Financial',symbol:'AREIT',shares:100,perShare:1,tax:0,paymentDate:'2026-10-20',status:'upcoming',at:'2026-10-19T01:00:00Z'};
test('matching receipt preserves the schedule and estimate without mutating the pending record',()=>{
 const paid=confirmDividendReceipt(pending,{amount:'100.00',paidDate:'2026-10-20'},now);
 assert.equal(paid.expectedNetAmount,100);assert.equal(paid.receivedNetAmount,100);assert.equal(paid.varianceAmount,0);assert.equal(paid.paymentDate,'2026-10-20');assert.equal(paid.paidDate,'2026-10-20');assert.equal(paid.recordId,pending.id);assert.equal(pending.status,'upcoming');assert.equal(paid.verification,'user_confirmed');
 assert.deepEqual(validateRecord(JSON.parse(JSON.stringify(paid))),paid);
});
test('incorrect estimate keeps the actual amount separate and paid totals count it once',()=>{
 const paid={...confirmDividendReceipt(pending,{amount:'90.00',paidDate:'2026-10-21',reference:'  CREDIT-123  '},now),id:'receipt',at:now.toISOString()};
 assert.equal(expectedDividendNet(paid),100);assert.equal(dividendNet(paid),90);assert.equal(paid.varianceAmount,-10);assert.equal(paid.reference,'CREDIT-123');
 const other={...pending,id:'dragon-payment',broker:'DragonFi',shares:200};
 const all=latestDividends([pending,other,paid,paid]);assert.equal(all.length,2);
 assert.equal(all.filter(r=>r.status==='paid').reduce((n,r)=>n+dividendNet(r),0),90);
 assert.equal(all.find(r=>r.broker==='DragonFi').status,'upcoming');
});
test('larger receipts are retained and confirming an already paid record is rejected',()=>{
 const paid=confirmDividendReceipt(pending,{amount:'105.25',paidDate:'2026-10-22'},now);assert.equal(paid.varianceAmount,5.25);
 assert.throws(()=>confirmDividendReceipt(paid,{amount:'105.25',paidDate:'2026-10-22'},now),/already been confirmed/);
});
test('unconfirmed dividends remain pending after their payment date and dates use Manila',()=>{
 assert.equal(dividendReceiptState(pending,'2026-10-19'),'expected');assert.equal(dividendReceiptState(pending,'2026-10-20'),'due');assert.equal(dividendReceiptState(pending,'2026-10-22'),'overdue');assert.equal(pending.status,'upcoming');
 assert.doesNotThrow(()=>confirmDividendReceipt(pending,{amount:'100',paidDate:'2026-10-23'},new Date('2026-10-22T16:01:00Z')));
});
test('blank, zero, negative, imprecise and nonnumeric receipts and invalid/future dates are rejected',()=>{
 for(const amount of ['', ' ', '0', '-1', '90.001', 'NaN', '1e3', '1000000000001'])assert.throws(()=>confirmDividendReceipt(pending,{amount,paidDate:'2026-10-20'},now));
 for(const paidDate of ['2026-02-30','2026-10-23','invalid'])assert.throws(()=>confirmDividendReceipt(pending,{amount:'90',paidDate},now));
 assert.throws(()=>confirmDividendReceipt(pending,{amount:'90',paidDate:'2026-10-20',reference:'x'.repeat(121)},now));
});
test('equal timestamp updates converge on the confirmed receipt and old paid entries still work',()=>{
 const paid={...confirmDividendReceipt(pending,{amount:'90',paidDate:'2026-10-21'},now),id:'receipt',at:pending.at};
 for(const records of [[pending,paid],[paid,pending]])assert.equal(latestDividends(records)[0].receivedNetAmount,90);
 const legacy={...pending,status:'paid',tax:10};assert.equal(dividendNet(legacy),90);assert.equal(validateRecord(legacy),legacy);
 assert.throws(()=>validateRecord({...paid,varianceAmount:0}),/difference/);
 assert.throws(()=>validateRecord({...paid,status:'upcoming'}),/confirmed/);
});

test('editable withholding tax confirms actual net without changing the dividend schedule',()=>{
 const row={...pending,symbol:'MREIT',shares:100,perShare:.2762,grossEstimate:true};
 const paid=confirmDividendReceipt(row,{amount:'24.86',tax:'2.76',paidDate:'2026-10-20'},now);
 assert.equal(paid.tax,2.76);assert.equal(paid.expectedNetAmount,24.86);assert.equal(paid.receivedNetAmount,24.86);assert.equal(paid.varianceAmount,0);assert.equal(row.tax,0);assert.equal(row.status,'upcoming');assert.equal(paid.paymentDate,row.paymentDate);assert.equal(dividendNet(paid),24.86);
 const different=confirmDividendReceipt(row,{amount:'24.80',tax:'2.76',paidDate:'2026-10-20'},now);assert.equal(different.varianceAmount,-.06);
});
test('withholding rejects invalid, negative, excess and imprecise tax amounts',()=>{
 for(const tax of ['', '-1','100.01','1.001','NaN'])assert.throws(()=>confirmDividendReceipt(pending,{amount:'90',tax,paidDate:'2026-10-20'},now),/withholding tax/);
 const noTax=confirmDividendReceipt(pending,{amount:'100',tax:'0',paidDate:'2026-10-20'},now);assert.equal(noTax.tax,0);assert.equal(noTax.expectedNetAmount,100);
});

test('past-date estimate appears under Paid without creating a confirmed receipt',async()=>{
 const {dividendHistoryTab,dividendHistoryTotals}=await import('../../supabase/cfh-dividend-receipts.mjs');
 const row={...pending,grossEstimate:true};
 assert.equal(dividendHistoryTab(row,'2026-10-20'),'upcoming');
 assert.equal(dividendHistoryTab(row,'2026-10-21'),'paid');
 assert.equal(row.status,'upcoming');
 assert.deepEqual(dividendHistoryTotals([row]),{confirmed:0,estimated:90});
 const paid=confirmDividendReceipt(row,{amount:'89',paidDate:'2026-10-21'},now);
 assert.equal(dividendHistoryTab(paid,'2026-10-21'),'paid');
 assert.deepEqual(dividendHistoryTotals([paid]),{confirmed:89,estimated:0});
});

test('newly confirmed historical receipt sorts first without altering payment dates',async()=>{
 const {sortDividendHistory}=await import('../../supabase/cfh-dividend-receipts.mjs');
 const old=confirmDividendReceipt(pending,{amount:'100',paidDate:'2026-10-20'},now);
 const recent={...old,id:'recent',confirmedAt:'2026-10-23T09:00:00Z',paidDate:'2026-10-01'};
 const legacy={...pending,id:'legacy',status:'paid',paymentDate:'2026-10-21'};
 assert.deepEqual(sortDividendHistory([legacy,old,recent],'paid').map(r=>r.id),['recent',old.id,'legacy']);
 assert.equal(recent.paymentDate,pending.paymentDate);
 assert.deepEqual(sortDividendHistory([{...pending,id:'later',paymentDate:'2026-10-25'},pending],'upcoming').map(r=>r.id),[pending.id,'later']);
});

test('reopened past-date receipt returns to Upcoming and reconfirmation does not duplicate it',async()=>{
 const {reopenDividendReceipt,dividendHistoryTab,dividendHistoryTotals}=await import('../../supabase/cfh-dividend-receipts.mjs');
 const paid={...confirmDividendReceipt(pending,{amount:'90',paidDate:'2026-10-21'},now),id:'paid',at:now.toISOString()};
 const reopened={...reopenDividendReceipt(paid),id:'reopened',at:'2026-10-23T09:00:00Z'};
 assert.equal(reopened.paymentDate,pending.paymentDate);
 assert.equal(reopened.recordId,pending.id);
 assert.equal(reopened.receivedNetAmount,undefined);
 assert.equal(dividendHistoryTab(reopened,'2026-10-24'),'upcoming');
 assert.deepEqual(dividendHistoryTotals(latestDividends([pending,paid,reopened])),{confirmed:0,estimated:100});
 const again={...confirmDividendReceipt(reopened,{amount:'95',paidDate:'2026-10-22'},new Date('2026-10-24T09:00:00Z')),id:'again',at:'2026-10-24T09:00:00Z'};
 assert.deepEqual(dividendHistoryTotals(latestDividends([pending,paid,reopened,again])),{confirmed:95,estimated:0});
 assert.equal(dividendHistoryTab(again,'2026-10-24'),'paid');
 assert.throws(()=>reopenDividendReceipt(reopened),/Only confirmed/);
});

test('dividend income credits scheduled payouts once per broker and uses the actual amount after confirmation',async()=>{
 const {withDividendIncome}=await import('../../supabase/cfh-dividend-receipts.mjs');
 const linked={id:'cash-1',kind:'cash',asset:'stock',broker:pending.broker,action:'deposit',price:100,cashSource:'dividend',dividendRecordId:pending.id};
 const cash=(records,dividends,today)=>withDividendIncome(records,dividends,today,'2026-10-20').filter(r=>r.cashSource==='dividend');
 assert.deepEqual(cash([], [pending], '2026-10-19'),[]);
 assert.deepEqual(withDividendIncome([], [pending], '2026-12-12'),[]);
 const estimate=cash([], [pending], '2026-10-20')[0];
 assert.equal(estimate.price,100);
 assert.equal(estimate.dividendEstimated,true);
 const paid=confirmDividendReceipt(pending,{amount:'95',paidDate:'2026-10-20'},now);
 const other={...pending,id:'other',broker:'DragonFi'};
 const rows=cash([linked],[paid,other],'2026-10-22');
 assert.deepEqual(rows.map(r=>[r.broker,r.price,r.dividendEstimated]),[[pending.broker,95,false],['DragonFi',100,true]]);
 assert.equal(rows[0].id,linked.id);
 assert.deepEqual(cash([linked],[{...pending,verification:'user_reopened'}],'2026-10-22'),[]);
 const balance={id:'opening',kind:'cash',asset:'stock',broker:pending.broker,price:158.24,at:'2026-10-22T00:00:00Z'};
 assert.deepEqual(cash([balance],[paid],'2026-10-22'),[]);
 const corrected={...paid,id:'correction',at:'2026-10-23T00:00:00Z',receivedNetAmount:96,varianceAmount:-4};
 assert.deepEqual(cash([linked],[paid,corrected],'2026-10-23').map(r=>r.price),[96]);
});
