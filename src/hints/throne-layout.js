import {penSegmentKey} from '../pen-lines.js';

const nine=Array.from({length:9},(_,i)=>i);
export const square=top=>nine.map(i=>top+Math.floor(i/3)*50+i%3);
export const local=i=>'厅内 R'+(Math.floor(i/50)-3)+'C'+(i%50-34);
export const sums=[[490,439],[490,539,588],[490,540,590,640,690,740],
  [337,288,386],[337,289,436],[343,292,394],[343,291,444],
  [637,586,688],[637,536,689],[643,594,692],[643,544,691]];
export const dots=[[386,387],[593,594]];

// Every interval of three consecutive coordinates contains one multiple
// of three. Thus the boxes biject to the nine intersections, even when
// their upper left corners are staggered. Generate positions, never read
// the puzzle's hidden regions, cage totals or completion.
export function throneLayouts(){
  const anchors=square(235).map(i=>235+3*(i-235)+102);
  const options=anchors.map(a=>square(a-102));
  const used=new Int8Array(750).fill(-1),tops=[],layouts=[];
  function fits([head,...tail]){
    const occupied=tail.filter(i=>used[i]>=0);
    if(!occupied.length)return false;
    if(occupied.length>1)return true;
    const [i]=occupied;
    // A lone summand equals its head, so they cannot see one another.
    return used[i]!==used[head]&&i%50!==head%50&&Math.floor(i/50)!==Math.floor(head/50);
  }
  // Column 6 crosses three boxes. At most three of the five shaft
  // positions can be occupied (1+2+3+4 > 9). Both gaps are below R6.
  const order=[1,4,3,0,5,2,6,7,8];
  function place(k){
    if(k===9){
      if(dots.flat().every(i=>used[i]>=0)&&sums.every(fits))layouts.push(tops.slice());
      return;
    }
    const slot=order[k];
    for(const top of options[slot]){
      const box=square(top);
      if(box.some(i=>used[i]>=0))continue;
      if(slot===1&&!box.includes(240))continue;
      if(slot===4&&(!box.includes(390)||box.includes(439)))continue;
      for(const i of box)used[i]=slot;
      tops[slot]=top;
      // Once both left boxes are placed, no other box can reach C2.
      if(slot!==0||used[386]>=0&&used[439]>=0)place(k+1);
      for(const i of box)used[i]=-1;
    }
  }
  place(0);
  return layouts;
}

const geometry=[
  [4,[490,439,540,590,640,690,740],[
    '从厅内左上角数，第 3、6、9 行与第 3、6、9 列有九个交点。任一连续三行或三列恰好遇到一个这样的编号，所以每宫必含一个交点，九个交点全被覆盖。',
    '第 6 列穿过三个宫，共九格有数。圆头下方有五个箭身位置，四个不同的正数至少合计 10，超过圆头上限 9。全列仅有的两个空格都在下方。',
    '前六格连续有数，所以上中宫占第 1～3 行，中央宫占第 4～6 行。左上短箭只有一格，与圆头同数，不能同宫。中央宫必须从第 6 列开始，避开第 5 列的箭尖。'
  ]],
  [3,[439,386,387,490],[
    '短箭尖 R5C5 必须有数。中央宫从第 6 列开始，能覆盖箭尖的只剩左上宫或左中宫。',
    '若左上宫伸到 R5C5，它只能占第 3～5 行、第 3～5 列。黑点左侧 R4C2 必须有数，覆盖它的左中宫就会在第 4 行第 3 列与左上宫重叠。',
    '所以左中宫要覆盖 R5C5 和交点 R6C3，横跨第 3～5 列。黑点两格要由左上宫覆盖到第 4 行，左中宫只能从第 5 行开始。'
  ]],
  [5,[337,288,386,343,292,394,390],[
    '左上红线中心 R3C3 与 R4C2 同宫，不能相等。它们之间的差由 R2C4 补足，所以 R2C4 必须有数。',
    '左上宫最多到第 4 列。R5C2 在宫外，红线另一对要求 R2C5 有数。上中宫必须覆盖第 5 列，最远只能到第 7 列。',
    '若右上宫向下错开，就必须避开中央宫，从第 9 列开始。此时 R2C8 空白，若 R4C10 也空白，两端之和为零；若有数，它会与同宫的 R3C9 相等。两种都不成立。右上宫从首行开始。',
    '右中宫的列只能是第 9～11 列。若从第 5 行或更低开始，R4C10 就空白，R2C8 留空则两端之和为零，有数则与同宫的 R3C9 相等。因此右中宫从第 4 行开始。'
  ]],
  [8,[593,594,643,692,586,688,637],[
    '右中宫止于第 6 行，黑点右侧 R8C10 只能在右下宫，不能等于同宫的红线中心 R9C9。故另一端 R10C8 必须有数。',
    '左下红线也要成立。左中宫占着 R7C3，左下宫若覆盖 R7C2 就会与它重叠。故 R7C2 留空，故 R10C5 必须有数。下中宫若伸到第 8 列，就盖不到第 5 列。左下宫若伸到第 5 列，会使 R10C4 与中心同宫且 R8C2 无数，导致 R10C4 与中心相等。',
    '因此 R10C8 不能由下中宫覆盖。右下宫必须同时容纳 R8C10 和 R10C8，起点锁定在 R8C8。'
  ]],
  [6,[643,544,691,689,637,586,688],[
    '右中宫止于第 6 行，右下宫从 R8C8 开始，故 R7C10 留空。右下红线另一对只剩 R10C7，必须有数。结合 R10C5，下中宫只能占第 5～7 列。',
    '左下宫只能从第 1 或 2 列开始。红线若只剩一端有数，它不能与中心同宫。第 1 列起步时，R10C4 没有归属，R8C2 要么空白，要么与中心同宫。',
    '因此左下宫从第 2 列开始。要让 R8C2 和 R10C4 都有数，只能占第 8～10 行。'
  ]]
];

function outline(top){
  const x=top%50*2,y=Math.floor(top/50)*2,edges=[];
  for(const d of [0,2,4])for(const side of [0,6]){
    edges.push({a:[x+d,y+side],b:[x+d+2,y+side],color:'#2486b3'});
    edges.push({a:[x+side,y+d],b:[x+side,y+d+2],color:'#2486b3'});
  }
  return edges;
}

export function nextOutline(layouts,g,proofs=[],routes={}){
  const ink=new Set((g.penLines||[]).map(({a,b})=>penSegmentKey(a,b)));
  const prior=[];
  for(const [slot,sources,steps] of [...geometry,[7],[0],[1],[2]]){
    const top=layouts[0][slot];
    if(!layouts.every(b=>b[slot]===top))continue;
    const lines=outline(top).filter(({a,b})=>!ink.has(penSegmentKey(a,b)));
    if(!lines.length){prior.push(slot);continue;}
    const group=square(top);
    const region=group;
    const route=routes[slot];
    if(route){
      const {label,evidence,steps:pages}=route;
      const conclusion=local(top)+' 到 '+local(group[8])+' 构成一个 3×3 宫。';
      return {status:'region',level:4,cols:50,prior,group,mark:{type:'edge',lines},evidence,
        explanation:'坐标从王座厅左上角算起。'+route.summary+conclusion,
        walks:[{region,label,steps:pages,conclusion}]};
    }
    const walks=steps?[{region,label:'宫界推导',steps:steps.map(text=>({kind:'deduction',cells:sources,text}))}]:
      proofs.filter(path=>path.tops[slot]!==top&&prior.every(k=>path.tops[k]===layouts[0][k]))
        .map(path=>({...path,region:square(path.tops[slot])}));
    const conclusion=local(top)+' 到 '+local(group[8])+' 构成一个 3×3 宫。';
    const evidence=steps?.[0]||({
      7:'左中宫占着 R7C5，下中宫最早从第 8 行开始。它要同时覆盖第 9、10 行，只能从第 8 或 9 行开始。试从第 9 行开始，耳语线会跳过 R8C5。逐格核对书本指向、箭头及三条视线。',
      0:'左上宫覆盖第 4 行黑点，只能从 R2C1 或 R2C2 开始。若从第 2 列开始，它就占到第 4 列。上中宫要覆盖 R2C5，只能从第 5 列开始，右上宫只剩两个起点。',
      1:'左上宫已占第 1～3 列，R2C4 必须有数，否则左上红线会在同宫重复数字。上中宫只能从第 4 列开始。',
      2:'上中宫止于第 6 列。右上宫有三个可能的起点，分别在第 7、8、9 列。用已填数字、耳语和三条视线检查后两种。'
    })[slot];
    if(!walks.length&&slot===1){
      walks.push({region,label:'宫界推导',steps:[
        {kind:'deduction',cells:[337,386,288],text:'R3C3 与 R4C2 同宫，不能相等。红线要求 R3C3 为 R4C2 与 R2C4 之和，所以 R2C4 有数。'},
        {kind:'deduction',cells:[288,340],text:'左上宫止于第 3 列。只有上中宫能同时覆盖 R2C4 和交点 R3C6，正好占第 4～6 列。'}
      ]});
    }
    const conflicts=walks.map(w=>w.steps.find(e=>e.kind==='conflict')?.text).filter(Boolean);
    const comparisons=walks.length===2&&walks.every(w=>w.steps.at(-1).kind==='conflict'&&
      !w.steps.some(e=>e.kind==='split'));
    const why=steps?.slice(1).join('')||(comparisons?
      walks.map(w=>'若从 '+local(w.region[0])+' 开始，'+w.steps.at(-1).text).join(''):conflicts.length?
      '另外 '+walks.length+' 种排法均产生矛盾。'+
      (new Set(conflicts).size===1?'共同矛盾是':'例如第一种排法有一条分支会导致')+
      conflicts[0]+'可在「看推导」逐一复核。':'');
    return {status:'region',level:4,cols:50,prior,group,mark:{type:'edge',lines},evidence,
      explanation:'坐标从王座厅左上角算起。'+evidence+why+conclusion,
      walks:walks.map((w,i)=>({...w,conclusion:i===walks.length-1?conclusion:'此布局已排除。继续检查下一种排法。'}))};
  }
}
