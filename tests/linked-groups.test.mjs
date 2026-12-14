import {test} from 'node:test';
import assert from 'node:assert/strict';
import {linkedGroups} from '../src/hints/linked-groups.js';
import {nextAdventureHint} from '../src/hints/adventure.js';

const cells=[0,1,2];
const dots=[[0,1],[1,2]].map(cells=>({type:'kropki',cells,dot:'white'}));
const rules=[...dots,{type:'killer',cells,sum:9,unique:true}];
const lists=cells.map(()=>[1,2,3,4,5,6,7,8,9]);
test('white dot chain in a 9 cage forces its middle digit',()=>{
  const [group]=linkedGroups(rules,[],lists);
  assert.equal(group.count,2);
  assert.deepEqual([...group.support.get(1)],[3]);
  assert.deepEqual([...group.support.get(0)].sort(),[2,4]);
});
test('repeated digits across houses are legal and unfinished groups are discarded',()=>{
  assert.ok(linkedGroups(dots,[],lists)[0].support.get(1).has(1));
  assert.ok(!linkedGroups(dots,[{cells}],lists)[0].support.get(1).has(1));
  assert.deepEqual(linkedGroups(dots,[{cells}],lists,30),[]);
  assert.deepEqual(linkedGroups(rules,[],[lists[0],null,lists[2]]),[]);
});
test('tier, fog and notes do not create unproved joint placements',()=>{
  const puzzle={rows:9,cols:9,cells:Array.from({length:81},()=>({})),
    hintConstraints:[{type:'classic_sudoku',cells:Array.from({length:81},(_,i)=>i)},...rules]};
  const progress={cells:puzzle.cells.map(()=>({center:[],corner:[]})),visible:Array(81).fill(true)};
  progress.cells[1].center=['7'];
  const step=nextAdventureHint(puzzle,progress,3,1).step;
  assert.equal(step.method,'linked_group');
  assert.deepEqual(step.remaining,[3]);
  assert.notEqual(nextAdventureHint(puzzle,progress,2,1).step?.method,'linked_group');
  progress.visible[2]=false;
  assert.notEqual(nextAdventureHint(puzzle,progress,4,1).step?.method,'linked_group');
});
