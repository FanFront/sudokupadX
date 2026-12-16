import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {visibleRedPairs} from '../src/hints/map-zipline.js';
import {crossingHint} from '../src/hints/map-crossings.js';
import {finaleHint} from '../src/hints/map-finale.js';
import {mapWhispers} from '../src/hints/map-whispers.js';
import {mapDotHint} from '../src/hints/map-dots.js';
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

test('overworld reaches the factory reward using only unlocked clues and visible digits',()=>{
  const g=fresh();
  for(const p of raw.foglight)g.visible[index(p)]=true;
  const exits=[],history=[],rewards=[],methods=new Set();
  for(let k=0;k<360&&!g.cells[1126].value;k++){
    g.proven=currentDomains(history,g.visible);
    const hint=nextAdventureHint(puzzle,g);
    assert.equal(hint.status,'step');
    const {cell,sources,fogEntry,method}=hint.step;
    methods.add(method);
    if(method==='map_reward')rewards.push(cell);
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
  assert.ok(methods.has('map_whispers')&&methods.has('factory_chain'));
  assert.deepEqual(rewards,[1309,1126]);
  assert.ok(g.visible[index([4,6])],'factory reward must unlock black dots');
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

test('paired whispers discard incomplete searches and never use a fully hidden edge',()=>{
  const g=fresh(),state={values:[],candidates:[]};
  const edges=[[1616,1665],[1615,1666]].map(cells=>({type:'whisper',cells}));
  const houses=[[1615,1616],[1665,1666],[1615,1665],[1616,1666]].map(cells=>({cells}));
  for(const [i,ds] of [[1615,[1,3,6]],[1616,[1,7]],[1665,[1,6]],[1666,[1,2,3,5,7,8]]]){
    state.candidates[i]=ds;
    g.visible[i]=i!==1666;
  }
  const hint=budget=>mapWhispers(edges,houses,g,state,50,budget);
  assert.equal(hint(1),null);
  assert.equal(hint().cell,1615);
  assert.deepEqual(hint().remaining,[3]);
  assert.ok(!hint().sources.includes(1666));
  g.visible[1615]=false;
  assert.equal(hint(),null);
});

test('black dot excludes a pair only when its shared witness is visible',()=>{
  const g=fresh(),state={values:[],candidates:[]};
  const dot=rules.find(r=>r.type==='kropki'&&r.cells[0]===1104);
  const group={cells:[1101,1104,1105]};
  for(const [i,ds] of [[1101,[2,4]],[1104,[4,6]],[1105,[2,3]]]){
    state.candidates[i]=ds;
    g.visible[i]=true;
  }
  const hint=()=>mapDotHint([dot],[group],g,state,50);
  assert.deepEqual(hint().remaining,[6]);
  assert.match(hint().reason,/R23C2/);
  g.visible[1101]=false;
  assert.equal(hint(),null);
});

test('only an unlocked dot with a visible endpoint can open the battlements',()=>{
  const g=fresh(),state={values:[],candidates:[],peers:[]};
  g.visible[1005]=true;
  state.candidates[1005]=[2,5,7,8,9];
  state.candidates[955]=[4,5,6,7,8,9];
  state.peers[955]=[{source:1055,digit:1}];
  g.visible[1055]=true;
  const hint=()=>mapDotHint(typedConstraints(puzzle,g),[],g,state,50);
  assert.equal(hint(),null);
  g.visible[index([4,6])]=true;
  assert.equal(hint().cell,955);
  assert.equal(hint().fogEntry,true);
  assert.deepEqual(hint().remaining,[4]);
  g.visible[1005]=false;
  assert.equal(hint(),null);
});

test('a visible eye bounds its first square without revealing or reading the rest of the row',()=>{
  const g=fresh();
  const eye=rules.find(r=>r.type==='map_eye'&&r.cells[0]===953);
  const [clue,first,...covered]=eye.cells;
  g.visible[clue]=g.visible[first]=g.visible[index([5,1])]=true;
  g.proven[first]=[3,5,8,9];
  const hint=nextAdventureHint(puzzle,g);
  assert.equal(hint.step.method,'map_eye');
  assert.equal(hint.step.cell,first);
  assert.deepEqual(hint.step.remaining,[3]);
  assert.deepEqual(hint.step.sources,[clue]);
  for(const i of covered)g.cells[i].value='9';
  assert.deepEqual(nextAdventureHint(puzzle,g),hint);
  g.visible[clue]=false;
  assert.ok(!typedConstraints(puzzle,g).some(r=>r.type==='map_eye'));
});

const castle={...puzzle,lines:raw.lines,overlays:raw.overlays,underlays:raw.underlays};
test('unlocking red lines cannot pair distant rooms through fog or identify a hidden turn',()=>{
  const g=fresh();
  for(const i of [351,1149,1098,1198,1048,1248,998,1298,947,1347,896,1396,895,1395,
    894,1394,893,1393,1529,1621,880,928,921])g.visible[i]=true;
  g.cells[1149].value='8';
  g.cells[1529].value='6';
  g.cells[1621].value='2';
  const prefix=visibleRedPairs(castle,g);
  assert.equal(prefix.length,8);
  assert.deepEqual(prefix.at(-1),[893,1393]);
  assert.ok(![879,870].includes(crossingHint(castle,g,[])?.cell));
  // Replacing the route behind the gap cannot affect the exposed pairs.
  const truncated={...castle,lines:castle.lines.filter(l=>l.wayPoints.some(([r,c])=>
    g.visible[Math.floor(r)*50+Math.floor(c)]))};
  assert.deepEqual(visibleRedPairs(truncated,g),prefix);
  for(const i of [206,201,889,890,891,1389,1390,1391])g.visible[i]=true;
  assert.notEqual(finaleHint(castle,g,[])?.cell,890);
  g.visible[351]=false;
  assert.deepEqual(visibleRedPairs(castle,g),[]);
  g.visible[351]=true;g.visible[1149]=false;
  assert.deepEqual(visibleRedPairs(castle,g),[]);
});

test('red line can enter only the adjacent fog square and needs evidence on both sides to continue',()=>{
  const g=fresh();
  g.visible.fill(true);
  g.visible[977]=false;
  g.cells[1149].value='8';
  assert.deepEqual(visibleRedPairs(castle,g).at(-1),[977,1477]);
  g.cells[977].value='3';
  assert.deepEqual(visibleRedPairs(castle,g).at(-1),[977,1477]);
  g.cells[977].value='8';
  assert.deepEqual(visibleRedPairs(castle,g).at(-1),[870,1621]);
  g.visible[976]=false;
  assert.deepEqual(visibleRedPairs(castle,g).at(-1),[977,1477]);
  g.visible[977]=true;g.visible[976]=true;g.visible[928]=false;
  assert.equal(visibleRedPairs(castle,g).some(pair=>pair.includes(870)),false);
});

test('a visible blue start does not identify a distant covered end',()=>{
  const g=fresh();
  g.visible[256]=g.visible[1428]=true;
  g.cells[1428].value='6';
  assert.equal(crossingHint(castle,g,[]),undefined);
  g.visible[1529]=true;
  assert.equal(crossingHint(castle,g,[]),undefined);
  g.visible[1429]=g.visible[1479]=true;
  assert.equal(crossingHint(castle,g,[]).cell,1529);
});
