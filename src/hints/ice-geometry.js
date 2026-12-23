// Build the route candidates from ice runs, without importing the offline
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
function connect(pair,direct){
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
  if(direct)join(30,39);
  else{
    join(30,31);
    join(31,40);
  }
  let changed=true;
  while(changed){
    changed=false;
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

function routeFrom(pair,direct,total){
  const edges=connect(pair,direct);
  const path=[pair[0]],segments=[[pair[0]]];
  while(path.at(-1)!==pair[1]){
    const i=path.at(-1),j=edges[i].find(v=>v!==path.at(-2));
    if(j==null||path.length>=dry.length)return;
    const d=Math.sign(j-i)*(Math.abs(j-i)<9?1:9);
    for(let v=i+d;;v+=d){
      if(box(v)!==box(v-d))segments.push([]);
      segments.at(-1).push(v);
      if(v===j)break;
    }
    path.push(j);
  }
  if(path.length!==dry.length)return;
  for(const segment of segments){
    const [low,high]=bounds(segment,1);
    if(total<low||total>high)return;
  }
  // Six houses already have fixed waypoints. Rows 2, 4 and 7
  // share columns 4–6. Choosing two columns determines the third.
  const fixed=[...pair,25,42,47,73],marks=[];
  for(const upper of [12,13,14])for(const middle of path){
    if(middle<30||middle>32||upper%9===middle%9)continue;
    const lower=[57,58,59].find(i=>i%9!==upper%9&&i%9!==middle%9);
    if(ice[lower])continue;
    const chosen=[...fixed,upper,middle,lower];
    marks.push(path.filter(i=>chosen.includes(i)));
  }
  return {segments,total,marks};
}

function buildIceRoutes(){
  const pair=endpointProof()?.pair;
  if(!pair)return [];
  // The endpoint segment takes one of two five-cell turns. The
  // two disjoint pairs in column 3 must fit in four distinct digits.
  const low=Math.min(...[61,69].map(i=>bounds([71,80,79,70,i],1)[0]));
  const high=bounds([38,47,56,65],2)[1];
  if(low!==high)return [];
  return [true,false].map(direct=>routeFrom(pair,direct,low)).filter(Boolean);
}

let cached;
export function iceRoutes(){
  return cached??=buildIceRoutes();
}
