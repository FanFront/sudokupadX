// Run after npm run wasm:build. Only accept steps from the player hint pipeline.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {initSync,WasmPuzzleEngine} from '../public/wasm/sudokupadx_web.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {verifiedUpdates} from '../src/hints/verified.js';
import {createCheckpoint,inspectCheckpoint,verifyCheckpoint} from '../src/checkpoint.js';
initSync({module:readFileSync('public/wasm/sudokupadx_web_bg.wasm')});
const engine=new WasmPuzzleEngine();
const entry=JSON.parse(readFileSync('public/puzzles/catalog.json')).items.find(e=>e.id==='lineage-of-logic');
const input=readFileSync('public/puzzles/'+entry.id+'.scl','utf8');
const {puzzle,progress:g}=JSON.parse(engine.open_puzzle(input,'null'));
g.entryId=entry.id;
const counts={lineage_logic:0,lineage_reward:0};
const optionalEnemies=new Set([1666,1520,1575,1581,2035,2021,1325,682,
  922,768,621,1910,1241,1779,2280,1539,1686,1996,
  2366,1957,1089,1028,437,237,117,71,326]);
// The engine retains the key to validate moves and reveal fog. The hint
// pipeline receives neither the reveal script nor the hidden cage sums.
const player={...puzzle,cages:puzzle.cages.filter(c=>!c.hidden)};
delete player.fogRules;
let steps=0;
while(!g.solved){
  assert.ok(++steps<=1457);
  const hint=selectHint(nextAdventureHint(player,g),player,g,4,-1);
  assert.equal(hint.status,'step','Step '+steps+' '+JSON.stringify(hint));
  const {method,reason,sources,cell,fogEntry}=hint.step;
  assert.ok(Object.hasOwn(counts,method));
  if(method==='lineage_reward')assert.ok(!optionalEnemies.has(cell),'Optional enemy used as reward at step '+steps+': '+cell);
  assert.ok(reason?.trim());
  assert.ok(sources.every(i=>g.visible[i]),'Covered source at step '+steps);
  if(!g.visible[cell])assert.ok(fogEntry&&method==='lineage_logic');
  const edits=verifiedUpdates(player,g,hint);
  assert.equal(edits.length,1,JSON.stringify(hint));
  const [{index,value}]=edits;
  assert.equal(index,cell);
  counts[method]++;
  if(process.env.TRACE)console.log(steps,index,value,method,g.visible[index]);
  const next=JSON.parse(fogEntry?engine.update_cell(index,'value',value):
    engine.update_notes(JSON.stringify(edits)));
  assert.ok(next.changes.length);
  for(const item of next.changes)g.cells[item.index]=item.cell;
  g.visible=next.visible;g.solved=next.solved;
}
const checkpoint=JSON.stringify(createCheckpoint(puzzle,entry,g));
const fresh=JSON.parse(engine.open_puzzle(input,'null'));
const cells=verifyCheckpoint(inspectCheckpoint(checkpoint),fresh.puzzle,entry);
const restored=JSON.parse(engine.restore_progress(JSON.stringify(cells)));
assert.deepEqual(restored.visible,g.visible);
assert.equal(restored.solved,g.solved);
const report=JSON.parse(engine.check_progress());
assert.equal(report.mistakes,0);
assert.equal(steps,1457);
assert.ok(counts.lineage_reward<=11);
assert.equal(report.unverifiable,0);
assert.ok(restored.solved);
assert.equal(report.checked,1457);
assert.equal(restored.visible.filter(Boolean).length,2500);
console.log({counts,solved:g.solved,report});
if(process.env.CHECKPOINT)writeFileSync(process.env.CHECKPOINT,checkpoint);
