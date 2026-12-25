import {range,bit,digits,single,at,name,artifacts,placement,elimination} from './lineage-common.js';
import {secrets} from './lineage-secrets.js';

// Lineage of Logic. The pinned sidecar distinguishes the bundled drawing
// from imports reusing its id. Never read a solution or a fog trigger here.
export function lineage(p){
  return p?.rows===50&&p.cols===50&&p.key==='sxsm_SkepticalMario_c2d329dea6268182805b1ac32f7d2b36'&&
    p.sectors?.length===175&&p.hintConstraints?.some(r=>r.type==='killer'&&r.cells[0]===1673);
}
const rewards=new Map([[1383,1],[2333,4],[1076,9],[825,6],[1816,9],[1395,3],[171,4],[2298,2],[1210,'X']]);
const segments=[
  [1659,1660,1661],[1662,1612,1613,1663,1664],[1414,1464,1413],
  [1664,1615,1566],[1567,1568],[1519,1518,1517,1467,1417],[1366,1316,1365],
  [1415,1414,1464],[1364,1315,1265,1266],[1267,1317,1368],[1418,1469],[1420,1471,1520],
  [1569,1618,1668,1619],[1620,1621,1671,1672],[1672,1673,1674],[1625,1626,1627],
  [1578,1579,1580],[1579,1580,1531],[1532,1482],[1481,1480,1479],[1430,1381],[1382,1383,1334],
  [1088,1089,1090,1040],[1091,1092],[1142,1141],[1190,1189,1240],
  [1241,1242,1193,1243],[1292,1342,1341],[1290,1289,1340],[1391,1392,1393]
];
const extent='入口左下宫的三格最多是 4＋5＋6，右下宫的五格至少是 1＋2＋3＋4＋5。两段同和，只能都是 15。';
// The laboratory segment crosses three boxes (2, 5 and 4 cells).
// Its digit sum is at most 17+35+30=82 and three distinct doublers
// can add at most 9+8+7. A starting value of 10 leaves only 101.
// Reaching 101 requires a doubler in each of the three boxes on the
// line: two could only bring the total to 99.
const labLine=[1992,2043,1994,1995,1996,2045,2046,1998,2047,2048,2097];
function labSupports(board,short){
  const support=range(short?13:11).map(()=>0),row=[0,0,0],col=range(9).map(()=>0),values=[];
  const max=[0,9,17,24,30,35];
  function walk(k,total,boxMask,doubled,rows,boxDouble){
    if(k===11){
      if(total!==101)return;
      if(short){
        // A two-digit sum in one cell requires a doubler there.
        let ok=false;
        for(const x of digits[board[2146]]){
          const y=2*x-10;
          if(x===5||y<1||doubled&bit(x)||!(board[2095]&bit(y)))continue;
          support[11]|=bit(x);support[12]|=bit(y);ok=true;
        }
        if(!ok)return;
      }
      values.forEach((d,j)=>support[j]|=bit(d));
      return;
    }
    const end=k<2?2:k<7?7:11;
    const remaining=end===2?65:end===7?30:0;
    const extra=[9,8,7,6,5,4].filter(d=>!(doubled&bit(d))).slice(0,3-digits[doubled].length).reduce((a,b)=>a+b,0);
    if(total+max[end-k]+remaining+extra<101)return;
    const i=labLine[k],r=Math.floor(i/50)-39,c=i%50-41;
    for(const d of digits[board[i]&~(row[r]|col[c]|boxMask)]){
      row[r]|=bit(d);col[c]|=bit(d);values[k]=d;
      for(let use=0;use<=1;use++){
        if(use&&(c===2||short&&c===5))continue;
        if(use&&(boxDouble||rows&bit(r)||doubled&bit(d)||d===5))continue;
        if(k+1===end&&!boxDouble&&!use)continue;
        walk(k+1,total+d*(1+use),k+1===end?0:boxMask|bit(d),
          use?doubled|bit(d):doubled,use?rows|bit(r):rows,k+1!==end&&(boxDouble||use));
      }
      row[r]^=bit(d);col[c]^=bit(d);
    }
  }
  walk(0,0,0,0,0,false);
  return support;
}
export function model(p,g){
  const lit=i=>g.visible[i]===true;
  const read=i=>lit(i)?p.cells[i].given??g.cells[i].value:null;
  const board=new Uint16Array(2526),houses=[],pairs=[],sums=[],targets=new Set();
  const pair=(a,b,test,label)=>{
    if(board[a]&&board[b]&&(lit(a)&&lit(b)||[1671,2084].includes(a)&&lit(b)||lit(a)&&[1725,1728].includes(b)||[1981].includes(a)&&lit(b)))pairs.push({a,b,test,label});
  };
  const house=(cells,label,all=0)=>houses.push({cells,label,all});
  const zone=(id,n,boxW,boxH,max=n)=>{
    const z=p.sectors[id],cells=z.cells;
    if(!cells.some(lit))return;
    const mask=(1<<(max+1))-2;
    const title=id===78?'阳台':id===64?'办公室':z.author;
    for(const i of cells){
      board[i]=(board[i]||mask)&mask;
      if(read(i)==null&&g.cells[i].value==null&&(lit(i)||lit(({62:400,63:450,64:500,65:550,67:600,68:650,70:800,71:750,72:850,73:950,74:1000,75:1050,76:1100,77:1150,78:905})[id])))targets.add(i);
    }
    for(let k=0;k<n;k++){
      house(cells.slice(k*n,k*n+n),title+'第 '+(k+1)+' 行',n===max?mask:0);
      house(range(n).map(j=>cells[j*n+k]),title+'第 '+(k+1)+' 列',n===max?mask:0);
    }
    if(!boxW)return;
    const stride=id===79?2:boxW;
    for(let r=0;r+boxH<=n;r+=id===79?2:boxH)for(let c=0;c+boxW<=n;c+=stride){
      house(range(boxW*boxH).map(k=>cells[(r+Math.floor(k/boxW))*n+c+k%boxW]),
        title+' '+name(cells[r*n+c])+' 所在宫',mask);
    }
    const hot=i=>Number(p.sectors[67].cells.includes(i));
    if(id===74||id===72)for(const i of cells)for(const d of id===74?[49,51]:[1,50]){
      const j=i+d;
      if(!cells.includes(j))continue;
      const heat=hot(i)+hot(j);
      pairs.push({a:i,b:j,test:id===74?(a,b)=>a!==b:(a,b)=>![5,10].includes(a+b+heat),
        label:id===74?'王室寝宫对角不能重复':'舞厅相邻数值之和不能是 5 或 10'+(heat?'，厨房重叠格按数字加 1 计算':'')});
    }
  };
  zone(95,6,3,2);
  for(const id of [63,64,67,68,71,72,73,74,75,76,77,62])zone(id,9,3,3);
  zone(65,6,3,3,9);zone(70,9,0,0);zone(78,6,2,3);zone(79,7,3,3,9);
  if(lit(1358))house([1352,1355,1358,1502,1505,1508,1652,1655,1658],'行之村九宫右上角各不相同',1022);
  for(const i of [1501,1602])if(lit(i))for(const d of [-51,-49,49,51])
    pairs.push({a:i,b:i+d,test:(x,y)=>x!==y,label:name(i)+' 的村民不愿与对角格相同'});
  for(const i of [1504,1555,1703])if(lit(i))for(const d of [-50,-1,1,50])
    pairs.push({a:i,b:i+d,test:i===1703?(x,y)=>x>y:(x,y)=>![5,10].includes(x+y),
      label:i===1703?'村民的宝库格比四邻都大':name(i)+' 的村民与四邻之和不能为 5 或 10'});
  if(lit(1503)&&read(1503)==9&&read(1504)==2)
    sums.push({cells:[1453,1502,1553],anyOne:true,label:'R31C4 的村民说邻格能和自己凑成 10，因此至少有一个 1。'});
  if(lit(1403)&&read(1403)==3&&read(36)==='O'&&read(41)==='N'&&read(34)==='D'&&read(38)==='T'){
    const label='用密码表把村民的 3 换成 O。横竖都要能正读和反读成英文单词，可用 NOD / DON、TON / NOT 中不重复且符合行列的组合。';
    for(const [a,b] of [[1402,1404],[1353,1453]])
      pairs.push({a,b,test:(x,y)=>x===8&&[1,5].includes(y)||y===8&&[1,5].includes(x),label});
  }
  if(lit(800)){
    // A sewer region is uncovered as a unit. Do not use its outline
    // until every cell of that region has been revealed, or the three
    // surrounding revealed regions completely enclose the corner pocket.
    const sewerBoxes=[
      [1764,1765,1813,1814,1815,1865,1914,1915,1965],
      [1761,1762,1763,1811,1812,1862,1863,1864,1913],
      [1963,1964,2014,2015,2063,2064,2065,2114,2115],
      [2109,2110,2111,2160,2161,2162,2163,2164,2165],
      [1959,2009,2011,2059,2060,2061,2062,2112,2113],
      [1757,1758,1759,1760,1807,1857,1907,1957,1958],
      [2007,2008,2057,2058,2107,2108,2157,2158,2159],
      [1910,1911,1912,1960,1961,1962,2010,2012,2013],
      [1808,1809,1810,1858,1859,1860,1861,1908,1909]
    ];
    for(const cells of sewerBoxes)if(cells.every(lit))house(cells,'下水道已揭示的不规则宫',1022);
    if(!sewerBoxes[6].every(lit)&&[3,4,5].every(k=>sewerBoxes[k].every(lit)))
      house(sewerBoxes[6],'下水道左下方被已揭示宫格围出的九格必为同一不规则宫',1022);
  }
  // The tunnel sections share rows and columns across gaps. Only use
  // sections whose outlines are already fully exposed.
  const tunnel=[];
  for(const id of [69,89,90,91,92,93]){
    const cells=p.sectors[id].cells;
    const outlined=((id===69||id===92)&&cells.includes(2321)&&lit(2321))||
      (id===69&&cells.slice(6,12).every(lit));
    for(const i of cells.filter(i=>lit(i)||outlined)){
      board[i]=1022;
      if(read(i)==null)targets.add(i);
      tunnel.push(i);
    }
    const width=p.sectors[id].width;
    for(let c=0;c<width;c+=3){
      const box=cells.filter((_,k)=>Math.floor(k%width/3)===c/3);
      if(outlined||box.every(lit))house(box,'隧道九宫',1022);
    }
  }
  for(const key of [i=>i%50,i=>Math.floor(i/50)]){
    for(const k of new Set(tunnel.map(key)))house(tunnel.filter(i=>key(i)===k),'隧道跨段行列');
  }
  // A cracked wall may contain zero. Infer the alphabet from the
  // player's four distinct symbols, never from the solution metadata.
  for(const id of [80,81,82,83,84,85,86,87,94]){
    const cells=p.sectors[id].cells;
    if(!cells.every(lit))continue;
    const known=cells.reduce((m,i)=>read(i)==null?m:m|bit(Number(read(i))),0);
    const all=digits[known].length===4?known:0;
    for(const i of cells){
      board[i]=all||1023;
      if(read(i)==null)targets.add(i);
    }
    for(const k of range(4)){
      house(cells.slice(4*k,4*k+4),'暗室第 '+(k+1)+' 行',all);
      house(cells.filter((_,j)=>j%4===k),'暗室第 '+(k+1)+' 列',all);
      house(cells.filter((_,j)=>2*Math.floor(j/8)+Math.floor(j%4/2)===k),'暗室第 '+(k+1)+' 宫',all);
    }
  }
  if(lit(107)&&lit(1655)&&lit(1452)&&[782,927,980].every(lit)&&read(1901)==4&&read(1902)==9){
    const cells=p.sectors[81].cells;
    for(const i of cells){
      board[i]=1023;
      if(read(i)==null&&g.cells[i].value==null)targets.add(i);
    }
    const all=bit(1)|bit(4)|bit(6)|bit(9);
    for(let k=0;k<4;k++){
      house(cells.slice(k*4,k*4+4),'爬行通道的食谱要求 1、4、9，第一个汉堡的夹心和为 6，第四种数字只能是 6。每行',all);
      house(cells.filter((_,j)=>j%4===k),'爬行通道每列',all);
      house(cells.filter((_,j)=>2*Math.floor(j/8)+Math.floor(j%4/2)===k),'爬行通道每宫',all);
    }
    for(const i of cells)board[i]&=all;
    for(const [ids,a,b,n] of [[[778,779,780,781],4,9,6],[[928,929,930,931],1,9,0],[[780,830,880,930],1,9,6]])
      sums.push({cells:ids,ends:[a,b],total:n,cache:new Map(),label:'村民提示上层走廊旁有 4×4 密室。'+a+' 与 '+b+' 之间的数字合计 '+n+'。'});
  }
  if(lit(205))for(let k=405;k<Math.min(439,p.lines.length);k+=2){
    const [a,b]=[...new Set(p.lines[k].wayPoints.map(at))];
    if((lit(a)||lit(b))&&board[a]&&board[b])pairs.push({a,b,test:(x,y)=>x===2*y||y===2*x,label:'桥形线索两侧数值成两倍关系'});
  }
  if(lit(207)){
    const jars=artifacts(p,lit);
    const counts=range(10).map(d=>jars.filter(i=>read(i)==d).length);
    for(const i of jars){
      if(!board[i])board[i]=1022;
      if(read(i)!=null)continue;
      targets.add(i);
      for(const d of range(10))if(counts[d]>=d)
        pairs.push({a:i,b:i,test:x=>x!==d,label:d===0?'陶罐上的数至少为 1':'已找到 '+d+' 个标有 '+d+' 的陶罐，数量已满'});
    }
  }
  if(lit(57))for(const [a,b] of [[2157,2207],[1751,1801],[1659,1658],[483,484]]){
    if(!lit(a)&&!lit(b))continue;
    for(const i of [a,b]){
      if(!board[i])board[i]=1023;
      if(read(i)==null&&g.cells[i].value==null)targets.add(i);
    }
    pairs.push({a,b,test:(x,y)=>x+y===10,label:'十之钥要求锁孔两侧合计 10'});
  }
  if(lit(155)&&lit(580)&&lit(581)&&!lit(531)&&Number(read(580))+Number(read(581))===9)sums.push({cells:[580,581,531],zip:true,heat:0,label:"可见箭身合计已达到 9，无法继续延长，紧邻的墙格等于 9。"});
  if(lit(155)&&lit(580)&&!lit(581))
    pairs.push({a:580,b:581,test:(a,b)=>a+b<=9,label:'箭身向右延伸，两格合计不能超过墙格上限 9'});
  if(lit(250)){
    for(const cells of [
      [1527,1586,1528,1529,1530,1581,1582,1583,1534,1535,1536],
      [426,620,475,525,575,574,573,572,571],
      [426,324,425,375,374],
      [324,370,323,322,321],
      [370,317,319,318],
      [317,117,266,216,166,217,268,218,168],
      [117,16,116,66],[16,118,17,18,68],[118,124,119,120,71,122,123],
      [1490,1586,1539,1538,1587],[1490,1540,1491,1542,1591],
      [1540,1835,1589,1588,1637,1686,1735,1785],
      [1835,1640,1786,1737,1688,1638,1639],
    ]){
      const [a,b,...inside]=cells;
      if(!lit(a)||!lit(b)||!cells.every(i=>board[i]))continue;
      if(!inside.every(lit)&&!(a===426&&b===324&&lit(375)&&lit(425)))continue;
      if(a===426&&b===324&&!lit(374))targets.add(374);
      sums.push({cells,pea:true,cache:cells.length<=8?new Map():null,label:'豌豆线从 '+name(a)+' 到 '+name(b)+'，中间 '+inside.length+' 格之和等于端点数字正序或倒序拼成的数。'});
    }
  }
  if(lit(250)&&lit(105)&&read(324)==2&&read(370)==1&&[317,318,319,321,322,323].every(lit))
    sums.push({cells:range(9).map(k=>316+k),observatory:true,cache:new Map(),
      label:'右边三个连续数的和为 12 或 21，只能选 345 或 678。左边两格的和至少 11，不能含 1。若左端是 1，两格要凑 11，但 2 和右侧三个数已占用，找不到合适的一对。再排除下方 1 所在的宫。'});
  if(lit(105)&&lit(250)&&[117,167,217,267,317,166,168,216,218,266,268].every(lit)){
    sums.push({cells:[117,167,217,267,317],observSum:true,
      label:'这一宫九格共 45，豌豆线经过其中七格，七格之和为 45 减去未经过的 R4C18 与 R6C18。这两格均与 R5C18 差 1 且同列互异，七格之和等于两端点 R3C18 与 R7C18 正序或倒序拼成的两位数。'});
  }
  if([316,67,174,22,422,169,219,220,270,271].every(lit)){
    const code=[..."TEN"].map(c=>range(10).find(d=>read(33+d)===c));
    if(code.every(Number.isInteger)){
      const label="三张纸条说明望远镜的校准码是 TEN，查密码表得 "+code.join("、")+"。沿中间三格填写，电池数字必须分别小于最小值、大于最大值。";
      for(const [k,i] of [219,220,270].entries())sums.push({cells:[i],total:code[k],evidence:[316,67,174,...code.map(d=>33+d)],label});
      for(const [a,b] of [[169,271],[22,422]])pairs.push({a,b,test:(x,y)=>Math.min(x,y)<Math.min(...code)&&Math.max(x,y)>Math.max(...code),label});
    }
  }
  const bridge=[1640,1943,1641,1642,1692,1742,1741,1691,1690,1740,1789,1788,1787,1837,1887,1888,1838,1839,1889,1890,1891,1892];
  if([50,100,150,200,250].every(lit)&&p.sectors[79].cells.every(lit)){
    sums.push({cells:[590,589,638,688,739,740,691,641],heart:true,
      label:'紫线每次穿宫等和。重叠格同时计入两宫。消去共有的格子，R12C41 等于 R13C39 加 R14C39，R15C40 等于 R12C40 加 R13C39，R13C42 等于 R15C40 加 R15C41。'});
    sums.push({cells:[587,889,738],zip:true,heat:0,label:'心脏的两个方框相加等于中心星号，跳过途中无标记的格子。'});
    for(const [a,b] of [[688,737],[739,788]])pair(a,b,(x,y)=>Math.abs(x-y)>=5,'心脏的绿色耳语线两端相差至少 5');
    sums.push({cells:[787,836,837,788,737,786],insideLine:true,label:'红色夹心线六格在同一个宫。两个端点之间要容纳四个不同数字，因此至少相差 5。'});
    sums.push({cells:[639,690,588,587,586,635,685,735,785,835,886,887,888,889,890,841,791,741],pea:true,
      label:'沿心脏外圈的豌豆线，十六格总和等于两个端点按某种顺序拼出的两位数。'});
  }
  // Trace only orthogonal prime-sum edges on the already played map.
  if(lit(300)&&lit(305)&&read(1558)==3&&read(767)==4&&read(768)&&read(772)==2){
    const value=i=>Number(read(i))+Number(p.sectors[67].cells.includes(i));
    const prev=new Map([[1558,null]]);
    for(const i of prev.keys())for(const j of [i+1,i-1,i+50,i-50]){
      if(prev.has(j)||!Number(read(j))||Math.abs(j%50-i%50)>1)continue;
      if([2,3,5,7,11,13,17,19].includes(value(i)+value(j)))prev.set(j,i);
    }
    if(prev.has(767)){
      const route=[];
      for(let i=767;i!=null;i=prev.get(i))route.unshift(i);
      for(const i of [765,766]){
        if(!board[i])board[i]=1022;
        if(read(i)==null&&g.cells[i].value==null)targets.add(i);
      }
      const label='从安的位置沿质数和路径到舞厅左侧的 R16C18。往阳台方向再走一格必须与 4 凑质数，不能是 2。R16C19 的红色闪烁格向左找 2，右侧四格已有 2，不能等距，因此左边第三格是 2。';
      sums.push({cells:[765],total:2,label,evidence:[...route,772]});
      pairs.push({a:767,b:766,test:(x,y)=>[5,7,11,13].includes(x+y),label});
    }
  }
  if(lit(250)&&bridge.every(lit)){
    sums.push({cells:bridge,pea:true,lab:true,label:'跨区豌豆线要同时考虑实验室翻倍。最后两个中间格同宫，最多一个翻倍。把可行总和与两端数值的两种拼法比对，超过 9 的端点保留两位。'});
  }
  if(lit(250)&&bridge.every(lit)&&read(1640)==3&&read(1943)==5&&labLine.every(lit)&&lit(2147)){
    const base=bridge.slice(2).reduce((s,i)=>s+Number(read(i)),0);
    if(base===103&&bridge.slice(2).every(i=>read(i)!=null)){
      const label='军械库长线已有 103，端点 3 与实验室的 5 只能拼成 103，故 5 翻倍为 10。下一段三宫最多 17＋35＋30，再加三次翻倍至多 106。以 10 为端点只能拼成 101，三个宫都要在线上翻倍。';
      sums.push({cells:[2147],total:1,evidence:bridge,label});
      const short=lit(2146)&&lit(2095)&&read(2147)==1;
      // With the lab's first two doublers fixed, the line uses one in
      // each middle box. Column 44 is taken, so R40C43 is doubled.
      // Row 42 then forces the 9, and column 47 leaves R41C46.
      if(short&&read(2146)==6){
        if(lit(107)&&lit(2140)&&read(2101)&&read(2102))
          sums.push({cells:range(9).map(k=>2141+k),ends:[+read(2101),+read(2102)],total:23,cache:new Map(),
            label:'蛋糕要求两种食材之间的数值合计 23。R43C47 的 6 翻倍为 12，其余格按原数字计算。'});
        if(lit(157)&&lit(1796))
          sums.push({cells:range(9).map(k=>1846+50*k),xsum:true,total:24,cache:new Map(),
            label:'第 47 列从上取首格所示的格数，数值之和为 24。若取到第七格，6 按 12 计算。'});
        if(lit(155)&&[1945,1944,1994].every(lit))
          sums.push({cells:[1945,1944,1994],zip:true,heat:0,label:'第 39 行的翻倍格在第 44 列，第 40 行的翻倍格在第 43 列，因此墙上的两格直接相加。'});
      }
      if(short&&read(2146)==6&&read(2097)==9&&read(1994)==9&&read(1995)==6&&read(1996)==3&&lit(255)&&lit(2241)&&[1841,1891,1991,2041].every((i,k)=>read(i)==[3,2,5,4][k])){
        const proof='长线三宫各有翻倍格。第 44、47 列已用，所以翻倍的是 R40C43、R41C46 和 R42C48。设前两格为 A、B。三宫上限分别为 2A＋9、2B＋9＋6＋3＋8、30＋9。合计要到 101，所以 A＋B 至少为 14；排除已翻倍的 5、6、9，只剩 7 和 8。第 42 列剩余可翻倍数字只有 1。若 1 在箭尖，走两格仍在同宫，无法重复箭尾。因此 1 在箭尾。';
        if(read(2191)==1&&read(2241)==7&&read(2248)==2&&read(2249)==4&&read(1844)==2&&read(1848)==9&&lit(1898)){
          sums.push({cells:[1898],total:3,evidence:[1844,1848,2191,2241,2248,2249],label:'折弯箭头指定 R45C49 数值为 2，填的也是 2，不能翻倍。故这一行翻倍的是末格 4。剩下的翻倍数字为 2、3，剩余列为第 45、49 列。第 37 行第 49 列是 9，故第 37 行翻倍 2，第 38 行第 49 列只能翻倍 3。'});
          if(lit(1405)&&read(2145)!=null){
            board[1546]=1023;
            if(g.cells[1546].value==null)targets.add(1546);
            pairs.push({a:2145,b:1546,test:(x,y)=>x===y,label:'R43C47 的 6 翻倍为 12，向上走 12 格，落点等于箭尾 R43C46'});
          }
        }
        if(lit(155)&&[2247,2248,2249].every(lit)&&read(2191)==1)
          sums.push({cells:[2241,2247,2248,2249],labWall:true,label:'箭尾 1 翻倍，箭尖指向数值 2。第 45 行的翻倍格只能在右下宫的第 49 或 50 列，且只能翻倍 2、3 或 4。墙左侧两格的数值之和等于右格。'});
        sums.push({cells:[1992,2045,2191,2241,2091,2141],tailRule:true,label:proof});
      }
      sums.push({cells:short?[...labLine,2146,2095]:labLine,labLineRule:true,cache:new Map(),
        label:short?'短线中间只有一格，拼成两位数必须翻倍。它和长线的翻倍格不能同列，也不能重复数字。':label});
    }
  }
  if(lit(305)&&[1228,1225,1128,1178].every(lit)&&read(1225)==5)
    pairs.push({a:1178,b:1128,test:(x,y)=>x===5||y===5,label:"厨房第六行的闪烁格向上寻找数值 6，即数字 5。左边三格已有 5，向上必须在两格内找到 5"});
  if(lit(305)&&lit(2283)&&read(2279)==7&&[2284,2285].every(i=>read(i)!=null&&read(i)!=7)){
    board[2286]=1022;if(read(2286)==null&&g.cells[2286].value==null)targets.add(2286);
    sums.push({cells:[2286],total:7,evidence:[2279,2283,2284,2285],label:"R46C34 是第七列，向右找最近的 7。左方四格已有 7，向右必须少于四格，前两格分别是 5、3，因此第三格为 7。"});
  }
  if(lit(255)&&read(492)==8&&lit(92)){
    board[493]=1022;if(read(493)==null&&g.cells[493].value==null)targets.add(493);
  }
  if(lit(255)){
    for(const [head,tail,delta] of [[623,673,-1],[1985,1984,-50],[1412,1462,-1],[1560,1610,1],
      [1510,1560,1],[1460,1510,1],[1562,1563,50],[530,580,-1],[432,482,-1],[329,379,-1],
      [379,329,-1],[378,328,1],[328,378,1],[1122,1072,-1],[492,493,-50],[1893,1843,-1],[2237,2187,-1],[2289,2339,-1],
      [2288,2338,-1],[2186,2236,-1],[2287,2337,-1]]){
      if(!lit(head)||!board[head]||!board[tail])continue;
      const hot=i=>Number(p.sectors[67].cells.includes(i));
      const heat=hot(head);
      const label=name(head)+' 的折弯箭头按箭尖格数值前进'+(heat?'（厨房加 1）':'')+'，落点数值等于箭尾 '+name(tail)+'。';
      const length=read(head)==null?0:Number(read(head))+heat;
      if(length){
        const dest=head+length*delta;
        if(dest<0||dest>=2500)continue;
        if(!board[dest])board[dest]=1023;
        if(g.cells[dest].value==null&&read(dest)==null)targets.add(dest);
        pairs.push({a:tail,b:dest,test:(a,b)=>a+hot(tail)===b+hot(dest),label:label+'走 '+length+' 格到 '+name(dest)+'。'});
      }else{
        sums.push({cells:[head,tail],shot:{delta,heat,hot},label});
      }
    }
  }
  if(lit(200)&&p.lines[681]){
    const path=p.lines[681].wayPoints;
    for(let k=1;k<path.length;k++){
      const [r,c]=path[k-1],[y,x]=path[k];
      const delta=50*Math.sign(y-r)+Math.sign(x-c);
      let i=at([r,c]);
      for(let t=0;t<Math.max(Math.abs(y-r),Math.abs(x-c));t++,i+=delta)
        if((lit(i)||lit(i+delta))&&board[i]&&board[i+delta]){
          pairs.push({a:i,b:i+delta,test:(a,b)=>Math.abs(a-b)>=5,label:'沿可见的耳语线方向，邻格与本格相差至少 5'});
          for(const j of [i,i+delta])if(!lit(j)&&g.cells[j].value==null)targets.add(j);
        }
    }
  }
  const gold=new Set(p.underlays.filter(o=>o.backgroundColor==="#c8c09fff").map(o=>at(o.center)));
  if(lit(207)&&lit(1405)&&p.sectors[83].cells.every(lit)){
    const jars=artifacts(p,lit).filter(i=>!p.sectors[83].cells.includes(i));
    for(const i of p.sectors[83].cells)
      pairs.push({a:i,b:i,test:d=>d>=4+jars.filter(j=>read(j)==d).length,label:'最高戒备区每格都是陶罐，每个数字在这里出现四次，再加区外已找到的同号陶罐，不能超过该数字'});
  }
  for(const i of gold)if(lit(i)&&(p.sectors[75].cells.includes(i)||p.sectors[83].cells.includes(i)))
    for(const j of [i-1,i+1,i-50,i+50])if(lit(j)&&!gold.has(j)&&board[j])
      pair(i,j,(a,b)=>a>b,'宝库金格大于正交相邻的非金格');
  const s75=new Set(p.sectors[75].cells),s77=new Set(p.sectors[77].cells);
  for(const i of gold)if(lit(i)&&s75.has(i))
    for(const j of [i-1,i+1,i-50,i+50])if(!lit(j)&&s75.has(j)&&!s77.has(j)&&board[j]){
      const nine=[j-1,j+1,j-50,j+50].find(k=>s75.has(k)&&lit(k)&&!gold.has(k)&&read(k)==9);
      if(nine!=null)pairs.push({a:i,b:j,test:(a,b)=>a>b,evidence:[nine],
        label:name(nine)+' 是非宝库格且已填 9，与其相邻的 '+name(j)+' 不可能是宝库格，故金色宝库格 '+name(i)+' 大于 '+name(j)});
    }
  if(lit(50)&&segments.slice(0,2).flat().every(lit)){
    if(lit(1088)&&lit(1089)&&read(1088)==8&&read(1089)==4){
      // Only 3 remains in this box. Either a single 3, or adjacent
      // 1 and 2. The line cannot reach column 39 from column 41 in
      // one king move. No information about the hidden turn is needed.
      for(const i of [988,1038])pairs.push({a:i,b:1090,test:(x,y)=>y===3||x>2,
        label:'紫线在寝宫左上宫已有 8＋4，还差 3。若向右进入的格是 3，它会使下方宫无处放 3；所以余段为 1 和 2，最多再走一步，碰不到第 39 列。'});
    }
    if([1088,1089,1090].every(lit)&&read(1088)==8&&read(1089)==4&&read(1090)==2)
      sums.push({cells:[1090,1040],total:3,label:'紫线已有 8＋4＋2，向上伸出的下一格只能补 1。'});
    if([1340,1392,1393].every(lit)&&!lit(1391))sums.push({cells:[1391,1392,1393],total:15,label:"由左上方进入终点一段，底行三格合计 15。"});
    if([1340,1393].every(lit)&&(!lit(1391)||!lit(1392)))
      sums.push({cells:[1391,1392,1393],partial:true,total:15,label:'从左上进入底行的线和右端向左的线都在本宫，若分成两段，还要给本宫上方的线段留出 15。三段要用完九格，与已露出的空白格冲突。因此底行三格在同一段，合计至多 15。'});
    if([1190,1191,1192].every(lit))sums.push({cells:[1141,1142],partial:true,total:15,label:"紫线从 R24C41 斜向右上进入，下面两格没有线，第一格最多 9，只能向右续一格。两格合计至多 15。"});
    if([1241,1242,1193,1192].every(lit))sums.push({cells:[1241,1242,1193,1243],total:15,label:"沿紫线从 R25C42 进入，到 R24C44 折回下方，四格合计 15。"});
    if([1040,1142,991,992,1093].every(lit))sums.push({cells:[1091,1092],total:15,partial:true,extra:[1041,1042,1043,993],pathSum:true,label:"两条可见线头指向下排相邻两格，本宫的 1、2、4 都不在线上。若绕行，中间的每格也都要计入 15。"});
    if([1189,1190,1240,1241,1191,1192].every(lit)&&!lit(1242)){
      const extra=[1143,1193,1243].filter(j=>!lit(j));
      sums.push({cells:[1241,1242],total:15,partial:true,extra,
        label:'紫线经 R24C41—R24C40—R25C41 分别从上下两处进入本宫，左侧已连通不能成环；中间两格无线，上段必经 R23C42、R23C43，故下段 R25C42、R25C43 只能由右侧三格补足，合计至多 15。'});
    }
    if([1241,1242].every(lit)&&!lit(1193))
      sums.push({cells:[1241,1242,1193],partial:true,total:15,label:'紫线从右上方进入，三格合计至多 15。'});
    for(const [a,b,c] of [[1089,1088,1090],[1189,1190,1240],[1289,1290,1340]]){
      if(lit(a)&&(!lit(b)||!lit(c))){
        const cells=[a,b,c];
        const room=houses.find(h=>h.all===1022&&cells.every(i=>h.cells.includes(i))&&h.label.includes('所在宫'));
        const extra=room?.cells.filter(i=>!cells.includes(i)&&(!lit(i)||i===1040));
        sums.push({cells,total:15,partial:true,extra,label:'寝宫的紫线从 '+name(a)+' 伸向同宫的两格，三格之和至多为 15，余数只能由本宫其他可能的延伸格补足。'});
      }
    }
    for(const cells of segments)if(cells.every(i=>lit(i)&&board[i]))sums.push({cells,total:15,label:extent});
    if([1620,1621,1670].every(lit)&&!lit(1672)){
      sums.push({cells:[1620,1621,1671,1672],total:15,partial:true,label:"紫线在右下宫至少经过这四格，和至多 15。"});
      for(const i of [1671,1672])if(!lit(i)&&g.cells[i].value==null)targets.add(i);
    }
    if(lit(1674)&&lit(1626)&&lit(1627)&&!lit(1625)){sums.push({cells:[1625,1626,1627],total:15,label:extent});if(!g.cells[1625].value)targets.add(1625);}
    if(lit(1618)&&lit(1619)&&(!lit(1569)||!lit(1668))){
      sums.push({cells:[1569,1618,1668,1619],total:15,partial:true,
        label:'红紫线由 R33C19 向右上伸到雾中，并向下连接 R33C20。这四格同宫且总和至多 15。'});
      for(const i of [1569,1668])if(!lit(i)&&g.cells[i].value==null)targets.add(i);
    }
  }
  if(lit(1724)&&lit(55)&&g.cells[1725].value==null)targets.add(1725);
  if(lit(55))for(const l of p.lines.slice(685,718)){
    const ids=l.wayPoints.slice(0,3).map(at),a=ids.find(i=>ids.filter(x=>x===i).length===2),b=ids.find(i=>i!==a);
    if(board[a]&&board[b]&&(lit(a)||lit(b)))pairs.push({a,b,test:(x,y)=>x>y,label:'跳跃鞋三角形的大边一侧较大'});
  }
  if(lit(105))for(const l of p.lines.slice(439,488)){
    if(l.wayPoints.length<5)continue;
    const cells=[...new Set(l.wayPoints.map(at))];
    if(cells.length===2&&cells.every(i=>board[i])&&cells.some(lit)){
      const [a,b]=cells;
      pairs.push({a,b,test:(x,y)=>Math.abs(x-y)===1,label:'菱形两端相差 1'});
      for(const i of cells)if(!lit(i)&&!g.cells[i].value)targets.add(i);
    }
  }
  if(lit(100)&&lit(339)&&lit(1334)&&read(339)==1&&read(1334)==6){
    const route=[1330,1331,1332,1333,1379,1328,1278,1277,1276,1226,1176,1125,1074,1024,974,973,923,872,821,772,723,724,725,726,676,627,578,579,530,481,432,433,434,435,386,337,288,238,289];
    for(const [k,i] of route.entries())if(board[i]&&(lit(i)||lit(route[k-1])||lit(route[k+1]))){
      const hot=p.sectors[67].cells.includes(i);
      pairs.push({a:i,b:1334,test:x=>hot?x<=4:x>1&&x<=5,label:'夹心线数值介于 1 和 6 之间'+(hot?'，厨房格的数值要加 1':'')});
    }
  }
  if(lit(150)&&[2179,2079,2081,1779,2082,1179,2132,629,2131].every(lit)){
    for(const [k,[a,b,heat]] of [[2079,2081,0],[1779,2082,0],[1179,2132,1],[629,2131,0]].entries())
      sums.push({cells:[a,b,2179],zip:true,heat,zipPair:k+1,
        label:'间隔拉链线第 '+(k+1)+' 对方块格 '+name(a)+(heat?'（厨房数值加 1）':'')+' 与 '+name(b)+' 之和等于星号格 '+name(2179)+'。'});
  }
  if(lit(107))for(const [i,sector,total,slot] of [[782,71,6,1901],[2212,70,20,1951],[518,72,10,2001],[866,72,21,2001],[125,76,17,2051],[1424,67,3,1851],[980,67,6,1851],[927,67,0,1851]]){
    if(!lit(i)||!read(slot)||!read(slot+1))continue;
    const cells=p.sectors[sector].cells.filter(j=>j%50===i%50||Math.floor(j/50)===Math.floor(i/50));
    if(cells.length!==9||!cells.every(j=>board[j]))continue;
    const ends=[Number(read(slot)),Number(read(slot+1))];
    const heat=sector===67?1:0;
    sums.push({cells,total,ends,heat,cache:new Map(),label:name(i)+' 的食谱使用 '+ends.join(' 和 ')+'，两者之间的'+(heat?'数值（厨房每格数字加 1）':'数字')+'合计 '+total+'，不计两端。'});
  }
  const batteries=[2180,2130,2080,2032,2085,2334];
  if(lit(155)){
    if(lit(1027)&&!lit(1077)&&board[1027]&&board[1077])
      pairs.push({a:1027,b:1077,test:(x,y)=>x>y,label:'厨房墙格箭身向下延伸，同列不能相等，因此墙格 R21C28 必须大于下方邻格 R22C28'});
    if(lit(1027)&&lit(1077)&&!lit(1126)&&board[1126]&&read(1077)!=null){
      let peerMask=0;
      for(const h of houses)if(h.cells.includes(1126))for(const j of h.cells)if(read(j)!=null)peerMask|=bit(Number(read(j)));
      const min1126=digits[board[1126]&~peerMask][0];
      if(min1126&&(min1126+1)+(Number(read(1077))+1)>=9)
        sums.push({cells:[1126,1077,1027],zip:true,heat:1,
          label:'R23C27 至少填 '+min1126+'，与 R22C28 按厨房数值相加已达 '+((min1126+1)+(Number(read(1077))+1))+'，无法再延伸第三格；两格数值之和等于墙格 R21C28（厨房每格加 1）。'});
    }
    for(const [a,b] of [[612,662],[615,665]])if(lit(a)&&!lit(b))
      pairs.push({a,b,test:(x,y)=>x<y,label:"阳台箭身向上方延伸，墙格必须比已见的箭身数字更大"});
    if(lit(633)&&lit(583))pairs.push({a:633,b:582,test:(a,b)=>a===b,label:'斜向箭身只有一格，墙格与它相等'});
    // Each shaft points across one fog boundary. Four distinct terms
    // in the centre box avoid 1. The right continuation also avoids 1.
    // Thus both walls sum to at least 2+3+4+5+1+2 = 17 and at most 8+9.
    if([628,678,728,630,680,730,629].every(lit)&&read(629)==1){
      const label='中宫已有 1，两条箭身在宫内的四格至少合计 2＋3＋4＋5。左侧延伸至少为 1，右侧延伸与 1 同行，至少为 2。两墙同宫，最多合计 8＋9，所以上下界都等于 17。';
      const cells=[628,678,630,680,728,730,577,631];
      for(const i of [577,631])if(!lit(i)&&g.cells[i].value==null)targets.add(i);
      sums.push({cells,dual:true,label});
    }
    // The last cell is the wall. Heat applies to each shaft cell and
    // to the wall itself, so two hot addends leave one extra unit.
    for(const cells of [[2422,2372,2322],[2128,2078,2028],[1724,1774,1823],[1932,1982,1983],[2035,2085,2135],[2184,2134,2135],
      [1272,1222,1221],[1073,1123,1173],[1071,1021,1022],[682,731,730],
      [726,727,728],[580,581,531],[532,583,531],
      [979,1028,977],[1126,1077,1027],[2024,2025,2075],[2368,2318,2319],[2365,2315,2265],
      [1790,1739,1688],[563,612,662],[564,615,665]]){
      if(!cells.every(i=>lit(i)&&board[i]))continue;
      const [a,b,c]=cells,hot=i=>Number(p.sectors[67].cells.includes(i));
      const heat=hot(a)+hot(b)-hot(c);
      sums.push({cells,zip:true,heat,label:name(a)+' 与 '+name(b)+' 的数值之和等于墙格 '+name(c)+'。'+
        (heat?'厨房每格加 1，故墙格数字等于两格数字之和再加 1。':'')});
    }
  }
  // Read the player's visible cipher table and the exposed single-letter
  // labels in the library. No substitution is inferred from covered cages.
  const cipher=new Map();
  for(let i=33;i<=42;i++)if(/^[A-Z]$/.test(read(i)??''))cipher.set(read(i),i-33);
  const alphabet=new Map();
  if(cipher.size===10&&lit(405)){
    const cells=p.sectors[66].cells;
    let known=0;
    for(const [k,i] of cells.entries()){
      const value=read(i);
      if(value!=null)known|=bit(cipher.get(value)??Number(value));
      if(k%6!==5&&k!==30&&k!==31)alphabet.set(i,cipher);
    }
    const all=digits[known].length===6?known:0;
    for(const [k,i] of cells.entries()){
      board[i]=(board[i]||1023)&(all||1023);
      if((lit(i)||lit(1187))&&g.cells[i].value==null&&read(i)==null)targets.add(i);
      if(k%6===0)house(cells.slice(k,k+6),'前厅行',all);
      if(k<6)house(cells.filter((_,j)=>j%6===k),'前厅列',all);
      if(k%12===0||k%12===3)house([...cells.slice(k,k+3),...cells.slice(k+6,k+9)],'前厅宫',all);
    }
    if(lit(205)&&lit(1087))pairs.push({a:1087,b:1088,test:(x,y)=>x===2*y||y===2*x,label:'前厅桥形两侧的密码数值成两倍关系'});
    if(lit(50)&&lit(1087)&&lit(1136))sums.push({cells:[1088,1087,1136],total:15,partial:!lit(1088),label:'前厅右上宫内的紫线至少经过这三格，总和至多 15。'});
    if(lit(55)&&lit(1184)&&lit(1183))pair(1184,1183,(a,b)=>a>b,'前厅三角形要求左格小于右格');
    if(lit(50))for(const group of [[1183,1184,1185],[1234,1235],[1186,1187,1236],[1135,1084,1133]]){
      if(group.every(lit))sums.push({cells:group,total:15,label:'把前厅字母按密码表换算，紫线在该宫内的这一段仍合计 15。'});
    }
  }
  const labels=p.cages.filter(c=>!c.hidden&&/^[A-Z]+$/.test(c.value)&&c.cells.every(pt=>lit(at(pt))));
  // Single-letter labels in the library and the visible corner of the
  // antechamber use the same substitution. Numeric overlaps count too.
  for(const cage of labels){
    if(cage.cells.length!==1)continue;
    const i=at(cage.cells[0]);
    if(!p.sectors[73].cells.includes(i))continue;
    for(const j of p.sectors[66].cells)if(read(j)===cage.value){
      const index=p.sectors[66].cells.indexOf(j);
      for(const [k,other] of p.sectors[66].cells.entries()){
        if(other===j||!lit(other)||!board[other])continue;
        if(k%6===index%6||Math.floor(k/6)===Math.floor(index/6)||
          Math.floor(k/12)===Math.floor(index/12)&&Math.floor(k%6/3)===Math.floor(index%6/3))
          pairs.push({a:i,b:other,test:(a,b)=>a!==b,label:'全城密码一致，前厅 '+name(j)+' 的 '+cage.value+' 不能与同一行、列或宫的 '+name(other)+' 重复'});
      }
    }
  }
  for(const cage of labels){
    const i=at(cage.cells[0]);
    if(p.sectors[73].cells.includes(i)&&cage.cells.length===1&&read(i)!=null)
      cipher.set(cage.value,Number(read(i)));
  }
  // Extra domains stand for letters, not cells on the map. Allocate them
  // only as their printed labels or player-written symbols become visible.
  const letters=new Map();
  function symbol(c){
    if(!letters.has(c)){
      const i=2500+letters.size;
      letters.set(c,i);
      board[i]=cipher.has(c)?bit(cipher.get(c)):1023;
    }
    return letters.get(c);
  }
  for(const c of cipher.keys())symbol(c);
  for(const cage of labels){
    const cells=cage.cells.map(at);
    if(!cells.every(i=>p.sectors[73].cells.includes(i)))continue;
    const label='图书馆 '+cage.value+' 笼内的数字不重复，和按全城共用的密码换算。';
    if(cage.value.length===1)pairs.push({a:cells[0],b:symbol(cage.value),test:(x,y)=>x===y,label});
    if(cage.value.length===2){
      const code=[...cage.value].map(symbol);
      sums.push({cells:[...cells,...code],code:true,cache:new Map(),label:label+
        (cells.length===7?'七个不同的数字至少合计 28，最多 42。':'')});
    }
  }
  if(letters.size)house([...letters.values()],'密码表');
  if(lit(157))for(const [i,id,total] of [[462,78,8],[463,78,15],[464,78,21],[465,78,1],[468,76,25],[1766,70,11],[1866,70,37],[293,73,10],[942,74,24],[1347,74,32],[1937,75,20]]){
    if(!lit(i))continue;
    const cells=p.sectors[id].cells.filter(j=>j%50===i%50||Math.floor(j/50)===Math.floor(i/50)).sort((a,b)=>Math.abs(a-i)-Math.abs(b-i));
    if(cells.length===(id===78?6:9)&&cells.every(j=>board[j]))sums.push({cells,xsum:true,total,cache:new Map(),label:name(i)+' 的石像鬼要求从近端数起，首格为几就取几格，合计 '+total+'。'});
  }
  if(batteries.every(lit)&&read(1931)==9&&read(2179)==9&&read(2032)==1&&read(2082)==2&&read(2132)==7&&lit(55)&&lit(2085)){
    // The triangle tip is visible from the power cell, even when its
    // larger neighbour is covered. Both other battery locations exclude 9.
    sums.push({cells:[2334],total:9,label:'R39C32 已有 9，排除中宫第 32 列。第 33 列前两格是 2、7，末格与 R44C30 的 9 同行。因此中宫的 9 只能在三个电池笼内。三枚电池也必须含 9。R41C33 已填 1，R42C36 的三角形要求左邻更大，所以只剩 R47C35 能填 9。'});
  }
  if(batteries.every(lit))sums.push({cells:batteries,battery:true,label:'三枚电池与三只电池笼使用同一组数字。'});
  for(const cage of p.cages){
    if(cage.hidden||!Number.isInteger(cage.value)||cage.cells.length<2)continue;
    const cells=cage.cells.map(at);
    if(cells.every(i=>board[i]&&lit(i))||cage.value===18&&cells[0]===1524&&[1524,1528,1574,1575,1576,1577,1578].every(lit))sums.push({cells,total:cage.value,label:'黄色笼内数字不重复，合计 '+cage.value+'。'});
  }
  for(const sm of sums)if(sm.pea&&!sm.lab&&sm.cache){
    const {cells}=sm,n=cells.length;
    sm.peaDiff=range(n).map(()=>[]);
    for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)
      if(houses.some(h=>h.cells.includes(cells[a])&&h.cells.includes(cells[b])))
        sm.peaDiff[b].push(a);
    sm.peaRel=range(n).map(()=>[]);
    for(const pr of pairs){
      const ia=cells.indexOf(pr.a),ib=cells.indexOf(pr.b);
      if(ia>=0&&ib>=0&&ia!==ib){
        if(ia>ib)sm.peaRel[ia].push([ib,(vCur,vPrev)=>pr.test(vCur,vPrev)]);
        else sm.peaRel[ib].push([ia,(vCur,vPrev)=>pr.test(vPrev,vCur)]);
      }
    }
  }
  const isTight=pr=>pr.label==='菱形两端相差 1'||pr.label.includes('两倍')||pr.label.includes('十之钥');
  const isStrong=pr=>isTight(pr)||pr.label.includes('三角形');
  const dAdj=new Map();
  for(const pr of pairs)if(pr.label==='菱形两端相差 1'&&pr.a!==pr.b){
    if(!dAdj.has(pr.a))dAdj.set(pr.a,new Set());
    if(!dAdj.has(pr.b))dAdj.set(pr.b,new Set());
    dAdj.get(pr.a).add(pr.b);dAdj.get(pr.b).add(pr.a);
  }
  const shareHouse=(x,y)=>houses.some(h=>h.cells.includes(x)&&h.cells.includes(y));
  const diamondTriples=[];
  for(const [mid,nbrs] of dAdj){
    const list=[...nbrs];
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i],c=list[j];
      if(shareHouse(a,c)){
        const hostHouses=houses.filter(h=>h.all&&h.cells.includes(a)&&h.cells.includes(mid)&&h.cells.includes(c));
        diamondTriples.push({a,mid,c,hostHouses});
      }
    }
  }
  const boxHouses=houses.filter(h=>h.all&&(h.label.includes('所在宫')||h.label.includes('九宫')||h.label.includes('不规则宫')));
  const strongPairs=pairs.filter(pr=>pr.a!==pr.b&&isStrong(pr));
  const boxComponents=[];
  for(const h of boxHouses){
    if(h.all!==1022||h.cells.length!==9)continue;
    const hSet=new Set(h.cells);
    const localPairs=strongPairs.filter(pr=>hSet.has(pr.a)&&hSet.has(pr.b));
    if(localPairs.filter(isTight).length<2)continue;
    const adj=new Map();
    for(const pr of localPairs){
      const tight=isTight(pr);
      if(!adj.has(pr.a))adj.set(pr.a,[]);
      if(!adj.has(pr.b))adj.set(pr.b,[]);
      adj.get(pr.a).push({to:pr.b,tight});
      adj.get(pr.b).push({to:pr.a,tight});
    }
    const seen=new Set();
    for(const start of adj.keys()){
      if(seen.has(start))continue;
      const comp=[],q=[start];seen.add(start);
      while(q.length){
        const u=q.shift();comp.push(u);
        const nbrs=adj.get(u);
        for(const {to,tight} of nbrs)if(tight&&!seen.has(to)){seen.add(to);q.unshift(to);}
        for(const {to,tight} of nbrs)if(!tight&&!seen.has(to)){seen.add(to);q.push(to);}
      }
      if(comp.length>=3&&comp.length<=5){
        const compSet=new Set(comp);
        const cPairs=localPairs.filter(pr=>compSet.has(pr.a)&&compSet.has(pr.b));
        if(cPairs.filter(isTight).length<2)continue;
        const rest=h.cells.filter(c=>!compSet.has(c));
        const rels=comp.map(()=>[]);
        for(const pr of cPairs){
          const ia=comp.indexOf(pr.a),ib=comp.indexOf(pr.b);
          if(ia>ib)rels[ia].push([ib,(vCur,vPrev)=>pr.test(vCur,vPrev)]);
          else rels[ib].push([ia,(vCur,vPrev)=>pr.test(vPrev,vCur)]);
        }
        boxComponents.push({h,comp,rest,rels,cache:new Map()});
      }
    }
  }
  const lineHouses=houses.filter(h=>h.all&&(h.label.includes('行')||h.label.includes('列')));
  const boxMap=new Map();
  for(const hBox of boxHouses)for(const c of hBox.cells){
    let list=boxMap.get(c);
    if(!list){list=[];boxMap.set(c,list);}
    list.push(hBox);
  }
  const intersections=[];
  for(const hLine of lineHouses){
    const counts=new Map();
    for(const c of hLine.cells)for(const hBox of (boxMap.get(c)||[]))counts.set(hBox,(counts.get(hBox)||0)+1);
    for(const [hBox,cnt] of counts){
      if(cnt<2||cnt>=hBox.cells.length||cnt>=hLine.cells.length)continue;
      const boxSet=new Set(hBox.cells);
      const inter=hLine.cells.filter(c=>boxSet.has(c));
      const interSet=new Set(inter);
      const onlyBox=hBox.cells.filter(c=>!interSet.has(c));
      const onlyLine=hLine.cells.filter(c=>!interSet.has(c));
      intersections.push({hA:hBox,hB:hLine,inter,onlyA:onlyBox,onlyB:onlyLine});
      intersections.push({hA:hLine,hB:hBox,inter,onlyA:onlyLine,onlyB:onlyBox});
    }
  }
  for(let i=0;i<board.length;i++)if(board[i]&&read(i)!=null)board[i]&=bit(alphabet.get(i)?.get(read(i))??Number(read(i)));
  return {board,houses,pairs,sums,targets,lit,read,letters,alphabet,foyer:alphabet.size?p.sectors[66].cells:null,intersections,diamondTriples,boxComponents};
}

function canMatchBoxRest(restMasks,neededMask){
  const n=restMasks.length;
  let union=0;
  for(let i=0;i<n;i++)union|=restMasks[i];
  if((union&neededMask)!==neededMask)return false;
  function walk(k,used){
    if(k===n)return (used&neededMask)===neededMask;
    const m=restMasks[k]&neededMask&~used;
    for(let bits=m;bits;bits&=bits-1)if(walk(k+1,used|(bits&-bits)))return true;
    return false;
  }
  return walk(0,0);
}

function formatDigits(mask){
  const ds=digits[mask];
  if(ds.length>=5&&ds[ds.length-1]-ds[0]+1===ds.length)return ds[0]+'–'+ds[ds.length-1];
  return ds.join('、');
}

function toReplayMask(mask){
  return (mask&~1)>>1;
}

function pairConflictText(a,b,label){
  if(label==='菱形两端相差 1')return name(a)+' 与 '+name(b)+' 无法满足菱形相差 1';
  if(label==='跳跃鞋三角形的大边一侧较大')return name(a)+' ＞ '+name(b)+' 的三角形大小关系不成立';
  if(label==='沿可见的耳语线方向，邻格与本格相差至少 5')return name(a)+' 与 '+name(b)+' 无法满足耳语线相差至少 5';
  if(label==='桥形线索两侧数值成两倍关系')return name(a)+' 与 '+name(b)+' 无法满足倍比桥两倍关系';
  if(label==='王室寝宫对角不能重复')return name(a)+' 与 '+name(b)+' 违反王室寝宫对角不重复';
  if(label==='宝库金格大于正交相邻的非金格')return name(a)+' ＞ '+name(b)+' 的宝库金格大小关系不成立';
  if(label.startsWith('舞厅相邻数值之和不能是 5 或 10'))return name(a)+' 与 '+name(b)+' 违反舞厅相邻之和不为 5 或 10';
  return (a===b?name(a):name(a)+' 与 '+name(b))+' 无法满足「'+label.replace(/。$/,'')+'」';
}

function pairWhy(target,other,a,b,label){
  if(a===b||label.includes(name(other)))return label.replace(/。$/,'')+'。';
  if(label==='菱形两端相差 1')return '与 '+name(other)+' 之间的菱形要求两端相差 1。';
  if(label==='跳跃鞋三角形的大边一侧较大')return name(a)+' ＞ '+name(b)+'（跳跃鞋三角形的大边一侧较大）。';
  if(label==='沿可见的耳语线方向，邻格与本格相差至少 5')return '沿耳语线与 '+name(other)+' 相差至少 5。';
  if(label==='桥形线索两侧数值成两倍关系')return '与 '+name(other)+' 之间的桥形线索要求数值成两倍关系。';
  if(label==='宝库金格大于正交相邻的非金格')return '宝库金格 '+name(a)+' ＞ 非金格 '+name(b)+'。';
  if(label==='王室寝宫对角不能重复')return '王室寝宫内与对角格 '+name(other)+' 不能重复。';
  if(label.startsWith('舞厅相邻数值之和不能是 5 或 10'))
    return '舞厅内与相邻格 '+name(other)+' 数值之和不能是 5 或 10'+label.slice('舞厅相邻数值之和不能是 5 或 10'.length)+'。';
  if(label.startsWith('夹心线'))return label.replace(/。$/,'')+'（参考 '+name(other)+'）。';
  return '受 '+name(other)+' 约束（'+label.replace(/。$/,'')+'）。';
}

export function propagate({houses,pairs,sums,foyer,intersections=[],diamondTriples=[],boxComponents=[]},board,trace){
  const initialSingle=trace?Uint8Array.from(board,m=>single(m)?1:0):null;
  const singleDep=trace?new Uint16Array(board.length):null;
  const ruleDep=trace?new Uint16Array(board.length):null;
  const solveOrder=trace?new Uint32Array(board.length):null;
  const events=trace?new Map():null;
  let seq=0;
  let changed;
  function cut(i,mask,why,src,kind='rule',initialOnly=false,meta=null){
    const old=board[i],m=old&mask;
    if(m===old)return m;
    changed=true;
    board[i]=m;
    if(trace&&m){
      const removed=old&~m;
      let depS=0,depR=0,activeSrc;
      const prereqs=[];
      if(kind==='peer'){
        activeSrc=(src||[]).filter(j=>j!==i&&(initialOnly?initialSingle[j]:single(board[j]))&&(board[j]&removed));
        for(const j of activeSrc){
          if(!initialSingle[j]){
            depS=Math.max(depS,singleDep[j]+1);
            depR=Math.max(depR,ruleDep[j]);
            const ev=events.get(j)?.at(-1);
            if(ev)prereqs.push({cell:j,ev,isSingle:true});
          }
        }
      }else if(kind==='hidden'){
        activeSrc=(src||[]).filter(j=>j!==i);
        const forcedBit=m;
        for(const j of activeSrc){
          if(initialSingle[j])continue;
          const ev=(events.get(j)||[]).find(e=>e.removed&forcedBit);
          if(!ev){
            if(single(board[j])){
              depS=Math.max(depS,singleDep[j]+1);
              depR=Math.max(depR,ruleDep[j]);
              const lastEv=events.get(j)?.at(-1);
              if(lastEv)prereqs.push({cell:j,ev:lastEv,isSingle:true});
            }
            continue;
          }
          if(ev.kind==='peer'&&ev.singleDep===0)continue;
          if(single(board[j])&&ev.after===board[j]){
            depS=Math.max(depS,singleDep[j]+1);
            depR=Math.max(depR,ruleDep[j]);
            prereqs.push({cell:j,ev,isSingle:true});
          }else{
            depS=Math.max(depS,ev.singleDep);
            depR=Math.max(depR,ev.ruleDep);
            prereqs.push({cell:j,ev,isSingle:false});
          }
        }
      }else{
        activeSrc=(src||[]).filter(j=>j!==i);
        for(const j of activeSrc){
          if(initialSingle[j])continue;
          if(single(board[j])){
            depS=Math.max(depS,singleDep[j]+1);
            depR=Math.max(depR,ruleDep[j]);
            const lastEv=events.get(j)?.at(-1);
            if(lastEv)prereqs.push({cell:j,ev:lastEv,isSingle:true});
          }else if(singleDep[j]>0||ruleDep[j]>0){
            depS=Math.max(depS,singleDep[j]);
            depR=Math.max(depR,ruleDep[j]);
            const list=events.get(j)||[];
            for(let k=list.length-1;k>=0;k--){
              if(list[k].kind!=='peer'||list[k].singleDep>0){
                prereqs.push({cell:j,ev:list[k],isSingle:false});
                break;
              }
            }
          }
        }
      }
      const newSingleDep=Math.max(singleDep[i],depS);
      const newRuleDep=Math.max(ruleDep[i],depR)+(kind==='peer'?0:1);
      singleDep[i]=newSingleDep;
      ruleDep[i]=newRuleDep;
      if(single(m)&&!single(old))solveOrder[i]=++seq;
      const srcDoms=(kind!=='peer'&&activeSrc.length)?new Map():null;
      if(srcDoms)for(const j of activeSrc)if(j<2500)srcDoms.set(j,board[j]);
      const ev={kind,why,src:src||[],activeSrc,removed,before:old,after:m,
        singleDep:newSingleDep,ruleDep:newRuleDep,prereqs,srcDoms,meta};
      let list=events.get(i);
      if(!list){list=[];events.set(i,list);}
      list.push(ev);
      trace.set(i,{why,src:activeSrc,previous:old,kind,
        singleDep:newSingleDep,ruleDep:newRuleDep,solveOrder:solveOrder[i],events:list,prereqs});
    }
    return m;
  }
  const fail=(msg,cells)=>{if(trace&&cells)trace.conflictCells=cells;return msg;};
  if(trace){
    for(const {cells,label} of houses){
      let fixed=0;
      for(const i of cells){
        const m=board[i];
        if(!m)return fail(label+'的 '+name(i)+' 无候选',cells);
        if(initialSingle[i]){
          if(fixed&m)return fail(label+'重复 '+digits[m][0],cells);
          fixed|=m;
        }
      }
      for(const i of cells)if(!initialSingle[i])
        if(!cut(i,~fixed,label+'内不能重复已有数字。',cells,'peer',true))return fail(label+'的 '+name(i)+' 无候选',cells);
    }
  }
  do{
    changed=false;
    if(foyer){
      const fixed=foyer.filter(i=>single(board[i]));
      const used=fixed.reduce((m,i)=>m|board[i],0);
      if(digits[used].length>6)return fail('前厅需要超过六种数值',fixed);
      if(digits[used].length===6)for(const i of foyer)
        if(!cut(i,used,'前厅所有行列共用六个数值，已确定为 '+digits[used].join('、')+'。',fixed,'foyer'))return fail('前厅超出六种数值',[i,...fixed]);
    }
    for(const {cells,label} of houses){
      let fixed=0;
      for(const i of cells){
        const m=board[i];
        if(!m)return fail(label+'的 '+name(i)+' 无候选',cells);
        if(single(m)){
          if(fixed&m)return fail(label+'重复 '+digits[m][0],cells);
          fixed|=m;
        }
      }
      for(const i of cells)if(!single(board[i]))
        if(!cut(i,~fixed,label+'内不能重复已有数字。',cells,'peer',false))return fail(label+'的 '+name(i)+' 无候选',cells);
    }
    for(const {cells,label,all} of houses){
      if(!all)continue;
      let union=0,multi=0;
      for(const i of cells){
        const m=board[i];
        if(!m)return fail(label+'的 '+name(i)+' 无候选',cells);
        multi|=union&m;union|=m;
      }
      if((union&all)!==all)return fail(label+'无处填 '+digits[all&~union][0],cells);
      for(const i of cells)if(!single(board[i])){
        const forced=all&board[i]&~multi;
        if(forced&&!single(forced))return fail(label+'的 '+digits[forced].join('、')+' 争用同一格 '+name(i),cells);
        if(forced&&!cut(i,forced,label+'只有这里能放 '+digits[forced][0]+'。',cells,'hidden'))return fail(label+'的 '+name(i)+' 无候选',cells);
      }
    }
    for(const {a,b,test,label,evidence} of pairs){
      let x=0,y=0;
      for(const d of digits[board[a]])for(const e of digits[board[b]])if(test(d,e)){x|=bit(d);y|=bit(e);}
      const pairErr=pairConflictText(a,b,label);
      if(!cut(a,x,pairWhy(a,b,a,b,label),evidence?[b,...evidence]:[b],'pair',false,{pairOther:b})||
         !cut(b,y,pairWhy(b,a,a,b,label),evidence?[a,...evidence]:[a],'pair',false,{pairOther:a}))
        return fail(pairErr,a===b?[a]:[a,b]);
    }
    for(const {a,mid,c,hostHouses} of diamondTriples){
      let locked=0,lockedHouse=null;
      for(const h of hostHouses){
        let out=0,okHouse=true;
        for(const j of h.cells){
          if(!board[j]){okHouse=false;break;}
          if(j!==a&&j!==mid&&j!==c)out|=board[j];
        }
        if(!okHouse||((out|board[a]|board[mid]|board[c])&h.all)!==h.all)continue;
        const lk=h.all&~out;
        if(lk){if(!lockedHouse)lockedHouse=h;locked|=lk;}
      }
      let sa=0,sm=0,sc=0;
      for(const m of digits[board[mid]]){
        const lo=m-1,hi=m+1;
        if(lo<1||hi>9)continue;
        if(((bit(lo)|bit(m)|bit(hi))&locked)!==locked)continue;
        if((board[a]&bit(lo))&&(board[c]&bit(hi))){sa|=bit(lo);sm|=bit(m);sc|=bit(hi);}
        if((board[a]&bit(hi))&&(board[c]&bit(lo))){sa|=bit(hi);sm|=bit(m);sc|=bit(lo);}
      }
      const tripleText=[a,mid,c].map(name).join('、');
      const why=locked&&lockedHouse
        ?lockedHouse.label+'的 '+digits[locked].join('、')+' 只能落在连续菱形三格 '+tripleText+' 内，这三格必为包含 '+digits[locked].join('、')+' 的三个连续数字。'
        :'连续菱形三格 '+tripleText+' 同组互异且相邻差 1，必为三个连续数字。';
      const src=locked&&lockedHouse?[a,mid,c,...lockedHouse.cells.filter(j=>single(board[j]))]:[a,mid,c];
      for(const [i,s] of [[a,sa],[mid,sm],[c,sc]])
        if(!cut(i,s,why,src,'diamond'))return fail('连续菱形三格 '+tripleText+' 无法构成连续数字',[a,mid,c]);
    }
    for(const {cells,total,label,partial,zip,zipPair,heat,battery,dual,ends,cache,code,xsum,extra,pathSum,shot,pea,peaDiff,peaRel,lab,labLineRule,tailRule,labWall,observatory,observSum,anyOne,heart,insideLine,evidence} of sums){
      const supports=cells.map(()=>0),path=[];
      function connects(i,left,used){
        const adjacent=j=>[1,49,50,51].includes(Math.abs(i-j));
        if(!left)return adjacent(cells[1]);
        for(const j of extra)if(adjacent(j))for(const d of digits[board[j]&~used])
          if(d<=left&&connects(j,left-d,used|bit(d)))return true;
        return false;
      }
      function extend(k,left,used){
        if(!left)return true;
        if(k===extra.length)return false;
        if(extend(k+1,left,used))return true;
        for(const d of digits[board[extra[k]]&~used])if(d<=left&&extend(k+1,left-d,used|bit(d)))return true;
        return false;
      }
      function visit(k,left,used){
        if(k===cells.length){
          if(!left||partial&&(!extra||(pathSum?connects(cells[0],left,used):extend(0,left,used))))path.forEach((d,j)=>supports[j]|=bit(d));
          return;
        }
        for(const d of digits[board[cells[k]]&~used])if(d<=left){
          path[k]=d;visit(k+1,left-d,used|bit(d));
        }
      }
      if(heart){
        for(const b of digits[board[589]])for(const c of digits[board[638]])for(const d of digits[board[688]]){
          const a=c+d,e=b+c;
          if(a>9||e>9||new Set([b,c,d]).size!==3||e===d||a===b)continue;
          for(const f of digits[board[740]]){
            const h=e+f,g=d-f;
            if(g<1||h>9||new Set([d,e,f]).size!==3||new Set([e,f,g]).size!==3||
              new Set([a,b,g,h]).size!==4)continue;
            const v=[a,b,c,d,e,f,g,h];
            if(v.every((n,k)=>board[cells[k]]&bit(n)))v.forEach((n,k)=>supports[k]|=bit(n));
          }
        }
      }else if(insideLine){
        for(const a of digits[board[787]])for(const b of digits[board[836]]){
          if(Math.abs(a-b)<5)continue;
          const m=bit(Math.max(a,b))-bit(Math.min(a,b)+1);
          if(cells.slice(2).some(i=>!(board[i]&m)))continue;
          supports[0]|=bit(a);supports[1]|=bit(b);
          for(let k=2;k<6;k++)supports[k]|=m;
        }
      }else if(anyOne){
        for(const [k,i] of cells.entries())supports[k]=cells.some(j=>j!==i&&board[j]&bit(1))?board[i]:bit(1);
      }else if(observSum){
        for(const e of digits[board[117]])for(const a of digits[board[167]])for(const c of digits[board[217]]){
          if(Math.abs(a-c)!==1)continue;
          for(const b of digits[board[267]]){
            if(Math.abs(b-c)!==1||a===b)continue;
            for(const d of digits[board[317]]){
              if(new Set([e,a,c,b,d]).size!==5)continue;
              const need=45-a-b;
              if(need===10*e+d||need===10*d+e)[e,a,c,b,d].forEach((v,k)=>supports[k]|=bit(v));
            }
          }
        }
      }else if(observatory){
        const key=cells.map(i=>board[i]).join(',')+':'+board[370];
        if(!cache.has(key)){
          const order=[8,6,5,7,1,2,3,0,4];
          function fill(k,used,end){
            if(k===9){path.forEach((d,j)=>supports[j]|=bit(d));return;}
            const j=order[k];
            for(const d of digits[board[cells[j]]&~used]){
              if((j===5||j===7)&&Math.abs(d-path[6])!==1)continue;
              if(j===7&&![10*end+path[8],10*path[8]+end].includes(d+path[5]+path[6]))continue;
              if(j===3&&![10*end+path[1],10*path[1]+end].includes(d+path[2]))continue;
              path[j]=d;
              fill(k+1,used|bit(d),end);
            }
          }
          for(const end of digits[board[370]])fill(0,0,end);
          cache.set(key,supports.slice());
        }else supports.splice(0,cells.length,...cache.get(key));
      }else if(labWall){
        for(const h of digits[board[2241]])for(const a of digits[board[2247]])
          for(const b of digits[board[2248]])for(const c of digits[board[2249]]){
            if(new Set([h,a,b,c]).size!==4)continue;
            for(const j of [1,2]){
              const v=[a,b,c];
              if(v[j]<2||v[j]>4)continue;
              v[j]*=2;
              if(v[h-6]===2&&v[0]+v[1]===v[2])
                [h,a,b,c].forEach((d,k)=>supports[k]|=bit(d));
            }
          }
      }else if(tailRule){
        for(const a of digits[board[1992]])for(const b of digits[board[2045]]){
          // Upper bounds on the three box contributions. The two
          // unknown doublers cannot reuse a doubled digit.
          if(a===b||[5,6,9].includes(a)||[5,6,9].includes(b))continue;
          if(2*a+9+2*b+9+6+3+8+30+9<101)continue;
          const used=[5,6,9,a,b].reduce((mask,d)=>mask|bit(d),0);
          const available=1022&~used&~(board[1841]|board[1891]|board[1991]|board[2041]);
          for(const t of digits[board[2191]])for(const h of digits[board[2241]]){
            // The head cannot be a doubled 1: a two-cell shot
            // would have to repeat the tail inside the same box.
            if(t===h||!(available&bit(t))||h>8||!(board[2241+h]&bit(2*t)))continue;
            supports[0]|=bit(a);supports[1]|=bit(b);supports[2]|=bit(t);supports[3]|=bit(h);
            supports[4]|=board[2091]&~bit(t);supports[5]|=board[2141]&~bit(t);
          }
        }
      }else if(labLineRule){
        const key=cells.map(i=>board[i]).join(",");
        if(!cache.has(key))cache.set(key,labSupports(board,cells.length===13));
        supports.splice(0,cells.length,...cache.get(key));
      }else if(pea){
        if(!lab&&cache&&peaDiff){
          const n=cells.length;
          const key=cells.map(i=>board[i]).join(',');
          let cached=cache.get(key);
          if(!cached){
            cached=cells.map(()=>0);
            const vals=new Int8Array(n);
            const maxRem=new Int16Array(n+1),minRem=new Int16Array(n+1);
            for(let k=n-1;k>=2;k--){
              const ds=digits[board[cells[k]]];
              maxRem[k]=maxRem[k+1]+(ds.length?ds[ds.length-1]:0);
              minRem[k]=minRem[k+1]+(ds.length?ds[0]:99);
            }
            function dfs(k,sum,targetsArr){
              if(k===n){
                if(targetsArr.includes(sum))for(let j=0;j<n;j++)cached[j]|=bit(vals[j]);
                return;
              }
              if(k>=2&&!targetsArr.some(t=>sum+minRem[k]<=t&&sum+maxRem[k]>=t))return;
              for(const d of digits[board[cells[k]]]){
                let bad=false;
                for(const prev of peaDiff[k])if(vals[prev]===d){bad=true;break;}
                if(bad)continue;
                for(const [prev,fn] of peaRel[k])if(!fn(d,vals[prev])){bad=true;break;}
                if(bad)continue;
                vals[k]=d;
                if(k===1){
                  const a=vals[0],b=d,t1=10*a+b,t2=10*b+a;
                  dfs(2,0,t1===t2?[t1]:[t1,t2]);
                }else dfs(k+1,k>=2?sum+d:0,targetsArr);
              }
            }
            dfs(0,0,null);
            cache.set(key,cached.slice());
          }
          supports.splice(0,n,...cached);
        }else{
          const prefix=[new Set([0])];
          for(const i of cells.slice(2)){
            const prev=prefix.at(-1),next=new Set();
            for(const sum of prev)for(const d of digits[board[i]])next.add(sum+d);
            prefix.push(next);
          }
          let possible=new Set();
          for(const a of digits[board[cells[0]]])for(const b of digits[board[cells[1]]])
            for(const v of lab?[b,2*b]:[b])for(const raw of [Number(String(a)+v),Number(String(v)+a)])
            for(const sum of lab?[raw,...digits[board[1891]].map(d=>raw-d),...digits[board[1892]].map(d=>raw-d)]:[raw])if(prefix.at(-1).has(sum)){
              possible.add(sum);supports[0]|=bit(a);supports[1]|=bit(b);
            }
          for(let k=cells.length-1;k>=2;k--){
            const next=new Set();
            for(const sum of possible)for(const d of digits[board[cells[k]]])if(prefix[k-2].has(sum-d)){
              supports[k]|=bit(d);next.add(sum-d);
            }
            possible=next;
          }
        }
      }else if(shot){
        const [head,tail]=cells;
        for(const d of digits[board[head]]){
          const dest=head+(d+shot.heat)*shot.delta;
          if(dest<0||dest>=2500||Math.abs(shot.delta)===1&&Math.floor(head/50)!==Math.floor(dest/50))continue;
          for(const e of digits[board[tail]]){
            const v=e+shot.hot(tail)-shot.hot(dest);
            if(!board[dest]||board[dest]&bit(v)){supports[0]|=bit(d);supports[1]|=bit(e);}
          }
        }
      }else if(code||xsum){
        const key=cells.map(i=>board[i]).join(',');
        if(!cache.has(key)){
          const n=code?cells.length-2:cells.length;
          const seen=new Map();
          function match(k,used,sum,length){
            const id=(length*10+k)*1024+used;
            if(seen.has(id))return seen.get(id);
            if(k===n){
              if(code){
                const a=Math.floor(sum/10),b=sum%10;
                if(a===b||!(board[cells[n]]&bit(a))||!(board[cells[n+1]]&bit(b)))return false;
                supports[n]|=bit(a);supports[n+1]|=bit(b);
              }
              return true;
            }
            let ok=false;
            for(const d of digits[board[cells[k]]&~used]){
              const len=xsum&&k===0?d:length;
              const next=sum+d*(cells[k]===2146?2:1);
              if(xsum&&(k+1===len?next!==total:k+1<len&&next>=total))continue;
              if(match(k+1,used|bit(d),next,len)){supports[k]|=bit(d);ok=true;}
            }
            seen.set(id,ok);
            return ok;
          }
          match(0,0,0,n);
          cache.set(key,supports.slice());
        }else supports.splice(0,cells.length,...cache.get(key));
      }else if(ends){
        const key=cells.map(i=>board[i]).join(',');
        if(cache.has(key))supports.splice(0,cells.length,...cache.get(key));
        else{
          const bread=bit(ends[0])|bit(ends[1]);
          function line(k,used,left,open){
            if(k===cells.length){
              if(!left)path.forEach((v,j)=>supports[j]|=bit(v));
              return;
            }
            for(const v of digits[board[cells[k]]&~used]){
              const end=bread&bit(v);
              const val=v*(cells[k]===2146?2:1)+(heat||0);
              if(end&&open&&left||!end&&open&&val>left)continue;
              path[k]=v;
              line(k+1,used|bit(v),open&&!end?left-val:left,end?!open:open);
            }
          }
          line(0,0,total,false);
          cache.set(key,supports.slice());
        }
      }else if(dual){
        for(const a of digits[board[cells[0]]])for(const b of digits[board[cells[1]]])
          for(const c of digits[board[cells[2]]])for(const d of digits[board[cells[3]]]){
            if(new Set([a,b,c,d]).size!==4||c===2||Math.max(a,b,c,d)>5||Math.min(a,b,c,d)<2)continue;
            const values=[a,b,c,d,a+b+1,c+d+2,1,2];
            if(values.every((v,k)=>board[cells[k]]&bit(v))&&values[4]!==values[5])
              values.forEach((n,k)=>supports[k]|=bit(n));
          }
      }else if(battery){
        for(const a of digits[board[cells[0]]])for(const b of digits[board[cells[1]]])for(const c of digits[board[cells[2]]]){
          if(a===b||a===c||b===c)continue;
          for(const [x,y,z] of [[a,b,c],[a,c,b],[b,a,c],[b,c,a],[c,a,b],[c,b,a]]){
            if(y===c)continue;
            if(board[cells[3]]&bit(x)&&board[cells[4]]&bit(y)&&board[cells[5]]&bit(z))
              [a,b,c,x,y,z].forEach((d,k)=>supports[k]|=bit(d));
          }
        }
      }else if(zip){
        for(const a of digits[board[cells[0]]])for(const b of digits[board[cells[1]]]){
          const z=a+b+heat;
          if(board[cells[2]]&bit(z)){supports[0]|=bit(a);supports[1]|=bit(b);supports[2]|=bit(z);}
        }
      }else visit(0,total,0);
      const sumMeta=zip?{zipCells:cells,heat:heat||0,zipPair}:null;
      const sumErr=total!=null?(cells.length<=6?cells.map(name).join('、')+' 无法凑出 '+total:(label.includes('合计 '+total)?label.replace(/。$/,'')+'无法成立':label.replace(/。$/,'')+'，无法凑出 '+total)):label.split('。')[0].trim()+'无法成立';
      for(const [k,i] of cells.entries())if(!cut(i,supports[k],label,evidence??cells,'sum',false,sumMeta))return fail(sumErr,cells);
    }
    for(const {h,comp,rest,rels,cache} of boxComponents){
      const key=comp.map(i=>board[i]).join(',')+'|'+rest.map(i=>board[i]).join(',');
      let sup=cache.get(key);
      if(!sup){
        const n=comp.length;
        sup=new Uint16Array(n);
        const restMasks=rest.map(i=>board[i]);
        const vals=new Int8Array(n);
        let nodes=0,aborted=false;
        function dfs(k,used){
          if(++nodes>400){aborted=true;return;}
          if(k===n){
            if(canMatchBoxRest(restMasks,1022&~used))for(let j=0;j<n;j++)sup[j]|=bit(vals[j]);
            return;
          }
          for(const d of digits[board[comp[k]]&~used]){
            let ok=true;
            for(const [prev,fn] of rels[k])if(!fn(d,vals[prev])){ok=false;break;}
            if(!ok)continue;
            vals[k]=d;
            dfs(k+1,used|bit(d));
            if(aborted)return;
          }
        }
        dfs(0,0);
        if(aborted)continue;
        cache.set(key,sup);
      }
      const why=h.label+'内，'+comp.map(name).join('、')+' 由菱形与大小关系相连，结合本宫其余格可用数字排除会令其余格无处填数的组合。';
      const src=[...comp,...rest.filter(j=>single(board[j]))];
      for(let k=0;k<comp.length;k++)
        if(!cut(comp[k],sup[k],why,src,'box_pairs'))return fail(h.label+'的 '+comp.map(name).join('、')+' 无法同时满足菱形、大小关系与宫内不重复',comp);
    }
    if(!changed)for(const {cells,label} of houses){
      const small=cells.filter(i=>digits[board[i]].length>=2&&digits[board[i]].length<=4);
      for(let subset=1;subset<1<<small.length;subset++){
        if(digits[subset].length<2||digits[subset].length>4)continue;
        const group=digits[subset].map(k=>small[k]);
        const mask=group.reduce((m,i)=>m|board[i],0);
        if(digits[mask].length<group.length)return fail(label+'的 '+group.map(name).join('、')+' 共 '+group.length+' 格却只剩 '+digits[mask].join('、')+'（可用数字不足）',group);
        if(digits[mask].length===group.length)for(const i of cells)if(!group.includes(i)&&(board[i]&mask))
          if(!cut(i,~mask,label+'的 '+group.map(name).join('、')+' 占用 '+digits[mask].join('、')+'。',group,'subset'))return fail(label+'的 '+name(i)+' 在 '+group.map(name).join('、')+' 占用 '+digits[mask].join('、')+' 后无候选',[...group,i]);
      }
    }
    if(!changed)for(const {hA,hB,inter,onlyA,onlyB} of intersections){
      let outA=0,inM=0;
      for(const j of onlyA)outA|=board[j];
      for(const j of inter)inM|=board[j];
      const locked=hA.all&inM&~outA;
      if(!locked)continue;
      const why=hA.label+'的 '+digits[locked].join('、')+' 只能落在与'+hB.label+'的交集 '+inter.map(name).join('、')+' 内，故'+hB.label+'其余格不能填这些数字。';
      for(const j of onlyB)if(board[j]&locked)
        if(!cut(j,~locked,why,inter,'locked'))return fail(hB.label+'区块排除后无候选',[...inter,j]);
    }
  }while(changed);
}

// Exhaust only a single unlocked room. Ignoring other rooms enlarges the
// set of possible completions. A timeout never licenses a placement.
function roomHint(p,data,id,limit){
  const cells=p.sectors[id].cells,group=new Set(cells);
  const local={
    houses:data.houses.filter(h=>h.cells.every(i=>group.has(i))),
    sums:data.sums.filter(h=>h.cells.every(i=>group.has(i))),
    pairs:data.pairs.filter(h=>group.has(h.a)&&group.has(h.b)),
    intersections:(data.intersections||[]).filter(x=>x.hA.cells.every(i=>group.has(i))&&x.hB.cells.every(i=>group.has(i))),
    diamondTriples:(data.diamondTriples||[]).filter(t=>group.has(t.a)&&group.has(t.mid)&&group.has(t.c)),
    boxComponents:(data.boxComponents||[]).filter(bc=>bc.h.cells.every(i=>group.has(i))),
  };
  const union=new Uint16Array(data.board.length);
  let nodes=0,solutions=0;
  function visit(board){
    if(++nodes>limit)return false;
    if(propagate(local,board))return true;
    let next=-1,size=11;
    for(const i of cells){
      const n=digits[board[i]].length;
      if(n>1&&n<size){size=n;next=i;}
    }
    if(next<0){
      solutions++;
      for(const i of cells)union[i]|=board[i];
      return true;
    }
    for(const d of digits[board[next]]){
      const branch=board.slice();
      branch[next]=bit(d);
      if(!visit(branch))return false;
    }
    return true;
  }
  if(!visit(data.board.slice())||!solutions)return null;
  const order=cells.toSorted((a,b)=>
    (Number(!data.lit(a))-Number(!data.lit(b)))||
    (digits[data.board[a]].length-digits[data.board[b]].length)||
    (a-b));
  for(const i of order){
    if(!data.targets.has(i)||!single(union[i]))continue;
    const val=digits[union[i]][0];
    const ds=digits[data.board[i]];
    const lines=local.sums.filter(s=>s.ends||s.pea).map(s=>s.label);
    const directReasons=[],exhaustedDigits=[];
    for(const d of ds){
      if(d===val)continue;
      const trial=data.board.slice();trial[i]=bit(d);
      const directErr=propagate(local,trial);
      if(directErr){
        const leadErr=/^[A-Za-z0-9]/.test(directErr)?'导致 '+directErr:'导致'+directErr;
        directReasons.push('若填 '+d+'，'+leadErr+'。');
      }else{
        exhaustedDigits.push(d);
      }
    }
    if(exhaustedDigits.length){
      directReasons.push('若填 '+exhaustedDigits.join(' 或 ')+'，按本区规则排尽后'+(exhaustedDigits.length>1?'均':'')+'无解。');
    }
    const constraintLine=p.sectors[id].author+'内，'+lines.join('')+
      (id===72?'并排除横竖相邻数值之和为 5 或 10（厨房重叠格按数字加 1）。':'');
    const summaryLine='按行、列和宫不重复筛选，余下 '+solutions+' 种排法中 '+name(i)+' 均为 '+val+'。';
    const explanation=[constraintLine,'候选为 '+ds.join('、')+'。',...directReasons,summaryLine].join('\n');
    const sources=[...new Set(local.sums.flatMap(s=>s.cells))].filter(j=>data.lit(j)&&j!==i);
    const result=placement(i,val,explanation,sources,'lineage_logic',ds);
    result.step.fogEntry=!data.lit(i);
    const beforeMask=data.lit(i)&&!(data.board[i]&1)?{before:toReplayMask(data.board[i])}:{};
    const afterMask=data.lit(i)&&val>=1?{after:toReplayMask(bit(val))}:{};
    result.step.walks=[{
      region:[i],
      label:p.sectors[id].author+'筛选',
      conclusion:name(i)+' 填 '+val+'。',
      steps:[
        {kind:'deduction',cells:[i,...sources.slice(0,6)],text:'目标格 '+name(i)+'（候选 '+ds.join('、')+'），按'+p.sectors[id].author+'规则筛选。'},
        {kind:'deduction',cells:sources.length?sources.slice(0,8):[i],text:constraintLine},
        {kind:'deduction',cells:data.lit(i)?[i,...sources.slice(0,6)]:(sources.length?sources.slice(0,6):[i]),...beforeMask,...afterMask,text:[...directReasons,summaryLine].join('\n')}
      ]
    }];
    return result;
  }
}
// Search only a single room. A failed branch must exhaust all candidates
// of its next cell. Budget exhaustion counts as unknown.
function localProof(p,data,id,parentTrace=null,narrowingIntroFn=null,formatEvFn=null){
  const cells=p.sectors[id].cells,group=new Set(cells);
  const local={
    houses:data.houses.filter(h=>h.cells.every(i=>group.has(i))),
    sums:data.sums.filter(h=>h.cells.every(i=>group.has(i))),
    pairs:data.pairs.filter(h=>group.has(h.a)&&group.has(h.b)),
    intersections:(data.intersections||[]).filter(x=>x.hA.cells.every(i=>group.has(i))&&x.hB.cells.every(i=>group.has(i))),
    diamondTriples:(data.diamondTriples||[]).filter(t=>group.has(t.a)&&group.has(t.mid)&&group.has(t.c)),
    boxComponents:(data.boxComponents||[]).filter(bc=>bc.h.cells.every(i=>group.has(i))),
  };
  let budget=900;
  const pickCausal=(tr,board,anchor)=>{
    const forcedVal=j=>{
      if(single(board[j]))return digits[board[j]][0];
      const fe=(tr.get(j)?.events||[]).find(e=>single(e.after));
      return fe?digits[fe.after][0]:null;
    };
    const allForced=[...tr.entries()]
      .filter(([j,info])=>j<2500&&j!==anchor&&info.solveOrder>0&&forcedVal(j)!=null)
      .sort((a,b)=>a[1].solveOrder-b[1].solveOrder);
    const causalSet=new Set();
    const queue=(tr.conflictCells||[]).filter(j=>j<2500&&j!==anchor);
    for(const j of queue)causalSet.add(j);
    let head=0;
    while(head<queue.length&&causalSet.size<80){
      const u=queue[head++];
      for(const ev of (tr.get(u)?.events||[])){
        for(const s of [...(ev.activeSrc||[]),...(ev.src||[])]){
          if(s<2500&&s!==anchor&&!causalSet.has(s)){causalSet.add(s);queue.push(s);}
        }
      }
    }
    const causal=allForced.filter(([j])=>causalSet.has(j));
    const pool=causal.length?causal:allForced;
    return {pool,forcedVal};
  };
  const pushDeductions=(targetSteps,tr,board,pool,forcedVal,anchor)=>{
    const srcs=[];
    for(const [j] of pool.slice(0,8)){
      const val=forcedVal(j);
      const ev=(tr.get(j)?.events||[]).find(e=>single(e.after))||tr.get(j)?.events?.at(-1);
      const visSrcs=[...new Set([...(ev?.activeSrc||[]),...(ev?.src||[])])].filter(s=>s<2500&&s!==j&&data.lit(s));
      const stepCells=data.lit(j)?[j,...visSrcs]:(visSrcs.length?visSrcs:[data.lit(anchor)?anchor:cells[0]]);
      const why=ev?(formatEvFn?formatEvFn(ev,j,board):ev.why.replace(/。$/,'')):'由当前约束推出';
      const evMask=data.lit(j)&&!data.alphabet.has(j)&&ev&&!(ev.before&1)&&!(ev.after&1)?
        {before:toReplayMask(ev.before),after:toReplayMask(ev.after)}:{};
      targetSteps.push({kind:'deduction',cells:stepCells,...evMask,
        text:name(j)+(data.lit(j)?'':'（雾格）')+'＝'+val+'：'+why+'。'});
      if(data.lit(j))srcs.push(j);
    }
    return srcs;
  };
  function contradiction(board,depth,splitDepth,anchor,walkSteps){
    if(--budget<0)return null;
    const tr=new Map();
    const error=propagate(local,board,tr);
    if(error){
      const {pool,forcedVal}=pickCausal(tr,board,anchor);
      const srcs=pushDeductions(walkSteps,tr,board,pool,forcedVal,anchor);
      const conflictVis=(tr.conflictCells||[]).filter(j=>j<2500&&data.lit(j));
      walkSteps.push({kind:'conflict',cells:conflictVis.length?conflictVis:[data.lit(anchor)?anchor:cells[0]],
        text:'矛盾：'+error+'。'});
      const leadErr=/^[A-Za-z0-9]/.test(error)?'导致 '+error:'导致'+error;
      const chainText=pool.slice(0,4).map(([j])=>name(j)+(data.lit(j)?'':'（雾格）')+'＝'+forcedVal(j)).join(' → ');
      const summary=chainText
        ?'推出 '+chainText+(pool.length>4?' 等':'')+'，'+leadErr
        :leadErr;
      return {summary,direct:true,srcs:[...srcs,...conflictVis]};
    }
    if(!depth)return null;
    let next=-1,size=10;
    for(const i of cells){
      const n=digits[board[i]].length;
      if(n>1&&n<size){size=n;next=i;}
    }
    if(next<0)return null;
    const {pool:prePool,forcedVal:preForcedVal}=pickCausal(tr,board,anchor);
    const preSrcs=pushDeductions(walkSteps,tr,board,prePool.slice(0,4),preForcedVal,anchor);
    const opts=digits[board[next]];
    const subResults=[],allSrcs=[...preSrcs];
    const nextCell=data.lit(next)?next:(data.lit(anchor)?anchor:cells[0]);
    for(const d of opts){
      const subSteps=[{kind:'split',depth:splitDepth,options:opts,digit:d,cells:[nextCell],
        text:'假设 '+name(next)+(data.lit(next)?'':'（雾格）')+'＝'+d+'。'}];
      const branch=board.slice();branch[next]=bit(d);
      const conflict=contradiction(branch,depth-1,splitDepth+1,next,subSteps);
      if(!conflict)return null;
      subResults.push({d,...conflict});
      allSrcs.push(...conflict.srcs);
      walkSteps.push(...subSteps);
    }
    walkSteps.push({kind:'closed',depth:splitDepth,cells:[nextCell],
      text:name(next)+(data.lit(next)?'':'（雾格）')+' 的候选 '+opts.join('、')+' 均导致矛盾。'});
    const preText=prePool.length?'推出 '+prePool.slice(0,3).map(([j])=>name(j)+(data.lit(j)?'':'（雾格）')+'＝'+preForcedVal(j)).join(' → ')+'，随后':'';
    const summary=subResults.every(r=>r.direct)&&subResults.length<=2
      ?preText+'在 '+name(next)+' 分别试 '+subResults.map(r=>r.d+'：'+r.summary).join('；')+'，均矛盾'
      :preText+'在 '+name(next)+'（候选 '+opts.join('、')+'）分情况讨论均导致矛盾（可点「看推导」逐步查看）';
    return {summary,direct:false,srcs:allSrcs};
  }
  const zones=new Set(local.sums.flatMap(s=>s.cells));
  for(const i of [...zones,...cells.filter(j=>!zones.has(j))]){
    if(!data.targets.has(i)||budget<=0)continue;
    const ds=digits[data.board[i]];
    const reasons=[],remaining=[],walks=[],allSrcs=[];
    for(const d of ds){
      const walkSteps=[{kind:'assume',cells:[i],digit:d,text:'假设 '+name(i)+' 填 '+d+'。'}];
      const trial=data.board.slice();trial[i]=bit(d);
      const failure=contradiction(trial,5,0,i,walkSteps);
      if(failure){
        reasons.push('若填 '+d+'，'+failure.summary+'。');
        walks.push({digit:d,label:'假设 '+d,steps:walkSteps});
        allSrcs.push(...failure.srcs);
      }else remaining.push(d);
      if(remaining.length>1)break;
    }
    if(remaining.length===1){
      const intro=narrowingIntroFn?narrowingIntroFn(i,parentTrace):{text:'',srcs:[]};
      const sources=[...new Set([...intro.srcs,...allSrcs])].filter(j=>j<2500&&j!==i&&data.lit(j));
      const lines=[...(intro.text?[intro.text]:[]),'候选为 '+ds.join('、')+'。',...reasons];
      const result=placement(i,remaining[0],lines.join('\n'),sources,'lineage_logic',ds);
      result.step.fogEntry=!data.lit(i);
      result.step.walks=walks;
      return result;
    }
  }
}
export function lineageHint(p,g,tier=4,focus=-1,trustNotes=false){
  if(g.solved)return {status:'complete',step:null};
  const data=model(p,g),{board,targets,lit,read}=data;
  const startBoard=board.slice();
  const output=(i,d)=>data.alphabet.has(i)?[...data.alphabet.get(i)].find(([,n])=>n===d)[0]:d;
  const trace=new Map();
  const failure=propagate(data,board,trace);
  if(failure)return {status:'variant_conflict',issue:{cells:[],text:failure},step:null};
  if(lit(107))for(const [slot,coins] of [[1851,[1077,1375]],[1901,[1318,1465]],[1951,[1933,2234]],[2001,[1826,1825]],[2051,[431,476]],[2101,[718,570]]]){
    if(![slot,slot+1,...coins].every(lit)||!coins.every(i=>g.cells[i].value!=null))continue;
    const values=coins.map(i=>Number(g.cells[i].value)).sort((a,b)=>a-b);
    for(const k of [0,1])if(g.cells[slot+k].value==null)
      return placement(slot+k,values[k],'同一分区的两枚金币为 '+values.join(' 和 ')+'。商店两格间的三角形指向较小数，左小右大。',coins);
  }
  if(lit(157))for(const [slot,coins] of [[1853,[1431,1483]],[2053,[1239,1041,1245,1344]],[2003,[1459,1460,1461,1509,1510,1511]],[1903,[1085,1137,1287]],[2103,[86,184,392,490]],[1953,[2069,2070,2369,2370,2419,2420]]]){
    if(![slot,slot+1,...coins].every(lit)||!coins.every(i=>g.cells[i].value!=null))continue;
    const values=coins.map(i=>data.alphabet.get(i)?.get(g.cells[i].value)??Number(g.cells[i].value));
    if(values.some(Number.isNaN))continue;
    const total=values.reduce((a,b)=>a+b,0);
    if(total<10||total>99)continue;
    for(const k of [0,1])if(g.cells[slot+k].value==null)
      return placement(slot+k,Number(String(total)[k]),'将该分区金币相加，'+values.join('＋')+'＝'+total+'。商店双格从左往右写十位和个位。',coins);
  }
  if(lit(1558)&&g.cells[1558].value==null)
    return placement(1558,3,'行之村的村民格直接标出了数字 3。',[]);
  for(const cage of p.cages){
    if(cage.hidden||cage.cells.length!==1||!(/^[A-Z]$/.test(cage.value)))continue;
    const i=at(cage.cells[0]);
    if(!lit(i)||g.cells[i].value!=null)continue;
    if(p.sectors[66].cells.includes(i))
      return placement(i,cage.value,'前厅的单格密码笼要求直接填写笼上标出的字母 '+cage.value+'。',[]);
  }
  for(let k=0;k<10;k++){
    if(!lit(33+k)||g.cells[33+k].value!=null)continue;
    for(const cage of p.cages){
      if(cage.hidden||cage.cells.length!==1||!(/^[A-Z]$/.test(cage.value)))continue;
      const i=at(cage.cells[0]);
      if(lit(i)&&p.sectors[73].cells.includes(i)&&g.cells[i].value===String(k))
        return placement(33+k,cage.value,'图书馆的 '+cage.value+' 单格笼已填 '+k+'，把该对应关系记入密码表。',[i]);
    }
  }
  for(const [c,j] of data.letters)if(single(board[j])){
    const k=digits[board[j]][0];
    if(lit(33+k)&&g.cells[33+k].value==null)
      return placement(33+k,c,(trace.get(j)?.why||'密码表中的字母与数字一一对应。')+'因此 '+c+' 代表 '+k+'。',[]);
  }
  const parseMask=list=>{
    let m=0;
    for(const x of list||[]){
      const s=String(x);
      if(/^[0-9]$/.test(s))m|=bit(Number(s));
    }
    return m;
  };
  const anyNoteMask=i=>{
    const entry=g.cells[i];
    if(!entry)return 0;
    const marks=Array.isArray(entry.center)&&entry.center.length?entry.center:(entry.corner||[]);
    return parseMask(marks);
  };
  let notedBoard=null,notedStart=null,notedTrace=null;
  const noteNarrowed=new Set(),userSingle=new Set();
  if(trustNotes){
    notedBoard=startBoard.slice();
    for(let i=0;i<2500;i++){
      if(!lit(i)||!startBoard[i]||read(i)!=null||g.cells[i]?.value!=null||data.alphabet.has(i))continue;
      const center=g.cells[i]?.center;
      if(!Array.isArray(center)||!center.length)continue;
      const rawMask=parseMask(center);
      if(!rawMask)continue;
      const cMask=startBoard[i]&rawMask;
      if(!cMask)return {status:'notes_conflict',issue:{cells:[i],text:name(i)+' 的中心手记与当前盘面约束矛盾。'},step:null};
      if((notedBoard[i]&cMask)!==notedBoard[i]){
        notedBoard[i]&=cMask;
        noteNarrowed.add(i);
        if(single(notedBoard[i]))userSingle.add(i);
      }
    }
    if(noteNarrowed.size){
      notedStart=notedBoard.slice();
      notedTrace=new Map();
      const notedErr=propagate(data,notedBoard,notedTrace);
      if(notedErr)return {status:'notes_conflict',issue:{cells:[],text:'基于当前中心手记推演出现矛盾：'+notedErr},step:null};
    }else{
      notedBoard=null;
    }
  }
  const focusZone=focus>=0?new Set(p.sectors.filter(s=>s.cells?.includes(focus)).flatMap(s=>s.cells)):null;
  const sortWave=(list,activeTrace)=>list.sort((a,b)=>
    ((activeTrace.get(a)?.singleDep??0)-(activeTrace.get(b)?.singleDep??0))||
    (Number(a!==focus)-Number(b!==focus))||
    (Number(!lit(a))-Number(!lit(b)))||
    ((activeTrace.get(a)?.ruleDep??0)-(activeTrace.get(b)?.ruleDep??0))||
    (focusZone?Number(!focusZone.has(a))-Number(!focusZone.has(b)):0)||
    ((activeTrace.get(a)?.solveOrder??0)-(activeTrace.get(b)?.solveOrder??0)));
  const describeCellState=(j,dom,activeBoard=board)=>{
    const rv=read(j);
    if(rv!=null)return '已有 '+rv;
    const m=dom??activeBoard[j];
    if(!m)return '';
    if(single(m))return '为 '+output(j,digits[m][0]);
    return '候选 '+formatDigits(m);
  };
  const formatEventWhy=(ev,targetCell,activeBoard=board)=>{
    if(ev.why===extent){
      const known=(ev.src||[]).filter(j=>j<2500&&lit(j)&&read(j)!=null);
      return '紫线同宫分段合计 15'+(known.length?'（'+known.map(j=>name(j)+' 已有 '+read(j)).join('、')+'）':'');
    }
    const base=ev.why.replace(/。$/,'');
    if(ev.meta?.zipCells){
      const [a,b,c]=ev.meta.zipCells;
      const heat=ev.meta.heat||0;
      const kitchenStar=p.sectors[67].cells.includes(c);
      const others=[a,b,c].filter(j=>j!==targetCell);
      const ann=[];
      for(const j of others){
        const rv=read(j);
        if(j===a&&heat===1&&!kitchenStar&&rv!=null){
          ann.push(name(j)+' 厨房内 '+rv+'＋1＝'+(Number(rv)+1));
        }else{
          const st=describeCellState(j,ev.srcDoms?.get(j)??activeBoard[j],activeBoard);
          if(st)ann.push(name(j)+' '+st);
        }
      }
      let eq='';
      if(single(ev.after)&&others.every(j=>read(j)!=null)){
        const val=digits[ev.after][0];
        const va=read(a)!=null?Number(read(a)):null;
        const vb=read(b)!=null?Number(read(b)):null;
        const vc=read(c)!=null?Number(read(c)):null;
        const vaEff=va!=null&&heat===1&&!kitchenStar?va+1:va;
        if(targetCell===c&&vaEff!=null&&vb!=null)eq=vaEff+'＋'+vb+'＝'+val;
        else if(targetCell===a&&vc!=null&&vb!=null)eq=heat===1&&!kitchenStar?vc+'−'+vb+'−1＝'+val:vc+'−'+vb+'＝'+val;
        else if(targetCell===b&&vc!=null&&vaEff!=null)eq=vc+'−'+vaEff+'＝'+val;
      }
      const extra=[ann.length?'其中 '+ann.join('，'):'',eq?'故 '+name(targetCell)+'＝'+eq:''].filter(Boolean).join('；');
      return extra?base+'（'+extra+'）':base;
    }
    if(ev.kind==='pair'&&ev.meta?.pairOther!=null&&ev.meta.pairOther<2500&&ev.meta.pairOther!==targetCell){
      const other=ev.meta.pairOther;
      const st=describeCellState(other,ev.srcDoms?.get(other)??activeBoard[other],activeBoard);
      const oName=name(other);
      const refTag='（参考 '+oName+'）';
      if(st&&base.includes(refTag)){
        return base.replace(refTag,'（参考 '+oName+'，'+st+'）');
      }
      const idx=base.indexOf(oName);
      if(st&&idx>=0&&base[idx+oName.length]!=='（'){
        const rest=base.slice(idx+oName.length);
        const trimmedRest=/^ [\u4e00-\u9fff]/.test(rest)?rest.slice(1):rest;
        return base.slice(0,idx+oName.length)+'（'+st+'）'+trimmedRest;
      }
    }
    return base;
  };
  const buildPlacement=(i,activeBoard,activeTrace,activeStart,assumptionBased)=>{
    const info=activeTrace.get(i)??{why:'已揭示的约束只允许这一个数字。',src:[],previous:0,kind:'rule',singleDep:0,ruleDep:0,events:[],prereqs:[]};
    const evs=info.events||[];
    const finalEv=evs.at(-1);
    const val=digits[activeBoard[i]][0];
    const outVal=output(i,val);
    let reason,sources,walks=null;
    if(finalEv?.kind==='peer'&&info.singleDep===0&&info.ruleDep===0){
      const allSrc=[];
      for(const ev of evs)if(ev.kind==='peer')allSrc.push(...(ev.activeSrc||[]));
      sources=[...new Set(allSrc)].filter(j=>j!==i&&j<2500&&lit(j));
      reason=evs.length>1?'同行、同列与同宫的已有数字已排除其余候选。':finalEv.why;
    }else{
      const extraSources=[],prefixParts=[];
      const directZip=Boolean(finalEv?.meta?.zipCells&&finalEv.meta.zipCells.filter(j=>j!==i).every(j=>read(j)!=null));
      const ownPrior=[];
      if(!directZip){
        const seenOwn=new Set();
        for(const ev of evs.slice(0,-1)){
          if(ev.kind==='peer'&&ev.singleDep===0)continue;
          if(ev.why===finalEv?.why)continue;
          const formatted=formatEventWhy(ev,i,activeBoard);
          if(seenOwn.has(formatted))continue;
          seenOwn.add(formatted);
          ownPrior.push({ev,formatted});
        }
        for(const {ev,formatted} of ownPrior.slice(-2)){
          const tail=data.alphabet.has(i)?'':'，使 '+name(i)+' 缩小到 '+formatDigits(ev.after);
          prefixParts.push(formatted+tail+'。');
          extraSources.push(...(ev.src||[]),...(ev.activeSrc||[]));
        }
      }
      const seenPrereq=new Set();
      const singlePrereqs=[],grouped=new Map();
      for(const {cell,ev,isSingle} of (finalEv?.prereqs||[])){
        if(!ev)continue;
        const key=cell+':'+ev.why+':'+ev.after+':'+isSingle;
        if(seenPrereq.has(key))continue;
        seenPrereq.add(key);
        if(isSingle){
          singlePrereqs.push({cell,ev});
        }else{
          const gKey=ev.why;
          let entry=grouped.get(gKey);
          if(!entry){entry={ev,items:[],srcs:[]};grouped.set(gKey,entry);}
          if(!entry.items.some(x=>x.cell===cell&&x.after===ev.after))entry.items.push({cell,after:ev.after});
          entry.srcs.push(...(ev.src||[]),...(ev.activeSrc||[]));
        }
      }
      const flatInner=s=>s.replace(/。$/,'').replace(/（([^（）]*)）/g,'，$1');
      const mentionedWhys=new Set([finalEv?.why,...ownPrior.map(x=>x.ev.why)].filter(Boolean));
      const emittedSingles=[],emittedGrouped=[];
      let prereqCount=0;
      for(const {cell,ev} of singlePrereqs){
        if(prereqCount>=3)break;
        const txt=cell>=2500?ev.why.replace(/。$/,'')+'。':
          ev.why===finalEv?.why
            ?'先推得 '+name(cell)+'＝'+output(cell,digits[activeBoard[cell]][0])+'（同约束）。'
            :'先推得 '+name(cell)+'＝'+output(cell,digits[activeBoard[cell]][0])+'（'+flatInner(formatEventWhy(ev,cell,activeBoard))+'）。';
        prefixParts.push(txt);
        emittedSingles.push({cell,ev,text:txt});
        extraSources.push(...(ev.src||[]),...(ev.activeSrc||[]));
        prereqCount++;
      }
      for(const entry of grouped.values()){
        if(prereqCount>=3)break;
        extraSources.push(...entry.srcs);
        if(entry.ev.why===finalEv?.why)continue;
        const sameAfter=entry.items.every(x=>x.after===entry.items[0].after);
        let txt='';
        if(sameAfter){
          const after=entry.items[0].after;
          const cells=entry.items.map(x=>x.cell);
          if(mentionedWhys.has(entry.ev.why)){
            txt='前提：同约束下 '+cells.map(name).join('、')+' 也缩小到 '+formatDigits(after)+'。';
          }else if(entry.ev.why===extent){
            const known=[...new Set(entry.srcs)].filter(j=>j<2500&&lit(j)&&read(j)!=null);
            const knownText=known.length?'（'+known.map(j=>name(j)+' 已有 '+read(j)).join('、')+'）':'';
            txt='前提：紫线同宫分段合计 15'+knownText+'，故 '+cells.map(name).join('、')+' 只剩 '+formatDigits(after)+'。';
          }else{
            txt='前提：'+cells.map(name).join('、')+' 经约束缩小到 '+formatDigits(after)+'（'+flatInner(entry.ev.why)+'）。';
          }
        }else if(mentionedWhys.has(entry.ev.why)){
          txt='前提：同约束下 '+entry.items.map(x=>name(x.cell)+'（'+formatDigits(x.after)+'）').join('、')+' 也同步缩小。';
        }else{
          txt='前提：'+entry.items.map(x=>name(x.cell)+'（'+formatDigits(x.after)+'）').join('、')+' 经约束缩小（'+flatInner(entry.ev.why)+'）。';
        }
        prefixParts.push(txt);
        emittedGrouped.push({entry,text:txt});
        mentionedWhys.add(entry.ev.why);
        prereqCount++;
      }
      const skipNarrowed=directZip||(ownPrior.length&&ownPrior.at(-1).ev.after===info.previous);
      const narrowed=!skipNarrowed&&info.previous&&digits[info.previous].length<=4&&!data.alphabet.has(i)?
        name(i)+' 原先还可填 '+digits[info.previous].join('、')+'。':'';
      let finalWhy=finalEv?formatEventWhy(finalEv,i,activeBoard)+'。':info.why;
      if(!directZip&&finalEv&&info.why!==extent&&!data.alphabet.has(i)&&info.previous&&
         digits[info.previous].length>=2&&digits[info.previous].length<=4&&
         finalEv.kind!=='hidden'&&finalEv.kind!=='peer'){
        const elimDs=digits[info.previous&~activeBoard[i]];
        if(elimDs.length&&!finalWhy.includes('仅剩')&&!finalWhy.includes('＝')){
          finalWhy=finalWhy.replace(/。$/,'')+'，排除 '+elimDs.join('、')+'，仅剩 '+outVal+'。';
        }
      }
      let detail='';
      if(info.why===extent){
        const others=(info.src||[]).filter(j=>j!==i&&j<2500&&lit(j));
        const otherDigits=digits[others.reduce((m,j)=>m|activeBoard[j],0)];
        if(others.length>0&&otherDigits.length===others.length&&!data.alphabet.has(i)){
          const sumOthers=otherDigits.reduce((a,b)=>a+b,0);
          detail='其余 '+others.length+' 格（'+others.map(name).join('、')+'）同宫且恰占 '+otherDigits.join('、')+'，合计 '+otherDigits.join('＋')+'＝'+sumOthers+'，故 '+name(i)+'＝15−'+sumOthers+'＝'+outVal+'。';
        }else{
          detail=others.map(j=>name(j)+' 可填 '+formatDigits(activeBoard[j])).join('，')+'。这段合计 15，且同宫不能重复。';
        }
      }
      const clauses=[...prefixParts,...(narrowed?[narrowed]:[]),finalWhy+detail].filter(Boolean);
      reason=clauses.length>=2?clauses.join('\n'):clauses.join('');
      sources=[...new Set([...(info.src||[]),...extraSources])].filter(j=>j!==i&&j<2500&&lit(j));
      if(!directZip&&(ownPrior.length+emittedSingles.length+emittedGrouped.length>=1)&&finalEv){
        const walkSteps=[{
          kind:'deduction',
          cells:[i,...sources.slice(0,6)],
          text:'目标格 '+name(i)+(activeStart[i]&&!data.alphabet.has(i)?'（当前候选 '+formatDigits(activeStart[i])+'）':'')+'，按以下步骤推导。'
        }];
        for(const {ev,formatted} of ownPrior.slice(-2)){
          const visSrcs=[...new Set([...(ev.activeSrc||[]),...(ev.src||[])])].filter(j=>j<2500&&j!==i&&lit(j));
          const evMask=lit(i)&&!data.alphabet.has(i)&&!(ev.before&1)&&!(ev.after&1)?
            {before:toReplayMask(ev.before),after:toReplayMask(ev.after)}:{};
          walkSteps.push({
            kind:'deduction',
            cells:lit(i)?[i,...visSrcs]:(visSrcs.length?visSrcs:[i]),
            ...evMask,
            text:formatted+(data.alphabet.has(i)?'':'，使 '+name(i)+' 缩小到 '+formatDigits(ev.after))+'。'
          });
        }
        for(const {cell,ev,text} of emittedSingles){
          const visSrcs=[...new Set([...(ev.activeSrc||[]),...(ev.src||[])])].filter(j=>j<2500&&j!==cell&&lit(j));
          const evMask=cell<2500&&lit(cell)&&!data.alphabet.has(cell)&&!(ev.before&1)&&!(ev.after&1)?
            {before:toReplayMask(ev.before),after:toReplayMask(ev.after)}:{};
          walkSteps.push({
            kind:'deduction',
            cells:cell<2500&&lit(cell)?[cell,...visSrcs]:(visSrcs.length?visSrcs:[i]),
            ...evMask,
            text
          });
        }
        for(const {entry,text} of emittedGrouped){
          const visGroupCells=entry.items.map(x=>x.cell).filter(j=>j<2500&&lit(j));
          const visSrcs=[...new Set(entry.srcs)].filter(j=>j<2500&&lit(j)&&!visGroupCells.includes(j));
          walkSteps.push({
            kind:'deduction',
            cells:[...visGroupCells,...visSrcs].length?[...visGroupCells,...visSrcs]:[i],
            text
          });
        }
        const visFinalSrcs=[...new Set([...(finalEv.activeSrc||[]),...(finalEv.src||[])])].filter(j=>j<2500&&j!==i&&lit(j));
        const finalMask=lit(i)&&!data.alphabet.has(i)&&!(finalEv.before&1)&&!(finalEv.after&1)?
          {before:toReplayMask(finalEv.before),after:toReplayMask(finalEv.after)}:{};
        walkSteps.push({
          kind:'deduction',
          cells:lit(i)?[i,...visFinalSrcs]:(visFinalSrcs.length?visFinalSrcs:[i]),
          ...finalMask,
          text:finalWhy+detail
        });
        if(walkSteps.length>=2){
          walks=[{region:[i],label:'逐步推导',conclusion:name(i)+' 填 '+outVal+'。',steps:walkSteps}];
        }
      }
    }
    if(assumptionBased)reason='结合当前中心手记：'+reason;
    const before=!data.alphabet.has(i)&&typeof outVal==='number'?digits[activeStart[i]]:[];
    const result=placement(i,outVal,reason,sources,'lineage_logic',before);
    result.step.fogEntry=!lit(i);
    if(assumptionBased)result.step.assumptionBased=true;
    if(walks)result.step.walks=walks;
    return result;
  };
  const verifiedSolved=[...targets].filter(i=>single(board[i]));
  const notedSolved=notedBoard?[...targets].filter(i=>single(notedBoard[i])&&(!userSingle.has(i)||single(board[i]))):[];
  if(trustNotes&&notedSolved.length){
    if(focus>=0&&notedSolved.includes(focus)&&
      (!verifiedSolved.includes(focus)||(notedTrace.get(focus)?.ruleDep??99)<(trace.get(focus)?.ruleDep??99))){
      return buildPlacement(focus,notedBoard,notedTrace,notedStart,
        !verifiedSolved.includes(focus)||noteNarrowed.has(focus)||(notedTrace.get(focus)?.ruleDep??99)<(trace.get(focus)?.ruleDep??99));
    }
    if(!verifiedSolved.length){
      sortWave(notedSolved,notedTrace);
      return buildPlacement(notedSolved[0],notedBoard,notedTrace,notedStart,true);
    }
  }
  if(verifiedSolved.length){
    sortWave(verifiedSolved,trace);
    return buildPlacement(verifiedSolved[0],board,trace,startBoard,false);
  }
  const pickTraceElimination=(activeTrace,assumptionBased)=>{
    const hits=[];
    for(const i of targets){
      if(!lit(i)||read(i)!=null||g.cells[i]?.value!=null||data.alphabet.has(i))continue;
      const noteMask=anyNoteMask(i);
      if(!noteMask)continue;
      const evs=activeTrace.get(i)?.events||[];
      const ev=evs.find(e=>(e.removed&noteMask)!==0&&(e.kind!=='peer'||e.singleDep===0)&&!single(e.after));
      if(!ev)continue;
      hits.push({i,ev,hitCount:digits[ev.removed&noteMask].length});
    }
    if(!hits.length)return null;
    hits.sort((a,b)=>
      (a.ev.singleDep-b.ev.singleDep)||
      (Number(a.i!==focus)-Number(b.i!==focus))||
      (a.ev.ruleDep-b.ev.ruleDep)||
      (focusZone?Number(!focusZone.has(a.i))-Number(!focusZone.has(b.i)):0)||
      (b.hitCount-a.hitCount)||
      (a.i-b.i));
    const {i,ev}=hits[0];
    const sources=[...new Set([...(ev.src||[]),...(ev.activeSrc||[])])].filter(j=>j!==i&&j<2500&&lit(j));
    const reason=(assumptionBased?'结合当前中心手记：':'')+formatEventWhy(ev,i)+'。';
    return elimination(i,digits[ev.removed],digits[ev.after],digits[ev.before],reason,sources,'lineage_logic',assumptionBased);
  };
  const verifiedElim=pickTraceElimination(trace,false);
  if(verifiedElim)return verifiedElim;
  if(notedTrace){
    const notedElim=pickTraceElimination(notedTrace,true);
    if(notedElim)return notedElim;
  }
  if(tier<4)return {status:'fog_stalled',step:null};
  const secret=secrets(p,g,data);if(secret)return secret;
  const narrowingIntro=(i,activeTrace)=>{
    const evs=(activeTrace?.get(i)?.events||[]).filter(ev=>ev.kind!=='peer'||ev.singleDep>0);
    const seen=new Set(),picked=[];
    for(const ev of evs){
      const formatted=formatEventWhy(ev,i);
      if(seen.has(formatted))continue;
      seen.add(formatted);
      picked.push({ev,formatted});
    }
    const chosen=picked.slice(-2);
    const text=chosen.map(({ev,formatted})=>formatted+(data.alphabet.has(i)?'':'，使 '+name(i)+' 缩小到 '+formatDigits(ev.after))+'。').join('');
    const srcs=chosen.flatMap(({ev})=>[...(ev.src||[]),...(ev.activeSrc||[])]).filter(j=>j!==i&&j<2500&&lit(j));
    return {text,srcs};
  };
  const explainTrialBranch=(activeBoard,i,d)=>{
    const test=activeBoard.slice();test[i]=bit(d);
    const tr=new Map();
    const err=propagate(data,test,tr);
    if(!err)return null;
    const forcedVal=j=>{
      if(single(test[j]))return digits[test[j]][0];
      const fe=(tr.get(j)?.events||[]).find(e=>single(e.after));
      return fe?digits[fe.after][0]:null;
    };
    const allForced=[...tr.entries()]
      .filter(([j,info])=>j<2500&&j!==i&&info.solveOrder>0&&forcedVal(j)!=null)
      .sort((a,b)=>a[1].solveOrder-b[1].solveOrder);
    const forcedSet=new Set(allForced.map(([j])=>j));
    const causalSet=new Set();
    const queue=(tr.conflictCells||[]).filter(j=>j<2500&&j!==i);
    for(const j of queue)causalSet.add(j);
    let head=0;
    while(head<queue.length&&causalSet.size<80){
      const u=queue[head++];
      for(const ev of (tr.get(u)?.events||[])){
        for(const s of [...(ev.activeSrc||[]),...(ev.src||[])]){
          if(s<2500&&s!==i&&!causalSet.has(s)){
            causalSet.add(s);
            queue.push(s);
          }
        }
      }
    }
    const causalForced=allForced.filter(([j])=>causalSet.has(j));
    const pickedPool=causalForced.length?causalForced:allForced;
    const chain=pickedPool.slice(0,5);
    const chainParts=chain.map(([j])=>name(j)+(lit(j)?'':'（雾格）')+'＝'+output(j,forcedVal(j)));
    const extraNarrow=[];
    if(chain.length<=1&&causalSet.size){
      for(const j of causalSet){
        if(extraNarrow.length>=2)break;
        if(!lit(j)||forcedSet.has(j)||!test[j]||!activeBoard[j])continue;
        if(digits[test[j]].length>1&&digits[test[j]].length<digits[activeBoard[j]].length){
          extraNarrow.push(j);
        }
      }
    }
    const stepParts=[...chainParts,...extraNarrow.map(j=>name(j)+' 缩小到 '+formatDigits(test[j]))];
    const hasMore=pickedPool.length>chain.length;
    const leadErr=/^[A-Za-z0-9]/.test(err)?'导致 '+err:'导致'+err;
    const body=(stepParts.length?'推出 '+stepParts.join(' → ')+(hasMore?' 等':'')+'，':'')+leadErr;
    const sig=stepParts.join(' → ')+(hasMore?' 等':'')+'|'+leadErr;
    const text='若填 '+d+'，'+body;
    const srcs=[...chain.map(([j])=>j),...extraNarrow].filter(j=>j<2500&&j!==i&&lit(j));
    const fogSteps=pickedPool.filter(([j])=>!lit(j)).length;
    const walkSteps=[{kind:'assume',cells:[i],digit:d,text:'假设 '+name(i)+' 填 '+output(i,d)+'。'}];
    for(const [j] of pickedPool.slice(0,12)){
      const val=forcedVal(j);
      const ev=(tr.get(j)?.events||[]).find(e=>single(e.after))||tr.get(j)?.events?.at(-1);
      const visSrcs=[...new Set([...(ev?.activeSrc||[]),...(ev?.src||[])])].filter(s=>s<2500&&s!==j&&lit(s));
      const stepCells=lit(j)?[j,...visSrcs]:(visSrcs.length?visSrcs:[i]);
      const evMask=lit(j)&&!data.alphabet.has(j)&&ev&&!(ev.before&1)&&!(ev.after&1)?
        {before:toReplayMask(ev.before),after:toReplayMask(ev.after)}:{};
      walkSteps.push({
        kind:'deduction',
        cells:stepCells,
        ...evMask,
        text:name(j)+(lit(j)?'':'（雾格）')+'＝'+output(j,val)+'：'+(ev?formatEventWhy(ev,j,test):'由当前约束推出')+'。'
      });
    }
    if(pickedPool.length<=1)for(const j of extraNarrow){
      const ev=tr.get(j)?.events?.at(-1);
      const visSrcs=[...new Set([...(ev?.activeSrc||[]),...(ev?.src||[])])].filter(s=>s<2500&&s!==j&&lit(s));
      const evMask=lit(j)&&!data.alphabet.has(j)&&ev&&!(ev.before&1)&&!(ev.after&1)?
        {before:toReplayMask(ev.before),after:toReplayMask(ev.after)}:{};
      walkSteps.push({
        kind:'deduction',
        cells:[j,...visSrcs],
        ...evMask,
        text:name(j)+' 缩小到 '+formatDigits(test[j])+'：'+(ev?formatEventWhy(ev,j,test):'受当前约束限制')+'。'
      });
    }
    const conflictVis=(tr.conflictCells||[]).filter(j=>j<2500&&j!==i&&lit(j));
    walkSteps.push({kind:'conflict',cells:conflictVis.length?conflictVis:[i],text:'矛盾：'+err+'。'});
    const walk={digit:d,label:'假设 '+output(i,d),steps:walkSteps};
    return {d,text,body,sig,chainLen:pickedPool.length,fogSteps,srcs,walk};
  };
  const formatTrialLines=branches=>{
    const groups=new Map();
    for(const b of branches){
      let g=groups.get(b.sig);
      if(!g){g={ds:[],body:b.body};groups.set(b.sig,g);}
      g.ds.push(b.d);
    }
    return [...groups.values()].map(g=>
      g.ds.length===1?'若填 '+g.ds[0]+'，'+g.body+'。':'若填 '+g.ds.join(' 或 ')+'，均'+g.body+'。');
  };
  const scoreTrialWin=win=>[
    Number(!lit(win.i)),
    win.fogSteps,
    win.chainLen,
    focusZone?Number(!focusZone.has(win.i)):0,
    win.i
  ];
  const cmpScore=(a,b)=>{
    for(let k=0;k<a.length;k++)if(a[k]!==b[k])return a[k]-b[k];
    return 0;
  };
  const trialTargets=[...targets].sort((a,b)=>
    digits[board[a]].length-digits[board[b]].length||
    Number(a!==focus)-Number(b!==focus)||
    Number(!lit(a))-Number(!lit(b))||
    (a-b));
  const twoCandWins=[],multiWins=[];
  let minMultiLen=Infinity;
  for(const i of trialTargets){
    const ds=digits[board[i]];
    if(!lit(i)&&ds.length>4&&!data.sums.some(s=>s.cells.includes(i)))continue;
    if(ds.length>2&&twoCandWins.length)break;
    if(ds.length>minMultiLen&&multiWins.length)break;
    const keep=[];
    for(const d of ds){
      const test=board.slice();test[i]=bit(d);
      if(!propagate(data,test))keep.push(d);
      if(keep.length>1)break;
    }
    if(keep.length===1){
      if(ds.length===2){
        if(i===focus){
          const elim=ds.filter(d=>d!==keep[0]);
          const branches=elim.map(d=>explainTrialBranch(board,i,d)).filter(Boolean);
          const intro=narrowingIntro(i,trace);
          const sources=[...new Set([...intro.srcs,...branches.flatMap(b=>b.srcs)])].filter(j=>j!==i&&j<2500&&lit(j));
          const outVal=output(i,keep[0]);
          const before=!data.alphabet.has(i)&&typeof outVal==='number'?digits[startBoard[i]]:[];
          const lines=[...(intro.text?[intro.text]:[]),'候选为 '+ds.join('、')+'。',...formatTrialLines(branches)];
          const result=placement(i,outVal,lines.join('\n'),sources,'lineage_logic',before);
          result.step.fogEntry=!lit(i);
          const walks=branches.map(b=>b.walk).filter(Boolean);
          if(walks.length)result.step.walks=walks;
          return result;
        }
        if(twoCandWins.length<12)twoCandWins.push({i,keep:keep[0],ds});
      }else{
        minMultiLen=ds.length;
        if(multiWins.length<8)multiWins.push({i,keep:keep[0],ds});
      }
    }
  }
  if(twoCandWins.length){
    let best=null,bestScore=null;
    for(const w of twoCandWins){
      const elim=w.ds.filter(d=>d!==w.keep);
      const branches=elim.map(d=>explainTrialBranch(board,w.i,d)).filter(Boolean);
      const cand={
        ...w,
        branches,
        fogSteps:branches.reduce((s,b)=>s+b.fogSteps,0),
        chainLen:branches.reduce((s,b)=>s+b.chainLen,0),
      };
      const sc=scoreTrialWin(cand);
      if(!best||cmpScore(sc,bestScore)<0){best=cand;bestScore=sc;}
    }
    const {i,keep,ds,branches}=best;
    const intro=narrowingIntro(i,trace);
    const sources=[...new Set([...intro.srcs,...branches.flatMap(b=>b.srcs)])].filter(j=>j!==i&&j<2500&&lit(j));
    const outVal=output(i,keep);
    const before=!data.alphabet.has(i)&&typeof outVal==='number'?digits[startBoard[i]]:[];
    const lines=[...(intro.text?[intro.text]:[]),'候选为 '+ds.join('、')+'。',...formatTrialLines(branches)];
    const result=placement(i,outVal,lines.join('\n'),sources,'lineage_logic',before);
    result.step.fogEntry=!lit(i);
    const walks=branches.map(b=>b.walk).filter(Boolean);
    if(walks.length)result.step.walks=walks;
    return result;
  }
  let bestMulti=null;
  if(multiWins.length){
    let bestScore=null;
    for(const w of multiWins){
      const elim=w.ds.filter(d=>d!==w.keep);
      const branches=elim.map(d=>explainTrialBranch(board,w.i,d)).filter(Boolean);
      const cand={
        ...w,
        branches,
        fogSteps:branches.reduce((s,b)=>s+b.fogSteps,0),
        chainLen:branches.reduce((s,b)=>s+b.chainLen,0),
      };
      const sc=scoreTrialWin(cand);
      if(!bestMulti||cmpScore(sc,bestScore)<0){bestMulti=cand;bestScore=sc;}
    }
  }
  if(trustNotes&&notedBoard){
    const notedTrialTargets=[...targets]
      .filter(i=>digits[notedBoard[i]].length===2)
      .sort((a,b)=>Number(a!==focus)-Number(b!==focus)||Number(!lit(a))-Number(!lit(b)));
    for(const i of notedTrialTargets){
      const ds=digits[notedBoard[i]];
      const keep=[];
      for(const d of ds){
        const test=notedBoard.slice();test[i]=bit(d);
        if(!propagate(data,test))keep.push(d);
        if(keep.length>1)break;
      }
      if(keep.length===1){
        const elim=ds.filter(d=>d!==keep[0]);
        const branches=elim.map(d=>explainTrialBranch(notedBoard,i,d)).filter(Boolean);
        const intro=narrowingIntro(i,notedTrace);
        const sources=[...new Set([...intro.srcs,...branches.flatMap(b=>b.srcs)])].filter(j=>j!==i&&j<2500&&lit(j));
        const outVal=output(i,keep[0]);
        const before=!data.alphabet.has(i)&&typeof outVal==='number'?digits[notedStart[i]]:[];
        const lines=['结合当前中心手记：'+(intro.text||''), '候选为 '+ds.join('、')+'。',...formatTrialLines(branches)];
        const result=placement(i,outVal,lines.join('\n'),sources,'lineage_logic',before);
        result.step.fogEntry=!lit(i);
        result.step.assumptionBased=true;
        const walks=branches.map(b=>b.walk).filter(Boolean);
        if(walks.length)result.step.walks=walks;
        return result;
      }
    }
  }
  if(bestMulti&&bestMulti.ds.length>=4){
    const annotated=[...targets]
      .filter(i=>lit(i)&&read(i)==null&&g.cells[i]?.value==null&&!data.alphabet.has(i)&&digits[anyNoteMask(i)&board[i]].length>=2)
      .sort((a,b)=>
        Number(a!==focus)-Number(b!==focus)||
        (focusZone?Number(!focusZone.has(a))-Number(!focusZone.has(b)):0)||
        digits[anyNoteMask(a)&board[a]].length-digits[anyNoteMask(b)&board[b]].length||
        a-b);
    for(const i of annotated){
      const mask=anyNoteMask(i)&board[i];
      for(const d of digits[mask]){
        const test=board.slice();test[i]=bit(d);
        if(propagate(data,test)){
          const br=explainTrialBranch(board,i,d);
          if(br){
            const result=elimination(i,[d],digits[board[i]&~bit(d)],digits[board[i]],br.text+'。',br.srcs,'lineage_logic',false);
            if(br.walk)result.step.walks=[br.walk];
            return result;
          }
        }
      }
    }
  }
  if(bestMulti){
    const {i,keep,ds,branches}=bestMulti;
    const intro=narrowingIntro(i,trace);
    const sources=[...new Set([...intro.srcs,...branches.flatMap(b=>b.srcs)])].filter(j=>j!==i&&j<2500&&lit(j));
    const outVal=output(i,keep);
    const before=!data.alphabet.has(i)&&typeof outVal==='number'?digits[startBoard[i]]:[];
    const lines=[...(intro.text?[intro.text]:[]),'候选为 '+ds.join('、')+'。',...formatTrialLines(branches)];
    const result=placement(i,outVal,lines.join('\n'),sources,'lineage_logic',before);
    result.step.fogEntry=!lit(i);
    const walks=branches.map(b=>b.walk).filter(Boolean);
    if(walks.length)result.step.walks=walks;
    return result;
  }
  if(lit(1050)&&lit(1640)&&p.sectors[75].cells.some(i=>targets.has(i))){
    const proof=roomHint(p,data,75,1800);if(proof)return proof;
  }
  if(lit(1000)&&lit(1340)){
    const proof=localProof(p,data,74,trace,narrowingIntro,formatEventWhy);if(proof)return proof;
  }
  if(lit(850)&&lit(518)&&lit(866)){
    const result=roomHint(p,data,72,3000);
    if(result)return result;
  }
  for(const [i,d] of rewards)if(lit(i)&&g.cells[i].value==null&&p.cells[i].given==null)
    return placement(i,d,'首领已揭示，常规推理暂无法继续推进，按已完成首领挑战领取对应格奖励。',[],'lineage_reward');
  return {status:'fog_stalled',step:null};
}
