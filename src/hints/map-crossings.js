import {visibleRedPairs,redCenter} from './map-zipline.js';
// Authored routes crossing sector boundaries on the original 40x50 map.
const paths=[
  [1334,...Array.from({length:12},(_,k)=>1384+50*k),1933],
  [1428,1429,1479,1529]
];
export const mapDoors=new Set([418,977,1658,879,870,1045,949,1295,1349,1084,1932,1929,1826,1581,1628,1733,1583,1529, ...paths[0]]);
export function crossingHint(puzzle,g,rules){
  const lit=i=>g.visible[i]===true;
  const value=i=>lit(i)?Number(puzzle.cells[i]?.given??g.cells[i].value)||0:0;
  function step(cell,d,method,sources,reason){
    if(!Number.isInteger(d)||d<0||d>9||g.cells[cell]?.value!=null||puzzle.cells[cell]?.given!=null||
      !lit(cell)&&!mapDoors.has(cell))return null;
    return {method,cell,level:3,before:[],remaining:[d],removed:[],placement:true,adventure:true,
      fogEntry:!lit(cell),sources,reason};
  }
  const read=i=>lit(i)?puzzle.cells[i]?.given??g.cells[i].value:null;
  // Off-grid miniatures teach how blanks differ from a numeric zero.
  const lessons=[
    [418,[419],[8],4,'kropki','黄金神殿边缘的黑点一侧是 8，另一侧只能是 4。'],
    [1658,[1608,1609],[5,6],0,'whisper','两条耳语线分别连到 5 和 6。网格外允许 0，只有 0 能同时与它们相差至少 5。'],
    [1601,[1555],[8],9,'thermo','箭头圆圈也是温度计末端，必须比圆头的 8 大，只有 9。'],
    [1604,[1555,1601],[8,9],1,'arrow','箭杆还缺 9 − 8 = 1。严格递增的 8 和 9 之间不能填数，只能填在箭杆离开温度计的那一格。'],
    [1751,[1801],[0],0,'kropki','黑点两边都要填数。0 的两倍仍然是 0。'],
    [1803,[1753],[8],4,'kropki','黑点另一端为 8，16 超出范围，只能填 4。'],
    [1802,[1801,1803],[0,4],9,'whisper','跳过空白后 0 和 4 相差不足 5，中间必须补数。与两端都相差至少 5 的只有 9。'],
    [1902,[1904],[8],9,'thermo','红线中心必须填数，沿温度计从 8 严格上升，只能到 9。'],
    [1901,[1904,1902],[8,9],9,'zipline','8 和 9 之间的温度计格只能留空。红线两端合计 9，另一端须填 9。']
  ];
  for(const [i,src,ds,d,t,why] of lessons){
    if((i===1901||i===1902)&&![151,351,1901,1902,1903,1904].every(lit))continue;
    if((lit(i)||mapDoors.has(i))&&src.every((j,k)=>read(j)!=null&&value(j)===ds[k])&&
      lit(({whisper:201,thermo:151,arrow:156,zipline:351,kropki:206})[t])){
      const h=step(i,d,t,src,why);
      if(h)return h;
    }
  }
  const center=redCenter,pairs=visibleRedPairs(puzzle,g);
  if(pairs.length&&value(center)){
    for(const [k,[a,b]] of pairs.entries())for(const [x,y] of [[a,b],[b,a]]){
      if(read(y)==null)continue;
      const d=value(center)-Number(read(y));
      // A zero remainder off-grid can also mean a blank.
      if(!d)continue;
      const previous=k?pairs[k-1][x===a?0:1]:center;
      const sources=[...new Set([center,y,previous].filter(lit))];
      const gap=pairs.slice(0,k).some(pair=>pair.some(i=>!lit(i)));
      const h=step(x,d,'zipline',sources,
        '从红线中心 R23C50 沿两边各数 '+(k+1)+' 格。'+
        (gap?'中途有一格仍在雾中，两边线头指向同一个已填格，计作一格。':'')+
        (!lit(x)?'从 R'+(1+Math.floor(previous/50))+'C'+(1+previous%50)+' 伸出的红线指向紧邻的雾格。':'')+'等距两格的和等于中心数。另一侧为 '+read(y)+'，所以这里是 '+value(center)+' − '+read(y)+'。');
      if(h)return h;
    }
  }
  for(const r of rules)if(r.type==='map_eye'){
    const [head,...ray]=r.cells;
    if(value(head)||!ray.every(value))continue;
    let high=0;
    const records=ray.filter(i=>{
      if(value(i)<=high)return false;
      high=value(i);return true;
    });
    const h=step(head,records.length,'map_eye',records,
      '从眼睛沿箭头方向依次看，只有 '+records.map(value).join('、')+' 比前面所有数字都大。');
    if(h)return h;
  }
  if(lit(256))for(const path of paths){
    // Both endpoints and the route must be identifiable. A single
    // covered square between two exposed line stubs can still be counted.
    if(!lit(path[0])||!lit(path.at(-1))||path.some((i,k)=>!lit(i)&&!lit(path[k-1])))continue;
    for(const [k,cell] of path.entries()){
      const from=path[path.length-1-k];
      if(!value(from))continue;
      const h=step(cell,value(from),'palindrome',[from],
        '蓝色巡游线从两端读出的数字相同。从两端各数第 '+(Math.min(k,path.length-1-k)+1)+' 格，已知一端为 '+value(from)+'。');
      if(h)return h;
    }
  }
  for(const r of rules){
    if(!['whisper','kropki'].includes(r.type))continue;
    for(let k=1;k<r.cells.length;k++)for(const [a,b] of [[r.cells[k-1],r.cells[k]],[r.cells[k],r.cells[k-1]]]){
      if(!value(a)||!rules.some(z=>z.type==='map_grid'&&z.cells.includes(b)))continue;
      const d=value(a);
      const keep=Array.from({length:9},(_,i)=>i+1).filter(x=>r.type==='whisper'?
        Math.abs(x-d)>=5:x===2*d||d===2*x);
      if(keep.length!==1)continue;
      const h=step(b,keep[0],r.type,[a],r.type==='whisper'?
        '已知相邻数字是 '+d+'，1 至 9 中只有 '+keep[0]+' 与它至少相差 5。':
        '黑点另一侧为 '+d+'，1 至 9 中只有 '+keep[0]+' 与它成两倍关系。');
      if(h)return h;
    }
  }
}

export function originalMap(p){
  return p.rows===40&&p.cols===50&&p.key==='sxsm_SkepticalMario_672d181e5b757001e64d1b4bea95df39'&&
    p.hintConstraints?.some(r=>r.type==='map_grid');
}
