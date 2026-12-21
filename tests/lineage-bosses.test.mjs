import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readScl} from '../scripts/read-scl.mjs';
import {iceRoutes} from '../src/hints/iceRoutes.js';
import {galaxyLayouts} from '../src/hints/galaxyLayouts.js';
import {bindLineageGrid,lineageBoss} from '../src/hints/lineage-boss-id.js';
import {bossHint} from '../src/hints/lineage-bosses.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {verifiedUpdates} from '../src/hints/verified.js';

const read=file=>readFileSync(new URL('../public/puzzles/'+file,import.meta.url),'utf8');
function fixture(key){
  const entryId='boss-boss-'+key,input=read(entryId+'.scl');
  const {data}=readScl(input.trim());
  const puzzle={key:data.id,rows:9,cols:9,regions:data.re,
    cells:Array.from({length:81},()=>({})),hintConstraints:[]};
  if(['through-the-ringer','stalking-the-freezer'].includes(key))
    bindLineageGrid(entryId,input,puzzle);
  else puzzle.hintConstraints=JSON.parse(read('hint-constraints/'+entryId+'.json')).constraints;
  const progress={entryId,visible:Array(81).fill(true),cells:puzzle.cells.map(()=>({}))};
  return {input,puzzle,progress};
}
for(const key of ['through-the-ringer','stalking-the-freezer','a-nights-tale','bone-constrictor','saving-grace']){
  test(key+' requires an identified board, full visibility and a complete proof',()=>{
    const {puzzle:p,progress:g}=fixture(key);
    assert.equal(lineageBoss(p,g.entryId),key);
    assert.equal(lineageBoss({...p,key:'foreign'},g.entryId),undefined);
    assert.equal(lineageBoss({...p,hintConstraints:[]},g.entryId),undefined);
    const rules=typedConstraints(p,g);
    const limit=bossHint(key,p,g,rules,-1,0);
    assert.equal(limit.status,'search_limit');
    assert.deepEqual(verifiedUpdates(p,g,limit),[]);
    g.visible[80]=false;
    assert.equal(bossHint(key,p,g,rules,-1),undefined);
  });
}
test('a modified bundle cannot claim a reviewed grid',()=>{
  for(const key of ['through-the-ringer','stalking-the-freezer']){
    const {input,puzzle,progress}=fixture(key);
    puzzle.hintConstraints=[];
    bindLineageGrid(progress.entryId,input.trim()+'a',puzzle);
    assert.deepEqual(puzzle.hintConstraints,[]);
  }
});
test('contradictory player digits stop the hint without touching the board',()=>{
  const {puzzle:p,progress:g}=fixture('saving-grace');
  const {step}=nextAdventureHint(p,g,4);
  g.cells[step.cell].value=String(step.remaining[0]%9+1);
  const before=structuredClone(g),result=nextAdventureHint(p,g,4);
  assert.equal(result.status,'variant_conflict');
  assert.deepEqual(verifiedUpdates(p,g,result),[]);
  assert.deepEqual(g,before);
});
test('ice routes visit every dry cell once and turn only on dry cells',()=>{
  const {input}=fixture('stalking-the-freezer');
  const ice=new Set(readScl(input.trim()).data.o.map(({ct:[r,c]})=>9*Math.floor(r)+Math.floor(c)));
  assert.equal(iceRoutes.length,21);
  for(const {segments,marks} of iceRoutes){
    const path=segments.flat();
    for(let i=0;i<81;i++)if(!ice.has(i))assert.equal(path.filter(j=>j===i).length,1);
    for(const [k,i] of path.entries()){
      if(k)assert.equal(Math.abs(i%9-path[k-1]%9)+Math.abs(Math.floor(i/9)-Math.floor(path[k-1]/9)),1);
      if(ice.has(i))assert.equal(path[k-1]+path[k+1],2*i);
    }
    for(const order of marks){
      assert.equal(order.length,9);
      assert.ok(order.every((i,k)=>!ice.has(i)&&(!k||path.indexOf(i)>path.indexOf(order[k-1]))));
      for(const f of [i=>i%9,i=>Math.floor(i/9),i=>Math.floor(i/27)*3+Math.floor(i%9/3)])
        assert.equal(new Set(order.map(f)).size,9);
    }
  }
});
test('galaxy candidates cover each star once and preserve labelled symmetry',()=>{
  const {puzzle:p,input}=fixture('a-nights-tale');
  const stars=p.hintConstraints.find(r=>r.type==='star_count').cells;
  const labels=readScl(input.trim()).data.ca;
  assert.equal(galaxyLayouts.length,80);
  for(const groups of galaxyLayouts){
    assert.equal(new Set(groups.flat()).size,groups.flat().length);
    assert.ok(stars.every(i=>groups.flat().includes(i)));
    for(const {ce:[[r,c]]} of labels){
      const h=groups.find(g=>g.includes(9*r+c));
      assert.ok(h.every(i=>h.includes(h[0]+h.at(-1)-i)));
    }
  }
});
test('the five specialised bosses replay to completion at the default tier',()=>{
  for(const key of ['a-nights-tale','saving-grace','bone-constrictor','stalking-the-freezer','through-the-ringer']){
    const {input,puzzle:p,progress:g}=fixture(key);
    const answer=readScl(input.trim()).data.metadata.solution;
    let branches=0;
    for(let n=0;n<81;n++){
      const hint=nextAdventureHint(p,g,4);
      assert.equal(hint.step?.method,'lineage_boss',key+' step '+n);
      const edits=verifiedUpdates(p,g,hint);
      assert.equal(edits.length,1);
      const [{index,value}]=edits;
      assert.equal(value,answer[index]);
      assert.ok(hint.step.walks[0].steps.every(e=>e.cells.length&&e.text));
      for(const path of hint.step.walks.slice(1)){
        assert.equal(path.steps.at(-1).kind,'conflict');
        branches++;
      }
      g.cells[index].value=value;
    }
    assert.equal(nextAdventureHint(p,g,4).status,'filled');
    if(key==='saving-grace')assert.ok(branches>0);
  }
});
