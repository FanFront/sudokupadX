// For a fixed half-turn, every legal connected galaxy through the anchor
// is a subset of this fixed point. No boundary search or digit trial.
const all=Array.from({length:81},(_,i)=>i);
const adj=all.map(i=>[i-9,i+9,i-1,i+1].filter(j=>j>=0&&j<81&&Math.abs(i%9-j%9)<=1));
const col=i=>i%9;
const box=i=>3*Math.floor(i/27)+Math.floor(col(i)/3);
const sees=(a,b)=>col(a)===col(b)||Math.floor(a/9)===Math.floor(b/9)||box(a)===box(b);

export function reach(anchor,blocked,stars,comets){
  const stop=new Set(blocked),mate=[];
  for(const [i,j] of comets){mate[i]=j;mate[j]=i;}
  const results=[];
  for(const opposite of all){
    if(stop.has(opposite))continue;
    const flip=all.map(i=>{
      const j=anchor+opposite-i;
      return j>=0&&j<81&&col(j)+col(i)===col(anchor)+col(opposite)?j:-1;
    });
    let free=new Set(all.filter(i=>!stop.has(i)));
    while(free.has(anchor)){
      const connected=new Set([anchor]);
      for(const i of connected)for(const j of adj[i])if(free.has(j))connected.add(j);
      const keep=new Set([...connected].filter(i=>connected.has(flip[i])&&
        (mate[i]==null||connected.has(mate[i]))));
      if(keep.size===free.size)break;
      free=keep;
    }
    if(free.has(anchor))results.push({opposite,area:[...free].sort((a,b)=>a-b),stars:stars.filter(i=>free.has(i))});
  }
  return results.sort((a,b)=>b.stars.length-a.stars.length);
}

const common=options=>options[0].filter(i=>options.every(h=>h.includes(i)));
const disjoint=(a,b)=>!a.some(i=>b.includes(i));
const canHoldNine=triples=>triples.some(a=>triples.some(b=>!sees(a,b)&&
  triples.some(c=>!sees(a,c)&&!sees(b,c))));

// Work only with local clues. The early sums have compatible footprints
// when they are disjoint and leave an exit for the star at R1C5.
export function grouping(candidates,stars,triples,comets){
  const [fifteen,thirteen,top,right,left,bottom]=candidates;
  const pairs=fifteen.flatMap(a=>thirteen.filter(b=>disjoint(a,b)).map(b=>[a,b]));
  const upper=top.filter(h=>![3,5,13].every(i=>h.includes(i))&&pairs.some(p=>disjoint(p.flat(),h)));
  const compatible=pairs.filter(p=>upper.some(h=>disjoint(p.flat(),h)));
  if(compatible.length!==1||!upper.length)return;
  const fixed=[...compatible[0].flat(),...common(upper),36,44,53,59];
  const north=extra=>reach(4,[...fixed,...extra],stars,comets).filter(r=>r.area.includes(2));
  // R1C5 and R1C3 are different. Among 5,7,8,9 even the two
  // smallest multiplicities require six starred cells in this galaxy.
  const withoutBridge=north([29]);
  if(!withoutBridge.length||withoutBridge[0].stars.length>=6)return;
  const open=bottom.filter(h=>!h.includes(29));
  const sevens=open.filter(h=>h.includes(25)),nines=open.filter(h=>!h.includes(25));
  if(!sevens.length||!nines.length)return;
  const sevenWall=common(sevens),nineWall=common(nines);
  if(![25,33,51].every(i=>sevenWall.includes(i))||![49,59,65].every(i=>nineWall.includes(i)))return;
  // A 7 at the bottom would force two unequal pairs into one galaxy.
  // Four triples exceed the 5+8 quota, so that galaxy must contain 9.
  const joined=north(sevenWall).filter(r=>[29,49,50].every(i=>r.area.includes(i)));
  if(joined.length!==1||canHoldNine(joined[0].stars.filter(i=>triples.includes(i))))return;
  const viable=north(nineWall).filter(r=>r.stars.length>=6);
  if(viable.length!==1||viable[0].stars.includes(25))return;
  const twos=left.filter(h=>h.some(i=>i!==36&&stars.includes(i)));
  const cut=twos.map(h=>({h,best:north([...nineWall,...h])[0]}));
  if(!cut.length||cut.some(c=>!c.best||c.best.stars.length>=6))return;
  const east=right.filter(h=>h.includes(61));
  if(east.length!==1)return;
  const reserved=[...fixed,...nineWall,...east[0],2,3,4,29,38];
  const small=reach(25,reserved,stars,comets).filter(r=>r.stars.length>=3);
  if(small.length!==1||small[0].stars.length!==3||![25,33,50].every(i=>small[0].stars.includes(i)))return;
  // R3C8 must retain its opposite. In the north all seven available
  // stars are needed for 5 and 8, so their images are mandatory too.
  const south=nines.filter(h=>!h.includes(small[0].opposite));
  const required=viable[0].stars.flatMap(i=>[i,4+viable[0].opposite-i]);
  const west=left.filter(h=>disjoint(h,required));
  if(!south.length||!west.length)return;
  return {pairs,withoutBridge,north:viable[0],joined:joined[0],sevens,nines,cut,small:small[0],
    areas:{6:upper,15:[compatible[0][1]],30:[compatible[0][0]],36:west,44:east,59:south}};
}
