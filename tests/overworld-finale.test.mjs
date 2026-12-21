import test from 'node:test';
import assert from 'node:assert/strict';
import {throneLayouts,square} from '../src/hints/throne-layout.js';
import {normalizePenLines} from '../src/pen-lines.js';
import {regionWalk,regionView} from '../src/hints/chaos-marks.js';
import {throneHint} from '../src/hints/map-throne.js';
import {finaleHint} from '../src/hints/map-finale.js';
import {portalSupport} from '../src/hints/map-portal.js';
import {verifiedUpdates} from '../src/hints/verified.js';

function board(){
  const empty=()=>Array.from({length:2000},()=>({}));
  const p={cells:empty(),rows:40,cols:50,hintConstraints:[{type:'map_grid'}],
    key:'sxsm_SkepticalMario_672d181e5b757001e64d1b4bea95df39'};
  const g={cells:empty(),visible:Array(2000).fill(true)};
  return {p,g};
}
test('the throne guide needs the revealed hall and respects a different player layout',()=>{
  const {p,g}=board();
  for(const i of [194,284,546])p.cells[i].given='3';
  g.visible[235]=false;
  assert.equal(throneHint(p,g),undefined);
  g.visible[235]=true;
  g.cells[235].value='1';
  assert.equal(throneHint(p,g),undefined);
  g.cells[235].value=null;
  g.visible[501]=false;
  assert.equal(throneHint(p,g),undefined);
});
test('throne derives five common boxes and interleaves the remaining outlines with digits',()=>{
  const layouts=throneLayouts();
  assert.equal(layouts.length,10);
  assert.ok(layouts.every(l=>new Set(l.flatMap(square)).size===81));
  assert.equal(layouts[0].filter((top,i)=>layouts.every(l=>l[i]===top)).length,5);
  const {p,g}=board();
  for(const i of [194,284,546])p.cells[i].given='3';
  const first=throneHint(p,g);
  assert.deepEqual(first.group,square(390));
  assert.equal(first.mark.lines.length,12);
  assert.match(first.explanation,/交点/);
  const {a,b}=first.mark.lines[0];
  g.penLines=[{a:b,b:a,color:'#112233'}];
  assert.equal(throneHint(p,g).mark.lines.length,11);
  g.penLines=[];
  const boxes=new Set(),filled=new Set();
  let mixed=false;
  for(let n=0;n<90;n++){
    const h=throneHint(p,g);
    if(h.status==='region'){
      assert.ok(regionWalk(h).walks.every(w=>w.steps.length&&w.conclusion));
      assert.equal(regionView(h,4).target,h.group[4]);
      if(h.group[0]===241){
        // Either alternative now fails by propagation, without nested guesses.
        assert.equal(h.walks.length,2);
        for(const w of h.walks){
          assert.ok(w.steps.length<=15);
          assert.ok(!w.steps.some(e=>e.kind==='split'));
          assert.equal(w.steps.at(-1).kind,'conflict');
          assert.equal(w.steps.at(-1).cells.length,2);
          assert.ok(h.explanation.includes(w.steps.at(-1).text));
        }
        assert.match(h.explanation,/第 8 列.*R4C8.*R10C8.*填 4/);
        assert.match(h.explanation,/R4C9 起始的宫.*R4C10.*R5C10.*填 9/);
      }
      boxes.add(h.group[0]);
      const before=g.penLines;
      g.penLines=normalizePenLines([...before,...h.mark.lines],40,50);
      assert.equal(g.penLines.length,before.length+h.mark.lines.length);
      if(boxes.size===5)assert.equal(throneHint(p,g,0),undefined);
    }else{
      assert.equal(h.method,'map_throne');
      assert.equal(h.remaining.length,1);
      if(boxes.size<9)mixed=true;
      g.cells[h.cell].value=String(h.remaining[0]);
      filled.add(h.cell);
    }
  }
  assert.ok(mixed);
  assert.equal(boxes.size,9);
  assert.equal(filled.size,81);
  assert.deepEqual(filled,new Set([...boxes].flatMap(square)));
  assert.equal(throneHint(p,g),undefined);
});
test('the passage includes a literal zero and waits for the unlocked whisper',()=>{
  const {p,g}=board();
  g.cells[478].value='6';
  g.visible[201]=false;
  assert.notEqual(finaleHint(p,g,[])?.cell,431);
  g.visible[201]=true;
  const step=finaleHint(p,g,[]);
  assert.equal(step.cell,431);
  assert.equal(verifiedUpdates(p,g,{status:'step',step})[0].value,'0');
});
test('extra fog entries are confined to the original overworld',()=>{
  const {p,g}=board();
  g.visible[418]=false;
  const result={status:'step',step:{cell:418,removed:[],remaining:[4],placement:true,fogEntry:true}};
  assert.equal(verifiedUpdates(p,g,result).length,1);
  p.key='other';
  assert.deepEqual(verifiedUpdates(p,g,result),[]);
});
test('an exhausted portal search never claims a common value',()=>{
  assert.equal(portalSupport(Array(30).fill(0),0),null);
});
