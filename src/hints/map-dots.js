// A legal black dot can still exhaust another square in the same house.
// Keep all pairs that admit at least one placement for every other cell.
export function mapDotHint(rules,houses,progress,state,cols){
  const {values,candidates}=state;
  const exits=new Set(rules.filter(r=>r.type==='map_grid').flatMap(r=>r.fogEntries));
  const list=i=>values[i]?[values[i]]:candidates[i];
  const name=i=>'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1);
  for(const {type,cells:[a,b],dot} of rules){
    if(type!=='kropki'||dot!=='black'||(!progress.visible[a]&&!progress.visible[b])||
      !list(a)?.length||!list(b)?.length)continue;
    const common=houses.filter(h=>h.cells.includes(a)&&h.cells.includes(b));
    const witnesses=new Set(common.flatMap(h=>h.cells).filter(i=>i!==a&&i!==b&&
      progress.visible[i]&&candidates[i]?.length));
    const pairs=[],excluded=[];
    for(const x of list(a))for(const y of list(b)){
      if(Math.max(x,y)!==2*Math.min(x,y))continue;
      const other=[...witnesses].find(i=>candidates[i].every(d=>d===x||d===y));
      if(other===undefined)pairs.push([x,y]);
      else excluded.push({x,y,other});
    }
    if(!pairs.length)continue;
    if(!progress.visible[a]||!progress.visible[b]){
      const [cell,lit]=progress.visible[a]?[b,a]:[a,b];
      if(!exits.has(cell)||progress.cells[cell]?.value!=null)continue;
      const before=list(cell),keep=before.filter(d=>pairs.some(pair=>pair[cell===a?0:1]===d));
      if(keep.length!==1)continue;
      const sources=[...new Set([lit,...excluded.map(e=>e.other),
        ...state.peers[cell].map(p=>p.source)])];
      const reason=name(lit)+' 的候选为 '+list(lit).join('、')+'。黑点两侧必须成两倍关系，'+
        '再排除已占用的数字，可行配对只剩 '+pairs.map(p=>'（'+p.join('，')+'）').join('、')+
        '，雾格只能填 '+keep[0]+'。';
      return {method:'kropki',level:3,adventure:true,cell,before,remaining:keep,
        placement:true,fogEntry:true,removed:before.filter(d=>!keep.includes(d)),sources,reason};
    }
    if(!excluded.length)continue;
    for(const [k,cell] of [a,b].entries()){
      if(values[cell])continue;
      const before=list(cell),keep=before.filter(d=>pairs.some(pair=>pair[k]===d));
      if(before.length===keep.length)continue;
      const sources=[...new Set([k?a:b,...excluded.map(r=>r.other)])];
      const reason='黑点两端必须成两倍关系。'+excluded.map(({x,y,other})=>
        '若 '+name(a)+' 填 '+x+'、'+name(b)+' 填 '+y+'，'+name(other)+
        ' 的候选 '+list(other).join('、')+' 就会全部被占用。').join('')+
        '所以可行配对只剩 '+pairs.map(p=>'（'+p.join('，')+'）').join('、')+'。';
      return {method:'kropki',level:3,adventure:true,cell,before,remaining:keep,
        placement:keep.length===1,removed:before.filter(d=>!keep.includes(d)),
        sources,reason,proofDomains:{[cell]:before}};
    }
  }
  return null;
}
