import test from 'node:test';
import assert from 'node:assert/strict';
import {throneHint} from '../src/hints/map-throne.js';
import {finaleHint} from '../src/hints/map-finale.js';
import {portalSupport} from '../src/hints/map-portal.js';
import {verifiedUpdates} from '../src/hints/verified.js';

function board(){
  const empty=()=>Array.from({length:2000},()=>({}));
  const p={cells:empty(),rows:40,cols:50,hintConstraints:[{type:'map_grid'}],
    key:'sxsm_SkepticalMario_672d181e5b757001e64d1b4bea95df39'};
  const g={cells:empty(),visible:Array(2000).fill(true)};
  return {p,g};
}
test('the throne guide needs the revealed hall and respects a different player layout',()=>{
  const {p,g}=board();
  for(const i of [194,284,546])p.cells[i].given='3';
  g.visible[235]=false;
  assert.equal(throneHint(p,g),undefined);
  g.visible[235]=true;
  g.cells[235].value='1';
  assert.equal(throneHint(p,g),undefined);
  g.cells[235].value=null;
  const step=throneHint(p,g);
  assert.equal(step.method,'map_throne');
  assert.match(step.reason,/分宫指引/);
  assert.ok(step.remaining[0]>0);
});
test('the passage includes a literal zero and waits for the unlocked whisper',()=>{
  const {p,g}=board();
  g.cells[478].value='6';
  g.visible[201]=false;
  assert.notEqual(finaleHint(p,g,[])?.cell,431);
  g.visible[201]=true;
  const step=finaleHint(p,g,[]);
  assert.equal(step.cell,431);
  assert.equal(verifiedUpdates(p,g,{status:'step',step})[0].value,'0');
});
test('extra fog entries are confined to the original overworld',()=>{
  const {p,g}=board();
  g.visible[418]=false;
  const result={status:'step',step:{cell:418,removed:[],remaining:[4],placement:true,fogEntry:true}};
  assert.equal(verifiedUpdates(p,g,result).length,1);
  p.key='other';
  assert.deepEqual(verifiedUpdates(p,g,result),[]);
});
test('an exhausted portal search never claims a common value',()=>{
  assert.equal(portalSupport(Array(30).fill(0),0),null);
});
