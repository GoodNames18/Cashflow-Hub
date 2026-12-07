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
