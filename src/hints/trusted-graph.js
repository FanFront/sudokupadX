// Candidate-level logic for typed adventure houses, including overlapping
// and non-9x9 grids. All edges are from actual all-different houses or cells;
// fogged notes never create a node or a strong link.
function cellMarks(progress,i){
  const c=progress.cells?.[i];
  return (c?.center?.length?c.center:c?.corner||[]).map(Number);
}

function buildGraph(progress,layout,state,{requireAllVisibleHouses=false,requireDomains=false}={}){
  const {houses,domains}=layout,{values,candidates}=state;
  const visible=i=>progress.visible?.[i]!==false;
  const nodes=[],byCell=new Map(),weak=[],strong=[],peers=new Map();
  const link=(graph,a,b)=>{if(a===b)return;graph[a].add(b);graph[b].add(a);};
  const pair=(list,graph)=>{for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)link(graph,list[i],list[j]);};
  const addPeer=(a,b)=>{
    if(a===b)return;
    if(!peers.has(a))peers.set(a,new Set());
    if(!peers.has(b))peers.set(b,new Set());
    peers.get(a).add(b);
    peers.get(b).add(a);
  };
  for(const house of houses){
    const visCells=house.cells.filter(visible);
    for(let i=0;i<visCells.length;i++)
      for(let j=i+1;j<visCells.length;j++)
        addPeer(visCells[i],visCells[j]);
  }
  for(let i=0;i<candidates.length;i++){
    if(!visible(i)||values[i]||!candidates[i]?.length)continue;
    if(requireDomains&&!domains[i])continue;
    if(!requireDomains&&!domains[i])continue;
    const map=new Map();
    for(const digit of candidates[i]){
      const id=nodes.length;
      nodes.push({cell:i,digit});
      weak.push(new Set());
      strong.push(new Set());
      map.set(digit,id);
    }
    byCell.set(i,map);
    const ids=[...map.values()];
    pair(ids,weak);
    if(ids.length===2)link(strong,...ids);
  }
  if(nodes.length>10000)return null;
  for(const house of houses){
    const houseFullyVisible=!requireAllVisibleHouses||house.cells.every(visible);
    const maxD=house.n||9;
    for(let d=1;d<=maxD;d++){
      const ids=house.cells.map(i=>byCell.get(i)?.get(d)).filter(i=>i!==undefined);
      pair(ids,weak);
      if(houseFullyVisible&&house.n>=d&&house.cells.length===house.n&&ids.length===2&&
         !house.cells.some(i=>values[i]===d||(!visible(i)&&
           (!candidates[i]||candidates[i].includes(d))))){
        link(strong,...ids);
      }
    }
  }
  return {nodes,byCell,weak,strong,peers};
}

function makeBatchedStep(candidates,cells,digit,method,level,sources,reason,assumed,proof){
  const uniqueCells=[...new Set(cells)].sort((a,b)=>a-b);
  const primary=uniqueCells[0];
  const before=[...candidates[primary]];
  const remaining=before.filter(d=>d!==digit);
  const proofDomains=Object.fromEntries(uniqueCells.map(c=>[c,[...candidates[c]]]));
  return {
    method,
    cell:primary,
    removed:[digit],
    remaining,
    before,
    sources:[...new Set(sources.filter(i=>i!==primary))],
    reason,
    level,
    adventure:true,
    assumptionBased:assumed,
    forceElimination:remaining.length>1,
    placement:!assumed&&remaining.length===1,
    ...(uniqueCells.length>1?{affectedCells:uniqueCells}:{}),
    proofDomains,
    ...(proof?{proof}:{})
  };
}

function runColourAndAic(graph,progress,state,targets,assumed){
  const {nodes,weak,strong}=graph;
  const {candidates}=state;
  const make=(target,method,ids,reason,proof)=>{
    const {cell,digit}=nodes[target];
    const before=candidates[cell],remaining=before.filter(d=>d!==digit);
    const proofDomains={[cell]:[...before]};
    return {
      method,cell,removed:[digit],remaining,before:[...before],
      sources:[...new Set(ids.map(id=>nodes[id].cell).filter(i=>i!==cell))],
      reason,level:4,adventure:true,assumptionBased:assumed,
      forceElimination:remaining.length>1,
      placement:assumed?remaining.length===1:remaining.length===1,
      proofDomains,
      ...(proof?{proof}:{})
    };
  };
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
    const hits=targets.filter(t=>{
      if(members.has(t.id))return bad[colour[t.id]];
      const seen=[false,false];
      for(const y of weak[t.id])if(members.has(y))seen[colour[y]]=true;
      return seen[0]&&seen[1];
    });
    if(!hits.length)continue;
    const sameDigit=component.every(i=>nodes[i].digit===nodes[root].digit);
    const target=hits[0];
    const inside=members.has(target.id);
    const index=new Map(component.map((id,i)=>[id,i]));
    const edges=[];
    for(const id of component)for(const other of strong[id])
      if(index.has(other)&&index.get(id)<index.get(other))edges.push({from:index.get(id),to:index.get(other),strong:true});
    const proof=component.length<=128?{kind:'colour',
      nodes:component.map(id=>({...nodes[id],colour:colour[id]})),edges}:null;
    const method=sameDigit?'simple_coloring':inside?'medusa_wrap':'medusa_trap';
    const reason=inside?'同色候选互相排斥，因此该颜色不成立。':'目标候选同时排斥强链的两种颜色，因此不能为真。';
    if(!assumed){
      const sameElim=hits.filter(h=>h.digit===target.digit).map(h=>h.cell);
      if(sameElim.length>1){
        return makeBatchedStep(candidates,sameElim,target.digit,method,4,
          component.map(id=>nodes[id].cell),reason,false,proof);
      }
    }
    return make(target.id,method,component,reason,proof);
  }
  // AIC: target true -> weak false -> strong true -> ... -> target false.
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

export function trustedGraphHint(progress,layout,state,cols,focus=-1){
  const graph=buildGraph(progress,layout,state,{requireAllVisibleHouses:false});
  if(!graph)return null;
  const {candidates}=state;
  const targets=graph.nodes.map((node,id)=>({...node,id})).filter(({cell,digit})=>
    candidates[cell].length>1&&cellMarks(progress,cell).includes(digit));
  targets.sort((a,b)=>Number(b.cell===focus)-Number(a.cell===focus)||a.cell-b.cell||a.digit-b.digit);
  return runColourAndAic(graph,progress,state,targets,true);
}

// Verified candidate-level patterns operating ONLY on solver-proven domains
// (never treating player pencilmarks as axioms). House strong links require
// every cell in the house to be visible so fogged values never leak.
export function verifiedGraphHint(progress,layout,state,cols,tier=4,focus=-1,scopeSet=null){
  if(tier<3)return null;
  const {houses,domains}=layout,{values,candidates}=state;
  const visible=i=>progress.visible?.[i]!==false;
  const graph=buildGraph(progress,layout,state,{requireAllVisibleHouses:true,requireDomains:true});
  if(!graph)return null;
  const {peers,byCell}=graph;
  const see=(a,b)=>Boolean(peers.get(a)?.has(b));
  const inScope=i=>!scopeSet||scopeSet.has(i);
  const scoreStep=(step)=>{
    const targets=step.affectedCells||[step.cell];
    let markedHits=0,total=0;
    for(const c of targets){
      const marks=cellMarks(progress,c);
      if(marks.length){
        if(marks.includes(step.removed[0]))markedHits++;
      }else{
        total++;
      }
    }
    const placement=step.placement?1:0;
    const focused=targets.includes(focus)?1:0;
    return [placement,markedHits>0?1:0,markedHits||total,focused,4-step.level];
  };
  const better=(a,b)=>{
    if(!b)return true;
    const sa=scoreStep(a),sb=scoreStep(b);
    for(let k=0;k<sa.length;k++)if(sa[k]!==sb[k])return sa[k]>sb[k];
    return a.cell<b.cell;
  };
  let best=null;
  const consider=step=>{
    if(!step)return;
    const rawTargets=step.affectedCells||[step.cell];
    const allowed=rawTargets.filter(inScope);
    if(!allowed.length)return;
    const filtered=allowed.length===rawTargets.length
      ?step
      :makeBatchedStep(candidates,allowed,step.removed[0],step.method,step.level,
          step.sources,step.reason,false,step.proof);
    if(better(filtered,best))best=filtered;
  };

  const openCells=Array.from(byCell.keys());
  const bivalues=openCells.filter(i=>candidates[i].length===2);
  const commonPeersWithDigit=(a,b,d)=>{
    const pa=peers.get(a),pb=peers.get(b);
    if(!pa||!pb)return [];
    const hits=[];
    for(const cell of pa){
      if(cell!==a&&cell!==b&&pb.has(cell)&&visible(cell)&&!values[cell]&&
         domains[cell]&&candidates[cell]?.includes(d)&&candidates[cell].length>1){
        hits.push(cell);
      }
    }
    return hits;
  };

  // Level 3: XY-Wing
  for(const pivot of bivalues){
    const [x,y]=candidates[pivot];
    const pPeers=peers.get(pivot)||new Set();
    const xWings=bivalues.filter(c=>c!==pivot&&pPeers.has(c)&&candidates[c].includes(x)&&!candidates[c].includes(y));
    const yWings=bivalues.filter(c=>c!==pivot&&pPeers.has(c)&&candidates[c].includes(y)&&!candidates[c].includes(x));
    for(const a of xWings){
      const z=candidates[a].find(d=>d!==x);
      for(const b of yWings){
        if(a===b||!candidates[b].includes(z))continue;
        const targets=commonPeersWithDigit(a,b,z);
        if(!targets.length)continue;
        const [px,py]=candidates[pivot];
        const wingProof={
          kind:'wing',
          nodes:[
            {cell:pivot,digit:px,role:'pivot'},
            {cell:pivot,digit:py,role:'pivot'},
            {cell:a,digit:z,role:'pincer'},
            {cell:b,digit:z,role:'pincer'}
          ],
          edges:[
            {from:0,to:2,strong:false},
            {from:1,to:3,strong:false}
          ]
        };
        consider(makeBatchedStep(candidates,targets,z,'xy_wing',3,[pivot,a,b],
          '双候选枢纽格与两个翼格构成 XY-Wing，共同尾数 '+z+' 必出现在翼格之一，因此可从共同可见格排除 '+z+'。',
          false,wingProof));
      }
    }
  }

  // Level 3: Skyscraper & Two-String Kite (only on complete visible line/box houses)
  const completeVisible=houses.filter(h=>h.n>=4&&h.cells.length===h.n&&h.cells.every(visible));
  const rowHouses=completeVisible.filter(h=>h.kind==='row');
  const colHouses=completeVisible.filter(h=>h.kind==='column');
  const boxHouses=completeVisible.filter(h=>h.kind==='box');
  const conjugatePairs=(house,d)=>{
    if(house.cells.some(i=>values[i]===d))return null;
    const pos=house.cells.filter(i=>visible(i)&&!values[i]&&domains[i]&&candidates[i]?.includes(d));
    return pos.length===2?pos:null;
  };
  const sameRow=(a,b)=>Math.floor(a/cols)===Math.floor(b/cols);
  const sameCol=(a,b)=>(a%cols)===(b%cols);

  const checkSkyscraper=(group,isRow)=>{
    const maxD=group[0]?.n||9;
    for(let d=1;d<=maxD;d++){
      const pairs=[];
      for(const h of group){
        const pair=conjugatePairs(h,d);
        if(pair)pairs.push(pair);
      }
      for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++){
        const [a1,a2]=pairs[i],[b1,b2]=pairs[j];
        if(new Set([a1,a2,b1,b2]).size!==4)continue;
        const share=(x,y)=>see(x,y)&&(isRow?sameCol(x,y):sameRow(x,y));
        const matches=[[a1,b1,a2,b2],[a1,b2,a2,b1],[a2,b1,a1,b2],[a2,b2,a1,b1]];
        for(const [s1,s2,e1,e2] of matches){
          if(!share(s1,s2)||share(e1,e2))continue;
          const targets=commonPeersWithDigit(e1,e2,d).filter(c=>c!==s1&&c!==s2);
          if(!targets.length)continue;
          consider(makeBatchedStep(candidates,targets,d,'skyscraper',3,[a1,a2,b1,b2],
            '同一数字 '+d+' 在两条平行'+(isRow?'行':'列')+'形成强链，一端对齐构成摩天楼，两个自由端共同可见的格可排除 '+d+'。',
            false,{
              kind:'chain',
              nodes:[{cell:e1,digit:d},{cell:s1,digit:d},{cell:s2,digit:d},{cell:e2,digit:d}],
              edges:[{from:0,to:1,strong:true},{from:1,to:2,strong:false},{from:2,to:3,strong:true}]
            }));
        }
      }
    }
  };
  if(rowHouses.length>=2)checkSkyscraper(rowHouses,true);
  if(colHouses.length>=2)checkSkyscraper(colHouses,false);

  // Two-String Kite
  if(rowHouses.length&&colHouses.length&&boxHouses.length){
    const boxOf=new Map();
    boxHouses.forEach((h,idx)=>h.cells.forEach(c=>boxOf.set(c,idx)));
    const maxD=Math.max(...rowHouses.map(h=>h.n));
    for(let d=1;d<=maxD;d++){
      const rPairs=rowHouses.map(h=>conjugatePairs(h,d)).filter(Boolean);
      const cPairs=colHouses.map(h=>conjugatePairs(h,d)).filter(Boolean);
      for(const [r1,r2] of rPairs)for(const [c1,c2] of cPairs){
        if(new Set([r1,r2,c1,c2]).size!==4)continue;
        const combos=[[r1,c1,r2,c2],[r1,c2,r2,c1],[r2,c1,r1,c2],[r2,c2,r1,c1]];
        for(const [inR,inC,farR,farC] of combos){
          if(!see(inR,inC)||!boxOf.has(inR)||boxOf.get(inR)!==boxOf.get(inC))continue;
          const targets=commonPeersWithDigit(farR,farC,d).filter(c=>c!==inR&&c!==inC);
          if(!targets.length)continue;
          consider(makeBatchedStep(candidates,targets,d,'two_string_kite',3,[r1,r2,c1,c2],
            '行与列上关于 '+d+' 的两条强链接在同一宫内相接构成双弦风筝，两个远端共同可见的格可排除 '+d+'。',
            false,{
              kind:'chain',
              nodes:[{cell:farR,digit:d},{cell:inR,digit:d},{cell:inC,digit:d},{cell:farC,digit:d}],
              edges:[{from:0,to:1,strong:true},{from:1,to:2,strong:false},{from:2,to:3,strong:true}]
            }));
        }
      }
    }
  }

  if(tier>=4){
    // Level 4: W-Wing
    const byPair=new Map();
    for(const cell of bivalues){
      const key=candidates[cell].join(',');
      if(!byPair.has(key))byPair.set(key,[]);
      byPair.get(key).push(cell);
    }
    for(const group of byPair.values()){
      if(group.length<2)continue;
      const [a,b]=candidates[group[0]];
      for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
        const w1=group[i],w2=group[j];
        for(const [bridgeDigit,elimDigit] of [[a,b],[b,a]]){
          const targets=commonPeersWithDigit(w1,w2,elimDigit);
          if(!targets.length)continue;
          let foundBridge=null;
          for(const h of completeVisible){
            const pair=conjugatePairs(h,bridgeDigit);
            if(!pair)continue;
            const [s1,s2]=pair;
            if(s1===w1||s1===w2||s2===w1||s2===w2)continue;
            if((see(w1,s1)&&see(w2,s2))||(see(w1,s2)&&see(w2,s1))){
              foundBridge=[s1,s2];
              break;
            }
          }
          if(!foundBridge)continue;
          consider(makeBatchedStep(candidates,targets,elimDigit,'w_wing',4,[w1,w2,...foundBridge],
            '两格双候选翼格由 '+bridgeDigit+' 的强链接桥接，因此两翼至少一处含 '+elimDigit+'，共同可见格可排除 '+elimDigit+'。',
            false,{
              kind:'chain',
              nodes:[
                {cell:w1,digit:elimDigit},{cell:w1,digit:bridgeDigit},
                {cell:foundBridge[0],digit:bridgeDigit},{cell:foundBridge[1],digit:bridgeDigit},
                {cell:w2,digit:bridgeDigit},{cell:w2,digit:elimDigit}
              ],
              edges:[
                {from:0,to:1,strong:true},{from:1,to:2,strong:false},
                {from:2,to:3,strong:true},{from:3,to:4,strong:false},{from:4,to:5,strong:true}
              ]
            }));
        }
      }
    }

    // Level 4: Simple Colouring, 3D Medusa (wrap/trap), AIC
    const targets=graph.nodes.map((node,id)=>({...node,id})).filter(({cell,digit})=>
      candidates[cell].length>1&&inScope(cell));
    targets.sort((a,b)=>{
      const ma=cellMarks(progress,a.cell).includes(a.digit)?1:0;
      const mb=cellMarks(progress,b.cell).includes(b.digit)?1:0;
      return mb-ma||Number(b.cell===focus)-Number(a.cell===focus)||a.cell-b.cell||a.digit-b.digit;
    });
    const colourOrAic=runColourAndAic(graph,progress,state,targets,false);
    consider(colourOrAic);
  }
  return best;
}
