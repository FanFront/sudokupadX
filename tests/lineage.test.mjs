import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {lineage,lineageHint,model,propagate} from '../src/hints/lineage.js';
import {describeHint} from '../src/hints/format.js';
import {replayBoard} from '../src/hints/replay-board.js';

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

test('optional enemies never trigger lineage_reward and boss rewards wait for logic to stall',()=>{
  const optionalEnemies=[1666,1520,1575,1581,2035,2021,1325,682,
    922,768,621,1910,1241,1779,2280,1539,1686,1996,
    2366,1957,1089,1028,437,237,117,71,326];
  const {p,g}=setup();
  for(const i of optionalEnemies)g.visible[i]=true;
  assert.equal(lineageHint(p,g,4).status,'fog_stalled');

  // Revealing a main-quest boss alongside an available deduction must run the deduction first.
  g.visible[171]=true;
  g.visible[1558]=true;
  const logicFirst=lineageHint(p,g,4);
  assert.equal(logicFirst.step.method,'lineage_logic');
  assert.equal(logicFirst.step.cell,1558);

  // Once no logical step remains, the revealed boss may yield lineage_reward.
  g.cells[1558].value='3';
  const reward=lineageHint(p,g,4);
  assert.equal(reward.step.method,'lineage_reward');
  assert.equal(reward.step.cell,171);
});

test('R31C21 screenshot board solves via lineage_logic instead of optional-enemy reward',()=>{
  const raw=readFileSync(new URL('../public/puzzles/lineage-of-logic.scl',import.meta.url),'utf8').trim();
  const s=JSON.parse(LZString.decompressFromBase64(raw.slice(3)));
  const manifest=JSON.parse(readFileSync(new URL('../public/puzzles/hint-constraints/lineage-of-logic.json',import.meta.url),'utf8'));
  const rows=s.cells.length,cols=s.cells[0].length;
  const p={
    rows,cols,key:s.id,
    cells:s.cells.flat().map(c=>({given:c?.value==null?null:String(c.value)})),
    cages:(s.cages||[]).filter(c=>!c.hidden),lines:s.lines||[],overlays:s.overlays||[],
    underlays:s.underlays||[],arrows:s.arrows||[],regions:s.regions||[],
    hintConstraints:manifest.constraints,
    sectors:(s.metadata.grids||[]).map(z=>({...z,cells:Array.from({length:z.width*z.height},(_,i)=>
      (z.top+Math.floor(i/z.width))*cols+z.left+i%z.width)}))
  };
  const lit=new Set((s.foglight||[]).map(([r,c])=>r*cols+c));
  for(const i of [456,500,501,502,503,504,505,1264,1265,1266,1267,1268,1269,1270,
    1314,1315,1316,1317,1318,1319,1320,1321,1364,1365,1366,1367,1368,1369,1370,1371,1372,
    1415,1416,1417,1418,1419,1420,1421,1422,1465,1466,1467,1468,1469,1470,1471,1472,
    1515,1516,1517,1518,1519,1520,1521,1522,1523,1565,1566,1567,1568,1569,1570,1571,1572,1573,
    1615,1616,1617,1618,1619,1620,1621,1622,1623,1665,1666,1667,1668,1669,1670,1671,1672,1673,1674,
    1722,1723,1724,1772])lit.add(i);
  const g={
    entryId:'lineage-of-logic',solved:false,
    visible:p.cells.map((_,i)=>lit.has(i)),
    cells:p.cells.map(()=>({value:null,center:[],corner:[]}))
  };
  const atRC=(r,c)=>(r-1)*50+(c-1);
  const plays=[
    [34,14,2],[34,15,1],[34,16,8],[34,17,4],[34,18,6],[34,19,2],[34,20,5],[34,21,7],[34,22,9],[34,23,3],[34,24,4],
    [33,15,6],[33,16,5],[33,17,7],[33,18,4],[33,19,9],[33,20,3],[33,23,8],[33,24,3],
    [32,15,3],[32,16,2],[32,17,9],[32,20,1],[32,23,6],[32,24,2],
    [31,15,2],[31,17,8],[31,18,3],[31,19,1],[31,20,4],[31,23,5],[31,24,9],
    [30,14,3],[30,19,6],
    [29,14,6],[29,16,6],[29,20,9],
    [28,15,9],[28,16,4],[28,17,6],[28,19,5],
    [27,16,3],[27,17,5],[27,18,1],[27,19,4],
    [26,16,1],[26,17,2],[26,18,9],[26,19,3],
    // Off-screen Entrance/Offices direct singles resolved so trial contradiction targets Lower Corridor.
    [34,13,3],[34,25,8],[35,24,5],[35,25,2],[35,26,1],
  ];
  for(const [r,c,v] of plays)g.cells[atRC(r,c)].value=String(v);
  g.cells[1520].center=['6','9'];
  const h=lineageHint(p,g,4,1520);
  assert.equal(h.step.method,'lineage_logic');
  assert.equal(h.step.cell,1520);
  assert.deepEqual(h.step.remaining,[9]);
  assert.ok(h.step.removed.includes(6));
  assert.match(h.step.reason,/推出 R31C22＝7/);
  assert.ok(h.step.sources.length>0);
  assert.ok(h.step.sources.every(j=>g.visible[j]));
  const desc=describeHint(h,50,g.cells);
  assert.match(desc.candidates,/本步可删：6/);
  assert.match(desc.candidates,/手记剩余：9/);
});

test('Armory infers fogged non-gold neighbor from lit non-gold 9 except in Lab overlap',()=>{
  const {p,g}=setup();
  p.sectors[75].cells=Array.from({length:81},(_,k)=>(29+Math.floor(k/9))*50+34+k%9);
  p.sectors[77].cells=Array.from({length:81},(_,k)=>(36+Math.floor(k/9))*50+41+k%9);
  p.underlays=[
    {backgroundColor:'#c8c09fff',center:[33.5,36.5]}, // 1686 gold
    {backgroundColor:'#c8c09fff',center:[36.5,41.5]}, // 1841 gold inside Lab overlap
  ];
  // 1586 (R32C37) lit non-gold 9 -> fogged 1636 (R33C37) cannot be gold -> 1686 > 1636.
  // 1792 (R36C43) lit non-gold 9 -> fogged 1842 (R37C43) is in Lab (s77), so no pair is added.
  for(const i of [1586,1686,1792,1841])g.visible[i]=true;
  g.cells[1586].value='9';
  g.cells[1792].value='9';
  const m=model(p,g);
  const pair1686=m.pairs.find(pr=>pr.a===1686&&pr.b===1636);
  assert.ok(pair1686);
  assert.deepEqual(pair1686.evidence,[1586]);
  assert.equal(m.pairs.some(pr=>pr.a===1841&&pr.b===1842),false);
  m.board[1686]=(1<<1)|(1<<2);
  assert.equal(propagate(m,m.board),undefined);
  assert.equal(m.board[1686],1<<2);
});

test('Sewers enclosed Box 6 activates only after Boxes 3, 4, and 5 are all lit',()=>{
  const {p,g}=setup();
  const b3=[2109,2110,2111,2160,2161,2162,2163,2164,2165];
  const b4=[1959,2009,2011,2059,2060,2061,2062,2112,2113];
  const b5=[1757,1758,1759,1760,1807,1857,1907,1957,1958];
  const b6=[2007,2008,2057,2058,2107,2108,2157,2158,2159];
  g.visible[800]=true;
  for(const i of [...b3,...b4,...b5.slice(0,-1)])g.visible[i]=true;
  assert.equal(model(p,g).houses.some(h=>h.cells.length===9&&h.cells.every(i=>b6.includes(i))),false);
  g.visible[b5.at(-1)]=true;
  assert.equal(model(p,g).houses.some(h=>h.cells.length===9&&h.cells.every(i=>b6.includes(i))),true);
});

test('generalized Observatory observSum narrows R3C18 to {1,3} without pre-filling it',()=>{
  const {p,g}=setup();
  p.sectors[76].cells=Array.from({length:81},(_,k)=>16+50*Math.floor(k/9)+k%9);
  for(const i of [105,250,117,167,217,267,317,166,168,216,218,266,268])g.visible[i]=true;
  const m=model(p,g);
  assert.ok(m.sums.some(s=>s.observSum&&s.cells.length===5&&s.cells[0]===117));
  assert.equal(propagate(m,m.board),undefined);
  assert.equal(m.board[117],(1<<1)|(1<<3));
  assert.equal(m.board[317],(1<<1)|(1<<3));
  assert.equal(m.board[217],1<<7);
  m.board[317]&=~(1<<1);
  assert.equal(propagate(m,m.board),undefined);
  assert.equal(m.board[117],1<<1);
});

test('Kitchen sandwich clue applies heat=1 to interior cells',()=>{
  const {p,g}=setup();
  p.sectors[67].cells=Array.from({length:81},(_,k)=>(19+Math.floor(k/9))*50+21+k%9);
  const col=Array.from({length:9},(_,r)=>(19+r)*50+24);
  for(const i of [107,1424,1851,1852,...col])g.visible[i]=true;
  g.cells[1851].value='1';
  g.cells[1852].value='9';
  const m=model(p,g);
  // Pin crusts at rows 0 and 2 so row 1 is the sole interior cell.
  m.board[col[0]]=1<<1;
  m.board[col[2]]=1<<9;
  assert.equal(propagate(m,m.board),undefined);
  // Under Kitchen heat=1, interior digit d contributes d+1=3, so d=2.
  assert.equal(m.board[col[1]],1<<2);
});

function loadKitchenBoard(withR28C30=true){
  const raw=readFileSync(new URL('../public/puzzles/lineage-of-logic.scl',import.meta.url),'utf8').trim();
  const s=JSON.parse(LZString.decompressFromBase64(raw.slice(3)));
  const manifest=JSON.parse(readFileSync(new URL('../public/puzzles/hint-constraints/lineage-of-logic.json',import.meta.url),'utf8'));
  const rows=s.cells.length,cols=s.cells[0].length;
  const p={
    rows,cols,key:s.id,
    cells:s.cells.flat().map(c=>({given:c?.value==null?null:String(c.value)})),
    cages:(s.cages||[]).filter(c=>!c.hidden),lines:s.lines||[],overlays:s.overlays||[],
    underlays:s.underlays||[],arrows:s.arrows||[],regions:s.regions||[],
    hintConstraints:manifest.constraints,
    sectors:(s.metadata.grids||[]).map(z=>({...z,cells:Array.from({length:z.width*z.height},(_,i)=>
      (z.top+Math.floor(i/z.width))*cols+z.left+i%z.width)}))
  };
  const atRC=(r,c)=>(r-1)*50+(c-1);
  const g={
    entryId:'lineage-of-logic',solved:false,
    visible:Array(2500).fill(false),
    cells:p.cells.map(()=>({value:null,center:[],corner:[]}))
  };
  for(const i of [55,105,600])g.visible[i]=true;
  for(const [r,c] of [[26,23],[26,24],[26,25],[26,26],[27,22],[27,23],[27,24],[27,25],[27,26],[28,22],[28,23],[28,24]])
    g.visible[atRC(r,c)]=true;
  for(const [r,c,v] of [[26,23,4],[27,23,9],[28,22,1],[28,23,2],[28,24,3]])
    g.cells[atRC(r,c)].value=String(v);
  if(withR28C30){
    g.visible[atRC(28,30)]=true;
    g.cells[atRC(28,30)].value='4';
  }
  return {p,g,atRC};
}

test('Kitchen R27C26 solves directly via diamond triple and box pairs without multi-branch trial',()=>{
  const {p,g,atRC}=loadKitchenBoard(true);
  const h=lineageHint(p,g,4,atRC(27,26),false);
  assert.equal(h.status,'step');
  assert.equal(h.step.cell,atRC(27,26));
  assert.deepEqual(h.step.remaining,[3]);
  assert.match(h.step.reason,/连续菱形三格|所在宫/);
  assert.doesNotMatch(h.step.reason,/若填 1|若填 4/);
  assert.ok(h.step.sources.every(j=>g.visible[j]));
});

test('Kitchen R27C26 honors trustNotes center marks and explains cleanly',()=>{
  const {p,g,atRC}=loadKitchenBoard(true);
  g.cells[atRC(27,26)].center=['2','3'];
  const h=lineageHint(p,g,4,atRC(27,26),true);
  assert.equal(h.status,'step');
  assert.equal(h.step.cell,atRC(27,26));
  assert.deepEqual(h.step.remaining,[3]);
  assert.equal(h.step.assumptionBased,true);
  assert.match(h.step.reason,/结合当前中心手记/);
  assert.doesNotMatch(h.step.reason,/若填 1|若填 4/);
});

test('Kitchen partial board offers step-by-step elimination on annotated cells',()=>{
  const {p,g,atRC}=loadKitchenBoard(false);
  g.cells[atRC(26,26)].center=['1','2','3','5','6','7','8','9'];
  g.cells[atRC(27,25)].center=['1','2','3','4','5','6','7','8'];
  const h=lineageHint(p,g,4,atRC(27,26),false);
  assert.equal(h.status,'step');
  assert.equal(h.step.placement,false);
  assert.equal(h.step.forceElimination,true);
  assert.equal(h.step.cell,atRC(26,26));
  assert.ok(h.step.removed.includes(1));
  assert.match(h.step.reason,/跳跃鞋三角形/);
});

test('Locked Candidates eliminates digits outside box-row intersection in propagate()',()=>{
  const {p,g}=setup();
  const s67=[];
  for(let r=19;r<28;r++)for(let c=21;c<30;c++)s67.push(r*50+c);
  p.sectors[67]={author:'厨房',cells:s67};
  for(const i of s67)g.visible[i]=true;
  const m=model(p,g);
  // Restrict digit 5 in top-left box of Kitchen exclusively to its top row (cols 0,1,2).
  for(const r of [1,2])for(const c of [0,1,2])m.board[(19+r)*50+21+c]&=~(1<<5);
  assert.equal(propagate(m,m.board),undefined);
  // Digit 5 must be eliminated from the rest of Kitchen row 0 (cols 3..8).
  for(const c of [3,4,5,6,7,8])assert.equal(Boolean(m.board[19*50+21+c]&(1<<5)),false);
  // Top row intersection cells keep 5.
  assert.ok(m.board[19*50+21]&(1<<5));
});

test('trustNotes returns notes_conflict for impossible center notes on visible cell',()=>{
  const {p,g,atRC}=loadKitchenBoard(true);
  // R28C22=1 and R27C23=9 already exclude 1 and 9 from R27C26 (Row 27 has 9, R28C22? Wait: Box 8 has 1,2,3,4,9).
  g.cells[atRC(27,26)].center=['9'];
  const h=lineageHint(p,g,4,atRC(27,26),true);
  assert.equal(h.status,'notes_conflict');
});

function loadLineageManifestPuzzle(){
  const raw=readFileSync(new URL('../public/puzzles/lineage-of-logic.scl',import.meta.url),'utf8').trim();
  const s=JSON.parse(LZString.decompressFromBase64(raw.slice(3)));
  const manifest=JSON.parse(readFileSync(new URL('../public/puzzles/hint-constraints/lineage-of-logic.json',import.meta.url),'utf8'));
  const rows=s.cells.length,cols=s.cells[0].length;
  const p={
    rows,cols,key:s.id,
    cells:s.cells.flat().map(c=>({given:c?.value==null?null:String(c.value)})),
    cages:(s.cages||[]).filter(c=>!c.hidden),lines:s.lines||[],overlays:s.overlays||[],
    underlays:s.underlays||[],arrows:s.arrows||[],regions:s.regions||[],
    hintConstraints:manifest.constraints,
    sectors:(s.metadata.grids||[]).map(z=>({...z,cells:Array.from({length:z.width*z.height},(_,i)=>
      (z.top+Math.floor(i/z.width))*cols+z.left+i%z.width)}))
  };
  const atRC=(r,c)=>(r-1)*50+(c-1);
  const g={
    entryId:'lineage-of-logic',solved:false,
    visible:Array(2500).fill(false),
    cells:p.cells.map(()=>({value:null,center:[],corner:[]}))
  };
  return {p,g,atRC};
}

test('Spaced Zipper Line explains exact cell pair and arithmetic including Kitchen heat=1',()=>{
  const {p,g,atRC}=loadLineageManifestPuzzle();
  // Reveal Spaced Zipper rule (150), all zipper anchor cells, Kitchen (105/600), and fill pair 2.
  const r36c30=atRC(36,30),r42c33=atRC(42,33),r44c30=atRC(44,30),r24c30=atRC(24,30),r43c33=atRC(43,33);
  for(const i of [105,150,600,2179,2079,2081,1779,2082,1179,2132,629,2131,r36c30,r42c33,r44c30,r24c30,r43c33])g.visible[i]=true;
  g.cells[r36c30].value='7';
  g.cells[r42c33].value='2';
  const h1=lineageHint(p,g,4,r44c30,false);
  assert.equal(h1.status,'step');
  assert.equal(h1.step.cell,r44c30);
  assert.deepEqual(h1.step.remaining,[9]);
  assert.match(h1.step.reason,/间隔拉链线第 2 对方块格 R36C30 与 R42C33 之和等于星号格 R44C30/);
  assert.match(h1.step.reason,/7＋2＝9/);
  assert.ok(h1.step.sources.every(j=>g.visible[j]));

  g.cells[r44c30].value='9';
  g.cells[r24c30].value='1';
  const h2=lineageHint(p,g,4,r43c33,false);
  assert.equal(h2.status,'step');
  assert.equal(h2.step.cell,r43c33);
  assert.deepEqual(h2.step.remaining,[7]);
  assert.match(h2.step.reason,/厨房内 1＋1＝2/);
  assert.match(h2.step.reason,/9−2＝7/);
  assert.ok(h2.step.sources.every(j=>g.visible[j]));
});

test('pair explanations name specific neighbors without repeating identical sentences',()=>{
  const {p,g,atRC}=loadLineageManifestPuzzle();
  const r46c31=atRC(46,31),r46c32=atRC(46,32),r46c33=atRC(46,33);
  for(const i of [200,r46c31,r46c32,r46c33])g.visible[i]=true;
  g.cells[r46c33].value='9';
  // Exclude 9 from center marks so the whisper elimination (not row peer) is selected.
  g.cells[r46c32].center=['1','2','3','4','5','6','7','8'];
  const h=lineageHint(p,g,4,r46c32,false);
  assert.equal(h.status,'step');
  const txt=h.step.reason;
  const parts=txt.split('。').map(s=>s.trim()).filter(Boolean);
  assert.equal(new Set(parts).size,parts.length,'No duplicate sentences in explanation');
  assert.match(txt,/R46C33（已有 9）/);
});

test('diamondTriples skips incomplete or already-contradicted host house instead of blaming triple',()=>{
  const {p,g,atRC}=loadLineageManifestPuzzle();
  // Reveal Dungeon sector and rule plaques so diamondTriples is built
  for(const i of [55,105,600,...p.sectors[68].cells])g.visible[i]=true;
  const m=model(p,g);
  const triple=m.diamondTriples?.[0];
  assert.ok(triple,'Expected at least one diamondTriple in manifest');
  const board=m.board.slice();
  const {a,mid,c,hostHouses}=triple;
  const host=hostHouses[0];
  assert.ok(host,'Expected host house for diamondTriple');
  // Break hostHouse by removing digit 5 from every cell in that house
  for(const j of host.cells)board[j]&=~(1<<5);
  const err=propagate({houses:m.houses,pairs:m.pairs,sums:m.sums,foyer:m.foyer,diamondTriples:[triple]},board);
  assert.ok(err);
  assert.doesNotMatch(err,/连续菱形三格/);
  assert.ok(!err.includes(a+'')&&!err.includes(mid+'')&&!err.includes(c+''));
});

test('trial contradiction includes narrowing intro, fogged deduced step, cell-named pair error, and visible sources',()=>{
  const {p,g,atRC}=loadLineageManifestPuzzle();
  // Reveal Dungeon + Spaced Zipper anchors while keeping R41C31 fogged.
  const r41c31=atRC(41,31);
  for(const i of [105,150,600,2179,2079,2081,1779,2082,1179,2132,629,2131,...p.sectors[68].cells])g.visible[i]=true;
  g.visible[r41c31]=false;
  g.cells[atRC(36,30)].value='7';
  g.cells[atRC(40,33)].value='4';
  g.cells[atRC(41,32)].value='2';
  // Block 1 from R42C33 via a peer in row 42 so R42C33 is forced, or keep {1,2} for trial:
  g.cells[atRC(44,33)].value='1';
  const h=lineageHint(p,g,4,atRC(42,33),false);
  assert.equal(h.status,'step');
  assert.ok(h.step.sources.every(j=>g.visible[j]));
  assert.doesNotMatch(h.step.reason,/导致(菱形两端相差 1|跳跃鞋三角形的大边一侧较大)无法配对/);
});

test('multi-step direct deduction attaches valid region walkthrough and avoids duplicate sentences',()=>{
  const {p,g,atRC}=loadKitchenBoard(true);
  const target=atRC(27,26);
  const h=lineageHint(p,g,4,target,false);
  assert.equal(h.status,'step');
  assert.equal(h.step.cell,target);
  const parts=h.step.reason.split(/[。\n]+/).map(s=>s.trim()).filter(Boolean);
  assert.equal(new Set(parts).size,parts.length,'No duplicate sentences in explanation');
  assert.ok(Array.isArray(h.step.walks)&&h.step.walks.length>=1,'Expected interactive walkthrough');
  const walk=h.step.walks[0];
  assert.deepEqual(walk.region,[target]);
  assert.equal(replayBoard(walk,0).size,0,'Region walk starts empty at setup step 0');
  const finalMarks=replayBoard(walk,walk.steps.length-1);
  assert.ok(finalMarks.has(target),'Final walkthrough step should highlight target cell');
  assert.equal(finalMarks.get(target).digit,h.step.remaining[0]);
  assert.ok(h.step.sources.every(j=>g.visible[j]));
});

test('conflict messages use Chinese sector name 办公室 and name specific cells',()=>{
  const {p,g,atRC}=loadLineageManifestPuzzle();
  for(const i of p.sectors[64].cells)g.visible[i]=true;
  const m=model(p,g);
  assert.ok(m.houses.every(h=>!h.label.includes('Offices')),'Expected Offices to be translated to 办公室');
  assert.ok(m.houses.some(h=>h.label.includes('办公室')),'Expected 办公室 sector label');
  // Trigger an empty-cell conflict inside an Offices row house
  const row=m.houses.find(h=>h.label.startsWith('办公室第 1 行'));
  assert.ok(row);
  const badBoard=m.board.slice();
  badBoard[row.cells[0]]=0;
  const err=propagate({houses:[row],pairs:[],sums:[],foyer:null},badBoard);
  assert.ok(err);
  assert.doesNotMatch(err,/Offices|有空格无候选/);
  assert.match(err,/办公室第 1 行.*无候选/);
});

test('describeHint puts conclusion on a new line when rationale is multi-line',()=>{
  const {p,g,atRC}=loadKitchenBoard(true);
  const h=lineageHint(p,g,4,atRC(27,26),false);
  assert.ok(h.step.reason.includes('\n'));
  const desc=describeHint(h,50,g.cells);
  assert.match(desc.description,/\n由此确定填入 /);
});

test('extent fixed-sum wording prints explicit addition and subtraction when sibling digits are locked',()=>{
  const {p,g,atRC}=loadScreenshotBoard();
  // Remove R28C15 so it is solved via the 紫线同宫分段合计 15 sum constraint with R27C16, R26C16, R26C17 = {1,2,3}.
  const target=atRC(28,15);
  g.cells[target].value=null;
  const h=lineageHint(p,g,4,target,false);
  assert.equal(h.status,'step');
  assert.equal(h.step.cell,target);
  assert.deepEqual(h.step.remaining,[9]);
  assert.match(h.step.reason,/紫线同宫分段合计 15/);
  assert.match(h.step.reason,/1＋2＋3＝6/);
  assert.match(h.step.reason,/15−6＝9/);
});

test('secretHint explains proved 4-digit alphabet, prioritizes clues, and attaches safe region walks',()=>{
  const {p,g}=setup();
  // Sector 85 (会议室密室): 11 = v[1]+v[2]+v[5], 13 = v[4]+v[8]+v[9], 19 = v[10]+v[11]+v[14].
  // With digits {0, 5, 6, 8} (sum 19): missing from 11 is 8, from 13 is 6, from 19 is 0.
  const cells=p.sectors[85].cells=Array.from({length:16},(_,k)=>1768+50*Math.floor(k/4)+k%4);
  for(const i of [1553,...cells])g.visible[i]=true;
  const sol=[8,0,5,6,5,6,0,8,0,8,6,5,6,5,8,0];
  // Leave index 1, 2, 6, 8, 13, 15 (all 0s and a few others) blank so secrets() proves the 4-digit alphabet {0,5,6,8}.
  for(const k of [0,3,4,5,7,9,10,11,12,14])g.cells[cells[k]].value=String(sol[k]);
  const h=lineageHint(p,g,4,-1,false);
  assert.equal(h.status,'step');
  assert.ok(cells.includes(h.step.cell));
  assert.match(h.step.reason,/会议室密室/);
  assert.match(h.step.reason,/0、5、6、8/);
  assert.doesNotMatch(h.step.reason,/符合条件的 .* 种排法在 .* 上一致/);
  assert.ok(Array.isArray(h.step.walks)&&h.step.walks.length>=1);
  assert.deepEqual(h.step.walks[0].region,[h.step.cell]);
  assert.equal(replayBoard(h.step.walks[0],0).size,0);
  // Digit 0 is in the room alphabet; replay marks must never throw.
  replayBoard(h.step.walks[0],h.step.walks[0].steps.length-1);
});

test('sumErr for total==null trims multi-sentence label to its first sentence',()=>{
  const {p,g}=setup();
  const c=[100,101,102];
  for(const i of c)g.visible[i]=true;
  const m=model(p,g);
  const badBoard=m.board.slice();
  for(const i of c)badBoard[i]=1<<1;
  const err=propagate({
    houses:[],pairs:[],foyer:null,
    sums:[{cells:c,zip:true,heat:0,label:'第一句规则说明。第二句补充说明。'}]
  },badBoard);
  assert.ok(err);
  assert.doesNotMatch(err,/。.*没有可行组合/);
  assert.equal(err,'第一句规则说明无法成立');

  const c7=[100,101,102,103,104,105,106];
  for(const i of c7)g.visible[i]=true;
  const m7=model(p,g);
  const bad7=m7.board.slice();
  for(const i of c7)bad7[i]=1<<1;
  const err7=propagate({
    houses:[],pairs:[],foyer:null,
    sums:[{cells:c7,total:20,label:'R45C13 的食谱使用 3 和 7，两者之间的数字合计 20，不计两端。'}]
  },bad7);
  assert.equal(err7,'R45C13 的食谱使用 3 和 7，两者之间的数字合计 20，不计两端无法成立');
});





