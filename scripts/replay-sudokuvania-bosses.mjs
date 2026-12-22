import {bindLineageGrid} from '../src/hints/lineage-boss-id.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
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
const group=process.argv.includes('--lineage')?'lineage-of-logic':'digits-of-despair';
const bosses=JSON.parse(readFileSync('public/puzzles/catalog.json')).items
  .filter(e=>e.group===group&&e.kind==='boss');
assert.equal(bosses.length,group==='lineage-of-logic'?11:9);
for(const entry of bosses){
  const input=readFileSync('public/'+entry.file,'utf8');
  const {puzzle,progress:g}=JSON.parse(engine.open_puzzle(input,'null'));
  // Reference digits are confined to the test oracle, never sent to the worker.
  const answer=readScl(input.trim()).data.metadata.solution;
  bindLineageGrid(entry.id,input,puzzle);
  g.entryId=entry.id;
  g.proven={};
  g.penLines=[];
  let colors=0,borders=0,trials=0,grouped=0,joint=0,matching=0;
  let steps=0,proofs=0;
  while(!g.solved){
    assert.ok(++steps<=800,entry.id+' stalled');
    const base=nextAdventureHint(puzzle,g,5);
    if(base.status==='region'){
      assert.deepEqual(verifiedUpdates(puzzle,g,base),[]);
      if(base.trials?.length){
        trials++;
        for(const t of base.trials)assert.ok(t.extra.length&&t.cells.length&&t.text);
      }
      const {mark}=base;
      if(mark.type==='color'){
        const change=JSON.parse(engine.update_cells(JSON.stringify(mark.indices),'color',mark.fill));
        assert.equal(change.changes.length,mark.indices.length);
        for(const item of change.changes)g.cells[item.index]=item.cell;
        colors++;
      }else{
        g.penLines.push(...mark.lines);
        borders++;
      }
      g.regionTurn=false;
      continue;
    }
    const hint=selectHint(base,puzzle,g,5,-1);
    g.regionTurn=true;
    assert.equal(hint.status,'step',entry.id+' step '+steps+' '+hint.status);
    const {step}=hint;
    assert.equal(describeHint(hint,9,g.cells).target,step.cell);
    if(step.method==='variant_contradiction')proofs++;
    if(step.method==='lineage_boss')assert.ok(step.walks[0].steps.every(e=>e.text&&e.cells.length));
    if(step.method==='chaos_joint')joint++;
    if(step.method==='chaos_shape'){
      matching++;
      for(const path of step.walks){
        assert.equal(path.region.length,9);
        assert.ok(path.steps.length>=2);
        assert.ok(path.steps.every(e=>e.text&&e.cells.length));
        assert.ok(path.steps.every(e=>e.kind!=='split'));
      }
    }
    if(step.method==='chaos_lock'&&step.affectedCells?.length>1)grouped++;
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
  if(entry.id==='boss-mtrhhm8g95'){
    const {marks}=typedConstraints(puzzle,g).find(r=>r.type==='chaos');
    assert.equal(marks.closed.length,9);
    assert.deepEqual(marks.issues,[]);
    assert.ok(colors>0&&borders>0);
    console.log({colors,borders,joint,grouped,matching,trials});
    assert.equal(proofs,0);
    assert.ok(joint&&grouped&&matching);
    assert.equal(trials,0);
  }
  const report=JSON.parse(engine.check_progress());
  assert.equal(report.mistakes,0);
  assert.equal(report.unverifiable,0);
  assert.equal(report.checked+puzzle.cells.filter(c=>c.given!=null).length,81);
  console.log(entry.title,{steps,proofs,checked:report.checked});
}
