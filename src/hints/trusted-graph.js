// Candidate-level logic for typed adventure houses, including overlapping
// and non-9x9 grids. All edges are from actual all-different houses or cells;
// fogged notes never create a node or a strong link.
export function trustedGraphHint(progress,layout,state,cols,focus=-1){
  const {houses,domains}=layout,{values,candidates}=state;
  const visible=i=>progress.visible?.[i]!==false;
  const nodes=[],byCell=new Map(),weak=[],strong=[];
  const link=(graph,a,b)=>{if(a===b)return;graph[a].add(b);graph[b].add(a);};
  const pair=(list,graph)=>{for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)link(graph,list[i],list[j]);};
  for(let i=0;i<candidates.length;i++){
    if(!visible(i)||values[i]||!domains[i]||!candidates[i]?.length)continue;
    const map=new Map();
    for(const digit of candidates[i]){
      const id=nodes.length;nodes.push({cell:i,digit});weak.push(new Set());strong.push(new Set());map.set(digit,id);
    }
    byCell.set(i,map);
    const ids=[...map.values()];pair(ids,weak);
    if(ids.length===2)link(strong,...ids);
  }
  // Limit work on very large revealed maps; do not invent an inference.
  if(nodes.length>10000)return null;
  for(const house of houses){
    for(let d=1;d<=9;d++){
      const ids=house.cells.map(i=>byCell.get(i)?.get(d)).filter(i=>i!==undefined);
      pair(ids,weak);
      if(house.n>=d&&house.cells.length===house.n&&ids.length===2&&
         !house.cells.some(i=>values[i]===d||(!visible(i)&&
           (!candidates[i]||candidates[i].includes(d))))){
        link(strong,...ids);
      }
    }
  }
  const marks=i=>{
    const c=progress.cells[i];
    return (c?.center?.length?c.center:c?.corner||[]).map(Number);
  };
  const targets=nodes.map((node,id)=>({...node,id})).filter(({cell,digit})=>
    candidates[cell].length>1&&marks(cell).includes(digit));
  targets.sort((a,b)=>Number(b.cell===focus)-Number(a.cell===focus)||a.cell-b.cell||a.digit-b.digit);
  const make=(target,method,ids,reason,proof)=>{
    const {cell,digit}=nodes[target];
    const before=candidates[cell],remaining=before.filter(d=>d!==digit);
    return {method,cell,removed:[digit],remaining,before:[...before],
      sources:[...new Set(ids.map(id=>nodes[id].cell).filter(i=>i!==cell))],
      reason,level:4,adventure:true,assumptionBased:true,placement:remaining.length===1,
      ...(proof?{proof}:{})};
  };
  // A coloured strong-link component alternates truth. Same-colour weak
  // conflict invalidates that colour; a target seeing both colours is false.
  const colour=new Int8Array(nodes.length).fill(-1);
  for(let root=0;root<nodes.length;root++){
    if(colour[root]>=0||!strong[root].size)continue;
    const component=[root];colour[root]=0;let invalid=false;
    for(let k=0;k<component.length;k++){
      const x=component[k];
      for(const y of strong[x]){
        if(colour[y]<0){colour[y]=1-colour[x];component.push(y);}
        else if(colour[y]===colour[x])invalid=true;
      }
    }
    if(invalid)continue;
    const members=new Set(component);
    const bad=[false,false];
    for(const x of component)for(const y of weak[x])
      if(members.has(y)&&colour[x]===colour[y])bad[colour[x]]=true;
    if(bad[0]&&bad[1])continue;
    const target=targets.find(t=>{
      if(members.has(t.id))return bad[colour[t.id]];
      const seen=[false,false];
      for(const y of weak[t.id])if(members.has(y))seen[colour[y]]=true;
      return seen[0]&&seen[1];
    });
    if(!target)continue;
    const sameDigit=component.every(i=>nodes[i].digit===nodes[root].digit);
    const inside=members.has(target.id);
    const index=new Map(component.map((id,i)=>[id,i]));
    const edges=[];
    for(const id of component)for(const other of strong[id])
      if(index.has(other)&&index.get(id)<index.get(other))edges.push({from:index.get(id),to:index.get(other),strong:true});
    const proof=component.length<=128?{kind:'colour',
      nodes:component.map(id=>({...nodes[id],colour:colour[id]})),edges}:null;
    return make(target.id,sameDigit?'simple_coloring':inside?'medusa_wrap':'medusa_trap',
      component,inside?'同色候选互相排斥，因此该颜色不成立。':'目标候选同时排斥强链的两种颜色，因此不能为真。',proof);
  }
  // AIC: target true -> weak false -> strong true -> ... -> target false.
  // This is bounded implication traversal, not assignment/solution search.
  for(const {id} of targets.slice(0,256)){
    const start=id*2+1,end=id*2;
    const prev=new Map([[start,-1]]),queue=[{key:start,depth:0}];
    for(let k=0;k<queue.length;k++){
      const {key,depth}=queue[k];
      if(depth>=12||queue.length>3000)continue;
      const truth=key%2,node=Math.floor(key/2);
      for(const other of (truth?weak[node]:strong[node])){
        const next=other*2+(truth?0:1);
        if(prev.has(next))continue;
        prev.set(next,key);
        if(next===end){
          const path=[];for(let at=end;at!==-1;at=prev.get(at))path.unshift(at);
          const ids=path.map(k=>Math.floor(k/2));
          return make(id,'aic',ids,'若目标候选为真，沿弱链接与强链接交替推导，最终推出该候选为假，因此可以排除。',{
            kind:'chain',nodes:ids.map(i=>nodes[i]),
            edges:path.slice(1).map((_,i)=>({from:i,to:i+1,strong:path[i]%2===0}))
          });
        }
        queue.push({key:next,depth:depth+1});
      }
    }
  }
  return null;
}
