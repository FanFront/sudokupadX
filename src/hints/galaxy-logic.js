// Keep star membership separate from the footprint of a summed galaxy.
// The generated geometries contain no digits. Unlabelled groups contain
// star cells only and must never be rendered as a complete boundary.
import {galaxyLayouts} from './galaxyLayouts.js';
import {galaxyBreakdown} from './galaxyBreakdown.js';
import {galaxyCandidates} from './galaxyCandidates.js';

// Each total must also pass the lower bound from distinct unstarred
// digits within a row, column or box. Preserve all surviving layouts.
const layouts=galaxyLayouts.filter(layout=>galaxyCandidates.every(options=>
  options.some(h=>layout.some(g=>g.join()===h.join()))));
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
const shapes=i=>[...new Map(layouts.map(layout=>{
  const h=layout.find(g=>g.includes(i));
  return [h.join(','),h];
})).values()];
const outline=(h,text)=>page(h,text,[h]);

function inspectShapes(){
  const [fifteen,thirteen,twentyEight]=galaxyCandidates;
  const pairs=fifteen.flatMap(a=>thirteen.filter(b=>!a.some(i=>b.includes(i))).map(b=>[a,b]));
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

function membership(anchor,singles,triples){
  const index=anchor===44?3:5;
  const local=galaxyCandidates[index],final=shapes(anchor);
  const stats=galaxyBreakdown[anchor===44?0:1];
  const steps=local.flatMap((h,k)=>{
    const ok=final.some(g=>g.join()===h.join());
    const {total,blocked,isolated,areas}=stats[k];
    const intro='形状 '+(k+1)+' 可与其他标记拼成 '+total+' 种组合。'+blocked+' 种被隔开的星格无法凑齐星数。';
    const result=ok?'其余组合中有能完成对称分组的，保留。':
      blocked===total?'全部排除。':'其余 '+(total-blocked)+' 种也无法把剩余星格分成互不重叠的对称连通区域。';
    const pages=[outline(h,intro+result)];
    if(isolated){
      const low=isolated.filter(i=>singles.includes(i)).length;
      const other=areas[5].filter(i=>triples.includes(i)).length===3?7:9;
      pages.push(page(isolated,'排除示例。彩色区域已占用，隔出的星格只有 '+low+' 个单星格、'+(isolated.length-low)+' 个三星格。待分配的 5、8、'+other+' 各需一整组星，没有组合能刚好填满。',areas));
    }
    return pages;
  });
  return {region:[anchor],label:'检查局部形状',steps,conclusion:'共 '+local.length+' 种局部形状，能配合其余分组的有 '+final.length+' 种。'};
}

function starMove(start,cells,weights){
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
  const area=shapes(6),thirteen=shapes(15)[0],fifteen=shapes(30)[0];
  if(start[6]===511)return [6,6,'旋转配对','从和为 28 的标记出发，比较旋转后可接上哪些三星格。',[
    page([6,15,30,36,44],'1～4 都已属于别的星系。8 要占四格，合计 32。9 需要三个互不相邻的 9，余下 1 只够加一格，三个 9 无法同时邻接它且互不同行同列。'),
    page([6,...singles],'5 要两个单星格和一个三星格，7 要一个单星格和两个三星格，6 则只需两个三星格。枚举标记的旋转伙伴，遇到彗星须把两端一起纳入。'),
    page([6,12,15,30],'同一行、列或宫中的无星格也互异，三格至少合计 6。按和的上下界筛选，15 和 13 的区域有 7 种不重叠配对，再与 28 的 8 种形状对照。可在上方切换查看。'),
    ...area.map((h,j)=>outline(h,'边界 '+(j+1)+'。高亮区域只有 R1C7、R2C4 两个三星格，没有单星格。')),
    page([6,12,30],'两格共六颗星。3 已用完，不能拆成两个 3，只能两格都填 6。')],inspectShapes()];
  if(start[12]===511)return [12,6,'同数三星格','在两种边界里找出共同的三星格。',[
    ...area.map((h,j)=>outline(h,'边界 '+(j+1)+'。R1C7 的 6 还差三颗星，只有 R2C4 能补齐。'))]];
  if(start[32]===511)return [32,4,'补齐四颗星','和为 13 的星系还差几颗属于 4 的星？',[
    outline(fifteen,'和为 15 的区域占据这四格。不同总和不能共用格子。'),
    outline(thirteen,'与其他星系相容的 13 区域绕两行两列的交点旋转。R2C7 已贡献一颗星，只有 R4C6 能补齐另外三颗。')]];
  // Project only the stars shared by every geometry, not any one solution.
  const anchors=[44,36,59,25];
  for(const anchor of anchors){
    const options=shapes(anchor),stars=options[0].filter(i=>cells.includes(i));
    if(!options.every(h=>h.filter(i=>cells.includes(i)).join()===stars.join()))return;
    const cell=stars.find(i=>start[i]===511);
    if(cell==null)continue;
    const low=stars.filter(i=>singles.includes(i)).length,high=stars.length-low;
    const masks=ds.filter(nums=>nums.length&&nums.every(d=>![3,4,6].includes(d))&&
      nums.reduce((n,d)=>n+d%3,0)===low&&nums.reduce((n,d)=>n+Math.floor(d/3),0)===high);
    const steps=[];
    if(anchor===44)steps.push(outline(options[0],'右边的 10 必须包含彗星两端。与其他区域相容的形状旋转后把 R5C9 配到 R7C8，把 R6C9 配到 R6C8。'));
    if(anchor===36)steps.push(page([44,61,36],'右侧两个单星格已占用 2。左侧和为 10 的标记只能用 1，边界还不必确定。'));
    if(anchor===59)steps.push(page(stars,'和为 40 的边界仍有 '+options.length+' 种。只比较其中的星格，暂时保留所有边界。可切换「比较边界」逐个核对。'));
    if(anchor===25)steps.push(page(stars,'比较剩余连通分组，三颗高亮星格始终归在一起。这里只标星格，不画未确定的边界。'));
    const allowed=masks.filter(nums=>nums.every(d=>!cells.some(j=>!stars.includes(j)&&start[j]===bit(d))));
    if(allowed.length!==1||allowed[0].length!==1)return;
    const digit=allowed[0][0];
    steps.push(page(stars,list(stars)+' 共 '+low+' 个单星格、'+high+' 个三星格。扣除其他星系已用的数字，只有 '+digit+' 能独占这组星。'));
    const checks=anchor===59?[{region:stars,label:'比较边界',steps:options.map((h,k)=>outline(h,'第 '+(k+1)+' 种。星格仍是 '+list(stars)+'，变化的只有无星格。')),conclusion:'先确定星格，边界留待数字进一步限制。'}]:[];
    if(cell===stars[0]&&(anchor===44||anchor===59))checks.push(membership(anchor,singles,triples));
    return [cell,digit,'按星数分组','比较不同边界中始终在一起的星格。',steps,checks];
  }
  const left=[2,4,19,21,29,39,55],cell=left.find(i=>start[i]===511);
  if(cell==null)return;
  const five=[2,21,55];
  const steps=[
    page(left,'只剩 5 和 8。它们各占两个单星格，5 还需一个三星格，8 还需两个。'),
    page([2,4,21,39],'R1C3、R1C5 同行，必不同。R3C4 同时看到同宫的 R1C5 和同列的 R5C4，后二者必须相同。'),
    page([4,39,2],'两个相同的三星格只能填 8，另一个三星格 R1C3 填 5。')];
  if(singles.includes(cell))steps.push(page([2,19,29,21,55],'R3C2、R4C3 都能看到 R1C3 的 5，只能填 8。两个单星 8 已用完，R3C4、R7C2 填 5。'));
  return [cell,five.includes(cell)?5:8,'星格染色','从同一行的两个三星格出发，找一个能同时看到另两格的单星格。',steps];
}

function localMove(start,comets,totals){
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
    const options=shapes(+key),survive=[],rejected=[];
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

export function galaxyHint(start,board,rules,totals,focus){
  const {cells,weights}=rules.find(r=>r.type==='star_count');
  const comets=rules.filter(r=>r.type==='kropki').map(r=>r.cells);
  const pending=cells.some(i=>start[i]===511);
  const move=pending?(localMove(start,comets,{})??starMove(start,cells,weights)):localMove(start,comets,totals);
  if(!move)return;
  const [cell,digit,label,guidePrompt,steps,checks=[]]=move;
  if(focus>=0&&focus!==cell||board[cell]!==bit(digit))return;
  const conclusion=name(cell)+' 填 '+digit+'。';
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt,sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:steps.at(-1).text+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...checks]}};
}
