// Cross-box equal-sum orthogonal path propagator (non-self-touching, avoiding blocked cells).
// Each contiguous segment inside a 9-cell box contains distinct digits (from that box)
// whose sum must equal the same target value S across every visited box.

const MAX_TEMPLATES=20000;
const templateCache=new Map();

function buildGridContext(rule,houses,rows,cols){
  const boxes=houses.filter(h=>h.kind==='box'&&h.cells.length===9);
  if(boxes.length<2)return null;
  const total=rows*cols;
  const boxOf=new Int16Array(total).fill(-1);
  boxes.forEach((h,b)=>{
    for(const i of h.cells){
      if(i>=0&&i<total)boxOf[i]=b;
    }
  });
  const [start,end]=rule.cells;
  if(boxOf[start]<0||boxOf[end]<0)return null;
  const blocked=new Set(rule.blocked||[]);
  if(blocked.has(start)||blocked.has(end))return null;

  const activeCells=[];
  for(let i=0;i<total;i++)if(boxOf[i]>=0)activeCells.push(i);
  const orth=Array.from({length:total},()=>[]);
  for(const i of activeCells){
    if(blocked.has(i))continue;
    const r=Math.floor(i/cols),c=i%cols;
    for(const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const nr=r+dr,nc=c+dc;
      if(nr<0||nr>=rows||nc<0||nc>=cols)continue;
      const j=nr*cols+nc;
      if(boxOf[j]>=0&&!blocked.has(j))orth[i].push(j);
    }
  }
  return {boxes,boxOf,activeCells,blocked,orth,start,end,total};
}

function maxBoxPathLen(ctx,boxIdx,target,fromPortals){
  const {boxes,boxOf,orth,total}=ctx;
  const boxCells=boxes[boxIdx].cells;
  const portals=boxCells.filter(i=>orth[i].some(j=>boxOf[j]!==boxIdx));
  if(!portals.length)return 9;
  const used=new Uint8Array(total);
  const path=[];
  let maxLen=0;
  function dfs(u,goals){
    path.push(u);
    used[u]=path.length;
    if(goals.has(u)){
      if(path.length>maxLen)maxLen=path.length;
      // Keep exploring only if a longer simple path from the same start exists
      // without passing through a goal prematurely? Actually an end-portal exit
      // could leave immediately or continue, so explore further only if not target.
      if(!fromPortals){
        // When starting at `target` and ending at any portal, we may still reach
        // another portal later with a longer simple path inside the box.
      }else{
        used[u]=0;path.pop();return;
      }
    }
    for(const v of orth[u]){
      if(boxOf[v]!==boxIdx||used[v])continue;
      let touch=false;
      for(const w of orth[v])if(used[w]&&used[w]<path.length){touch=true;break;}
      if(!touch)dfs(v,goals);
    }
    used[u]=0;
    path.pop();
  }
  if(fromPortals){
    const goal=new Set([target]);
    for(const p of portals)dfs(p,goal);
  }else{
    const goal=new Set(portals);
    dfs(target,goal);
  }
  return maxLen||9;
}

export function equalSumPathTemplates(rule,houses,rows,cols){
  const boxes=houses.filter(h=>h.kind==='box'&&h.cells.length===9);
  if(boxes.length<2)return null;
  const [start,end]=rule.cells;
  const blockedSorted=[...(rule.blocked||[])].sort((a,b)=>a-b);
  const cacheKey=rows+'x'+cols+':'+start+'-'+end+':'+blockedSorted.join(',')+':'+
    boxes.map(b=>b.cells.join(',')).join('|');
  if(templateCache.has(cacheKey))return templateCache.get(cacheKey);

  const ctx=buildGridContext(rule,houses,rows,cols);
  if(!ctx){
    templateCache.set(cacheKey,null);
    return null;
  }
  const boundLen=Math.min(
    maxBoxPathLen(ctx,ctx.boxOf[start],start,false),
    maxBoxPathLen(ctx,ctx.boxOf[end],end,true)
  );
  const maxBoxSum=boundLen*(19-boundLen)/2;
  let maxSegLen=1;
  while(maxSegLen<9&&(maxSegLen+1)*(maxSegLen+2)/2<=maxBoxSum)maxSegLen++;

  const {boxOf,orth,activeCells,total}=ctx;
  const used=new Uint8Array(total);
  const path=[];
  const templates=[];
  let overflow=false;

  function dfs(u,segLen){
    if(overflow)return;
    path.push(u);
    used[u]=path.length;
    if(u===end){
      const segs=[];
      let cur=[path[0]];
      for(let k=1;k<path.length;k++){
        if(boxOf[path[k]]===boxOf[path[k-1]])cur.push(path[k]);
        else{segs.push(cur);cur=[path[k]];}
      }
      segs.push(cur);
      templates.push(segs);
      if(templates.length>MAX_TEMPLATES)overflow=true;
      used[u]=0;path.pop();return;
    }
    const bu=boxOf[u];
    for(const v of orth[u]){
      if(used[v])continue;
      const nextSegLen=boxOf[v]===bu?segLen+1:1;
      if(nextSegLen>maxSegLen)continue;
      let touch=false;
      for(const w of orth[v])if(used[w]&&used[w]<path.length){touch=true;break;}
      if(!touch)dfs(v,nextSegLen);
      if(overflow)break;
    }
    used[u]=0;
    path.pop();
  }
  dfs(start,1);
  if(overflow||!templates.length){
    templateCache.set(cacheKey,null);
    return null;
  }
  const result={activeCells,templates,maxSegLen,maxBoxSum,total};
  templateCache.set(cacheKey,result);
  return result;
}

const minD=m=>32-Math.clz32(m&-m);
const maxD=m=>32-Math.clz32(m);

function segExactSupport(seg,targetSum,board){
  const k=seg.length;
  const out=new Uint16Array(k);
  function walk(idx,usedMask,sum){
    if(idx===k)return sum===targetSum;
    const rem=k-idx;
    if(sum+rem>targetSum||sum+rem*9<targetSum)return false;
    let ok=false;
    let m=board[seg[idx]]&~usedMask;
    while(m){
      const b=m&-m;m-=b;
      const d=32-Math.clz32(b);
      if(sum+d<=targetSum&&walk(idx+1,usedMask|b,sum+d)){
        out[idx]|=b;ok=true;
      }
    }
    return ok;
  }
  return walk(0,0,0)?out:null;
}

export function equalSumPathFilter(rule,houses,rows,cols){
  const data=equalSumPathTemplates(rule,houses,rows,cols);
  if(!data)return null;
  const {activeCells,templates,maxBoxSum,total}=data;
  const aLen=activeCells.length;
  const idxMap=new Int16Array(total).fill(-1);
  activeCells.forEach((cell,k)=>{idxMap[cell]=k;});
  const onPathStamp=new Int32Array(total);
  let stamp=0;

  return (board,meta=null)=>{
    const keepByActive=new Uint16Array(aLen);
    const tplKeep=new Uint16Array(total);
    let validCount=0;
    const sumSet=meta?new Set():null;
    let common=null;

    for(const segs of templates){
      let lo=3,hi=maxBoxSum;
      for(const seg of segs){
        let sLo=0,sHi=0;
        for(const i of seg){
          const m=board[i];
          if(!m){lo=1;hi=0;break;}
          sLo+=minD(m);sHi+=maxD(m);
        }
        const L=seg.length;
        sLo=Math.max(sLo,L*(L+1)/2);
        sHi=Math.min(sHi,L*(19-L)/2);
        if(sLo>lo)lo=sLo;
        if(sHi<hi)hi=sHi;
        if(lo>hi)break;
      }
      if(lo>hi)continue;

      let tplOk=false;
      for(const seg of segs)for(const i of seg)tplKeep[i]=0;
      for(let S=lo;S<=hi;S++){
        const segOuts=[];
        let ok=true;
        for(const seg of segs){
          const sup=segExactSupport(seg,S,board);
          if(!sup){ok=false;break;}
          segOuts.push(sup);
        }
        if(!ok)continue;
        tplOk=true;
        if(sumSet)sumSet.add(S);
        for(let sIdx=0;sIdx<segs.length;sIdx++){
          const seg=segs[sIdx],sup=segOuts[sIdx];
          for(let j=0;j<seg.length;j++)tplKeep[seg[j]]|=sup[j];
        }
      }
      if(!tplOk)continue;
      validCount++;
      stamp++;
      for(const seg of segs)for(const i of seg)onPathStamp[i]=stamp;
      for(let k=0;k<aLen;k++){
        const cell=activeCells[k];
        keepByActive[k]|=onPathStamp[cell]===stamp?tplKeep[cell]:board[cell];
      }
      if(meta){
        if(common===null){
          common=new Set();
          for(const seg of segs)for(const i of seg)common.add(i);
        }else{
          for(const i of common)if(onPathStamp[i]!==stamp)common.delete(i);
        }
      }
    }
    if(!validCount)return null;
    for(let k=0;k<aLen;k++)if(!keepByActive[k])return null;
    if(meta){
      meta.validCount=validCount;
      meta.sums=[...sumSet].sort((a,b)=>a-b);
      meta.commonCells=common?[...common].sort((a,b)=>a-b):[];
    }
    return keepByActive;
  };
}

export function equalSumPathSupport(rule,houses,rows,cols,board){
  const data=equalSumPathTemplates(rule,houses,rows,cols);
  if(!data)return null;
  const filter=equalSumPathFilter(rule,houses,rows,cols);
  if(!filter)return null;
  const {activeCells}=data;
  const cur=board.slice();
  const meta={validCount:0,sums:[],commonCells:[]};
  let lastKeep=null;
  for(let iter=0;iter<3;iter++){
    const next=filter(cur,meta);
    if(!next)return null;
    let changed=false;
    for(let k=0;k<activeCells.length;k++){
      const cell=activeCells[k];
      if(next[k]!==cur[cell]){cur[cell]=next[k];changed=true;}
    }
    lastKeep=next;
    if(!changed)break;
  }
  return {
    activeCells,
    keep:lastKeep,
    validCount:meta.validCount,
    sums:meta.sums,
    commonCells:meta.commonCells
  };
}
