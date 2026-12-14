import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {snakePaths,tenSupport} from '../src/hints/path-support.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {typedConstraints} from '../src/hints/constraint-data.js';

const read=path=>readFileSync(new URL('../public/puzzles/'+path,import.meta.url),'utf8');
const bit=d=>1<<(d-1);
const at=([r,c])=>9*Math.floor(r)+Math.floor(c);
function load(id){
  const raw=JSON.parse(LZString.decompressFromBase64(read(id+'.scl').trim().slice(3)));
  const puzzle={rows:9,cols:9,cells:raw.cells.flat().map(c=>({given:c.value??null})),
    regions:raw.regions,cages:raw.cages,rules:raw.metadata.rules,
    hintConstraints:JSON.parse(read('hint-constraints/'+id+'.json')).constraints};
  const progress={entryId:id,visible:Array(81).fill(true),
    cells:puzzle.cells.map(()=>({center:[],corner:[]}))};
  const rules=typedConstraints(puzzle,progress);
  assert.equal(rules.length,puzzle.hintConstraints.length);
  return {raw,puzzle,progress,rules,solution:[...raw.metadata.solution].map(Number)};
}
function lineCells(line){
  const [first,...rest]=line.wayPoints;
  let [r,c]=first.map(Math.floor);
  const cells=[at(first)];
  for(const point of rest){
    const [y,x]=point.map(Math.floor);
    while(y!==r||x!==c){
      r+=Math.sign(y-r);c+=Math.sign(x-c);
      cells.push(at([r,c]));
    }
  }
  return cells;
}
test('shared tens use exact eighths and never split a digit over a boundary',()=>{
  const masks=[bit(4),bit(1),bit(8)|bit(9),bit(2),bit(8)];
  const keep=tenSupport([0,1,2,3,4],[8,2,1,1,1],masks);
  assert.equal(keep[2],bit(9));
  assert.equal(tenSupport([0,1,2],[1,1,1],[bit(8),bit(4),bit(8)]),null);
  const {raw,rules,solution}=load('boss-vmp8mhugbr');
  const lines=raw.lines.map(lineCells);
  assert.equal(lines.length,11);
  assert.equal(lines.filter(line=>line.includes(40)).length,8);
  for(const [k,cells] of lines.entries()){
    const rule=rules[k+1];
    assert.deepEqual(rule.cells,cells);
    assert.deepEqual(rule.divisors,cells.map(i=>lines.filter(line=>line.includes(i)).length));
    let total=0;
    for(const [j,i] of cells.entries()){
      total+=solution[i]/rule.divisors[j];
      assert.ok(total<=10);
      if(total===10)total=0;
    }
    assert.equal(total,0);
  }
});
test('snake may turn but cannot loop back into contact, and limits discard unfinished paths',()=>{
  const rule={kind:'odd',cells:[0,10,1],books:[],blocked:[]};
  const board=new Uint16Array(81).fill(bit(2));
  for(const i of [0,1,10,9])board[i]=511;
  assert.deepEqual(snakePaths(rule,board),[[0,1,10]]);
  assert.deepEqual(snakePaths({...rule,cells:[0,9,1,10]},board),[]);
  assert.equal(snakePaths(rule,board,1),undefined);
});
for(const id of ['boss-ofvhfxebg3','super-linked-u6cj0y3fzy']){
  test(id+' · published clues, route and non-spoiling preview agree',()=>{
    const {raw,progress,rules,puzzle,solution}=load(id);
    const snake=rules.find(r=>r.type==='snake');
    const markers=raw.underlays.map(o=>at(o.center));
    if(snake.kind==='high'){
      assert.deepEqual(snake.cells,[markers[9],markers[8],...markers.slice(0,8)]);
      assert.deepEqual(rules.filter(r=>r.type==='whisper').map(r=>r.cells),raw.lines.map(lineCells));
      for(const line of raw.lines.map(lineCells))
        assert.ok(line.every((i,k)=>!k||Math.abs(solution[i]-solution[line[k-1]])>=5));
    }else{
      assert.deepEqual(snake.cells,markers.slice(1,3));
      assert.deepEqual(snake.books,raw.overlays.map(o=>at(o.center)));
      assert.deepEqual(snake.blocked,raw.cages.flatMap(c=>c.cells.map(at)));
      assert.deepEqual(rules.find(r=>r.type==='odd').cells,markers.slice(1));
      for(const cage of raw.cages)
        assert.equal(cage.cells.reduce((sum,pos)=>sum+solution[at(pos)],0),cage.value);
      for(const i of snake.books)assert.equal(solution[i-i%9+solution[i]-1],i%9+1);
    }
    const paths=snakePaths(snake,solution.map(bit));
    assert.equal(paths.length,1);
    const [path]=paths;
    for(const i of snake.books)if(solution[i]===i%9+1)assert.ok(path.includes(i));
    for(const [k,i] of path.entries()){
      if(k)assert.ok([1,9].includes(Math.abs(i-path[k-1])));
      for(const j of path.slice(0,Math.max(0,k-2)))
        assert.ok(Math.abs(i%9-j%9)>1||Math.abs(Math.floor(i/9)-Math.floor(j/9))>1);
    }
    progress.pathPreview=true;
    const result=nextAdventureHint(puzzle,progress);
    assert.equal(result.status,'path_preview');
    assert.equal(result.step,null);
    assert.ok(result.summary.required.every(i=>path.includes(i)));
    assert.ok(result.summary.excluded.every(i=>!path.includes(i)));
    assert.ok(snake.cells.every(i=>result.summary.required.includes(i)));
    progress.cells[0].center=['2'];
    assert.deepEqual(nextAdventureHint(puzzle,progress),result);
    progress.visible[20]=false;
    assert.equal(nextAdventureHint(puzzle,progress).summary,undefined);
  });
}
