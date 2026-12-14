import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guideView} from '../src/hints/guide.js';

const hint={title:'已确定',description:'确定填入 8',target:10,sources:[0,1],
  removed:[4,9],placement:true,affectedCells:[10,12],candidates:'剩余 8',proof:{nodes:[{digit:8}]}};
test('first three stages do not reveal the action, proof or candidate chip',()=>{
  for(const stage of [1,2,3]){
    const view=guideView(hint,'linked_group',9,stage);
    assert.equal(view.concealed,true);
    assert.equal(view.proof,null);
    assert.equal(view.placement,undefined);
    assert.equal(view.candidates,'');
    assert.deepEqual(view.removed,[]);
    assert.deepEqual(view.affectedCells,[]);
    assert.doesNotMatch(view.description,/确定填入|剩余 8/);
    assert.deepEqual(view.sources,stage===3?hint.sources:[]);
    assert.equal(view.target,stage===3?10:-1);
  }
  assert.equal(guideView(hint,'linked_group',9,4),hint);
});
test('small boards clamp the direction to the right edge',()=>{
  assert.match(guideView({...hint,target:7},'hidden_single',4,1).description,/第 4 列/);
});
