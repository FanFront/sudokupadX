// Original map only. Read the exposed strokes, not a table of counterpart
// coordinates. A segment between two covered cells contributes no edge.
export const redCenter=1149;
const red='#e72c6fff';
const index=([r,c])=>Math.floor(r)*50+Math.floor(c);
const lit=(g,i)=>g.visible[i]===true;

function redEdges(p,g){
  const edges=new Map();
  function add(i,j){
    if(!edges.has(i))edges.set(i,new Set());
    edges.get(i).add(j);
  }
  for(const line of p.lines||[]){
    if(line.color!==red)continue;
    // Border waypoints are decoration, not extra positions.
    const points=(line.wayPoints||[]).filter(pt=>!pt.some(Number.isInteger));
    for(let k=1;k<points.length;k++){
      const a=points[k-1],b=points[k],i=index(a),j=index(b);
      if(i===j||!lit(g,i)&&!lit(g,j))continue;
      if(lit(g,i)!==lit(g,j)){
        // Use only the direction of the exposed half-stroke. Project one
        // square even if the remaining artwork continues deep into fog.
        const [start,end]=lit(g,i)?[a,b]:[b,a];
        const dr=end[0]-start[0],dc=end[1]-start[1];
        if(start.some(v=>v%1!==0.5)||dr&&dc&&Math.abs(dr)!==Math.abs(dc))continue;
        const from=index(start),to=from+50*Math.sign(dr)+Math.sign(dc);
        if(lit(g,to))continue;
        add(from,to);add(to,from);
        continue;
      }
      if(Math.abs(i%50-j%50)>1||Math.abs(Math.floor(i/50)-Math.floor(j/50))>1)continue;
      add(i,j);add(j,i);
    }
  }
  return edges;
}

export function visibleRedPairs(p,g){
  const center=redCenter;
  if(!lit(g,351)||!lit(g,center)||![...p.overlays||[],...p.underlays||[]]
    .some(mark=>mark.borderColor===red&&mark.center&&index(mark.center)===center))return [];
  const edges=redEdges(p,g),visited=new Set([center]);
  let ends=[...edges.get(center)||[]].sort((a,b)=>a-b);
  const pairs=[];
  while(ends.length===2&&ends[0]!==ends[1]&&ends.every(i=>!visited.has(i))){
    const [a,b]=ends;
    if(!lit(g,a)&&!lit(g,b))break;
    pairs.push(ends);
    visited.add(a);visited.add(b);
    // At the frontier we know only the adjacent square indicated by the
    // visible stroke. Never follow an unseen turn. A filled one-cell gap
    // can be bridged only by two visible strokes meeting in that square.
    if(ends.some((i,k)=>{
      if(lit(g,i))return false;
      const other=ends[1-k],digit=g.cells[i]?.value;
      const read=j=>p.cells[j]?.given??g.cells[j]?.value;
      return digit==null||read(other)==null||read(center)==null||
        Number(digit)+Number(read(other))!==Number(read(center));
    }))break;
    const next=ends.map(i=>[...edges.get(i)].filter(j=>!visited.has(j)));
    if(next.some(ns=>ns.length!==1))break;
    ends=next.map(ns=>ns[0]);
  }
  return pairs;
}
