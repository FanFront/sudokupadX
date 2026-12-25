import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateClassicTactics} from '../src/hints/classic-tactics.js';
import {findDeepPropagatedHint} from '../src/hints/domain-propagation.js';
import {replayBoard} from '../src/hints/replay-board.js';

function make9x9(candidatesMap={}){
  const puzzle={rows:9,cols:9,cells:Array.from({length:81},()=>({given:null}))};
  const progress={visible:Array(81).fill(true),cells:Array.from({length:81},()=>({value:null,center:[],corner:[]}))};
  const domains=Array(81).fill(9);
  const houses=[];
  for(let r=0;r<9;r++)houses.push({kind:'row',n:9,cells:Array.from({length:9},(_,c)=>r*9+c),description:'第 '+(r+1)+' 行'});
  for(let c=0;c<9;c++)houses.push({kind:'col',n:9,cells:Array.from({length:9},(_,r)=>r*9+c),description:'第 '+(c+1)+' 列'});
  for(let b=0;b<9;b++){
    const br=Math.floor(b/3)*3,bc=(b%3)*3;
    houses.push({kind:'box',n:9,cells:Array.from({length:9},(_,k)=>(br+Math.floor(k/3))*9+(bc+k%3)),description:'第 '+(b+1)+' 宫'});
  }
  const sectors=[{top:0,left:0,width:9,height:9}];
  const candidates=Array.from({length:81},(_,i)=>candidatesMap[i]||[1,2,3,4,5,6,7,8,9]);
  const state={values:Array(81).fill(0),candidates,peers:Array.from({length:81},()=>[]),assumed:false};
  return {puzzle,progress,domains,houses,sectors,state};
}

test('classic-tactics names exact cells and base/cover lines for subsets, locked candidates, and x-wing',()=>{
  // Naked pair {1,2} in R1C1 (0), R1C2 (1); R1C3 (2) has {1,2,3}
  {
    const {puzzle,progress,domains,houses,sectors,state}=make9x9({
      0:[1,2],1:[1,2],2:[1,2,3]
    });
    const out=[];
    evaluateClassicTactics({puzzle,progress,domains,houses,sectors,state,tier:2,
      add:(method,cell,removed,remaining,sources,reason)=>out.push({method,cell,removed,reason})});
    const naked=out.find(s=>s.method==='naked_subset'&&s.cell===2);
    assert.ok(naked,'Expected naked_subset on R1C3');
    assert.match(naked.reason,/R1C1、R1C2/);
    assert.doesNotMatch(naked.reason,/这 2 格/);
  }
  // Hidden pair {7,8} in R1C1 (0), R1C2 (1)
  {
    const map={0:[1,7,8],1:[2,7,8]};
    for(let c=2;c<9;c++)map[c]=[1,2,3,4,5,6,9];
    const {puzzle,progress,domains,houses,sectors,state}=make9x9(map);
    const out=[];
    evaluateClassicTactics({puzzle,progress,domains,houses,sectors,state,tier:2,
      add:(method,cell,removed,remaining,sources,reason)=>out.push({method,cell,removed,reason})});
    const hidden=out.find(s=>s.method==='hidden_subset'&&s.cell===0);
    assert.ok(hidden,'Expected hidden_subset on R1C1');
    assert.match(hidden.reason,/R1C1、R1C2/);
    assert.doesNotMatch(hidden.reason,/只会出现在这些格/);
  }
  // Locked candidate digit 5 in box 1 restricted to row 1 (R1C1, R1C2)
  {
    const map={};
    for(let r=1;r<3;r++)for(let c=0;c<3;c++)map[r*9+c]=[1,2,3,4,6,7,8,9];
    map[2]=[1,2,3,4,6,7,8,9];
    const {puzzle,progress,domains,houses,sectors,state}=make9x9(map);
    const out=[];
    evaluateClassicTactics({puzzle,progress,domains,houses,sectors,state,tier:2,
      add:(method,cell,removed,remaining,sources,reason)=>out.push({method,cell,removed,reason})});
    const locked=out.find(s=>s.method==='locked_candidate'&&s.removed.includes(5));
    assert.ok(locked,'Expected locked_candidate for 5');
    assert.match(locked.reason,/R1C1、R1C2/);
  }
  // X-Wing on digit 9 in rows 1 and 4, columns 2 and 5
  {
    const map={};
    for(let r=0;r<9;r++)for(let c=0;c<9;c++){
      if((r===0||r===3)&&c!==1&&c!==4)map[r*9+c]=[1,2,3,4,5,6,7,8];
    }
    const {puzzle,progress,domains,houses,sectors,state}=make9x9(map);
    const out=[];
    evaluateClassicTactics({puzzle,progress,domains,houses,sectors,state,tier:3,
      add:(method,cell,removed,remaining,sources,reason)=>out.push({method,cell,removed,reason})});
    const xw=out.find(s=>s.method==='x_wing'&&s.removed.includes(9));
    assert.ok(xw,'Expected x_wing on 9');
    assert.match(xw.reason,/第 1、4 行中的 9 只落在第 2、5 列/);
    assert.match(xw.reason,/R1C2、R1C5、R4C2、R4C5/);
    assert.doesNotMatch(xw.reason,/2 条行或列/);
  }
});

test('findDeepPropagatedHint prints concrete causal prerequisites and safe region walks without boilerplate prefix',()=>{
  // R1C1={1,2}, R1C2={1,2} -> naked pair eliminates 1,2 from R1C3={1,2,3} => R1C3=3.
  // R1C4={3,4} and R1C5={4,5} both contain 4, so R1C4 is NOT a hidden single initially;
  // it requires R1C3=3 first.
  const {puzzle,progress,domains,houses,sectors,state}=make9x9({
    0:[1,2],1:[1,2],2:[1,2,3],3:[3,4],4:[4,5],5:[5,6],6:[7],7:[8],8:[9]
  });
  for(const [i,v] of [[6,7],[7,8],[8,9]]){
    state.values[i]=v;
    puzzle.cells[i].given=String(v);
  }
  const res=findDeepPropagatedHint({
    puzzle,progress,domains,houses,sectors,state,activeRules:[],tier:2,focus:3,allowGraph:false
  });
  assert.ok(res?.step,'Expected deep propagated step');
  assert.equal(res.step.cell,3);
  assert.doesNotMatch(res.step.reason,/经多轮联合推理|多轮联合推理后/);
  assert.match(res.step.reason,/先推得 R1C3＝3/);
  assert.ok(Array.isArray(res.step.walks)&&res.step.walks.length>=1);
  assert.equal(replayBoard(res.step.walks[0],0).size,0);
  const last=replayBoard(res.step.walks[0],res.step.walks[0].steps.length-1);
  assert.equal(last.get(3).digit,4);
});

test('findDeepPropagatedHint omits chain prefix for direct 1-step deduction',()=>{
  const map={0:[1,2],1:[1,2],2:[1,2,3]};
  const {puzzle,progress,domains,houses,sectors,state}=make9x9(map);
  const res=findDeepPropagatedHint({
    puzzle,progress,domains,houses,sectors,state,activeRules:[],tier:2,focus:2,allowGraph:false
  });
  assert.ok(res?.step);
  assert.doesNotMatch(res.step.reason,/多轮联合推理/);
});
