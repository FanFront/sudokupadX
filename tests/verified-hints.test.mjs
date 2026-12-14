import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedUpdates,currentDomains,proofRecord} from '../src/hints/verified.js';
import {diagonalSupport} from '../src/hints/diagonal.js';

const puzzle={cells:[{},{},{},{given:'3'},{}]};
const progress={visible:[true,true,true,true,false],cells:[
  {center:['2','3'],corner:['3']},{},{},{},{}]};
const step={cell:0,affectedCells:[0,1,2,3,4],before:[1,2,3],remaining:[1,2],
  removed:[3],proofDomains:{0:[1,2,3],1:[2,3,4],2:[1,3,4],3:[2,3],4:[3,4]}};
const response={status:'step',step};
test('verified mode preserves incomplete notes, creates distinct domains, skips fog and givens',()=>{
  const before=structuredClone(progress);
  assert.deepEqual(verifiedUpdates(puzzle,progress,response),[
    {index:0,center:['2'],corner:[]},{index:1,center:['2','4'],corner:[]},
    {index:2,center:['1','4'],corner:[]}]);
  assert.deepEqual(progress,before);
  assert.deepEqual(verifiedUpdates(puzzle,progress,{...response,
    step:{...step,assumptionBased:true}}),[]);
});
test('only a proven placement can overwrite a note and it respects locked gates',()=>{
  const result={status:'step',step:{cell:0,before:[1,2,3],removed:[2,3],remaining:[1]}};
  assert.equal(verifiedUpdates(puzzle,progress,result)[0].value,'1');
  assert.equal(verifiedUpdates(puzzle,progress,result,()=>false)[0].value,undefined);
  result.step.forceElimination=true;
  assert.equal(verifiedUpdates(puzzle,progress,result)[0].value,undefined);
});
test('proven domains follow undo, redo and fog visibility independently of notes',()=>{
  const record=proofRecord({},progress.visible,step,verifiedUpdates(puzzle,progress,response));
  const history=[record,{kind:'pen'}];
  assert.deepEqual(currentDomains(history,progress.visible)[0],[1,2]);
  history.push({kind:'cell'});
  assert.deepEqual(currentDomains(history,progress.visible),{});
  history.pop();
  assert.deepEqual(currentDomains(history,progress.visible)[1],[2,4]);
  assert.deepEqual(currentDomains(history,[true,true,true,true,true]),{});
  assert.deepEqual(currentDomains([],progress.visible),{});
  assert.deepEqual(currentDomains([record],progress.visible)[2],[1,4]);
});
test('diagonal repeats are allowed across boxes and exhausted budgets prove nothing',()=>{
  const args=[[0,10,20],[[1,2,3],[1,2,3],[1,2,3]],4,[{cells:[0,10]}]];
  const supports=diagonalSupport(...args);
  assert.deepEqual([...supports[2]],[1]);
  assert.deepEqual([...supports[0]].sort(),[1,2]);
  assert.equal(diagonalSupport(...args,5),null);
});
