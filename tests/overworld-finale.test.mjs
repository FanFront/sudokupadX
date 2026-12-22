import {describeHint} from '../src/hints/format.js';
import {guideView} from '../src/hints/guide.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {throneDomains,throneCandidates,blockedUpper,throneLayouts,square} from '../src/hints/throne-layout.js';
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
test('early throne outlines pause for contradictory entries and resume after undo',()=>{
  const {p,g}=board();
  for(const i of [194,284,546])p.cells[i].given='3';
  const first=throneHint(p,g);
  for(const [i,correct] of [[538,2],[586,1],[337,3],[539,1],[394,6]]){
    for(let d=1;d<=9;d++){
      g.cells[i].value=String(d);
      const hint=throneHint(p,g,1);
      if(d===correct)assert.deepEqual(hint,first);
      else assert.equal(hint,undefined,'unexpected outline for '+i+'='+d);
    }
    delete g.cells[i].value;
    assert.deepEqual(throneHint(p,g),first);
  }
  g.cells[235].value='1';
  assert.equal(throneHint(p,g),undefined);
});
test('local geometry keeps the ten original offsets and checks both owners of R2C7',()=>{
  const domains=throneDomains();
  assert.deepEqual(domains.map(d=>d.length),[2,2,3,1,1,1,1,2,1]);
  const offsets=throneLayouts().map(t=>[t[0],t[1],t[2],t[7]]);
  const upper=[[285,238,241],[285,238,242],[285,238,243],[286,239,242],[286,239,243]];
  assert.deepEqual(offsets,upper.flatMap(t=>[589,639].map(b=>[...t,b])));
  const candidates=throneCandidates();
  const values={},active=()=>candidates.filter(t=>!blockedUpper(t,i=>values[i])).map(t=>t.slice(0,3));
  assert.deepEqual(active(),[upper[0],upper[1],upper[3],upper[4]]);
  Object.assign(values,{439:'8',490:'8',591:'8'});
  assert.deepEqual(active(),upper.slice(0,2));
  Object.assign(values,{387:'1',386:'2',493:'3',594:'3',692:'4'});
  assert.deepEqual(active(),[upper[0]]);
  delete values[692];
  assert.deepEqual(active(),upper.slice(0,2));
  delete values[591];
  assert.equal(active().length,4);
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
  let mixed=false,shortMoves=0;
  for(let n=0;n<90;n++){
    const h=throneHint(p,g,1);
    if(n<5){
      const pages=h.walks[0].steps;
      assert.equal(new Set(pages.map(e=>e.cells.join())).size,pages.length);
      for(const page of pages)for(const [,r,c] of page.text.matchAll(/R(\d+)C(\d+)/g)){
        assert.ok(page.cells.includes(235+(r-1)*50+(c-1)),page.text);
      }
    }
    if(n>=5){
      assert.equal(h.walks.length,1);
      const [walk]=h.walks;
      assert.ok(walk.steps.length<=(n>32?5:6));
      if(n>32&&walk.steps.length===1)shortMoves++;
      assert.ok(walk.steps.every(e=>e.kind==='deduction'&&!e.batch&&e.cells.length));
      assert.doesNotMatch(h.reason??h.explanation,/布局|逐格|分支/);
    }
    if(n===33){
      // No pencil notes, even contradictory ones, should change the ranking.
      const noted=structuredClone(g);
      noted.cells[h.cell].center=['8','9'];
      assert.deepEqual(throneHint(p,noted),h);
    }
    if(n===43){
      assert.deepEqual([h.cell,...h.remaining],[394,6]);
      assert.match(h.walks[0].steps[3].text,/8 和 9/);
      const advanced=structuredClone(g);
      advanced.cells[394].value='6';
      advanced.cells[343].value='8';
      const next=throneHint(p,advanced);
      assert.ok(next.cell!==394&&next.cell!==343);
      assert.ok(next.walks[0].steps.every(e=>!e.batch));
      assert.deepEqual(throneHint(p,g),h);
    }
    if(n===77){
      assert.equal(h.walks[0].label,'锁定位置');
      assert.deepEqual([h.cell,...h.remaining],[242,9]);
    }
    if(n===5){
      assert.deepEqual(h.group,square(589));
      assert.deepEqual(throneHint(p,g,0).group,h.group);
      assert.match(h.explanation,/最多差 4/);
      assert.deepEqual(h.walks[0].steps[4].cells,[538,589,640]);
    }
    if(n===6){
      assert.deepEqual([h.cell,...h.remaining],[689,6]);
      const data=describeHint({status:'step',step:h},50,g.cells);
      assert.match(guideView(data,h.method,50,1).description,/王座厅内第 10 行/);
      assert.match(guideView(data,h.method,50,3).description,/厅内 R10C5/);
      assert.match(data.description,/^厅内 R10C5/);
      assert.doesNotMatch(data.description,/R14C40|参考格|由此确定/);
    }
    if(n===18||n===24){
      assert.equal(h.cell,n===18?539:586);
      assert.match(h.walks[0].steps[3].text,/黑点只能配 3 和 6/);
      assert.match(h.walks[0].steps.at(-1).text,/R10C8 需要 2 或 4/);
      assert.deepEqual(h.remaining,[1]);
    }
    if(n===20){
      assert.equal(h.cell,337);
      assert.match(h.walks[0].steps[2].text,/第六列的 2/);
      assert.deepEqual(h.remaining,[3]);
    }
    if(n===16)assert.match(h.explanation,/第 5、6、7 列都已有 8/);
    if(h.status==='region'){
      assert.ok(regionWalk(h).walks.every(w=>w.steps.length&&w.conclusion));
      assert.equal(regionView(h,4).target,h.group[4]);
      if(h.group[0]===241){
        assert.equal(n,32);
        const [walk]=h.walks;
        assert.deepEqual(walk.steps[0].cells,[291,292,343,394,444]);
        assert.match(walk.steps[0].text,/同列重复/);
        assert.match(walk.steps[3].text,/R4C8 只剩 3/);
        assert.match(walk.steps[4].text,/第 8 列/);
        assert.equal(g.cells[692].value,'4');
        assert.equal(g.cells[387].value,'1');
      }
      boxes.add(h.group[0]);
      const before=g.penLines;
      g.penLines=normalizePenLines([...before,...h.mark.lines],40,50);
      assert.equal(g.penLines.length,before.length+h.mark.lines.length);
      if(boxes.size===6)assert.equal(throneHint(p,g,0),undefined);
    }else{
      assert.equal(h.method,'map_throne');
      assert.equal(h.remaining.length,1);
      if(boxes.size<9)mixed=true;
      g.cells[h.cell].value=String(h.remaining[0]);
      filled.add(h.cell);
    }
  }
  assert.ok(mixed);
  assert.ok(shortMoves>=52);
  assert.equal(boxes.size,9);
  assert.equal(filled.size,81);
  assert.deepEqual(filled,new Set([...boxes].flatMap(square)));
  assert.equal(throneHint(p,g),undefined);
});
test('the tenth column has only one visible height sequence after the red line',()=>{
  const visible=new Set();
  for(const first of [6,7])for(let second=1;second<=9;second++)
    for(let third=1;third<=9;third++)for(const last of [2,9]){
      const column=[first,second,third,3,1,last];
      if(new Set(column).size!==6||second===8||third===8||third===9)continue;
      const heights=column.filter((v,i)=>column.slice(0,i).every(x=>x<v));
      if(heights.length===3)visible.add(heights.join());
    }
  assert.deepEqual([...visible],['6,7,9']);
});
test('the lower red lines rule out R8C2=4 using only the local witnesses',()=>{
  const digits=[1,2,3,4,5,6,7,8,9];
  // R8C2=4 fixes R10C4=2 and puts the 4 of the shaft in R10C6.
  const pairs=[];
  for(const a of digits)for(const b of digits){
    if(a===3||[1,4,8,9].some(d=>d===a||d===b))continue;
    if(a===2*b||b===2*a)pairs.push([a,b]);
  }
  assert.deepEqual(pairs,[[6,3]]);
  const totals=digits.filter(d=>d>3&&![4,6,8,9].includes(d));
  assert.deepEqual(totals,[5,7]);
  assert.deepEqual(totals.filter(d=>![2,4].includes(d-3)),[]);
  // Once R8C2=1, the same line instead has a unique completion.
  assert.deepEqual(digits.filter(d=>d>3&&![5,6,8,9].includes(d)&&d-3!==1),[7]);
});
test('the seventh row and whisper bound the turn without any top boxes',()=>{
  const turns=new Set();
  for(let book=3;book<=9;book++)for(let above=1;above<=9;above++)
    for(let mid=2;mid<9;mid++)for(let left=mid+1;left<=9;left++){
      if(Math.abs(book-above)<5||Math.abs(book-mid)<5)continue;
      if(new Set([book,above,mid,left]).size===4)turns.add(mid);
    }
  assert.deepEqual([...turns].sort(),[2,3,4]);
  for(const turn of turns)for(let shaft=1;shaft<=6;shaft++)assert.ok(Math.abs(turn-shaft)<5);
  const layouts=throneLayouts();
  for(const tops of layouts){
    const occupied=new Set(tops.flatMap(square));
    assert.equal(occupied.has(589),tops[7]===589);
    assert.equal(occupied.has(542),false);
    assert.equal(occupied.has(539),true);
    assert.equal(occupied.has(485)||occupied.has(486),false);
  }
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
