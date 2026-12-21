// Run from the repository root after npm run wasm:build.
import {normalizePenLines} from '../src/pen-lines.js';
import assert from 'node:assert/strict';
import {readScl} from './read-scl.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describeHint} from '../src/hints/format.js';
import {pathToFileURL} from 'node:url';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {proofRecord,verifiedUpdates} from '../src/hints/verified.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {createCheckpoint,inspectCheckpoint,verifyCheckpoint} from '../src/checkpoint.js';

const wasm=resolve(process.env.WASM_DIR||'public/wasm','sudokupadx_web');
const {initSync,WasmPuzzleEngine}=await import(pathToFileURL(wasm+'.js'));
initSync({module:readFileSync(wasm+'_bg.wasm')});
const engine=new WasmPuzzleEngine();
const entry=JSON.parse(readFileSync('public/puzzles/catalog.json')).items.find(e=>e.id==='digits-of-despair');
const input=readFileSync('public/puzzles/'+entry.id+'.scl','utf8');
const {puzzle,progress:g}=JSON.parse(engine.open_puzzle(input,'null'));
g.entryId=entry.id;
const counts={};
let steps=0;
g.penLines=[];
while(!g.solved){
  assert.ok(++steps<=2200,'Replay stalled');
  const hint=selectHint(nextAdventureHint(puzzle,g),puzzle,g,4,-1);
  if(hint.status==='region'){
    assert.equal(hint.cols,50);
    assert.ok(hint.walks.length&&hint.mark.lines.length);
    const before=g.penLines.length;
    g.penLines=normalizePenLines([...g.penLines,...hint.mark.lines],puzzle.rows,puzzle.cols);
    assert.equal(g.penLines.length,before+hint.mark.lines.length);
    counts.throneBoxes=(counts.throneBoxes||0)+1;
    continue;
  }
  assert.equal(hint.status,'step','Step '+steps+': '+hint.status);
  const {step}=hint;
  if(step.cell===862&&step.remaining.length===1){
    assert.deepEqual(step.remaining,[1]);
    const wrong={...g,cells:g.cells.slice()};
    wrong.cells[862]={...g.cells[862],value:'4'};
    const conflict=nextAdventureHint(puzzle,wrong,4,862);
    assert.equal(conflict.status,'variant_conflict');
    assert.match(conflict.issue.text,/R18C13.*城墙.*幻象大厅/);
    assert.deepEqual(verifiedUpdates(puzzle,wrong,conflict),[]);
  }
  assert.equal(describeHint(hint,puzzle.cols,g.cells).target,step.cell);
  counts[step.method]=(counts[step.method]||0)+1;
  const primary=verifiedUpdates(puzzle,g,hint);
  assert.ok(primary.length,'No edit at '+steps+' '+step.method+' '+step.cell);
  const edits=withPeerCleanup(puzzle,g,hint,primary);
  const change=JSON.parse(step.fogEntry?engine.update_cell(step.cell,'value',primary[0].value):
    engine.update_notes(JSON.stringify(edits)));
  assert.ok(change.changes.length,'No change at '+steps);
  for(const item of change.changes)g.cells[item.index]=item.cell;
  g.proven=proofRecord(g.proven,g.visible,step,edits,change.visible).domains;
  g.visible=change.visible;g.solved=change.solved;
  if(steps%100===0)console.log(steps,step.method,g.visible.filter(Boolean).length);
}
assert.equal(counts.map_reward,9);
assert.equal(counts.throneBoxes,9);
assert.equal(counts.map_throne,81);
assert.equal(g.visible.filter(Boolean).length,2000);
const checkpoint=JSON.stringify(createCheckpoint(puzzle,entry,g,g.penLines));
const fresh=JSON.parse(engine.open_puzzle(input,'null'));
const cells=verifyCheckpoint(inspectCheckpoint(checkpoint),fresh.puzzle,entry);
const restored=JSON.parse(engine.restore_progress(JSON.stringify(cells)));
assert.equal(restored.solved,true);
const report=JSON.parse(engine.check_progress());
assert.deepEqual(report,{hasSolution:true,checked:981,unverifiable:0,mistakes:0});
console.log({steps,counts,report});

// The engine derives 21 missing Hall digits privately. Check the completed
// sector independently of the engine's answer comparison.
const hall=puzzle.hintConstraints.find(r=>r.type==='map_grid'&&r.cells.includes(713));
const digit=i=>Number(puzzle.cells[i].given??cells[i].value);
const range=Array.from({length:9},(_,k)=>k);
for(const house of [...hall.groups,...range.map(r=>hall.cells.slice(9*r,9*r+9)),
  ...range.map(c=>range.map(r=>hall.cells[9*r+c]))]){
  assert.equal(house.map(digit).sort().join(''),'123456789');
}
for(const rule of puzzle.hintConstraints){
  if(!rule.cells.some(i=>hall.cells.includes(i)))continue;
  const ds=rule.cells.map(digit),[a,b]=ds;
  switch(rule.type){
    case 'reverse_thermo':assert.ok(a>b);break;
    case 'hall_dot':assert.ok(a!==2*b&&b!==2*a);break;
    case 'hall_arrow':assert.notEqual(a,b);break;
    case 'reverse_whisper':assert.ok(ds.every((d,i)=>Math.abs(d-ds[(i+1)%ds.length])<5));break;
    case 'greater_neighbors':assert.ok(ds.slice(1).every(d=>d<a));break;
    case 'map_book':assert.equal(ds[ds[rule.column-1]-1]===rule.column,!rule.inverted);break;
    case 'map_eye':assert.equal(ds.slice(1).filter((d,k)=>d>Math.max(0,...ds.slice(1,k+1))).length,a);break;
  }
}
// The original answer key omits these cells. Cross-check the private
// completion against the independent player-visible walkthrough above.
const authored=readScl(input.trim()).data.metadata.solution;
const missing=hall.cells.filter(i=>authored[i]==='?');
assert.equal(missing.length,21);
const probe=new WasmPuzzleEngine();
probe.open_puzzle(input,'null');
for(const i of [...missing,862]){
  const accepted=[];
  for(let d=1;d<=9;d++){
    probe.update_cell(i,'value',String(d));
    const check=JSON.parse(probe.check_progress());
    assert.equal(check.checked,1);
    assert.equal(check.unverifiable,0);
    if(check.mistakes===0)accepted.push(d);
    probe.undo();
  }
  assert.deepEqual(accepted,[digit(i)]);
}
if(process.argv[2])writeFileSync(process.argv[2],checkpoint);
