import test from 'node:test';
import assert from 'node:assert/strict';
import {lineage,lineageHint,model,propagate} from '../src/hints/lineage.js';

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

test('the observatory calibration requires all three visible scraps and a decoded table',()=>{
  const {p,g}=setup();
  p.sectors[76].cells=Array.from({length:81},(_,k)=>16+50*Math.floor(k/9)+k%9);
  for(const i of [316,67,22,422,169,219,220,270,271,35,38,41])g.visible[i]=true;
  for(const [i,c] of [[35,'E'],[38,'T'],[41,'N']])g.cells[i].value=c;
  const calibration=()=>model(p,g).sums.filter(s=>s.label.includes('TEN'));
  assert.equal(calibration().length,0);
  g.visible[174]=true;
  assert.deepEqual(calibration().map(s=>s.total),[5,2,8]);
  g.visible[41]=false;
  assert.equal(calibration().length,0);
});

test('blink needs the item and a visible bound in the other direction',()=>{
  const {p,g}=setup();
  for(const [i,value] of [[2279,'7'],[2283,'8'],[2284,'5'],[2285,'3']]){
    g.visible[i]=true;
    g.cells[i].value=value;
  }
  assert.equal(model(p,g).targets.has(2286),false);
  g.visible[305]=true;
  const hint=lineageHint(p,g);
  assert.equal(hint.step.cell,2286);
  assert.equal(hint.step.fogEntry,true);
  assert.deepEqual(hint.step.remaining,[7]);
  g.visible[2279]=false;
  assert.equal(model(p,g).targets.has(2286),false);
});

test('jars include both drawing layers without counting the inventory or duplicates',()=>{
  const {p,g}=setup();
  p.sectors[35].cells=[207,208];
  p.underlays=[207,208,84,438].map(i=>({text:'🏺',center:[Math.floor(i/50)+0.5,i%50+0.5]}));
  p.overlays=[84,492].map(i=>({text:'🏺',center:[Math.floor(i/50)+0.5,i%50+0.5]}));
  for(const i of [207,208,84,438,492])g.visible[i]=true;
  for(const i of [208,84,492])g.cells[i].value='2';
  function canBeTwo(){
    const data=model(p,g);
    assert.equal(propagate(data,data.board),undefined);
    return Boolean(data.board[438]&(1<<2));
  }
  assert.equal(canBeTwo(),false);
  g.visible[492]=false;
  assert.equal(canBeTwo(),true);
});

test('a hidden boss cannot yield a reward and rewards are distinct from deductions',()=>{
  const {p,g}=setup();
  assert.equal(lineageHint(p,g).status,'fog_stalled');
  g.visible[171]=true;
  const {step}=lineageHint(p,g);
  assert.equal(step.method,'lineage_reward');
  assert.equal(step.cell,171);
});
