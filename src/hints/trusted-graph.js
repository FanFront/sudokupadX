// Candidate-level logic for typed adventure houses, including overlapping
// and non-9x9 grids. All edges are from actual all-different houses or cells;
// fogged notes never create a node or a strong link.
function fmtCell(i,cols){
  return 'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1);
}
function fmtCands(ds){
  return '{'+ds.join('、')+'}';
}
function fmtNode(node,cols){
  return fmtCell(node.cell,cols)+'('+node.digit+')';
}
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
    placement:remaining.length===1,
    ...(uniqueCells.length>1?{affectedCells:uniqueCells}:{}),
    proofDomains,
    ...(proof?{proof}:{})
  };
}

function runColourAndAic(graph,progress,state,targets,assumed,cols){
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
    const badPair=[null,null];
    for(const x of component)for(const y of weak[x])
      if(members.has(y)&&colour[x]===colour[y]){
        bad[colour[x]]=true;
        if(!badPair[colour[x]])badPair[colour[x]]=[x,y];
      }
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
    let reason;
    if(inside){
      const [bx,by]=badPair[colour[target.id]];
      reason='沿强链接交替着色后，同色候选 '+fmtNode(nodes[bx],cols)+' 与 '+fmtNode(nodes[by],cols)+
        ' 互相冲突，因此该色全部不成立，可排除 '+target.digit+'。';
    }else{
      let w0=-1,w1=-1;
      for(const y of weak[target.id]){
        if(!members.has(y))continue;
        if(colour[y]===0&&w0<0)w0=y;
        else if(colour[y]===1&&w1<0)w1=y;
        if(w0>=0&&w1>=0)break;
      }
      reason='沿强链接交替着色后，'+fmtCell(target.cell,cols)+' 的候选 '+target.digit+
        ' 同时看见异色节点 '+fmtNode(nodes[w0],cols)+' 与 '+fmtNode(nodes[w1],cols)+
        '，无论哪色为真都会排斥它，故可排除 '+target.digit+'。';
    }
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
  // Any non-target node reached via a weak edge (truth=0) must have at least
  // one strong edge to continue; pruning dead ends is 100% equivalent and avoids
  // wasted BFS on sparse-strong-link boards.
  const hasStrong=new Uint8Array(nodes.length);
  let anyStrong=false;
  for(let i=0;i<nodes.length;i++){
    if(strong[i].size){hasStrong[i]=1;anyStrong=true;}
  }
  if(!anyStrong)return null;
  for(const {id} of targets.slice(0,256)){
    let canStart=false;
    for(const u of weak[id])if(hasStrong[u]){canStart=true;break;}
    if(!canStart)continue;
    const start=id*2+1,end=id*2;
    const prev=new Map([[start,-1]]),queue=[{key:start,depth:0}];
    for(let k=0;k<queue.length;k++){
      const {key,depth}=queue[k];
      if(depth>=12||queue.length>3000)continue;
      const truth=key%2,node=Math.floor(key/2);
      for(const other of (truth?weak[node]:strong[node])){
        if(truth&&other!==id&&!hasStrong[other])continue;
        const next=other*2+(truth?0:1);
        if(prev.has(next))continue;
        prev.set(next,key);
        if(next===end){
          const path=[];for(let at=end;at!==-1;at=prev.get(at))path.unshift(at);
          const ids=path.map(k=>Math.floor(k/2));
          const targetNode=nodes[id];
          const steps=path.slice(1).map(k=>{
            const n=nodes[Math.floor(k/2)];
            return fmtCell(n.cell,cols)+(k%2?'＝':'≠')+n.digit;
          });
          const reason='沿交替推理链推导：若 '+fmtCell(targetNode.cell,cols)+'＝'+targetNode.digit+
            '，则 '+steps.join(' → ')+'（矛盾），故可排除 '+targetNode.digit+'。';
          return make(id,'aic',ids,reason,{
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

export function trustedGraphHint(progress,layout,state,cols,focus=-1,tier=4,scopeSet=null){
  return verifiedGraphHint(progress,layout,state,cols,tier,focus,scopeSet,true);
}

// Candidate-level patterns operating on solver-proven domains (or explicitly
// trusted player notes when assumed=true). In verified mode, house strong links
// require every cell in the house to be visible so fogged values never leak.
export function verifiedGraphHint(progress,layout,state,cols,tier=4,focus=-1,scopeSet=null,assumed=false){
  if(tier<3)return null;
  const {houses,domains}=layout,{values,candidates}=state;
  const visible=i=>progress.visible?.[i]!==false;
  const graph=buildGraph(progress,layout,state,{requireAllVisibleHouses:!assumed,requireDomains:!assumed});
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
    let allowed=rawTargets.filter(inScope);
    if(assumed){
      const markedAllowed=allowed.filter(c=>cellMarks(progress,c).includes(step.removed[0]));
      if(markedAllowed.length)allowed=markedAllowed;
    }
    if(!allowed.length)return;
    const filtered=allowed.length===rawTargets.length&&Boolean(step.assumptionBased)===assumed
      ?step
      :makeBatchedStep(candidates,allowed,step.removed[0],step.method,step.level,
          step.sources,step.reason,assumed,step.proof);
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
          '枢纽格 '+fmtCell(pivot,cols)+fmtCands([px,py])+' 与两翼格 '+fmtCell(a,cols)+fmtCands(candidates[a])+'、'+
          fmtCell(b,cols)+fmtCands(candidates[b])+' 构成 XY-Wing：若 '+fmtCell(pivot,cols)+'＝'+px+' 则 '+
          fmtCell(a,cols)+'＝'+z+'，若 '+fmtCell(pivot,cols)+'＝'+py+' 则 '+fmtCell(b,cols)+'＝'+z+
          '；两翼必有一格为 '+z+'，故共同可见格可排除 '+z+'。',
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
          const lineLabel=cell=>isRow?'第 '+(Math.floor(cell/cols)+1)+' 行':'第 '+(cell%cols+1)+' 列';
          consider(makeBatchedStep(candidates,targets,d,'skyscraper',3,[a1,a2,b1,b2],
            '数字 '+d+' 在'+lineLabel(s1)+'（'+fmtCell(s1,cols)+'、'+fmtCell(e1,cols)+'）与'+lineLabel(s2)+
            '（'+fmtCell(s2,cols)+'、'+fmtCell(e2,cols)+'）各只剩两个位置，且 '+fmtCell(s1,cols)+'、'+fmtCell(s2,cols)+
            ' 在同一'+(isRow?'列':'行')+'对齐构成摩天楼：两自由端 '+fmtCell(e1,cols)+'、'+fmtCell(e2,cols)+
            ' 必至少有一格为 '+d+'，故共同可见格可排除 '+d+'。',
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
            '数字 '+d+' 在第 '+(Math.floor(inR/cols)+1)+' 行（'+fmtCell(inR,cols)+'、'+fmtCell(farR,cols)+
            '）与第 '+(inC%cols+1)+' 列（'+fmtCell(inC,cols)+'、'+fmtCell(farC,cols)+
            '）各只剩两个位置，且 '+fmtCell(inR,cols)+'、'+fmtCell(inC,cols)+' 同宫不能同时为 '+d+
            '；因此两远端 '+fmtCell(farR,cols)+'、'+fmtCell(farC,cols)+' 必至少有一格为 '+d+'，共同可见格可排除 '+d+'。',
            false,{
              kind:'chain',
              nodes:[{cell:farR,digit:d},{cell:inR,digit:d},{cell:inC,digit:d},{cell:farC,digit:d}],
              edges:[{from:0,to:1,strong:true},{from:1,to:2,strong:false},{from:2,to:3,strong:true}]
            }));
        }
      }
    }
  }

  // Level 3: Finned X-Wing (requires row, column, and box houses)
  if(rowHouses.length>=2&&colHouses.length>=2&&boxHouses.length){
    const boxOf=new Map(),rowOf=new Map(),colOf=new Map();
    boxHouses.forEach((h,idx)=>h.cells.forEach(c=>boxOf.set(c,idx)));
    rowHouses.forEach((h,idx)=>h.cells.forEach(c=>rowOf.set(c,idx)));
    colHouses.forEach((h,idx)=>h.cells.forEach(c=>colOf.set(c,idx)));
    const checkFinned=(baseGroup,coverGroup,coverOf,isRow)=>{
      const maxD=Math.max(...baseGroup.map(h=>h.n));
      for(let d=1;d<=maxD;d++){
        const linePos=baseGroup.map(h=>h.cells.some(i=>values[i]===d)?null:
          h.cells.filter(i=>visible(i)&&!values[i]&&domains[i]&&candidates[i]?.includes(d)));
        for(let a=0;a<baseGroup.length;a++){
          const pa=linePos[a];
          if(!pa||pa.length!==2)continue;
          const c1=coverOf.get(pa[0]),c2=coverOf.get(pa[1]);
          if(c1===undefined||c2===undefined||c1===c2)continue;
          const cov1=new Set(coverGroup[c1].cells),cov2=new Set(coverGroup[c2].cells);
          const aSet=new Set(baseGroup[a].cells);
          for(let b=0;b<baseGroup.length;b++){
            if(b===a)continue;
            const pb=linePos[b];
            if(!pb||pb.length<3||pb.length>4)continue;
            const inCover=[],fins=[];
            for(const cell of pb){
              if(cov1.has(cell)||cov2.has(cell))inCover.push(cell);
              else fins.push(cell);
            }
            if(!inCover.length||!fins.length)continue;
            const finBox=boxOf.get(fins[0]);
            if(finBox===undefined||fins.some(f=>boxOf.get(f)!==finBox))continue;
            const bSet=new Set(baseGroup[b].cells);
            const targets=boxHouses[finBox].cells.filter(t=>
              !aSet.has(t)&&!bSet.has(t)&&(cov1.has(t)||cov2.has(t))&&
              visible(t)&&!values[t]&&domains[t]&&candidates[t]?.includes(d)&&candidates[t].length>1);
            if(!targets.length)continue;
            const body=[...pa,...pb];
            const baseAxis=isRow?'row':'col',coverAxis=isRow?'col':'row';
            const baseIdx=cell=>isRow?Math.floor(cell/cols):cell%cols;
            const coverIdx=cell=>isRow?cell%cols:Math.floor(cell/cols);
            const bUnit=isRow?'行':'列',cUnit=isRow?'列':'行';
            consider(makeBatchedStep(candidates,targets,d,'finned_x_wing',3,body,
              '数字 '+d+' 在第 '+(baseIdx(pa[0])+1)+' '+bUnit+'仅位于 '+pa.map(c=>fmtCell(c,cols)).join('、')+
              '，在第 '+(baseIdx(pb[0])+1)+' '+bUnit+'位于 '+inCover.map(c=>fmtCell(c,cols)).join('、')+
              ' 及鳍格 '+fins.map(c=>fmtCell(c,cols)).join('、')+'（Finned X-Wing）；无论鳍格是否为 '+d+
              '，第 '+(coverIdx(pa[0])+1)+'、'+(coverIdx(pa[1])+1)+' '+cUnit+'中与鳍格同宫的交叉格均不能填 '+d+'。',
              assumed,{
                kind:'fish',
                nodes:body.map(cell=>({cell,digit:d})),
                bands:[
                  {axis:baseAxis,index:baseIdx(pa[0]),role:'base'},
                  {axis:baseAxis,index:baseIdx(pb[0]),role:'base'},
                  {axis:coverAxis,index:coverIdx(pa[0]),role:'cover'},
                  {axis:coverAxis,index:coverIdx(pa[1]),role:'cover'}
                ]
              }));
          }
        }
      }
    };
    checkFinned(rowHouses,colHouses,colOf,true);
    checkFinned(colHouses,rowHouses,rowOf,false);
  }

  if(tier>=4){
    // Level 4: XYZ-Wing
    const trivalues=openCells.filter(i=>candidates[i].length===3);
    for(const pivot of trivalues){
      const pPeers=peers.get(pivot)||new Set();
      const pCands=candidates[pivot];
      const wings=bivalues.filter(c=>c!==pivot&&pPeers.has(c)&&candidates[c].every(d=>pCands.includes(d)));
      for(let i=0;i<wings.length;i++)for(let j=i+1;j<wings.length;j++){
        const a=wings[i],b=wings[j];
        const shared=candidates[a].filter(d=>candidates[b].includes(d));
        if(shared.length!==1)continue;
        if(new Set([...candidates[a],...candidates[b]]).size!==3)continue;
        const z=shared[0];
        const targets=commonPeersWithDigit(a,b,z).filter(c=>c!==pivot&&pPeers.has(c));
        if(!targets.length)continue;
        consider(makeBatchedStep(candidates,targets,z,'xyz_wing',4,[pivot,a,b],
          '枢纽格 '+fmtCell(pivot,cols)+fmtCands(pCands)+' 与两翼格 '+fmtCell(a,cols)+fmtCands(candidates[a])+'、'+
          fmtCell(b,cols)+fmtCands(candidates[b])+' 构成 XYZ-Wing：无论枢纽格填哪个数，三格中必有一格为 '+z+
          '，故同时看见这三格的位置可排除 '+z+'。',
          assumed,{
            kind:'wing',
            nodes:[
              {cell:pivot,digit:z,role:'pivot'},
              {cell:a,digit:z,role:'pincer'},
              {cell:b,digit:z,role:'pincer'}
            ],
            edges:[{from:0,to:1,strong:false},{from:0,to:2,strong:false}]
          }));
      }
    }

    // Level 4: Empty Rectangle
    if(rowHouses.length&&colHouses.length&&boxHouses.length){
      const boxOf=new Map(),rowOf=new Map(),colOf=new Map();
      boxHouses.forEach((h,idx)=>h.cells.forEach(c=>boxOf.set(c,idx)));
      rowHouses.forEach((h,idx)=>h.cells.forEach(c=>rowOf.set(c,idx)));
      colHouses.forEach((h,idx)=>h.cells.forEach(c=>colOf.set(c,idx)));
      const cellAtRC=new Map();
      for(const c of openCells){
        const r=rowOf.get(c),cl=colOf.get(c);
        if(r!==undefined&&cl!==undefined)cellAtRC.set(r+':'+cl,c);
      }
      const maxD=Math.max(...boxHouses.map(h=>h.n));
      for(let d=1;d<=maxD;d++){
        const rPairs=rowHouses.map((h,idx)=>({idx,pair:conjugatePairs(h,d)})).filter(x=>x.pair);
        const cPairs=colHouses.map((h,idx)=>({idx,pair:conjugatePairs(h,d)})).filter(x=>x.pair);
        for(let bi=0;bi<boxHouses.length;bi++){
          const box=boxHouses[bi];
          if(box.cells.some(i=>values[i]===d))continue;
          const bCells=box.cells.filter(i=>visible(i)&&!values[i]&&domains[i]&&candidates[i]?.includes(d));
          if(bCells.length<2)continue;
          const bRows=[...new Set(bCells.map(i=>rowOf.get(i)).filter(x=>x!==undefined))];
          const bCols=[...new Set(bCells.map(i=>colOf.get(i)).filter(x=>x!==undefined))];
          if(bRows.length<2||bCols.length<2)continue;
          for(const erRow of bRows)for(const erCol of bCols){
            if(!bCells.every(i=>rowOf.get(i)===erRow||colOf.get(i)===erCol))continue;
            const inRowCell=bCells.find(i=>rowOf.get(i)===erRow&&colOf.get(i)!==erCol)||bCells[0];
            const inColCell=bCells.find(i=>colOf.get(i)===erCol&&rowOf.get(i)!==erRow)||bCells[0];
            for(const {idx:ci,pair:[s1,s2]} of cPairs){
              if(ci===erCol||boxOf.get(s1)===bi||boxOf.get(s2)===bi)continue;
              for(const [nearEnd,farEnd] of [[s1,s2],[s2,s1]]){
                if(rowOf.get(nearEnd)!==erRow)continue;
                const farRow=rowOf.get(farEnd);
                const target=cellAtRC.get(farRow+':'+erCol);
                if(target===undefined||target===farEnd||boxOf.get(target)===bi)continue;
                if(!candidates[target]?.includes(d)||candidates[target].length<2)continue;
                consider(makeBatchedStep(candidates,[target],d,'empty_rectangle',4,[...bCells,s1,s2],
                  '宫内数字 '+d+'（'+bCells.map(c=>fmtCell(c,cols)).join('、')+'）全落在第 '+(erRow+1)+
                  ' 行或第 '+(erCol+1)+' 列形成空矩形，配合外部列强链（'+fmtCell(nearEnd,cols)+'、'+
                  fmtCell(farEnd,cols)+'）：若 '+fmtCell(farEnd,cols)+'≠'+d+' 则 '+fmtCell(nearEnd,cols)+'＝'+d+
                  '，迫使宫内 '+d+' 落在第 '+(erCol+1)+' 列；故 '+fmtCell(farEnd,cols)+' 与宫内第 '+(erCol+1)+
                  ' 列必有一处为 '+d+'，交叉格 '+fmtCell(target,cols)+' 不能填 '+d+'。',
                  assumed,{
                    kind:'chain',
                    nodes:[{cell:farEnd,digit:d},{cell:nearEnd,digit:d},{cell:inRowCell,digit:d},{cell:inColCell,digit:d}],
                    edges:[{from:0,to:1,strong:true},{from:1,to:2,strong:false},{from:2,to:3,strong:true}]
                  }));
              }
            }
            for(const {idx:ri,pair:[s1,s2]} of rPairs){
              if(ri===erRow||boxOf.get(s1)===bi||boxOf.get(s2)===bi)continue;
              for(const [nearEnd,farEnd] of [[s1,s2],[s2,s1]]){
                if(colOf.get(nearEnd)!==erCol)continue;
                const farCol=colOf.get(farEnd);
                const target=cellAtRC.get(erRow+':'+farCol);
                if(target===undefined||target===farEnd||boxOf.get(target)===bi)continue;
                if(!candidates[target]?.includes(d)||candidates[target].length<2)continue;
                consider(makeBatchedStep(candidates,[target],d,'empty_rectangle',4,[...bCells,s1,s2],
                  '宫内数字 '+d+'（'+bCells.map(c=>fmtCell(c,cols)).join('、')+'）全落在第 '+(erRow+1)+
                  ' 行或第 '+(erCol+1)+' 列形成空矩形，配合外部行强链（'+fmtCell(nearEnd,cols)+'、'+
                  fmtCell(farEnd,cols)+'）：若 '+fmtCell(farEnd,cols)+'≠'+d+' 则 '+fmtCell(nearEnd,cols)+'＝'+d+
                  '，迫使宫内 '+d+' 落在第 '+(erRow+1)+' 行；故 '+fmtCell(farEnd,cols)+' 与宫内第 '+(erRow+1)+
                  ' 行必有一处为 '+d+'，交叉格 '+fmtCell(target,cols)+' 不能填 '+d+'。',
                  assumed,{
                    kind:'chain',
                    nodes:[{cell:farEnd,digit:d},{cell:nearEnd,digit:d},{cell:inColCell,digit:d},{cell:inRowCell,digit:d}],
                    edges:[{from:0,to:1,strong:true},{from:1,to:2,strong:false},{from:2,to:3,strong:true}]
                  }));
              }
            }
          }
        }
      }
    }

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
            if(see(w1,s1)&&see(w2,s2)){foundBridge=[s1,s2];break;}
            if(see(w1,s2)&&see(w2,s1)){foundBridge=[s2,s1];break;}
          }
          if(!foundBridge)continue;
          consider(makeBatchedStep(candidates,targets,elimDigit,'w_wing',4,[w1,w2,...foundBridge],
            '双候选翼格 '+fmtCell(w1,cols)+'、'+fmtCell(w2,cols)+' 均仅剩 '+fmtCands([a,b])+
            '，由数字 '+bridgeDigit+' 的强链（'+fmtCell(foundBridge[0],cols)+'、'+fmtCell(foundBridge[1],cols)+
            '）桥接：若 '+fmtCell(w1,cols)+'≠'+elimDigit+' 则 '+fmtCell(w1,cols)+'＝'+bridgeDigit+
            ' → '+fmtCell(foundBridge[0],cols)+'≠'+bridgeDigit+' → '+fmtCell(foundBridge[1],cols)+'＝'+bridgeDigit+
            ' → '+fmtCell(w2,cols)+'＝'+elimDigit+'，故两翼必有一格为 '+elimDigit+'，共同可见格可排除 '+elimDigit+'。',
            assumed,{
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

    // Level 4: XY-Chain (bounded bivalue chain up to length 6)
    if(bivalues.length>=3){
      const biSet=new Set(bivalues);
      const biPeers=new Map();
      for(const c of bivalues){
        const list=[];
        for(const p of peers.get(c)||[])if(biSet.has(p))list.push(p);
        biPeers.set(c,list);
      }
      let budget=4000;
      for(const start of bivalues){
        if(budget<=0)break;
        for(const targetDigit of candidates[start]){
          const firstLink=candidates[start][0]===targetDigit?candidates[start][1]:candidates[start][0];
          const path=[start];
          const inPath=new Set([start]);
          const dfs=(cur,link)=>{
            if(--budget<=0||path.length>=6)return;
            for(const next of biPeers.get(cur)||[]){
              if(inPath.has(next)||!candidates[next].includes(link))continue;
              const nextLink=candidates[next][0]===link?candidates[next][1]:candidates[next][0];
              if(nextLink===targetDigit&&path.length>=2){
                const targets=commonPeersWithDigit(start,next,targetDigit).filter(c=>!inPath.has(c));
                if(targets.length){
                  const chain=[...path,next];
                  const nodes=[];
                  const edges=[];
                  let incoming=targetDigit;
                  for(let k=0;k<chain.length;k++){
                    const cell=chain[k];
                    const outgoing=candidates[cell][0]===incoming?candidates[cell][1]:candidates[cell][0];
                    const aIdx=nodes.length;
                    nodes.push({cell,digit:incoming});
                    const bIdx=nodes.length;
                    nodes.push({cell,digit:outgoing});
                    edges.push({from:aIdx,to:bIdx,strong:true});
                    if(k+1<chain.length)edges.push({from:bIdx,to:bIdx+1,strong:false});
                    incoming=outgoing;
                  }
                  const chainText=chain.map(c=>fmtCell(c,cols)+fmtCands(candidates[c])).join(' → ');
                  consider(makeBatchedStep(candidates,targets,targetDigit,'xy_chain',4,chain,
                    '沿双候选格链 '+chainText+' 推导：若链首 '+fmtCell(start,cols)+'≠'+targetDigit+
                    '，沿链依次推导必得链尾 '+fmtCell(next,cols)+'＝'+targetDigit+
                    '；故两端必至少有一格为 '+targetDigit+'，共同可见格可排除 '+targetDigit+'。',
                    assumed,{kind:'chain',nodes,edges}));
                  if(budget<=0)return;
                }
              }else if(path.length<5){
                path.push(next);inPath.add(next);
                dfs(next,nextLink);
                path.pop();inPath.delete(next);
                if(budget<=0)return;
              }
            }
          };
          dfs(start,firstLink);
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
    const colourOrAic=runColourAndAic(graph,progress,state,targets,assumed,cols);
    consider(colourOrAic);
  }
  return best;
}
