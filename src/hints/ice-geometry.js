// Build the route candidates from ice runs, without importing the offline
// route table. The opening proves these runs before the first digit is placed.
import {ice,endpointProof} from './iceEndpoints.js';

const box=i=>Math.floor(i/27)*3+Math.floor(i%9/3);
const dry=ice.flatMap((v,i)=>v?[]:[i]);
// Interior dry cells of each run have both edges fixed. End cells
// can still choose their other connection.
const runs=[[18,27,29],[10,37,36,45,54,72,73,74,75],[39,38,47,56,65,66],[71,80,79,70]];

function connections(){
  const grid=ice.map(()=>[]);
  for(const i of dry)for(const d of [-9,9,-1,1]){
    let j=i+d;
    while(ice[j])j+=d;
    if(j<0||j>=81||Math.abs(d)===1&&Math.floor(i/9)!==Math.floor(j/9))continue;
    grid[i].push(j);
  }
  for(const chain of runs)for(let k=1;k<chain.length-1;k++){
    const i=chain[k];
    for(const j of grid[i])if(j!==chain[k-1]&&j!==chain[k+1])
      grid[j]=grid[j].filter(v=>v!==i);
    grid[i]=grid[i].filter(j=>j===chain[k-1]||j===chain[k+1]);
  }
  return grid;
}

// A segment or box may count an ice crossing twice. Match the largest
// visit counts to the smallest digits for the lower bound, and vice versa.
function bounds(cells,count){
  const visits=new Map();
  let low=0,high=0;
  for(const i of cells){
    visits.set(i,(visits.get(i)||0)+1);
    low-=ice[i];
    high-=ice[i];
  }
  let digit=1;
  for(const weight of [...visits.values()].sort((a,b)=>b-a)){
    low+=digit*weight;
    high+=(10-digit)*weight;
    digit++;
  }
  return [Math.ceil(low/count),Math.floor(high/count)];
}

// Only apply column bounds after the player has established the total.
// Return the failing segments as a witness for the guide.
export function overfullColumn({segments,total}){
  for(let c=0;c<9;c++){
    const groups=segments.filter(s=>s.every(i=>i%9===c));
    if(groups.length<2)continue;
    const cells=groups.flat();
    if(new Set(cells).size!==cells.length)continue;
    const target=groups.length*total+cells.reduce((sum,i)=>sum+ice[i],0);
    const maximum=cells.length*(19-cells.length)/2;
    if(target>maximum)return {c,groups,cells,target,maximum};
  }
}

function buildIceRoutes(){
  const pair=endpointProof()?.pair;
  if(!pair)return [];
  const [start,end]=pair,grid=connections(),routes=[];
  const seen=new Uint8Array(81),path=[],segments=[[start]];
  const remaining=grid.map(a=>a.length);
  function record(low,high){
    for(let b=0;b<9;b++){
      const groups=segments.filter(s=>box(s[0])===b);
      const [lo,hi]=bounds(groups.flat(),groups.length);
      low=Math.max(low,lo);
      high=Math.min(high,hi);
      if(low>high)return;
    }
    const marks=[];
    function place(row,cols,boxes,chosen){
      if(row===9){
        marks.push(path.filter(i=>chosen.includes(i)));
        return;
      }
      if(pair.some(i=>Math.floor(i/9)===row))return place(row+1,cols,boxes,chosen);
      for(const i of path){
        const c=1<<(i%9),b=1<<box(i);
        if(Math.floor(i/9)===row&&!(cols&c)&&!(boxes&b))place(row+1,cols|c,boxes|b,[...chosen,i]);
      }
    }
    place(0,1<<(start%9)|1<<(end%9),1<<box(start)|1<<box(end),pair);
    if(marks.length)for(let total=low;total<=high;total++)
      routes.push({segments:segments.map(s=>s.slice()),total,marks});
  }
  function visit(i,low,high){
    path.push(i);
    seen[i]=1;
    // Once we leave i, each unused non-endpoint still needs two edges.
    // A neighbour with only one other exit must be visited immediately.
    let forced=-1;
    for(const j of grid[i]){
      remaining[j]--;
      if(!seen[j]&&remaining[j]<(j===end?1:2))forced=forced===-1?j:-2;
    }
    for(const j of grid[i]){
      if(seen[j]||forced!==-1&&forced!==j||j===end&&path.length!==dry.length-1)continue;
      const d=Math.sign(j-i)*(Math.abs(j-i)<9?1:9);
      const last=segments.at(-1),size=last.length,n=segments.length;
      let lo=low,hi=high;
      for(let v=i+d;;v+=d){
        if(box(v)!==box(v-d)){
          const [a,b]=bounds(segments.at(-1),1);
          lo=Math.max(a,lo);
          hi=Math.min(b,hi);
          if(lo>hi)break;
          segments.push([]);
        }
        segments.at(-1).push(v);
        if(v===j)break;
      }
      if(lo<=hi){
        if(j===end){
          const [a,b]=bounds(segments.at(-1),1);
          path.push(j);
          record(Math.max(a,lo),Math.min(b,hi));
          path.pop();
        }else visit(j,lo,hi);
      }
      segments.length=n;
      last.length=size;
    }
    for(const j of grid[i])remaining[j]++;
    path.pop();
    seen[i]=0;
  }
  // The endpoint segment takes one of two five-cell turns. The
  // two disjoint pairs in column 3 must fit in four distinct digits.
  const low=Math.min(...[61,69].map(i=>bounds([71,80,79,70,i],1)[0]));
  const high=bounds([38,47,56,65],2)[1];
  visit(start,low,high);
  return routes;
}

let cached;
export function iceRoutes(){
  return cached??=buildIceRoutes();
}
