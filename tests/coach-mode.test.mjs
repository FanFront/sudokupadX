import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diagnoseMistakes,
  buildRegionOptions,
  resolveRegionScope,
  regionScopedNudge
} from '../src/hints/coach.js';
import {describeHint} from '../src/hints/format.js';

function makeClassic9x9(givens={},hintRules=[]){
  const cells=Array.from({length:81},(_,i)=>({
    row:Math.floor(i/9),
    col:i%9,
    given:givens[i]!=null?String(givens[i]):null
  }));
  const regions=[];
  for(let br=0;br<3;br++){
    for(let bc=0;bc<3;bc++){
      const box=[];
      for(let dr=0;dr<3;dr++)for(let dc=0;dc<3;dc++)box.push([br*3+dr,bc*3+dc]);
      regions.push(box);
    }
  }
  return {
    rows:9,
    cols:9,
    rules:'标准数独：每行、每列、每宫填入 1 至 9。',
    cells,
    regions,
    hintRules
  };
}

function makeProgress(values={},notes={}){
  return {
    visible:Array(81).fill(true),
    cells:Array.from({length:81},(_,i)=>({
      value:values[i]!=null?String(values[i]):null,
      center:notes[i]?.center?notes[i].center.map(String):[],
      corner:notes[i]?.corner?notes[i].corner.map(String):[]
    }))
  };
}

test('Explain My Mistake detects placed peer conflict and wrong pencilmark',()=>{
  // Given 7 at R1C1 (index 0). Player puts wrong pencilmark 7 in R1C2 (index 1)
  // and wrong placed 7 in R2C1 (index 9).
  const puzzle=makeClassic9x9({0:7});
  const progress=makeProgress({9:7},{1:{center:[2,7]}});

  const reportFocused=diagnoseMistakes(puzzle,progress,{focus:1});
  assert.equal(reportFocused.status,'mistake');
  assert.equal(reportFocused.primary.kind,'wrong_pencilmark');
  assert.equal(reportFocused.primary.cell,1);
  assert.equal(reportFocused.primary.digit,7);
  assert.deepEqual(reportFocused.primary.sources,[0]);
  assert.match(reportFocused.primary.description,/R1C1/);

  const reportBoard=diagnoseMistakes(puzzle,progress,{focus:-1});
  assert.equal(reportBoard.status,'mistake');
  assert.equal(reportBoard.primary.kind,'placed_conflict');
  assert.equal(reportBoard.primary.cell,9);
  assert.deepEqual(reportBoard.primary.sources,[0]);
});

test('Explain My Mistake catches typed variant violations in pencilmarks',()=>{
  const puzzle=makeClassic9x9({0:4},[
    {type:'kropki',dot:'white',cells:[0,1]},
    {type:'even',cells:[2]},
    {type:'whisper',cells:[10,11],diff:5}
  ]);
  // Cell 1 is white-dot neighbor of 4 (only 3 or 5 legal), so pencilmark 8 is illegal.
  // Cell 2 is even, so pencilmark 3 is illegal.
  // Cell 10 has placed 6, so whisper neighbor 11 cannot have pencilmark 4 (|6-4|=2<5).
  const progress=makeProgress({10:6},{
    1:{center:[3,8]},
    2:{center:[2,3]},
    11:{corner:[1,3]}
  });

  const kReport=diagnoseMistakes(puzzle,progress,{focus:1});
  assert.equal(kReport.primary.kind,'wrong_pencilmark');
  assert.equal(kReport.primary.cell,1);
  assert.equal(kReport.primary.digit,8);
  assert.match(kReport.primary.description,/白点/);

  const eReport=diagnoseMistakes(puzzle,progress,{focus:2});
  assert.equal(eReport.primary.cell,2);
  assert.equal(eReport.primary.digit,3);
  assert.match(eReport.primary.description,/偶数/);

  const wReport=diagnoseMistakes(puzzle,progress,{focus:11});
  assert.equal(wReport.primary.cell,11);
  assert.equal(wReport.primary.digit,3);
  assert.match(wReport.primary.description,/耳语线/);
});

test('Explain My Mistake flags missing verified candidate and reports clean boards',()=>{
  const puzzle=makeClassic9x9({0:1});
  const progress=makeProgress({},{1:{center:[2,3]}});
  // Suppose verified domain proves cell 1 can only be 4, which the player omitted.
  const report=diagnoseMistakes(puzzle,progress,{focus:1,proven:{1:[4]}});
  assert.equal(report.status,'mistake');
  assert.ok(report.issues.some(i=>i.kind==='missing_candidate'&&i.cell===1&&i.digit===4));

  const cleanProgress=makeProgress({},{1:{center:[2,3]}});
  const clean=diagnoseMistakes(puzzle,cleanProgress,{focus:1});
  assert.equal(clean.status,'clean');
  assert.equal(clean.primary,null);
});

test('Region-Scoped Nudge resolves Box 5 and restricts hints strictly inside the chosen box',()=>{
  // Build a board with a naked single in Box 1 (cell 0 missing only 9)
  // AND a different elimination inside Box 5 (center cell 40 has note [1,2], peer 39 has 1).
  const givens={
    1:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8, // Row 1 makes cell 0 an instant placement = 9 (outside Box 5)
    39:1 // Inside Box 5 (R5C4 = 1)
  };
  const puzzle=makeClassic9x9(givens);
  const progress=makeProgress({},{40:{center:[1,2]}});

  const opts=buildRegionOptions(puzzle,progress,40);
  assert.deepEqual(opts.map(o=>o.value),['all','box','row','col']);
  assert.equal(opts[1].label,'仅第 5 宫');

  const box5=resolveRegionScope(puzzle,progress,40,'box');
  assert.equal(box5.label,'第 5 宫');
  assert.equal(box5.cells.length,9);
  assert.ok(box5.cells.includes(40));
  assert.ok(!box5.cells.includes(0));

  const explicitBox5=resolveRegionScope(puzzle,progress,-1,'box:5');
  assert.deepEqual(explicitBox5.cells,box5.cells);

  const nudge=regionScopedNudge(puzzle,progress,box5.cells,4,false);
  assert.equal(nudge.status,'step');
  assert.ok(box5.cells.includes(nudge.step.cell),'hint target must stay inside Box 5');
  assert.notEqual(nudge.step.cell,0,'must not spoil Box 1 naked single');
});

test('Region-Scoped Nudge returns region_stalled with formatted explanation when region has no move',()=>{
  // Empty Box 9 with no clues anywhere affecting Box 9.
  const puzzle=makeClassic9x9({});
  const progress=makeProgress();
  const box9=resolveRegionScope(puzzle,progress,-1,'box:9');
  const nudge=regionScopedNudge(puzzle,progress,box9.cells,2,false);
  assert.equal(nudge.status,'region_stalled');
  const formatted=describeHint(nudge,9,progress.cells);
  assert.match(formatted.description,/局部范围/);
});
