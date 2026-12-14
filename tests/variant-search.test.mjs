import test from 'node:test';
import assert from 'node:assert/strict';
import {canSearchVariant,variantProof} from '../src/hints/variant-search.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {verifiedUpdates} from '../src/hints/verified.js';

const indices=Array.from({length:81},(_,i)=>i);
const rules=[{type:'classic_sudoku',cells:indices}];
const puzzle={rows:9,cols:9,cells:indices.map(()=>({})),hintConstraints:rules};
const visible=indices.map(()=>true);
const id='boss-frudzw3n73';
const {houses}=gridsAndHouses(puzzle,rules);
const grid=indices.map(i=>(Math.floor(i/9)*3+Math.floor(i/27)+i%9)%9+1);
function domains(){
  // The two symbols may be exchanged globally. One increasing pair
  // resolves that symmetry without relying on a supplied answer.
  return {values:grid.map(d=>d<=2?0:d),candidates:grid.map(d=>d<=2?[1,2]:null)};
}
const thermo=[...rules,{type:'thermo',cells:[0,1]}];

test('a valid completion alone cannot justify a hint, adding a thermo forces one',()=>{
  const state=domains(),before=structuredClone(state);
  assert.equal(variantProof(puzzle,houses,rules,state).status,'stalled');
  const result=variantProof(puzzle,houses,thermo,state,1);
  assert.equal(result.step.method,'variant_contradiction');
  assert.equal(result.step.cell,1);
  assert.deepEqual(result.step.remaining,[2]);
  assert.deepEqual(result.step.removed,[1]);
  assert.deepEqual(state,before);
});

test('incomplete searches and inconsistent variants never produce an edit',()=>{
  const progress={visible,cells:indices.map(()=>({center:[],corner:[]}))};
  for(const [result,expected] of [
    [variantProof(puzzle,houses,thermo,domains(),0,1),'search_limit'],
    [variantProof(puzzle,houses,[...thermo,{type:'thermo',cells:[1,0]}],domains()),'variant_conflict']
  ]){
    assert.equal(result.status,expected);
    assert.equal(selectHint(result,puzzle,progress,5,-1),result);
    assert.deepEqual(verifiedUpdates(puzzle,progress,result),[]);
  }
});

test('variant fallback requires an audited ID, complete visibility and a classic declaration',()=>{
  assert.equal(canSearchVariant(puzzle,visible,id),true);
  assert.equal(canSearchVariant(puzzle,visible,'digits-of-despair'),false);
  assert.equal(canSearchVariant(puzzle,visible,'online:'+id),false);
  assert.equal(canSearchVariant(puzzle,visible.with(0,false),id),false);
  assert.equal(canSearchVariant({...puzzle,hintConstraints:[]},visible,id),false);
  assert.equal(canSearchVariant({...puzzle,rows:6},visible,id),false);
});
test('ordinary deductions still take precedence at tier five',()=>{
  const progress={visible,entryId:id,cells:indices.map(i=>({value:i?String(grid[i]):null}))};
  const result=nextAdventureHint(puzzle,progress,5);
  assert.equal(result.status,'step');
  assert.ok(result.level<5);
  assert.deepEqual(result.step.remaining,[1]);
});

test('selected-cell proof never substitutes another target or trusts a note',()=>{
  const progress={visible,entryId:id,onlyFocus:true,
    cells:grid.map((d,i)=>({value:i===0?null:String(d),center:['8']}))};
  const snapshot=structuredClone(progress);
  const result=nextAdventureHint(puzzle,progress,5,0);
  assert.equal(result.step.cell,0);
  assert.deepEqual(result.step.remaining,[1]);
  assert.equal(nextAdventureHint(puzzle,progress,5,1).status,'focus_unproved');
  assert.equal(nextAdventureHint(puzzle,progress,4,0).status,'focus_unproved');
  assert.equal(nextAdventureHint(puzzle,progress,5,0,true).step,null);
  assert.equal(nextAdventureHint(puzzle,{...progress,visible:visible.with(12,false)},5,0).step,null);
  assert.deepEqual(progress,snapshot);
  assert.equal(variantProof(puzzle,houses,rules,domains(),0,500,true).status,'focus_unproved');
});

test('a full grid still needs game confirmation before reporting completion',()=>{
  const progress={visible,entryId:id,cells:grid.map(String).map(value=>({value}))};
  assert.equal(nextAdventureHint(puzzle,progress,5).status,'filled');
  assert.equal(nextAdventureHint(puzzle,{...progress,solved:true},5).status,'complete');
});
