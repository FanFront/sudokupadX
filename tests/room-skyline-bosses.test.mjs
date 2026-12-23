import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';

const full=Array.from({length:81},(_,i)=>i);
const classic={type:'classic_sudoku',cells:full};
const row=full.slice(0,9);
function game(rules=[]){
  const puzzle={rows:9,cols:9,cells:full.map(()=>({})),hintConstraints:[classic,...rules]};
  const progress={visible:full.map(()=>true),entryId:'boss-qs2zx7uynr',
    cells:full.map(()=>({center:[],corner:[]}))};
  return {puzzle,progress};
}
const read=path=>readFileSync(new URL('../public/puzzles/'+path,import.meta.url),'utf8');
for(const id of ['boss-qs2zx7uynr','boss-xu2ai5oymi']){
  test(id+' · all clues agree with original geometry and solution',()=>{
    const source=JSON.parse(LZString.decompressFromBase64(read(id+'.scl').trim().slice(3)));
    const solution=Array.from(source.metadata.solution,Number);
    const rules=JSON.parse(read('hint-constraints/'+id+'.json')).constraints;
    const {puzzle,progress}=game(rules.slice(1));
    assert.equal(typedConstraints(puzzle,progress).length,21);
    const seen=new Set();
    for(const rule of rules.slice(1)){
      const {cells,sourceKind,sourceIndex}=rule;
      const ref=sourceKind+sourceIndex;
      assert.ok(!seen.has(ref));seen.add(ref);
      const clue=source[sourceKind][sourceIndex];
      const ds=cells.map(i=>solution[i]);
      if(rule.type==='killer'){
        assert.deepEqual(cells,clue.cells.map(([r,c])=>r*9+c));
        assert.equal(rule.sum,clue.value);
        assert.equal(rule.sum,ds.reduce((a,b)=>a+b,0));
        assert.equal(new Set(ds).size,cells.length);
        assert.ok(clue.unique&&rule.unique);
      }else if(rule.type==='arrow'){
        const path=clue.wayPoints.map(([r,c])=>[Math.floor(r),Math.floor(c)]);
        const [r,c]=path[0];
        assert.ok(source.overlays.some(o=>o.center[0]===r+0.5&&o.center[1]===c+0.5));
        const ray=[r*9+c];
        let [y,x]=path[0];
        for(const [endY,endX] of path.slice(1)){
          while(y!==endY||x!==endX){
            y+=Math.sign(endY-y);x+=Math.sign(endX-x);ray.push(y*9+x);
          }
        }
        assert.deepEqual(cells,ray);
        assert.equal(ds[0],ds.slice(1).reduce((a,b)=>a+b,0));
      }else if(rule.type==='kropki'){
        assert.equal(rule.dot,'black');
        assert.deepEqual(clue.center,[0,1].map(axis=>cells.reduce((n,i)=>
          n+(axis?i%9:Math.floor(i/9))+0.5,0)/2));
        assert.equal(Math.max(...ds),2*Math.min(...ds));
      }else{
        const [r,c]=clue.center;
        assert.deepEqual(cells,full.filter(i=>Math.floor(i/9)===Math.floor(r)||i%9===Math.floor(c))
          .sort((a,b)=>(r>9||c>9)?b-a:a-b));
        if(rule.type==='numbered_room'){
          assert.equal(rule.clue,clue.text);
          assert.equal(ds[ds[0]-1],rule.clue);
        }else{
          assert.equal(rule.type,'skyscraper');
          assert.equal(rule.count,clue.text);
          assert.equal(ds.filter((d,i)=>d>Math.max(0,...ds.slice(0,i))).length,rule.count);
        }
      }
    }
    assert.equal(seen.size,20);
  });
}
test('room clue works from either direction and hides clues behind fog',()=>{
  for(const cells of [row,[...row].reverse(),row.map(i=>72-9*i)]){
    const {puzzle,progress}=game([{type:'numbered_room',cells,clue:5}]);
    progress.cells[cells[0]].value='4';
    const result=nextAdventureHint(puzzle,progress,2,cells[3]);
    assert.equal(result.step.method,'numbered_room');
    assert.equal(result.step.cell,cells[3]);
    assert.deepEqual(result.step.remaining,[5]);
    progress.visible[cells[6]]=false;
    assert.notEqual(nextAdventureHint(puzzle,progress,2,cells[3]).step?.method,'numbered_room');
  }
});
test('invalid room clues and wrapped rays are ignored',()=>{
  const {puzzle,progress}=game([{type:'numbered_room',cells:row,clue:0},
    {type:'numbered_room',cells:full.slice(1,10),clue:3}]);
  assert.deepEqual(typedConstraints(puzzle,progress),[classic]);
});
test('cleanup touches actual peers only and never promotes a handwritten singleton',()=>{
  const {puzzle,progress}=game();
  for(const i of [1,9,10,40,3,4])progress.cells[i]={corner:['3'],center:['2','3']};
  puzzle.cells[3].given='1';progress.cells[4].value='5';
  const primary=[{index:0,value:'3',center:[],corner:[]}];
  const result={status:'step',step:{cell:0,method:'hidden_single',removed:[2]}};
  const snapshot=structuredClone(progress);
  const batch=withPeerCleanup(puzzle,progress,result,primary);
  assert.deepEqual(batch.map(u=>u.index).sort((a,b)=>a-b),[0,1,9,10]);
  for(const u of batch.slice(1))assert.deepEqual(u,{index:u.index,center:['2'],corner:[]});
  assert.deepEqual(progress,snapshot);
  progress.visible[40]=false;
  assert.deepEqual(withPeerCleanup(puzzle,progress,result,primary),primary);
  progress.visible[40]=true;
  result.step.assumptionBased=true;
  assert.deepEqual(withPeerCleanup(puzzle,progress,result,primary),primary);
});

import {canPeerCleanup} from '../src/hints/peer-cleanup.js';
test('canPeerCleanup and withPeerCleanup support fog-free 4x4/9x9 generator boards',()=>{
  const puzzle={rows:4,cols:4,cells:Array.from({length:16},()=>({given:null})),hintRules:[]};
  const progress={visible:Array(16).fill(true),cells:Array.from({length:16},()=>({value:null,center:['2','3'],corner:[]}))};
  assert.equal(canPeerCleanup(puzzle,progress.visible,'created-1'),true);
  const primary=[{index:0,value:'3',center:[],corner:[]}];
  const result={status:'step',step:{cell:0,method:'hidden_single',removed:[2]}};
  const batch=withPeerCleanup(puzzle,progress,result,primary);
  assert.ok(batch.length>1);
  // Any fogged cell must strictly disable cleanup.
  progress.visible[15]=false;
  assert.equal(canPeerCleanup(puzzle,progress.visible,'created-1'),false);
  assert.deepEqual(withPeerCleanup(puzzle,progress,result,primary),primary);
});
