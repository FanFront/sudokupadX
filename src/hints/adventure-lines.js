// A missile occupies the tip itself. A diagonal may reflect from a single
// face, never through a blocked corner or backwards from a head-on hit.
export function missilePath(tip,dr,dc,walls){
  const blocked=(r,c)=>r<0||r>=9||c<0||c>=9||walls.includes(r*9+c);
  const path=[];
  let r=Math.floor(tip/9),c=tip%9;
  while(path.length<9&&!blocked(r,c)&&!path.includes(r*9+c)){
    path.push(r*9+c);
    const rowHit=blocked(r+dr,c),colHit=blocked(r,c+dc);
    if(rowHit&&colHit||!dr&&colHit||!dc&&rowHit)break;
    if(rowHit)dr=-dr;
    if(colHit)dc=-dc;
    r+=dr;c+=dc;
  }
  return path;
}

const bit=d=>1<<(d-1);
const digits=Array.from({length:512},(_,m)=>
  Array.from({length:9},(_,i)=>i+1).filter(d=>m&bit(d)));

// All assignments must be bijections to the requested digit set. A suffix
// depends only on unused digits. Collect support on successful edges only.
function match(domains,set){
  if(domains.some(m=>!(m&set)))return null;
  if(domains.every(m=>(m&set)===set))return domains.map(()=>set);
  const memo=new Int8Array(512),keep=domains.map(()=>0);
  function visit(rest,k){
    if(!rest)return true;
    if(memo[rest])return memo[rest]>0;
    let possible=rest&domains[k];
    while(possible){
      const b=possible&-possible;
      if(visit(rest^b,k+1)){keep[k]|=b;memo[rest]=1;}
      possible^=b;
    }
    // keep[k] also contains other prefixes' results.
    if(!memo[rest])memo[rest]=-1;
    return memo[rest]>0;
  }
  return visit(set,0)?keep:null;
}

function missile(masks){
  const keep=masks.map(()=>0);
  for(const length of digits[masks[0]]){
    if(length>=masks.length)continue;
    const prefix=masks.slice(1,length+1);
    for(let low=1;low+length<=10;low++){
      const support=match(prefix,((1<<length)-1)<<(low-1));
      if(!support)continue;
      keep[0]|=bit(length);
      for(let i=1;i<masks.length;i++)keep[i]|=i<=length?support[i-1]:masks[i];
    }
  }
  return keep[0]?keep:null;
}

// Every cell of Hot Cuisine has value digit+1. With two shaft cells
// (a+1)+(b+1)=head+1, hence head=a+b+1.
function hotArrow([head,a,b]){
  const keep=[0,0,0];
  for(const x of digits[a])for(const y of digits[b]){
    const z=x+y+1;
    if(z<=9&&(head&bit(z))){
      keep[0]|=bit(z);keep[1]|=bit(x);keep[2]|=bit(y);
    }
  }
  return keep[0]?keep:null;
}

const totals=digits.map(list=>list.reduce((s,d)=>s+d,0));
function sandwichPatterns(sum,hot){
  const result=[];
  for(let inside=0;inside<512;inside++){
    const n=digits[inside].length;
    if(n>7||hot&&(inside&257)||totals[inside]+(hot?n:0)!==sum)continue;
    for(let a=0;a+n+1<9;a++){
      const b=a+n+1;
      result.push(Array.from({length:9},(_,k)=>{
        if(a<k&&k<b)return inside;
        if(!hot)return 511^inside;
        return k===a||k===b?257:511^(257|inside);
      }));
    }
  }
  return result;
}
function sandwich(masks,patterns){
  const keep=masks.map(()=>0);
  for(const pattern of patterns){
    if(pattern.some((m,i)=>!(m&masks[i])))continue;
    const support=match(masks.map((m,i)=>m&pattern[i]),511);
    if(!support)continue;
    for(let i=0;i<9;i++)keep[i]|=support[i];
    if(keep.every((m,i)=>m===masks[i]))break;
  }
  return keep[0]?keep:null;
}

const coord=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
export function adventureLine(rule){
  const {type,cells,sum}=rule;
  let filter,reason;
  if(type==='missile'){
    filter=missile;
    reason='从箭尖 '+coord(cells[1])+' 起，按圆圈 '+coord(cells[0])+' 的数字计格。反弹后不能穿角，沿途数字必须互不重复且连续';
  }else if(type==='hot_arrow'){
    filter=hotArrow;
    reason='三格都加 1 后再求和，墙格 '+coord(cells[0])+'＝'+coord(cells[1])+'＋'+coord(cells[2])+'＋1';
  }else if(type==='hot_sandwich'||type==='recipe_sum'){
    const hot=type==='hot_sandwich',patterns=sandwichPatterns(sum,hot);
    filter=masks=>sandwich(masks,patterns);
    if(!hot)reason='配料尚未确定。枚举两个端点之间所有连续位置，内部数字之和必须为 '+sum;
    else if(sum===0)reason='高温格的数值都大于零，线索为 0，所以 1 和 9 必须相邻';
    else if(sum===42)reason='2 至 8 各加 1 后的总和恰好是 42。七个数字都要夹在 1 和 9 之间，所以 1 和 9 必须占据两端';
    else reason='1 和 9 之间每格按数字加 1 计入，总和必须为 '+sum;
  }else return null;
  let previous,result;
  return {type,cells,reason,allowed(board){
    if(!previous||cells.some((i,j)=>previous[j]!==board[i])){
      previous=cells.map(i=>board[i]);
      result=filter(previous);
    }
    return result;
  }};
}
