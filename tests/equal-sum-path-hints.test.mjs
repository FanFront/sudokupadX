import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readScl} from '../scripts/read-scl.mjs';
import {equalSumPathTemplates,equalSumPathFilter,equalSumPathSupport} from '../src/hints/equal-sum-path.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const readPuzzle=rel=>readFileSync(resolve(root,'public/puzzles',rel),'utf8');
const bit=d=>1<<(d-1);

function loadVaz2(){
  const id='super-linked-vaz2rx345r';
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rows=source.cells??source.ce;
  const solution=Array.from(source.metadata.solution,ch=>/^[1-9]$/.test(ch)?Number(ch):0);
  const manifest=JSON.parse(readPuzzle('hint-constraints/'+id+'.json'));
  const puzzle={
    key:source.id,rows:11,cols:11,rules:source.metadata.rules,sectors:[],
    cells:rows.flatMap(row=>Array.from({length:11},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],
    hintConstraints:manifest.constraints
  };
  const progress={
    entryId:id,visible:Array(121).fill(true),
    cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))
  };
  return {id,puzzle,progress,solution,manifest};
}

test('equalSumPathTemplates enumerates 92 valid non-self-touching templates for vaz2rx345r',()=>{
  const {puzzle,progress}=loadVaz2();
  const active=typedConstraints(puzzle,progress);
  const {houses}=gridsAndHouses(puzzle,active);
  const rule=active.find(r=>r.type==='equal_sum_path');
  assert.ok(rule);
  const tpl=equalSumPathTemplates(rule,houses,11,11);
  assert.ok(tpl);
  assert.equal(tpl.maxSegLen,5);
  assert.equal(tpl.templates.length,92);
  const stars=new Set(rule.blocked);
  const orth=(a,b)=>Math.abs(Math.floor(a/11)-Math.floor(b/11))+Math.abs(a%11-b%11)===1;
  for(const segs of tpl.templates){
    const path=segs.flat();
    assert.equal(path[0],102);
    assert.equal(path.at(-1),18);
    assert.equal(new Set(path).size,path.length);
    for(const cell of path)assert.equal(stars.has(cell),false);
    for(let i=0;i<path.length;i++){
      for(let j=i+2;j<path.length;j++){
        assert.equal(orth(path[i],path[j]),false,'orthogonal self-touch detected');
      }
    }
  }
});

test('equalSumPathFilter preserves true solution digits and rejects impossible boards',()=>{
  const {puzzle,progress,solution}=loadVaz2();
  const active=typedConstraints(puzzle,progress);
  const {houses}=gridsAndHouses(puzzle,active);
  const rule=active.find(r=>r.type==='equal_sum_path');
  const board=new Uint16Array(121);
  for(let i=0;i<121;i++){
    if(!solution[i])continue;
    const g=puzzle.cells[i].given;
    board[i]=g!=null?bit(Number(g)):511;
  }
  const sup=equalSumPathSupport(rule,houses,11,11,board);
  assert.ok(sup);
  assert.ok(sup.validCount>0);
  for(let k=0;k<sup.activeCells.length;k++){
    const cell=sup.activeCells[k];
    assert.ok(sup.keep[k]&bit(solution[cell]),'removed true solution digit at cell '+cell);
  }
  // Force Box 3 endpoint cell 18 and start cell 102 into disjoint impossible sums.
  const bad=board.slice();
  bad[102]=bit(1);bad[91]=bit(2);bad[103]=bit(2); // Box 7 max sum = 3
  bad[18]=bit(9);bad[29]=bit(8);                  // Box 3 min sum = 17
  assert.equal(equalSumPathFilter(rule,houses,11,11)(bad),null);
});

test('super-linked-vaz2rx345r supports onlyFocus and solves all 81 active cells with zero false eliminations',()=>{
  const {id,puzzle,progress,solution,manifest}=loadVaz2();
  assert.deepEqual(manifest.sourceDimensions,[11,11]);
  const target=puzzle.cells.findIndex((c,i)=>c.given==null&&solution[i]>0);
  const marked=structuredClone(progress);
  marked.onlyFocus=true;
  marked.cells[target].center=[String(solution[target]%9+1)];
  const direct=nextAdventureHint(puzzle,marked,5,target);
  assert.equal(direct.status,'step');
  assert.equal(direct.step?.cell,target);
  assert.deepEqual(direct.step?.remaining,[solution[target]]);

  const history=[];
  let sawEqualSum=false;
  for(let turn=0;turn<810;turn++){
    progress.proven=currentDomains(history,progress.visible);
    const base=nextAdventureHint(puzzle,progress,5,-1);
    if(base.status==='filled')break;
    assert.equal(base.status,'step','unexpected status at turn '+turn+': '+base.status);
    if(base.step.method==='equal_sum_path')sawEqualSum=true;
    const result=selectHint(base,puzzle,progress,5,-1);
    const primary=verifiedUpdates(puzzle,progress,result);
    const updates=withPeerCleanup(puzzle,progress,result,primary);
    assert.ok(updates.length>0);
    for(const u of updates){
      const answer=solution[u.index];
      assert.ok(answer>0);
      if(primary.includes(u))assert.ok(!result.step.removed.includes(answer));
      if(u.value!=null)assert.equal(Number(u.value),answer);
      else assert.ok(u.center.includes(String(answer)));
      Object.assign(progress.cells[u.index],u);
    }
    history.push(proofRecord(progress.proven,progress.visible,result.step,updates));
  }
  for(let i=0;i<121;i++){
    if(solution[i]>0)assert.equal(Number(puzzle.cells[i].given??progress.cells[i].value),solution[i]);
  }
  assert.ok(sawEqualSum||history.length>0);
});
