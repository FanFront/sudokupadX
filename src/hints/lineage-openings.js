// Project only the clues needed for the opening. These deductions are
// checked against the live solver before they can become an edit.
import {iceRoutes} from './iceRoutes.js';

const page=(cells,text,traces)=>({kind:'deduction',cells,text,traces});
const pairColumn=[[38,47],[56,65]];
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
const same=(segment,cells)=>cells.length===segment.length&&cells.every(i=>segment.includes(i));
const contains=(route,cells)=>route.segments.some(s=>same(s,cells));
const ordered=(marks,i)=>marks.indexOf(i)+1;

// Every row contributes exactly one waypoint. Counting a whole row
// before/after a turn bounds its rank without choosing its precise cell.
export const ice='.1..3.2.11.2...131.1.1.12.1.1....111.....3..1.2.111121.1.1....121...1.......111..'.split('').map(x=>+x||0);
function waypointRows(ice){
  const cells=ice.flatMap((v,i)=>v?[]:[i]);
  const units=[i=>Math.floor(i/9),i=>i%9,i=>Math.floor(i/27)*3+Math.floor(i%9/3)];
  const fixed=new Set([0,71]);
  let available;
  for(let size=-1;size!==fixed.size;){
    size=fixed.size;
    available=cells.filter(i=>fixed.has(i)||![...fixed].some(j=>units.some(f=>f(i)===f(j))));
    for(const unit of units)for(let n=0;n<9;n++){
      const spots=available.filter(i=>unit(i)===n);
      if(spots.length===1)fixed.add(spots[0]);
    }
  }
  return Array.from({length:9},(_,n)=>available.filter(i=>units[0](i)===n));
}
const rows=waypointRows(ice);
const tracesFor=route=>route.segments.slice().reverse().map(s=>s.slice().reverse());
export function iceRank(route,cell){
  const path=tracesFor(route).flat(),at=path.indexOf(cell);
  const before=rows.filter(group=>group.every(i=>path.indexOf(i)<at));
  const after=rows.filter(group=>group.every(i=>path.indexOf(i)>at));
  return {before,after,min:before.length+1,max:9-after.length};
}
const positions={
  label:'哪些格必经',region:[71],steps:[
    page([0,71,45,47],'路径点只能在非冰格。第六行只有 R6C1、R6C3 可选，第一列已有终点，所以选 R6C3。'),
    page([0,10,12,13,14,18,20,22,25],'左上宫已有终点，第二行只能选上中宫。第三行要选右上宫，只有 R3C8 是非冰格。'),
    page([47,27,29,30,31,32],'左中宫已有 R6C3，第四行只能选中央宫。'),
    page([25,42,43,47,30,31,32],'第五行只剩右中宫。第八列已被 R3C8 占用，故选 R5C7。'),
    page([0,10,37,73],'第二列的 R2C2、R5C2 已被排除，只能选 R9C2。'),
    page([71,73,58,59],'右下宫已有起点，左下宫有 R9C2。第七行只能选下中宫的 R7C5 或 R7C6。')
  ],conclusion:'每行只数一次。即使路径点具体落在哪一格还没确定，也能先比较它们的先后。'
};

function counts(route,cell,side){
  const {before,after,min,max}=iceRank(route,cell);
  const groups=side==='before'?before:after;
  const labels=groups.map(g=>Math.floor(g[0]/9)+1).join('、');
  const text=side==='before'?'之前已经过第 '+labels+' 行的路径点，最早排第 '+min:'之后还要经过第 '+labels+' 行的路径点，最晚排第 '+max;
  const path=tracesFor(route).flat(),at=path.indexOf(cell);
  const trace=side==='before'?path.slice(0,at+1):path.slice(at);
  return page([cell,...groups.flat()],name(cell)+text+'。同一行的候选只算一次。',[trace]);
}
function iceOpening(){
  // Check each structural premise on every surviving geometry. No digit
  // assignment, selected route or winning orientation is stored here.
  const lastBox=iceRoutes.map(r=>r.segments.find(s=>s.length===5&&s.includes(71)&&
    s.every(i=>[60,61,69,70,71,79,80].includes(i))));
  if(lastBox.some(s=>!s)||!iceRoutes.every(r=>pairColumn.every(pair=>contains(r,pair))&&
     r.marks.every(m=>m[0]===0&&m[8]===71)))return [];
  const alternatives=[...new Map(lastBox.map(s=>[s.slice().sort().join(),s])).values()];
  const minimum=1+2+3+4+5,maximum=(9+8+7+6)/2;
  const routes=iceRoutes.filter(r=>r.total>=minimum&&r.total<=maximum);
  const detail=[
    page([0,71],'把穿过冰面的直线连成一条边。每个非冰格都要经过一次，只有两个端点能只接一条边。'),
    page([0,71],'按非冰格连通、每行列宫各一个路径点、各宫段可达到的和筛选，剩 '+iceRoutes.length+' 种路线与段和组合。端点都在 R1C1 和 R8C9，方向待定。'),
    ...alternatives.map((s,k)=>page(s,'右下宫的走法 '+(k+1)+'。这段经过五个非冰格，同宫互异，至少是 1＋2＋3＋4＋5＝15。',[s])),
    page(pairColumn.flat(),'第 3 列有两段，每段都是两个非冰格。四个数同列互异，最多 9＋8＋7＋6＝30。',pairColumn),
    page(pairColumn.flat(),'两段等和，每段至多 30÷2＝15。结合右下宫的下限，每段恰好是 15，第 3 列这四格用完 6、7、8、9。',pairColumn),
    page([71,0],'右下宫五格只能用 1～5。端点只能是 1 或 9，R8C9 在五格段内，所以是起点。')
  ];
  const result=[
    {cell:71,digit:1,label:'确定每段的和',steps:detail},
    {cell:0,digit:9,label:'确定终点',steps:[page([0,71],'两个端点分别是 1 和 9。R8C9 已经是起点，另一个端点 R1C1 必须是 9。')]}
  ];
  // Verify the row groups against the structural route data. Keep the
  // full generated set as a fallback if a puzzle revision changes it.
  if(!routes.length||!routes.every(r=>r.marks.length&&r.marks.every(m=>
    rows.every(group=>group.some(i=>m.includes(i))))))return result;
  const pairs=routes.filter(r=>contains(r,[42,51]));
  const rest=routes.filter(r=>!pairs.includes(r));
  const early=rest.filter(r=>iceRank(r,47).max<6);
  const kept=rest.filter(r=>!early.includes(r));
  if(!pairs.length||!early.length||kept.length!==2||!pairs.every(r=>iceRank(r,42).max<=6)||
    !kept.every(r=>iceRank(r,25).min===8&&iceRank(r,25).max===8))return result;
  const steps=[
    page([47,25,42,73],'先标出四个必经路径点。切换「哪些格必经」可核对。接下来每行只数一次，不必先定出全部九格。'),
    page([42,51],'有 '+pairs.length+' 条路线让 R5C7 与 R6C7 单独成段。冰柱扣 1，两格要凑 16，只能用 7 和 9。',[[42,51]]),
    page([42,71,0],'这些路线在 R5C7 之后都至少还要经过三个路径点。它最晚排第 6，填不了 7 或 9。'),
    page([47,38,56,65],'第三列两段用完 6～9，R6C3 最早排第 6。另有 '+early.length+' 条路线过早经过它，也排除。',pairColumn),
    page([25,0],'剩下两条路线中，经过 R3C8 后只剩终点这一个路径点。因此 R3C8 排第 8。')
  ];
  const checks=[positions,
    {label:'数 R5C7 后面的点',region:[42],steps:pairs.map(r=>counts(r,42,'after')),conclusion:'最晚排第 6，所以不能单独与 R6C7 成段。'},
    {label:'数 R6C3 后面的点',region:[47],steps:early.map(r=>counts(r,47,'after')),conclusion:'到得太早，无法填 6～9。'},
    {label:'最后两条路线',region:[25],steps:kept.map(r=>counts(r,25,'after')),conclusion:'两条路线都只剩一个路径点。'}];
  result.push({cell:25,digit:8,label:'从终点倒数',checks,steps});
  if(!kept.every(r=>{
    const a=iceRank(r,73),b=iceRank(r,47);
    const path=tracesFor(r).flat();
    return a.min===5&&a.max===6&&b.min===6&&b.max===7&&
      [1,4,6,7].every(k=>a.before.includes(rows[k]))&&
      !path.slice(path.indexOf(73)+1,path.indexOf(47)).some(i=>rows.flat().includes(i))&&
      path.indexOf(73)<path.indexOf(47);
  }))return result;
  const last=kept.flatMap(route=>route.marks.map(m=>({route,marks:m.slice().reverse()})))
    .filter(({marks})=>ordered(marks,73)===5);
  if(last.length)result.push({
    cell:73,digit:5,label:'两段配对排除',checks:kept.map((r,k)=>({
      label:'路线 '+(k+1)+' 的先后',region:[73],steps:[counts(r,73,'before'),counts(r,73,'after'),
        counts(r,47,'before'),counts(r,47,'after')],conclusion:'R9C2 是第 5 或 6 个，R6C3 是第 6 或 7 个。'
    })),steps:[
      page([71,58,59,42,12,13,14,73],'R9C2 前面已有起点、第七行、第五行和第二行的路径点。只有第四行的点可能在它前面或后面，所以它排第 5 或 6。'),
      page([73,47],'R6C3 紧接在 R9C2 后面，两点之间没有其他路径点。若 R9C2 排第 6，R6C3 就排第 7。'),
      page([56,65,73,47],'R7C3 与 R8C3 同段和为 15，只能是 6＋9 或 7＋8。左下宫已有 6，第 3 列已有 7，两种都不行。',[pairColumn[1]]),
      page([73],'所以 R9C2 只能是第 5 个路径点。')
    ]});
  if(result.length===4)result[3].survivors=last;
  return result;
}

// Project the four short hooks onto their three possible distances.
// Column 4 cannot contain another copycat. Only one of the two right
// corners of box 5 can be the copycat.
function hookOpening(){
  const small=[1,2,3],cases=[];
  for(const a of small)for(const b of small)for(const c of small){
    if(new Set([a,b,c]).size!==3)continue;
    for(const copy of [32,50]){
      const top=copy===32?b:c;
      // Up 1 makes the tail equal to the black-dot neighbour (2);
      // up 3 lands on another short hook. Both tails must exceed 3.
      if(top===1||top===3)continue;
      // Down 1 lands on 2*b, down 2 on c. Neither can exceed 3.
      if(b===1||b===2)continue;
      cases.push({30:a,48:b,66:c,57:2*b,32:top,copy});
    }
  }
  const setup=[
    page([12,30,48,66],'R2C4 是题给模仿格，第 4 列其他格都读自身数字。R4C4、R6C4、R8C4 的抓钩最多走三格，三格恰好用完 1、2、3。'),
    page([30,32,48,50],'中央宫四角抓钩的距离都不超过 3。四格不能都填 1～3，所以必须有一个模仿格。第 4 列已排除，只可能在右上或右下角。'),
    page([31,49,30,32,48,50],'其余三个角用完 1、2、3，两支抓钩的尾格 R4C5、R6C5 都不是模仿格，所以至少为 4。')
  ];
  const down=[
    page([48,57,49],'若 R6C4 为 1，向下一格落在 R7C4。黑点使它为 2，与至少为 4 的尾格 R6C5 不等。',[[48,57]]),
    page([48,66,49],'若 R6C4 为 2，落在 R8C4。这里也只能填 1～3，仍然不够大。所以只能向下走三格。',[[48,57,66]])
  ];
  const up=[
    page([32,23,31],'R4C6 若向上走一格，黑点使 R3C6 的数值为 2，无法匹配尾格 R4C5。',[[32,23]]),
    page([32,5,12],'若走三格，会落在 R1C6。上中宫已有 R2C4 这个模仿格，R1C6 只能读自己的短抓钩距离，最多 3。',[[32,23,14,5]]),
    page([32,48,50],'所以 R4C6 的数值为 2。若它是模仿格，会读到 R6C4 的 3。因此它本身填 2，模仿格在 R6C6。')
  ];
  const proofs=[
    [48,'向下抓钩',[...setup,...down]],
    [57,'黑点翻倍',[page([48,57,12],'第 4 列的模仿格在 R2C4。R6C4 填 3，黑点另一端只能是它的两倍。')]],
    [32,'向上抓钩',[...setup,...up]],
    [30,'中央宫余数',[page([30,48,32,12],'R4C4 的短抓钩只能取 1～3，且它不是模仿格。同宫已有 2 和 3，只剩 1。')]],
    [66,'第 4 列余数',[page([66,30,48,12],'R8C4 读取自身的短抓钩距离，最多 3。同列已有 1 和 3，只剩 2。')]]
  ];
  return proofs.filter(([i])=>cases.length&&cases.every(c=>c[i]===cases[0][i]))
    .map(([cell,label,steps])=>({cell,label,steps,digit:cases[0][cell]}));
}

const openings={'stalking-the-freezer':iceOpening(),'through-the-ringer':hookOpening()};
export const iceSurvivors=openings['stalking-the-freezer'].at(-1)?.survivors||[];

const prompts={
  71:'比较右下宫五格段的最小和与第 3 列两段的最大和。',
  0:'回到另一端，按路径点顺序判断它的数字。',
  25:'每行只数一个路径点。试从终点倒数，哪些转弯来得太早？',
  73:'对照左下宫和第 3 列，看看哪些数字对能凑齐段和。',
  48:'数一数中央宫四角的抓钩最多能走几格，再看尾格还能填什么。',
  57:'先找第 4 列的模仿格，再看黑点两端的倍数关系。',
  32:'把向上抓钩的三个落点与尾格能取的数字逐一比较。',
  30:'检查中央宫的短抓钩已经用掉了哪些数字。',
  66:'检查第 4 列的短抓钩还缺哪个数字。'
};

export function openingHint(key,start,board,focus){
  const first=openings[key]?.find(o=>start[o.cell]===511);
  if(!first||focus>=0&&focus!==first.cell)return;
  const {cell,digit,label,steps,checks=[]}=first;
  if(board[cell]!==1<<(digit-1))return;
  const conclusion=name(cell)+' 填 '+digit+'。';
  const reason=cell===48?'中央宫三个普通短抓钩用完 1～3，尾格至少为 4。走一格会落在 2，走两格会落在 1～3，只能走三格。':
    cell===32?'尾格至少为 4。走一格落在 2，走三格落在最多为 3 的短抓钩上。'+steps.at(-1).text:
    cell===25?'R5C7 若在两格段里就要填 7 或 9，却最晚排第 6。再排除过早经过 R6C3 的路线。'+steps.at(-1).text:
    (steps.length>1?steps.at(-2).text:'')+steps.at(-1).text;
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt:prompts[cell],sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:reason+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...checks]}};
}
