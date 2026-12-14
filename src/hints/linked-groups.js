// Joint support for a connected component of visible dots and sum cages.
// A budget cutoff discards the whole unfinished component, never a candidate.
export function linkedGroups(rules,houses,lists,budget=60000){
  const byCell=new Map(),groups=[];
  for(const rule of rules){
    if(!['kropki','killer'].includes(rule.type)||!rule.cells.every(i=>lists[i]?.length))continue;
    for(const i of rule.cells){
      if(!byCell.has(i))byCell.set(i,[]);
      byCell.get(i).push(rule);
    }
  }
  const seen=new Set();
  for(const start of byCell.keys()){
    if(seen.has(start))continue;
    const cells=[start],links=new Set();
    seen.add(start);
    for(const i of cells)for(const rule of byCell.get(i)){
      links.add(rule);
      for(const j of rule.cells)if(!seen.has(j)){cells.push(j);seen.add(j);}
    }
    if(cells.length>12||links.size<2||links.size>30)continue;
    const peers=cells.map((i,k)=>cells.slice(0,k).filter(j=>
      houses.some(h=>h.cells.includes(i)&&h.cells.includes(j))));
    const path=new Map(),support=new Map(cells.map(i=>[i,new Set()]));
    let count=0;
    function compatible(rule){
      const [a,b]=rule.cells.map(i=>path.get(i));
      if(rule.type==='kropki')return !a||!b||(rule.dot==='white'
        ?Math.abs(a-b)===1:Math.max(a,b)===2*Math.min(a,b));
      const used=rule.cells.filter(i=>path.has(i)).map(i=>path.get(i));
      if(rule.unique&&new Set(used).size!==used.length)return false;
      const left=rule.cells.length-used.length;
      const delta=rule.sum-used.reduce((s,d)=>s+d,0);
      return delta>=left&&delta<=9*left;
    }
    function visit(k){
      if(k===cells.length){
        count++;
        for(const [i,d] of path)support.get(i).add(d);
        return true;
      }
      const i=cells[k];
      for(const d of lists[i]){
        if(--budget<0)return false;
        if(peers[k].some(j=>path.get(j)===d))continue;
        path.set(i,d);
        if(byCell.get(i).every(compatible)&&!visit(k+1))return false;
        path.delete(i);
      }
      return true;
    }
    if(!visit(0))break;
    if(count)groups.push({cells,support,count,cages:[...links].filter(r=>r.type==='killer').map(r=>r.sum)});
  }
  return groups;
}
