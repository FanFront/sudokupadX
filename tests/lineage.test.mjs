import test from 'node:test';
import assert from 'node:assert/strict';
import {lineage,model,propagate} from '../src/hints/lineage.js';

function setup(){
  const cells=()=>Array.from({length:2500},()=>({}));
  const p={rows:50,cols:50,cells:cells(),lines:[],underlays:[],cages:[],
    sectors:Array.from({length:175},()=>({cells:[]})),
    key:'sxsm_SkepticalMario_c2d329dea6268182805b1ac32f7d2b36'};
  const g={visible:Array(2500).fill(false),cells:cells()};
  return {p,g};
}

test('Lineage requires the pinned sidecar as well as the map ID',()=>{
  const {p}=setup();
  assert.ok(!lineage(p));
  p.hintConstraints=[{type:'killer',cells:[1673,1674]}];
  assert.ok(lineage(p));
  p.rows=40;
  assert.ok(!lineage(p));
});

test('a secret room needs revealed boundaries and can force zero',()=>{
  const {p,g}=setup();
  const cells=p.sectors[80].cells=Array.from({length:16},(_,i)=>2205+50*Math.floor(i/4)+i%4);
  for(const i of cells)g.visible[i]=true;
  for(const [k,value] of ['2','4','5',null,null,'0'].entries())g.cells[cells[k]].value=value;
  g.visible[cells[5]]=false;
  assert.equal(model(p,g).board[cells[3]],0);
  g.visible[cells[5]]=true;
  const m=model(p,g);
  assert.equal(propagate(m,m.board),undefined);
  assert.equal(m.board[cells[3]],1<<0);
});

test('a covered battery cannot constrain the dungeon',()=>{
  const {p,g}=setup();
  for(const i of [2180,2130,2080,2032,2085])g.visible[i]=true;
  g.cells[2334].value='9';
  assert.equal(model(p,g).sums.length,0);
  g.visible[2334]=true;
  assert.ok(model(p,g).sums.some(s=>s.battery));
});
