// Run from the repository root after npm run wasm:build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describeHint} from '../src/hints/format.js';
import {pathToFileURL} from 'node:url';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {proofRecord,verifiedUpdates} from '../src/hints/verified.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {readScl} from './read-scl.mjs';

const wasm=resolve(process.env.WASM_DIR||'public/wasm','sudokupadx_web');
const {initSync,WasmPuzzleEngine}=await import(pathToFileURL(wasm+'.js'));
initSync({module:readFileSync(wasm+'_bg.wasm')});
const engine=new WasmPuzzleEngine();
const bosses=JSON.parse(readFileSync('public/puzzles/catalog.json')).items
  .filter(e=>e.group==='digits-of-despair'&&e.kind==='boss');
assert.equal(bosses.length,9);
for(const entry of bosses){
  const input=readFileSync('public/'+entry.file,'utf8');
  const {puzzle,progress:g}=JSON.parse(engine.open_puzzle(input,'null'));
  // Reference digits are confined to the test oracle, never sent to the worker.
  const answer=readScl(input.trim()).data.metadata.solution;
  g.entryId=entry.id;
  g.proven={};
  if(entry.id==='boss-mtrhhm8g95'){
    const start=nextAdventureHint(puzzle,g,5);
    assert.equal(start.status,'chaos_proof');
    assert.deepEqual(verifiedUpdates(puzzle,g,start),[]);
    g.chaosGroups=start.proof.groups;
    console.log('分宫推理',start.proof.frames.length);
  }
  let steps=0,proofs=0;
  while(!g.solved){
    assert.ok(++steps<=800,entry.id+' stalled');
    const hint=selectHint(nextAdventureHint(puzzle,g,5),puzzle,g,5,-1);
    assert.equal(hint.status,'step',entry.id+' step '+steps+' '+hint.status);
    const {step}=hint;
    assert.equal(describeHint(hint,9,g.cells).target,step.cell);
    if(step.method==='variant_contradiction')proofs++;
    const primary=verifiedUpdates(puzzle,g,hint);
    assert.ok(primary.length,'No edit at '+steps+' '+step.method+' '+step.cell);
    const edits=withPeerCleanup(puzzle,g,hint,primary);
    for(const e of edits){
      if(e.value!=null)assert.equal(e.value,answer[e.index]);
      if(e.center?.length)assert.ok(e.center.includes(answer[e.index]),entry.id+' '+steps+' '+e.index);
    }
    const change=JSON.parse(engine.update_notes(JSON.stringify(edits)));
    assert.ok(change.changes.length,'No change at '+steps);
    for(const item of change.changes)g.cells[item.index]=item.cell;
    g.proven=proofRecord(g.proven,g.visible,step,edits).domains;
    g.visible=change.visible;
    g.solved=change.solved;
  }
  const report=JSON.parse(engine.check_progress());
  assert.equal(report.mistakes,0);
  assert.equal(report.unverifiable,0);
  assert.equal(report.checked+puzzle.cells.filter(c=>c.given!=null).length,81);
  console.log(entry.title,{steps,proofs,checked:report.checked});
}
