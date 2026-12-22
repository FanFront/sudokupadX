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
export function throneDomains(){
  // Each anchor is the last cell of the square of possible top-lefts.
  const slots=square(235).map(i=>square(235+3*(i-235)).map(square));
  // The long arrow leaves both gaps below row six. The short arrow
  // needs R5C5 outside the center. Both cells of each dot are occupied.
  const required=[...dots.flat(),240,390,439];
  const pairs=sums.filter(s=>s.length===3);
  let changed=true;
  while(changed){
    changed=false;
    for(const [k,options] of slots.entries()){
      slots[k]=options.filter(box=>{
        if(box.includes(490)&&box.includes(439))return false;
        // Look only at neighbours compatible with this one placement.
        // No need to choose eight more boxes to rule it out.
        const remaining=slots.map((opts,j)=>j===k?[box]:opts.filter(p=>p.every(i=>!box.includes(i))));
        if(remaining.some(opts=>!opts.length))return false;
        const all=remaining.flat();
        const can=i=>all.some(p=>p.includes(i));
        if(!required.every(can))return false;
        return pairs.every(([h,a,b])=>{
          if(can(a)&&can(b))return true;
          if(!can(a)&&!can(b))return false;
          // A lone endpoint would equal its center.
          const lone=can(a)?a:b;
          return all.some(p=>p.includes(lone)&&!p.includes(h));
        });
      });
      if(slots[k].length!==options.length)changed=true;
    }
  }
  return slots.map(opts=>opts.map(box=>box[0]));
}

// After local elimination only the top row and lower middle can move.
// Keep the geometry-only set available for independent rule checks.
export function throneLayouts(domains=throneDomains()){
  if(![3,4,5,6,8].every(k=>domains[k].length===1))return [];
  const fixed=domains.map(opts=>opts[0]),layouts=[];
  for(const left of domains[0])for(const middle of domains[1])for(const right of domains[2]){
    const upper=[left,middle,right].flatMap(square);
    if(new Set(upper).size!==27||!upper.includes(288))continue;
    for(const bottom of domains[7]){
      const tops=fixed.slice();
      tops.splice(0,3,left,middle,right);
      tops[7]=bottom;
      layouts.push(tops);
    }
  }
  return layouts;
}

export function throneCandidates(){
  const domains=throneDomains();
  // The whisper needs R8C5. If both R2C7 and R2C8 were absent,
  // the two red lines would repeat R3C9 in R4C10 and R5C10.
  domains[7]=domains[7].filter(top=>square(top).includes(589));
  return throneLayouts(domains).filter(tops=>
    square(tops[1]).includes(291)||square(tops[2]).includes(292));
}

// Use only committed digits, so undo immediately restores alternatives.
export function blockedUpper(tops,read){
  const has=(i,d)=>Number(read(i))===d;
  if(has(439,8)&&has(490,8)&&has(591,8)&&!square(tops[1]).includes(288))return true;
  // Without column seven, the top-right box must put 3 in column
  // eight. The whisper forces R4C8 low, but 1,2,4 are already visible.
  return !square(tops[1]).includes(291)&&!square(tops[2]).includes(291)&&has(387,1)&&has(386,2)&&
    has(493,3)&&has(594,3)&&has(692,4);
}

const geometry=[
  [4,[
    [[490,337,340,343,487,493,637,640,643],'从厅内左上角数，第 3、6、9 行与第 3、6、9 列有九个交点。任一连续三行或三列恰好遇到一个这样的编号，所以每宫必含一个交点，九个交点全被覆盖。'],
    [[490,540,590,640,690,740],'第 6 列穿过三个宫，共九格有数。圆头下方有五个箭身位置，四个不同的正数至少合计 10，超过圆头上限 9。全列仅有的两个空格都在下方。'],
    [[490,439,390,240,290,340,440],'前六格连续有数，所以上中宫占第 1～3 行，中央宫占第 4～6 行。左上短箭只有一格，与圆头同数，不能同宫。中央宫必须从第 6 列开始，避开第 5 列的箭尖。']
  ]],
  [3,[
    [[439,490,337,487],'短箭尖 R5C5 必须有数。中央宫从第 6 列开始，能覆盖箭尖的只剩左上宫或左中宫。'],
    [[439,337,386,387,487],'若左上宫伸到 R5C5，它只能占第 3～5 行、第 3～5 列。黑点左侧 R4C2 必须有数，覆盖它的左中宫就会在第 4 行第 3 列与左上宫重叠。'],
    [[439,487,386,387,437],'所以左中宫要覆盖 R5C5 和交点 R6C3，横跨第 3～5 列。黑点两格要由左上宫覆盖到第 4 行，左中宫只能从第 5 行开始。']
  ]],
  [5,[
    [[337,386,288],'左上红线中心 R3C3 与 R4C2 同宫，不能相等。它们之间的差由 R2C4 补足，所以 R2C4 必须有数。'],
    [[289,436,337,340],'左上宫最多到第 4 列。R5C2 在宫外，红线另一对要求 R2C5 有数。上中宫必须覆盖第 5 列，最远只能到第 7 列。'],
    [[343,292,394,392],'若右上宫向下错开，就必须避开中央宫，从第 9 列开始。此时 R2C8 空白，若 R4C10 也空白，两端之和为零。若有数，它会与同宫的 R3C9 相等。两种都不成立。右上宫从首行开始。'],
    [[394,292,343,493],'右中宫的列只能是第 9～11 列。若从第 5 行或更低开始，R4C10 就空白，R2C8 留空则两端之和为零，有数则与同宫的 R3C9 相等。因此右中宫从第 4 行开始。']
  ]],
  [8,[
    [[594,593,643,692],'右中宫止于第 6 行，黑点右侧 R8C10 只能在右下宫，不能等于同宫的红线中心 R9C9。故另一端 R10C8 必须有数。'],
    [[537,536,637,689],'左中宫占着 R7C3，左下宫若覆盖 R7C2 就会重叠。左下红线这一对只剩 R10C5，它必须有数。'],
    [[637,688,586,689],'若左下宫伸到第 5 列，R8C2 就在宫外，R10C4 被迫与同宫的中心 R9C3 相等。所以 R10C5 必须由下中宫覆盖。'],
    [[692,689,594,592],'下中宫要盖住第 5 列，就够不到第 8 列。右下宫必须同时容纳 R8C10 和 R10C8，起点锁定在 R8C8。']
  ]],
  [6,[
    [[544,592,643,691,689],'右中宫止于第 6 行，右下宫从 R8C8 开始，故 R7C10 留空。右下红线另一对只剩 R10C7，必须有数。结合 R10C5，下中宫只能占第 5～7 列。'],
    [[637,586,688],'左下宫只能从第 1 或 2 列开始。红线若只剩一端有数，它不能与中心同宫。第 1 列起步时，R10C4 没有归属，R8C2 要么空白，要么与中心同宫。'],
    [[586,637,688],'因此左下宫从第 2 列开始。要让 R8C2 和 R10C4 都有数，只能占第 8～10 行。']
  ]],
];

function outline(top){
  const x=top%50*2,y=Math.floor(top/50)*2,edges=[];
  for(const d of [0,2,4])for(const side of [0,6]){
    edges.push({a:[x+d,y+side],b:[x+d+2,y+side],color:'#2486b3'});
    edges.push({a:[x+side,y+d],b:[x+side,y+d+2],color:'#2486b3'});
  }
  return edges;
}

export function nextOutline(layouts,g,routes={}){
  const ink=new Set((g.penLines||[]).map(({a,b})=>penSegmentKey(a,b)));
  const prior=[];
  for(const [slot,steps] of [...geometry,[7],[0],[1],[2]]){
    const top=layouts[0][slot];
    if(!layouts.every(b=>b[slot]===top))continue;
    const lines=outline(top).filter(({a,b})=>!ink.has(penSegmentKey(a,b)));
    if(!lines.length){prior.push(slot);continue;}
    const group=square(top);
    const route=routes[slot];
    if(!route&&!steps&&slot!==1)return;
    const pages=route?.steps||steps?.map(([cells,text])=>({kind:'deduction',cells,text}))||[
      {kind:'deduction',cells:[337,386,288],text:'R3C3 与 R4C2 同宫，不能相等。红线要求 R3C3 为 R4C2 与 R2C4 之和，所以 R2C4 有数。'},
      {kind:'deduction',cells:[288,340],text:'左上宫止于第 3 列。只有上中宫能同时覆盖 R2C4 和交点 R3C6，正好占第 4～6 列。'}
    ];
    const conclusion=local(top)+' 到 '+local(group[8])+' 构成一个 3×3 宫。';
    const evidence=route?.evidence||pages[0].text;
    return {status:'region',level:4,cols:50,prior,group,mark:{type:'edge',lines},evidence,
      explanation:'坐标从王座厅左上角算起。'+(route?.summary||pages.map(p=>p.text).join(''))+conclusion,
      walks:[{region:group,label:route?.label||'宫界推导',steps:pages,conclusion}]};
  }
}
