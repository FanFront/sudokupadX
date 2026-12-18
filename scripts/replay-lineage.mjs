// Run after npm run wasm:build. Default mode only uses regular player hints.
// --fixture exercises later rooms using the authored key when hints run out.
// Never import this diagnostic in the game.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {readScl} from './read-scl.mjs';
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
const fixture=process.argv.includes('--fixture');
const counts={lineage_logic:0,lineage_reward:0,fixture:0};
const raw=fixture?readScl(input.trim()).data:null;
const key=raw?.metadata.solution.toUpperCase();
const ids=s=>Array.from(s.matchAll(/r(\d+)c(\d+)/gi),([,r,c])=>50*(r-1)+Number(c)-1);
const gates=raw?.triggereffect.map(({trigger,effect})=>[ids(trigger.cell),ids(effect.cells)]);
const empty=i=>g.cells[i].value==null&&puzzle.cells[i].given==null;
function fixtureCell(){
  const pending=new Set(g.cells.map((_,i)=>i).filter(i=>empty(i)&&key[i]!=='.'));
  for(const [cells,reveals] of gates){
    const missing=cells.filter(empty);
    if(missing.length===1&&pending.has(missing[0])&&g.visible[missing[0]]&&reveals.some(i=>!g.visible[i]))return missing[0];
  }
  return [...pending].find(i=>g.visible[i])??pending.values().next().value;
}
let steps=0;
while(!g.solved){
  assert.ok(++steps<=1457);
  const hint=selectHint(nextAdventureHint(puzzle,g),puzzle,g,4,-1);
  let edits,method=hint.step?.method;
  if(hint.status==='fog_stalled'){
    if(!counts.fixture)console.log('Regular hints stopped',steps-1,counts,g.visible.filter(Boolean).length);
    if(!fixture)break;
    const index=fixtureCell();
    edits=[{index,value:key[index]}];
    method='fixture';
  }else{
    assert.equal(hint.status,'step',JSON.stringify(hint));
    edits=verifiedUpdates(puzzle,g,hint);
    assert.equal(edits.length,1,JSON.stringify(hint));
  }
  const [{index,value}]=edits;
  if(key)assert.equal(value,key[index],steps+' '+JSON.stringify(hint));
  counts[method]++;
  if(process.env.TRACE)console.log(steps,index,value,method,g.visible[index]);
  const next=JSON.parse(method==='fixture'||hint.step.fogEntry?engine.update_cell(index,'value',value):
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
assert.ok(counts.lineage_logic>=170);
assert.equal(report.unverifiable,0);
if(fixture||g.solved){
  assert.ok(restored.solved);
  assert.equal(report.checked,1457);
  assert.equal(restored.visible.filter(Boolean).length,2500);
}
console.log({counts,solved:g.solved,report});
if(process.env.CHECKPOINT)writeFileSync(process.env.CHECKPOINT,checkpoint);
