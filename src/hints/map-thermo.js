// A visible box may constrain a thermometer whose bulb is just across
// its edge. Enumerate the small box once, keeping the unknown bulb free
// except for visible peers and actual row/column intersections.
export function mapThermoBox(rules,houses,progress,state,add){
  const {values,candidates}=state;
  const visible=i=>progress.visible[i]===true;
  let budget=24000;
  for(const {type,cells} of rules){
    if(type!=='thermo'||cells.length<3)continue;
    const [bulb,...shaft]=cells;
    if(visible(bulb)||!candidates[bulb]?.length||!shaft.every(visible))continue;
    const box=houses.find(h=>h.kind==='box'&&!h.cells.includes(bulb)&&
      shaft.every(i=>h.cells.includes(i))&&h.cells.every(visible));
    if(!box)continue;
    const shared=houses.filter(h=>h.cells.includes(bulb));
    const peers=box.cells.filter(i=>shared.some(h=>h.cells.includes(i)));
    const open=box.cells.filter(i=>!values[i]);
    if(open.length>6||open.some(i=>!candidates[i]?.length))continue;
    const support=new Map(open.map(i=>[i,new Set()]));
    const placed=new Map(box.cells.filter(i=>values[i]).map(i=>[i,values[i]]));
    const used=new Set(placed.values());
    function walk(k){
      if(--budget<0)return;
      if(k===open.length){
        if(shaft.some((i,j)=>j&&placed.get(i)<=placed.get(shaft[j-1])))return;
        if(!candidates[bulb].some(d=>d<placed.get(shaft[0])&&
          peers.every(i=>placed.get(i)!==d)))return;
        for(const i of open)support.get(i).add(placed.get(i));
        return;
      }
      const cell=open[k];
      for(const d of candidates[cell]){
        if(used.has(d))continue;
        used.add(d);placed.set(cell,d);
        walk(k+1);
        used.delete(d);placed.delete(cell);
        if(budget<0)return;
      }
    }
    walk(0);
    if(budget<0)return; // partial enumeration can never justify an exclusion
    for(const i of open){
      const before=candidates[i],keep=before.filter(d=>support.get(i).has(d));
      if(!keep.length||keep.length===before.length)continue;
      const reason=box.description+'内不能重复，温度计还要严格递增。'+
        '从雾里伸出的这一端必须能放下一个更小的数，且不能和宫中同行或同列的格子重复。'+
        '逐一检查宫内剩余数字的排法，目标格只可能是 '+keep.join('、')+'。';
      add('thermo',i,before.filter(d=>!keep.includes(d)),keep,
        box.cells.filter(j=>j!==i),reason,3,true);
    }
  }
}
