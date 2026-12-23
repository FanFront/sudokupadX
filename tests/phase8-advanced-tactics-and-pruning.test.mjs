import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedGraphHint} from '../src/hints/trusted-graph.js';
import {findCombinedConstraintHint} from '../src/hints/constraint-propagation.js';

function classicLayout(){
  const domains=Array(81).fill(9);
  const houses=[];
  for(let r=0;r<9;r++)houses.push({kind:'row',n:9,cells:Array.from({length:9},(_,c)=>r*9+c),description:'第 '+(r+1)+' 行'});
  for(let c=0;c<9;c++)houses.push({kind:'column',n:9,cells:Array.from({length:9},(_,r)=>r*9+c),description:'第 '+(c+1)+' 列'});
  for(let br=0;br<3;br++)for(let bc=0;bc<3;bc++){
    const cells=[];
    for(let dr=0;dr<3;dr++)for(let dc=0;dc<3;dc++)cells.push((br*3+dr)*9+(bc*3+dc));
    houses.push({kind:'box',n:9,cells,description:'第 '+(br*3+bc+1)+' 宫'});
  }
  return {domains,houses};
}

function makeProgress(){
  return {visible:Array(81).fill(true),cells:Array.from({length:81},()=>({center:[],corner:[]}))};
}

test('verifiedGraphHint finds Finned X-Wing at tier 3 with structured fish proof',()=>{
  const layout=classicLayout();
  const progress=makeProgress();
  // Row 0 has digit 5 only at cols 0, 3; Row 3 has digit 5 at cols 0, 3, and fin col 4 (Box 4).
  // Eliminates 5 at R5C4 (39) and R6C4 (48), NOT R8C4 (66).
  const candidates=Array.from({length:81},()=>[1,2,3,4,5,6,7,8,9]);
  for(let c=0;c<9;c++){
    if(c!==0&&c!==3)candidates[c]=candidates[c].filter(d=>d!==5);
    if(c!==0&&c!==3&&c!==4)candidates[3*9+c]=candidates[3*9+c].filter(d=>d!==5);
  }
  const step=verifiedGraphHint(progress,layout,{values:Array(81).fill(0),candidates},9,3,-1,null);
  assert.ok(step);
  assert.equal(step.method,'finned_x_wing');
  assert.deepEqual(step.removed,[5]);
  assert.deepEqual(step.affectedCells,[39,48]);
  assert.equal(step.proof?.kind,'fish');
});

test('verifiedGraphHint finds XYZ-Wing at tier 4 with structured wing proof',()=>{
  const layout=classicLayout();
  const progress=makeProgress();
  // Pivot 0 (R1C1) = {1,2,3}, pincer 1 (R1C2, same box & row) = {1,3}, pincer 27 (R4C1, same col) = {2,3}?
  // Wait: target must see ALL three (pivot, a, b) -> put pincer a in Box 0 (cell 10 = R2C2, {1,3}),
  // pincer b in Row 0 (cell 4 = R1C5, {2,3}), pivot 0 (R1C1 = {1,2,3}) -> target cell 1 (R1C2) & cell 2 (R1C3) see all three!
  const candidates=Array.from({length:81},()=>[1,2,3,4,5,6,7,8,9]);
  candidates[0]=[1,2,3];
  candidates[10]=[1,3];
  candidates[4]=[2,3];
  candidates[1]=[3,4,5];
  candidates[2]=[3,6,7];
  const step=verifiedGraphHint(progress,layout,{values:Array(81).fill(0),candidates},9,4,-1,null);
  assert.ok(step);
  assert.equal(step.method,'xyz_wing');
  assert.deepEqual(step.removed,[3]);
  assert.deepEqual(step.affectedCells,[1,2]);
  assert.equal(step.proof?.kind,'wing');
});

test('verifiedGraphHint finds Empty Rectangle at tier 4 with structured chain proof',()=>{
  const layout=classicLayout();
  const progress=makeProgress();
  // Box 0: digit 7 only at R1C1 (0), R1C2 (1), R2C1 (9) -> ER pivot at (row 0, col 0).
  // External column strong link in col 4: digit 7 only at R1C5 (4) and R5C5 (40).
  // Eliminates 7 at R5C1 (36)!
  const candidates=Array.from({length:81},()=>[1,2,3,4,5,6,8,9]);
  for(const c of [0,1,9,4,40,36])candidates[c]=[1,2,7,8];
  // Add extra 7s elsewhere in row 0, col 0, and row 4 so Skyscraper/Kite don't fire before ER.
  for(const c of [7,8,54,63,38,44])candidates[c]=[1,2,7,8];
  const step=verifiedGraphHint(progress,layout,{values:Array(81).fill(0),candidates},9,4,-1,new Set([36]));
  assert.ok(step);
  assert.equal(step.method,'empty_rectangle');
  assert.equal(step.cell,36);
  assert.deepEqual(step.removed,[7]);
  assert.equal(step.proof?.kind,'chain');
});

test('verifiedGraphHint finds XY-Chain at tier 4 with structured chain proof',()=>{
  const layout=classicLayout();
  const progress=makeProgress();
  // 4-cell XY-Chain: R1C1(0)={1,2} -> R1C5(4)={2,4} -> R5C5(40)={4,6} -> R5C1(36)? Wait: 36 sees 0 directly!
  // Use R1C1(0)={1,2} -> R1C5(4)={2,4} -> R5C5(40)={4,6} -> R5C8(43)={6,1};
  // common peers of R1C1(0) and R5C8(43): R1C8(7) and R5C1(36) eliminate 1!
  const candidates=Array.from({length:81},()=>[2,3,4,5,6,7,8,9]);
  candidates[0]=[1,2];
  candidates[4]=[2,4];
  candidates[40]=[4,6];
  candidates[43]=[1,6];
  candidates[7]=[1,8,9];
  candidates[36]=[1,8,9];
  // Add extra 1s in rows/cols/boxes so single-digit links don't supersede the XY-Chain.
  for(const c of [10,20,30,50,60,70,80])candidates[c]=[1,3,5,7,9];
  const step=verifiedGraphHint(progress,layout,{values:Array(81).fill(0),candidates},9,4,-1,new Set([7,36]));
  assert.ok(step);
  assert.equal(step.method,'xy_chain');
  assert.deepEqual(step.removed,[1]);
  assert.deepEqual(step.affectedCells,[7,36]);
  assert.equal(step.proof?.kind,'chain');
});

test('findCombinedConstraintHint uses exact distinct-digit mandatory locks for killer and renban',()=>{
  const layout=classicLayout();
  const progress=makeProgress();
  const puzzle={rows:9,cols:9};
  // 4-cell killer cage {0,1,2,3} sum=12 in Row 0 -> 1 and 2 are mandatory in Row 0.
  const kCandidates=Array.from({length:81},()=>[1,2,3,4,5,6,7,8,9]);
  const kStep=findCombinedConstraintHint(
    puzzle,progress,layout,{values:Array(81).fill(0),candidates:kCandidates},
    [{type:'killer',cells:[0,1,2,3],sum:12,unique:true}],3,4
  );
  assert.ok(kStep);
  assert.equal(kStep.method,'constraint_locked_digit');
  assert.ok([1,2].includes(kStep.removed[0]));
  assert.ok((kStep.affectedCells||[kStep.cell]).includes(4));

  // 4-cell renban {0,1,2,9} in Box 0 restricted to {2..7} -> 4 and 5 are mandatory in Box 0.
  const rCandidates=Array.from({length:81},()=>[1,2,3,4,5,6,7,8,9]);
  for(const c of [0,1,2,9])rCandidates[c]=[2,3,4,5,6,7];
  const rStep=findCombinedConstraintHint(
    puzzle,progress,layout,{values:Array(81).fill(0),candidates:rCandidates},
    [{type:'renban',cells:[0,1,2,9]}],3,10
  );
  assert.ok(rStep);
  assert.equal(rStep.method,'constraint_locked_digit');
  assert.ok([4,5].includes(rStep.removed[0]));
  assert.ok((rStep.affectedCells||[rStep.cell]).includes(10));
});

test('AIC dead-branch pruning returns quickly on sparse-strong-link boards',()=>{
  const layout=classicLayout();
  const progress=makeProgress();
  // Dense 9-candidate board with zero strong links -> must exit immediately (< 15ms).
  const candidates=Array.from({length:81},()=>[1,2,3,4,5,6,7,8,9]);
  const t0=performance.now();
  const step=verifiedGraphHint(progress,layout,{values:Array(81).fill(0),candidates},9,4,-1,null);
  const dt=performance.now()-t0;
  assert.equal(step,null);
  assert.ok(dt<50,'expected fast exit on zero-strong-link board, took '+dt.toFixed(1)+'ms');
});
