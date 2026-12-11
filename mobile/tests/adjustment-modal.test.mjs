import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
function fixture(){
 const ids=['Card','Cash','Gcash','Earned'].flatMap(x=>['testAddMoney'+x+'Input','testAddMoney'+x+'Description']);
 const fields=Object.fromEntries(ids.map(id=>[id,{id,value:'',dataset:{},disabled:false}]));
 const modal={hidden:false},button={disabled:false},status={style:{}},requests=[];
 fields.testAddMoneyModal=modal;fields.testAddMoneySaveButton=button;fields.testAddMoneySaveStatus=status;
 const ctx=vm.createContext({document:{getElementById:id=>fields[id]},setTestStatus(){},cfhNumber:Number,formatPeso:String,jsonpRequest:(params,success,fail)=>requests.push({params,success,fail}),markTestDashboardLoaded_(){},updateTestAddMoneyModalValues(){}});
 vm.runInContext(html.slice(html.indexOf('    var testAdjustmentBatch='),html.indexOf('    function saveTestAapCollection')),ctx);
 return {ctx,fields,modal,button,status,requests};
}
test('adjustment modal closes only after all successful saves, and repeat taps do not duplicate',()=>{
 const f=fixture();f.fields.testAddMoneyCardInput.value='100';f.fields.testAddMoneyCashInput.value='-20';
 f.ctx.saveTestAddMoneyFields();f.ctx.saveTestAddMoneyFields();assert.equal(f.requests.length,1);assert.equal(f.modal.hidden,false);assert.equal(f.button.disabled,true);
 f.requests[0].success({});assert.equal(f.requests.length,2);assert.equal(f.modal.hidden,false);
 f.requests[1].success({});assert.equal(f.modal.hidden,true);assert.equal(f.button.disabled,false);
});
test('failed save keeps amount and description, shows error and allows retry',()=>{
 const f=fixture();f.fields.testAddMoneyCardInput.value='100';f.fields.testAddMoneyCardDescription.value='corrected count';
 f.ctx.saveTestAddMoneyFields();f.requests[0].fail(Error('offline'));assert.equal(f.modal.hidden,false);assert.equal(f.fields.testAddMoneyCardInput.value,'100');assert.equal(f.fields.testAddMoneyCardDescription.value,'corrected count');assert.match(f.status.textContent,/offline/);
 f.ctx.saveTestAddMoneyFields();f.requests[1].success({});assert.equal(f.modal.hidden,true);
});
test('explicit save waits for in-flight row autosave and does not duplicate',()=>{
 const f=fixture();f.fields.testAddMoneyCardInput.value='100';f.ctx.saveTestAddMoneyField(f.fields.testAddMoneyCardInput);f.ctx.saveTestAddMoneyFields();
 assert.equal(f.requests.length,1);assert.equal(f.modal.hidden,false);f.requests[0].success({});assert.equal(f.modal.hidden,true);
});
