// Compare neighboring whisper segments. Only include edges with at least
// one visible endpoint. Covered cells have no fixed values or player notes.
export function mapWhispers(rules,houses,progress,state,cols,budget=30000){
  const visible=i=>progress.visible[i]===true;
  const exits=new Set(rules.filter(r=>r.type==='map_grid').flatMap(r=>r.fogEntries));
  const {values,candidates}=state;
  const list=i=>values[i]?[values[i]]:candidates[i];
  const name=i=>'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1);
  const edges=[];
  for(const {type,cells} of rules)if(type==='whisper'){
    for(let j=1;j<cells.length;j++){
      const a=cells[j-1],b=cells[j];
      if((visible(a)||visible(b))&&list(a)?.length&&list(b)?.length&&
        (!values[a]||!values[b]))edges.push([a,b]);
    }
  }
  const peers=(i,j)=>houses.some(h=>h.cells.includes(i)&&h.cells.includes(j));
  for(const [k,edge] of edges.entries()){
    for(const other of edges.slice(k+1)){
      if(!edge.some(i=>other.some(j=>peers(i,j))))continue;
      const cells=[...new Set([...edge,...other])];
      const order=cells.slice().sort((a,b)=>list(a).length-list(b).length);
      const earlier=order.map((i,k)=>order.slice(0,k).map(j=>({
        j,unique:peers(i,j),whisper:[edge,other].some(e=>e.includes(i)&&e.includes(j))
      })));
      const path=new Map(),solutions=[];
      function visit(k){
        if(k===order.length){solutions.push(new Map(path));return;}
        const i=order[k];
        for(const d of list(i)){
          if(--budget<0)return;
          if(earlier[k].some(({j,unique,whisper})=>
            (unique&&path.get(j)===d)||(whisper&&Math.abs(path.get(j)-d)<5)))continue;
          path.set(i,d);
          visit(k+1);
          path.delete(i);
        }
      }
      visit(0);
      if(budget<0)return null;
      if(!solutions.length)continue;
      for(const cell of cells){
        if(values[cell]||progress.cells[cell]?.value!=null)continue;
        const before=list(cell),keep=before.filter(d=>solutions.some(p=>p.get(cell)===d));
        const fogEntry=!visible(cell);
        if(keep.length===before.length||fogEntry&&(!exits.has(cell)||keep.length!==1))continue;
        const sources=cells.filter(i=>i!==cell&&visible(i));
        const cases=solutions.length<=4?'按 '+cells.map(name).join('、')+' 的顺序，只剩 '+
          solutions.map(p=>'（'+cells.map(i=>p.get(i)).join('，')+'）').join('、')+'。':
          '共剩 '+solutions.length+' 种组合。';
        return {method:'map_whispers',cell,level:3,adventure:true,fogEntry,
          sources,before,remaining:keep,removed:before.filter(d=>!keep.includes(d)),
          placement:keep.length===1,proofDomains:{[cell]:before},
          reason:'分别列出 '+[edge,other].map(e=>e.map(name).join(' 和 ')).join('、')+
            ' 相差至少 5 的配对，去掉同行、同列或同宫出现重复数字的组合。'+cases};
      }
    }
  }
  return null;
}
