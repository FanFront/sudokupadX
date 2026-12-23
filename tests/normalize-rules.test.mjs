import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRule,standardBoxDimensions} from '../src/hints/normalize-rules.js';
import {createHintCache,buildHintCacheKey} from '../src/hints/cache.js';
import {verifiedGraphHint} from '../src/hints/trusted-graph.js';

function standard9Houses(){
  const houses=[];
  for(let i=0;i<9;i++){
    houses.push({cells:Array.from({length:9},(_,k)=>i*9+k),kind:'row',n:9,description:'第 '+(i+1)+' 行'});
    houses.push({cells:Array.from({length:9},(_,k)=>k*9+i),kind:'column',n:9,description:'第 '+(i+1)+' 列'});
    houses.push({cells:Array.from({length:9},(_,k)=>(Math.floor(i/3)*3+Math.floor(k/3))*9+(i%3)*3+k%3),kind:'box',n:9,description:'第 '+(i+1)+' 宫'});
  }
  return houses;
}

function emptyState(candidates,values=Array(81).fill(0)){
  return {values,candidates};
}

test('normalizeRule maps Rust hintRules schemas accurately without mutation',()=>{
  assert.deepEqual(standardBoxDimensions(9),[3,3]);
  assert.deepEqual(standardBoxDimensions(6),[2,3]);
  assert.deepEqual(standardBoxDimensions(4),[2,2]);

  const rawParity={type:'parity',cells:[4],dot:'odd'};
  assert.deepEqual(normalizeRule(rawParity,9,9),{type:'odd',cells:[4],dot:'odd'});
  assert.equal(rawParity.type,'parity');
  assert.deepEqual(normalizeRule({type:'parity',cells:[4],dot:'even'},9,9),{type:'even',cells:[4],dot:'even'});
  assert.equal(normalizeRule({type:'parity',cells:[4]},9,9),null);

  assert.deepEqual(normalizeRule({type:'thermo_unknown',cells:[0,1,2]},9,9),{type:'ambiguous_thermo',cells:[0,1,2]});

  const rawClone={type:'clone',cells:[0,40]};
  assert.deepEqual(normalizeRule(rawClone,9,9),{type:'clone',cells:[0,40],groups:[[0],[40]]});
  assert.equal(rawClone.groups,undefined);

  const rs=normalizeRule({type:'region_sum',cells:[1,2,3,4]},9,9);
  assert.deepEqual(rs.segments,[[1,2],[3,4]]);

  const rs6=normalizeRule({type:'region_sum',cells:[0,1,2,3]},6,6);
  assert.deepEqual(rs6.segments,[[0,1,2],[3]]);
});

test('createHintCache evicts LRU entries and buildHintCacheKey tracks scope and notes',()=>{
  const cache=createHintCache(2);
  cache.set('a',1);
  cache.set('b',2);
  assert.equal(cache.get('a'),1); // 'a' becomes MRU
  cache.set('c',3); // evicts 'b'
  assert.equal(cache.get('b'),undefined);
  assert.equal(cache.get('a'),1);
  assert.equal(cache.get('c'),3);
  assert.equal(cache.size(),2);
  cache.clear();
  assert.equal(cache.size(),0);

  const k1=buildHintCacheKey('wasm',{input:'x',cells:[{value:null,center:['1'],corner:[]}],tier:4,focus:'',trustNotes:false,scopeCells:[0,1,2]});
  const k2=buildHintCacheKey('wasm',{input:'x',cells:[{value:null,center:['1'],corner:[]}],tier:4,focus:'',trustNotes:false,scopeCells:[3,4,5]});
  const k3=buildHintCacheKey('wasm',{input:'x',cells:[{value:null,center:['2'],corner:[]}],tier:4,focus:'',trustNotes:false,scopeCells:[0,1,2]});
  assert.notEqual(k1,k2);
  assert.notEqual(k1,k3);
});

test('verifiedGraphHint finds XY-Wing on non-assumed board and respects scope',()=>{
  const houses=standard9Houses();
  const domains=Array(81).fill(9);
  const candidates=Array.from({length:81},()=>[1,4,5,6,7,8,9]);
  // Pivot R1C1 (0) = {1,2}, pincer A R1C5 (4) = {1,3}, pincer B R4C1 (27) = {2,3}
  // Common peer R4C5 (31) contains 3 and loses 3.
  candidates[0]=[1,2];
  candidates[4]=[1,3];
  candidates[27]=[2,3];
  candidates[31]=[3,4,5];
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({center:[],corner:[]}))};
  const step=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,3,-1,null);
  assert.ok(step);
  assert.equal(step.method,'xy_wing');
  assert.equal(step.assumptionBased,false);
  assert.equal(step.cell,31);
  assert.deepEqual(step.removed,[3]);

  // Scope excluding cell 31 suppresses the elimination.
  assert.equal(verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,3,-1,new Set([0,1,2])),null);
});

test('verifiedGraphHint finds Skyscraper and blocks strong links across fog',()=>{
  const houses=standard9Houses();
  const domains=Array(81).fill(9);
  const candidates=Array.from({length:81},()=>[1,2,3,4,6,7,8,9]);
  // Digit 5 conjugate pair in row 0 at (0, 3) and row 3 at (27, 31).
  // Free ends: R1C4 (3) and R4C5 (31). Targets: R3C5 (22) and R4C4 (30).
  // Wait: row 3 must have ONLY (27, 31)! Put 30 on row 3? No, R4C4 IS row 3!
  // So eliminate in R3C5 (22) and R2C5 (13) (both see R1C4 in box 2 and R4C5 in col 4).
  for(const i of [0,3,27,31,13,22])candidates[i]=[5,6,7];
  // Decoy 5s in col 3 (48, 57), col 4 (49, 58), row 5 (52), row 6 (61), box 7 (66) so no extra pairs exist.
  for(const i of [48,49,52,57,58,61,66])candidates[i]=[5,8,9];
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({center:[],corner:[]}))};
  const step=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,3,-1,null);
  assert.ok(step);
  assert.equal(step.method,'skyscraper');
  assert.equal(step.assumptionBased,false);
  assert.deepEqual(step.removed,[5]);
  assert.ok((step.affectedCells||[step.cell]).includes(13));
  assert.ok((step.affectedCells||[step.cell]).includes(22));

  // Hide one unrelated cell in row 0 -> row 0 conjugate pair is no longer trustworthy.
  progress.visible[8]=false;
  const fogged=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,3,-1,null);
  assert.equal(fogged,null);
});

test('verifiedGraphHint finds Two-String Kite',()=>{
  const houses=standard9Houses();
  const domains=Array(81).fill(9);
  const candidates=Array.from({length:81},()=>[1,2,3,4,5,6,7,9]);
  // Digit 8: row 0 pair at (1, 6); col 0 pair at (9, 54).
  // (1) and (9) share box 0; far ends (6)=R1C7 and (54)=R7C1 see R7C7 (60).
  // Decoys outside row 0 / col 0 prevent row 6 & col 6 from forming a competing skyscraper.
  for(const i of [1,6,9,54,60,59,62,24,42])candidates[i]=[8,1,2];
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({center:[],corner:[]}))};
  const step=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,3,-1,null);
  assert.ok(step);
  assert.equal(step.method,'two_string_kite');
  assert.equal(step.cell,60);
  assert.deepEqual(step.removed,[8]);
  assert.equal(step.assumptionBased,false);
});

test('verifiedGraphHint finds W-Wing at tier 4 (and skips at tier 3)',()=>{
  const houses=standard9Houses();
  const domains=Array(81).fill(9);
  // Default cells do NOT contain 1 so row 8 has an exact conjugate pair on 1 at (72, 76).
  const candidates=Array.from({length:81},()=>[2,3,4,5,6,7,8,9]);
  // Wings: R1C1 (0)={1,3}, R5C5 (40)={1,3}.
  // Strong link on 1 in row 8: R9C1 (72) sees R1C1, R9C5 (76) sees R5C5.
  // Break col/box strong links on 1 around wings and bridge ends using decoys.
  candidates[0]=[1,3];
  candidates[40]=[1,3];
  candidates[72]=[1,4,5];
  candidates[76]=[1,4,5];
  // Ensure every other row/col containing a 1 has >=3 occurrences (no accidental conjugate pairs).
  for(const i of [18,19,20,22,23,24,28,32,37,42,47,51,64,65,66,69,70,71])candidates[i]=[1,6,7];
  // Targets seeing both wings: R1C5 (4) and R5C1 (36) lose 3.
  candidates[4]=[2,3,4];
  candidates[36]=[2,3,4];
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({center:[],corner:[]}))};
  const scope=new Set([4,36]);
  assert.equal(verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,3,-1,scope),null);
  const step=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,4,-1,scope);
  assert.ok(step);
  assert.equal(step.method,'w_wing');
  assert.equal(step.assumptionBased,false);
  assert.deepEqual(step.removed,[3]);
  assert.deepEqual(step.affectedCells,[4,36]);
  // Unscoped, the engine prefers the 5-cell batched medusa_trap on digit 1 over the 2-cell W-Wing.
  const best=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,4,-1,null);
  assert.equal(best?.method,'medusa_trap');
  assert.equal(best?.assumptionBased,false);
  assert.ok((best?.affectedCells||[]).length>=5);
});

test('verifiedGraphHint finds Simple Colouring wrap on non-assumed board',()=>{
  const houses=standard9Houses();
  const domains=Array(81).fill(9);
  const candidates=Array.from({length:81},()=>[1,2,3,4,5,6,8,9]);
  // Digit 7 strong link component:
  // row 0: (0) -- (3)  [0=A, 3=B]
  // col 0: (0) -- (27) [27=B]
  // row 3: (27) -- (30) [30=A]
  // row 1? make col 3 link (3) -- (39) [39=A], now (30)=A and (39)=A share box 4? No, (30) is R4C4, (39) is R5C4 (same col 3 & same box 4)!
  // So colour A (0, 30, 39) wraps and is eliminated!
  for(const i of [0,3,27,30,39])candidates[i]=[7,8,9];
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({center:[],corner:[]}))};
  const step=verifiedGraphHint(progress,{houses,domains},emptyState(candidates),9,4,-1,null);
  assert.ok(step);
  assert.equal(step.method,'simple_coloring');
  assert.equal(step.assumptionBased,false);
  assert.deepEqual(step.removed,[7]);
  assert.ok(step.proof&&step.proof.kind==='colour');
});
