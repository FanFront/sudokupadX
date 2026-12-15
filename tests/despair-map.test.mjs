import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {mapReward} from '../src/hints/map-rewards.js';
import {verifiedUpdates,currentDomains,proofRecord} from '../src/hints/verified.js';
import {mapLocation,guideView} from '../src/hints/guide.js';
import {skylineCandidates} from '../src/hints/variant-search.js';

const read=path=>readFileSync(new URL('../public/puzzles/'+path,import.meta.url),'utf8');
const raw=JSON.parse(LZString.decompressFromBase64(read('digits-of-despair.scl').trim().slice(3)));
const rules=JSON.parse(read('hint-constraints/digits-of-despair.json')).constraints;
const puzzle={rows:40,cols:50,hintConstraints:rules,cells:raw.cells.flat().map(c=>
  ({given:c.value==null?null:String(c.value)}))};
const index=([r,c])=>r*50+c;
const fresh=()=>({entryId:'digits-of-despair',visible:Array(2000).fill(false),cells:Array.from({length:2000},
  ()=>({value:null,corner:[],center:[]})),proven:{}});
const coords=s=>Array.from(s.matchAll(/r(\d+)c(\d+)/g),m=>index([m[1]-1,m[2]-1]));

test('map partitions are exact, local, and absent behind intact fog',()=>{
  const g=fresh();
  assert.equal(gridsAndHouses(puzzle,typedConstraints(puzzle,g)).houses.length,0);
  g.visible.fill(true);
  const typed=typedConstraints(puzzle,g);
  const {domains,houses,sectors}=gridsAndHouses(puzzle,typed);
  assert.equal(sectors.length,14);
  assert.equal(domains[1255],6);
  assert.equal(domains[index([20,39])],0);
  assert.equal(domains[index([6,36])],0);
  assert.equal(domains[index([6,13])],4);
  assert.equal(houses.filter(h=>h.kind==='box'&&h.description.startsWith('异界')).length,9);
  const grid=rules.find(r=>r.type==='map_grid');
  const bad={...grid,groups:grid.groups.map(()=>grid.groups[0])};
  assert.deepEqual(typedConstraints({...puzzle,hintConstraints:[bad]},g),[]);
  const location=mapLocation(typed,1201);
  assert.equal(location.label,'城堡正门 R4C2');
  assert.match(guideView({location,target:1201,sources:[]},'hidden_single',50,1).description,/城堡正门第 4 行/);
});

test('map replay crosses the courtyard gate into the quarters without playing the boss',()=>{
  const g=fresh();
  for(const p of raw.foglight)g.visible[index(p)]=true;
  const exits=[],history=[];
  for(let k=0;k<130&&!g.visible[1518];k++){
    g.proven=currentDomains(history,g.visible);
    const hint=nextAdventureHint(puzzle,g);
    assert.equal(hint.status,'step');
    const {cell,sources,fogEntry,method}=hint.step;
    if(method==='map_reward')assert.equal(cell,1309);
    assert.ok(sources.every(i=>g.visible[i]));
    const masked={...puzzle,cells:puzzle.cells.map((c,i)=>g.visible[i]?c:{given:'8'})};
    if(k<10||fogEntry)assert.deepEqual(nextAdventureHint(masked,g),hint);
    if(fogEntry){
      assert.equal(g.visible[cell],false);
      assert.deepEqual(verifiedUpdates(puzzle,g,hint,()=>false),[]);
      exits.push([cell,method]);
    }
    const updates=verifiedUpdates(puzzle,g,hint);
    assert.ok(updates.length);
    const before=[...g.visible];
    for(const u of updates){
      Object.assign(g.cells[u.index],u);
      if(!u.value){
        assert.ok(u.center.includes(raw.metadata.solution[u.index]));
        continue;
      }
      assert.equal(u.value,raw.metadata.solution[u.index]);
      for(const {trigger,effect} of raw.triggereffect){
        if(coords(trigger.cell).every(i=>g.cells[i].value===raw.metadata.solution[i]))
          for(const i of coords(effect.cells))g.visible[i]=true;
      }
    }
    history.push(proofRecord(g.proven,before,hint.step,updates,g.visible));
  }
  assert.deepEqual(exits.slice(0,4),[[1255,'hidden_single'],[1305,'naked_single'],[1406,'thermo'],[1308,'thermo']]);
  assert.ok(g.visible[1309]);
  assert.equal(g.cells[1309].value,'3');
  assert.ok(exits.some(([i])=>i===1463)&&exits.some(([i])=>i===1613));
  assert.ok(g.visible[1518]);
});

test('only nine revealed rewards on the bundled first map can produce a reward placement',()=>{
  const g=fresh();
  const icons=[...raw.underlays,...raw.overlays].filter(a=>a.text==='😈')
    .map(a=>index(a.center.map(Math.floor))).filter(i=>/^[1-9]$/.test(raw.metadata.solution[i]));
  assert.equal(icons.length,9);
  for(const i of icons){
    assert.equal(mapReward(puzzle,g),null);
    g.visible[i]=true;
    assert.equal(mapReward(puzzle,{...g,entryId:'lineage-of-logic'}),null);
    const hint=nextAdventureHint(puzzle,g,1);
    assert.equal(hint.step.method,'map_reward');
    assert.equal(hint.step.cell,i);
    const [update]=verifiedUpdates(puzzle,g,hint);
    assert.equal(update.value,raw.metadata.solution[i]);
    g.cells[i].value=update.value;
    assert.equal(mapReward(puzzle,g),null);
    g.cells[i].value=null;
    assert.deepEqual(mapReward(puzzle,g),hint);
    g.visible[i]=false;
  }
});

test('Hall books require both legends and the book itself, eyes use local heights',()=>{
  const g=fresh(),book=rules.find(r=>r.type==='map_book'&&r.inverted);
  const active=()=>typedConstraints(puzzle,g).some(r=>r.type==='map_book'&&r.inverted);
  g.visible[book.cells[book.column-1]]=true;
  g.visible[index([6,1])]=true;
  assert.equal(active(),false);
  g.visible[index([9,6])]=true;
  assert.equal(active(),true);
  g.visible[index([6,1])]=false;
  assert.equal(active(),false);
  assert.deepEqual(skylineCandidates([10,11,12,13],4,Array(4).fill([1,2,3,4])),[[1],[2],[3],[4]]);
});

test('books index a local row and coin quotas ignore covered digits',()=>{
  const grids=rules.filter(r=>r.type==='map_grid');
  const book=rules.find(r=>r.type==='map_book'&&!r.inverted);
  const coins=rules.find(r=>r.type==='map_coins');
  const g=fresh();
  const blank={...puzzle,cells:g.cells.map(()=>({})),hintConstraints:[...grids,book]};
  const symbol=book.cells[book.column-1],other=book.column===1?2:1;
  g.visible[index([6,1])]=true;
  g.visible[symbol]=g.visible[book.cells[other-1]]=true;
  g.cells[symbol].value=String(other);
  const step=nextAdventureHint(blank,g).step;
  assert.equal(step.method,'map_book');
  assert.equal(step.cell,book.cells[other-1]);
  assert.deepEqual(step.remaining,[book.column]);

  const progress=fresh();
  const a=coins.cells[0],b=coins.cells.find(i=>Math.abs(i%50-a%50)>9);
  const coinBoard={...blank,hintConstraints:[...grids,coins]};
  progress.visible[index([7,6])]=progress.visible[b]=true;
  progress.cells[a].value='1';
  assert.equal(nextAdventureHint(coinBoard,progress).status,'fog_stalled');
  progress.visible[a]=true;
  const hint=nextAdventureHint(coinBoard,progress).step;
  assert.equal(hint.method,'map_coins');
  assert.equal(hint.cell,b);
  assert.deepEqual(hint.removed,[1]);
});
