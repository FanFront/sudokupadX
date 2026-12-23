// Project only the clues needed for the opening. These deductions are
// checked against the live solver before they can become an edit.
import {ice,endpointProof} from './iceEndpoints.js';
import {iceRoutes as getIceRoutes,overfullColumn} from './ice-geometry.js';

const page=(cells,text,traces)=>({kind:'deduction',cells,text,traces});
const pairColumn=[[38,47],[56,65]];
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
const same=(segment,cells)=>cells.length===segment.length&&cells.every(i=>segment.includes(i));
const contains=(route,cells)=>route.segments.some(s=>same(s,cells));
const ordered=(marks,i)=>marks.indexOf(i)+1;

// Every row contributes exactly one waypoint. Counting a whole row
// before/after a turn bounds its rank without choosing its precise cell.
export {ice};
const dry=ice.flatMap((v,i)=>v?[]:[i]);
const endpoints=endpointProof();
function waypointRows(pair){
  const fixed=new Set(pair);
  const units=[i=>Math.floor(i/9),i=>i%9,i=>Math.floor(i/27)*3+Math.floor(i%9/3)];

  let available;
  for(let size=-1;size!==fixed.size;){
    size=fixed.size;
    available=dry.filter(i=>fixed.has(i)||![...fixed].some(j=>units.some(f=>f(i)===f(j))));
    for(const unit of units)for(let n=0;n<9;n++){
      const spots=available.filter(i=>unit(i)===n);
      if(spots.length===1)fixed.add(spots[0]);
    }
  }
  return Array.from({length:9},(_,n)=>available.filter(i=>units[0](i)===n));
}
const rows=waypointRows(endpoints?.pair);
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
  const routes=getIceRoutes();
  // Verify the row groups against the structural route data. Keep the
  // full generated set as a fallback if a puzzle revision changes it.
  if(!routes.length||!routes.every(r=>r.marks.length&&r.marks.every(m=>
    rows.every(group=>group.some(i=>m.includes(i))))))return result;
  const cuts=new Map();
  const candidates=routes.filter(r=>{
    const cut=overfullColumn(r);
    if(!cut)return true;
    const key=cut.cells.slice().sort((a,b)=>a-b).join();
    cuts.set(key,{...cut,count:(cuts.get(key)?.count||0)+1});
    return false;
  });
  const columnSteps=[...cuts.values()].map(({c,groups,cells,target,maximum,count})=>{
    const loss=target-15*groups.length;
    return page(cells,'第 '+(c+1)+' 列有 '+groups.length+' 段，合计 '+groups.length+'×15'+
      (loss?'＋'+loss+'（加回冰柱）':'')+'＝'+target+'。同列 '+cells.length+' 格最多 '+
      cells.map((_,k)=>9-k).join('＋')+'＝'+maximum+'，排除 '+count+' 条路线。',groups);
  });
  const pairs=candidates.filter(r=>contains(r,[42,51]));
  const rest=candidates.filter(r=>!pairs.includes(r));
  const early=rest.filter(r=>iceRank(r,47).max<6);
  const kept=rest.filter(r=>!early.includes(r));
  if(!pairs.length||!early.length||kept.length!==2||!pairs.every(r=>iceRank(r,42).max<=6)||
    !kept.every(r=>iceRank(r,25).min===8&&iceRank(r,25).max===8))return result;
  const steps=[
    page([47,25,42,73],'先标出四个必经路径点。切换「哪些格必经」可核对。接下来每行只数一次，不必先定出全部九格。'),
    page([...new Set(columnSteps.flatMap(e=>e.cells))],routes.length+' 条路线中，有 '+(routes.length-candidates.length)+' 条把太多段放在同一列。展开「同列总和」可核对，余下 '+candidates.length+' 条。'),
    page([42,51],'其中一条路线让 R5C7 与 R6C7 单独成段。冰柱扣 1，两格要凑 16，只能用 7 和 9。',[[42,51]]),
    page([42,71,0],'这条路线在 R5C7 之后都至少还要经过三个路径点。它最晚排第 6，填不了 7 或 9。'),
    page([47,38,56,65],'第三列两段用完 6～9，R6C3 最早排第 6。另有 '+early.length+' 条路线过早经过它，也排除。',pairColumn),
    page([25,0],'剩下两条路线中，经过 R3C8 后只剩终点这一个路径点。因此 R3C8 排第 8。')
  ];
  const checks=[positions,
    {label:'数 R5C7 后面的点',region:[42],steps:pairs.map(r=>counts(r,42,'after')),conclusion:'最晚排第 6，所以不能单独与 R6C7 成段。'},
    {label:'数 R6C3 后面的点',region:[47],steps:early.map(r=>counts(r,47,'after')),conclusion:'到得太早，无法填 6～9。'},
    {label:'最后两条路线',region:[25],steps:kept.map(r=>counts(r,25,'after')),conclusion:'两条路线都只剩一个路径点。'}];
  if(columnSteps.length)checks.push({label:'同列总和',region:[25],steps:columnSteps,conclusion:'整段都在同一列，段内数字和不能超过这一列能提供的最大值。'});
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
  if(result.length===4){
    result.push(...sharedIceSteps(last));
    result.at(-1).survivors=last;
  }
  return result;
}

// Both paths share these segments. Use only their common ranks, never
// the final orientation of a waypoint pair, to work down the left band.
function sharedIceSteps(last){
  const link=[73,74,75,66,65,56,47];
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
  const lock=()=>page([47,30,31,32,25],'第 6 个点在 R6C3，第 8 个点在 R3C8。只剩第四行的点还没数到，它在中央宫，必须填 7。');
  const high=()=>page([38,47,56,65],'第 3 列两段已经用完 6～9。每段要凑 15，再加回经过的冰柱数值。',pairColumn);
  const step=(cell,digit,label,prompt,...steps)=>({cell,digit,label,prompt,steps});
  return [
    step(47,6,'相邻路径点','从第 5 个点往前走，下一处能放路径点的是哪里？',
      page([73,47],'两条路线从 R9C2 到 R6C3 走法相同，中间没有别的路径点。第 5 个点之后就是第 6 个。',[link])),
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
      page([12,13,14,73,11],'第 2 行的路径点在 R9C2 之前，前面已有起点和第 5、7 行的点。它排第 4，所以 R2C3 不能填 4。'),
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
  25:'每行只数一个路径点。试从终点倒数，哪些转弯来得太早？',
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
    cell===25?'同列总和排除五条路线。另两条分别让 R5C7、R6C3 过早出现。'+steps.at(-1).text:
    (steps.length>1?steps.at(-2).text:'')+steps.at(-1).text;
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt:first.prompt||prompts[cell],sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:reason+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...checks]}};
}
