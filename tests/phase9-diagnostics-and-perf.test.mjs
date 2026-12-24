import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readScl} from '../scripts/read-scl.mjs';
import {diagnoseMistakes} from '../src/hints/coach.js';
import {nextAdventureHint,gridsAndHouses} from '../src/hints/adventure.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {runCandidates} from '../src/hints/classic-tactics.js';
import {findCombinedConstraintHint} from '../src/hints/constraint-propagation.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';
import {computeVerifiedDomains} from '../src/hints/domain-propagation.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const readPuzzle=rel=>readFileSync(resolve(root,'public/puzzles',rel),'utf8');

function makeClassic9x9(givens={},hintConstraints=[]){
  const cells=Array.from({length:81},(_,i)=>({
    given:givens[i]!=null?String(givens[i]):null
  }));
  return {
    key:'phase9-test',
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

function makeProgress(values={},notes={}){
  return {
    entryId:'phase9-test',
    visible:Array(81).fill(true),
    cells:Array.from({length:81},(_,i)=>({
      value:values[i]!=null?String(values[i]):null,
      center:notes[i]?.center?notes[i].center.map(String):[],
      corner:notes[i]?.corner?notes[i].corner.map(String):[]
    }))
  };
}

test('diagnoseMistakes catches deep locked-candidate & killer pencilmarks and missing center candidate without leaking or flagging corner marks',()=>{
  // Pointing in Box 0 -> Row 0 locks 7 into {0,1} while 3 & 9 stay possible in cell 11;
  // col 3 has 1..6 and row 0 has 8 -> cell 3 raw = {7,9}, reduced to {9}.
  const givens={
    2:8,9:1,10:2,15:7,18:4,19:5,20:6,
    30:1,39:2,48:3,57:4,66:5,75:6
  };
  const puzzle=makeClassic9x9(givens);

  // Center note ['7'] at cell 3: impossible digit 7 + missing required sole candidate 9 (without leaking '9' in description).
  const centerProg=makeProgress({},{3:{center:['7']}});
  const centerReport=diagnoseMistakes(puzzle,centerProg,{focus:3});
  assert.equal(centerReport.status,'mistake');
  assert.ok(centerReport.issues.some(i=>i.kind==='wrong_pencilmark'&&i.cell===3&&i.digit===7));
  const missing=centerReport.issues.find(i=>i.kind==='missing_candidate'&&i.cell===3);
  assert.ok(missing,'expected missing_candidate for deleted required center digit');
  assert.equal(missing.digit,9);
  assert.ok(!missing.description.includes('9'),'missing_candidate description must not leak required digit');
  assert.match(missing.description,/不会泄露答案/);

  // Corner (Snyder) marks must NEVER be flagged as missing_candidate.
  const cornerProg=makeProgress({},{3:{corner:['7']},4:{corner:['1','2']}});
  const cornerReport=diagnoseMistakes(puzzle,cornerProg,{focus:3});
  assert.equal(cornerReport.status,'mistake');
  assert.ok(cornerReport.issues.some(i=>i.kind==='wrong_pencilmark'&&i.cell===3&&i.digit===7));
  assert.ok(!cornerReport.issues.some(i=>i.kind==='missing_candidate'),'corner notes must never trigger missing_candidate');

  // Killer cage {0,1,2,3} sum=12 (unique) forces {1,2} in Row 0 -> cell 4 cannot contain pencilmark 1.
  const kPuzzle=makeClassic9x9({},[{type:'killer',cells:[0,1,2,3],sum:12,unique:true}]);
  const kProg=makeProgress({},{4:{center:['1','9']}});
  const kReport=diagnoseMistakes(kPuzzle,kProg,{focus:4});
  assert.equal(kReport.status,'mistake');
  assert.ok(kReport.issues.some(i=>i.kind==='wrong_pencilmark'&&i.cell===4&&i.digit===1));
});

test('diagnoseMistakes detects user center-note self-contradictions (duplicate single and missing digit)',()=>{
  const puzzle=makeClassic9x9({});

  // (a) Two cells in Row 0 both narrowed to single center note [5].
  const dupProg=makeProgress({},{0:{center:['5']},1:{center:['5']}});
  const dupReport=diagnoseMistakes(puzzle,dupProg,{focus:0});
  assert.equal(dupReport.status,'mistake');
  assert.ok(dupReport.issues.some(i=>i.kind==='notes_conflict'&&i.digit===5&&(i.cell===0||i.cell===1)));

  // (b) Fully center-annotated Row 0 missing digit 7.
  const rowNotes={};
  for(let c=0;c<9;c++)rowNotes[c]={center:['1','2','3','4','5','6','8','9']};
  const missProg=makeProgress({},rowNotes);
  const missReport=diagnoseMistakes(puzzle,missProg,{focus:0});
  assert.equal(missReport.status,'mistake');
  assert.ok(missReport.issues.some(i=>i.kind==='notes_conflict'&&i.digit===7));
});

test('diagnoseMistakes isolates deep variant dead-end placement via computeVerifiedDomains without leaking solution',()=>{
  // 3-cell killer cage {0,1,2} sum=6 (unique) forces {1,2,3} into cells 0..2 of Row 0.
  // Player placing 3 at cell 3 (R1C4) has no direct peer/variant conflict, yet causes a deep cage contradiction.
  const puzzle=makeClassic9x9({},[{type:'killer',cells:[0,1,2],sum:6,unique:true}]);
  const progress=makeProgress({3:3});
  const report=diagnoseMistakes(puzzle,progress,{focus:3});
  assert.equal(report.status,'mistake');
  const suspect=report.issues.find(i=>i.kind==='dead_end_suspect'&&i.cell===3);
  assert.ok(suspect,'expected dead_end_suspect on cell 3');
  assert.equal(suspect.digit,3);
  assert.match(suspect.description,/不会泄露答案/);
});

test('full-notes board enables allowGraph in deep propagation to discover post-propagation Tier 3-4 pattern',()=>{
  // White kropki + killer sum 9 on {31,32} forces {4,5} in Row 3 & Box 4,
  // reducing pivot cell 30 from raw {1,2,4} to {1,2}. Together with pincers
  // 3={1,3} and 35={2,3}, an XY-Wing eliminates 3 from cell 8 ({3,6,7}).
  const kRules=[
    {type:'kropki',dot:'white',cells:[31,32]},
    {type:'killer',cells:[31,32],sum:9,unique:true}
  ];
  const cleanGivens={
    0:4,1:2,
    66:8,21:9,39:6,48:7,57:5,
    40:3,49:8,50:9,
    33:6,34:7,44:5,53:4,
    17:1,62:8,80:9
  };

  const puzzle=makeClassic9x9(cleanGivens,kRules);
  const progress=makeProgress();
  const active=typedConstraints(puzzle,progress);
  const layout=gridsAndHouses(puzzle,active);
  const st=runCandidates(puzzle,progress,layout.houses,layout.domains,false,active);
  assert.equal(st.invalidDomain,undefined);
  for(const h of layout.houses){
    const placed=h.cells.map(i=>st.values[i]).filter(Boolean);
    assert.equal(new Set(placed).size,placed.length,'given conflict in '+h.description);
  }
  assert.deepEqual(st.candidates[3],[1,3]);
  assert.deepEqual(st.candidates[30],[1,2,4]);
  assert.deepEqual(st.candidates[35],[2,3]);
  assert.deepEqual(st.candidates[8],[3,6,7]);

  // Simulate a player who has manually completed all Tier 1-2 eliminations
  // (including {31,32}={4,5} and Box 5 {35,51,52}={1,2,3}) in center notes.
  const verified=computeVerifiedDomains({
    puzzle,progress,domains:layout.domains,houses:layout.houses,activeRules:active
  });
  assert.equal(verified.conflict,false);
  for(let i=0;i<81;i++){
    if(st.values[i])continue;
    const digits=[];
    for(let d=1;d<=9;d++)if(verified.masks[i]&(1<<(d-1)))digits.push(String(d));
    progress.cells[i].center=digits;
  }

  // Verify the engine runs deep propagation WITH allowGraph: true and finds the XY-Wing eliminating 3 from cell 8!
  const result=nextAdventureHint(puzzle,progress,4,-1,false);
  assert.equal(result.status,'step');
  assert.equal(result.step.method,'xy_wing');
  assert.equal(result.step.cell,8);
  assert.deepEqual(result.step.removed,[3]);
  assert.equal(Boolean(result.step.assumptionBased),false);
});

test('findCombinedConstraintHint on super-linked-1hh6q5xl6l completes in < 40ms after opening steps',()=>{
  const id='super-linked-1hh6q5xl6l';
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rawRows=source.cells??source.ce;
  const manifest=JSON.parse(readPuzzle('hint-constraints/'+id+'.json'));
  const puzzle={
    key:source.id,rows:9,cols:9,rules:source.metadata.rules,
    sectors:[],
    cells:rawRows.flatMap(row=>Array.from({length:9},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],
    hintConstraints:manifest.constraints
  };
  const progress={
    entryId:id,visible:Array(81).fill(true),
    cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))
  };
  const history=[];
  // Replay first 4 steps so narrowed singles exist (the scenario that previously took ~289ms).
  for(let t=0;t<4;t++){
    progress.proven=currentDomains(history,progress.visible);
    const base=nextAdventureHint(puzzle,progress,5,-1);
    assert.equal(base.status,'step');
    const res=selectHint(base,puzzle,progress,5,-1);
    const primary=verifiedUpdates(puzzle,progress,res);
    const updates=withPeerCleanup(puzzle,progress,res,primary);
    for(const u of updates)Object.assign(progress.cells[u.index],u);
    history.push(proofRecord(progress.proven,progress.visible,res.step,updates));
  }
  progress.proven=currentDomains(history,progress.visible);
  const active=typedConstraints(puzzle,progress);
  const {domains,houses}=gridsAndHouses(puzzle,active);
  const state=runCandidates(puzzle,progress,houses,domains,false,active);
  const t0=performance.now();
  const combined=findCombinedConstraintHint(puzzle,progress,{domains,houses},state,active,4,-1);
  const dt=performance.now()-t0;
  assert.ok(dt<40,'expected findCombinedConstraintHint < 40ms on 1hh6q5xl6l, took '+dt.toFixed(1)+'ms');
  if(combined){
    assert.ok(combined.removed.length>0);
    assert.ok(combined.remaining.length>0);
  }
});
