import test from 'node:test';
import assert from 'node:assert/strict';
import {collectSmartAmounts,parseSmartTotal,reconcileSmartTotal,serializeSmartTotal,smartTotal} from '../../supabase/cfh-notes-math.mjs';
test('new numbers update existing total and retain exclusions and operators',()=>{
 const model=parseSmartTotal('= 128 + ~311~ × 50');
 const next=reconcileSmartTotal(model,collectSmartAmounts('128 Mcdo\n311 Toll\n50 Parking\n600 Gas\n'));
 assert.equal(serializeSmartTotal(next),'= 128 + ~311~ × 50 + 600');
 assert.equal(smartTotal(next),'7,000');
});
test('editing and deleting source amounts retain remaining settings',()=>{
 const model=parseSmartTotal('= 100 + ~200~ − 300');
 const changed=reconcileSmartTotal(model,['100','250','300']);
 assert.equal(serializeSmartTotal(changed),'= 100 + ~250~ − 300');
 assert.equal(serializeSmartTotal(reconcileSmartTotal(changed,['100','300'])),'= 100 − 300');
});
test('empty totals remain live and round-trip safely',()=>{
 const empty=reconcileSmartTotal(parseSmartTotal('= 100'),[]);
 assert.equal(smartTotal(empty),'0');
 assert.equal(serializeSmartTotal(reconcileSmartTotal(parseSmartTotal(serializeSmartTotal(empty)),['600'])),'= 600');
});
test('unmodified totals keep identity and settings',()=>{
 const model=parseSmartTotal('= 100 ÷ ~200~ + 300');
 assert.equal(reconcileSmartTotal(model,['100','200','300']),model);
});

test('chained totals use previous result rather than recounting earlier source amounts',async()=>{
 const {smartTotalChain}=await import('../../supabase/cfh-notes-math.mjs');
 const text='128 Mcdo\n311 Toll\n311 Toll\n10 Parking\n35 Park\n50 Parking\n300 Gift\n60 Ice cream\n50 Strawberry\n= 128 + 311 ÷ 311 + 10 + 35 + 50 + 300 + 60 + 50\n500 Gas\n600 Boom\n= 634 + 500 + 600';
 const {entries,amounts}=smartTotalChain(text);
 assert.equal(smartTotal(entries[0].model),'634');
 assert.equal(serializeSmartTotal(entries[1].model),'= 634 + 500 + 600');
 assert.equal(smartTotal(entries[1].model),'1,734');
 assert.deepEqual(amounts,['1,734']);
});
test('changes, exclusions and operators propagate across multiple sections',async()=>{
 const {smartTotalChain}=await import('../../supabase/cfh-notes-math.mjs');
 const {entries}=smartTotalChain('150 A\n200 B\n= 100 + ~200~\n50 C\n= 100 × 50\n10 D\n= 5,000 − 10');
 assert.deepEqual(entries.map(e=>smartTotal(e.model)),['150','7,500','7,490']);
 assert.equal(serializeSmartTotal(entries[1].model),'= 150 × 50');
});
test('invalid upstream result propagates instead of silently resetting',async()=>{
 const {smartTotalChain}=await import('../../supabase/cfh-notes-math.mjs');
 const {entries}=smartTotalChain('100 A\n0 B\n= 100 ÷ 0\n50 C\n= 100 + 50');
 const saved=serializeSmartTotal(entries[1].model);
 assert.equal(saved,'= Invalid + 50');
 assert.equal(smartTotal(parseSmartTotal(saved)),'Invalid');
});
test('carry operand keeps its exclusion when its result changes to a duplicate',async()=>{
 const {smartTotalChain}=await import('../../supabase/cfh-notes-math.mjs');
 const {entries}=smartTotalChain('200 A\n= 100\n100 B\n200 C\n= ~100~ + 100 × 200');
 assert.equal(serializeSmartTotal(entries[1].model),'= ~200~ + 100 × 200');
});
test('live Android atom boundaries work even without newline before or after a total',async()=>{
 const {smartTotalChain}=await import('../../supabase/cfh-notes-math.mjs');
 const a='= 128 + 311 + 311 + 10 + 35 + 50 + 300 + 60 + 50 + 500',b=a+' + 5,787 + 456 + 567';
 const prefix='128 Mcdo\n311 Toll\n311 Toll\n10 parking\n35 parking\n50 parking\n300 gift\n60 ice\n50 strawberry\n500 blue';
 const middle='\u200b5,787\n456\n567\n';
 const text=prefix+a+middle+b;
 const entries=smartTotalChain(text,[{offset:prefix.length,raw:a},{offset:prefix.length+a.length+middle.length,raw:b}]).entries;
 assert.equal(serializeSmartTotal(entries[1].model),'= 1,755 + 5,787 + 456 + 567');
 assert.equal(smartTotal(entries[1].model),'8,565');
});
