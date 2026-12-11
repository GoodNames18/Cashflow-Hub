import test from 'node:test';
import assert from 'node:assert/strict';
import {numberFirstKeyboard,isAppleTouchKeyboard} from '../../supabase/cfh-notes-checklist.mjs';
import {mergeNote} from '../../supabase/cfh-notes-sync.mjs';

test('number-first defaults on, switches after space and leaves other notes unchanged',()=>{
 for(const value of ['', '1000','1,000.50','-25'])assert.equal(numberFirstKeyboard(value,{}),true);
 for(const value of ['1,000 ','1,000 Mak','Mak'])assert.equal(numberFirstKeyboard(value,{}),false);
 for(const value of ['', '1000','1000 Mak'])assert.equal(numberFirstKeyboard(value,{numberFirst:false}),false);
 assert.equal(numberFirstKeyboard('',{numberFirst:true}),true);
});
test('manual keyboard selection overrides automatic switching only if number-first enabled',()=>{
 assert.equal(numberFirstKeyboard('100',{},'text'),false);
 assert.equal(numberFirstKeyboard('100 Mak',{},'decimal'),true);
 assert.equal(numberFirstKeyboard('100',{numberFirst:false},'decimal'),false);
});
test('iPhone and desktop-mode iPad identified, Android and desktop Mac unaffected',()=>{
 assert.equal(isAppleTouchKeyboard({userAgent:'iPhone'}),true);
 assert.equal(isAppleTouchKeyboard({platform:'MacIntel',maxTouchPoints:5}),true);
 assert.equal(isAppleTouchKeyboard({platform:'MacIntel',maxTouchPoints:0}),false);
 assert.equal(isAppleTouchKeyboard({userAgent:'Android'}),false);
});
test('per-note keyboard preference merges with independent edits and can be turned on again',()=>{
 const base={id:'a',items:[{id:'1',text:'100 Mak'}]};
 const remote={...base,items:[{id:'1',text:'200 Mak'}]};
 const merged=mergeNote(base,{...base,numberFirst:false},remote);
 assert.equal(merged.numberFirst,false);
 assert.equal(merged.items[0].text,'200 Mak');
 assert.equal(mergeNote(merged,{...merged,numberFirst:true},merged).numberFirst,true);
});
