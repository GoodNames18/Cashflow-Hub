import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeBackDecision} from '../../supabase/cfh-edge-back.mjs';
test('edge back commits only a sufficiently long horizontal swipe',()=>{
 assert.equal(edgeBackDecision(120,20,390),'commit');
 assert.equal(edgeBackDecision(35,0,390),'cancel');
 assert.equal(edgeBackDecision(120,100,390),'cancel');
 assert.equal(edgeBackDecision(-150,0,390),'cancel');
});
