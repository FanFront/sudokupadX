// Project only the clues needed for the opening. These deductions are
// checked against the live solver before they can become an edit.
import {iceRoutes} from './iceRoutes.js';

const page=(cells,text,traces)=>({kind:'deduction',cells,text,traces});
const pairColumn=[[38,47],[56,65]];
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
const same=(segment,cells)=>cells.length===segment.length&&cells.every(i=>segment.includes(i));
const contains=(route,cells)=>route.segments.some(s=>same(s,cells));
const ordered=(marks,i)=>marks.indexOf(i)+1;

function inspectRoutes(paths,checkPair=false){
  const routes=[...new Set(paths.map(p=>p.route))];
  return routes.map((route,k)=>{
    const traces=route.segments.slice().reverse().map(s=>s.slice().reverse());
    const steps=paths.filter(p=>p.route===route).map(({marks},j)=>{
      const a=ordered(marks,47),b=ordered(marks,42),c=ordered(marks,73);
      const reason=a<6?'R6C3 排第 '+a+'，但该段只能用 6～9。排除。':
        contains(route,[42,51])&&b<7?'R5C7 排第 '+b+'，这条路线要求它填 7 或 9。排除。':
        checkPair&&c===6?'R9C2 为 6 且 R6C3 为 7，R7C3 与 R8C3 无法凑到 15。排除。':
        '暂时保留。R3C8 排第 '+ordered(marks,25)+'，R9C2 排第 '+c+'。';
      return {kind:'assume',cells:marks,traces,waypoints:marks,
        text:'路线 '+(k+1)+'，排法 '+(j+1)+'。紫色数字为假设的路径点序号。'+reason};
    });
    return {label:'核对路线 '+(k+1),region:[71],steps,conclusion:'这条路线的路径点排法已列完。可切换路线或返回主推导。'};
  });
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
  const paths=routes.flatMap(route=>route.marks.map(m=>({route,marks:m.slice().reverse()})));
  if(!paths.every(({marks})=>[47,42,25,73].every(i=>marks.includes(i))))return result;
  const high=paths.filter(({marks})=>ordered(marks,47)>=6);
  const remaining=high.filter(({marks,route})=>!contains(route,[42,51])||ordered(marks,42)>=7);
  if(!remaining.length||!remaining.every(({marks})=>ordered(marks,25)===8))return result;
  const sample=high.find(({route})=>contains(route,[42,51]));
  if(!sample)return result;
  const steps=[
    page([47,42,25,73],'段和定为 15 后有 '+routes.length+' 条路线。沿起点向终点，在每行、列、宫各取一个非冰路径点，共 '+paths.length+' 种顺序。这四格在每种顺序中都是路径点。'),
    page([47,38,56,65],'第 3 列两段已占满 6～9。R6C3 必须至少是第 6 个路径点，剩 '+high.length+' 种顺序。',pairColumn),
    page([42,51],'若 R5C7 与 R6C7 单独成段，冰柱扣 1，两个数字就要合计 16。同宫互异，只能是 7 和 9。',[[42,51]]),
    {...page(sample.marks,'示例中 R5C7 排第 '+ordered(sample.marks,42)+'。所有这样成段的候选中，它都排在第 7 个之前，因此排除。',sample.route.segments.slice().reverse().map(s=>s.slice().reverse())),waypoints:sample.marks},
    page([25,0],'剩下 '+remaining.length+' 种顺序中，R3C8 都是终点之前的最后一个路径点。可切换上方路线逐一核对。')
  ];
  result.push({cell:25,digit:ordered(remaining[0].marks,25),label:'沿路数路径点',checks:inspectRoutes(paths),steps});
  if(!remaining.every(({marks})=>[5,6].includes(ordered(marks,73))&&[6,7].includes(ordered(marks,47))))return result;
  const last=remaining.filter(({marks})=>ordered(marks,73)!==6);
  if(last.length&&last.every(({marks})=>ordered(marks,73)===5))result.push({
    cell:73,digit:ordered(last[0].marks,73),label:'两段配对排除',checks:inspectRoutes(remaining,true),steps:[
      page([73,47],'逐条数剩下的路径点，R9C2 排第 5 或第 6，R6C3 排第 6 或第 7。'),
      page([73,47],'若 R9C2 排第 6，R6C3 就只能排第 7，两个路径点不能同号。'),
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
  25:'哪些格在每条路线中都是路径点？从起点数到这里。',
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
    cell===25?'第 3 列的两格段排除 R6C3 序号小于 6 的走法，再用 R5C7 所在段的和筛选。'+steps.at(-1).text:
    (steps.length>1?steps.at(-2).text:'')+steps.at(-1).text;
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt:prompts[cell],sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:reason+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...checks]}};
}
