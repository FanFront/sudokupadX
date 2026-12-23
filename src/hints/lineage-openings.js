// Project only the clues needed for the opening. These deductions are
// checked against the live solver before they can become an edit.
import {ice,endpointProof} from './iceEndpoints.js';
import {iceRoutes as getIceRoutes} from './ice-geometry.js';

const page=(cells,text,traces)=>({kind:'deduction',cells,text,traces});
const link=[73,74,75,66,65,56,47];
const pairColumn=[[38,47],[56,65]];
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
const same=(segment,cells)=>cells.length===segment.length&&cells.every(i=>segment.includes(i));
const contains=(route,cells)=>route.segments.some(s=>same(s,cells));
const ordered=(marks,i)=>marks.indexOf(i)+1;

export {ice};
const endpoints=endpointProof();
const tracesFor=route=>route.segments.slice().reverse().map(s=>s.slice().reverse());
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

// Explain the forced connections in the same order as the player needs
// them. Both central turns are possible until the fifth row resolves.
const upperBox={label:'上中宫为什么不能分三段',region:[12,22,25],steps:[
  page([20,29,18,27],'R3C3 不能接 R4C3，否则左侧四格自成闭环。两格都只能向右接。',[[20,19,18,27,28,29,20]]),
  page([29,30,12],'R4C4 已接左边。再向上接 R2C4 就会在中央宫单独成段，一格凑不到 15。',[[29,30,21,12]]),
  page([10,12,13,14,32],'R2C4 左边已接，不能向上或向下，只能向右。R2C6 上方已接满，也只能向左和向下。',[[10,11,12,13,14,23,32]]),
  page([20,22,31],'R3C5 左边已接，上方 R2C5 也接满了。若向下，宫内就多出 R3C4、R3C5 这段。',[[20,21,22,31]]),
  page([3,4,5,12,13,14,21,22,23],'三段加回冰柱需要 18＋16＋16＝50。九格各走一次只有 45，所以不能向下。',[[3,4,5],[12,13,14,23],[21,22]]),
  page([25,22,20,29,30],'R3C5 只能向右接 R3C8。从第 8 个点倒走，经过左侧来到 R4C4。',[[25,24,23,22,21,20,19,18,27,28,29,30]])
],conclusion:'R3C8 与 R4C4 之间没有其他路径点。'};
const centralTurn={label:'第 7 个点在哪一行',region:[30,31,39,40],steps:[
  page([30,39,38,47],'从 R4C4 倒走，若向下，接下来就到第 6 个点 R6C3。',[[30,39,38,47]]),
  page([30,31,32,14,73,47],'若向右再向右，R4C6 会把路径带到上中宫，在经过第 6 个点之前就会到达第 5 个点 R9C2，顺序不对。',[[30,31,32,23,14,13,12,11,10,19,28,37,36,45,54,63,72,73]]),
  page([30,31,40,39,38,47],'R4C5 上方已接满，只能往下。R5C4 左边已接，上下都接满，必须接 R5C5。',[[30,31,40,39,38,47]]),
  page([30,31,40,39,42],'第五行的路径点已锁在 R5C7，不能在这两条接线里。第 7 个点只能在 R4C4 或 R4C5。',[[30,39],[30,31,40,39]])
],conclusion:'第四行的 7 在中央宫。'};
export const iceTurnChecks=[upperBox,centralTurn,{
  label:'为什么不能绕到 R4C5',region:[42,30,31],steps:[
    page([30,31,40,39],'沿绕行接法，R5C5 左边和上边都接满，不能再向右接 R5C7。',[[30,31,40,39]]),
    page([25,43,61,42],'R3C8 已经接满。R5C8 只能向左、向下，接通 R5C7 和 R7C8。',[[42,43,52,61]]),
    page([42,60,61],'R5C7 向右之外只能向下接 R7C7。R7C8 不能再接 R7C7，否则形成闭环。',[[42,43,52,61,60,51,42]]),
    page([71,80,79,70,61,43,42],'于是 R7C8 必须向下接 R8C8。从起点走来，下一个路径点就是 R5C7，它会是 2。但 R5C7 已填 3。',[[71,80,79,70,61,52,43,42]])
  ],conclusion:'排除绕行，R4C4 直接接 R5C4。'
}];

function iceOpening(){
  if(!endpoints)return [];
  const lowerLeft={label:'左下宫为什么分成五格和两格',region:[54,56,63,65,72,73,74],steps:[
    page([54,63,72,73],'R9C1 不是端点，必须向上穿过冰面到 R7C1，向右接 R9C2。',[[54,63,72,73]]),
    page([54,63,72,73,64,55],'R9C2 向上就要穿过两格冰。此时 R7C1 不能再向右接 R7C3，七格互异加一次交叉，至少 28＋1－5＝24，超过 21。',[[56,55,54,63,72,73,64,55]]),
    page([56,65,74],'这时余下三格必须连成一段，拆开必有单格，凑不到 10。九格正好各走一次，扣掉冰柱后 45－2－1－1＝41，不能平分。',[[54,63,72,73,64,55],[56,65,74]]),
    page([54,63,72,73,74],'所以 R9C2 向右。R7C1 不能横穿冰面再接 R7C3，否则七格至少 28－3＝25。',[[56,55,54,63,72,73,74]]),
    page([56,65,74],'R7C3 不能单独成段，必须接 R8C3。再接 R9C3 会把七格串成一段，至少 28－2＝26。',[[54,63,72,73,74,65,56]]),
    page([54,63,72,73,74,56,65],'因此左下宫固定为五格段和两格段。R7C3 与 R8C3 合计等于段和。',[[54,63,72,73,74],[56,65]])
  ],conclusion:'第 3 列下方的两格段已确定。'};
  const right={label:'右下宫为什么是五格段',region:[60,61,69,70,71,78,79,80],steps:[
    page([56,65],'左下宫已有两格段，两个不同数字最多 9＋8＝17。所有宫的段和都不超过 17。',[pairColumn[1]]),
    page([71,80,79],'R9C9 不是端点，只有两条边，必须接 R8C9 和 R9C8。R8C9 是端点，不能再接 R8C8。',[[71,80,79]]),
    page([79,78,70,61,69],'若 R9C8 向左，R8C8 就只能接上方和左侧。R7C7 不能单独成段，必须接入这三格，且不能闭环。',[[71,80,79,78],[61,70,69]]),
    page([60,61,69,70,71,78,79,80],'这样两段共用八个不同的格子，合计至少 1 到 8 的和减一根冰柱，即 36－1＝35。两段最多 17×2＝34。'),
    page([71,80,79,70,61,69],'因此 R9C8 必须向上。R8C8 再接上方或左侧，已有五格。余下两格不能落单，也不能全接上，七格至少 28。',[[71,80,79,70,61],[71,80,79,70,69]]),
    page([71,80,79,70],'这五格都没有冰柱，至少 1＋2＋3＋4＋5＝15。结合左下宫的上限，段和只能是 15、16 或 17。')
  ],conclusion:'右下宫端点所在段恰有五格，段和在 15～17 之间。'};
  const middle=[27,28,29,36,37,38,45,46,47];
  const crossing={label:'左中宫哪里必须交叉',region:middle,steps:[
    page([10,11,19,28,37],'R2C2 不是端点，只能向右和向下。向下直穿 R4C2，所以 R4C2 至少经过一次。',[[12,11,10,19,28,37]]),
    page([28,46,73],'左中宫只有两格冰。R9C2 的两条边已经接满，R6C2 不能纵穿，只能横穿或空着。',[[72,73,74],[45,46,47]]),
    page(middle,'每段 15～17。两段最多 34，三段至少 45。整宫各段合计不可能在 35～44 之间。'),
    page(middle,'若 R4C2 只走一次，R6C2 也走一次，九格全用，扣掉冰柱后是 45－1－2＝42。'),
    page(middle.filter(i=>i!==46),'若只漏掉 R6C2，八格数字和在 36～44 之间。R4C2 扣 1 后剩 35～43，仍不可能。'),
    page([27,28,29,37],'所以 R4C2 要走两次，横向连接 R4C1 和 R4C3，纵向接到 R5C2。',[[27,28,29],[19,28,37]])
  ],conclusion:'横向与纵向在 R4C2 交叉，计算时两次都要扣 1。'};
  const thirdColumn={label:'第 3 列的另一对',region:middle,steps:[
    page([18,27,0,20],'R3C1 若不向下出宫，就必须同时接 R1C1 和 R3C3。R1C1 是端点，不能再接 R1C3。',[[0,9,18,19,20]]),
    page([2,20,18,27],'这会迫使 R1C3 接 R3C3，七格至少 28－4＝24，超过 17。所以 R3C1 必须向下接 R4C1。',[[0,9,18,19,20,11,2]]),
    page([18,27,28,29,36,37,45],'R4C1 已向上和向右接满。R5C1 只剩右、下两条边，必须接 R5C2 和 R6C1。',[[18,27,28,29],[37,36,45]]),
    page([54,45,47,38,56],'R6C1 还要接左下宫，不能再右转。于是 R6C3 只能上下直走。',[[36,45,54],[38,47,56]]),
    page([29,38,39,37],'R5C2 已向上和向左接满。R5C3 若再向上接 R4C3，全宫就只剩两段。',[[27,28,29,38,47],[28,37,36,45]]),
    page(middle.filter(i=>i!==46),'两段共八格，交叉格多算一次，至少 36＋1－2＝35，超过 34。R5C3 只能向右出宫，与 R6C3 单独成段。',[[39,38,47,56]])
  ],conclusion:'第 3 列有两对等和的格子，四个数字互不相同。'};
  const detail=[
    page([0,2,18],'从 R1C1 可以直穿冰面到 R1C3 或 R3C1。每个非冰格恰好经过一次，两端各接一条边，其余非冰格各接两条。',[[0,1,2],[0,9,18]]),
    ...endpoints.steps,
    page([54,63,72,73,74,56,65],'左下宫若从 R9C2 向上走，两段要平分 41。向右走则留下 R7C3、R8C3 单独成段，可展开左下宫核对。',[[54,63,72,73,74],[56,65]]),
    page([71,80,79,70,56,65],'左下宫两格最多合计 17。右下宫若从 R9C8 向左，两段至少合计 35，超过 34。因此必须向上，端点所在段有五格，至少合计 15。',[[71,80,79,70],[56,65]]),
    page(middle,'每段 15～17，左中宫两段最多 34，三段至少 45。R4C2 只走一次会让整宫合计落在 35～43，故这里必须交叉。',[[27,28,29],[19,28,37]]),
    page([38,47,39,56],'沿交叉处接线，R6C3 必须上下直走。R5C3 向上会让两段合计至少 35，所以只能向右出宫。展开「第 3 列的另一对」可核对。',[[39,38,47,56]]),
    page(pairColumn.flat(),'第 3 列有两段，每段都是两个非冰格。四个数同列互异，最多 9＋8＋7＋6＝30。',pairColumn),
    page(pairColumn.flat(),'两段等和，每段至多 30÷2＝15。结合右下宫的下限，每段恰好是 15，第 3 列这四格用完 6、7、8、9。',pairColumn),
    page([71,0],'右下宫五格只能用 1～5。端点只能是 1 或 9，R8C9 在五格段内，所以是起点。')
  ];
  const result=[
    {cell:71,digit:1,label:'确定每段的和',steps:detail,checks:[...endpoints.checks,lowerLeft,right,crossing,thirdColumn]},
    {cell:0,digit:9,label:'确定终点',steps:[page([0,71],'两个端点分别是 1 和 9。R8C9 已经是起点，另一个端点 R1C1 必须是 9。')]}
  ];
  const bridge=page([74,75,66,65,79],'R9C3 必须向右出宫。R9C8 已向上接，不能向左穿冰，所以 R9C4 只能向上接 R8C4，正好连到 R8C3。',[[74,75,66,65],[80,79,70]]);
  const adjacent=page(link,'从 R9C2 到 R6C3，中间各格都在已有路径点的行或宫内。R9C2 和 R6C3 是相邻的两个路径点，数字相差 1。',[link]);
  const blocked=page([73,47,56,65],'R7C3、R8C3 要凑 15，只有 6＋9 或 7＋8。两格都与 R9C2 同宫、与 R6C3 同列。若这两处占了 6 和 7，两对都凑不成。',[pairColumn[1]]);
  const top={label:'终点往哪边走',region:[0],steps:[
    page([38,47,56,65,2,11,20],'第 3 列的 6～9 已经用完，最上面三格最多合计 5＋4＋3＝12。',pairColumn),
    page([0,18,2,20],'从终点往下走，R1C3 就不能接终点，只能同时向右和向下接。',[[0,9,18],[3,2,11,20]]),
    page([2,11,20],'R3C1 已接终点和 R4C1。R1C3 到 R3C3 只能单独成段，加回冰柱要 15＋2＝17，三格最多只有 12。',[[2,11,20],[0,9,18,27]]),
    page([0,2,18,20,3],'所以终点向右。R3C1 必须接 R3C3 和 R4C1。R1C3 再接 R3C3 也会形成过长的七格段，只能接 R1C4。',[[0,1,2,3],[27,18,19,20]])
  ],conclusion:'从 R1C1 倒走，先沿第一行到 R1C4。'};
  const turn={label:'为什么不能在 R1C4 下转',region:[3],steps:[
    page([3,12,10,37],'R2C2 只有向右、向下两条边。若 R1C4 下转，经过 R2C4 后就要接到 R2C2，沿冰面滑到 R5C2。',[[3,12,11,10,19,28,37]]),
    page([37,36,45,54,73],'左中宫和左下宫的接线已定，接下来一直走到 R9C2。',[[37,36,45,54,63,72,73]]),
    page([0,12,73],'这段路只有 R2C4 可能是额外的路径点。左上宫、左中宫和左下宫都已有路径点。所以从 9 倒数，R9C2 是 8 或 7。',[[0,1,2,3,12,11,10,19,28,37,36,45,54,63,72,73]]),
    page([54,63,72,73,74],'左下宫五格加回冰柱后合计 17。其他四格至少 1＋2＋3＋4＝10，R9C2 最多是 7。',[[54,63,72,73,74]]),
    bridge,
    page(link,'R9C2 排第 7。第九行、第八行和左下宫都有路径点，中间不能再放，所以下一个 R6C3 排第 6。',[link]),
    blocked
  ],conclusion:'下转会挡住两种配对，R1C4 必须向右。'};
  const finish=[0,1,2,3,4,5,6,7,16,25];
  result.push({cell:25,digit:8,label:'从终点倒数',checks:[positions,top,turn],steps:[
    page([0,2,3,11,20],'第 3 列上三格最多合计 12，不能单独成段。展开「终点往哪边走」可看出终点先向右走到 R1C4。',[[0,1,2,3]]),
    page([3,12,73,47],'在 R1C4 下转会让 R9C2、R6C3 依次排第 7、第 6。展开下转分支可逐段倒数。'),
    blocked,
    page([3,5,7,25],'所以 R1C4 向右。R1C8 只有左、下两条边，必须接 R1C6 和 R3C8。',[[3,4,5,6,7,16,25]]),
    page([0,25],'第一行已有终点，第二行经过的是冰格。第三行必选 R3C8（见「哪些格必经」），所以它紧挨终点排第 8。',[finish])
  ]});
  result.push({cell:73,digit:5,label:'相邻路径点配对',steps:[
    bridge,adjacent,
    page([25,0,47,38,56,65],'8 和 9 已是路径点，第 3 列这四格又只能填 6～9。因此路径点 R6C3 只能是 6 或 7。',pairColumn),
    blocked,
    page([73,47,25],'R6C3 若为 7，相邻的 R9C2 只能是 6 或 8，两者都不行。因此 R6C3 为 6。'),
    page([73,47],'与 6 相邻又不能是 7，R9C2 只能是 5。',[link])
  ]});
  const last=getIceRoutes().flatMap(route=>route.marks.map(m=>({route,marks:m.slice().reverse()})))
    .filter(({marks})=>marks[7]===25&&marks[4]===73&&marks[5]===47);
  result.push(...sharedIceSteps(last));
  result.at(-1).survivors=last;
  return result;
}

// Both paths share these segments. Use only their common ranks, never
// the final orientation of a waypoint pair, to work down the left band.
function sharedIceSteps(last){
  function sharesLink(route){
    const path=tracesFor(route).flat(),start=path.indexOf(link[0]);
    return link.every((i,k)=>path[start+k]===i);
  }
  const top=[2,1,0],elbow=[11,10,19],third=[18,19,20],fourth=[29,28,27],bend=[28,37,36,45];
  if(!last.length||!last.every(({route,marks})=>route.total===15&&
    [top,elbow,third,fourth,bend,...pairColumn].every(s=>contains(route,s))&&
    sharesLink(route)&&
    marks[5]===47&&[30,31].includes(marks[6])&&[12,13,14].includes(marks[3])&&
    [2,3].includes(ordered(marks,42))))return [];
  const lock=()=>page([47,30,31,32,25],'从第 8 个点倒走到第 6 个点，途中只可能在 R4C4 或 R4C5 放 7。展开「第 7 个点在哪一行」可核对。');
  const high=()=>page([38,47,56,65],'第 3 列两段已经用完 6～9。每段要凑 15，再加回经过的冰柱数值。',pairColumn);
  const step=(cell,digit,label,prompt,...steps)=>({cell,digit,label,prompt,steps,
    checks:cell===2||cell===20?[upperBox,centralTurn]:[]});
  return [
    step(47,6,'相邻路径点','从第 5 个点往前走，下一处能放路径点的是哪里？',
      page([73,47],'沿左下宫的固定接线从 R9C2 走到 R6C3，中间没有别的路径点。第 5 个点之后就是第 6 个。',[link])),
    step(38,9,'冰道补和','看第 3 列刚填过的两格段。',
      page([38,47],'两格间没有冰柱，15－6＝9。',[pairColumn[0]])),
    step(74,2,'唯一位置','第 3 列哪些格填 2 后，同段的其余格凑不出所需的和？',
      high(),
      page([2,1,0,73],'R1C3 填 2 会让 R1C2＝16－9－2＝5，与 R9C2 重复。',[top]),
      page([11,10,19,0],'R2C3 填 2，余下两格要凑 16，只能用 7、9，宫内已有 9。',[elbow]),
      page([20,19,18,0,25],'R3C3 填 2，余下两格要凑 14。宫内已有 9，行内已有 8，排除 5＋9 和 6＋8。',[third]),
      page([29,28,27,38,47],'R4C3 填 2 也要凑 14，但同宫已有 9 和 6。',[fourth]),
      page([74],'第 3 列只有 R9C3 能填 2。')),
    step(2,1,'唯一位置','第 3 列的 1 能放在第 2～4 行吗？',
      high(),lock(),
      page([11,10,19,0],'R2C3 填 1，余下要凑 17，宫内已有 9。',[elbow]),
      page([20,19,18,0,25],'R3C3 填 1，余下要凑 15。6＋9 和 7＋8 都被挡住。',[third]),
      page([29,28,27,38,30,31],'R4C3 填 1 也要凑 15，宫内已有 9，行内的 7 留给路径点。',[fourth]),
      page([2,74],'R9C3 已填 2，第 3 列只剩 R1C3 能放 1。')),
    step(1,6,'冰道补和','第一行的冰柱扣了几？',
      page(top,'加回冰柱的 1，R1C2＝16－9－1＝6。',[top])),
    step(20,4,'路径点锁行','第 2、4 行的路径点会怎样限制第 3 列的 4？',
      high(),lock(),
      page([12,13,14,73,11],'从 R9C2 倒走，下一处路径点必在 R2C4～R2C6。第 4 个点在上中宫，R2C3 不能填 4。',[[73,72,63,54,45,36,37,28,19,10,11,12,13,14]]),
      page([29,28,27,38,30,31],'R4C3 若填 4，另两格要凑 12。3＋9 被同宫的 9 排除，4＋8 重复，5＋7 占了路径点的 7。',[fourth]),
      page([20,2,74],'第 3 列只剩 R3C3 能填 4。')),
    step(19,7,'两格配对','第 3 行左端还差 12，哪一格不能填 5？',
      page([...third,0,25],'16－4＝12。同宫已有 9，同行已有 8，只剩 5＋7。',[third]),
      page([19,73],'第 2 列已有 5，所以 R3C2 取 7。')),
    step(18,5,'冰道补和','补齐第三行左端的段和。',
      page(third,'R3C1＝16－7－4＝5。',[third])),
    step(10,8,'两格配对','从 R3C2 沿转弯段回看第二行。',
      page([...elbow,0,20,18],'加回两处冰柱共 3，18－7＝11。宫内已有 9、4、5，排除 2＋9、4＋7、5＋6，只剩 3＋8。',[elbow]),
      page([10,11,56,65],'第 3 列的 7、8 在下方两格段，所以 8 在 R2C2。',[pairColumn[1]])),
    step(11,3,'冰道补和','补齐左上宫的转弯段。',page(elbow,'R2C3＝18－7－8＝3。',[elbow])),
    step(9,2,'宫内缺数','左上宫还缺哪个数字？',page([0,1,2,9,10,11,18,19,20],'左上宫仅剩 R2C1，缺 2。')),
    step(29,5,'列内缺数','第 3 列的两格段已占用哪两个大数？',high(),
      page([2,11,20,29,74],'其余五格已有 1、3、4、2，只缺 5。')),
    step(28,3,'两格配对','第四行左端还差 11，先看第 2 列。',
      page([...fourth,38,47],'16－5＝11。宫内已有 9、6，且 4＋7 会占用第四行路径点的 7，只能是 3＋8。',[fourth]),
      page([28,10],'第 2 列已有 8，所以 R4C2 为 3。')),
    step(27,8,'冰道补和','补齐第四行左端的段和。',page(fourth,'R4C1＝16－5－3＝8。',[fourth])),
    step(46,1,'宫内余和','左中宫扣掉已填数字和整段后，还剩哪格？',
      page([27,29,38,47,...bend],'左中宫这四格合计 16，R4C2 已经算在里面。另四个已知数是 8、5、9、6。',[bend]),
      page([46,27,29,38,47,...bend],'九格总和是 45。R6C2＝45－16－8－5－9－6＝1。')),
    step(37,2,'宫内定位','左中宫的 2 能进第一列吗？',
      page([36,45,9,37],'左中宫只剩 R5C1、R6C1、R5C2。第一列已有 2，只能放在 R5C2。')),
    step(42,3,'路径点锁行','第五行刚填的数字排除了哪种先后顺序？',
      page([71,42,58,59,12,13,14],'从起点到第二行的第 4 个点，中间只有第五行和第七行的路径点。两点分用 2、3。'),
      page([37,42],'R5C2 已填 2，所以第五行路径点 R5C7 只能取 3。'))
  ];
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

let freezerOpening;
const openings={get 'stalking-the-freezer'(){return freezerOpening??=iceOpening();},'through-the-ringer':hookOpening()};
export const iceSurvivors=()=>openings['stalking-the-freezer'].at(-1)?.survivors||[];

const prompts={
  71:'右下宫有几条跨宫通道？再看 R2C2 所在段最多能有几格。',
  0:'回到另一端，按路径点顺序判断它的数字。',
  25:'从终点倒走，看看 R1C4 下转后会先碰到哪些路径点。',
  73:'对照左下宫和第 3 列，看看哪些数字对能凑齐段和。',
  48:'数一数中央宫四角的抓钩最多能走几格，再看尾格还能填什么。',
  57:'先找第 4 列的模仿格，再看黑点两端的倍数关系。',
  32:'把向上抓钩的三个落点与尾格能取的数字逐一比较。',
  30:'检查中央宫的短抓钩已经用掉了哪些数字。',
  66:'检查第 4 列的短抓钩还缺哪个数字。'
};

export function openingHint(key,start,board,focus){
  let first=openings[key]?.find(o=>start[o.cell]===511);
  // The endpoint is also provable from an empty grid. Include the
  // start proof without asking the player to enter the start first.
  if(key==='stalking-the-freezer'&&focus===0&&first?.cell===71&&board[71]===1){
    const end=openings[key][1];
    first={...end,checks:first.checks,steps:[...first.steps,...end.steps]};
  }
  if(!first||focus>=0&&focus!==first.cell)return;
  const {cell,digit,label,steps,checks=[]}=first;
  if(board[cell]!==1<<(digit-1))return;
  const conclusion=name(cell)+' 填 '+digit+'。';
  const reason=first.prompt?steps.at(-1).text:cell===48?'中央宫三个普通短抓钩用完 1～3，尾格至少为 4。走一格会落在 2，走两格会落在 1～3，只能走三格。':
    cell===32?'尾格至少为 4。走一格落在 2，走三格落在最多为 3 的短抓钩上。'+steps.at(-1).text:
    cell===25?'R1C4 下转会挡住第 3 列的两种配对，因此沿第一行向右走。'+steps.at(-1).text:
    (steps.length>1?steps.at(-2).text:'')+steps.at(-1).text;
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt:first.prompt||prompts[cell],sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:reason+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...checks]}};
}
