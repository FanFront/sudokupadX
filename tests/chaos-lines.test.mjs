import assert from 'node:assert/strict';
import test from 'node:test';
import {jointLineStep} from '../src/hints/chaos-lines.js';
import {regionWalk} from '../src/hints/chaos-marks.js';
import {replayBoard} from '../src/hints/replay-board.js';
import {proofRecord,verifiedUpdates} from '../src/hints/verified.js';

function board(){
  const values=Array(81).fill(0),candidates=values.map(()=>[1,2,3,4,5,6,7,8,9]);
  const cells=values.map(()=>({center:[],corner:[]}));
  return {state:{values,candidates},g:{cells,visible:values.map(()=>true)}};
}

test('zip endpoints sharing a whisper narrow its middle without forcing 9',()=>{
  const {state,g}=board();
  const zip={type:'zipline',cells:[61,70,79,78,77]};
  const lines=[zip,{type:'whisper',cells:[61,69,77]}];
  state.candidates[69]=[1,2,3,6,7,8,9];
  g.cells[69].center=['1','9'];
  const step=jointLineStep(state,[{cells:zip.cells}],lines,g);
  assert.equal(step.cell,69);
  assert.deepEqual(step.remaining,[8,9]);
  assert.match(step.reason,/1＋4/);
  // Without the all-different group the equal pairs may reuse digits.
  const weaker=jointLineStep(state,[],lines,g);
  assert.ok(weaker.cell!==69||weaker.remaining.includes(7));
});

test('two black dots lock 2 and 4 across a partial group in one undoable edit',()=>{
  const {state,g}=board();
  const rules=[[54,63],[63,64]].map(cells=>({type:'kropki',dot:'black',cells}));
  const targets=[27,36,45,72];
  state.candidates[54]=state.candidates[64]=[1,2,4,8];
  state.candidates[63]=[2,4];
  state.candidates[36]=[1,2,3,4,5];
  g.cells[45].corner=['1','4'];
  const step=jointLineStep(state,[{cells:[...targets,54,63,64]}],rules,g);
  assert.equal(step.method,'chaos_lock');
  assert.deepEqual([...step.affectedCells].sort(),targets);
  assert.deepEqual(step.removed,[2,4]);
  step.proofDomains=Object.fromEntries(targets.map(i=>[i,state.candidates[i]]));
  const edits=verifiedUpdates({cells:g.cells},g,{status:'step',step});
  assert.equal(edits.length,4);
  assert.deepEqual(edits[2].corner,['1']);
  assert.deepEqual(proofRecord({},g.visible,step,edits).domains[36],[1,3,5]);
  assert.deepEqual(g.cells[45].corner,['1','4']);
});

test('a shape walkthrough never writes a guessed digit and clears at the conclusion',()=>{
  const result={group:[0,1],explanation:'补画宫界',trials:[{extra:[2],anchor:0,assumption:'试拼',
    steps:[{kind:'deduction',cells:[1],before:3,after:1,text:'只剩 1'}],cells:[1,2],text:'重复'}]};
  const path=regionWalk(result).walks[0];
  assert.deepEqual(path.region,[0,2]);
  assert.equal(replayBoard(path,0).size,0);
  assert.equal(replayBoard(path,1).get(1).digit,1);
  assert.equal(path.steps.at(-1).kind,'conflict');
  assert.equal(replayBoard(path,path.steps.length).size,0);
});
