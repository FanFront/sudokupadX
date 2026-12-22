// For a fixed half-turn, every legal connected galaxy through the anchor
// is a subset of this fixed point. No boundary search or digit trial.
const all=Array.from({length:81},(_,i)=>i);
const adj=all.map(i=>[i-9,i+9,i-1,i+1].filter(j=>j>=0&&j<81&&Math.abs(i%9-j%9)<=1));
const col=i=>i%9;
const box=i=>3*Math.floor(i/27)+Math.floor(col(i)/3);
const sees=(a,b)=>col(a)===col(b)||Math.floor(a/9)===Math.floor(b/9)||box(a)===box(b);

function connected(anchor,free){
  const seen=new Set([anchor]);
  for(const i of seen)for(const j of adj[i])if(free.has(j))seen.add(j);
  return seen;
}

function mirror(anchor,opposite,i){
  const j=anchor+opposite-i;
  return j>=0&&j<81&&col(i)+col(j)===col(anchor)+col(opposite)?j:-1;
}

function atCenter(anchor,opposite,area,stars,comets){
  const mate=[];
  for(const [i,j] of comets){mate[i]=j;mate[j]=i;}
  let free=new Set(area);
  while(free.has(anchor)){
    const part=connected(anchor,free);
    const keep=new Set([...part].filter(i=>{
      return part.has(mirror(anchor,opposite,i))&&
        (mate[i]==null||part.has(mate[i]));
    }));
    if(keep.size===free.size)return {opposite,area:[...free].sort((a,b)=>a-b),stars:stars.filter(i=>free.has(i))};
    free=keep;
  }
}

export function reach(anchor,blocked,stars,comets,required=[]){
  const free=new Set(all.filter(i=>!blocked.includes(i)));
  if(!free.has(anchor))return [];
  const part=connected(anchor,free);
  if(required.some(i=>!part.has(i)))return [];
  // An image outside the anchor component can never be restored by
  // pruning. Discard these centers before refining any boundary.
  const area=[...part].sort((a,b)=>a-b);
  const images=area.filter(j=>required.every(i=>part.has(mirror(anchor,j,i))));
  return images.map(j=>atCenter(anchor,j,area,stars,comets))
    .filter(r=>r&&required.every(i=>r.area.includes(i)))
    .sort((a,b)=>b.stars.length-a.stars.length);
}

const common=options=>options[0].filter(i=>options.every(h=>h.includes(i)));
// Lower bound for unstarred connectors. Within each house k cells
// contribute at least 1+...+k. Never add overlapping houses together.
function minimum(cells,stars=[],digit=10){
  return Math.max(...[box,col,i=>Math.floor(i/9)].map(unit=>{
    const count=Array(9).fill(0);
    return cells.reduce((sum,i)=>{
      const k=++count[unit(i)];
      return sum+k+Number(k>=digit&&stars.some(j=>unit(j)===unit(i)));
    },0);
  }));
}

// Flood each exit separately, stopping at stars. Any path to a first
// star crosses every intervening distance layer, even if it detours.
// A singleton layer is mandatory. A wider layer does not fix a cell.
export function approaches(anchor,blocked,stars,targets,comets,budget){
  const contacts=[],cuts=[];
  for(const exit of adj[anchor]){
    if(blocked.includes(exit))continue;
    const seen=new Set([anchor]),layers=[],must=[];
    let front=[exit];
    while(front.length){
      for(const i of front){
        seen.add(i);
        if(targets.includes(i))contacts.push({target:i,required:[anchor,...must,i]});
      }
      const blanks=front.filter(i=>!stars.includes(i));
      if(!blanks.length)break;
      layers.push(blanks);
      if(blanks.length===1)must.push(blanks[0]);
      const cost=layerCost(layers,must,stars,comets);
      if(cost>budget){
        cuts.push({exit,layers,cost});
        break;
      }
      front=[...new Set(blanks.flatMap(i=>adj[i]))].filter(i=>!seen.has(i)&&!blocked.includes(i));
    }
  }
  return {contacts,cuts};
}

function layerCost(layers,must,stars,comets){
  // A mandatory comet end may force a cell outside the traversed
  // layers. Never count its mate twice if it is already in a layer.
  const extra=[];
  for(const pair of comets)if(pair.some(i=>must.includes(i))){
    for(const i of pair)if(!stars.includes(i)&&!layers.some(h=>h.includes(i)))extra.push([i]);
  }
  const counts=Array(9).fill(0);
  let sum=0;
  for(const h of [...layers,...extra]){
    const b=box(h[0]);
    sum+=h.every(i=>box(i)===b)?++counts[b]:1;
  }
  // Each disjoint adjacent pair along the path costs at least 1+2.
  return Math.max(sum,layers.length+Math.floor(layers.length/2));
}

const withImages=(anchor,r,cells)=>[...new Set(cells.flatMap(i=>[i,anchor+r.opposite-i]))].sort((a,b)=>a-b);

// If the rotated path must overlap the original in at least two cells,
// some distinct pair on it swaps places (a half-turn fixes at most one).
// The midpoint of that pair determines the entire rotation.
function pathCenters(route,blocked,stars,comets){
  const anchor=route[0],spare=13-2*4-minimum(route.slice(1,-1));
  if(route.length-spare<2)return;
  const pairs=new Map();
  for(const [k,a] of route.entries())for(const b of route.slice(k+1)){
    const opposite=mirror(a,b,anchor);
    if(opposite<0)return;
    const images=route.map(i=>mirror(a,b,i));
    const conflict=images.find(i=>i<0||blocked.includes(i));
    const cost=minimum([...new Set([...route,...images])].filter(i=>!stars.includes(i)));
    pairs.set(opposite,{opposite,images,conflict,cost});
  }
  const viable=[...pairs.values()].filter(p=>p.conflict==null&&p.cost<=5);
  if(viable.length!==1||![...pairs.values()].some(p=>p.conflict==null&&p.cost>5))return;
  const area=all.filter(i=>!blocked.includes(i));
  const result=atCenter(anchor,viable[0].opposite,area,stars,comets);
  if(!result||result.area.length!==route.length||!route.every(i=>result.area.includes(i)))return;
  return {pairs:[...pairs.values()],result};
}

// Before testing a center for 15, bound the passage into box six.
// Each cell beyond the comet requires the whole corridor plus another
// blank in that box. The printed 3 is unavailable to the central box.
function exitCenters(blocked,stars,comets){
  const free=all.filter(i=>!blocked.includes(i));
  const pair=comets.find(h=>h.includes(42)&&h.includes(43));
  if(!pair)return;
  const edge=[...new Set(pair.flatMap(i=>adj[i]))].filter(i=>
    free.includes(i)&&!pair.includes(i)&&box(i)===box(42));
  // A connector is compulsory if deleting it disconnects the
  // printed sum from the comet and all its onward exits.
  const gates=free.filter(g=>{
    if(g===30||pair.includes(g)||edge.includes(g))return false;
    const near=connected(30,new Set(free.filter(i=>i!==g)));
    return pair.every(i=>!near.has(i))&&edge.every(i=>!near.has(i));
  });
  if(!edge.length||!gates.includes(40))return;
  const cost=Math.min(...edge.map(i=>minimum([...gates,...pair,i],[30],3)));
  if(cost<=15-3)return;
  const area=[...connected(30,new Set(free.filter(i=>!edge.includes(i))))].sort((a,b)=>a-b);
  const ends=area.filter(i=>area.includes(mirror(30,i,31)));
  const possible=ends.filter(i=>!pair.includes(i)||area.includes(mirror(30,i,40)));
  const room=possible.map(i=>atCenter(30,i,area,stars,comets)).filter(r=>r?.area.includes(31));
  return {room,ends,area,cost};
}

// A five needs two single stars. The first consumes four connectors
// in one box. Only three points remain to leave that box.
function fiveLimit(walls,stars,triples,comets){
  const singles=stars.filter(i=>!triples.includes(i));
  const first=approaches(6,walls,stars,singles,comets,13).contacts;
  if(first.length!==1||first[0].target!==21)return;
  const path=first[0].required;
  const cost=minimum(path.slice(1,-1));
  // The second single cannot branch off before the first: it would
  // itself be another possible first contact from the anchor.
  const other=singles.filter(i=>!sees(i,21));
  const next=approaches(21,[...walls,...path],stars,other,comets,13-cost).contacts;
  if(next.length!==1||next[0].target!==29)return;
  const cells=new Set([...path,...next[0].required]);
  for(const pair of comets)if(pair.some(i=>cells.has(i)))for(const i of pair)cells.add(i);
  const blanks=[...cells].filter(i=>!stars.includes(i));
  if(cost+minimum(blanks.filter(i=>!path.includes(i)))!==13)return;
  // A half-turn swaps the extremes of the bounding rectangle.
  const h=[...cells].sort((a,b)=>a-b);
  const columns=h.map(col);
  const sum=9*(Math.floor(h[0]/9)+Math.floor(h.at(-1)/9))+Math.min(...columns)+Math.max(...columns);
  const missing=sum-5;
  if(cells.has(missing))return;
  return {path,cost,cells:h,missing};
}

// The first two rows contain a mandatory pair above a horizontal
// triple. Locate the rotated triple, then check the offset pair below.
function sixLimit(walls,stars,triples,comets){
  const hits=approaches(6,walls,stars,triples,comets,16).contacts;
  if(hits.length!==1||hits[0].target!==12)return;
  const path=hits[0].required;
  if(path.length!==5||path[1]!==path[0]-1||path[2]!==path[1]+9||path[3]!==path[2]-1||path[4]!==path[3]-1)return;
  // R1C4 must remain free or R1C5 would be isolated.
  const blocked=[...walls,3,...stars.filter(i=>!path.includes(i))];
  const fourth=all.slice(27,36);
  const spare=16-minimum(path.slice(1,-1));
  // Pay at least one for the first cell in row four. Start from
  // any cell on the required path, counting only new connectors.
  for(const i of path){
    const outside=approaches(i,[...blocked,...path],[...stars,...fourth],fourth,comets,spare-1);
    if(outside.contacts.length)return;
  }
  const free=all.filter(i=>i<27&&!blocked.includes(i));
  const area=[...connected(6,new Set(free))].sort((a,b)=>a-b);
  const starts=area.filter(i=>col(i)<=6&&area.includes(i+1)&&area.includes(i+2));
  const ends=starts.filter(i=>col(i)>0&&area.includes(i+8)&&area.includes(i+9));
  if(ends.length!==1)return;
  const six=atCenter(6,ends[0]+8,area,stars,comets);
  if(!six||!path.every(i=>six.area.includes(i)))return;
  const core=withImages(6,six,path);
  if(six.area.length!==core.length+2)return;
  return {six,starts,upper:[core,six.area]};
}

// A Night's Tale, after assigning the two tens, 3 and 4.
// Only 5+6 could mix two remaining digits in 28. That leaves one
// connector, reaching at most R1C5, with no exit to the other stars.
export function opening(stars,triples,comets){
  const exits=adj[30].filter(i=>!stars.includes(i));
  if(exits.length!==1)return;
  const blocked=[15,30,...exits,36,44,59,...stars.filter(i=>i!==6&&sees(6,i))];
  const {contacts,cuts}=approaches(6,blocked,stars,stars,comets,16);
  const detour=cuts.find(c=>c.exit===7);
  if(!contacts.length||!detour)return;
  const corridor=common(contacts.map(c=>c.required));
  if(![5,14].every(i=>corridor.includes(i)))return;
  const routes=approaches(15,[...corridor,...exits,30,59],stars,triples.filter(i=>!sees(15,i)),comets,5).contacts;
  if(routes.length!==1)return;
  const route=routes[0].required;
  if(connected(15,new Set(route)).size!==route.length)return;
  const centers=pathCenters(route,[...corridor,...exits,...stars.filter(i=>!route.includes(i))],stars,comets);
  if(!centers)return;
  const thirteen=centers.result.area;
  const passage=exitCenters([...corridor,...thirteen,...stars.filter(i=>i!==30)],stars,comets);
  if(!passage)return;
  const {room}=passage;
  // Two cells total at most 3+9. The other center forces both images.
  const large=room.filter(r=>r.area.length>=3);
  if(large.length!==1||large[0].area.length!==4||withImages(30,large[0],[30,...exits]).length!==4)return;
  const fifteen=large[0].area;
  const walls=[...blocked,...thirteen,...fifteen];
  const five=fiveLimit(walls,stars,triples,comets);
  if(!five)return;
  // A seven needs a single. Check the first contact with just 7
  // left over, then the distance to any compatible single.
  const short=approaches(6,walls,stars,stars,comets,7).contacts;
  if(short.length!==1||!triples.includes(short[0].target))return;
  const first=short[0].required,partner=short[0].target;
  if(connected(6,new Set(first)).size!==first.length)return;
  const singles=stars.filter(i=>!triples.includes(i)&&!walls.includes(i)&&!sees(i,partner));
  const distance=(a,b)=>Math.abs(col(a)-col(b))+Math.abs(Math.floor(a/9)-Math.floor(b/9));
  if(singles.some(i=>minimum(first.slice(1,-1))+Math.min(...first.map(j=>distance(i,j)))-1<=7))return;
  const top=sixLimit(walls,stars,triples,comets);
  if(!top)return;
  return {corridor,detour,route,centers,room,passage,five,first,thirteen,fifteen,...top};
}

// Set iteration also visits the newly forced partners.
function closePairs(anchor,r,cells,comets){
  for(const i of cells){
    cells.add(anchor+r.opposite-i);
    for(const [a,b] of comets){
      if(i===a)cells.add(b);
      if(i===b)cells.add(a);
    }
  }
}

// Every legal region contains the images and comet partners of its
// stars, plus each bottleneck separating any of those cells.
function mandatory(anchor,r,seed,comets){
  const must=new Set(seed);
  for(;;){
    const n=must.size;
    closePairs(anchor,r,must,comets);
    for(const x of r.area)if(!must.has(x)){
      const free=new Set(r.area);
      free.delete(x);
      const seen=connected(anchor,free);
      if([...must].some(i=>!seen.has(i)))must.add(x);
    }
    if(n===must.size)return [...must].sort((a,b)=>a-b);
  }
}

// Within one center, discard a cell if its required partners and
// connecting cells already exceed the sum. Recompute bottlenecks after
// each cut. No branching over subsets of optional cells.
function tighten(anchor,r,digit,total,comets){
  const budget=total-r.stars.length*digit;
  const fits=h=>minimum(h.filter(i=>!r.stars.includes(i)),r.stars,digit)<=budget;
  for(;;){
    if(!fits(r.core))return;
    const area=r.area.filter(i=>r.core.includes(i)||
      fits(mandatory(anchor,r,[...r.core,i],comets)));
    if(area.length===r.area.length)return r;
    const next=atCenter(anchor,r.opposite,area,r.stars,comets);
    if(!next||next.stars.length!==r.stars.length)return;
    r={...next,core:mandatory(anchor,next,r.stars,comets)};
  }
}

function borders(anchor,rooms,digit,total,comets){
  const results=[];
  for(const room of rooms){
    const r=tighten(anchor,room,digit,total,comets);
    if(!r)continue;
    const extra=r.area.filter(i=>!r.core.includes(i));
    // The core and the maximum are exhaustive only when the entire
    // difference is one orbit. Fail closed on a less constrained puzzle.
    if(extra.length>1&&(extra.length!==2||extra[0]+extra[1]!==anchor+r.opposite))return [];
    for(const h of extra.length?[r.core,r.area]:[r.core]){
      if(9*(h.length-r.stars.length)+digit*r.stars.length<total)continue;
      if(connected(anchor,new Set(h)).size===h.length)results.push(h);
    }
  }
  return results;
}

function roomsFor(anchor,seed,blocked,stars,comets){
  const walls=[...blocked,...stars.filter(i=>!seed.includes(i))];
  return reach(anchor,walls,stars,comets,seed)
    .map(r=>({...r,core:mandatory(anchor,r,seed,comets)}));
}

// Flood through stars for free. This deliberately ignores digit conflicts:
// even the most generous route cannot use fewer unstarred connectors.
function connectorLayers(anchor,blocked,stars,limit){
  const seen=new Set(blocked),layers=[];
  let front=new Set([anchor]);
  for(let k=0;k<=limit&&front.size;k++){
    const next=new Set();
    for(const i of front){
      seen.add(i);
      for(const j of adj[i])if(!seen.has(j)&&!front.has(j)){
        if(stars.includes(j))front.add(j);
        else next.add(j);
      }
    }
    layers.push([...front]);
    front=next;
  }
  return layers;
}

// Remove every blank whose inclusion would force an over-budget set of
// connecting cells. Only the remaining local component can hold images.
function tenRooms(anchor,seed,blocked,stars,comets){
  const digit=seed.length,budget=10-digit*digit;
  let area=all.filter(i=>!blocked.includes(i)&&(!stars.includes(i)||seed.includes(i)));
  for(;;){
    const part=connected(anchor,new Set(area));
    if(seed.some(i=>!part.has(i)))return [];
    const gates=new Map();
    for(const i of part)if(i!==anchor){
      const free=new Set(part);
      free.delete(i);
      gates.set(i,connected(anchor,free));
    }
    const keep=area.filter(i=>{
      if(!part.has(i))return false;
      const must=new Set([...seed,i]);
      for(const j of must){
        for(const [x,side] of gates)if(!side.has(j))must.add(x);
        for(const pair of comets)if(pair.includes(j))for(const x of pair)must.add(x);
      }
      return [...must].every(x=>part.has(x))&&
        minimum([...must].filter(x=>!seed.includes(x)),seed,digit)<=budget;
    });
    if(keep.length===area.length)break;
    area=keep;
  }
  if(anchor===44){
    // The 2 at the right edge brings its comet partner. Only two
    // exits from that domino lead to the second star. Once either
    // is taken, no two adjacent extra cells fit the remaining sum.
    if(!seed.includes(61)||!comets.some(p=>p.includes(44)&&p.includes(53)))return [];
    const exits=adj[53].filter(i=>i!==44&&area.includes(i));
    if(exits.length!==2||!exits.every(i=>adj[i].includes(61))||
       adj[44].some(i=>i!==53&&area.includes(i)&&adj[i].some(j=>j!==44&&area.includes(j))))return [];
    const possible=new Set();
    for(const i of exits){
      if(budget-minimum([53,i],seed,digit)>=3)return [];
      const core=[...seed,53,i];
      for(const x of [...core,...core.flatMap(j=>adj[j])]){
        const blanks=[...new Set([...core,x])].filter(j=>!seed.includes(j));
        if(area.includes(x)&&minimum(blanks,seed,digit)<=budget)possible.add(x);
      }
    }
    area=[...possible];
  }
  return roomsFor(anchor,seed,all.filter(i=>!area.includes(i)),stars,comets);
}

function forty(blocked,stars,triples,comets){
  const singles=h=>h.filter(i=>!triples.includes(i));
  const layers=connectorLayers(59,blocked,stars,40-3*5-3*7);
  const near=singles(layers.flat().filter(i=>stars.includes(i)));
  // At most one more single in row seven can share 5 and 7 with R7C6.
  if(near.filter(i=>Math.floor(i/9)!==6).length>=2)return;
  const free=stars.filter(i=>!blocked.includes(i)&&!sees(i,59));
  const lone=singles(free);
  if(lone.some(i=>lone.some(j=>!sees(i,j))))return;
  const groups=[];
  for(const i of free)for(const j of free){
    if(i>=j||sees(i,j))continue;
    groups.push([i,j,59].sort((a,b)=>a-b));
  }
  const seven=[],nine=[],excluded=[];
  for(const seed of groups){
    for(const r of roomsFor(59,seed,blocked,stars,comets)){
      if(singles(seed).length)seven.push(r);
      else{
        const cost=minimum(r.core.filter(i=>!stars.includes(i)));
        if(cost>13)excluded.push({...r,cost});
        else nine.push(r);
      }
    }
  }
  if(!seven.length||!nine.length)return;
  return {layers,near,lone,seven,nine,excluded};
}

// The only route to the right crosses four consecutive bottom cells.
// Their images must fit in row one. The resulting column sum bounds
// the whole galaxy, without choosing a rotation center first.
function northernGroup(fixed,nineWall,required,stars,comets){
  const blocked=[...fixed,...nineWall];
  const free=all.filter(i=>!blocked.includes(i));
  const bridge=[73,74,75,76];
  if(!bridge.every(x=>{
    const part=connected(4,new Set(free.filter(i=>i!==x)));
    return [...part].every(i=>col(i)<6);
  }))return;
  const starts=free.filter(i=>i<=5&&bridge.every((_,k)=>free.includes(i+k)));
  if(!starts.length)return;
  const maxCol=Math.max(...starts)+bridge.length-1+col(bridge[0]);
  if(maxCol>=6)return;
  const part=connected(4,new Set(free.filter(i=>col(i)<=maxCol)));
  const ends=[...part].filter(j=>required.every(i=>part.has(mirror(4,j,i)))).sort((a,b)=>a-b);
  // Row two can only be crossed in the first three columns. Project
  // the known 40 cells back onto the three vertical edges to row three.
  const crossings=all.filter(i=>part.has(i)).filter(i=>i>=9&&i<18&&part.has(i+9));
  if(!crossings.length)return;
  const cuts=[],short=[],possible=[];
  for(const j of ends){
    const wall=crossings.map(i=>[i,i+9].find(x=>nineWall.includes(mirror(4,j,x))));
    if(wall.every(i=>i!=null)){
      cuts.push({j,wall,images:wall.map(i=>mirror(4,j,i))});
      continue;
    }
    // Even ignoring connectivity, a star needs a free rotation partner.
    const available=stars.filter(i=>part.has(i)&&part.has(mirror(4,j,i)));
    if(available.length<6)short.push({j,available});
    else possible.push(j);
  }
  if(possible.length!==1||short.length!==1)return;
  const north=atCenter(4,possible[0],[...part],stars,comets);
  if(!north||!required.every(i=>north.area.includes(i))||north.stars.length!==7)return;
  return {north,bridge,starts,ends,cuts,short:short[0]};
}

// Three different digits are left in row three. Two already occur in
// the north, so the two peers of the outside star must both be north.
function splitStars(remaining,triples,north){
  const single=remaining.filter(i=>!triples.includes(i));
  const rowThree=single.filter(i=>Math.floor(i/9)===2);
  const outside=rowThree.filter(i=>!north.area.includes(i));
  if(rowThree.length!==3||outside.length!==1)return;
  const forced=[...new Set([...rowThree.filter(i=>!outside.includes(i)),29,mirror(4,north.opposite,3)])];
  if(forced.length!==4||!forced.every(i=>single.includes(i)&&north.stars.includes(i)))return;
  const digits=[5,7,8];
  const groups=digits.filter(d=>digits.filter(x=>x!==d).reduce((n,x)=>n+x%3,0)===forced.length);
  if(groups.length!==1||groups[0]!==7)return;
  const left=north.stars;
  const right=remaining.filter(i=>!left.includes(i));
  if(!left.every(i=>remaining.includes(i))||right.length!==3||!right.includes(outside[0])||
     right.filter(i=>triples.includes(i)).length!==2||right.some(i=>right.some(j=>i!==j&&sees(i,j))))return;
  return {forced,rowThree,left,right,digit:groups[0]};
}

// The top horizontal triple rotates into a horizontal run starting
// at the image of R1C5. Only test endpoints of runs that actually fit.
function topEnds(free,required){
  return all.filter(j=>col(j)<=6&&[2,3,4,...required].every(i=>free.has(mirror(4,j,i))));
}

// With the comet excluded, the left vertical passage is the only
// route to six stars. Each possible image of that passage lies on the
// far side of an entire column of unavailable cells.
function bridgeCuts(fixed,stars,comets){
  if(!comets.some(p=>p.includes(29)&&p.includes(38)))return;
  const free=new Set(all.filter(i=>![...fixed,29,38].includes(i)));
  const passage=[28,37,46];
  const stops=passage.map(i=>{
    const open=new Set(free);
    open.delete(i);
    const near=connected(4,open);
    return stars.filter(j=>near.has(j));
  });
  if(stops.some(h=>h.length>=6))return;
  const ends=topEnds(free,passage);
  const cuts=[];
  for(const j of ends){
    const target=mirror(4,j,46);
    const wall=[[47,56,65,74],[48,57,66,75]].find(line=>{
      if(line.some(i=>free.has(mirror(4,j,i))))return false;
      const open=new Set(free);
      for(const i of line)open.delete(i);
      return !connected(4,open).has(target);
    });
    if(!wall)return;
    cuts.push({j,target,wall,images:wall.map(i=>mirror(4,j,i))});
  }
  if(!cuts.length)return;
  return {passage,stops,cuts};
}

// Under 7, the two pairs force a 9 into the same galaxy. Apart from
// R8C3 the remaining triples occupy just row one and the middle box.
function joinedPairs(blocked,triples){
  const free=new Set(all.filter(i=>!blocked.includes(i)));
  const available=triples.filter(i=>free.has(i));
  const outside=available.filter(i=>i>=9&&box(i)!==4);
  if(outside.length!==1||outside[0]!==65)return;
  const ends=topEnds(free,[29,38]);
  const pair=ends.filter(j=>[49,50].every(i=>free.has(mirror(4,j,i))));
  if(pair.length!==1)return;
  const opposite=pair[0],conflict=mirror(4,opposite,outside[0]);
  if(free.has(conflict))return;
  return {available,ends,opposite,conflict};
}

export function grouping(stars,triples,comets){
  const start=opening(stars,triples,comets);
  if(!start)return;
  const {thirteen,fifteen,upper}=start;
  const fixed=[...fifteen,...thirteen,...common(upper),36,44,53,59];
  const bridge=bridgeCuts(fixed,stars,comets);
  if(!bridge)return;
  const reservedNorth=[2,3,4,29,38];
  const bottom=forty([...fixed.filter(i=>i!==59),...reservedNorth],stars,triples,comets);
  if(!bottom)return;
  const sevenWall=common(bottom.seven.map(r=>r.core)),nineWall=common(bottom.nine.map(r=>r.core));
  if(![25,33,51].every(i=>sevenWall.includes(i))||![49,59,65].every(i=>nineWall.includes(i)))return;
  // A 7 at the bottom would force two unequal pairs into one galaxy.
  // Four triples exceed the 5+8 quota, so that galaxy must contain 9.
  const joined=joinedPairs([...fixed,...sevenWall],triples);
  if(!joined)return;
  const geometry=northernGroup(fixed,nineWall,reservedNorth,stars,comets);
  if(!geometry)return;
  const upperGroup=geometry.north;
  const walls=a=>[...fixed.filter(i=>i!==a&&(a!==44||i!==53)),...reservedNorth,...nineWall];
  const targets=stars.filter(i=>!triples.includes(i)&&!fixed.includes(i)&&!reservedNorth.includes(i));
  const partners=a=>[...new Set(approaches(a,walls(a),stars,targets,comets,6).contacts.map(c=>c.target))];
  const left=partners(36),right=partners(44);
  const cut=left.map(i=>{
    const image=mirror(4,upperGroup.opposite,i);
    const kept=upperGroup.stars.filter(j=>j!==i&&j!==image);
    return {i,image,kept};
  });
  if(!cut.length||cut.some(c=>!reservedNorth.includes(c.image)&&c.kept.length>=6))return;
  const eastRooms=right.flatMap(i=>tenRooms(44,[44,i],walls(44),stars,comets));
  const east=borders(44,eastRooms,2,10,comets);
  if(east.length!==1||!east[0].includes(61))return;
  const taken=[...fixed,...nineWall,...east[0]];
  const split=splitStars(stars.filter(i=>!taken.includes(i)),triples,upperGroup);
  if(!split||!split.right.includes(50))return;
  const exits=adj[50].filter(i=>!taken.includes(i));
  if(exits.length!==1)return;
  const nines=borders(59,bottom.nine,9,40,comets);
  const south=nines.filter(h=>!h.includes(exits[0]));
  const required=withImages(4,upperGroup,split.left);
  const westRooms=tenRooms(36,[36],[...fixed.filter(i=>i!==36),...required,...nineWall],stars,comets);
  const west=borders(36,westRooms,1,10,comets);
  if(!south.length||!west.length)return;
  return {start,right,eastRooms,westRooms,bridge,geometry,north:upperGroup,joined,bottom,nines,cut,split,exit:exits[0],
    areas:{6:upper,15:[thirteen],30:[fifteen],36:west,44:east,59:south}};
}
