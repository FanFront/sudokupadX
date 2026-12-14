// Little Killer permits repeats, except between actual all-different peers.
// Exhaust the local sum or discard the entire partial support table.
export function diagonalSupport(cells,lists,sum,houses,budget=15000){
  if(!cells.length||cells.length>9||lists.some(ds=>!ds?.length))return null;
  const prior=cells.map((i,k)=>cells.slice(0,k).flatMap((j,p)=>
    houses.some(h=>h.cells.includes(i)&&h.cells.includes(j))?[p]:[]));
  if(!prior.some(peers=>peers.length))return null;
  const low=[...lists.map(ds=>Math.min(...ds)),0];
  const high=[...lists.map(ds=>Math.max(...ds)),0];
  for(let i=lists.length-1;i>=0;i--){
    low[i]+=low[i+1];high[i]+=high[i+1];
  }
  const found=cells.map(()=>new Set()),path=[];
  function visit(k,left){
    if(--budget<0)return false;
    if(left<low[k]||left>high[k])return true;
    if(k===cells.length){
      path.forEach((d,i)=>found[i].add(d));
      return true;
    }
    for(const d of lists[k]){
      if(prior[k].some(p=>path[p]===d))continue;
      path[k]=d;
      if(!visit(k+1,left-d))return false;
    }
    return true;
  }
  return visit(0,sum)&&found[0].size?found:null;
}
