import test from 'node:test';
import assert from 'node:assert/strict';
import {isSpaceMarker,insertAtSpace,ensureChecklistCreationOrder,previousCreatedChecklist,setChecklistText} from '../../supabase/cfh-notes-model.mjs';
import {nameTotals,noteShareText,findNoteMatches} from '../../supabase/cfh-notes-tools.mjs';
import {mergeNote} from '../../supabase/cfh-notes-sync.mjs';
test('first-name matching is optional, case insensitive, exact word and excludes checked and load',()=>{
 const items=['200 Mak','500 mak Parcel','300 Makoy','150 MAK Load','100 Mak','90 Mak Parcel','30 Load Jayson'].map((text,i)=>({id:String(i),text,addedOrder:i+1,checked:i===5}));
 assert.deepEqual([...nameTotals(items,true)],[['4','Total ₱950']]);
 assert.deepEqual([...nameTotals(items)],[['4','Total ₱300']]);
 assert.match(noteShareText({kind:'list',items,matchFirstName:true}),/100 Mak \(Total ₱950\)/);
 items[4].checked=true;assert.equal(nameTotals(items,true).get('3'),'Total ₱850');
});
test('multiple permanent markers preserve position and do not become entries',()=>{
 const marker={id:'s',text:'[Space]',spaceMarker:true},other={id:'t',text:'[space]',spaceMarker:true},divider={id:'d',text:'---',divider:true};
 const items=[marker,divider,other];const note={kind:'list',permanentSpace:true,items};
 assert.equal(isSpaceMarker(marker,note),true);assert.equal(isSpaceMarker(marker,{}),false);
 const a={id:'a',text:''},b={id:'b',text:''};setChecklistText(a,'100 Mak',1,items);insertAtSpace(items,marker,a);setChecklistText(b,'200 Mak',2,items);insertAtSpace(items,other,b);
 assert.deepEqual(items.map(i=>i.id),['a','s','d','b','t']);
 ensureChecklistCreationOrder(items);assert.equal(marker.creationOrder,undefined);assert.equal(previousCreatedChecklist(items,b),a);
 assert.equal(marker.createdAt,undefined);assert.equal(findNoteMatches(note,'space').length,0);assert.doesNotMatch(noteShareText(note),/\[space\]/i);
});
test('concurrent edits to a permanent space stay before its marker',()=>{
 const s={id:'s',text:'[Space]',spaceMarker:true};const base={id:'n',permanentSpace:true,items:[s]};
 const local={...base,items:[{id:'a',text:'100 Mak'},s]},remote={...base,items:[{id:'b',text:'200 Mak'},s]};
 assert.deepEqual(mergeNote(base,local,remote).items.map(i=>i.id),['a','b','s']);
});
