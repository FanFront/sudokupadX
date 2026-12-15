// Portal Fillomino. Branch on the boundary of a component anchored by
// an existing clue, then partition leftover cells, including regions with
// no printed clue. No result survives an exhausted search budget.
const portal=Array.from({length:30},(_,i)=>(20+Math.floor(i/6))*50+36+i%6);
const border=portal.map((_,i)=>[i-6,i+6,i%6?i-1:-1,i%6!==5?i+1:-1]
  .filter(j=>j>=0&&j<30).reduce((m,j)=>m|1<<j,0));
const idx=b=>31-Math.clz32(b);
const edge=portal.reduce((m,_,i)=>i%6===5?m|1<<i:m,0);
function count(m){let n=0;for(;m;m&=m-1)n++;return n;}
export function portalSupport(given,budget=400000){
  const known=given.reduce((m,d,i)=>d?m|1<<i:m,0);
  const same=Array(10).fill(0);
  given.forEach((d,i)=>{if(d)same[d]|=1<<i;});
  let common=null,total=0;
  const placed=given.slice();
  function cover(used,edgeDigits,forbidden){
    if(--budget<0)return;
    const pending=known&~used;
    if(used===(1<<30)-1){
      total++;
      if(!common)common=placed.slice();
      else placed.forEach((v,i)=>{if(common[i]!==v)common[i]=0;});
      return;
    }
    // Start with the smallest pending component.
    const empty=((1<<30)-1)&~used;
    if(!pending&&count(empty)>9){budget=-1;return;}
    const low=pending?same.findIndex(m=>m&pending):1;
    const high=pending?low:count(empty);
    for(let d=low;d<=high&&budget>=0;d++){
    const anchor=pending?pending&same[d]:empty;
    const first=anchor&-anchor;
    const blocked=used|(known&~same[d])|forbidden[d]|(edgeDigits&1<<d?edge:0);
    if(first&blocked)continue;
    function grow(region,around,skipped,size){
      if(--budget<0||count(region&edge)>1)return;
      const required=around&same[d]&~region;
      if(required&(skipped|blocked)||size+count(required)>d)return;
      if(size===d){
        if(required)return;
        const next=forbidden.slice();
        next[d]|=around;
        for(let m=region;m;m&=m-1)placed[idx(m&-m)]=d;
        cover(used|region,edgeDigits|(region&edge?1<<d:0),next);
        for(let m=region;m;m&=m-1)placed[idx(m&-m)]=given[idx(m&-m)];
        return;
      }
      const choices=required||(around&~(region|blocked|skipped));
      if(!choices)return;
      const b=choices&-choices;
      grow(region|b,around|border[idx(b)],skipped,size+1);
      if(!required)grow(region,around,skipped|b,size);
    }
    grow(first,border[idx(first)],0,1);
    }
  }
  cover(0,0,Array(10).fill(0));
  return budget<0||!total?null:{common,total};
}
export function portalHint(puzzle,g){
  if(!portal.every(i=>g.visible[i]))return null;
  const given=portal.map(i=>Number(puzzle.cells[i].given??g.cells[i].value)||0);
  if(given.every(Boolean)||given.some(d=>!Number.isInteger(d)||d<0||d>9))return null;
  const result=portalSupport(given);
  if(!result)return null;
  const k=result.common.findIndex((d,i)=>d&&!given[i]);
  if(k<0)return null;
  const d=result.common[k];
  return {method:'map_portal',cell:portal[k],level:4,adventure:true,placement:true,
    before:[],remaining:[d],removed:[],sources:portal.filter((_,i)=>given[i]===d),
    reason:'从已有数字向上下左右扩展同数区域。每块大小等于数字，同数块不能共边，最右列还要互不重复。整块通道共有 '+
      result.total+' 种可行排法，每种都把目标格划入大小为 '+d+' 的区域。'};
}
