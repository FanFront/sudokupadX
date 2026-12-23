// Build the forced route from ice runs, without importing the offline
// route table. The guide explains each fixed run and the central fork.
import {ice,endpointProof} from './iceEndpoints.js';

const box=i=>Math.floor(i/27)*3+Math.floor(i%9/3);
const dry=ice.flatMap((v,i)=>v?[]:[i]);
// Interior dry cells of each run have both edges fixed. End cells
// can still choose their other connection.
const runs=[[0,2,3,5,7,25],[20,18,27,29],[10,37,36,45,54,72,73,74,75],[39,38,47,56,65,66],[71,80,79,70]];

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

// Keep separate lists of possible and required edges. Once a square has
// enough edges, remove its other options. Never close a partial loop.
function connect(pair,third){
  const grid=connections();
  const fixed=grid.map(()=>[]);
  const group=ice.map((_,i)=>i);
  const need=i=>pair.includes(i)?1:2;
  function cut(i,j){
    grid[i]=grid[i].filter(v=>v!==j);
    grid[j]=grid[j].filter(v=>v!==i);
  }
  function join(i,j){
    if(fixed[i].includes(j))return;
    if(!grid[i].includes(j)||group[i]===group[j])throw Error('Invalid ice connection');
    fixed[i].push(j);
    fixed[j].push(i);
    const old=group[j];
    for(const k of dry)if(group[k]===old)group[k]=group[i];
  }
  // R4C4 cannot be a single-cell segment. R3C5 cannot leave the
  // upper middle box downwards (three segments would need 50).
  cut(12,30);
  cut(22,31);
  if(third){
    // Going up from R8C8 would reach rank 3 before the row-seven mark.
    cut(70,61);
  }
  let changed=true;
  while(changed){
    changed=false;
    // Only once rank 3 is connected to R5C5, joining it to R5C4
    // would skip ranks 4 and 5 on the way to R6C3.
    if(third&&fixed[40].includes(42)&&fixed[39].includes(38)&&grid[40].includes(39)){
      cut(40,39);
      changed=true;
    }
    for(const i of dry){
      for(const j of grid[i]){
        if(fixed[i].includes(j))continue;
        if(group[i]===group[j]||fixed[i].length===need(i)||fixed[j].length===need(j)){
          cut(i,j);
          changed=true;
        }
      }
      if(grid[i].length<need(i))throw Error('Disconnected ice square');
      if(grid[i].length===need(i)&&fixed[i].length<need(i)){
        for(const j of grid[i])join(i,j);
        changed=true;
      }
    }
  }
  return fixed;
}

function trace(edges,start){
  const path=[start],segments=[[start]];
  for(;;){
    const i=path.at(-1),j=edges[i].find(v=>v!==path.at(-2));
    if(j==null)return {path,segments};
    if(path.length>=dry.length)throw Error('Loop in ice path');
    const d=Math.sign(j-i)*(Math.abs(j-i)<9?1:9);
    for(let v=i+d;;v+=d){
      if(box(v)!==box(v-d))segments.push([]);
      segments.at(-1).push(v);
      if(v===j)break;
    }
    path.push(j);
  }
}

function routeFrom(pair,total){
  const {path,segments}=trace(connect(pair,true),pair[0]);
  if(path.length!==dry.length)return;
  for(const segment of segments){
    const [low,high]=bounds(segment,1);
    if(total<low||total>high)return;
  }
  // Read from the start. The opening fixes ranks 5, 6 and 8.
  // Only fourth-row cells between 6 and 8 can carry rank 7.
  const forward=path.reverse();
  const middle=forward.slice(forward.indexOf(47)+1,forward.indexOf(25)).filter(i=>i>=30&&i<=32);
  const lower=[58,59],upper=[12,13,14];
  const early=forward.slice(1,forward.indexOf(73));
  const fifth=early.indexOf(42);
  if(!middle.length||fifth<0||!upper.every(i=>early.indexOf(i)>fifth)||
    !lower.every(i=>early.includes(i)&&upper.every(j=>early.indexOf(i)<early.indexOf(j))))return;
  if(!lower.every(i=>early.indexOf(i)<fifth))return;
  const ranks=restrictColumns([[pair[1]],lower,[42],upper,[73],[47],middle,[25],[pair[0]]]);
  if(ranks)return {segments,total,ranks};
}

// Each rank already lies in one row and one box. A single possible
// column reserves it, and a column with one possible rank forces it.
export function restrictColumns(ranks,allowed=()=>true){
  let groups=ranks.map((cells,k)=>cells.filter(i=>allowed(i,k+1)));
  for(;;){
    if(groups.some(cells=>!cells.length))return;
    const next=groups.map(cells=>cells.slice());
    for(let c=0;c<9;c++){
      const owners=groups.filter(cells=>cells.some(i=>i%9===c));
      if(!owners.length)return;
      const fixed=owners.filter(cells=>cells.length===1);
      if(fixed.length>1)return;
      const owner=fixed[0]??(owners.length===1?owners[0]:null);
      if(owner)for(const [k,cells] of groups.entries())
        next[k]=next[k].filter(i=>(i%9===c)===(cells===owner));
    }
    if(next.every((cells,k)=>cells.length===groups[k].length))return next;
    groups=next;
  }
}

function initialGeometry(){
  const pair=endpointProof()?.pair;
  if(!pair)return;
  // The endpoint segment takes one of two five-cell turns. The
  // two disjoint pairs in column 3 must fit in four distinct digits.
  const low=Math.min(...[61,69].map(i=>bounds([71,80,79,70,i],1)[0]));
  const high=bounds([38,47,56,65],2)[1];
  if(low!==high)return;
  // Stop at the two open ends in the central box. The unfinished
  // segments cannot constrain any digits yet.
  const edges=connect(pair,false);
  const top=trace(edges,pair[0]),left=trace(edges,32);
  if(top.path.at(-1)!==30||left.path.at(-1)!==39)return;
  const segments=[...top.segments.slice(0,-1),...left.segments.slice(1,-1)];
  const early=[42,58,59];
  const ranks=[[pair[1]],early,early,[12,13,14],[73],[47],[30,31],[25],[pair[0]]];
  return {pair,total:low,segments,ranks};
}

let initial,complete;
export function icePrefix(){
  return initial??=initialGeometry();
}

export function iceRoute(fifthRowDigit){
  const prefix=icePrefix();
  if(!prefix||fifthRowDigit!==3)return;
  return complete??=routeFrom(prefix.pair,prefix.total);
}
