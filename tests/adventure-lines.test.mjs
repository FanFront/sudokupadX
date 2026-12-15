import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readScl} from '../scripts/read-scl.mjs';
import {castleRules} from '../scripts/build-castle-constraints.mjs';
import {adventureLine,missilePath} from '../src/hints/adventure-lines.js';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {canSearchVariant} from '../src/hints/variant-search.js';
const read=id=>readScl(readFileSync(new URL('../public/puzzles/'+id+'.scl',import.meta.url),'utf8')).data;
const dragon='super-linked-dxr2zdfldv',kitchen='boss-boss-hot-cuisine',grace='boss-boss-saving-grace';
const bit=d=>1<<(d-1);
const solved=p=>[...p.metadata.solution].map(Number);
const range=Array.from({length:9},(_,i)=>i);

test('all missile lengths come from the actual arrow circles and reflected paths',()=>{
  const source=read(dragon),digits=solved(source);
  const pos=([y,x])=>Math.floor(y)*9+Math.floor(x);
  const rules=castleRules[dragon].filter(r=>r.type==='missile');
  assert.equal(rules.length,6);
  for(const [k,r] of rules.entries()){
    assert.deepEqual(r.walls,source.underlays.map(x=>pos(x.center)));
    const points=source.arrows[k].wayPoints;
    assert.equal(r.cells[0],pos(source.overlays[k].center));
    assert.equal(r.cells[1],pos(points.at(-1)));
    assert.deepEqual([r.dr,r.dc],points.at(-1).map((v,i)=>Math.sign(v-points.at(-2)[i])));
    const n=digits[r.cells[0]],values=r.cells.slice(1,n+1).map(i=>digits[i]);
    assert.equal(new Set(values).size,n);
    assert.equal(Math.max(...values)-Math.min(...values),n-1);
    assert.ok(adventureLine(r).allowed(digits.map(bit)));
  }
});

test('reflect within the current cell, stop at head-on walls, corners or repeats',()=>{
  assert.deepEqual(missilePath(0,-1,-1,[]),[0]);
  assert.deepEqual(missilePath(0,0,1,[2]),[0,1]);
  assert.deepEqual(missilePath(0,1,1,[10]),[0]);
  assert.deepEqual(missilePath(1,-1,1,[]).slice(0,3),[1,11,21]);
  assert.deepEqual(missilePath(10,1,1,[19]).slice(0,2),[10,2]);
  assert.deepEqual(missilePath(40,1,1,[41,49]),[40]);
});

test('a shorter feasible missile never constrains cells beyond its tip length',()=>{
  const filter=adventureLine({type:'missile',cells:[0,1,2,3]});
  const board=[bit(2)|bit(3),bit(1),bit(2),bit(7)|bit(3)];
  assert.deepEqual(filter.allowed(board),board);
  board[3]=bit(7);
  assert.equal(filter.allowed(board)[0],bit(2));
  board[0]=bit(3);
  assert.equal(filter.allowed(board),null);
});

test('heated arrows add one to each term and the head, but never change the placed digit',()=>{
  const filter=adventureLine({type:'hot_arrow',cells:[0,1,2]});
  assert.deepEqual(filter.allowed([511,bit(4),bit(2)]),[bit(7),bit(4),bit(2)]);
  assert.equal(filter.allowed([bit(6),bit(4),bit(2)]),null);
  assert.equal(filter.allowed([511,bit(6),bit(3)]),null);
  const source=read(kitchen),digits=solved(source);
  assert.equal(new Set(source.o.filter(x=>x.te==='٨').map(x=>x.ct.map(Math.floor).join(','))).size,81);
  for(const r of castleRules[kitchen].slice(1)){
    const v=r.cells.map(i=>digits[i]);
    if(r.type==='hot_arrow')assert.equal(v[0]+1,v[1]+v[2]+2);
    else{
      const [a,b]=[v.indexOf(1),v.indexOf(9)].sort((x,y)=>x-y);
      assert.equal(v.slice(a+1,b).reduce((s,d)=>s+d+1,0),r.sum);
    }
    assert.ok(adventureLine(r).allowed(digits.map(bit)));
  }
});

test('sandwich support equals independent permutation enumeration, including adjacent ingredients',()=>{
  const fixed=[4,1,2,5,9,3,6,7,8];
  for(const [type,sum] of [['hot_sandwich',0],['hot_sandwich',9],['recipe_sum',7]]){
    const masks=fixed.map((d,i)=>i<6?511:bit(d)),keep=range.map(()=>0);
    function visit(prefix,rest){
      if(rest.length){for(const d of rest)visit([...prefix,d],rest.filter(x=>x!==d));return;}
      const row=[...prefix,...fixed.slice(6)];
      for(let i=0;i<8;i++)for(let j=i+1;j<9;j++){
        if(type==='hot_sandwich'&&row[i]*row[j]!==9)continue;
        if(row.slice(i+1,j).reduce((s,d)=>s+d+Number(type==='hot_sandwich'),0)===sum)
          row.forEach((d,k)=>keep[k]|=bit(d));
      }
    }
    visit([],fixed.slice(0,6));
    assert.deepEqual(adventureLine({type,cells:range,sum}).allowed(masks),keep);
  }
});

test('unknown recipes retain all legitimate interiors without unlocking contradiction search',()=>{
  const rules=castleRules[grace],board=solved(read(grace)).map(bit);
  const recipes=rules.filter(r=>r.type==='recipe_sum');
  assert.equal(recipes.length,7);
  for(const rule of recipes)assert.ok(adventureLine(rule).allowed(board));
  assert.equal(canSearchVariant({rows:9,cols:9,hintConstraints:rules},Array(81).fill(true),grace),false);
});

test('malformed routes, hidden obstacles and incomplete houses cannot drive a deduction',()=>{
  const missile=castleRules[dragon].find(r=>r.type==='missile');
  const parse=(r,hidden=-1)=>typedConstraints({rows:9,cols:9,hintConstraints:[r]},
    {visible:Array.from({length:81},(_,i)=>i!==hidden)});
  assert.equal(parse(missile).length,1);
  assert.deepEqual(parse(missile,missile.walls[0]),[]);
  assert.deepEqual(parse({...missile,cells:missile.cells.slice(0,-1)}),[]);
  assert.deepEqual(parse({...missile,dr:0,dc:0}),[]);
  assert.deepEqual(parse({type:'hot_sandwich',cells:range,sum:0},3),[]);
  assert.deepEqual(parse({type:'hot_sandwich',cells:range.map(i=>i+1),sum:0}),[]);
});

test('a three-cell dead end and a two-cell nonrepeating shaft force a circle of 3',async()=>{
  const {nextAdventureHint}=await import('../src/hints/adventure.js');
  const puzzle={rows:9,cols:9,cells:range.flatMap(()=>range.map(()=>({}))),
    hintConstraints:castleRules[dragon]};
  const progress={entryId:dragon,visible:Array(81).fill(true),cells:puzzle.cells.map(()=>({center:[],corner:[]}))};
  const {step}=nextAdventureHint(puzzle,progress,4,74);
  assert.equal(step.cell,74);
  assert.deepEqual(step.remaining,[3]);
  assert.match(step.reason,/1＋2＝3.*最多走 3 格/);
  assert.ok(step.sources.includes(75));
});
