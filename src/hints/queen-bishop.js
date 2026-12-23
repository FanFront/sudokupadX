// Queen & Bishop line-of-sight path propagator for 9x9 classic Sudoku grids.
// Digits 1-3 are walls (block line of sight, not walkable),
// 4-7 are ground (walkable along orthogonal or diagonal king steps),
// 8 is a bishop (diagonal sightlines), and 9 is a queen (orthogonal + diagonal).
// Only walls block sightlines; queens and bishops can see past each other.

const WALL=7;     // 1,2,3
const GROUND=120; // 4,5,6,7
const BISHOP=128; // 8
const QUEEN=256;  // 9

const DIRS8=[
  [-1,-1],[-1,0],[-1,1],
  [0,-1],        [0,1],
  [1,-1], [1,0], [1,1]
];
const DIRS4D=[
  [-1,-1],[-1,1],
  [1,-1], [1,1]
];

const NEAR8=Array.from({length:81},(_,i)=>{
  const r=Math.floor(i/9),c=i%9,out=[];
  for(const [dr,dc] of DIRS8){
    const nr=r+dr,nc=c+dc;
    if(nr>=0&&nr<9&&nc>=0&&nc<9)out.push(nr*9+nc);
  }
  return out;
});

function bfsReach(start,end,canPath,skip=-1,parent=null){
  const vis=new Uint8Array(81);
  if(start===skip||!canPath[start])return false;
  const q=[start];
  vis[start]=1;
  for(let h=0;h<q.length;h++){
    const u=q[h];
    if(u===end)return true;
    for(const v of NEAR8[u]){
      if(v===skip||!canPath[v]||vis[v])continue;
      vis[v]=1;
      if(parent)parent[v]=u;
      q.push(v);
    }
  }
  return false;
}

export function queenBishopFilter(rule){
  const [start,end]=rule.cells;
  return (board,meta=null)=>{
    const keep=board.slice();
    keep[start]&=GROUND;
    keep[end]&=GROUND;
    if(!keep[start]||!keep[end])return null;

    // 1. Mark cells definitely attacked along queen/bishop sightlines.
    const defAttacked=new Uint8Array(81);
    for(let i=0;i<81;i++){
      const m=keep[i];
      if(!m||(m&~(BISHOP|QUEEN))!==0)continue;
      const dirs=m===QUEEN?DIRS8:DIRS4D;
      const r=Math.floor(i/9),c=i%9;
      for(const [dr,dc] of dirs){
        for(let rr=r+dr,cc=c+dc;rr>=0&&rr<9&&cc>=0&&cc<9;rr+=dr,cc+=dc){
          const j=rr*9+cc;
          defAttacked[j]=1;
          if(keep[j]&WALL)break; // a possible wall can block the rest of the ray
        }
      }
    }

    // 2. Cells that can legally appear on the safe path.
    const canPath=new Uint8Array(81);
    for(let i=0;i<81;i++){
      if((keep[i]&GROUND)&&!defAttacked[i])canPath[i]=1;
    }
    if(!canPath[start]||!canPath[end])return null;

    // 3. Find one shortest path from start to end.
    const parent=new Int8Array(81).fill(-1);
    if(!bfsReach(start,end,canPath,-1,parent))return null;

    // 4. Identify articulation vertices (mandatory cells on every safe path).
    const mandatory=[start];
    if(end!==start){
      const internal=[];
      for(let cur=parent[end];cur!==start&&cur>=0;cur=parent[cur])internal.push(cur);
      for(const v of internal){
        if(!bfsReach(start,end,canPath,v,null))mandatory.push(v);
      }
      mandatory.push(end);
    }
    if(meta)meta.mandatory=mandatory;

    // 5. Narrow mandatory path cells to ground, clear unblocked attackers,
    //    and force single possible blocking walls along sightlines.
    for(const v of mandatory){
      keep[v]&=GROUND;
      if(!keep[v])return null;
      const r=Math.floor(v/9),c=v%9;
      for(const [dr,dc] of DIRS8){
        const isDiag=dr!==0&&dc!==0;
        const killerMask=isDiag?(BISHOP|QUEEN):QUEEN;
        const wallPoss=[];
        for(let rr=r+dr,cc=c+dc;rr>=0&&rr<9&&cc>=0&&cc<9;rr+=dr,cc+=dc){
          const j=rr*9+cc;
          if(wallPoss.length===0){
            keep[j]&=~killerMask;
            if(!keep[j])return null;
          }else if((keep[j]&~killerMask)===0){
            keep[wallPoss[0]]&=WALL;
            if(!keep[wallPoss[0]])return null;
            break;
          }
          if((keep[j]&~WALL)===0)break; // definite wall blocks rest of ray
          if(keep[j]&WALL){
            wallPoss.push(j);
            if(wallPoss.length>1)break;
          }
        }
      }
    }
    return keep;
  };
}

export function queenBishopSupport(rule,board){
  const filter=queenBishopFilter(rule);
  let cur=board.slice();
  const meta={mandatory:[]};
  for(let iter=0;iter<4;iter++){
    const next=filter(cur,meta);
    if(!next)return null;
    let changed=false;
    for(let i=0;i<81;i++){
      if(next[i]!==cur[i]){changed=true;break;}
    }
    cur=next;
    if(!changed)break;
  }
  return {keep:cur,mandatory:meta.mandatory};
}
