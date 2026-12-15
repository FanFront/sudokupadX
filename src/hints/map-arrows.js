// Join one or two exposed arrows with adjoining thermometer stems.
// A single covered predecessor has no known value: use the full local
// domain minus visible peers. Never expose that cell as a witness.
export function mapArrows(active,houses,progress,state,cols,add){
  const visible=i=>progress.visible[i]===true;
  const {values,candidates}=state;
  const exits=new Set(active.filter(r=>r.type==='map_grid').flatMap(r=>r.fogEntries));
  // A shaft may run into fog at both ends. Use only its exposed
  // consecutive segment and immediately adjoining entry square. The
  // unseen sum is bounded by 9, never read from a hidden circle.
  const exposed=cells=>cells.slice(1).every(visible)||
    (cells.slice(0,-1).every(visible)&&candidates[cells.at(-1)]?.length)||(
    cells.length>=4&&!visible(cells[0])&&exits.has(cells.at(-1))&&
    cells.slice(1,-1).every(visible)&&cells.every(i=>values[i]||candidates[i]?.length));
  const arrows=active.filter(r=>r.type==='arrow'&&exposed(r.cells)&&
    r.cells.some(i=>!values[i]));
  const stems=[];
  for(const r of active)if(r.type==='thermo'){
    for(let j=0;j<r.cells.length;){
      if(!visible(r.cells[j])){j++;continue;}
      const start=Math.max(0,j-1);
      while(j<r.cells.length&&visible(r.cells[j]))j++;
      if(j-start>=2)stems.push({cells:r.cells.slice(start,j)});
    }
  }
  const adjacent=(a,b)=>houses.some(h=>h.cells.includes(a)&&h.cells.includes(b));
  let budget=90000;
  for(const [k,first] of arrows.entries()){
    const others=arrows.slice(k+1).filter(r=>first.cells.slice(1).some(i=>
      r.cells.slice(1).some(j=>adjacent(i,j))));
    for(const second of [...others,null]){
      const group=second?[first,second]:[first];
      const cells=new Set(group.flatMap(r=>r.cells));
      const lines=stems.filter(r=>r.cells.some(i=>cells.has(i)));
      if(!lines.length&&!second){
        const crossing=stems.find(r=>r.cells.length>=4&&r.cells.every(visible)&&
          r.cells.length+cells.size<=12&&r.cells.filter(i=>first.cells.some(j=>adjacent(i,j))).length>=3);
        if(crossing)lines.push(crossing);
      }
      for(const line of lines)for(const i of line.cells)cells.add(i);
      const core=[...cells];
      // Include tightly restricted neighbors such as a pair in the same
      // row as an incoming bulb. Ignoring other neighbors is conservative.
      for(const h of houses){
        if(!h.cells.some(i=>core.includes(i)))continue;
        for(const i of h.cells)if(cells.size<12&&visible(i)&&candidates[i]?.length<=2)
          cells.add(i);
      }
      if(cells.size>12)continue;
      const list=i=>values[i]?[values[i]]:candidates[i];
      if([...cells].some(i=>!list(i)?.length))continue;
      const order=[...cells].sort((a,b)=>list(a).length-list(b).length);
      const peers=order.map((i,k)=>order.slice(0,k).filter(j=>adjacent(i,j)));
      const support=new Map(order.map(i=>[i,new Set()]));
      const path=new Map();
      function valid(){
        for(const {cells:[head,...shaft]} of group){
          let lo=0,hi=0;
          for(const i of shaft){
            lo+=path.get(i)??list(i)[0];
            hi+=path.get(i)??list(i).at(-1);
          }
          if((path.get(head)??list(head).at(-1))<lo||
             (path.get(head)??list(head)[0])>hi)return false;
        }
        for(const {cells} of lines){
          let min=0;
          for(const i of cells){
            const d=path.get(i)??list(i).find(d=>d>min);
            if(!d||d<=min)return false;
            min=d;
          }
        }
        return true;
      }
      // An otherwise valid arrow sum may leave a digit nowhere to go
      // in a crossing house. Precompute the positions that can be blocked.
      const checks=[];
      if(group.length===1){
        const touched=houses.filter(h=>h.cells.some(i=>core.includes(i)));
        const near=new Set(touched.flatMap(h=>h.cells));
        for(const h of houses){
          if(!h.cells.some(i=>near.has(i)))continue;
          const local=[];
          for(let d=1;d<=h.n;d++){
            if(h.cells.some(i=>values[i]===d))continue;
            const spots=h.cells.filter(i=>candidates[i]?.includes(d)&&!stems.some(
              s=>s.cells[0]===i&&values[s.cells[1]]&&values[s.cells[1]]<=d));
            if(!spots.length)continue;
            const blockers=spots.map(i=>order.filter(j=>j!==i&&list(j).includes(d)&&adjacent(i,j)));
            if(spots.filter((i,k)=>!cells.has(i)&&!blockers[k].length).length>1)continue;
            local.push({h,d,spots,blockers});
          }
          if(local.length)checks.push(local);
        }
      }
      const blocked=new Map();
      let count=0;
      function visit(k){
        if(k===order.length){
          for(const local of checks){
            const forced=new Map();
            for(const {h,d,spots,blockers} of local){
              const places=spots.filter((i,k)=>path.has(i)?path.get(i)===d:
                blockers[k].every(j=>path.get(j)!==d));
              if(places.length>1)continue;
              if(places.length&&!forced.has(places[0])){
                forced.set(places[0],d);
                continue;
              }
              const label=h.description+(places.length?
                '的 '+forced.get(places[0])+' 和 '+d+' 只能填在同一格':'没有位置放 '+d);
              if(!blocked.has(label))blocked.set(label,spots);
              return;
            }
          }
          count++;
          for(const [i,d] of path)support.get(i).add(d);
          return;
        }
        const cell=order[k];
        for(const d of list(cell)){
          if(--budget<0)return;
          if(peers[k].some(i=>path.get(i)===d))continue;
          path.set(cell,d);
          if(valid())visit(k+1);
          path.delete(cell);
        }
      }
      visit(0);
      if(budget<0)return;
      if(!count)continue;
      for(const i of core){
        if(values[i])continue;
        const fogEntry=!visible(i);
        if(fogEntry&&(!exits.has(i)||support.get(i).size!==1||state.assumed||
          progress.cells[i].value!=null))continue;
        const keep=list(i).filter(d=>support.get(i).has(d));
        if(keep.length===list(i).length)continue;
        const sums=group.map(({cells:[head,...shaft]})=>{
          if(!visible(head))return support.get(head).size===1?
            '雾中圆圈的箭杆和只能是 '+[...support.get(head)][0]:'箭杆和最多为 9';
          const digits=[...support.get(head)].sort().join('、');
          return 'R'+(Math.floor(head/cols)+1)+'C'+(head%cols+1)+
            ' 的 '+shaft.length+' 格箭杆和只能是 '+digits;
        });
        const reason='列出箭杆数字之和等于圆圈的组合，去掉同行、同列或同宫重复的排法。'+
          (lines.length?'温度计还要从圆头严格递增。':'')+
          (blocked.size?'还要排除会让'+blocked.keys().next().value+' 的组合。':'')+
          '剩余 '+count+' 种局部排法中，'+sums.join('，')+'。目标格只可能是 '+keep.join('、')+'。';
        const sources=[...new Set([...order,...(blocked.values().next().value||[])])]
          .filter(j=>j!==i&&visible(j));
        if(fogEntry)return {method:'map_arrows',cell:i,before:list(i),remaining:keep,
          removed:list(i).filter(d=>!keep.includes(d)),sources,reason,level:3,
          adventure:true,placement:true,fogEntry:true};
        add('map_arrows',i,list(i).filter(d=>!keep.includes(d)),keep,sources,reason,3,true);
      }
    }
  }
}
