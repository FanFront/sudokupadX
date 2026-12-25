import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateVariantRules} from '../src/hints/variant-evaluators.js';
import {findDeepPropagatedHint} from '../src/hints/domain-propagation.js';
import {verifiedGraphHint} from '../src/hints/trusted-graph.js';
import {adaptCoreTeaching} from '../src/hints/sudoku-core-adapter.js';
import {gridsAndHouses,whole} from '../src/hints/board-layout.js';

function makeClassic9(){
  const classicRule={type:'classic_sudoku',cells:Array.from({length:81},(_,i)=>i),width:9,height:9,top:0,left:0};
  const puzzle={
    rows:9,cols:9,
    cells:Array.from({length:81},()=>({given:null})),
    regions:Array.from({length:9},(_,b)=>Array.from({length:9},(_,k)=>
      [Math.floor(b/3)*3+Math.floor(k/3),(b%3)*3+k%3])),
    hintRules:[classicRule]
  };
  const progress={
    visible:Array(81).fill(true),
    cells:Array.from({length:81},()=>({value:null,center:[],corner:[]}))
  };
  const {domains,houses,sectors}=gridsAndHouses(puzzle,[classicRule]);
  return {puzzle,progress,domains,houses,sectors};
}

function makeState(n=81,overrides={},valuesOverrides={}){
  const values=Array(n).fill(0);
  const candidates=Array.from({length:n},()=>whole(9));
  for(const [k,v] of Object.entries(valuesOverrides)){
    const i=Number(k);
    values[i]=v;
    candidates[i]=null;
  }
  for(const [k,ds] of Object.entries(overrides)){
    const i=Number(k);
    candidates[i]=[...ds];
  }
  const peers=Array.from({length:n},()=>[]);
  return {values,candidates,peers,assumed:false};
}

function collectVariant(active,overrides={},valuesOverrides={},tier=3){
  const {puzzle,progress,domains,houses}=makeClassic9();
  const state=makeState(81,overrides,valuesOverrides);
  const steps=[];
  const add=(method,cell,removed,remaining,sources,reason,level=1)=>{
    if(!removed.length)return;
    steps.push({method,cell,removed,remaining,sources,reason,level});
  };
  evaluateVariantRules({
    puzzle,progress,domains,houses,state,active,tier,
    focus:-1,scopeSet:null,add,options:[],notes:Array.from({length:81},()=>[])
  });
  return steps;
}

test('pairwise variant rules name exact cells, states, and arithmetic',()=>{
  const xv=collectVariant([{type:'xv',cells:[0,1],sum:10}],{1:[1,2,3,4,5,6,7,8,9]},{0:3});
  const xv1=xv.find(s=>s.cell===1);
  assert.ok(xv1);
  assert.match(xv1.reason,/R1C1＋R1C2＝10/);
  assert.match(xv1.reason,/R1C1 已填 3/);
  assert.match(xv1.reason,/R1C2＝10−3＝7/);

  const white=collectVariant([{type:'kropki',dot:'white',cells:[0,1]}],{1:[1,2,3,4,5,6,7,8,9]},{0:4});
  const w1=white.find(s=>s.cell===1);
  assert.ok(w1);
  assert.match(w1.reason,/白点两端（R1C1、R1C2）/);
  assert.match(w1.reason,/R1C1 已填 4/);
  assert.match(w1.reason,/只能是 3、5/);

  const black=collectVariant([{type:'kropki',dot:'black',cells:[0,1]}],{1:[1,2,3,4,5,6,7,8,9]},{0:3});
  const b1=black.find(s=>s.cell===1);
  assert.ok(b1);
  assert.match(b1.reason,/黑点两端（R1C1、R1C2）/);
  assert.match(b1.reason,/只能是 6/);

  const thermo=collectVariant([{type:'thermo',cells:[0,1,2]}],{0:[3,4,5],1:[1,2,3,4,5,6]});
  const t1=thermo.find(s=>s.cell===1);
  assert.ok(t1);
  assert.match(t1.reason,/温度计（R1C1＜R1C2）/);
  assert.match(t1.reason,/至少为 4/);

  const whisper=collectVariant([{type:'whisper',cells:[0,1]}],{1:[1,2,3,4,5,6,7,8,9]},{0:4});
  const wh1=whisper.find(s=>s.cell===1);
  assert.ok(wh1);
  assert.match(wh1.reason,/低语线相邻格 R1C1、R1C2/);
  assert.match(wh1.reason,/只能是 9/);

  const pal=collectVariant([{type:'palindrome',cells:[0,1,2]}],{2:[1,2,3,4,5]},{0:2});
  const p2=pal.find(s=>s.cell===2);
  assert.ok(p2);
  assert.match(p2.reason,/回文线对称格 R1C1 与 R1C3/);
  assert.match(p2.reason,/只能是 2/);

  const ak=collectVariant([{type:'anti_knight',cells:[0,11]}],{11:[1,2,3,4,5]},{0:5});
  const ak1=ak.find(s=>s.cell===11);
  assert.ok(ak1);
  assert.match(ak1.reason,/R1C1 已填 5/);
  assert.match(ak1.reason,/R2C3 不能填 5/);
});

test('multi-cell variant rules name intervals, bounds, sums, and groups',()=>{
  const killerSmall=collectVariant([{type:'killer',cells:[0,1,2],sum:10,unique:true}],{0:[1,2,3,4,5,6,7,8,9]},{1:2,2:3});
  const ks=killerSmall.find(s=>s.cell===0);
  assert.ok(ks);
  assert.match(ks.reason,/杀手笼（R1C1、R1C2、R1C3）总和为 10/);
  assert.match(ks.reason,/合计 5/);
  assert.match(ks.reason,/R1C1＝10−5＝5/);

  const killerLarge=collectVariant([{type:'killer',cells:[0,1,2,3,4,5],sum:15,unique:true}],
    {0:[1,2,3,4,5,6,7,8,9],1:[1,2],2:[1,2],3:[1,2],4:[1,2],5:[1,2]});
  assert.ok(killerLarge.some(s=>/杀手笼.*其余未填格/.test(s.reason)));

  const arrowCircle=collectVariant([{type:'arrow',cells:[0,1,2]}],{0:[1,2,3,4,5,6,7,8,9]},{1:3,2:4});
  const ac=arrowCircle.find(s=>s.cell===0);
  assert.ok(ac);
  assert.match(ac.reason,/箭头圆圈 R1C1/);
  assert.match(ac.reason,/3＋4＝7/);

  const arrowShaft=collectVariant([{type:'arrow',cells:[0,1,2]}],{2:[1,2,3,4,5,6,7,8,9]},{0:8,1:3});
  const as=arrowShaft.find(s=>s.cell===2);
  assert.ok(as);
  assert.match(as.reason,/箭头圆圈 R1C1＝8/);
  assert.match(as.reason,/R1C3＝8−3＝5/);

  const renban=collectVariant([{type:'renban',cells:[0,1,2]}],{0:[1,2,3,4,5,6,7,8,9],1:[2,3,4,5,6],2:[1,2,3,4,5,6,7,8,9]},{0:4});
  const rb=renban.find(s=>s.cell===1);
  assert.ok(rb);
  assert.match(rb.reason,/连续数线（R1C1、R1C2、R1C3，共 3 格）已填 R1C1＝4/);
  assert.match(rb.reason,/合法连续区间仅为/);

  const between=collectVariant([{type:'between',cells:[0,1,2]}],{1:[1,2,3,4,5,6,7,8,9]},{0:3,2:6});
  const bt=between.find(s=>s.cell===1);
  assert.ok(bt);
  assert.match(bt.reason,/夹心线端点 R1C1＝3、R1C3＝6/);
  assert.match(bt.reason,/只能是 4、5/);

  const rsum=collectVariant([{type:'region_sum',cells:[0,1,2,3],segments:[[0,1],[2,3]]}],
    {0:[1,2],1:[1,2],2:[1,2,3,4,5,6,7,8,9]},{3:1});
  const rs=rsum.find(s=>s.cell===2);
  assert.ok(rs);
  assert.match(rs.reason,/区域和线各段/);
  assert.match(rs.reason,/公共段和只能是/);

  const zip=collectVariant([{type:'zipline',cells:[0,1,2]}],{2:[1,2,3,4,5,6,7,8,9]},{0:2,1:7});
  const zp=zip.find(s=>s.cell===2);
  assert.ok(zp);
  assert.match(zp.reason,/拉链线中心格 R1C2＝7/);
  assert.match(zp.reason,/R1C3＝7−2＝5/);

  const entropic=collectVariant([{type:'entropic',cells:[0,1,2]}],{2:[1,2,3,4,5,6,7,8,9]},{0:2,1:5});
  const en=entropic.find(s=>s.cell===2);
  assert.ok(en);
  assert.match(en.reason,/熵线连续三格（R1C1、R1C2、R1C3）/);
  assert.match(en.reason,/仅属 低\(1–3\)/);
  assert.match(en.reason,/仅属 中\(4–6\)/);

  const modular=collectVariant([{type:'modular',cells:[0,1,2]}],{2:[1,2,3,4,5,6,7,8,9]},{0:1,1:2});
  const md=modular.find(s=>s.cell===2);
  assert.ok(md);
  assert.match(md.reason,/模三线连续三格（R1C1、R1C2、R1C3）/);
  assert.match(md.reason,/仅属 \{1、4、7\}/);

  const sandwich=collectVariant([{type:'sandwich',cells:[0,1,2,3,4],sum:7}],
    {2:[1,2,3,4,5,6,7,8,9]},{0:1,1:2,3:9});
  const sw=sandwich.find(s=>s.cell===2);
  assert.ok(sw);
  assert.match(sw.reason,/三明治（R1C1＝1 与 R1C4＝9 之间）/);
  assert.match(sw.reason,/R1C3＝7−2＝5/);

  const xsums=collectVariant([{type:'x_sums',cells:[0,1,2,3,4],sum:5}],
    {0:[1,2,3,4,5],1:[2,3],2:[2,3],3:[2,3],4:[2,3]});
  const xs=xsums.find(s=>s.cell===0);
  assert.ok(xs);
  assert.match(xs.reason,/X-Sums 要求从首格 R1C1 起前 N 格之和为 5/);

  const ambig=collectVariant([{type:'ambiguous_thermo',cells:[0,1,2]}],
    {0:[1,2,3,5],1:[2,3,4],2:[6,7,8]});
  const am=ambig.find(s=>s.cell===0);
  assert.ok(am);
  assert.match(am.reason,/只能从 R1C1 向 R1C3 严格递增/);
});

test('findDeepPropagatedHint inherits concrete variant explanations in causal proof and walks',()=>{
  const {puzzle,progress,domains,houses,sectors}=makeClassic9();
  const activeRules=[
    {type:'thermo',cells:[0,1]},
    {type:'kropki',dot:'white',cells:[1,2]}
  ];
  // Step 1 (thermo): R1C1∈{4,5} narrows R1C2 from {1,2,3,4,5,6} to {5,6}.
  // Step 2 (kropki white): R1C2∈{5,6} with R1C3∈{1,2,7,8} forces R1C2=6 (and R1C3=7).
  const state=makeState(81,{0:[4,5],1:[1,2,3,4,5,6],2:[1,2,7,8]});
  const res=findDeepPropagatedHint({
    puzzle,progress,domains,houses,sectors,state,activeRules,tier:2,focus:2,notes:Array.from({length:81},()=>[])
  });
  assert.ok(res?.step);
  assert.equal(res.step.cell,1);
  assert.deepEqual(res.step.remaining,[6]);
  assert.match(res.step.reason,/温度计（R1C1＜R1C2）/);
  assert.match(res.step.reason,/白点两端（R1C2、R1C3）/);
  assert.ok(res.step.walks?.length);
});

test('verifiedGraphHint emits concrete cell-named explanations for W-Wing (including reversed bridge) and XY-Wing',()=>{
  const {progress,domains,houses}=makeClassic9();
  // XY-Wing: pivot 0={1,2}, pincers 3={1,3} and 27={2,3}, target 30={3,5,6}
  const xyCands=Array.from({length:81},()=>[4,5,6,7,8,9]);
  xyCands[0]=[1,2];xyCands[3]=[1,3];xyCands[27]=[2,3];xyCands[30]=[3,5,6];
  const xy=verifiedGraphHint(progress,{domains,houses},{values:Array(81).fill(0),candidates:xyCands},9,3,30);
  assert.equal(xy?.method,'xy_wing');
  assert.match(xy.reason,/枢纽格 R1C1\{1、2\}/);
  assert.match(xy.reason,/R1C4\{1、3\}/);
  assert.match(xy.reason,/R4C1\{2、3\}/);

  // W-Wing with reversed bridge orientation: w1=0(R1C1), w2=40(R5C5)={1,2}
  // Row 9 strong link on 1 at R9C1(72) and R9C5(76), Wait: R1C1 sees R9C1 (s1), R5C5 sees R9C5 (s2).
  // Reverse: put w1=40(R5C5) and w2=0(R1C1) so w1 sees s2 and w2 sees s1!
  const wCands=Array.from({length:81},()=>[3,4,5,6,7,8,9]);
  wCands[0]=[1,2];wCands[40]=[1,2];
  wCands[72]=[1,3];wCands[76]=[1,4]; // row 9 has 1 only in col 1 (s1=72) and col 5 (s2=76)
  wCands[4]=[2,5,6]; // target R1C5 sees both 0 and 40
  const ww=verifiedGraphHint(progress,{domains,houses},{values:Array(81).fill(0),candidates:wCands},9,4,4);
  assert.equal(ww?.method,'w_wing');
  assert.match(ww.reason,/双候选翼格 R1C1、R5C5 均仅剩 \{1、2\}/);
  assert.match(ww.reason,/R9C1、R9C5|R9C5、R9C1/);
  assert.equal(ww.proof.kind,'chain');
  assert.equal(ww.proof.nodes.length,6);
  // Check weak-link endpoints in proof match actual peer relationships.
  const n1=ww.proof.nodes[1],n2=ww.proof.nodes[2],n3=ww.proof.nodes[3],n4=ww.proof.nodes[4];
  const sees=(a,b)=>Math.floor(a/9)===Math.floor(b/9)||a%9===b%9;
  assert.ok(sees(n1.cell,n2.cell),`Expected ${n1.cell} to see ${n2.cell}`);
  assert.ok(sees(n3.cell,n4.cell),`Expected ${n3.cell} to see ${n4.cell}`);
});

test('adaptCoreTeaching enriches fish, wing, chain, and colour reasons with cell coordinates',()=>{
  const preview=Array.from({length:81},()=>[1,2,3]);
  preview[0]=[1,2];preview[1]=[1,3];preview[9]=[2,3];

  const xwing=adaptCoreTeaching({
    strategy:'X-Wing Strategy',label:'X-Wing',previewCandidates:preview,
    step:{updates:[{index:18,eliminatedCandidate:1}],patternCells:[0,5,36,41]}
  },Array(81).fill(null),3);
  assert.match(xwing.step.reason,/数字 1 在第 1、5 行仅落在第 1、6 列/);
  assert.match(xwing.step.reason,/R1C1、R1C6、R5C1、R5C6/);

  const ywing=adaptCoreTeaching({
    strategy:'Y-Wing Strategy',label:'Y-Wing',previewCandidates:preview,
    step:{updates:[{index:10,eliminatedCandidate:3}],patternCells:[0,1,9]}
  },Array(81).fill(null),3);
  assert.match(ywing.step.reason,/枢纽格 R1C1\{1、2\}/);
  assert.match(ywing.step.reason,/R1C2\{1、3\}/);
  assert.match(ywing.step.reason,/R2C1\{2、3\}/);

  const chain=adaptCoreTeaching({
    strategy:'X-Chain Strategy',label:'X-Chain',previewCandidates:preview,
    step:{updates:[{index:20,eliminatedCandidate:1}],proof:{
      kind:'chain',
      nodes:[{cell:0,digit:1},{cell:1,digit:1},{cell:10,digit:1},{cell:11,digit:1}],
      edges:[{from:0,to:1,strong:true},{from:1,to:2,strong:false},{from:2,to:3,strong:true}]
    }}
  },Array(81).fill(null),4);
  assert.match(chain.step.reason,/推导链：R1C1\(1\) → R1C2\(1\) → R2C2\(1\) → R2C3\(1\)/);

  const colour=adaptCoreTeaching({
    strategy:'Simple Colouring Strategy',label:'Simple Colouring',previewCandidates:preview,
    step:{updates:[{index:20,eliminatedCandidate:1}],proof:{
      kind:'colour',
      nodes:[{cell:0,digit:1,colour:0},{cell:1,digit:1,colour:1}],
      edges:[{from:0,to:1,strong:true}]
    }}
  },Array(81).fill(null),4);
  assert.match(colour.step.reason,/强链色组：A\(R1C1\(1\)\) \/ B\(R1C2\(1\)\)/);

  const plain=adaptCoreTeaching({
    strategy:'W-Wing Strategy',label:'W-Wing',previewCandidates:preview,
    step:{updates:[{index:20,eliminatedCandidate:2}]}
  },Array(81).fill(null),4);
  assert.equal(plain.step.reason,'相同的双候选翼由一个数字的强链接连接，另一数字至少出现在一个翼格。');
});
