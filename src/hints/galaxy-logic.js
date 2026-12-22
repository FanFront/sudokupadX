// Keep star membership separate from the footprint of a summed galaxy.
// The generated geometries contain no digits. Unlabelled groups contain
// star cells only and must never be rendered as a complete boundary.
import {grouping} from './galaxy-reach.js';
import {galaxyCandidates} from './galaxyCandidates.js';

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

function inspectShapes(pairs){
  const twentyEight=galaxyCandidates[2];
  const pages=twentyEight.map((h,k)=>{
    const matches=pairs.filter(pair=>pair.flat().every(i=>!h.includes(i)));
    const prefix='28 区域第 '+(k+1)+' 种。';
    if(!matches.length){
      const overlap=[...new Set(pairs.map(pair=>pair.flat().find(i=>h.includes(i))))];
      return outline(h,prefix+'和每种 15、13 配对都冲突。重叠格包括 '+list(overlap)+'。');
    }
    if([3,5,13].every(i=>h.includes(i)))return outline(h,prefix+'R1C5 三面被围住。孤立的三星格只能填 3，但 3 已在和为 15 的星系。');
    return page(h,prefix+'能同时放入 15 和 13，暂时保留。',[h,...matches[0]]);
  });
  return [
    {region:[30,15],label:'配对 15 和 13',steps:pairs.map(([a,b],k)=>page([...a,...b],
      '第 '+(k+1)+' 对。蓝色合计 15，橙色合计 13。两块不重叠，各自旋转半圈后都能与原形重合。',[a,b])),conclusion:'将每一对与 28 区域比较。'},
    {region:[6],label:'筛选 28 的边界',steps:pages,conclusion:'保留两种边界，两处三星格都相同。'}
  ];
}

// Each preview is either a boundary candidate or an upper bound on a
// region. The line joins a cell and its image, never a solved digit.
function extent(anchor,r,text){
  return {...page([anchor,r.opposite,...r.stars.filter(i=>i!==anchor&&i!==r.opposite)],text,[r.area]),
    traces:[[anchor,r.opposite]]};
}
function bridgeWalk(proof){
  const steps=[
    page([4,3,2,5,13],'R1C5 的上方是盘外，右边和下方属于 28。它只能经 R1C4 接到 R1C3。两个三星格同行，必须用不同数字。'),
    page([2,4,29,38],'1、2、3、4、6 已各有归属。5、7、8、9 分别需要 3、3、4、3 个星格，两个不同数字至少占六个星格。'),
    page([4,29,38],'暂时封住 R4C3。把 R1C5 转到另一格后，同时删掉对面越界、已占用或与起点断开的格子。彗星两端也必须同进同退。'),
    ...proof.withoutBridge.map(r=>extent(4,r,'把 R1C5 转到 '+name(r.opposite)+'。蓝色是最大可达范围，只能碰到 '+list(r.stars)+'，共 '+r.stars.length+' 个星格。'))
  ];
  return {region:[4],label:'为什么需要 R4C3',steps,
    conclusion:'其余旋转中心连 R1C3 都接不到。没有 R4C3 就凑不齐六个星格，所以它和彗星另一端 R5C3 都必须留给上方星系。'};
}
function fortyWalk(proof){
  const options=galaxyCandidates[5];
  const steps=options.map((h,k)=>{
    const why=h.includes(29)?'占用了上方星系必经的 R4C3，排除。':
      proof.sevens.includes(h)?'一个单星格和两个三星格对应 7。R6C7 也在区域内，封住 R6C6 的右侧。':
      '三个三星格对应 9。先保留，等右侧星系定位后再检查边界。';
    return outline(h,'和为 40 的第 '+(k+1)+' 种形状。'+why);
  });
  return {region:[59],label:'核对 40 的形状',steps,conclusion:'去掉占用 R4C3 的形状，只需比较 7 和 9 两类。'};
}
function groupedStar(start,proof){
  const {areas,joined,north,small}=proof;
  const next=h=>h.find(i=>start[i]===511);
  const nine=next([59,49,65]);
  if(nine!=null){
    if(nine!==59)return [nine,9,'补齐九颗星','比较和为 40 的区域里哪些星格始终都在。',[
      page([59,49,65],'数字 9 需要三个三星格。所有尚可行的 40 区域都包含 R7C6、R6C5、R8C3，三格都填 9。')],
      [{region:[59],label:'比较边界',steps:proof.nines.map(h=>outline(h,'只看星格。三个三星格的位置不随外边界变化。')),conclusion:'边界暂时保留。'}]];
    return [nine,9,'两对同行三星格','先看 R1C5 能往哪边走，再看 R6C6 的出口。',[
      page([4,3,2,5,13],'R1C5 只能向左接到 R1C3。两格同行，必须使用两个不同数字。剩下 5、7、8、9，每个至少需要三个星格。'),
      extent(4,proof.withoutBridge[0],'如果把 R4C3 让给别人，旋转后最多只能接到三个星格。上方至少需要六个，所以 R4C3 必须留在上方。可切换分支核对。'),
      page([59,29,25,33,49,65],'排除占用 R4C3 的形状，和为 40 的星系只剩两类。一个单星格加两个三星格对应 7，三个三星格对应 9。'),
      page([50,49,41,51,59],'若是 7，四种边界都挡住 R6C6 的右侧。上方属于 15，下方属于 40，只能向左接 R6C5。又是一对同行的三星格。',[proof.sevens[0],areas[30][0]]),
      page([2,4,49,50],'此时只剩 5、8、9。两对各要两个不同数字，必有重复。同数星格不能分开，所以四格必须同属一个星系。'),
      extent(4,joined,'仅把 R1C5 转到 '+name(joined.opposite)+' 能连上两对。蓝色是最大范围。5 和 8 加起来只能占三个三星格，第四格迫使 9 也在这里。'),
      page([2,4,39,49,50],'这些三星格分布在第一行和中央宫，各至多填一个 9。放不下三个 9，排除 7。和为 40 的三颗三星格只能都填 9。')
    ],[bridgeWalk(proof),fortyWalk(proof)]];
  }
  if(start[44]===511)return [44,2,'左侧星数不足','先假设左侧 10 的单星格填 2。它的另一颗星能放在哪里？',[
    extent(4,north,'40 占用了三个三星格。上方要容纳至少六个星格，只剩图示旋转中心。蓝色是可用范围，包含 '+north.stars.length+' 个星格。'),
    page([36,19,55],'两个 10 分配 1 和 2。若左侧填 2，在满足总和与对称的形状里，第二颗星只能在 R3C2 或 R7C2。'),
    page([3,55,19,39],'R1C5 与 R7C1 配对，紧邻的 R1C4 必须配到 R7C2。若让出 R3C2，它的对称格 R5C4 也必须让出，七个星格就只剩五个。'),
    ...proof.cut.map(({h,best})=>page([36,...best.stars],'橙色给左边的 10。蓝色是上方还能连到最多星格的范围，只剩 '+best.stars.length+' 个，不足六个。',[best.area,h])),
    outline(areas[44][0],'左侧三种形状都不成立。右侧必须填 2，另一个单星格是 R7C8。')
  ]];
  if(start[61]===511)return [61,2,'配成两颗星','找与右侧标记旋转对应的单星格。',[
    outline(areas[44][0],'右侧的 2 需要两个单星格。R5C9 与 R7C8 旋转配对，彗星另一端 R6C9 配到 R6C8。')]];
  if(start[36]===511)return [36,1,'两个 10 分配余数','右侧星系已经用掉了哪个数字？',[
    page([36,44,61],'右边的两个单星格占用了 2。左侧标记只能填 1，边界留待补和。')]];
  const seven=next(small.stars);
  if(seven!=null)return [seven,7,'右侧旋转配对','从 R3C8 出发，在其余区域外寻找能容纳三颗星格的旋转中心。',[
    extent(4,north,'R3C8 在上方星系的最大范围之外，不能和 R1C5 同组。'),
    extent(25,small,'剩下 5、7、8 各至少占三个星格。只有把 R3C8 转到 '+name(small.opposite)+' 才能连到三个。蓝色是最大范围。'),
    page([25,51,59],'R6C7 必须留给 R3C8。和为 40 的四种边界中，占用 R6C7 的这一种需要排除，余下三种。',[proof.nines.find(h=>h.includes(51))]),
    page(small.stars,'这里只有一个单星格和两个三星格，正好是 7 的全部星格。5 和 8 各需要两个单星格。')
  ]];
}

function starMove(start,cells,weights,proof){
  const singles=cells.filter((_,j)=>weights[j]===1);
  const shapes=i=>proof.areas[i];
  const triples=cells.filter((_,j)=>weights[j]===3);
  const quota=page(singles,'数字 1～9 各占同样多的星，总数恰好 45。每个数字至少需要它除以 3 的余数那么多单星格。这些余数相加是 9，刚好用完所有单星格。');
  const tens=page([36,44],'两个和为 10 的标记相距八格，连起来至少九格，数字和必超过 10。两处都是单星格，只可能填 1、2、4、5、7、8。');
  const small=page([36,44,...triples],'至少为 5 的单星数字至少占三格，和已超 10。若填 4，还需一个三星格也填 4。两处标记到能填 4 的三星格至少走三步，中间至少两格相邻，合计至少 3，超过余下的 2。');
  const split=page([36,44,15],'同数星格不能拆到不同星系，所以左右两处分别用掉 1 和 2。和为 13 的单星格只剩 4，填 5 至少需三格，合计已达 15。');
  if(start[15]===511)return [15,4,'单星格配额','数出所有单星格，比较两处和为 10 的标记。',[quota,tens,small,split]];
  if(start[30]===511)return [30,3,'三星格的下限','检查和为 15 的三星格能否容纳另一个同数星格。',[
    page([30,15],'三星格至少填 3。4 的星格已归入和为 13 的星系。5 要占三格，已用满 15，三个同数格不能相邻，无法连通。7 及以上更会超出总和。'),
    page([30,...triples.filter(i=>!peers[30].has(i)&&i!==30)],'6 需要两个三星格。排除同行、同列、同宫后，最近也要走四步。至少三个连接格中相邻数字不同，和至少 4，超过 15－12＝3。只剩 3。')]];
  const area=shapes(6),thirteen=shapes(15)[0],fifteen=shapes(30)[0];
  if(start[6]===511)return [6,6,'旋转配对','从和为 28 的标记出发，比较旋转后可接上哪些三星格。',[
    page([6,15,30,36,44],'1～4 都已属于别的星系。8 要占四格，合计 32。9 需要三个互不相邻的 9，余下 1 只够加一格，三个 9 无法同时邻接它且互不同行同列。'),
    page([6,...singles],'5 要两个单星格和一个三星格，7 要一个单星格和两个三星格，6 则只需两个三星格。枚举标记的旋转伙伴，遇到彗星须把两端一起纳入。'),
    page([6,12,15,30],'同一行、列或宫中的无星格也互异，三格至少合计 6。按和的上下界筛选，15 和 13 的区域有 7 种不重叠配对，再与 28 的 8 种形状对照。可在上方切换查看。'),
    ...area.map((h,j)=>outline(h,'边界 '+(j+1)+'。高亮区域只有 R1C7、R2C4 两个三星格，没有单星格。')),
    page([6,12,30],'两格共六颗星。3 已用完，不能拆成两个 3，只能两格都填 6。')],inspectShapes(proof.pairs)];
  if(start[12]===511)return [12,6,'同数三星格','在两种边界里找出共同的三星格。',[
    ...area.map((h,j)=>outline(h,'边界 '+(j+1)+'。R1C7 的 6 还差三颗星，只有 R2C4 能补齐。'))]];
  if(start[32]===511)return [32,4,'补齐四颗星','和为 13 的星系还差几颗属于 4 的星？',[
    outline(fifteen,'和为 15 的区域占据这四格。不同总和不能共用格子。'),
    outline(thirteen,'与其他星系相容的 13 区域绕两行两列的交点旋转。R2C7 已贡献一颗星，只有 R4C6 能补齐另外三颗。')]];
  const grouped=groupedStar(start,proof);
  if(grouped)return grouped;
  const left=proof.north.stars,cell=left.find(i=>start[i]===511);
  if(cell==null)return;
  // R3C4 sees both R1C5 and R5C4, forcing equal digits there.
  // Only 8 uses two triples. The other singles seeing R1C3 cannot be 5.
  const five=left.filter(i=>i===2||singles.includes(i)&&!peers[2].has(i));
  const steps=[
    extent(4,proof.north,'只剩 5 和 8，分别占三格和四格。蓝色范围内七个星格全要用。旋转后 R1C5 对应 R7C1，R3C4 对应 R5C2，左边的 10 不能占这两格。'),
    page([2,4,21,39],'R1C3、R1C5 同行，必不同。R3C4 同时看到同宫的 R1C5 和同列的 R5C4，后二者必须相同。'),
    page([4,39,2],'5 只需一个三星格，8 需要两个。因此相同的两格填 8，另一个三星格 R1C3 填 5。')];
  if(singles.includes(cell))steps.push(page([2,19,29,21,55],'R3C2、R4C3 都能看到 R1C3 的 5，只能填 8。两个单星 8 已用完，R3C4、R7C2 填 5。'));
  return [cell,five.includes(cell)?5:8,'星格染色','从同一行的两个三星格出发，找一个能同时看到另两格的单星格。',steps];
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
  let changed=true;
  while(changed){
    changed=false;
    for(const pair of comets)for(const i of pair){
      const j=pair.find(x=>x!==i),after=m[i]&((m[j]<<1)|(m[j]>>1));
      if(after===m[i])continue;
      changed=true;
      why[i]=[...deps(pair),page([i,j],name(j)+' 可取 '+ds[m[j]].join('、')+'。彗星两端相差 1，'+name(i)+' 只剩 '+ds[after].join('、')+'。')];
      m[i]=after;
      offer(i,'彗星连续数','比较彗星两端，哪些候选能相差 1？',why[i]);
    }
    positions();
    if(offers.length)return best();
  }
  // Check each footprint locally, without selecting the solver's layout.
  for(const [key,total] of Object.entries(totals)){
    const options=areas[key],survive=[],rejected=[];
    for(const h of options){
      const empty=h.filter(i=>start[i]===511),filled=h.filter(i=>single(start[i]));
      const used=filled.reduce((n,i)=>n+ds[start[i]][0],0),need=total-used;
      const lo=empty.reduce((n,i)=>n+ds[m[i]][0],0),hi=empty.reduce((n,i)=>n+ds[m[i]].at(-1),0);
      const prefix='已填合计 '+used+'，余下 '+empty.length+' 格需合计 '+total+'－'+used+'＝'+need+'。';
      if(need<lo||need>hi){
        rejected.push(outline(h,prefix+(need<lo?'至少为 '+lo:'至多为 '+hi)+'，排除。'));continue;
      }
      const tuples=[],values=[];
      const match=(i,j)=>comets.some(pair=>pair.includes(i)&&pair.includes(j));
      function visit(k,left){
        if(k===empty.length){if(left===0)tuples.push(values.slice());return;}
        const i=empty[k];
        for(const d of ds[m[i]]){
          if(d>left)break;
          if(values.some((v,j)=>v===d&&peers[i].has(empty[j])||match(i,empty[j])&&Math.abs(v-d)!==1))continue;
          values.push(d);visit(k+1,left-d);values.pop();
        }
      }
      visit(0,need);
      if(!tuples.length){rejected.push(outline(h,prefix+'代入行列宫候选及彗星，没有可行组合。'));continue;}
      survive.push({h,empty,tuples,prefix});
    }
    if(!survive.length)continue;
    for(const i of survive[0].empty){
      const values=new Set(survive.flatMap(({tuples,empty})=>tuples.map(t=>t[empty.indexOf(i)])));
      if(values.size!==1||values.has(undefined))continue;
      const d=[...values][0],steps=[];
      if(rejected.length)steps.push(page([+key],'和为 '+total+' 的星系有 '+options.length+' 种候选边界。按当前数字排除 '+rejected.length+' 种，可切换「排除边界」核对。'));
      for(const {h,empty,tuples,prefix} of survive){
        steps.push(outline(h,'星系总和 '+total+'。'+prefix));
        if(empty.length>1)steps.push(...deps(empty));
        if(empty.length>1)steps.push(outline(h,(tuples.length<=5?'按 '+list(empty)+' 的顺序，可填 '+tuples.map(t=>t.join('')).join('、'):'共有 '+tuples.length+' 种配数')+'。'+name(i)+' 都是 '+d+'。'));
      }
      offers.push([i,d,'旋转星系补和','先扣除和为 '+total+' 的星系内已填数字，再对照可行边界。',steps,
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
  if(cached?.signature!==signature)cached={signature,proof:grouping(galaxyCandidates,cells,cells.filter((_,k)=>weights[k]===3),comets)};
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
