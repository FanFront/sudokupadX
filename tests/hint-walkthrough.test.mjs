import {hintOffset,replayBoard,replayDetail,replayIntro,replayCaption,replayPosition,replayJump,replayConclusion} from '../src/hints/replay-board.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {classicProof} from '../src/hints/classic-proof.js';
import {cost,cheaper,derive,explain,groupPeers} from '../src/hints/walkthrough.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {verifiedUpdates} from '../src/hints/verified.js';
import LZString from 'lz-string';
import {readFileSync} from 'node:fs';

function classic(grid){
  const n=Math.sqrt(grid.length);
  return [{rows:n,cols:n,hintRules:[],cells:Array.from(grid,d=>({given:+d||null}))},
    {visible:Array(grid.length).fill(true),cells:Array.from(grid,()=>({center:[],corner:[]}))}];
}

test('automatic comparison selects an immediate contradiction instead of the first open square',()=>{
  const [p,g]=classic('1...3....1..4...');
  const snapshot=structuredClone(g);
  const {step}=classicProof(p,g);
  assert.equal(step.cell,10);
  assert.deepEqual(step.removed,[2]);
  const path=step.walks[0].steps;
  assert.deepEqual(cost(path),[0,2,2]);
  assert.match(path[1].text,/第 3 行.*R3C1.*R3C3.*2/);
  assert.deepEqual(g,snapshot);
  assert.equal(classicProof(p,{...g,visible:g.visible.with(0,false)}).step,null);
});
test('a 6x6 board uses two-row by three-column boxes and accepts no handwritten assumptions',()=>{
  const [p,g]=classic('1.....4......3.....6.....4.....1....');
  const result=classicProof(p,g);
  assert.ok(['stalled','step'].includes(result.status));
  if(result.step)assert.ok(result.step.walks[0].steps.every(e=>e.cells.every(i=>i>=0&&i<36)));
});
test('a three-step proof identifies the assumption, forced position, and duplicate',()=>{
  const [p,g]=classic('1....7.9..3..2...8..96..5....53..9...1..8...26....4...3......1..4......7..7...3..');
  g.cells[65].center=[1]; // The other R8C3 candidates are already crossed out.
  const result=classicProof(p,g);
  const path=result.step.walks[0].steps;
  assert.deepEqual(path.map(e=>e.kind),['assume','deduction','conflict']);
  assert.match(path[1].text,/第 3 列.*R8C3/);
  assert.match(path[2].text,/第 8 行.*R8C3.*R8C4/);
  assert.ok(cheaper(path,[{kind:'split',cells:[1]}]));
  assert.ok(!cheaper(path,path));
});
test('only a complete contradiction returns a walk, and short splits include every sibling',()=>{
  const model={n:4,initial:[3,3,3,3],groups:[],houses:[],sums:[],lines:[],
    pairs:[{a:1,b:2,test:(a,b)=>a!==b},{a:2,b:3,test:(a,b)=>a!==b},{a:1,b:3,test:(a,b)=>a!==b}]};
  assert.deepEqual(derive(model,0,1),[]);
  const walk=explain(model,0,1);
  assert.equal(walk.partial,false);
  assert.deepEqual(walk.steps.filter(e=>e.kind==='split').map(e=>e.digit),[1,2]);
  assert.equal(walk.steps.at(-1).kind,'closed');
  assert.equal(explain({...model,pairs:[]},0,1),null);
});

test('Worm Food automatically chooses the same short rule conflict regardless of the selected cell',()=>{
  const id='super-linked-u6cj0y3fzy';
  const read=file=>readFileSync(new URL('../public/puzzles/'+file,import.meta.url),'utf8');
  const src=JSON.parse(LZString.decompressFromBase64(read(id+'.scl').trim().slice(3)));
  const p={rows:9,cols:9,regions:src.regions,cells:src.cells.flat().map(c=>({given:c.value??null})),
    hintConstraints:JSON.parse(read('hint-constraints/'+id+'.json')).constraints};
  const g={visible:Array(81).fill(true),cells:p.cells.map(()=>({center:[],corner:[]})),entryId:id,proven:{},autoProof:true};
  const first=nextAdventureHint(p,g,5,0);
  const second=nextAdventureHint(p,g,5,80);
  assert.deepEqual(first,second);
  assert.match(first.step.walks[0].steps.at(-1).text,/至少相差 5/);
  assert.ok(!first.step.removed.includes(Number(src.metadata.solution[first.step.cell])));
  assert.ok(verifiedUpdates(p,g,first).length);
});

test('board replay follows forced digits, rewinds and clears at the conclusion',()=>{
  const [p,g]=classic('1....7.9..3..2...8..96..5....53..9...1..8...26....4...3......1..4......7..7...3..');
  g.cells[65].center=[1]; // The other R8C3 candidates are already crossed out.
  const {step}=classicProof(p,g);
  const path=step.walks[0],copy=structuredClone(path);
  assert.ok(step.compared>1);
  assert.match(replayIntro(path,step.compared,'R8C4'),/已比较.*无需再猜，3 步/);
  assert.deepEqual(replayBoard(path,2).get(66),{digit:1,trial:true});
  assert.deepEqual(replayBoard(path,2).get(65),{digit:1,trial:false});
  assert.equal(replayBoard(path,0).has(65),false);
  assert.equal(replayBoard(path,3).size,0);
  assert.deepEqual(path,copy);
});

test('expanded leaves never inherit the previous failed branch or crossed notes',()=>{
  const path={digit:3,steps:[
    {kind:'assume',cells:[0]},
    {kind:'split',cells:[1],digit:1},
    {kind:'deduction',cells:[2],before:7,after:6},
    {kind:'deduction',cells:[2],before:6,after:4},
    {kind:'conflict',cells:[2,0]},
    {kind:'split',cells:[1],digit:2},
    {kind:'conflict',cells:[1]},
    {kind:'closed',cells:[1]}
  ]};
  assert.deepEqual(replayBoard(path,2).get(2),{mask:6,removed:1});
  assert.equal(replayBoard(path,4).get(2).digit,3);
  assert.equal(replayBoard(path,5).get(1).digit,2);
  assert.equal(replayBoard(path,5).has(2),false);
  assert.deepEqual([...replayBoard(path,7).keys()],[0]);
});

test('reordering removes a redundant fork without omitting any remaining case',()=>{
  // A shared restriction makes cells 3,4,5 a two-colour odd cycle.
  const model={n:4,initial:[3,3,3,3,3,7],groups:[],houses:[],sums:[],lines:[],
    pairs:[{a:0,b:1,test:(a,b)=>a===b},{a:1,b:5,test:(a,b)=>a!==1||b!==3},
      ...[[3,4],[4,5],[3,5]].map(([a,b])=>({a,b,test:(x,y)=>x!==y}))]};
  const first=derive(model,0,1,{branch:true});
  assert.deepEqual(first.filter(e=>e.kind==='split').map(e=>e.cells[0]),[2,3]);
  const path=explain(model,0,1);
  assert.equal(path.partial,false);
  assert.deepEqual(cost(path.steps),[2,12,5]);
  assert.ok(path.steps.every(e=>!e.cells.includes(2)));
  assert.deepEqual(path.steps.filter(e=>e.kind==='split').map(e=>e.digit),[1,2]);
  assert.equal(path.steps.at(-1).kind,'closed');
  const sample=explain(model,0,1,0);
  assert.equal(sample.partial,true);
  assert.deepEqual(sample.steps.filter(e=>e.kind==='split').map(e=>[e.cells[0],e.depth]),[[3,0]]);
  assert.equal(sample.steps.at(-1).kind,'conflict');
});

test('nested proofs share prerequisites and unwind only the rejected assumption',()=>{
  // Four mutually unequal cells have only three digits after assuming R1C1=1.
  const model={n:4,initial:[3,3,7,7,7,15],groups:[],houses:[],sums:[],lines:[],
    pairs:[{a:0,b:1,test:(a,b)=>a===b},{a:1,b:5,test:(a,b)=>a!==1||b!==4},
      ...[[2,3],[2,4],[2,5],[3,4],[4,5],[3,5]].map(([a,b])=>({a,b,test:(x,y)=>x!==y}))]};
  const path=explain(model,0,1);
  assert.equal(path.partial,false);
  const steps=path.steps;
  assert.equal(steps.filter(e=>e.kind==='deduction'&&e.cells[0]===1).length,1);
  assert.deepEqual(steps.filter(e=>e.kind==='split').map(e=>[e.depth,e.digit]),
    [[0,1],[1,2],[1,3],[0,2],[1,1],[1,3],[0,3],[1,1],[1,2]]);
  const inner=steps.findIndex(e=>e.depth===1&&e.digit===3);
  const loc=i=>'cell'+i;
  assert.match(replayCaption(path,inner-1,loc),/回到 cell3，试 3/);
  assert.match(replayCaption(path,inner,loc),/第 2 层 · 情况 2\/2/);
  assert.deepEqual([...replayBoard(path,inner).keys()],[0,1,2,3]);
  const closed=steps.findIndex(e=>e.kind==='closed');
  assert.deepEqual(steps[closed].cells,[2,3]);
  assert.match(steps[closed].text,/R1C3＝1 不成立/);
  assert.deepEqual([...replayBoard(path,closed).keys()],[0,1,2]);
  assert.equal(replayBoard(path,closed+1).get(2).digit,2);
  assert.equal(replayBoard(path,inner).get(2).digit,1);
  assert.match(steps.at(-1).text,/最初的假设 R1C1＝1 不成立/);
  assert.deepEqual([...replayBoard(path,steps.length-1).keys()],[0,1]);
  const sample=explain(model,0,1,0);
  assert.equal(sample.partial,true);
  assert.ok(!sample.steps.some(e=>e.kind==='closed'));
});

test('one-tap navigation between alternatives preserves a separate conclusion for each',()=>{
  const walks=[{digit:2,steps:[{},{}]},{digit:4,steps:[{},{},{}],partial:true}];
  const step={walks,removed:[2,4],remaining:[3],placement:true};
  assert.deepEqual(replayPosition(walks,0,-1),{branch:0,index:0});
  assert.deepEqual(replayPosition(walks,0,2),{branch:0,index:2});
  assert.deepEqual(replayPosition(walks,0,3),{branch:1,index:0});
  assert.deepEqual(replayPosition(walks,1,-1),{branch:0,index:2});
  assert.deepEqual(replayPosition(walks,1,4),{branch:1,index:3});
  assert.match(replayConclusion(step,0,'R1C1'),/不能填 2。下一步检查 4/);
  assert.match(replayConclusion(step,1,'R1C1'),/只展示一条分支.*排除 2、4 后，R1C1 只能填 3/);
});

test('jump to the next contradiction or merge, then to the conclusion without crossing paths',()=>{
  const path={steps:['assume','split','deduction','conflict','split','conflict','closed']
    .map(kind=>({kind}))};
  assert.deepEqual(replayJump(path,0),{index:3,label:'跳到矛盾'});
  assert.equal(replayJump(path,3).index,5);
  assert.deepEqual(replayJump(path,5),{index:6,label:'看合并'});
  assert.deepEqual(replayJump(path,6),{index:7,label:'看排除'});
  assert.equal(replayJump(path,7).index,7);
});

test('corner hints keep all nine cells visible and zoomed views stop at the edge',()=>{
  for(let i=0;i<9;i++)assert.equal(hintOffset(24,309,9,29,i),24);
  assert.equal(hintOffset(140,309,9,29,0),48);
  assert.equal(hintOffset(-80,309,9,29,8),0);
  assert.equal(hintOffset(-60,300,9,60,0),0);
  assert.equal(hintOffset(-60,300,9,60,8),-240);
  assert.equal(hintOffset(-60,300,9,60,3),-60);
});

test('hidden single keeps the relevant exclusion and skips later unrelated edits',()=>{
  const model={n:4,initial:[15,15,15,15,2,15,15,15,14,14],
    groups:[[0,1,2,3],[4,1,5,6],[1,7,8,9],[7,0]],houses:[],pairs:[],sums:[],lines:[]};
  const steps=derive(model,0,1);
  assert.deepEqual(steps.map(e=>e.kind),['assume','deduction','deduction','conflict']);
  assert.deepEqual(steps[1].cells,[1,0]);
  assert.equal(steps[1].after,14);
  assert.equal(steps[2].cells[0],7);
  assert.equal(steps[2].after,1);
  assert.ok(!steps.some(e=>e.cells.includes(4)));
});

test('batch simultaneous peer eliminations but never hide a forced digit or cross a case',()=>{
  const remove=(i,source=0,before=15)=>({kind:'deduction',cells:[i,source],
    before,after:before&~1,peer:i<4?'第 1 行':'第 1 列'});
  const steps=[{kind:'assume',cells:[0]},remove(1),remove(2),remove(4),remove(5,0,3),
    remove(6),remove(7,3),{kind:'split',cells:[9],digit:3,depth:0},remove(8,3)];
  const grouped=groupPeers(steps,4);
  assert.equal(grouped.length,7);
  assert.deepEqual(grouped[1].cells,[0,1,2,4]);
  assert.match(grouped[1].text,/第 1 行、第 1 列.*3 格/);
  assert.equal(grouped[2].after,2);
  const paths=[{digit:1,steps:grouped}];
  const marks=replayBoard(paths[0],1);
  for(const i of [1,2,4])assert.deepEqual(marks.get(i),{mask:0,removed:1});
  assert.equal(replayBoard(paths[0],2).has(1),false);
  assert.equal(replayBoard(paths[0],2).get(5).digit,2);
  assert.deepEqual(replayDetail(paths,0,1,true).paths[0].steps,steps);
  assert.equal(replayDetail(paths,0,3,false).index,1);
  assert.equal(replayDetail(paths,0,2,true).index,4);
  assert.equal(replayDetail(paths,0,steps.length,false).index,grouped.length);
  assert.equal(replayDetail(paths,0,grouped.length,true).index,steps.length);
});

test('the unmarked board prefers the direct loss of the only place for 1',()=>{
  const [p,g]=classic('1....7.9..3..2...8..96..5....53..9...1..8...26....4...3......1..4......7..7...3..');
  const {step}=classicProof(p,g);
  assert.equal(step.cell,65);
  const {steps}=step.walks[0];
  assert.deepEqual(steps.map(e=>e.kind),['assume','conflict']);
  assert.match(steps[1].text,/第 3 列中 1 原本只能填在 R8C3/);
  assert.equal(steps[1].cells[0],65);
});
