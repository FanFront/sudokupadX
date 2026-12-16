import {visibleRedPairs} from './map-zipline.js';
// Enumerate increasing subsequences of 0..9, in bulb-to-tip order.
function staircase(n,test,seq=[]){
  if(seq.length===n)return test(seq)?seq:null;
  for(let d=(seq.at(-1)??-1)+1;d<=10-n+seq.length;d++){
    const hit=staircase(n,test,[...seq,d]);
    if(hit)return hit;
  }
}
const passage=[431,531,482,433,430,481,532,432];
const stairs=[1431,1433,1434,1435,1436,1437,1438];
export function finaleHint(p,g,rules){
  const lit=i=>g.visible[i]===true;
  const read=i=>lit(i)?p.cells[i].given??g.cells[i].value:null;
  function place(cell,d,reason,sources=[],method='map_secret'){
    if(!lit(cell)||read(cell)!=null)return;
    return {cell,method,reason,sources,level:4,before:[],removed:[],remaining:[d],placement:true,adventure:true};
  }
  if(read(478)!=null&&[...passage,479,484,151,201,206,156].every(lit)){
    const seq=staircase(8,v=>{
      const ring=[0,5,1,6,2,7];
      return v[5]===2*v[2]&&ring.every((k,j)=>Math.abs(v[k]-v[ring[(j+1)%6]])>=5);
    });
    const route=[...passage,479,484],ds=[...seq,seq[4],seq[3]];
    if(route.every((i,k)=>read(i)==null||Number(read(i))===ds[k]))
      for(const [k,i] of route.entries()){
        const h=place(i,ds[k],k<8?'密道八个交点沿温度计严格递增。从 0 到 9 选八个数，要求第六个是第三个的两倍，且绿色环上相邻数之差至少为 5。只剩 '+seq.join('、')+'，这里是第 '+(k+1)+' 个。':
          '这支箭只有一个可填位置，照抄箭头圆圈的数。',k<8?[478]:[k===8?430:433]);
        if(h)return h;
      }
  }
  if(read(1149)==8&&visibleRedPairs(p,g).some(([a,b])=>a===889&&b===1389)&&[351,206,201,889,890,891,1389,1390,1391].every(lit)&&read(1390)==null){
    for(const i of [890,889,891]){
      const h=place(i,i===890?8:4,i===890?
        '红线中心是 8。黑点两端成倍，差最多为 4。它们的红线对位若都填数，差也最多为 4，违反绿色耳语线。中间对位留空，这边独自凑满 8。':
        '黑点连到 8，另一边只能填它的一半。',i===890?[1149]:[890]);
      if(h)return h;
    }
  }
  if(read(1438)==8&&[...stairs,1432,151,206,351].every(lit)){
    const ds=staircase(7,v=>v[6]===8&&v[4]===2*v[3]);
    for(const [k,i] of [...stairs,1432].entries()){
      const h=place(i,ds[k]??ds[0],k===7?'黑点的另一端是 0，它的两倍仍是 0。':
        '从下侧温度计读向 8。第四个数至少为 3，它的两倍后面还要留两格，因此至多为 3。两侧依次补齐，得到 '+ds.join('、')+'。',[1438]);
      if(h)return h;
    }
  }
  const coins=rules.find(r=>r.type==='map_coins')?.cells;
  if(coins?.length===45&&coins.every(i=>Number(read(i))>0)){
    for(let d=1;d<=9;d++){
      const sources=coins.filter(i=>Number(read(i))===d);
      if(sources.length!==d)continue;
      const h=place(1939+d,d,'地图上标着 '+d+' 的硬币正好有 '+d+' 枚，可以登记到收藏栏。',sources,'map_coins');
      if(h)return h;
    }
  }
  if([206,156,256,17,23,178].every(lit)){
    const h=place(17,'W','标题的黑点把 U 翻倍。英文 double U 读作 W。',[],'map_title')||
      place(23,8,'沿标题的箭头读出 A、T、E。英文 ate 与 eight 同音，所以填 8。',[],'map_title');
    if(h)return h;
    for(const [k,i] of [116,117,118,169,170,171].entries()){
      const a=place(i,'RIAPSE'[k],'蓝线必须回文。从 DESPAIR 的末尾反向读，第 '+(k+1)+' 个字母是 '+'RIAPSE'[k]+'。',[178-k],'map_title');
      if(a)return a;
    }
  }
}
