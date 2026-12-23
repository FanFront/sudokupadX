// Integer units preserve exact half/eighth shares and all possible segment
// boundaries. A segment may finish only at ten, never by splitting a cell.
export function tenSupport(cells,divisors,board){
  const goal=80,seen=new Int8Array(goal*cells.length),keep=new Uint16Array(cells.length);
  function walk(k,total){
    if(k===cells.length)return total===0;
    const key=k*goal+total;
    if(seen[key])return seen[key]===1;
    let ok=false;
    for(let d=1;d<=9;d++){
      const b=1<<(d-1);
      if(!(board[cells[k]]&b))continue;
      const sum=total+8*d/divisors[k];
      if(sum<=goal&&walk(k+1,sum===goal?0:sum)){
        keep[k]|=b;ok=true;
      }
    }
    seen[key]=ok?1:-1;
    return ok;
  }
  return walk(0,0)?keep:null;
}

const indices=Array.from({length:81},(_,i)=>i);
const row=i=>Math.floor(i/9),col=i=>i%9;
const near=indices.map(i=>indices.filter(j=>j!==i&&
  Math.abs(row(i)-row(j))<=1&&Math.abs(col(i)-col(j))<=1));
const orth=near.map((list,i)=>list.filter(j=>row(i)===row(j)||col(i)===col(j)));
// The five-digit capacity proof assumes standard boxes, not a jigsaw.
export function standardBoxes(houses){
  return indices.filter(i=>row(i)%3===0&&col(i)%3===0).every(i=>
    houses.some(h=>h.cells.length===9&&[0,1,2,9,10,11,18,19,20].every(d=>h.cells.includes(i+d))));
}
const units=indices.map(i=>[row(i),9+col(i),18+Math.floor(row(i)/3)*3+Math.floor(col(i)/3)]);

// Generate paths from the visible constraints only. A diagonal contact
// is legal solely at a turn (two moves apart). Any interrupted enumeration
// is discarded in full. The caller must never infer from a partial union.
export function snakePaths(rule,board,budget=500000){
  const [head,tail,...required]=rule.cells;
  const allowed=rule.kind==='odd'?341:496;
  const blocked=new Set(rule.blocked);
  const possible=indices.map(i=>!blocked.has(i)&&!!(board[i]&allowed));
  const used=new Uint8Array(81),counts=new Uint8Array(27),path=[],paths=[];
  const requiredSet=new Set(required);
  const reserved=new Set([head,tail,...required,...indices.filter(i=>!(board[i]&~allowed))]);
  for(const i of reserved)for(const u of units[i])counts[u]++;
  if(counts.some(n=>n>5))return [];
  const mandatory=new Set([tail,...required]);
  function visit(i,left){
    if(--budget<0||paths.length>=10000)return false;
    if(!possible[i]||used[i]||(!reserved.has(i)&&units[i].some(u=>counts[u]>=5)))return true;
    for(const j of near[i])if(used[j]&&used[j]<path.length-1)return true;
    if(i===tail){
      if(!left)paths.push([...path,i]);
      return true;
    }
    // An unvisited mandatory neighbour must be the next move. A
    // diagonal neighbour of the previous cell must be reachable next.
    const previous=path.at(-1);
    if(previous!=null&&near[previous].some(j=>j!==i&&!used[j]&&mandatory.has(j)&&!orth[i].includes(j)))return true;
    const next=orth[i].filter(j=>mandatory.has(j)&&!used[j]);
    if(next.length>1)return true;
    path.push(i);used[i]=path.length;
    if(!reserved.has(i))for(const u of units[i])counts[u]++;
    if(requiredSet.has(i))left--;
    for(const j of next.length?next:orth[i])if(!used[j]&&!visit(j,left))return false;
    if(!reserved.has(i))for(const u of units[i])counts[u]--;
    path.pop();used[i]=0;
    return true;
  }
  return visit(head,required.length)?paths:undefined;
}

const snakeCache=new Map();

// All templates must obey the current candidate domains. A self-indexing
// book is required on the snake, but an ordinary book may also be visited.
export function snakeFilter(rule,board){
  const key=rule.kind+':'+rule.cells.join(',')+'|'+rule.blocked.join(',')+'|'+rule.books.join(',');
  const cached=snakeCache.get(key);
  if(cached){
    let narrower=true;
    for(let i=0;i<81;i++){
      if(board[i]&~cached.baseBoard[i]){narrower=false;break;}
    }
    if(narrower)return cached.filter;
  }
  const paths=snakePaths(rule,board);
  if(!paths)return null;
  const allowed=rule.kind==='odd'?341:496;
  // Index membership in 32-path blocks. A hypothetical placement can
  // invalidate thousands of paths before checking the per-house counts.
  const blocks=Math.ceil(paths.length/32);
  const inside=indices.map(()=>new Uint32Array(blocks));
  const templates=paths.map((path,k)=>{
    for(const i of path)inside[i][k>>>5]|=1<<(k&31);
    const off=rule.books.filter(i=>!path.includes(i));
    const capacity=new Uint8Array(27);
    for(const i of path)for(const u of units[i])capacity[u]++;
    return {path,off,capacity};
  });
  const filter=(current,summary)=>{
    const forced=indices.filter(i=>!(current[i]&~allowed));
    const on=new Uint16Array(81),outside=new Uint16Array(81);
    let count=0;
    const possible=new Uint32Array(blocks).fill(0xffffffff);
    for(const i of indices)if(!(current[i]&allowed))
      for(let b=0;b<blocks;b++)possible[b]&=~inside[i][b];
    for(const i of rule.books)if(current[i]===(1<<col(i)))
      for(let b=0;b<blocks;b++)possible[b]&=inside[i][b];
    const used=new Uint8Array(27);
    for(let b=0;b<blocks;b++)outer:for(let bits=possible[b];bits;bits&=bits-1){
      const flag=bits&-bits,k=b*32+31-Math.clz32(flag);
      if(k>=templates.length)break;
      const {path,off,capacity}=templates[k];
      used.set(capacity);
      for(const i of forced)if(!(inside[i][b]&flag)){
        for(const u of units[i])if(++used[u]>5)continue outer;
      }
      count++;
      for(const i of path)on[i]++;
      for(const i of off)outside[i]++;
    }
    if(!count)return null;
    if(summary){
      summary.count=count;
      summary.required=indices.filter(i=>on[i]===count);
      summary.excluded=indices.filter(i=>on[i]===0);
    }
    const keep=current.slice();
    for(const i of indices){
      if(on[i]===count)keep[i]&=allowed;
      if(outside[i]===count)keep[i]&=~(1<<col(i));
      if(!keep[i])return null;
    }
    return keep;
  };
  if(snakeCache.size>=8&&!snakeCache.has(key)){
    snakeCache.delete(snakeCache.keys().next().value);
  }
  snakeCache.set(key,{baseBoard:board.slice(),filter});
  return filter;
}
