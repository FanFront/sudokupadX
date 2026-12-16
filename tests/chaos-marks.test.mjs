import assert from 'node:assert/strict';
import test from 'node:test';
import {inspectChaos,planMark,regionView} from '../src/hints/chaos-marks.js';
import {nextAdventureHint,gridsAndHouses} from '../src/hints/adventure.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {verifiedUpdates} from '../src/hints/verified.js';
import {PALETTE,createCheckpoint,inspectCheckpoint,verifyCheckpoint} from '../src/checkpoint.js';
import {readFileSync} from 'node:fs';

const id='boss-mtrhhm8g95';
const file=JSON.parse(readFileSync(new URL('../public/puzzles/hint-constraints/'+id+'.json',import.meta.url)));
const puzzle={rows:9,cols:9,key:file.sourcePuzzleId,cells:Array.from({length:81},()=>({})),hintConstraints:file.constraints};
const certificate=file.constraints.find(r=>r.type==='chaos').groups;
const fresh=()=>({entryId:id,visible:Array(81).fill(true),penLines:[],
  cells:puzzle.cells.map(()=>({value:null,color:null,center:[],corner:[]}))});
const ink=(a,b)=>({a,b,color:'#d45867'});
const read=g=>inspectChaos(g,certificate);

// R1C1 and R2C1 belong to different regions. R1C1 and R1C2 share a region.
test('color reuse is local and a drawn edge separates two adjacent colors',()=>{
  const g=fresh();
  for(const i of [0,1,80])g.cells[i].color=PALETTE[0];
  assert.deepEqual(read(g).blocks,[[0,1]]);
  g.cells[9].color=PALETTE[0];
  assert.deepEqual(read(g).issues[0].cells,[0,9]);
  g.penLines.push(ink([2,2],[0,2]));
  assert.deepEqual(read(g).issues,[]);
  assert.deepEqual(read(g).blocks,[[0,1]]);
  g.penLines.push(ink([2,0],[2,2]));
  assert.deepEqual(read(g).issues[0].cells,[0,1]);
});

test('contradictory geometry stops hint execution without changing the player board',()=>{
  const g=fresh();
  g.penLines.push(ink([2,0],[2,2]));
  const before=structuredClone(g);
  for(const mode of [{},{autoProof:true},{onlyFocus:true},{regionOnly:true}]){
    const result=nextAdventureHint(puzzle,{...g,...mode},5,3);
    assert.equal(result.status,'mark_conflict');
    assert.deepEqual(verifiedUpdates(puzzle,g,result),[]);
    assert.match(result.issue.text,/R1C1.*R1C2/);
  }
  assert.deepEqual(g,before);
});

test('ordinary center links, diagonal pen strokes and outer edges remain annotations',()=>{
  const g=fresh();
  g.penLines=[ink([1,1],[3,1]),ink([2,2],[4,4]),ink([0,0],[0,2])];
  assert.deepEqual(read(g),read(fresh()));
});

test('each valid connected partial fill creates only an all-different group',()=>{
  const g=fresh();
  for(const i of [37,46,55,56])g.cells[i].color=PALETTE[3];
  const {houses}=gridsAndHouses(puzzle,typedConstraints(puzzle,g));
  assert.equal(houses.length,19);
  assert.equal(houses.at(-1).n,0);
  assert.deepEqual(houses.at(-1).cells,[37,46,55,56]);
  g.cells[37].value=g.cells[56].value='2';
  assert.equal(nextAdventureHint(puzzle,g).status,'conflict');
});

test('one region action extends ink, skips existing borders and survives a checkpoint',()=>{
  const g=fresh(),group=certificate.find(b=>b.includes(73));
  g.cells[37].color=PALETTE[2];
  g.cells[73].center=['1','2'];
  const first=planMark(group,read(g),g);
  assert.equal(first.fill,PALETTE[2]);
  assert.ok(!first.indices.includes(37));
  for(const i of first.indices)g.cells[i].color=first.fill;
  const {lines}=planMark(group,read(g),g);
  g.penLines=[{...lines[0],color:'#d45867'}];
  const rest=planMark(group,read(g),g);
  assert.deepEqual(rest.lines,lines.slice(1));
  g.penLines.push(...rest.lines);
  assert.equal(planMark(group,read(g),g),null);
  const cp=inspectCheckpoint(JSON.stringify(createCheckpoint(puzzle,{id},g,g.penLines)));
  const restored={...fresh(),cells:verifyCheckpoint(cp,puzzle,{id}),penLines:cp.penLines};
  assert.deepEqual(read(restored).closed,[group]);
  assert.deepEqual(restored.cells[73].center,['1','2']);
  assert.equal(restored.penLines[0].color,'#d45867');
  assert.equal(regionView({mark:rest,group},1).region,null);
});
