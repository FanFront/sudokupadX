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

test('Explain My Mistake covers arrow, between, entropic, modular, region_sum, parity, clone, and thermo_unknown',()=>{
  const puzzle=makeClassic9x9({},{
    // placeholder replaced below
  });
  puzzle.hintRules=[
    {type:'arrow',cells:[0,1,2]},
    {type:'between',cells:[9,10,11]},
    {type:'entropic',cells:[21,22,23]},
    {type:'modular',cells:[27,28,29]},
    {type:'region_sum',cells:[37,38,48,49]},
    {type:'parity',cells:[45],dot:'odd'},
    {type:'clone',cells:[46,58]},
    {type:'thermo_unknown',cells:[63,64,65]}
  ];
  const progress=makeProgress(
    {0:5,1:4,9:2,11:5,21:1,27:1,37:2,38:3,48:4,46:8,63:1,65:2},
    {
      2:{center:[1,3]},
      10:{center:[3,6]},
      22:{center:[2,5]},
      28:{center:[4,5]},
      49:{center:[1,3]},
      45:{center:[9,6]},
      58:{center:[7,8]},
      64:{center:[3]}
    }
  );
  // Arrow: head=5, shaft[0]=4 -> shaft[1] cannot be 3 (4+3=7>5)
  assert.equal(diagnoseMistakes(puzzle,progress,{focus:2}).primary.digit,3);
  // Between: ends 2 and 5 -> middle cannot be 6
  assert.equal(diagnoseMistakes(puzzle,progress,{focus:10}).primary.digit,6);
  // Entropic: 21=1 (low) -> 22 cannot be 2 (low)
  assert.equal(diagnoseMistakes(puzzle,progress,{focus:22}).primary.digit,2);
  // Modular: 27=1 (mod 1) -> 28 cannot be 4 (mod 1)
  assert.equal(diagnoseMistakes(puzzle,progress,{focus:28}).primary.digit,4);
  // Region sum: segment [37,38]=2+3=5 -> segment [48,49] with 48=4 cannot take 3 (4+3=7!=5)
  assert.match(diagnoseMistakes(puzzle,progress,{focus:49}).primary.description,/区域等和线段/);
  // Parity normalized from Rust {type:'parity', dot:'odd'}
  assert.match(diagnoseMistakes(puzzle,progress,{focus:45}).primary.description,/奇数/);
  // 2-cell clone normalized to groups
  assert.equal(diagnoseMistakes(puzzle,progress,{focus:58}).primary.digit,7);
  // thermo_unknown normalized to ambiguous_thermo: ends 1 and 2 cannot have 1 or 3 strictly between
  assert.match(diagnoseMistakes(puzzle,progress,{focus:64}).primary.description,/无圆头温度计/);
});

test('Explain My Mistake uses actual 4x4 board maxDigit for thermo bounds',()=>{
  const puzzle={
    rows:4,cols:4,rules:'标准 4×4 数独。',
    cells:Array.from({length:16},(_,i)=>({row:Math.floor(i/4),col:i%4,given:null})),
    regions:[[[0,0],[0,1],[1,0],[1,1]],[[0,2],[0,3],[1,2],[1,3]],[[2,0],[2,1],[3,0],[3,1]],[[2,2],[2,3],[3,2],[3,3]]],
    hintRules:[{type:'thermo',cells:[0,1,2]}]
  };
  const progress={
    visible:Array(16).fill(true),
    cells:Array.from({length:16},(_,i)=>({value:null,center:i===0?['3']:[],corner:[]}))
  };
  const report=diagnoseMistakes(puzzle,progress,{focus:0});
  assert.equal(report.status,'mistake');
  assert.match(report.primary.description,/1 至 2/);
});

test('Explain My Mistake isolates synchronous dead_end_suspect without revealing solution',()=>{
  const puzzle=makeClassic9x9({0:1,1:2,2:3,3:4,4:5,5:6,6:7});
  // Row 0 leaves {8,9} for cells 7 and 8. Put 9 in cell 16 (box 2, same box as 7 & 8) -> cell 7 & 8 both forced to 8!
  const progress=makeProgress({16:9});
  const report=diagnoseMistakes(puzzle,progress,{focus:16});
  assert.equal(report.status,'mistake');
  assert.equal(report.primary.kind,'dead_end_suspect');
  assert.equal(report.primary.cell,16);
  assert.match(report.primary.description,/不会泄露答案/);
});
