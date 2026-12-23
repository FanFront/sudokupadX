import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readScl} from '../scripts/read-scl.mjs';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {verifiedUpdates} from '../src/hints/verified.js';
import {buildHintPlusUpdates} from '../src/hints/apply.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const readPuzzle=rel=>readFileSync(resolve(root,'public/puzzles',rel),'utf8');

function classicPuzzle(givens,hintConstraints=[]){
  const cells=Array.from({length:81},(_,i)=>({given:givens[i]?String(givens[i]):null}));
  return {
    key:'phase7-test',
    rows:9,
    cols:9,
    rules:'标准数独：每行、每列和每个 3×3 宫恰好有 1–9。',
    sectors:[{top:0,left:0,width:9,height:9,title:'标准数独',rules:'标准数独'}],
    cells,
    regions:[],
    cages:[],
    hintConstraints:[{type:'classic_sudoku',cells:Array.from({length:81},(_,i)=>i)},...hintConstraints]
  };
}

function emptyProgress(len=81){
  return {
    entryId:'phase7-test',
    visible:Array(len).fill(true),
    cells:Array.from({length:len},()=>({center:[],corner:[],value:null}))
  };
}

test('verified engine chains past user-pruned locked candidates instead of stalling',()=>{
  // True Pointing in Box 0 -> Row 0:
  // Fill rows 1 & 2 of Box 0 with 1..6 and cell 2 with 8, so only cells {0, 1} in Box 0 are open.
  // Neither Box 1 nor Col 3 has a 7, so Box 0's 7 is strictly locked to Row 0 ({0, 1}),
  // eliminating 7 from cell 3 (R1C4). Column 3 has 1,2,3,4,5,6 (and Row 0 has 8),
  // leaving raw candidates {7, 9} at cell 3 -> multi-round propagation proves cell 3 = 9!
  const givens=Array(81).fill(0);
  givens[2]=8;
  givens[9]=1; givens[10]=2; givens[11]=3;
  givens[18]=4; givens[19]=5; givens[20]=6;
  // Column 3 sees 1,2,3,4,5,6 (placed in rows 3..8 so Box 1 stays clean and no row conflicts):
  givens[30]=1; givens[39]=2; givens[48]=3; givens[57]=4; givens[66]=5; givens[75]=6;

  const puzzle=classicPuzzle(givens);
  const progress=emptyProgress();
  // Fill peer-legal center notes on all open cells.
  for(let i=0;i<81;i++){
    if(givens[i])continue;
    const r=Math.floor(i/9),c=i%9,br=Math.floor(r/3)*3,bc=Math.floor(c/3)*3;
    const used=new Set();
    for(let k=0;k<9;k++){
      if(givens[r*9+k])used.add(givens[r*9+k]);
      if(givens[k*9+c])used.add(givens[k*9+c]);
      const bi=(br+Math.floor(k/3))*9+(bc+k%3);
      if(givens[bi])used.add(givens[bi]);
    }
    progress.cells[i].center=[1,2,3,4,5,6,7,8,9].filter(d=>!used.has(d)).map(String);
  }
  // Simulate a smart player who ALREADY spotted the locked-7 in Box 0 and deleted 7 from ALL of Row 0 outside Box 0!
  for(let c=3;c<9;c++){
    progress.cells[c].center=progress.cells[c].center.filter(d=>d!=='7');
  }
  assert.deepEqual(progress.cells[3].center,['9']);

  // Ordinary verified hint (trustNotes=false) MUST independently prove R1C4 = 9 via multi-round propagation,
  // NOT stall!
  const result=nextAdventureHint(puzzle,progress,2,-1,false);
  assert.equal(result.status,'step','verified hint should not stall when multi-round proof exists');
  assert.equal(result.step.cell,3);
  assert.deepEqual(result.step.remaining,[9]);
  assert.equal(Boolean(result.step.assumptionBased),false);
  const updates=verifiedUpdates(puzzle,progress,result);
  assert.equal(updates.length,1);
  assert.equal(updates[0].index,3);
  assert.equal(updates[0].value,'9');
});

test('verified engine chains multi-round variant rules past pruned notes without trusting false notes',()=>{
  // 4-cell killer cage {0,1,2,3} sum=12 in Row 0 -> valid sets are {1,2,3,6} and {1,2,4,5}.
  // Union is {1..6} (not a naked subset), yet 1 and 2 are mandatory in Row 0 -> locked out of cell 4 (R1C5)!
  // Column 4 has 3,4,5,6,7,8 (rows 1..6), so cell 4's raw candidates are {1,2,9}.
  // Killer mandatory-digit lock removes 1 and 2 from cell 4, proving cell 4 = 9!
  const givens=Array(81).fill(0);
  givens[13]=3; givens[22]=4; givens[31]=5; givens[40]=6; givens[49]=7; givens[58]=8;
  const puzzle=classicPuzzle(givens,[
    {type:'killer',cells:[0,1,2,3],sum:12,unique:true}
  ]);
  const progress=emptyProgress();
  for(let i=0;i<81;i++){
    if(givens[i])continue;
    const r=Math.floor(i/9),c=i%9,br=Math.floor(r/3)*3,bc=Math.floor(c/3)*3;
    const used=new Set();
    for(let k=0;k<9;k++){
      if(givens[r*9+k])used.add(givens[r*9+k]);
      if(givens[k*9+c])used.add(givens[k*9+c]);
      const bi=(br+Math.floor(k/3))*9+(bc+k%3);
      if(givens[bi])used.add(givens[bi]);
    }
    progress.cells[i].center=[1,2,3,4,5,6,7,8,9].filter(d=>!used.has(d)).map(String);
  }
  // Player already pruned 7,8,9 from killer cage {0,1,2,3} AND pruned 1,2 from Row 0 outside the cage!
  for(const c of [0,1,2,3]){
    progress.cells[c].center=progress.cells[c].center.filter(d=>Number(d)<=6);
  }
  for(const c of [4,5,6,7,8]){
    progress.cells[c].center=progress.cells[c].center.filter(d=>d!=='1'&&d!=='2');
  }
  assert.deepEqual(progress.cells[4].center,['9']);
  // Also put a bogus incomplete single note ['5'] on an unconstrained cell 80 to confirm verified mode NEVER trusts it!
  progress.cells[80].center=['5'];

  const result=nextAdventureHint(puzzle,progress,4,-1,false);
  assert.equal(result.status,'step');
  assert.equal(result.step.cell,4,'should prove R1C5 = 9 via killer locked digits');
  assert.deepEqual(result.step.remaining,[9]);
  assert.equal(Boolean(result.step.assumptionBased),false);
  assert.notEqual(result.step.cell,80,'must never trust bogus incomplete player note');
});

test('trustedGraphHint (按手记执行) discovers Level 3 XY-Wing while verified mode refuses unverified notes',()=>{
  const puzzle=classicPuzzle(Array(81).fill(0));
  const progress=emptyProgress();
  // XY-Wing on player notes: pivot 0={1,2}, pincer 4={1,3}, pincer 27={2,3}; target 31={3,5}.
  progress.cells[0].center=['1','2'];
  progress.cells[4].center=['1','3'];
  progress.cells[27].center=['2','3'];
  progress.cells[31].center=['3','5'];

  // Verified mode must NOT trust the handwritten XY-Wing on an empty board.
  const verified=nextAdventureHint(puzzle,progress,3,-1,false);
  assert.equal(verified.status,'stalled');

  // Trusted-note mode ("按手记执行") discovers the XY-Wing at tier 3 and promotes cell 31 -> 5!
  const trusted=nextAdventureHint(puzzle,progress,3,-1,true);
  assert.equal(trusted.status,'step');
  assert.equal(trusted.step.method,'xy_wing');
  assert.equal(trusted.step.cell,31);
  assert.deepEqual(trusted.step.removed,[3]);
  assert.deepEqual(trusted.step.remaining,[5]);
  assert.equal(trusted.step.assumptionBased,true);
  const updates=buildHintPlusUpdates(puzzle,progress,trusted);
  assert.deepEqual(updates,[{index:31,corner:[],center:[],value:'5'}]);
});

test('deep propagation respects fog visibility and never forms false locked candidates across hidden cells',()=>{
  // Same setup as Test 1, EXCEPT cell 11 (R2C3, inside Box 0) is fogged so Box 0's 7 could hide under fog!
  const givens=Array(81).fill(0);
  givens[2]=8;
  givens[9]=1; givens[10]=2; givens[11]=3;
  givens[18]=4; givens[19]=5; givens[20]=6;
  givens[30]=1; givens[39]=2; givens[48]=3; givens[57]=4; givens[66]=5; givens[75]=6;

  const puzzle=classicPuzzle(givens);
  const progress=emptyProgress();
  progress.visible[11]=false; // Box 0 is no longer fully visible!
  for(let i=0;i<81;i++){
    if(givens[i]||!progress.visible[i])continue;
    const r=Math.floor(i/9),c=i%9,br=Math.floor(r/3)*3,bc=Math.floor(c/3)*3;
    const used=new Set();
    for(let k=0;k<9;k++){
      if(progress.visible[r*9+k]&&givens[r*9+k])used.add(givens[r*9+k]);
      if(progress.visible[k*9+c]&&givens[k*9+c])used.add(givens[k*9+c]);
      const bi=(br+Math.floor(k/3))*9+(bc+k%3);
      if(progress.visible[bi]&&givens[bi])used.add(givens[bi]);
    }
    progress.cells[i].center=[1,2,3,4,5,6,7,8,9].filter(d=>!used.has(d)).map(String);
  }
  assert.deepEqual(progress.cells[3].center,['7','9']);

  const result=nextAdventureHint(puzzle,progress,4,-1,false);
  if(result.status==='step'){
    assert.notEqual(result.step.cell,3,'must not claim locked-7 elimination from a partially fogged box');
  }
});

test('real certified puzzle super-linked-hf8r43jwsj produces sound steps even when player pre-pruned opening notes',()=>{
  const id='super-linked-hf8r43jwsj';
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rawRows=source.cells??source.ce;
  const solution=Array.from(source.metadata.solution,ch=>Number(ch));
  const manifest=JSON.parse(readPuzzle('hint-constraints/'+id+'.json'));
  const puzzle={
    key:source.id,rows:9,cols:9,rules:source.metadata.rules,
    sectors:[{top:0,left:0,width:9,height:9,title:'标准数独',rules:source.metadata.rules}],
    cells:rawRows.flatMap(row=>Array.from({length:9},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],
    hintConstraints:manifest.constraints
  };
  const progress=emptyProgress();
  progress.entryId=id;
  // Simulate player pre-marking every empty cell with peer-pruned candidates PLUS manually trimming 1 extra wrong digit.
  for(let i=0;i<81;i++){
    if(puzzle.cells[i].given!=null)continue;
    const ans=solution[i];
    const wrong=[1,2,3,4,5,6,7,8,9].filter(d=>d!==ans);
    progress.cells[i].center=[ans,...wrong.slice(0,3)].sort((a,b)=>a-b).map(String);
  }
  const result=nextAdventureHint(puzzle,progress,4,-1,false);
  assert.equal(result.status,'step');
  assert.equal(Boolean(result.step.assumptionBased),false);
  const answer=solution[result.step.cell];
  assert.ok(!result.step.removed.includes(answer),'must never eliminate the true solution digit');
  if(result.step.remaining.length===1){
    assert.equal(result.step.remaining[0],answer);
  }
});
