// Keep star membership separate from the footprint of a summed galaxy.
// The generated geometries contain no digits. Unlabelled groups contain
// star cells only and must never be rendered as a complete boundary.
import {grouping} from './galaxy-reach.js';

const all=Array.from({length:81},(_,i)=>i);
const row=i=>Math.floor(i/9),col=i=>i%9,box=i=>3*Math.floor(i/27)+Math.floor(col(i)/3);
const name=i=>'R'+(row(i)+1)+'C'+(col(i)+1);
const list=h=>h.map(name).join('、');
const ds=Array.from({length:512},(_,m)=>[1,2,3,4,5,6,7,8,9].filter(d=>m&(1<<(d-1))));
const bit=d=>1<<(d-1),single=m=>ds[m].length===1;
const groups=[row,col,box].flatMap(f=>all.slice(0,9).map(k=>all.filter(i=>f(i)===k)));
const groupName=k=>'第 '+(k%9+1)+[' 行',' 列',' 宫'][Math.floor(k/9)];
const peers=all.map(i=>new Set(groups.filter(g=>g.includes(i)).flat().filter(j=>j!==i)));
const page=(cells,text,regions=[])=>({kind:'deduction',cells,text,regions});
const outline=(h,text)=>page(h,text,[h]);

// Each preview is either a boundary candidate or an upper bound on a
// region. The line joins a cell and its image, never a solved digit.
function extent(anchor,r,text){
  return {...page([anchor,r.opposite,...r.stars.filter(i=>i!==anchor&&i!==r.opposite)],text,[r.area]),
    traces:[[anchor,r.opposite]]};
}
function bridgeWalk({bridge}){
  const {passage,stops,cuts}=bridge;
  const steps=[
    page([4,3,2,5,13],'R1C5 只能向左接到 R1C3。它们同行，用两个不同数字。余下 5、7、8、9 各至少占三个星格，上方至少要六个。'),
    page([29,38,...stops[0]],'暂时把 R4C3 和彗星另一端 R5C3 留给别人。上方只能接到 '+list(stops[0])+' 四个星格，除非向下穿过第二列。'),
    page(passage,'左边 R5C1 属于 10，右边被彗星挡住。要下去就必须连用 R4C2、R5C2、R6C2。取走其中任意一格，路都会断。'),
    page([2,3,4,...passage],'旋转后，第一行三格仍然横排。以左端为起点，向右三列、向上三至五行，还要放得下竖排三格。'),
    page(cuts.map(c=>c.j),'只有这四个左端能同时放下两排。下面逐个检查。蓝圈是想穿过的格子，橙圈是它们被占用的对应格。'),
    ...cuts.map(({j,target,wall,images})=>{
      const inside=images.filter(i=>i>=0);
      const why=inside.length===4?'对应格都已占用。':'对应格中有 '+(4-inside.length)+' 格越界，其余已占用。';
      return {...page([4,j,46,target,...wall,...inside],'若 R1C5 转到 '+name(j)+'，R6C2 就要转到 '+name(target)+'。'+why+'第 '+(col(wall[0])+1)+' 列下方被封，无法接过去。'),starGroups:[wall,inside]};
    })
  ];
  return {region:[4],label:'为什么需要 R4C3',steps,
    conclusion:'四个位置都无法把上下两段连起来。上方必须保留 R4C3 和彗星另一端 R5C3。'};
}

function joinedWalk({available,ends,opposite,conflict}){
  return {region:[49,50],label:'三个 9 能放在哪',steps:[
    page([2,4,49,50],'假如 40 用了 7，两对同行的三星格必须共属一个星系。5 和 8 合起来只有三个三星格，第四格迫使 9 加入。'),
    page(available,'剩余三星格中，第一行至多放一个 9，中央宫也至多放一个。第三个 9 必须在 R8C3。'),
    page([2,3,4,29,38],'旋转第一行三格，以 R1C5 的对应格作左端。向右两列、向上三行和四行，还要留出彗星两端的位置。'),
    page(ends,'盘面上能同时容纳这五格的左端只有 '+list(ends)+'。再把 R6C5 和 R6C6 一起转过去。'),
    page([45,54,63,72,50],'左端不能在第一列。R6C6 比 R1C5 靠右一列，转过去后会落到左端以外，超出棋盘。'),
    page([77,49,50,31,32],'若左端在 R9C6，R6C5 和 R6C6 会转到 R4C6、R4C5。它们已分别属于 13 和 15。'),
    page([4,opposite,65,conflict],'只剩 '+name(opposite)+'。这时必需的 R8C3 会转到 '+name(conflict)+'，那里已经是 28 的一部分。')
  ],conclusion:'第三个 9 无处安放，40 不能用 7。'};
}

function fortyWalks({layers,near,lone,seven,excluded}){
  return [
    {region:[59],label:'为什么只剩 7 和 9',steps:[
      page([59,19,21,25,55,61],'若混用两个数字，只有 5 和 7 放得下。六个星格用去 15＋21＝36，只能再加四格，最多十格。'),
      page(near,'和为 40 的区域内，第七行已有 R7C6，另外两个单星格 R7C2、R7C8 最多用一个。三颗单星中至少两颗必须来自第三行。'),
      page([19,21,25],'即使经过星格都不计成本，四个连接格也只够到第三行的 R3C8。切换「四格能走多远」逐层核对。'),
      page([59,55,61,...lone],'只用一种数字时，同行的 R7C2 和 R7C8 都不能用。其余单星格全在第三行，同数最多取一个。5 和 8 都需要两个。')
    ],conclusion:'7 需要一个单星格和两个三星格，9 需要三个三星格。'},
    {region:[59,51],label:'为什么 7 必占 R6C7',steps:[
      page([59,25,33],'只有 R3C8 能与 R7C6 归组为 7。避开同数冲突后，另一个三星格只能是 R4C7。'),
      ...seven.map(r=>extent(59,r,'把 R7C6 转到 '+name(r.opposite)+'。'+
        (r.opposite===26?'R3C8 这一段只能经 R4C8 向下连接。R4C8 旋转后就是 R6C7。':
        r.opposite===17?'R3C8 旋转后就是 R6C7，两格必须同时保留。':'R6C7 正是旋转中心。去掉这一格，上下两段就断开了。')))
    ],conclusion:'三个中心都需要 R6C7，右侧出口被封住。'},
    {region:[59,39],label:'核对三个 9 的位置',steps:[
      page([59,39,49,65],'保留能接到三个互不同行、列、宫的三星格的中心。除 R7C6 和 R8C3 外，第三格可以是 R5C4 或 R6C5。三个 9 后只剩 13。'),
      ...excluded.map(r=>page(r.core,'将 R7C6 转到 '+name(r.opposite)+'。高亮星格、对应格和必经格。'+
        (r.stars.includes(39)?'第 4 列三格、第 7 列四格，另有两格，至少为 6＋10＋2':'按宫计算，连接格最少为 3＋1＋10')+'＝'+r.cost+'，超过 13。')),
      page([49,59,65],'R5C4 只有上面一个中心，已超出总和。R6C5 仍有其他中心可用。')
    ],conclusion:'只要确定是 9，就能先填三个星格，稍后再定边界。'},
    {region:[59],label:'四格能走多远',steps:layers.map((cells,k)=>page(cells,k===0?
      '先从 R7C6 出发，暂时允许相邻星格直接连通，不消耗连接格。':
      '新增一格连接，累计 '+k+' 格。高亮这一步新能到达的格子，碰到星格可以继续免费走。'+(k===3?'现在能到 R3C8。':k===4?'仍到不了 R3C2、R3C4。':''))),
      conclusion:'至少要五个连接格，超过混用 5 和 7 时剩余的 4。'}
  ];
}
function eastWalk({eastRooms}){
  return {region:[44,61],label:'右侧的 2 如何旋转',steps:[
    page([44,53,52,62,61],'彗星让 R5C9 和 R6C9 成对出现。左边走不通，往上也只能停在 R4C9。接到 R7C8 必须经过 R6C8 或 R7C9。'),
    page([53,52,62],'走 R6C8，两格同宫。走 R7C9，两格同列。都不能用 2，所以至少花 1＋3＝4。剩下最多 2，不能再连续走两格。'),
    page([44,52,53,60,61,62,70],'R5C9 的下邻也在区域内，所以它的对应格必须有上邻。只需看 R6C9、R7C8、R7C9、R8C8。'),
    page([44,53,62,61],'若 R5C9 转到 R6C9 或 R7C9，R7C8 会转到右侧界外，无法配对。'),
    ...eastRooms.map(r=>extent(44,r,r.opposite===61?
      '两颗 2 互换，R6C9 与 R6C8 互换。只用这四格就能连通。':
      '若 R5C9 对应 R8C8，必须经过 R6C8 或 R7C9。两格互为对应，所以都要用。右中宫和右下宫各至少花 1＋3＝4，合计 8，超过 6。'))
  ],conclusion:'旋转中心在 R6C8 与 R6C9 之间。'};
}

function westWalk({westRooms}){
  return {region:[36],label:'左侧为何只能沿列延伸',steps:[
    page([36,37,54,21,4],'上方星系用完七个星格后，R3C4 对应 R5C2，R1C5 对应 R7C1。这两格不能给左侧的 1。'),
    page([36,27,18,9,19],'R3C2 已属于上方。若从第一列向上走到 R2C1，三格都不能用 1，至少用去 2＋3＋4＝9，再也不能右转。'),
    page([36,27,28,45,46,47],'往右只剩两条支路。上面经 R4C1 到 R4C2 后被堵住。下面经 R6C1 到 R6C3，三格同宫且不能用 1，最少 2＋3＋4＝9，不能再走。'),
    page([36,27,28,45,46],'上下两条支路不能同时走。那样同宫已有五格，最少 1＋2＋3＋4＋5＝15。只取一条时，左右两列格数不同，旋转后无法重合。'),
    page([36,45,46,47],'下方若一直取到第三列，第一列有两格，第三列只有一格，也无法旋转重合。'),
    page(westRooms.map(r=>r.opposite),'因此只看第一列。向上连取四格至少要 2＋3＋4＋5＝14，向下又不能越过 R6C1。高亮位置是 1 可能的旋转对应格。')
  ],conclusion:'先保留第一列的连续区间，等数字足够再补和。'};
}

function northWalk({bridge,ends,north,cuts,short}){
  return {region:[4],label:'上方为什么到不了右侧',steps:[
    page([5,14,23,32,41,49,58,66,65],'从 R1C6 到 R8C3，高亮格已被 28、13、15 和 40 占用。星系不能斜走，要去右侧只能绕过下端。'),
    page(bridge,'绕行必须连续经过 R9C2 至 R9C5。碰到第九行后，第一行与第九行旋转互换。'),
    page([0,1,2,3,4,5,6,7],'第一行的 R1C6 至 R1C8 属于 28。四个连续对应格只能放在前五列，R9C2 最远转到 R1C5。'),
    page([73,4,25],'同一中心下，对应列号之和固定，最多是 2＋5＝7。第七列及更右的格子都找不到对应列，所以上方不可能绕过去。'),
    page([2,3,4,29,38],'把第一行的三连格旋转后，R1C5 在左端。还要在左端右两列、向上三行和四行，给 R4C3、R5C3 留出位置。'),
    page(ends,'能放下这五格的左端只有 '+list(ends)+'。要连到 R4C3，必须从第二行走到第三行。第四、五列被 28 堵住，只能走前三列。'),
    ...cuts.map(({j,wall,images})=>({
      ...page([4,j,...wall,...images],'若 R1C5 转到 '+name(j)+'，蓝圈三格会分别转到 '+list(images)+'，都已属于 40。前三列各断一处，过不了第二、三行之间的三条边。'),
      starGroups:[wall,images]
    })),
    {...page([4,short.j,19,30,55],'若 R1C5 转到 '+name(short.j)+'，第一行与第六行互换，R7C2 会转出棋盘。R3C2 又会转到 15 已占的 R4C4。'),
      starGroups:[[4,short.j],[19,30]]},
    page(short.available,'即使暂时不管能否连通，也只有这五个星格能找到对应格。两个不同数字至少要六个星格，排除 '+name(short.j)+'。'),
    extent(4,north,'所以 R1C5 必须转到 '+name(north.opposite)+'。沿相邻格扩展，同时保留旋转对应格和彗星两端，最多可接到七个星格。')
  ],conclusion:'上方的最大范围里有七个星格，R3C8 在范围外。'};
}

function quotaWalk({forced,rowThree,left,right}){
  return {region:[25],label:'四个单星格如何分配',steps:[
    page(rowThree,'第三行三个单星格互不相同，只能分别用 5、7、8。'),
    page([2,4,25],'上方第一行的两个三星格已经用了两个不同数字。R3C8 在外面，同数星格不能拆开，所以外面只剩一种数字。'),
    page(rowThree,'R3C2、R3C4 都不能和 R3C8 相同，必须在上方。'),
    page([29,3,55],'前面已确定上方必经 R4C3。R1C4 旋转到 R7C2，又锁定一个单星格。'),
    page(forced,'上方合计四个单星格。5 和 8 各需要两个，7 只需要一个。只有 5 与 8 合起来够四个。'),
    {...page([...left,...right],'蓝色的七个星格正好容纳 5 和 8。橙色的一单星、两三星共七颗星，都填 7。颜色只标归属。'),starGroups:[left,right]}
  ],conclusion:'先确定星格的数字归属，再判断边界。'};
}

function groupedStar(start,proof){
  const {areas,joined,north,split}=proof;
  const next=h=>h.find(i=>start[i]===511);
  const nine=next([59,49,65]);
  if(nine!=null){
    if(nine!==59)return [nine,9,'补齐九颗星','比较和为 40 的区域里哪些星格始终都在。',[
      page([59,49,65],'数字 9 需要三个三星格。所有尚可行的 40 区域都包含 R7C6、R6C5、R8C3，三格都填 9。')],
      [{region:[59],label:'比较边界',steps:proof.nines.map(h=>outline(h,'只看星格。三个三星格的位置不随外边界变化。')),conclusion:'边界暂时保留。'}]];
    return [nine,9,'两对同行三星格','先看 R1C5 能往哪边走，再看 R6C6 的出口。',[
      page([4,3,2,5,13],'R1C5 只能向左接到 R1C3。两格同行，必须使用两个不同数字。剩下 5、7、8、9，每个至少需要三个星格。'),
      page([29,38,...proof.bridge.passage],'不经过 R4C3，上方就得穿过第二列的三格。但四个旋转位置都会断路。切换「为什么需要 R4C3」可核对。'),
      page([59,29,25,33,49,65],'和为 40 的星系若混用 5 和 7，至少要五个连接格，却只剩 4。只用一个数字时，可用单星格都在第三行，最多取一个。一个单星格加两个三星格对应 7，三个三星格对应 9。'),
      page([50,49,41,51,59],'若是 7，三个旋转中心都挡住 R6C6 的右侧。上方属于 15，下方属于 40，只能向左接 R6C5。又是一对同行的三星格。',[areas[30][0]]),
      page([2,4,49,50],'此时只剩 5、8、9。两对各要两个不同数字，必有重复。同数星格不能分开，所以四格必须同属一个星系。'),
      page(joined.available,'5 和 8 合起来只有三个三星格，第四格迫使 9 加入。第一行和中央宫各至多放一个 9，所以还要接到 R8C3。'),
      page([4,joined.opposite,65,joined.conflict],'同时容纳两对和彗星时，R1C5 只能转到 R9C2。R8C3 就会转到已占用的 R2C4。放不下三个 9，排除 7，40 只能用 9。')
    ],[bridgeWalk(proof),...fortyWalks(proof.bottom),joinedWalk(joined)]];
  }
  if(start[44]===511)return [44,2,'左侧星数不足','先假设左侧 10 的单星格填 2。它的另一颗星能放在哪里？',[
    extent(4,north,'40 占用了三个三星格。上方要容纳至少六个星格，只剩图示旋转中心。蓝色是可用范围，包含 '+north.stars.length+' 个星格。'),
    page([36,19,55],'两个 10 分配 1 和 2。若左侧填 2，两个 2 后只剩 6，五个连续连接格至少要 7。四格以内，第二颗星只能在 R3C2 或 R7C2。'),
    page([3,55],'上方的 R1C4 必须旋转到 R7C2。这颗星不能借给左侧。'),
    page([19,39],'若让出 R3C2，它的对应格 R5C4 也要让出。七个星格只剩五个，不足六个。'),
    page([36,44],'左侧接不到第二颗星，因此 2 必须在右侧。')
  ],[northWalk(proof.geometry)]];
  if(start[61]===511)return [61,2,'配成两颗星','先给右侧彗星留位置，再比较两个能接到的单星格。',[
    page([44,53,25,61],'从 R5C9 出发，最多经过四个连接格，只能碰到 R3C8 和 R7C8。两个 2 用去 4，只剩 6，彗星另一端 R6C9 必须保留。'),
    page([44,53,42,43],'若向左走，彗星让 R5C7、R5C8 一起加入。它们和 R6C9 同宫，不能用 2，至少为 1＋3＋4＝8。'),
    page([44,53,35,26,34],'向上去 R3C8 也不行。经过 R4C9 后，走 R3C9 就有三个连接格同列，走 R4C8 则有三个同宫，至少都要 8。'),
    outline(areas[44][0],'所以另一颗星在 R7C8。两颗星旋转互换，R6C9 与 R6C8 互换。')],[eastWalk(proof)]];
  if(start[36]===511)return [36,1,'两个 10 分配余数','右侧星系已经用掉了哪个数字？',[
    page([36,44,61],'右边的两个单星格占用了 2。左侧标记只能填 1，边界留待补和。')]];
  const seven=next(split.right);
  if(seven!=null)return [seven,split.digit,'第三行的三颗单星','比较第三行的单星格。上方已有两个不同数字，外面还能用几种？',[
    extent(4,north,'上方已有两个不同数字，R3C8 又在范围外。外面只能用第三种数字。'),
    page(split.rowThree,'第三行三颗单星互不相同，R3C2、R3C4 都必须在上方。'),
    page(split.forced,'再加上必经的 R4C3 和 R1C4 的对应格 R7C2，四个单星格只能由 5 和 8 各占两个。'),
    {...page([...split.left,...split.right],'蓝色七格归 5 和 8，橙色三格归 7。R6C6 左、上、下都已被占，只能向右连接。'),starGroups:[split.left,split.right]},
    page([50,proof.exit,59],'R6C7 必须留给 7。和为 40 的四种边界中，占用它的这一种排除，余下三种。',[proof.nines.find(h=>h.includes(proof.exit))]),
    page(split.right,'外面的一个单星格与两个三星格正好凑齐七颗星。')
  ],[quotaWalk(split),northWalk(proof.geometry)]];
}

function pathWalk(route,{pairs,result}){
  const conflicts=pairs.filter(p=>p.conflict!=null);
  const over=pairs.find(p=>p.conflict==null&&p.cost>5);
  return {region:[15],label:'核对 13 的旋转中心',steps:[
    page(route,'旋转后，两格 4 和两个相邻连接格至少用去 8＋3＝11。只剩 2，最多再加两格。四格中至少两格要转回原路径。'),
    page(route,'半圈旋转最多只有一个格子原地不动，所以路径里必须有两格互换。任取两格的中点，六对里有两对共用中点，共 '+pairs.length+' 个中心。'),
    ...conflicts.map(({opposite,images,conflict})=>{
      const source=route[images.indexOf(conflict)];
      const why=conflict===31?'是和为 15 的唯一出口':conflict===33?'有三颗星，两个 4 已用完星数':'要留给和为 28 的星系';
      return page([15,opposite,source,conflict],'若 R2C7 转到 '+name(opposite)+'，'+name(source)+' 就要转到 '+name(conflict)+'。该格'+why+'，排除。');
    }),
    page([...route,...over.images.filter(i=>!route.includes(i))],'若 R2C7 转到 '+name(over.opposite)+'，还要加入 R1C8、R2C8。右上宫三个连接格最少为 6，加上 R3C6 至少为 '+over.cost+'，超过 5。'),
    extent(15,result,'剩下的中心让两端的 4 互换，两个连接格也互换。四格外再向任何方向延伸，对面都会越界或碰到已占格。')
  ],conclusion:'这四格正好组成和为 13 的星系。'};
}

function exitWalk({area,ends,room,cost}){
  return {region:[30],label:'核对 15 的出口',steps:[
    page([30,31,40,41,42,43],'从 3 的右邻往上走，到 R2C5 就被星格和 28 挡住。往下要进入右中宫，必须经过 R5C5、R5C6，再带上彗星两端。'),
    page([31,40,41,42,43,34,51,52],'中央宫已有 3，三个连接格至少用 1＋2＋4＝7。再走出彗星，右中宫就有三格，至少用 6。合计 '+cost+'，超过 15－3＝12。'),
    page(area,'高亮的是还能用的格子。3 的右邻旋转后在左边，因此 3 只能转到左侧也有空位的格子。'),
    page(ends,'只有 '+list(ends)+' 左边有空位。若转到彗星任一端，连接它必经的 R5C5 也要旋转。'),
    page([40,42,43,32,33],'转到 R5C7 时，R5C5 的对应格是已归入 13 的 R4C6。转到 R5C8 时，对应格是另一个星格 R4C7。两个位置都排除。'),
    ...room.map(r=>extent(30,r,r.area.length===2?'若与右邻互换，上下两侧都无法成对延伸。两格最多 3＋9＝12，不够 15。':
      '将 3 转到 R5C6，出口转到 R5C5。四格全部需要，且无法继续扩展。'))
  ],conclusion:'和为 15 的星系只能向右再向下延伸。'};
}

function detourWalk({layers,cost}){
  const top=layers.slice(0,4).flat(),middle=layers.slice(4).flat();
  return {region:[6],label:'右侧绕行要花多少',steps:[
    page([6,...layers[0],...layers[1]],'从 R1C7 向右到 R1C8。接下来可以向右到 R1C9，也可以向下到 R2C8。这两格只需算一格。'),
    page(top,'两条路都要经过 R2C9、R3C9。右上宫至少用四个不同的连接数，最少为 1＋2＋3＋4＝10。'),
    page([...middle,33,44],'R4C7 与起点同列，R5C9 属于右侧的 10。要继续往外走，只能依次经过 '+list(middle)+'。'),
    page([...middle,42],'R5C8 和 R5C7 是一对彗星，必须一起纳入。右中宫也至少需要四个不同数字，最少又是 10。'),
    page([...top,...middle,42],'两宫合计至少 '+cost+'。就算星格只用两个 6，留给连接格的也只有 28－12＝16。')
  ],conclusion:'右侧无法接到同数星格，先向左，再向下。'};
}

function fiveWalk({path,cost,cells,missing}){
  return {region:[6],label:'为什么不能填 5',steps:[
    page([6,5,14,13,12,22],'三个 5 用去 15，只剩 13。沿必经格到 R2C5 后，R2C4 是三星格，不能再用。只能向下走到 R3C5。'),
    page(path,'向左接到第一颗单星 R3C4。上中宫四个连接格互异，至少用去 1＋2＋3＋4＝'+cost+'，只剩 3。'),
    page([21,20,19,11,10,29],'从 R3C3 继续，R3C2 同行不能填 5。向上再向左要在左上宫连用三格，至少用 6。只剩向下接 R4C3。'),
    page([20,29,38],'R4C3 带上彗星另一端 R5C3。它与 R3C3 同列，至少用去 1＋2＝3。不能再加格了。'),
    page(cells,'这九格横跨第 3 至 7 列、纵跨第 1 至 5 行。旋转要让最左与最右、最上与最下互换，中心只能是 R3C5。'),
    page([5,22,missing],'绕 R3C5 旋转，R1C6 必须对应 '+name(missing)+'。它不在这九格里，也没有余量把它加进来。')
  ],conclusion:'九格无法旋转重合，排除 5。'};
}

function sixWalk(starts,six){
  return {region:[6,12],label:'找 6 的旋转中心',steps:[
    page([5,6,14,13,12],'两个 6 用去 12。上中宫三个连接格至少用去 6，其余格最多合计 10。'),
    page([7,8,16,17,26,35],'右侧到第四行之前，要经过右上宫至少四格，最少正好为 10，不能再向下。'),
    page([11,10,1,9,18,27,20],'左侧的 R3C3 是死路。要向下只能经过 R2C3、R2C2、R2C1、R3C1，四格至少为 10，也到不了第四行。'),
    page([12,13,14,5,6],'把第二行连续三格转半圈，仍是横着三格。原来右端上方的两格，转后应在左端下方，且向左多伸一格。'),
    page(starts,'高亮的是横排三格可能的左端。若在第二行，下方的两格要在第三行相邻，但 R3C2、R3C4 是单星格，无法放下。'),
    page([5,6,7,8,13,14,15],'第一行只能从 R1C6 或 R1C7 开始。从 R1C7 开始，下方就要占用已属于 13 的 R2C7。'),
    extent(6,six,'所以横排三格从 R1C6 开始。R2C4 对应 R1C8，R1C7 对应 R2C5，中心随之确定。')
  ],conclusion:'六格必须保留，最外一对可以暂时不定。'};
}

function starMove(start,cells,weights,proof){
  const singles=cells.filter((_,j)=>weights[j]===1);
  const triples=cells.filter((_,j)=>weights[j]===3);
  const quota=page(singles,'数字 1～9 各占同样多的星，总数恰好 45。每个数字至少需要它除以 3 的余数那么多单星格。这些余数相加是 9，刚好用完所有单星格。');
  const tens=page([36,44],'两个和为 10 的标记相距八格，连起来至少九格，数字和必超过 10。两处都是单星格，只可能填 1、2、4、5、7、8。');
  const small=page([36,44,...triples],'至少为 5 的单星数字至少占三格，和已超 10。若填 4，还需一个三星格也填 4。两处标记到能填 4 的三星格至少走三步，中间至少两格相邻，合计至少 3，超过余下的 2。');
  const split=page([36,44,15],'同数星格不能拆到不同星系，所以左右两处分别用掉 1 和 2。和为 13 的单星格只剩 4，填 5 至少需三格，合计已达 15。');
  if(start[15]===511)return [15,4,'单星格配额','数出所有单星格，比较两处和为 10 的标记。',[quota,tens,small,split]];
  if(start[30]===511)return [30,3,'三星格的下限','检查和为 15 的三星格能否容纳另一个同数星格。',[
    page([30,15],'三星格至少填 3。4 的星格已归入和为 13 的星系。5 要占三格，已用满 15，三个同数格不能相邻，无法连通。7 及以上更会超出总和。'),
    page([30,...triples.filter(i=>!peers[30].has(i)&&i!==30)],'6 需要两个三星格。排除同行、同列、同宫后，最近也要走四步。至少三个连接格中相邻数字不同，和至少 4，超过 15－12＝3。只剩 3。')]];
  const {corridor,detour,route,centers,passage,five:fiveProof,starts,first,six,thirteen,fifteen,upper}=proof.start;
  if(start[32]===511)return [32,4,'给 4 找同伴','先看和为 15 的出口，再检查和为 28 的星系必须经过哪里。',[
    page([30,21,29,39,31],'和为 15 的星系已有 3，剩余 12 放不下另一组星格。上、左、下都有星，只能向右占用 R4C5。'),
    page([6,15,4,5],'和为 28 的星系还可用 5～9。若混用两个数字，最省的 6 和 5 也要 12＋15，只剩一个连接格。经 R1C6 最多接到 R1C5，接不到所需的五个星格。'),
    page([6,4,15,25,33],'因此其中的星格必须同数。R1C5 同行、R3C8 同宫、R4C7 同列，都不能接入。R2C7 属于另一个星系。'),
    page([...detour.layers.flat(),42],'右侧绕行要穿过两宫，各至少用四个不同数字。合计至少 '+detour.cost+'，超过 28－6×2＝16。可切换到「右侧绕行要花多少」查看。'),
    page(corridor,'所以只能从 R1C7 向左，再向下。R1C6 和 R2C6 都要留给和为 28 的星系。'),
    page([15,14,31,32],'回到 13。两个 4 用去 8，连接格只能合计 5。连续四格分成两对，每对至少为 3，所以最多走过三个连接格。'),
    page(route,'左边已封住，向右绕行太远。R4C7 同列、R2C4 同行，不能填 4。经 R3C7、R3C6，只有 R4C6 能及时接上。')
  ],[pathWalk(route,centers),detourWalk(detour)]];
  if(start[6]===511)return [6,6,'连接格的最小和','比较 5、6、7 各需要哪些同伴，留意连接格能用多少。',[
    outline(thirteen,'两个 4 之间的路径旋转半圈后正好重合。其余可连通的中心会让连接格之和超过 5。'),
    outline(fifteen,'R4C4 和 R4C5 只有两格时最多合计 12。能继续扩展的旋转中心只有一个，两格分别对应 R5C6、R5C5。'),
    page([6,5,7,15],'8 至少要四格，合计 32。三个 9 只剩一个连接格，三格若都与它相邻，必有两个 9 同行或同列。'),
    page(fiveProof.cells,'若填 5，两个单星格只能接到 R3C4 和 R4C3。这九格已用完 28，但旋转后还缺 R5C4。可切换分支查看。'),
    page(first,'若填 7，三格用去 21，只剩 7。沿必经路到 R2C6 后，只能再向左到 R2C5。上中宫三格至少用去 6。若往下再走一格，四格至少为 10，超出 7，只能向左接 R2C4。'),
    page([12,21,19,11,20],'还差一个单星格。R3C4 和 R2C4 同宫，最近能用的 R3C2 也要再加两个连接格。只剩 1，无法接通。'),
    page([6],'排除 5 和 7 后，只剩 6。两个三星格用去 12，余下 16 可以用来连接。')
  ],[exitWalk(passage),fiveWalk(fiveProof)]];
  if(start[12]===511)return [12,6,'补齐六颗星','从 R1C7 出发，找出还能接到的三星格。',[
    page(first,'6 只需再接一个三星格。右侧绕行至少要 20，走不通。从 R2C5 往下只能碰到单星格 R3C4，所以只能向左接 R2C4。'),
    page([3,4,5,13],'R1C6 和 R2C5 已被占用。再取 R1C4 会孤立 R1C5，单独的三星格只能填已用过的 3。因此 R1C4 必须留在外面。'),
    extent(6,six,'第二行连续三格只能旋转到 R1C6 至 R1C8。切换「找 6 的旋转中心」可核对位置。'),
    ...upper.map((h,j)=>outline(h,(j?'加上最后一对 R1C9、R2C3。':'只保留必需的三对格子。')+'只有 R2C4 能补足另外三颗星。'))],[sixWalk(starts,six)]];
  const grouped=groupedStar(start,proof);
  if(grouped)return grouped;
  const left=proof.split.left,cell=left.find(i=>start[i]===511);
  if(cell==null)return;
  // R3C4 sees both R1C5 and R5C4, forcing equal digits there.
  // Only 8 uses two triples. The other singles seeing R1C3 cannot be 5.
  const five=left.filter(i=>i===2||singles.includes(i)&&!peers[2].has(i));
  const steps=[
    extent(4,proof.north,'只剩 5 和 8，分别占三格和四格。蓝色范围内七个星格全要用。旋转后 R1C5 对应 R7C1，R3C4 对应 R5C2，左边的 10 不能占这两格。'),
    page([2,4,21,39],'R1C3、R1C5 同行，必不同。R3C4 同时看到同宫的 R1C5 和同列的 R5C4，后二者必须相同。'),
    page([4,39,2],'5 只需一个三星格，8 需要两个。因此相同的两格填 8，另一个三星格 R1C3 填 5。')];
  if(singles.includes(cell))steps.push(page([2,19,29,21,55],'R3C2、R4C3 都能看到 R1C3 的 5，只能填 8。两个单星 8 已用完，R3C4、R7C2 填 5。'));
  return [cell,five.includes(cell)?5:8,'星格染色','从同一行的两个三星格出发，找一个能同时看到另两格的单星格。',steps,[westWalk(proof)]];
}

// When all surviving shapes lie on the same column, the first
// over-budget prefix also rules out every longer extension.
function columnSum(anchor,total,options,start,m){
  const up=anchor-9,stop=anchor-18,down=anchor+9;
  if(!options.every(h=>h.every(i=>col(i)===col(anchor)&&i<=down))||
     ![anchor,up,stop].every(i=>single(start[i]))||start[down]!==511)return;
  const [a,b,c]=[anchor,up,stop].map(i=>ds[start[i]][0]);
  const max=ds[m[down]].at(-1),digit=total-a-b;
  if(a+b+c<=total||a+max>=total||digit<1||digit>9||!(m[down]&bit(digit)))return;
  const h=options.find(h=>h.length===3&&h.includes(up)&&h.includes(down));
  if(!h)return;
  return [down,digit,'沿列补和','从标记向上累加，哪一格会让总和超出限制？',[
    page([...new Set(options.flat())],'可用边界都在第 '+(col(anchor)+1)+' 列，向下最远到 '+name(down)+'。星系必须连续。'),
    page([anchor,up,stop],'向上两格就有 '+a+'＋'+b+'＋'+c+'＝'+(a+b+c)+'，超过 '+total+'。所以到 '+name(up)+' 就得停。'),
    page([anchor,down],name(down)+' 只剩 '+ds[m[down]].join('、')+'。只向下最多合计 '+a+'＋'+max+'＝'+(a+max)+'，必须同时向上。'),
    outline(h,'取上方一格后仍差 '+total+'－'+a+'－'+b+'＝'+digit+'，只能由下方一格补足。')
  ]];
}

// If a comet must use a particular pair, a common peer loses both
// digits even when neither endpoint has a known value yet.
function cometLocks(empty,need,m,comets,forced){
  for(const [a,b] of comets){
    if(!empty.includes(a)||!empty.includes(b))continue;
    const rest=empty.filter(i=>i!==a&&i!==b);
    const min=rest.reduce((s,i)=>s+ds[m[i]][0],0);
    // Consecutive digits x,x+1 cost 2x+1. Intersect the two
    // orientations as unordered pairs, without trying assignments.
    const lower=(m[a]&(m[b]>>1))|(m[b]&(m[a]>>1));
    const allowed=ds[lower].filter(x=>2*x+1<=need-min);
    if(allowed.length!==1)continue;
    const x=allowed[0],pair=bit(x)|bit(x+1);
    for(const i of rest)if(peers[i].has(a)&&peers[i].has(b)&&single(m[i]&~pair)){
      const digit=ds[m[i]&~pair][0];
      const shared=groups.findIndex(h=>[a,b,i].every(j=>h.includes(j)));
      const rule=shared<0?'与这两格都不能重复': '在同一'+groupName(shared).at(-1)+'，不能再填这两个数';
      forced.set(i,{digit,reason:list([a,b])+' 必占 '+x+' 和 '+(x+1)+'。'+name(i)+rule+'，只剩 '+digit+'。',
        detail:page(empty,list(rest)+' 至少用去 '+rest.map(j=>ds[m[j]][0]).join('＋')+'＝'+min+'。彗星两端最多合计 '+need+'－'+min+'＝'+(need-min)+'，相邻数中只有 '+x+' 和 '+(x+1)+' 符合。')});
    }
  }
}

function localMove(start,comets,totals,areas){
  const m=start.slice(),why=all.map(()=>[]),offers=[];
  function offer(i,label,prompt,steps){
    if(start[i]===511&&single(m[i]))offers.push([i,ds[m[i]][0],label,prompt,steps]);
  }
  const best=()=>offers.sort((a,b)=>a[4].length-b[4].length)[0];
  const deps=h=>[...new Set(h.flatMap(i=>why[i]))];
  for(const i of all)if(start[i]===511){
    const seen=new Map();
    for(const j of peers[i])if(single(start[j]))seen.set(start[j],j);
    for(const v of seen.keys())m[i]&=~v;
    why[i]=[page([i,...seen.values()],name(i)+' 排除同行、同列、同宫已有数字，剩 '+ds[m[i]].join('、')+'。')];
    offer(i,'唯一候选','检查同行、同列与同宫用掉的数字。',why[i]);
  }
  function positions(){
    for(const [k,h] of groups.entries())for(let d=1;d<=9;d++){
      const places=h.filter(i=>m[i]&bit(d));
      if(places.length!==1||start[places[0]]!==511)continue;
      const i=places[0],others=h.filter(j=>j!==i&&start[j]===511),sources=new Set(),indirect=[];
      for(const j of others){
        const x=[...peers[j]].find(a=>start[a]===bit(d));
        if(x!=null)sources.add(x);else indirect.push(j);
      }
      offers.push([i,d,'唯一位置','检查'+groupName(k)+'里哪个数字只剩一个落点。',[...deps(indirect),
        page([i,...h.filter(x=>x!==i),...sources],(sources.size?list([...sources])+' 的 '+d+' 排除同组空格。':'')+groupName(k)+'只有 '+name(i)+' 能填 '+d+'。')]]);
    }
  }
  positions();
  if(offers.length)return best();
  const beforeComets=m.slice(),cometSteps=new Set();
  let changed=true;
  while(changed){
    changed=false;
    for(const pair of comets)for(const i of pair){
      const j=pair.find(x=>x!==i),after=m[i]&((m[j]<<1)|(m[j]>>1));
      if(after===m[i])continue;
      changed=true;
      why[i]=[...deps(pair),page([i,j],name(j)+' 可取 '+ds[m[j]].join('、')+'。彗星两端相差 1，'+name(i)+' 只剩 '+ds[after].join('、')+'。')];
      cometSteps.add(why[i].at(-1));
      m[i]=after;
      offer(i,'彗星连续数','比较彗星两端，哪些候选能相差 1？',why[i]);
    }
    positions();
    if(offers.length)return best();
  }
  // A boundary may only be dropped by an explicit contradiction. An
  // inconclusive boundary stays live and blocks non-unanimous moves.
  for(const [key,total] of Object.entries(totals)){
    const options=areas[key],survive=[],rejected=[];
    const straight=columnSum(+key,total,options,start,m);
    if(straight){offers.push(straight);continue;}
    for(const h of options){
      const empty=h.filter(i=>start[i]===511),filled=h.filter(i=>single(start[i]));
      const used=filled.reduce((n,i)=>n+ds[start[i]][0],0),need=total-used;
      const lo=empty.reduce((n,i)=>n+ds[m[i]][0],0),hi=empty.reduce((n,i)=>n+ds[m[i]].at(-1),0);
      const prefix='星系总和 '+total+'，已填合计 '+used+'。';
      if(used>total||!empty.length&&need){
        rejected.push(outline(h,prefix+(used>total?'已超出总和。':'没有空格能补足差额。')));continue;
      }
      const sum=prefix+'余下 '+empty.length+' 格需合计 '+total+'－'+used+'＝'+need+'。';
      if(empty.length===1){
        const i=empty[0];
        if(need>9||need<1||!(m[i]&bit(need))){
          rejected.push(outline(h,sum+name(i)+' 只有 '+ds[m[i]].join('、')+'，不能补足。'));continue;
        }
        survive.push({h,empty,sum,forced:new Map([[i,{digit:need}]])});
        continue;
      }
      if(need<lo||need>hi){
        const low=need<lo;
        rejected.push(outline(h,sum+(low?'最少':'最多')+'为 '+empty.map(i=>ds[m[i]].at(low?0:-1)).join('＋')+'＝'+(low?lo:hi)+'，排除。'));continue;
      }
      const forced=new Map();
      if(empty.length&&(need===lo||need===hi)){
        const low=need===lo,values=empty.map(i=>ds[m[i]].at(low?0:-1));
        const bound=(low?'最小':'最大')+'和恰好为 '+values.join('＋')+'＝'+need+'，每格都要取'+(low?'最小':'最大')+'值。';
        const k=empty.findIndex((i,j)=>empty.some((x,y)=>y<j&&peers[i].has(x)&&values[j]===values[y]));
        if(k>=0){
          const other=empty.find((x,y)=>peers[empty[k]].has(x)&&values[y]===values[k]);
          rejected.push(outline(h,sum+bound+name(other)+' 和 '+name(empty[k])+' 都要填 '+values[k]+'，违反互异规则。'));continue;
        }
        empty.forEach((i,j)=>forced.set(i,{digit:values[j],reason:bound}));
      }
      cometLocks(empty,need,m,comets,forced);
      survive.push({h,empty,sum,forced});
    }
    if(!survive.length)continue;
    for(const [i,{digit}] of survive[0].forced){
      if(!survive.every(s=>s.forced.get(i)?.digit===digit))continue;
      const steps=[];
      if(rejected.length)steps.push(page([+key],'和为 '+total+' 的星系有 '+options.length+' 种候选边界。按当前数字排除 '+rejected.length+' 种，可切换「排除边界」核对。'));
      for(const {h,empty,sum,forced} of survive){
        steps.push(outline(h,sum));
        const {detail,reason}=forced.get(i);
        if(detail){
          steps.push(page(empty,'按行、列、宫排除后，'+empty.map(j=>name(j)+' 可填 '+ds[beforeComets[j]].join('、')).join('。')+'。'),
            ...deps(empty).filter(e=>cometSteps.has(e)),detail);
        }
        else if(reason)steps.push(...deps(empty));
        if(reason)steps.push(outline(h,reason));
      }
      const prompt=survive[0].forced.get(i).detail?
        '先给彗星以外的空格留出最小和，彗星两端还能用多少？':
        '先扣除和为 '+total+' 的星系内已填数字，再对照可行边界。';
      offers.push([i,digit,'旋转星系补和',prompt,steps,
        rejected.length?[{region:[+key],label:'排除边界',steps:rejected,conclusion:'这些形状都无法凑出标记总和。'}]:[]]);
    }
  }
  return best();
}

let cached;
export function galaxyHint(start,board,rules,totals,focus){
  const {cells,weights}=rules.find(r=>r.type==='star_count');
  const comets=rules.filter(r=>r.type==='kropki').map(r=>r.cells);
  const signature=JSON.stringify([cells,weights,comets]);
  if(cached?.signature!==signature)cached={signature,proof:grouping(cells,cells.filter((_,k)=>weights[k]===3),comets)};
  const {proof}=cached;
  if(!proof)return;
  const pending=cells.some(i=>start[i]===511);
  const move=pending?(localMove(start,comets,{})??starMove(start,cells,weights,proof)):localMove(start,comets,totals,proof.areas);
  if(!move)return;
  const [cell,digit,label,guidePrompt,steps,checks=[]]=move;
  if(focus>=0&&focus!==cell||board[cell]!==bit(digit))return;
  const conclusion=name(cell)+' 填 '+digit+'。';
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt,sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:steps.at(-1).text+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...checks]}};
}
