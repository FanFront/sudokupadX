import {describeHint} from '../src/hints/format.js';
import {guideView} from '../src/hints/guide.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readScl} from '../scripts/read-scl.mjs';
import {icePrefix,iceRoute,restrictColumns} from '../src/hints/ice-geometry.js';
import {endpointProof,ice} from '../src/hints/iceEndpoints.js';
import {iceRoutes as referenceRoutes} from '../src/hints/iceRoutes.js';
import {approaches,grouping,reach} from '../src/hints/galaxy-reach.js';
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
test('freezer corner proofs use only visible ice and dry waypoint houses',()=>{
  const key='stalking-the-freezer';
  const {input,puzzle:p,progress:g}=fixture(key);
  const icy=new Set(readScl(input.trim()).data.o.map(({ct:[r,c]})=>9*Math.floor(r)+Math.floor(c)));
  const dry=Array.from({length:81},(_,i)=>i).filter(i=>!icy.has(i));
  assert.deepEqual(ice.flatMap((v,i)=>v?[]:[i]),dry);
  const iceEndpoints=dry.filter(i=>i>=60&&i%9>=6).map(i=>[0,i]);
  assert.equal(iceEndpoints.length,7);
  // Independently check every choice of one dry cell per row, column and box.
  function possible(pair,r=0,cols=0,boxes=0){
    if(r===9)return true;
    const end=pair.find(i=>Math.floor(i/9)===r);
    return dry.some(i=>{
      if(Math.floor(i/9)!==r||(end!=null&&i!==end))return false;
      const c=1<<(i%9),b=1<<(Math.floor(i/27)*3+Math.floor(i%9/3));
      return !(cols&c)&&!(boxes&b)&&possible(pair,r+1,cols|c,boxes|b);
    });
  }
  assert.deepEqual(iceEndpoints.filter(pair=>possible(pair)),[[0,71]]);
  const {pair,checks}=endpointProof();
  assert.deepEqual(pair,[0,71]);
  const [main,...details]=bossHint(key,p,g,typedConstraints(p,g),-1,1).step.walks;
  assert.deepEqual(details.slice(0,3),checks);
  assert.deepEqual(checks[0].steps[1].traces,[[60,51,42],[60,59],[61,52,43],[69,68,67],[79,78,77,76,75]]);
  for(const [branch,mins] of [[1,[24,25]],[2,[20,20]]]){
    assert.deepEqual(checks[branch].steps.slice(-2).map(({traces:[t]})=>{
      assert.equal(new Set(t).size,t.length);
      for(let i=1;i<t.length;i++){
        assert.equal(Math.abs(t[i]%9-t[i-1]%9)+Math.abs(Math.floor(t[i]/9)-Math.floor(t[i-1]/9)),1);
        if(icy.has(t[i])&&i+1<t.length)assert.equal(t[i-1]+t[i+1],2*t[i]);
      }
      return t.length*(t.length+1)/2-t.reduce((v,i)=>v+ice[i],0);
    }),mins);
  }
  assert.match(main.steps[7].text,/R9C2.*R9C9.*R8C9/);
  assert.ok([...main.steps.slice(0,8),...checks.flatMap(c=>c.steps)].every(e=>
    e.kind==='deduction'&&!e.waypoints&&!/程序筛出|起点/.test(e.text)));
});

test('freezer sum proof accounts for the crossed ice twice and the unused ice zero times',()=>{
  const key='stalking-the-freezer';
  const {puzzle,progress}=fixture(key);
  const [main,,,,,right,crossing,column]=bossHint(key,puzzle,progress,typedConstraints(puzzle,progress),-1,1).step.walks;
  assert.doesNotMatch(JSON.stringify(main),/程序检查|所有可行走法/);
  const minimum=cells=>new Set(cells).size*(new Set(cells).size+1)/2+
    cells.length-new Set(cells).size-cells.reduce((sum,i)=>sum+ice[i],0);
  assert.equal(minimum(right.steps[3].cells),35);
  assert.ok(right.steps[4].traces.every(t=>minimum(t)===15));
  const middle=crossing.region;
  assert.equal(45-middle.reduce((sum,i)=>sum+ice[i],0),42);
  for(let omitted=1;omitted<=9;omitted++){
    const total=45-omitted-ice[28];
    assert.ok(total>2*17&&total<3*15);
  }
  const turn=column.steps[4].traces.flat();
  assert.deepEqual(turn.slice().sort((a,b)=>a-b),[27,28,28,29,36,37,38,45,47]);
  assert.equal(minimum(turn),35);
  for(const branch of [right,crossing,column])for(const step of branch.steps){
    assert.equal(step.kind,'deduction');
    for(const trace of step.traces||[])for(let k=1;k<trace.length;k++){
      const i=trace[k-1],j=trace[k];
      assert.equal(Math.abs(i%9-j%9)+Math.abs(Math.floor(i/9)-Math.floor(j/9)),1);
      if(ice[j]&&k+1<trace.length)assert.equal(i+trace[k+1],2*j);
    }
  }
  for(const r of referenceRoutes){
    const path=r.segments.flat();
    assert.ok(path.join(',').includes('39,38,47,56')||path.join(',').includes('56,47,38,39'));
    assert.ok(right.steps[4].traces.some(t=>t.every((i,k)=>path.at(-1-k)===i)));
  }
});

test('ice routes visit every dry cell once and turn only on dry cells',()=>{
  const {input}=fixture('stalking-the-freezer');
  const ice=new Set(readScl(input.trim()).data.o.map(({ct:[r,c]})=>9*Math.floor(r)+Math.floor(c)));
  const route=iceRoute(3);
  assert.equal(route,iceRoute(3));
  assert.equal(iceRoute(2),undefined);
  assert.equal(iceRoute(),undefined);
  assert.deepEqual(route.segments.flat().slice(0,10),[0,1,2,3,4,5,6,7,16,25]);
  assert.ok(route.segments.flat().indexOf(47)<route.segments.flat().indexOf(73));
  for(const r of referenceRoutes.filter(r=>r.total===14))
    assert.ok(r.segments.some(s=>s.length===5&&new Set(s).size===5&&s.every(i=>!ice.has(i))));
  for(const r of referenceRoutes.filter(r=>r.total===16)){
    const column=r.segments.filter(s=>s.every(i=>i%9===2));
    assert.equal(column.length,2);
    assert.equal(new Set(column.flat()).size,4);
    assert.ok(column.flat().every(i=>!ice.has(i)));
  }
  const {segments,ranks}=route;
  const path=segments.flat();
  for(let i=0;i<81;i++)if(!ice.has(i))assert.equal(path.filter(j=>j===i).length,1);
  for(const [k,i] of path.entries()){
    if(k)assert.equal(Math.abs(i%9-path[k-1]%9)+Math.abs(Math.floor(i/9)-Math.floor(path[k-1]/9)),1);
    if(ice.has(i))assert.equal(path[k-1]+path[k+1],2*i);
  }
  for(const order of expandRanks(ranks)){
    assert.equal(order.length,9);
    assert.ok(order.every((i,k)=>!ice.has(i)&&(!k||path.indexOf(i)>path.indexOf(order[k-1]))));
    for(const f of [i=>i%9,i=>Math.floor(i/9),i=>Math.floor(i/27)*3+Math.floor(i%9/3)])
      assert.equal(new Set(order.map(f)).size,9);
  }
});
function referenceTurns(){
  const expected=[];
  const routes=referenceRoutes.filter(r=>r.total===15);
  assert.equal(routes.length,9);
  for(const route of routes)for(const order of route.marks){
    const marks=order.slice().reverse();
    const a=marks.indexOf(73)+1,b=marks.indexOf(47)+1;
    assert.equal(Math.abs(a-b),1);
    // R9C2 shares a five-cell sum of 17. R6C3 and its partner
    // cannot reuse either digit from the pair in the bottom-left box.
    if(a+1+2+3+4>17||b<6)continue;
    if(![[6,9],[7,8]].some(pair=>![a,b,15-b].some(d=>pair.includes(d))))continue;
    if(route.segments.some(s=>s.every(i=>i%9===2)&&s.length===3))continue;
    expected.push({route,marks});
  }
  return expected;
}
test('unresolved segments are shared by all five orders and rank 3 selects just one route',()=>{
  const expected=referenceTurns(),prefix=icePrefix();
  assert.equal(expected.length,5);
  assert.equal(prefix.segments.length,13);
  for(const {route,marks} of expected){
    assert.ok(marks.every((i,k)=>prefix.ranks[k].includes(i)));
    for(const t of prefix.segments)assert.ok(route.segments.some(s=>
      s.join()===t.join()||s.slice().reverse().join()===t.join()));
  }
  const kept=expected.filter(({marks})=>marks[2]===42);
  assert.equal(kept.length,2);
  assert.equal(new Set(kept.map(p=>p.route)).size,1);
  const {segments,total,ranks}=iceRoute(3);
  const actual=expandRanks(ranks).map(order=>({segments,total,marks:order.reverse()}));
  const byMarks=(a,b)=>a.marks.join().localeCompare(b.marks.join());
  assert.deepEqual(actual.sort(byMarks),kept.map(({route:{segments,total},marks})=>
    ({segments,total,marks})).sort(byMarks));
});

// Only the test expands groups into orders for the independent table comparison.
function expandRanks(ranks,path=[]){
  if(path.length===ranks.length)return [path.reverse()];
  return ranks[path.length].flatMap(i=>path.some(j=>j%9===i%9)?[]:expandRanks(ranks,[...path,i]));
}
test('freezer ranks reserve a column in either direction without committing the pair',()=>{
  const direct=iceRoute(3),detour=icePrefix();
  assert.deepEqual(direct.ranks[1],[58,59]);
  assert.deepEqual(direct.ranks[3],[13,14]);
  assert.deepEqual(restrictColumns(direct.ranks,i=>i!==58)[3],[13]);
  assert.deepEqual(restrictColumns(direct.ranks,i=>i!==14)[1],[59]);
  assert.equal(restrictColumns(direct.ranks,i=>i!==58&&i!==13),undefined);
  assert.deepEqual(restrictColumns(detour.ranks,i=>i!==30)[3],[12]);
  assert.deepEqual(restrictColumns(detour.ranks,i=>i!==12)[6],[30]);
  assert.deepEqual(direct.ranks[1],[58,59]);
});
test('central fork explains the upper box total and both attainable connections',()=>{
  const key='stalking-the-freezer';
  const {puzzle:p,progress:g}=fixture(key);
  const rules=typedConstraints(p,g);
  for(let n=0;n<21;n++){
    const {cell,remaining}=bossHint(key,p,g,rules,-1,1).step;
    g.cells[cell].value=String(remaining[0]);
  }
  const [main,upper,center,forward]=bossHint(key,p,g,rules,-1,1).step.walks;
  const parts=upper.steps[4].traces;
  assert.deepEqual(parts.flat().sort((a,b)=>a-b),[3,4,5,12,13,14,21,22,23]);
  assert.deepEqual(parts.map(s=>15+s.reduce((v,i)=>v+ice[i],0)),[18,16,16]);
  const paths=[3,2].map(d=>referenceTurns().find(({marks})=>marks[d-1]===42).route.segments.flat());
  for(const [i,t] of center.steps.at(-1).traces.entries()){
    const path=paths[i],at=path.indexOf(30);
    assert.deepEqual(path.slice(at,at+t.length),t);
  }
  const actual=paths[0].slice().reverse();
  for(const step of main.steps)for(const trace of step.traces)
    assert.deepEqual(actual.slice(actual.indexOf(trace[0]),actual.indexOf(trace[0])+trace.length),trace);
  const via=forward.steps[1].traces[1];
  assert.deepEqual(paths[1].slice().reverse().slice(3,3+via.length),via);
  delete g.cells[42].value;
  assert.equal(bossHint(key,p,{...g,onlyFocus:true},rules,30,1).status,'focus_unproved');
  g.cells[42].value='3';
  assert.match(forward.steps[3].text,/跳过了 4 和 5/);
  assert.match(forward.steps[4].text,/必须向上接 R4C4/);
  assert.equal(g.cells[42].value,'3');
  assert.equal(main.region[0],30);
  for(const {steps} of [upper,center,forward])for(const e of steps){
    assert.equal(e.kind,'deduction');
    for(const t of e.traces||[])for(let k=1;k<t.length;k++){
      const i=t[k-1],j=t[k];
      assert.equal(Math.abs(i%9-j%9)+Math.abs(Math.floor(i/9)-Math.floor(j/9)),1);
      if(ice[j]&&k+1<t.length)assert.equal(i+t[k+1],2*j);
    }
  }
});

test('freezer explains unused digits, minimum sums and complements without ordered tuples',()=>{
  const key='stalking-the-freezer';
  const {puzzle:p,progress:g}=fixture(key),rules=typedConstraints(p,g);
  const expected=new Map([
    [24,[24,2,/15＋2＝17.*21－17＝4.*1 和 3/]],
    [25,[26,2,/20－17＝3/]],
    [27,[80,2,/1＋2＋3＋4＋5＝15.*R9C9 只能填 4/]],
    [30,[52,3,/17－3＝14.*7＋7.*9＋5/]],
    [34,[8,2,/18－3－5＝10/]],
    [45,[75,3,/9＋6.*R9C4 只能填 9/]]
  ]);
  for(let n=1;n<=45;n++){
    const {cell,remaining,walks}=bossHint(key,p,g,rules,-1,1).step;
    const steps=walks[0].steps;
    if(expected.has(n)){
      const [i,count,proof]=expected.get(n);
      assert.equal(cell,i);
      assert.equal(steps.length,count);
      assert.ok(steps.some(e=>proof.test(e.text)&&e.traces?.[0].includes(n===24||n===25?21:n===34?4:i)));
    }
    assert.doesNotMatch(steps.map(e=>e.text).join(''),/仅有 [0-9]{2,}/);
    g.cells[cell].value=String(remaining[0]);
  }
});

test('one propagation node suffices for the complete freezer replay',()=>{
  const key='stalking-the-freezer';
  const {input,puzzle:p,progress:g}=fixture(key);
  const answer=readScl(input.trim()).data.metadata.solution;
  const rules=typedConstraints(p,g);
  assert.equal(bossHint(key,p,g,rules,-1,0).status,'search_limit');
  for(let i=0;i<81;i++){
    const hint=bossHint(key,p,g,rules,-1,1);
    assert.equal(hint.status,'step');
    const [{index,value}]=verifiedUpdates(p,g,hint);
    assert.equal(value,answer[index]);
    g.cells[index].value=value;
  }
  assert.equal(bossHint(key,p,g,rules,-1,1).status,'filled');
});
test('galaxy candidates cover each star once and preserve labelled symmetry',()=>{
  const {puzzle:p,input}=fixture('a-nights-tale');
  const stars=p.hintConstraints.find(r=>r.type==='star_count').cells;
  const labels=readScl(input.trim()).data.ca;
  assert.equal(galaxyLayouts.length,24);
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
      if((key==='stalking-the-freezer'&&n<22)||key==='through-the-ringer'||key==='a-nights-tale'){
        const data=describeHint(hint,9,g.cells);
        assert.ok(hint.step.guidePrompt);
        assert.equal(data.description,hint.step.reason);
        const peek=guideView(data,hint.step.method,9,2);
        assert.ok(peek.description.endsWith(hint.step.guidePrompt));
        assert.equal(peek.target,-1);
      }
      if(key==='stalking-the-freezer'&&n<22){
        assert.deepEqual([index,+value],[[71,1],[0,9],[25,8],[73,5],[47,6],[38,9],[74,2],[2,1],[1,6],[20,4],[19,7],[18,5],[10,8],[11,3],[9,2],[29,5],[28,3],[27,8],[46,1],[37,2],[42,3],[30,7]][n]);
        const [main,...checks]=hint.step.walks;
        if(n===0){
          assert.match(hint.step.reason,/每段恰好是 15/);
          const lower=checks[3];
          const cover=lower.steps[2].traces.flat();
          assert.deepEqual(cover.slice().sort((a,b)=>a-b),[54,55,56,63,64,65,72,73,74]);
          assert.equal(45-cover.reduce((n,i)=>n+ice[i],0),41);
          assert.ok(referenceTurns().every(({route:r})=>lower.steps.at(-1).traces.every(t=>
            r.segments.some(s=>s.join()===t.join()||s.slice().reverse().join()===t.join()))));
          assert.ok(main.steps.some(e=>e.traces?.length===2));
        }
        if(n===2||n===3){
          assert.deepEqual(checks.map(w=>w.steps.length),n===2?[6,4,7]:[]);
          assert.doesNotMatch(JSON.stringify(hint.step.walks),/条路线|排法|同列总和/);
          assert.match(main.steps.at(-1).text,n===2?/排第 8/:/只能是 5/);
          for(const e of hint.step.walks.flatMap(w=>w.steps)){
            assert.equal(e.kind,'deduction');
            assert.equal(e.waypoints,undefined);
            for(const trace of e.traces||[])for(let j=1;j<trace.length;j++){
              const i=trace[j-1],k=trace[j];
              assert.equal(Math.abs(i%9-k%9)+Math.abs(Math.floor(i/9)-Math.floor(k/9)),1);
              if(ice[k]&&j+1<trace.length)assert.equal(i+trace[j+1],2*k);
            }
          }
        }
        if(n>=4&&n<=20){
          assert.equal(checks.length,[7,9].includes(n)?2:0);
          assert.ok(main.steps.length<=6);
          assert.ok(main.steps.every(e=>e.kind==='deduction'&&!e.batch&&!e.waypoints));
          for(const e of main.steps)for(const trace of e.traces||[])
            assert.ok(referenceTurns().every(({route})=>{
              const path=route.segments.flat();
              return path.some((i,j)=>i===trace[0]&&[1,-1].some(dir=>trace.every((v,k)=>path[j+dir*k]===v)));
            }));
          if(n===18)assert.match(hint.step.reason,/45－16－8－5－9－6＝1/);
          if(n===20)assert.match(hint.step.reason,/R5C2 已填 2/);
        }
        if(n===21){
          assert.deepEqual(checks.map(w=>w.steps.length),[6,4,5]);
          assert.equal(main.label,'沿冰道计数');
          assert.deepEqual(main.steps.at(-1).traces[0].filter(i=>[30,31,32].includes(i)),[30]);
          assert.ok(main.steps.every(e=>e.kind==='deduction'&&!e.waypoints));
        }
      }
      if(key==='stalking-the-freezer'&&n>=22){
        const [walk]=hint.step.walks;
        assert.ok(hint.step.guidePrompt);
        assert.ok(walk.steps.length<=6,'unrelated deductions leaked into '+walk.label);
        assert.ok(walk.steps.every(e=>e.kind==='deduction'&&!e.batch));
        assert.doesNotMatch(hint.step.reason,/共检查|分别尝试/);
        assert.equal(hint.step.walks.length,1);
        if(index===59||index===13){
          assert.equal(walk.label,'路径点分列');
          const path=iceRoute(3).segments.flat().reverse();
          for(const [n,a,b] of [[0,71,42],[1,42,73]])
            assert.deepEqual(walk.steps[n].traces,[path.slice(path.indexOf(a),path.indexOf(b)+1)]);
          assert.match(hint.step.reason,index===59?/R4C5 已填 2.*R7C5.*R7C6 填 2/:/R7C6 已填 2.*R2C5 填 4/);
        }
        if(index===39){
          assert.equal(walk.steps.length,1);
          assert.deepEqual(hint.step.sources,[30]);
          assert.match(hint.step.reason,/15－7＝8/);
        }
        if(index===74){
          assert.equal(walk.label,'唯一位置');
          assert.ok(walk.steps.slice(0,-1).every(e=>e.traces&&e.text.includes('填 2')));
        }
      }
      if(key==='through-the-ringer'){
        const [main,branch]=hint.step.walks;
        assert.ok(main.steps.length<=7);
        assert.doesNotMatch(hint.step.reason,/共检查|分别尝试|联立数字/);
        assert.ok(main.steps.every(e=>!e.batch&&e.cells.every(i=>i>=0&&i<81)));
        if(n===5)assert.equal(main.steps[0].traces.length,2);
        if(index===71){
          assert.equal(branch.steps[1].kind,'assume');
          assert.deepEqual(branch.region,[67,62]);
          assert.match(branch.steps.at(-1).text,/第 6 列重复/);
        }
        if(n<5)assert.deepEqual([index,+value],[[48,3],[57,6],[32,2],[30,1],[66,2]][n]);
        assert.doesNotMatch(hint.step.reason,/检查.*种排法/);
        if(n===0)assert.equal(hint.step.walks[0].steps.filter(e=>e.traces).length,2);
      }
      if(key==='a-nights-tale'){
        const [main,...checks]=hint.step.walks;
        assert.ok(main.steps.length<=8);
        assert.doesNotMatch(hint.step.reason,/共检查|分别尝试|联立数字/);
        if(n===2){
          assert.equal(index,32);
          assert.equal(checks[0].steps.at(-1).traces[0][1],32);
          assert.match(checks[0].steps[1].text,/共 5 个中心/);
          assert.match(checks[0].steps.at(-2).text,/至少为 7/);
          assert.match(main.steps[3].text,/超过 28/);
          assert.match(checks[1].steps[0].text,/只需算一格/);
          assert.match(checks[1].steps.at(-1).text,/至少 20/);
        }
        if(n===3){
          assert.equal(index,6);
          assert.match(checks[0].steps[1].text,/合计 13/);
          assert.deepEqual(checks[0].steps[3].cells,[31,41,42,43]);
          assert.match(main.steps[3].text,/还缺 R5C4/);
          assert.match(checks[1].steps.at(-1).text,/对应 R5C4/);
          assert.match(main.steps[5].text,/只剩 1/);
        }
        if(index===12)assert.deepEqual(checks[0].steps.at(-1).traces,[[6,13]]);
        if(index===59){
          assert.deepEqual(checks.map(w=>w.steps.length),[9,4,4,4,5,7]);
          assert.match(main.steps.at(-1).text,/放不下三个 9/);
        }
        if(index===49)assert.equal(checks[0].steps.length,4);
        if(index===61)assert.match(checks[0].steps.at(-1).text,/合计 8/);
        if(index===2)assert.match(checks[0].steps.at(-1).text,/第一列/);
        if(index===44){
          assert.match(main.steps[3].text,/不足六个/);
          const steps=checks[0].steps;
          assert.match(steps[3].text,/2＋5＝7/);
          assert.deepEqual(steps[6].starGroups,[[18,10,11],[58,66,65]]);
          assert.deepEqual(steps[7].starGroups,[[18,19,11],[59,58,66]]);
          assert.deepEqual(steps[8].starGroups,[[4,45],[19,30]]);
          assert.deepEqual(steps[9].cells,[2,4,21,29,39]);
          assert.deepEqual(steps[10].traces,[[4,54]]);
        }
        if(index===25){
          assert.match(checks[0].steps[4].text,/四个单星格/);
          assert.deepEqual(main.steps[3].starGroups.map(h=>h.length),[7,3]);
          assert.deepEqual(main.steps[3].starGroups,checks[0].steps.at(-1).starGroups);
        }
        if(index===25)assert.match(main.steps.at(-2).text,/余下三种/);
        if(index===45){
          assert.equal(main.label,'沿列补和');
          assert.equal(checks.length,0);
          assert.match(main.steps[1].text,/1＋5＋6＝12/);
          assert.match(main.steps.at(-1).text,/10－1－5＝4/);
        }
        if(index===58){
          assert.match(hint.step.guidePrompt,/最小和/);
          assert.match(main.steps[2].text,/R9C5 可填 2、3、5、6/);
          assert.match(main.steps[3].text,/R9C5 只剩 2、3、5/);
          assert.match(main.steps.at(-2).text,/12－4＝8/);
          assert.match(hint.step.reason,/必占 2 和 3.*只剩 6/);
          assert.match(checks[0].steps[0].text,/R8C2 和 R8C4 都要填 1/);
          assert.match(checks[0].steps[1].text,/＝15/);
          assert.doesNotMatch(JSON.stringify(hint.step.walks),/6123|6132|没有可行组合/);
        }
        for(const path of hint.step.walks)for(const event of path.steps){
          assert.equal(event.kind,'deduction');
          const regions=event.regions;
          assert.equal(new Set(regions.flat()).size,regions.flat().length);
          for(const h of regions){
            assert.ok(h.every(i=>h.includes(h[0]+h.at(-1)-i)));
            const seen=new Set([h[0]]);
            for(const i of seen)for(const j of h)
              if(Math.abs(i%9-j%9)+Math.abs(Math.floor(i/9)-Math.floor(j/9))===1)seen.add(j);
            assert.equal(seen.size,h.length);
          }
          for(const [i,j] of event.traces||[]){
            const area=regions[0];
            assert.ok(area.includes(i)&&area.includes(j));
            assert.equal(i+j,area[0]+area.at(-1));
          }
        }
        g.cells[index].value=value;
        continue;
      }
      for(const path of hint.step.walks.slice(1)){
        if(key==='stalking-the-freezer'&&[0,2,3,7,9,21].includes(n))continue;
        assert.equal(path.steps.at(-1).kind,'conflict');
        branches++;
      }
      g.cells[index].value=value;
    }
    assert.equal(nextAdventureHint(p,g,4).status,'filled');
    if(key==='saving-grace')assert.ok(branches>0);
  }
});
test('freezer row lock depends on the left box and is reversible',()=>{
  const key='stalking-the-freezer';
  const {puzzle:p,progress:g}=fixture(key);
  const rules=typedConstraints(p,g);
  const next=()=>bossHint(key,p,g,rules,-1,1);
  for(let n=0;n<19;n++){
    const {cell,remaining}=next().step;
    g.cells[cell].value=String(remaining[0]);
  }
  const before=structuredClone(g);
  assert.equal(next().step.cell,37);
  g.cells[37].value='2';
  assert.equal(next().step.cell,42);
  g.cells[37].value='3';
  assert.equal(next().status,'variant_conflict');
  delete g.cells[37].value;
  assert.equal(next().step.cell,37);
  assert.deepEqual(before,g);
});

test('freezer waits for visible column evidence and forgets it after undo',()=>{
  const key='stalking-the-freezer';
  const {puzzle:p,progress:g}=fixture(key);
  const rules=typedConstraints(p,g);
  const endpoint=bossHint(key,p,{...g,onlyFocus:true},rules,0,1).step;
  assert.equal(endpoint.cell,0);
  assert.ok(endpoint.walks[0].steps.some(e=>e.text.includes('每段恰好是 15')));
  assert.ok(endpoint.walks[0].steps.every(e=>e.kind==='deduction'&&!e.waypoints));
  for(let n=0;n<22;n++){
    const {cell,remaining}=bossHint(key,p,g,rules,-1,1).step;
    g.cells[cell].value=String(remaining[0]);
  }
  g.onlyFocus=true;
  const ask=i=>bossHint(key,p,g,rules,i,1);
  assert.equal(ask(59).status,'focus_unproved');
  assert.equal(ask(13).status,'focus_unproved');
  g.cells[31].value='2';
  assert.match(ask(59).step.reason,/R4C5 已填 2/);
  assert.match(ask(13).step.reason,/R4C5 的 2/);
  delete g.cells[31].value;
  assert.equal(ask(59).status,'focus_unproved');
  g.cells[58].value='3';
  assert.match(ask(59).step.reason,/R7C5 已填 3.*R7C6 填 2/);
  assert.match(ask(13).step.reason,/R7C5 已填 3.*R7C6.*R2C5 填 4/);
  delete g.cells[58].value;
  assert.equal(ask(13).status,'focus_unproved');
  g.cells[13].value='4';
  assert.match(ask(59).step.reason,/R2C5 已填 4/);
});

test('ice sums respect focus, re-evaluate after undo and never use a contradicted route',()=>{
  const {puzzle:p,progress:g}=fixture('stalking-the-freezer');
  g.onlyFocus=true;
  for(const [k,i] of [71,59,42,13,73,47,30,25,0].entries())g.cells[i].value=String(k+1);
  const rules=typedConstraints(p,g);
  const ask=i=>bossHint('stalking-the-freezer',p,g,rules,i);
  const before=structuredClone(g);
  assert.match(ask(39).step.reason,/15－7＝8/);
  assert.match(ask(38).step.reason,/15－6＝9/);
  assert.equal(ask(30).status,'focus_unproved');
  assert.deepEqual(g,before);
  delete g.cells[30].value;
  const retrace=ask(30).step;
  assert.equal(retrace.cell,30);
  assert.equal(retrace.walks[0].label,'沿冰道计数');
  g.cells[30].value='8';
  assert.equal(ask(39).status,'variant_conflict');
});

test('paired reach shrinks when a comet loses a partner and never wraps a row',()=>{
  const blocked=Array.from({length:81},(_,i)=>i).filter(i=>![0,1,2,8,9].includes(i));
  const before=reach(0,blocked,[0,2],[]);
  assert.deepEqual(before.find(r=>r.opposite===2).area,[0,1,2]);
  assert.ok(!before.some(r=>r.opposite===8));
  assert.ok(!reach(0,blocked,[0,2],[[1,10]]).some(r=>r.opposite===2));
});

test('local galaxy deductions preserve all independently checked footprints',()=>{
  const {puzzle:p,progress:g}=fixture('a-nights-tale');
  const rules=typedConstraints(p,g),{cells,weights}=rules.find(r=>r.type==='star_count');
  const proof=grouping(cells,cells.filter((_,i)=>weights[i]===3),
    rules.filter(r=>r.type==='kropki').map(r=>r.cells));
  assert.deepEqual([...proof.bottom.near].sort(),[25,55,61]);
  assert.deepEqual(proof.bottom.lone,[19,21,25]);
  assert.deepEqual(proof.eastRooms.map(r=>r.opposite),[61,70]);
  assert.deepEqual(proof.westRooms.map(r=>r.opposite),[9,18,27,36,45]);
  assert.deepEqual(proof.bottom.excluded.map(r=>r.cost).sort(),[14,18]);
  assert.deepEqual(proof.bottom.seven.map(r=>r.opposite),[17,26,43]);
  assert.ok(proof.bottom.seven.every(r=>r.core.includes(51)));
  assert.deepEqual(proof.bottom.nine.map(r=>r.opposite),[64,65,66]);
  assert.deepEqual(proof.cut.map(c=>c.i).sort(),[19,55]);
  assert.deepEqual(proof.start.corridor,[6,5,14]);
  assert.deepEqual(proof.start.centers.pairs.map(p=>p.conflict).filter(i=>i!=null).sort(),[14,31,33]);
  assert.equal(proof.start.passage.cost,13);
  assert.deepEqual(proof.start.route,[15,24,23,32]);
  assert.deepEqual(proof.start.first,[6,5,14,13,12]);
  assert.equal(proof.start.five.cost,10);
  assert.deepEqual(proof.start.five.cells,[5,6,13,14,20,21,22,29,38]);
  assert.deepEqual(proof.start.starts,[5,6,9,10,11,12]);
  assert.deepEqual(proof.bridge.stops.map(h=>h.length),[4,4,4]);
  assert.deepEqual(proof.bridge.cuts.map(c=>c.j),[50,67,75,76]);
  assert.deepEqual(proof.bridge.cuts.map(c=>c.target),[8,25,33,34]);
  assert.deepEqual(proof.cut.map(c=>c.image).sort((a,b)=>a-b),[3,39]);
  assert.deepEqual(proof.geometry.ends,[45,54,72,73]);
  assert.deepEqual(proof.geometry.starts,[0,1]);
  assert.deepEqual(proof.split.forced,[19,21,29,55]);
  assert.deepEqual(proof.split.rowThree,[19,21,25]);
  assert.equal(proof.exit,51);
  assert.deepEqual(proof.joined.available,[2,4,39,49,50,65]);
  assert.deepEqual(proof.joined.ends,[45,54,63,72,73,77]);
  assert.equal(proof.joined.conflict,12);
  assert.deepEqual(proof.split.right,[25,33,50]);
  for(const [key,areas] of Object.entries(proof.areas)){
    const expected=new Set(galaxyLayouts.map(l=>l.find(h=>h.includes(+key)).join()));
    assert.deepEqual(new Set(areas.map(h=>h.join())),expected);
  }
});

test('distance layers charge one cell at a fork and count an external comet partner once',()=>{
  const blocked=Array.from({length:81},(_,i)=>i).filter(i=>![0,1,2,10,11,20].includes(i));
  const check=(pairs,budget)=>approaches(0,blocked,[0,20],[20],pairs,budget);
  assert.deepEqual(check([],6).contacts,[{target:20,required:[0,1,11,20]}]);
  assert.deepEqual(check([[1,11]],6).contacts,check([],6).contacts);
  assert.equal(check([[11,12]],6).cuts[0].cost,7);
  assert.equal(check([],5).contacts.length,0);
});

test('screening rotation centers preserves all ranges containing the mandatory cells',()=>{
  const walls=[3,5,9,21,29,36,53,66],stars=[0,2,13,23],pairs=[[12,13]];
  const ranges=reach(13,walls,stars,pairs);
  for(const required of [[12],[0,2],[21],[23,32],[14,22]]){
    assert.deepEqual(reach(13,walls,stars,pairs,required),
      ranges.filter(r=>required.every(i=>r.area.includes(i))));
  }
});

test('opening center shortcuts preserve the feasible rotations from unrestricted reach',()=>{
  const {puzzle:p,progress:g}=fixture('a-nights-tale');
  const rules=typedConstraints(p,g),{cells,weights}=rules.find(r=>r.type==='star_count');
  const comets=rules.filter(r=>r.type==='kropki').map(r=>r.cells);
  const {start}=grouping(cells,cells.filter((_,i)=>weights[i]===3),comets);
  const {route,corridor,thirteen,centers,room}=start;
  const old13=reach(15,[...corridor,31,...cells.filter(i=>!route.includes(i))],cells,comets,route);
  // The two connectors cost at least 3. At most two new cells fit,
  // and if two are needed they cannot share a row, column or box.
  const feasible=old13.filter(({opposite})=>{
    const extra=route.map(i=>15+opposite-i).filter(i=>!route.includes(i));
    if(extra.length!==2)return extra.length<2;
    const [a,b]=extra;
    const box=i=>Math.floor(i/27)*3+Math.floor(i%9/3);
    return Math.floor(a/9)!==Math.floor(b/9)&&a%9!==b%9&&box(a)!==box(b);
  });
  assert.deepEqual(feasible,[centers.result]);
  const old15=reach(30,[...corridor,...thirteen,...cells.filter(i=>i!==30)],cells,comets,[31]);
  assert.deepEqual(room,old15);
  const old28=reach(6,[3,...thirteen,...start.fifteen,...cells.filter(i=>i!==6&&i!==12)],cells,comets,start.first);
  assert.deepEqual(old28,[start.six]);
  assert.deepEqual(start.upper[0],[5,6,7,12,13,14]);
  assert.equal(start.five.missing,39);
  assert.ok(!start.five.cells.includes(start.five.missing));
});

test('row-three quota groups agree with every independent tiling and all-center reach',()=>{
  const {puzzle:p,progress:g}=fixture('a-nights-tale');
  const rules=typedConstraints(p,g),{cells,weights}=rules.find(r=>r.type==='star_count');
  const comets=rules.filter(r=>r.type==='kropki').map(r=>r.cells);
  const {start,split,north,geometry}=grouping(cells,cells.filter((_,i)=>weights[i]===3),comets);
  const fixed=[...start.fifteen,...start.thirteen,...start.upper[0],36,44,53,49,58,59,65,66];
  const candidates=reach(4,fixed,cells,comets,[2]).filter(r=>r.stars.length>=6);
  assert.deepEqual(candidates,[north]);
  assert.deepEqual(geometry.cuts,[
    {j:72,wall:[18,10,11],images:[58,66,65]},
    {j:73,wall:[18,19,11],images:[59,58,66]}
  ]);
  assert.deepEqual(geometry.short,{j:45,available:[2,4,21,29,39]});
  for(const {wall} of geometry.cuts){
    assert.deepEqual(reach(4,[...fixed,...wall],cells,comets,[29]),[]);
  }
  assert.equal(split.digit,7);
  for(const layout of galaxyLayouts){
    for(const group of [split.left,split.right]){
      const footprint=layout.find(h=>h.includes(group[0]));
      assert.deepEqual(new Set(footprint.filter(i=>cells.includes(i))),new Set(group));
    }
  }
});

test('bridge cut and forced ninth star agree with unrestricted half-turn checks',()=>{
  const {puzzle:p,progress:g}=fixture('a-nights-tale');
  const rules=typedConstraints(p,g),{cells,weights}=rules.find(r=>r.type==='star_count');
  const comets=rules.filter(r=>r.type==='kropki').map(r=>r.cells);
  const {start,bridge,bottom,joined}=grouping(cells,cells.filter((_,i)=>weights[i]===3),comets);
  const fixed=[...start.fifteen,...start.thirteen,...start.upper[0],36,44,53,59];
  const blocked=[...fixed,29,38];
  assert.ok(reach(4,blocked,cells,comets,[2]).every(r=>r.stars.length<6));
  assert.deepEqual(reach(4,blocked,cells,comets,[2,3,...bridge.passage]),[]);
  for(const cut of bridge.cuts){
    assert.ok(cut.images.every(i=>i===-1||blocked.includes(i)));
    assert.ok(!cut.wall.includes(cut.target));
  }
  const wall=bottom.seven[0].core.filter(i=>bottom.seven.every(r=>r.core.includes(i)));
  const required=[2,3,29,38,49,50];
  const ranges=reach(4,[...fixed,...wall],cells,comets,required);
  assert.deepEqual(ranges.map(r=>r.opposite),[joined.opposite]);
  assert.deepEqual(reach(4,[...fixed,...wall],cells,comets,[...required,65]),[]);
});
