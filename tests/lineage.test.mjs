import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {lineage,lineageHint,model,propagate} from '../src/hints/lineage.js';
import {describeHint} from '../src/hints/format.js';

function setup(){
  const cells=()=>Array.from({length:2500},()=>({}));
  const p={rows:50,cols:50,cells:cells(),lines:[],underlays:[],cages:[],
    sectors:Array.from({length:175},()=>({cells:[]})),
    key:'sxsm_SkepticalMario_c2d329dea6268182805b1ac32f7d2b36'};
  const g={visible:Array(2500).fill(false),cells:cells()};
  return {p,g};
}

function loadScreenshotBoard(){
  const raw=readFileSync(new URL('../public/puzzles/lineage-of-logic.scl',import.meta.url),'utf8').trim();
  const s=JSON.parse(LZString.decompressFromBase64(raw.slice(3)));
  const manifest=JSON.parse(readFileSync(new URL('../public/puzzles/hint-constraints/lineage-of-logic.json',import.meta.url),'utf8'));
  const rows=s.cells.length,cols=s.cells[0].length;
  const p={
    rows,cols,key:s.id,
    cells:s.cells.flat().map(c=>({given:c?.value==null?null:String(c.value)})),
    cages:s.cages||[],lines:s.lines||[],overlays:s.overlays||[],
    underlays:s.underlays||[],arrows:s.arrows||[],regions:s.regions||[],
    hintConstraints:manifest.constraints,
    sectors:(s.metadata.grids||[]).map(z=>({...z,cells:Array.from({length:z.width*z.height},(_,i)=>
      (z.top+Math.floor(i/z.width))*cols+z.left+i%z.width)}))
  };
  const lit=new Set((s.foglight||[]).map(([r,c])=>r*cols+c));
  const extraLit=[
    1265,1266,1315,1316,1364,1365,1366,1415,
    1558,1566,1567,1568,1615,1616,1617,1618,
    1619,1665,1666,1668
  ];
  for(const i of extraLit)lit.add(i);
  const g={
    entryId:'lineage-of-logic',solved:false,
    visible:p.cells.map((_,i)=>lit.has(i)),
    cells:p.cells.map(()=>({value:null,center:[],corner:[]}))
  };
  const atRC=(r,c)=>(r-1)*50+(c-1);
  const plays=[
    [34,15,1],[34,14,2],[34,13,3],
    [33,15,6],[30,14,3],[29,14,6],
    [32,9,3],
    [34,16,8],[34,17,4],[34,19,2],
    [33,16,5],[33,17,7],[33,18,4],[33,19,9],
    [32,17,9],
    [29,16,6],[28,16,4],[28,15,9],
  ];
  for(const [r,c,v] of plays)g.cells[atRC(r,c)].value=String(v);
  return {p,g,atRC};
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

test('Sudokuvania 2 Entrance screenshot sequence solves earliest wave and explains prerequisites',()=>{
  const {p,g,atRC}=loadScreenshotBoard();
  g.visible[105]=true;
  assert.equal(g.visible[50],true);
  assert.equal(g.visible[55],true);
  g.cells[atRC(27,16)].center=['1','2','3'];
  g.cells[atRC(31,15)].center=['2','3'];
  g.cells[atRC(32,15)].center=['2','3'];

  const h1=lineageHint(p,g,4);
  assert.equal(h1.step.cell,1315);
  assert.deepEqual(h1.step.remaining,[3]);
  assert.deepEqual(h1.step.before,[1,2,3,4,5,6,7,8,9]);
  assert.ok(h1.step.removed.includes(1)&&h1.step.removed.includes(2));
  assert.ok(h1.step.sources.every(j=>g.visible[j]));
  const d1=describeHint(h1,50,g.cells);
  assert.match(d1.candidates,/本步可删：1、2/);
  assert.match(d1.candidates,/手记剩余：3/);

  g.cells[1315].value='3';
  g.cells[1315].center=[];
  g.visible[1565]=true;
  const h2=lineageHint(p,g,4);
  assert.equal(h2.step.cell,1565);
  assert.deepEqual(h2.step.remaining,[2]);
  assert.ok(h2.step.sources.every(j=>g.visible[j]));

  g.cells[1565].value='2';
  const h3=lineageHint(p,g,4);
  assert.equal(h3.step.cell,1564);
  assert.deepEqual(h3.step.remaining,[3]);
  assert.ok(h3.step.sources.every(j=>g.visible[j]));

  g.cells[1564].value='3';
  g.cells[1564].center=[];
  const h4=lineageHint(p,g,4,1514);
  assert.equal(h4.step.cell,1514);
  assert.deepEqual(h4.step.remaining,[2]);
  assert.match(h4.step.reason,/紫线同宫分段合计 15/);
  assert.match(h4.step.reason,/R29C15、R30C15 只剩 4、5/);
  assert.match(h4.step.reason,/入口第 6 列只有这里能放 2/);
  assert.ok(h4.step.sources.includes(1413));
  assert.ok(h4.step.sources.every(j=>g.visible[j]));
  const d4=describeHint(h4,50,g.cells);
  assert.match(d4.candidates,/本步可删：3/);
  assert.match(d4.candidates,/手记剩余：2/);
});

test('Sudokuvania 2 natural visibility explains both sum narrowing and naked pair',()=>{
  const {p,g}=loadScreenshotBoard();
  assert.equal(g.visible[105],false);
  const h=lineageHint(p,g,4);
  assert.equal(h.step.cell,1569);
  assert.deepEqual(h.step.remaining,[1]);
  assert.equal(h.step.fogEntry,true);
  assert.match(h.step.reason,/红紫线/);
  assert.match(h.step.reason,/缩小到 1、3/);
  assert.match(h.step.reason,/R32C15、R32C16 占用 2、3/);
  assert.ok(h.step.sources.every(j=>g.visible[j]));
});

test('pure naked single chain picks earlier wave even when dependent cell precedes it in targets',()=>{
  const {p,g}=setup();
  const r29=Array.from({length:6},(_,c)=>1409+c);
  const r30=Array.from({length:6},(_,c)=>1459+c);
  const r31=Array.from({length:6},(_,c)=>1509+c);
  const r32=Array.from({length:6},(_,c)=>1559+c);
  const r33=Array.from({length:6},(_,c)=>1609+c);
  const r34=Array.from({length:6},(_,c)=>1659+c);
  const entrance=[...r29,...r30,...r31,...r32,...r33,...r34];
  p.sectors[95]={author:'入口',cells:entrance};
  for(const i of entrance)g.visible[i]=true;
  // Fill Entrance except B=R31C15 (1514, earlier in targets) and A=R32C15 (1564, later in targets).
  const sol=[
    [3,1,5,2,6,4],
    [2,6,4,1,3,5],
    [4,3,1,6,5,2],
    [6,5,2,4,1,3],
    [1,2,3,5,4,6],
    [5,4,6,3,2,1],
  ];
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){
    g.cells[entrance[r*6+c]].value=String(sol[r][c]);
  }
  // Clear a 6-cell {2,3} cycle so Entrance alone has zero singles:
  //   R31: 1510(3), 1514(2)   R32: 1561(2), 1564(3)   R33: 1610(2), 1611(3)
  // Breaking the cycle at R32C15 (1564) via Corridor R32C16=2 forces Wave 1 = 1564,
  // even though 1510, 1514, and 1561 precede 1564 in targets.
  for(const i of [1510,1514,1561,1564,1610,1611])g.cells[i].value=null;
  const corr=[];
  for(let r=25;r<34;r++)for(let c=14;c<23;c++)corr.push(r*50+c);
  p.sectors[63]={author:'下层走廊',cells:corr};
  g.visible[1565]=true;
  g.cells[1565].value='2';
  const h=lineageHint(p,g,4);
  assert.equal(h.step.cell,1564);
  assert.deepEqual(h.step.remaining,[3]);
  assert.ok(h.step.sources.includes(1565));
  assert.ok(h.step.sources.every(j=>g.visible[j]));
});
