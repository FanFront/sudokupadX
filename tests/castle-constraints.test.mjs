import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readScl} from '../scripts/read-scl.mjs';
import {castleRules,manifest} from '../scripts/build-castle-constraints.mjs';
import {typedConstraints} from '../src/hints/constraint-data.js';
import {starSupports} from '../src/hints/star-count.js';
import {blinkFilter,blinkCells} from '../src/hints/blink.js';
import {pairRules} from '../src/hints/constraint-propagation.js';
import {gridsAndHouses,nextAdventureHint} from '../src/hints/adventure.js';
import {canSearchVariant} from '../src/hints/variant-search.js';
const read=f=>readFileSync(new URL('../public/puzzles/'+f,import.meta.url),'utf8');
for(const id of Object.keys(castleRules)){
  test(id+' original clues agree with author digits and are recognized by the engine',()=>{
    const {data:p}=readScl(read(id+'.scl'));
    const file=JSON.parse(read('hint-constraints/'+id+'.json'));
    assert.deepEqual(file,manifest(id));
    const digits=Array.from(p.metadata.solution,Number);
    const [rows,cols]=file.sourceDimensions;
    assert.equal(digits.length,rows*cols);
    const puzzle={key:p.id,rows,cols,hintConstraints:file.constraints};
    const rules=typedConstraints(puzzle,{visible:Array(digits.length).fill(true)});
    assert.equal(rules.length,file.constraints.length);
    for(const {a,b,test,type} of pairRules(puzzle,rules))
      assert.ok(test(digits[a],digits[b]),type+' '+a+' '+b+' '+digits[a]+' '+digits[b]);
    for(const r of rules){
      const values=r.cells.map(i=>digits[i]);
      const sum=values.reduce((a,b)=>a+b,0);
      if(r.type==='mini_regions'){
        assert.deepEqual(r.groups,p.regions.map(g=>g.map(([y,x])=>y*cols+x)));
        for(const g of r.groups)assert.deepEqual(g.map(i=>digits[i]).sort(),g.length===3?[1,2,3]:[1,2,3,4]);
      }
      if(r.type==='star_count'){
        const stars=p.o.filter(o=>o.te==='☆'&&o.ct.every(x=>x>=0&&x<9));
        assert.equal(stars.length,45);
        assert.deepEqual(r.weights,r.cells.map(i=>stars.filter(o=>Math.floor(o.ct[0])*9+Math.floor(o.ct[1])===i).length));
        assert.ok(starSupports(r.weights,values.map(d=>[d])));
      }
      if(r.type==='blink')assert.ok(blinkFilter(r)(digits.map(d=>1<<(d-1))),JSON.stringify(r));
      if(r.type==='x_sums')assert.equal(values.slice(0,values[0]).reduce((a,b)=>a+b,0),r.sum);
      if(r.type==='zipline')for(let k=0;k<Math.floor(values.length/2);k++)
        assert.equal(values[k]+values.at(-1-k),values[Math.floor(values.length/2)]);
      if(r.type==='killer'||r.type==='little_killer')assert.equal(sum,r.sum,JSON.stringify(r));
      if(r.type==='killer'||r.type==='renban')assert.equal(new Set(values).size,values.length);
      if(r.type==='renban')assert.equal(Math.max(...values)-Math.min(...values),values.length-1);
      if(r.type==='arrow')assert.equal(sum,2*values[0],JSON.stringify(r));
    }
  });
}


test('blink accepts only the strict closest direction, rejects ties and a target on the origin',()=>{
  const cells=blinkCells(40),bit=16;
  for(const direction of ['left','right','up','down']){
    const filter=blinkFilter({cells,direction,digit:5});
    for(const x of [-4,-3,-2,-1,1,2,3,4])for(const y of [-4,-3,-2,-1,1,2,3,4]){
      const grid=Array(81).fill(511);
      grid[40+x]=grid[40+9*y]=bit;
      const horizontal=Math.abs(x)<Math.abs(y);
      const expected=horizontal?(x<0?'left':'right'):(y<0?'up':'down');
      assert.equal(Boolean(filter(grid)),Math.abs(x)!==Math.abs(y)&&expected===direction);
    }
    const grid=Array(81).fill(511);
    grid[40]=bit;
    assert.equal(filter(grid),null);
  }
});

test('blink needs an entire visible cross and a validated orientation',()=>{
  const blink={type:'blink',axis:'row',direction:'left',cells:blinkCells(40)};
  const p={rows:9,cols:9,hintConstraints:[blink]};
  const g={visible:Array(81).fill(true)};
  assert.equal(typedConstraints(p,g)[0].digit,5);
  g.visible[4]=false;
  assert.deepEqual(typedConstraints(p,g),[]);
  g.visible[4]=true;
  for(const bad of [{direction:'near'},{axis:'x'},{cells:blink.cells.slice(1)},{cells:blink.cells.toReversed()}]){
    p.hintConstraints=[{...blink,...bad}];
    assert.deepEqual(typedConstraints(p,g),[]);
  }
});

test('unknown jigsaw partitions never supply box or hidden area deductions',()=>{
  for(const id of ['boss-mtrhhm8g95','boss-boss-bone-constrictor']){
    const {data}=readScl(read(id+'.scl'));
    const p={rows:9,cols:9,rules:data.metadata.rules,regions:data.re??data.regions,
      hintConstraints:castleRules[id]};
    const {houses}=gridsAndHouses(p,typedConstraints(p,{visible:Array(81).fill(true)}));
    assert.equal(houses.length,18);
    assert.ok(houses.every(h=>['row','column'].includes(h.kind)));
  }
});

test('partial or unbound rules give safe local hints without opening full-board contradiction search',()=>{
  for(const id of ['boss-boss-saving-grace','boss-boss-a-nights-tale','boss-mtrhhm8g95',
    'boss-boss-bone-constrictor','super-linked-gidcd5jrz7','super-linked-bpij5pdi3x',
    'super-linked-64c4lkb5ss']){
    const {data}=readScl(read(id+'.scl'));
    const solution=Array.from(data.metadata.solution,Number);
    const p={rows:9,cols:9,rules:data.metadata.rules,regions:data.re??data.regions,
      cells:(data.cells??data.ce).flatMap(row=>Array.from({length:9},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
      hintConstraints:castleRules[id]};
    const g={visible:Array(81).fill(true),entryId:id,cells:p.cells.map(()=>({center:[],corner:[]}))};
    assert.equal(canSearchVariant(p,g.visible,id),false);
    // A single white dot with two blank endpoints permits every digit.
    if(id.includes('gidcd')||id.includes('bpij'))g.cells[30].value=String(solution[30]);
    const {step}=nextAdventureHint(p,g,4);
    assert.ok(step,id);
    if(solution[step.cell])assert.ok(step.remaining.includes(solution[step.cell]),id);
    assert.notEqual(step.method,'variant_contradiction');
  }
});

test('star counts respect indivisible groups, a filled quota and hidden stars',()=>{
  const rule=castleRules['boss-boss-a-nights-tale'].find(r=>r.type==='star_count');
  const all=Array.from({length:9},(_,i)=>i+1);
  const lists=rule.cells.map(()=>all);
  const first=starSupports(rule.weights,lists);
  assert.equal(first[0].has(1),false);
  assert.equal(first[0].has(2),false);
  assert.ok(first[0].has(3));
  lists[0]=[3];
  const fixed=starSupports(rule.weights,lists);
  assert.ok(fixed.slice(1).every(set=>!set.has(3)));
  lists[1]=[3];
  assert.equal(starSupports(rule.weights,lists),null);
  const puzzle={rows:9,cols:9,hintConstraints:[rule]};
  const visible=Array(81).fill(true);
  visible[rule.cells[0]]=false;
  assert.deepEqual(typedConstraints(puzzle,{visible}),[]);
  visible.fill(true);
  puzzle.hintConstraints=[{...rule,weights:rule.weights.map(()=>1)}];
  assert.deepEqual(typedConstraints(puzzle,{visible}),[]);
});

for(const id of ['boss-84lyno986x','boss-mtrhhm8g95']){
  test(id+' uses certified geometry only on a fully revealed original board',()=>{
    const {data}=readScl(read(id+'.scl'));
    const puzzle={key:data.id,rows:9,cols:9,hintConstraints:castleRules[id],
      cells:data.cells.flat().map(c=>({given:c.value??null}))};
    const g={entryId:id,visible:Array(81).fill(true),cells:puzzle.cells.map(()=>({center:[],corner:[]}))};
    const rules=typedConstraints(puzzle,g);
    const layout=rules.find(r=>['cave','chaos'].includes(r.type));
    assert.ok(layout);
    assert.equal(canSearchVariant(puzzle,g.visible,id),true);
    const answer=Array.from(data.metadata.solution,Number);
    if(layout.type==='cave'){
      assert.equal(layout.counts.length,25);
      for(const {cell,digit} of layout.counts)assert.equal(digit,answer[cell]);
      const hint=nextAdventureHint(puzzle,g);
      assert.equal(hint.step.method,'cave');
      assert.equal(hint.step.remaining[0],answer[hint.step.cell]);
      g.cells[0].value='4';
      assert.equal(nextAdventureHint(puzzle,g).status,'variant_conflict');
    }else{
      assert.equal(layout.groups,undefined);
      assert.equal(gridsAndHouses(puzzle,rules).houses.length,18);
      const before=structuredClone(g);
      const {status,proof,step}=nextAdventureHint(puzzle,g);
      assert.equal(status,'chaos_proof');
      assert.equal(step,null);
      assert.deepEqual(g,before);
      assert.deepEqual(proof.frames[0].groups,[]);
      assert.ok(proof.frames[0].text.includes('R8C1'));
      assert.ok(proof.frames[1].text.includes('R8C8'));
      assert.ok(proof.frames.some(f=>f.title==='排除一种拼法'));
      assert.ok(proof.frames.some(f=>f.title==='用数字筛选宫形'));
      for(const [k,frame] of proof.frames.entries()){
        assert.equal(new Set(frame.groups.flat()).size,frame.groups.length*9);
        if(k)assert.deepEqual(frame.groups.slice(0,proof.frames[k-1].groups.length),proof.frames[k-1].groups);
      }
      assert.deepEqual(proof.frames.at(-1).groups,proof.groups);
      g.chaosGroups=proof.groups;
      for(const group of proof.groups)
        assert.equal(group.map(i=>answer[i]).sort().join(''),'123456789');
      // The entire top row is also one region. Store that house once.
      assert.equal(gridsAndHouses(puzzle,typedConstraints(puzzle,g)).houses.length,26);
      assert.equal(nextAdventureHint(puzzle,g).status,'step');
    }
    for(const changed of [{...puzzle,key:'other'},structuredClone(puzzle)]){
      if(changed.key===puzzle.key){
        const bad=changed.hintConstraints[1];
        if(bad.type==='cave')bad.lamps[0]=0;
        else [bad.groups[0][0],bad.groups[8][0]]=[bad.groups[8][0],bad.groups[0][0]];
      }
      assert.equal(canSearchVariant(changed,g.visible,id),false);
    }
    g.visible[55]=false;
    assert.ok(!typedConstraints(puzzle,g).some(r=>r.type===layout.type));
    assert.equal(canSearchVariant(puzzle,g.visible,id),false);
  });
}
