import test from 'node:test';
import assert from 'node:assert/strict';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {trustedGraphHint} from '../src/hints/trusted-graph.js';
import {buildTrustedClassicCandidates,markTrustedResult} from '../src/hints/sudoku-core-adapter.js';
import {buildHintPlusUpdates} from '../src/hints/apply.js';

const digits=Array.from({length:9},(_,i)=>i+1);
function sample(){
  const puzzle={rows:9,cols:9,rules:'标准数独，每行、每列、每宫不重复',
    cells:Array.from({length:81},()=>({given:null})),regions:[],sectors:[],
    hintConstraints:[{type:'classic_sudoku',cells:Array.from({length:81},(_,i)=>i)}]};
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({value:null,center:[],corner:[]}))};
  return {puzzle,progress};
}
test('typed hint+ consumes note domains; ordinary hints do not',()=>{
  const {puzzle,progress}=sample();
  for(const [i,ds] of [[0,[3,4]],[3,[3,5]],[6,[4,5]],[8,[3,4,5,9]]])
    progress.cells[i].center=ds.map(String);
  const normal=nextAdventureHint(puzzle,progress,2,8);
  assert.notEqual(normal.status,'step');
  const trusted=nextAdventureHint(puzzle,progress,2,8,true);
  assert.equal(trusted.status,'step');
  assert.equal(trusted.step.assumptionBased,true);
  assert.equal(trusted.step.cell,8);
  assert.deepEqual(trusted.step.remaining,[9]);
  assert.deepEqual(buildHintPlusUpdates(puzzle,progress,trusted),[{index:8,corner:[],center:[],value:'9'}]);
});
test('hidden notes are ignored and an empty note is not an empty domain',()=>{
  const {puzzle,progress}=sample();
  progress.visible[0]=false;
  progress.cells[0].center=['7'];
  assert.notEqual(nextAdventureHint(puzzle,progress,1,0,true).status,'step');
  progress.visible[0]=true;
  const result=nextAdventureHint(puzzle,progress,1,0,true);
  assert.equal(result.step.cell,0);
  assert.equal(result.step.placement,true);
  assert.equal(buildHintPlusUpdates(puzzle,progress,result)[0].value,'7');
});
test('typed trust uses notes in visible declared variant relationships',()=>{
  const {puzzle,progress}=sample();
  puzzle.hintConstraints.push({type:'kropki',cells:[[0,0],[0,1]],dot:'white'});
  progress.cells[0].center=['3','5'];
  progress.cells[1].center=['2','4','7'];
  const result=nextAdventureHint(puzzle,progress,1,1,true);
  assert.equal(result.step.method,'kropki');
  assert.equal(result.step.assumptionBased,true);
  assert.equal(result.step.cell,1);
  assert.deepEqual(result.step.removed,[7]);
});
test('classic adapter seeds notes, keeps unmarked legal candidates and rejects impossible masks',()=>{
  const board=Array(81).fill(null);
  const legal=Array.from({length:81},()=>[...digits]);
  const notes=Array.from({length:81},()=>[]);
  notes[0]=[3,4];notes[1]=[3,5];
  const candidates=buildTrustedClassicCandidates(board,legal,notes);
  assert.deepEqual(candidates[0],[3,4]);
  assert.deepEqual(candidates[2],digits);
  legal[0]=[1,2];
  assert.equal(buildTrustedClassicCandidates(board,legal,notes),null);
});
test('explicit conditional placement can apply with no removed marks or no prior notes',()=>{
  const {puzzle,progress}=sample();
  const response=markTrustedResult({status:'step',step:{cell:0,method:'hidden_single',remaining:[4],before:[4],removed:[]}},true);
  assert.equal(response.step.assumptionBased,true);
  assert.equal(response.step.placement,true);
  assert.deepEqual(buildHintPlusUpdates(puzzle,progress,response),[{index:0,corner:[],center:[],value:'4'}]);
  assert.deepEqual(buildHintPlusUpdates(puzzle,progress,response,()=>false),[]);
});
test('candidate graph uses actual house links and refuses a fogged chain source',()=>{
  // XY chain: {1,2}--{2,3}--{3,1}; target {1,4} sees both ends.
  const progress={visible:[true,true,true,true],cells:[{center:['1','2']},{center:['2','3']},{center:['3','1']},{center:['1','4']}]};
  const layout={domains:[4,4,4,4],houses:[{cells:[0,1],n:0},{cells:[1,2],n:0},{cells:[0,3],n:0},{cells:[2,3],n:0}]};
  const state={values:[0,0,0,0],candidates:[[1,2],[2,3],[3,1],[1,4]]};
  const step=trustedGraphHint(progress,layout,state,4,3);
  assert.equal(step?.cell,3);
  assert.deepEqual(step.removed,[1]);
  assert.equal(step.assumptionBased,true);
  progress.visible[1]=false;
  assert.equal(trustedGraphHint(progress,layout,state,4,3),null);
});
