import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readScl} from '../scripts/read-scl.mjs';
import {bindLineageGrid} from '../src/hints/lineage-boss-id.js';
import {bossHint} from '../src/hints/lineage-bosses.js';
import {snakeFilter,snakePaths} from '../src/hints/path-support.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';
import {adventureHintCoverage} from '../src/hints/coverage.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const readPuzzle=rel=>readFileSync(resolve(root,'public/puzzles',rel),'utf8');
const bit=d=>1<<(d-1);

function loadPartialPuzzle(id,rows,cols){
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rawRows=source.cells??source.ce;
  const solution=Array.from(source.metadata.solution,ch=>/^[1-9]$/.test(ch)?Number(ch):0);
  const manifest=JSON.parse(readPuzzle('hint-constraints/'+id+'.json'));
  const puzzle={
    key:source.id,rows,cols,rules:source.metadata.rules,sectors:[],
    cells:rawRows.flatMap(row=>Array.from({length:cols},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],
    hintConstraints:manifest.constraints
  };
  const visible=Array.isArray(source.foglight)&&source.foglight.length
    ?Array.from({length:rows*cols},(_,i)=>{
      const r=Math.floor(i/cols),c=i%cols;
      return source.foglight.some(([fr,fc])=>fr===r&&fc===c);
    })
    :Array(rows*cols).fill(true);
  const progress={
    entryId:id,visible,
    cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))
  };
  return {source,puzzle,progress,solution,manifest};
}

test('through-the-ringer warm solvable-copy cache still detects contradictory player digits',()=>{
  const entryId='boss-boss-through-the-ringer';
  const input=readPuzzle(entryId+'.scl');
  const {data}=readScl(input.trim());
  const puzzle={
    key:data.id,rows:9,cols:9,regions:data.re,
    cells:Array.from({length:81},()=>({})),hintConstraints:[]
  };
  bindLineageGrid(entryId,input,puzzle);
  const progress={entryId,visible:Array(81).fill(true),cells:puzzle.cells.map(()=>({}))};
  const rules=typedConstraints(puzzle,progress);

  // Warm the cachedSolvableCopy with the valid opening.
  const opening=bossHint('through-the-ringer',puzzle,progress,rules,-1);
  assert.equal(opening.status,'step');
  assert.equal(opening.step.cell,48);
  assert.deepEqual(opening.step.remaining,[3]);

  // Set a contradictory digit on the live board and confirm variant_conflict.
  progress.cells[48].value='9';
  const conflict=bossHint('through-the-ringer',puzzle,progress,rules,-1);
  assert.equal(conflict.status,'variant_conflict');
  assert.equal(conflict.step,null);
  assert.deepEqual(verifiedUpdates(puzzle,progress,conflict),[]);
});

test('snakeFilter monotonic cache reuses on narrowing and invalidates on widening',()=>{
  // 1. Narrowing reuse on boss-ofvhfxebg3.
  const id='boss-ofvhfxebg3';
  const {data:raw}=readScl(readPuzzle(id+'.scl'));
  const puzzle={
    rows:9,cols:9,
    cells:raw.cells.flatMap(row=>Array.from({length:9},(_,i)=>({given:row[i]?.value??null}))),
    regions:raw.regions,cages:raw.cages,rules:raw.metadata.rules,
    hintConstraints:JSON.parse(readPuzzle('hint-constraints/'+id+'.json')).constraints
  };
  const progress={entryId:id,visible:Array(81).fill(true),cells:puzzle.cells.map(()=>({center:[],corner:[]}))};
  const snake=typedConstraints(puzzle,progress).find(r=>r.type==='snake');
  assert.ok(snake);
  const baseBoard=Uint16Array.from(puzzle.cells,c=>c.given!=null?bit(Number(c.given)):511);
  const f1=snakeFilter(snake,baseBoard);
  assert.ok(f1);
  const narrowed=baseBoard.slice();
  const freeCell=puzzle.cells.findIndex(c=>c.given==null);
  narrowed[freeCell]&=~bit(9);
  const f2=snakeFilter(snake,narrowed);
  assert.equal(f2,f1,'narrowed board should reuse cached snakeFilter');
  const sumNarrow={};
  assert.ok(f2(narrowed,sumNarrow));
  assert.equal(sumNarrow.count,snakePaths(snake,narrowed).length);

  // 2. Widening invalidation on a fresh synthetic snake rule.
  const synthRule={kind:'odd',cells:[0,10],books:[],blocked:[2,11,18,19,20]};
  const narrowSynth=new Uint16Array(81).fill(bit(2));
  narrowSynth[0]=bit(1);
  narrowSynth[1]=bit(3);
  narrowSynth[10]=bit(5);
  narrowSynth[9]=bit(2); // blocks [0, 9, 10]
  const sfNarrow=snakeFilter(synthRule,narrowSynth);
  const s1={};
  assert.ok(sfNarrow(narrowSynth,s1));
  assert.equal(s1.count,1);

  const wideSynth=narrowSynth.slice();
  wideSynth[9]=511; // widens cell 9 so [0, 9, 10] also becomes legal
  const sfWide=snakeFilter(synthRule,wideSynth);
  assert.notEqual(sfWide,sfNarrow,'widened board must not reuse narrower cached filter');
  const s2={};
  assert.ok(sfWide(wideSynth,s2));
  assert.equal(s2.count,2);
});

test('super-linked-n4c0dem40c emits sound, fog-safe inner 9x9 hints and stays partial',()=>{
  const id='super-linked-n4c0dem40c';
  const {puzzle,progress,solution}=loadPartialPuzzle(id,11,11);
  assert.equal(adventureHintCoverage(id).status,'partial');
  assert.equal(progress.visible.filter(Boolean).length,81);

  const active=typedConstraints(puzzle,progress);
  const {domains,houses}=gridsAndHouses(puzzle,active);
  assert.equal(domains.filter(d=>d===9).length,81);
  assert.equal(domains.filter(d=>d===0).length,40);
  assert.equal(houses.filter(h=>h.n===9).length,27);

  // Seed a few true inner digits if needed so classic inner-9x9 deductions trigger.
  const innerEmpties=[];
  for(let r=1;r<=9;r++)for(let c=1;c<=9;c++){
    const idx=r*11+c;
    if(puzzle.cells[idx].given==null)innerEmpties.push(idx);
  }
  const initial=nextAdventureHint(puzzle,progress,5,-1);
  if(initial.status!=='step'){
    // Fill one nearly complete inner row (8 of 9 cells) with true solution digits.
    const row1=Array.from({length:9},(_,k)=>12+k);
    for(const idx of row1.slice(0,8)){
      if(puzzle.cells[idx].given==null)progress.cells[idx].value=String(solution[idx]);
    }
  }

  const history=[];
  let steps=0;
  for(let turn=0;turn<10;turn++){
    progress.proven=currentDomains(history,progress.visible);
    const base=nextAdventureHint(puzzle,progress,5,-1);
    if(base.status!=='step')break;
    const result=selectHint(base,puzzle,progress,5,-1);
    assert.ok(progress.visible[result.step.cell],'hint must never target a fogged outer cell');
    assert.equal(domains[result.step.cell],9,'hint must only target inner 9x9 cells');
    for(const src of result.step.sources||[]){
      assert.ok(progress.visible[src],'hint source must never use a fogged outer cell');
    }
    const primary=verifiedUpdates(puzzle,progress,result);
    const updates=withPeerCleanup(puzzle,progress,result,primary);
    assert.ok(updates.length>0);
    for(const u of updates){
      assert.ok(progress.visible[u.index],'update must stay inside visible inner 9x9');
      const answer=solution[u.index];
      assert.ok(answer>0);
      if(primary.includes(u))assert.ok(!result.step.removed.includes(answer));
      if(u.value!=null)assert.equal(Number(u.value),answer);
      else assert.ok(u.center.includes(String(answer)));
      Object.assign(progress.cells[u.index],u);
    }
    history.push(proofRecord(progress.proven,progress.visible,result.step,updates));
    steps++;
  }
  assert.ok(steps>=1,'expected at least one sound inner 9x9 deduction on super-linked-n4c0dem40c');
});

test('super-linked-dz1iu0r3tl emits sound left 9x9 hints and stays partial',()=>{
  const id='super-linked-dz1iu0r3tl';
  const {puzzle,progress,solution}=loadPartialPuzzle(id,11,22);
  assert.equal(adventureHintCoverage(id).status,'partial');

  const active=typedConstraints(puzzle,progress);
  const {domains,houses}=gridsAndHouses(puzzle,active);
  assert.equal(domains.filter(d=>d===9).length,81);
  assert.equal(domains.filter(d=>d===0).length,161);
  assert.equal(houses.length,27);

  // Seed 6+ true digits in left 9x9 row 1 (leaving 1 empty cell in that row) to verify sound classic deduction.
  const row1=Array.from({length:9},(_,c)=>22+c);
  let seeded=0;
  for(const idx of row1){
    if(puzzle.cells[idx].given!=null)continue;
    if(seeded>=8)break;
    progress.cells[idx].value=String(solution[idx]);
    seeded++;
  }
  // Ensure exactly 1 empty cell remains in row1 so a classic single is guaranteed.
  const emptyInRow1=row1.filter(idx=>puzzle.cells[idx].given==null&&!progress.cells[idx].value);
  while(emptyInRow1.length>1){
    const idx=emptyInRow1.pop();
    progress.cells[idx].value=String(solution[idx]);
  }

  const base=nextAdventureHint(puzzle,progress,5,-1);
  assert.equal(base.status,'step');
  const result=selectHint(base,puzzle,progress,5,-1);
  assert.equal(domains[result.step.cell],9,'hint must only target left 9x9 cells');
  const primary=verifiedUpdates(puzzle,progress,result);
  assert.ok(primary.length>0);
  for(const u of primary){
    const answer=solution[u.index];
    assert.ok(answer>0);
    assert.ok(!result.step.removed.includes(answer));
    if(u.value!=null)assert.equal(Number(u.value),answer);
    else assert.ok(u.center.includes(String(answer)));
  }
});
