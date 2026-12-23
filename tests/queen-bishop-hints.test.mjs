import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readScl} from '../scripts/read-scl.mjs';
import {queenBishopFilter,queenBishopSupport} from '../src/hints/queen-bishop.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const readPuzzle=rel=>readFileSync(resolve(root,'public/puzzles',rel),'utf8');
const bit=d=>1<<(d-1);
const WALL=7,GROUND=120,BISHOP=128,QUEEN=256;

test('queenBishopFilter narrows endpoints to ground and eliminates unblocked attackers',()=>{
  const board=new Uint16Array(81).fill(511);
  const res=queenBishopSupport({cells:[72,8]},board);
  assert.ok(res);
  assert.equal(res.keep[72],GROUND);
  assert.equal(res.keep[8],GROUND);

  // If R8C1 (63) and R8C2 (64) are non-ground walls (no bypass around R9C1=72),
  // then R9C2 (73) becomes mandatory only when R8C1 & R8C2 cannot walk.
  const narrowed=board.slice();
  narrowed[63]=WALL; // R8C1 definite wall blocks orthogonal north
  narrowed[64]=WALL; // R8C2 definite wall blocks diagonal NE
  // R9C2 (73) is now the only walkable neighbor of R9C1 (72).
  // Place a definite Queen at R9C5 (76) with NO walls between 73 and 76: contradiction.
  const bad=narrowed.slice();
  bad[74]=GROUND;bad[75]=GROUND;bad[76]=QUEEN;
  assert.equal(queenBishopFilter({cells:[72,8]})(bad),null);

  // Single possible wall cell between mandatory R9C2 (73) and Queen at R9C5 (76).
  const wallForce=narrowed.slice();
  wallForce[74]=GROUND; // no wall
  wallForce[75]=511;    // only possible wall cell (R9C4)
  wallForce[76]=QUEEN;  // definite Queen (R9C5)
  const forced=queenBishopSupport({cells:[72,8]},wallForce);
  assert.ok(forced);
  assert.equal(forced.keep[73],GROUND);
  assert.equal(forced.keep[75],WALL);
});

test('queenBishopFilter distinguishes bishop diagonal rays from queen orthogonal rays',()=>{
  const board=new Uint16Array(81).fill(511);
  // Make R9C1 (72) directly reachable only via R9C2 (73) -> ...
  board[63]=WALL;board[64]=WALL;
  // Definite Bishop at R9C4 (75) with ground in between is legal orthogonally,
  // because Bishops only attack diagonally.
  board[74]=GROUND;
  board[75]=BISHOP;
  const ok=queenBishopFilter({cells:[72,8]})(board);
  assert.ok(ok);
  assert.equal(ok[73],GROUND);
  // Diagonal from R9C1 (72) is empty; wait — R8C2 (64) is a definite wall,
  // so diagonal from R9C2 (73) through R8C3 (65) clears 8 & 9 at R8C3 (65) since no wall intervenes.
  assert.equal(ok[65]&(BISHOP|QUEEN),0);
});

test('queenBishopFilter returns null when path is completely cut off',()=>{
  const board=new Uint16Array(81).fill(511);
  board[63]=WALL;board[64]=WALL;board[73]=WALL;
  assert.equal(queenBishopFilter({cells:[72,8]})(board),null);
});

test('super-linked-y4o6cjk9ao solves completely with zero false eliminations',()=>{
  const id='super-linked-y4o6cjk9ao';
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rows=source.cells??source.ce;
  const solution=Array.from(source.metadata.solution,Number);
  const manifest=JSON.parse(readPuzzle('hint-constraints/'+id+'.json'));
  assert.deepEqual(manifest.sourceDimensions,[9,9]);
  const puzzle={
    key:source.id,rows:9,cols:9,rules:source.metadata.rules,sectors:[],
    cells:rows.flatMap(row=>Array.from({length:9},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],
    hintConstraints:manifest.constraints
  };
  const progress={
    entryId:id,visible:Array(81).fill(true),
    cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))
  };
  const history=[];
  let sawQueenBishop=false;
  for(let turn=0;turn<810;turn++){
    progress.proven=currentDomains(history,progress.visible);
    const base=nextAdventureHint(puzzle,progress,5,-1);
    if(base.status==='filled')break;
    assert.equal(base.status,'step','unexpected status at turn '+turn+': '+base.status);
    if(base.step.method==='queen_bishop_path')sawQueenBishop=true;
    const result=selectHint(base,puzzle,progress,5,-1);
    const primary=verifiedUpdates(puzzle,progress,result);
    const updates=withPeerCleanup(puzzle,progress,result,primary);
    assert.ok(updates.length>0);
    for(const u of updates){
      const answer=solution[u.index];
      if(primary.includes(u))assert.ok(!result.step.removed.includes(answer));
      if(u.value!=null)assert.equal(Number(u.value),answer);
      else assert.ok(u.center.includes(String(answer)));
      Object.assign(progress.cells[u.index],u);
    }
    history.push(proofRecord(progress.proven,progress.visible,result.step,updates));
  }
  for(let i=0;i<81;i++){
    assert.equal(Number(puzzle.cells[i].given??progress.cells[i].value),solution[i]);
  }
  assert.ok(sawQueenBishop||history.some(h=>h.step?.method==='variant_contradiction'));
});

test('super-linked-vaz2rx345r loads shifted 3x3 boxes and 9-star house soundly',()=>{
  const id='super-linked-vaz2rx345r';
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rows=source.cells??source.ce;
  const solution=Array.from(source.metadata.solution,ch=>/[1-9]/.test(ch)?Number(ch):0);
  const manifest=JSON.parse(readPuzzle('hint-constraints/'+id+'.json'));
  assert.deepEqual(manifest.sourceDimensions,[11,11]);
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
  const active=typedConstraints(puzzle,progress);
  const {domains,houses}=gridsAndHouses(puzzle,active);
  assert.equal(domains.filter(d=>d===9).length,81);
  assert.ok(houses.some(h=>h.description==='九星全异'&&h.cells.length===9));

  const history=[];
  for(let turn=0;turn<15;turn++){
    progress.proven=currentDomains(history,progress.visible);
    const res=nextAdventureHint(puzzle,progress,4,-1,false);
    assert.equal(res.status,'step','unexpected status at turn '+turn+': '+res.status);
    const primary=verifiedUpdates(puzzle,progress,res);
    const updates=withPeerCleanup(puzzle,progress,res,primary);
    assert.ok(updates.length>0);
    for(const u of updates){
      const answer=solution[u.index];
      assert.ok(answer>=1&&answer<=9,'expected real box cell at '+u.index);
      if(primary.includes(u))assert.ok(!res.step.removed.includes(answer));
      if(u.value!=null)assert.equal(Number(u.value),answer);
      else assert.ok(u.center.includes(String(answer)));
      Object.assign(progress.cells[u.index],u);
    }
    history.push(proofRecord(progress.proven,progress.visible,res.step,updates));
  }
});

test('benchmark-hints.mjs smoke test reports coverage, cache hits, and zero false eliminations',()=>{
  const out=execFileSync('node',['scripts/benchmark-hints.mjs','--filter=super-linked-y4o6cjk9ao','--mode=quick','--json'],{
    cwd:root,encoding:'utf8'
  });
  const report=JSON.parse(out);
  assert.equal(report.coverage.certified,36);
  assert.equal(report.coverage.partial,11);
  assert.equal(report.summary.puzzlesRun,1);
  assert.equal(report.summary.falseEliminations,0);
  assert.ok(report.cache.hits>0);
});
