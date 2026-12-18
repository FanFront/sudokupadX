// Lineage of Logic. The pinned sidecar distinguishes the bundled drawing
// from imports reusing its id. Never read a solution or a fog trigger here.
export function lineage(p){
  return p?.rows===50&&p.cols===50&&p.key==='sxsm_SkepticalMario_c2d329dea6268182805b1ac32f7d2b36'&&
    p.sectors?.length===175&&p.hintConstraints?.some(r=>r.type==='killer'&&r.cells[0]===1673);
}
const range=n=>Array.from({length:n},(_,k)=>k);
const bit=d=>1<<d;
const digits=range(1024).map(m=>range(10).filter(d=>m&bit(d)));
const single=m=>m&&!(m&(m-1));
const at=([r,c])=>Math.floor(r)*50+Math.floor(c);
const name=i=>'R'+(1+Math.floor(i/50))+'C'+(i%50+1);
const rewards=new Map([[1383,1],[2333,4],[1076,9],[825,6],[1816,9],[1395,3],[171,4],[2298,2],[1210,'X']]);
const enemies=new Map([[1666,4],[1520,9],[1575,5],[1581,2],[2035,5],[2021,5],[1325,3],[682,8],
  [922,6],[768,7],[621,2],[1910,1],[1241,1],[1779,7],[2280,6],[1539,4],[1686,2],[1996,3],
  [2366,2],[1957,5],[1089,4],[1028,4],[437,7],[237,9],[117,1],[71,6],[326,9]]);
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
const valid=(p,g,i)=>g.visible[i]===true;
function placement(cell,d,reason,sources,method='lineage_logic'){
  return {status:'step',level:4,step:{cell,method,level:4,before:[],remaining:[d],removed:[],
    sources,reason,adventure:true,placement:true}};
}

export function model(p,g){
  const lit=i=>valid(p,g,i);
  const read=i=>lit(i)?p.cells[i].given??g.cells[i].value:null;
  const board=new Uint16Array(2500),houses=[],pairs=[],sums=[],targets=new Set();
  const pair=(a,b,test,label)=>{
    if(board[a]&&board[b]&&(lit(a)&&lit(b)||[1671,2084].includes(a)&&lit(b)||lit(a)&&[1725,1728].includes(b)||[1981].includes(a)&&lit(b)))pairs.push({a,b,test,label});
  };
  const house=(cells,label,all=0)=>houses.push({cells,label,all});
  const zone=(id,n,boxW,boxH,max=n)=>{
    const z=p.sectors[id],cells=z.cells;
    if(!cells.some(lit))return;
    const mask=(1<<(max+1))-2;
    const title=z.author;
    for(const i of cells){
      board[i]=(board[i]||mask)&mask;
      if(read(i)==null&&g.cells[i].value==null&&(lit(i)||[63,64,65,67,68].includes(id)&&lit(({63:450,64:500,65:550,67:600,68:650})[id])))targets.add(i);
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
    if(id===74||id===72)for(const i of cells)for(const d of id===74?[49,51]:[1,50])
      if(cells.includes(i+d))pair(i,i+d,id===74?(a,b)=>a!==b:(a,b)=>a+b!==5&&a+b!==10,
        id===74?'反王规则':'反 XV');
  };
  zone(95,6,3,2);
  for(const id of [63,64,67,68,71,72,73,74,75,76,77,62])zone(id,9,3,3);
  zone(65,6,3,3,9);zone(70,9,0,0);zone(78,6,2,3);zone(79,7,3,3,9);
  // The tunnel sections share rows and columns across gaps. Only use
  // sections whose outlines are already fully exposed.
  const tunnel=[];
  for(const id of [69,89,90,91,92,93]){
    const cells=p.sectors[id].cells;
    if(!cells.every(lit))continue;
    for(const i of cells){
      board[i]=1022;
      if(read(i)==null)targets.add(i);
      tunnel.push(i);
    }
    const width=p.sectors[id].width;
    for(let c=0;c<width;c+=3)house(cells.filter((_,k)=>Math.floor(k%width/3)===c/3),'隧道九宫',1022);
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
  if(lit(205))for(let k=405;k<439;k+=2){
    const [a,b]=[...new Set(p.lines[k].wayPoints.map(at))];
    if(lit(a)&&lit(b))pair(a,b,(x,y)=>x===2*y||y===2*x,'桥形线索两侧数值成两倍关系');
  }
  if(lit(200)){
    const path=p.lines[681].wayPoints;
    for(let k=1;k<path.length;k++){
      const [r,c]=path[k-1],[y,x]=path[k];
      const delta=50*Math.sign(y-r)+Math.sign(x-c);
      let i=at([r,c]);
      for(let t=0;t<Math.max(Math.abs(y-r),Math.abs(x-c));t++,i+=delta)
        if(lit(i)&&lit(i+delta))pair(i,i+delta,(a,b)=>Math.abs(a-b)>=5,'耳语线相邻两格之差至少为 5');
    }
  }
  const gold=new Set(p.underlays.slice(0,20).map(o=>at(o.center)));
  for(const i of gold)if(lit(i)&&p.sectors[75].cells.includes(i))
    for(const j of [i-1,i+1,i-50,i+50])if(lit(j)&&!gold.has(j)&&p.sectors[75].cells.includes(j))
      pair(i,j,(a,b)=>a>b,'宝库金格大于正交相邻的非金格');
  if(lit(50)&&segments.slice(0,2).flat().every(lit)){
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
    pair(a,b,(x,y)=>x>y,'跳跃鞋三角形的大边一侧较大');
  }
  if(lit(105))for(const l of p.lines.slice(439,488)){
    if(l.wayPoints.length!==5)continue;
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
    for(const [a,b,heat] of [[2079,2081,0],[1779,2082,0],[1179,2132,1],[629,2131,0]])
      sums.push({cells:[a,b,2179],zip:true,heat,label:'从星号向两边只数方块标记，配对数值相加等于星号格。'+(heat?'厨房内数字要加 1。':'')});
  }
  const batteries=[2180,2130,2080,2032,2085,2334];
  // Read the player's visible cipher table and the exposed single-letter
  // labels in the library. No substitution is inferred from covered cages.
  const cipher=new Map();
  for(let i=33;i<=42;i++)if(/^[A-Z]$/.test(read(i)??''))cipher.set(read(i),i-33);
  const labels=p.cages.filter(c=>!c.hidden&&/^[A-Z]+$/.test(c.value)&&c.cells.every(pt=>lit(at(pt))));
  for(const cage of labels){
    const i=at(cage.cells[0]);
    if(p.sectors[73].cells.includes(i)&&cage.cells.length===1&&read(i)!=null)
      cipher.set(cage.value,Number(read(i)));
  }
  for(const cage of labels){
    const cells=cage.cells.map(at);
    if(!cells.every(i=>p.sectors[73].cells.includes(i))||![...cage.value].every(c=>cipher.has(c)))continue;
    const total=Number([...cage.value].map(c=>cipher.get(c)).join(''));
    sums.push({cells,total,label:'按已揭示的密码表，图书馆 '+cage.value+' 笼合计 '+total+'，笼内数字互不重复。'});
  }
  if(batteries.every(lit))sums.push({cells:batteries,battery:true,label:'三枚电池与三只电池笼使用同一组数字。'});
  for(const cage of p.cages){
    if(cage.hidden||!Number.isInteger(cage.value)||cage.cells.length<2)continue;
    const cells=cage.cells.map(at);
    if(cells.every(i=>board[i]&&lit(i))||cage.value===18&&cells[0]===1524&&[1524,1528,1574,1575,1576,1577,1578].every(lit))sums.push({cells,total:cage.value,label:'黄色笼内数字不重复，合计 '+cage.value+'。'});
  }
  for(let i=0;i<board.length;i++)if(board[i]&&read(i)!=null)board[i]&=bit(Number(read(i)));
  return {board,houses,pairs,sums,targets,lit};
}

export function propagate({houses,pairs,sums},board,trace){
  let changed;
  function cut(i,mask,why,src){
    const old=board[i],m=old&mask;
    if(m===old)return m;
    changed=true;
    board[i]=m;
    if(trace&&m)trace.set(i,{why,src});
    return m;
  }
  do{
    changed=false;
    for(const {cells,label,all} of houses){
      let fixed=0,union=0,multi=0;
      for(const i of cells){
        const m=board[i];
        if(!m)return label+'有空格无候选';
        if(single(m)){
          if(fixed&m)return label+'重复 '+digits[m][0];
          fixed|=m;
        }
        multi|=union&m;union|=m;
      }
      if(all&&(union&all)!==all)return label+'无处填 '+digits[all&~union][0];
      for(const i of cells)if(!single(board[i])){
        const forced=all&board[i]&~multi;
        if(forced&&!single(forced))return label+'有多个数字争用同一格';
        if(!cut(i,forced||~fixed,label+(forced?'只有这里能放该数。':'内不能重复已有数字。'),cells))return label+'有空格无候选';
      }
    }
    if(!changed)for(const {cells,label} of houses){
      const small=cells.filter(i=>digits[board[i]].length>=2&&digits[board[i]].length<=4);
      for(let subset=1;subset<1<<small.length;subset++){
        if(digits[subset].length<2||digits[subset].length>4)continue;
        const group=digits[subset].map(k=>small[k]);
        const mask=group.reduce((m,i)=>m|board[i],0);
        if(digits[mask].length<group.length)return label+'可用数字不足';
        if(digits[mask].length===group.length)for(const i of cells)if(!group.includes(i)&&(board[i]&mask))
          if(!cut(i,~mask,label+'的 '+group.map(name).join('、')+' 占用 '+digits[mask].join('、')+'。',group))return label+'候选不足';
      }
    }
    for(const {a,b,test,label} of pairs){
      let x=0,y=0;
      for(const d of digits[board[a]])for(const e of digits[board[b]])if(test(d,e)){x|=bit(d);y|=bit(e);}
      if(!cut(a,x,label+'。',[b])||!cut(b,y,label+'。',[a]))return label+'无法配对';
    }
    for(const {cells,total,label,partial,zip,heat,battery} of sums){
      const supports=cells.map(()=>0),path=[];
      function visit(k,left,used){
        if(k===cells.length){
          if(!left||partial)path.forEach((d,j)=>supports[j]|=bit(d));
          return;
        }
        for(const d of digits[board[cells[k]]&~used])if(d<=left){
          path[k]=d;visit(k+1,left-d,used|bit(d));
        }
      }
      if(battery){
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
      for(const [k,i] of cells.entries())if(!cut(i,supports[k],label,cells))return zip?'方块配对无法满足星号和':'无法凑出 '+total;
    }
  }while(changed);
}

export function lineageHint(p,g,tier=4){
  if(g.solved)return {status:'complete',step:null};
  const data=model(p,g),{board,targets,lit}=data;
  const trace=new Map();
  const failure=propagate(data,board,trace);
  if(failure)return {status:'variant_conflict',issue:{cells:[],text:failure},step:null};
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
  for(const i of targets)if(single(board[i])){
    const {why,src}=trace.get(i);
    const detail=why===extent?src.filter(j=>j!==i&&lit(j)).map(j=>name(j)+" 可填 "+digits[board[j]].join("、")).join("，")+"。这段合计 15，且同宫不能重复。":"";
    const result=placement(i,digits[board[i]][0],why+detail,src.filter(j=>j!==i&&lit(j)));
    result.step.fogEntry=!lit(i);return result;
  }
  for(const [i,d] of [...rewards,...enemies])if(lit(i)&&g.cells[i].value==null&&p.cells[i].given==null)
    return placement(i,d,(enemies.has(i)?'可选敌人':'首领')+'已揭示，按已完成支线领取对应格奖励。',[],'lineage_reward');
  if(tier<4)return {status:'fog_stalled',step:null};
  for(const i of [...targets].sort((a,b)=>digits[board[a]].length-digits[board[b]].length)){
    if(digits[board[i]].length>4)break;
    const why=[],keep=[];
    for(const d of digits[board[i]]){
      const test=board.slice();test[i]=bit(d);
      const error=propagate(data,test);
      if(error)why.push('若填 '+d+'，'+error);else keep.push(d);
      if(keep.length>1)break;
    }
    if(keep.length===1){
      const result=placement(i,keep[0],'候选为 '+digits[board[i]].join('、')+'。'+why.join('。')+'。',[]);
      result.step.fogEntry=!lit(i);return result;
    }
  }
  return {status:'fog_stalled',step:null};
}
