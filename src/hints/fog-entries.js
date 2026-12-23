// Fog-entry placement deductions for adventure maps with designated entry cells.
import {whole,distinct,isVisible} from './board-layout.js';
import {fogSubset} from './map-thermo.js';

export function findFogEntryStep({activeRules,domains,houses,progress,state,tier}){
  for(const rule of activeRules){
    if(rule.type!=='map_grid')continue;
    for(const cell of rule.fogEntries){
      if(!domains[cell]||!state.candidates[cell]?.length)continue;
      if(isVisible(progress,cell)||progress.cells[cell]?.value!=null)continue;
      for(const line of activeRules){
        if(line.type!=='whisper')continue;
        const k=line.cells.indexOf(cell);
        if(k<0)continue;
        for(const j of [line.cells[k-1],line.cells[k+1]]){
          if(j==null||!isVisible(progress,j))continue;
          const ds=state.values[j]?[state.values[j]]:state.candidates[j];
          if(!ds?.length)continue;
          const keep=state.candidates[cell].filter(d=>ds.some(v=>Math.abs(v-d)>=5));
          if(keep.length!==1)continue;
          const before=whole(domains[cell]);
          return {status:'step',level:1,step:{method:'whisper',cell,before,
            remaining:keep,removed:before.filter(d=>d!==keep[0]),
            sources:distinct([j,...state.peers[cell].map(p=>p.source)]),
            adventure:true,placement:true,fogEntry:true,level:1,
            reason:'耳语线另一端可能是 '+ds.join('、')+'，两端至少相差 5。'+
              '排除同行、同列或同宫已有的数字，这个雾格只能填 '+keep[0]+'。'}};
        }
      }
      for(const arrow of activeRules){
        if(arrow.type!=='arrow'||arrow.cells[0]!==cell)continue;
        const shaft=arrow.cells.slice(1);
        if(!shaft.every(i=>isVisible(progress,i)&&state.values[i]))continue;
        const digits=shaft.map(i=>state.values[i]),sum=digits.reduce((a,b)=>a+b,0);
        if(!state.candidates[cell].includes(sum))continue;
        const before=whole(domains[cell]);
        return {status:'step',level:1,step:{method:'arrow',cell,before,
          remaining:[sum],removed:before.filter(d=>d!==sum),sources:shaft,
          adventure:true,placement:true,fogEntry:true,level:1,
          reason:'箭杆上的数字已经确定，雾中圆圈应填 '+digits.join(' + ')+' = '+sum+
            '。这扇门需要同时填对多个格子，填入后迷雾可能暂时保留。'}};
      }
      // A visible stem runs into the next fog square. Even if it
      // continues farther, the next digit must be greater.
      for(const line of activeRules){
        if(line.type!=='thermo')continue;
        if(line.cells[0]===cell){
          const proof=fogSubset(cell,line.cells.slice(1),houses,progress,state,domains,tier);
          if(proof)return proof;
        }
        if(line.cells.at(-1)!==cell)continue;
        const stem=line.cells.slice(0,-1);
        if(!stem.every(i=>isVisible(progress,i))||!state.values[stem[0]])continue;
        const start=state.values[stem[0]],n=domains[cell];
        if(!state.candidates[cell].includes(n)||start+stem.length!==n||stem.some((i,j)=>state.values[i]&&
          state.values[i]!==start+j||!state.values[i]&&!state.candidates[i]?.includes(start+j)))continue;
        return {status:'step',level:1,step:{method:'thermo',cell,before:whole(n),
          remaining:[n],removed:whole(n-1),sources:stem,adventure:true,placement:true,
          fogEntry:true,level:1,reason:'圆头是 '+start+'，到相邻雾格还要严格递增 '+
            stem.length+' 次。最大数字为 '+n+'，所以只能是 '+
            whole(stem.length+1).map(d=>d+start-1).join(' → ')+'。'}};
      }
      const seen=new Map(state.peers[cell].map(p=>[p.digit,p.source]));
      const before=whole(domains[cell]),remaining=before.filter(d=>!seen.has(d));
      if(remaining.length>1){
        for(const house of houses){
          if(house.n!==domains[cell]||!house.cells.includes(cell))continue;
          for(const d of remaining){
            const other=house.cells.filter(i=>i!==cell);
            if(other.some(i=>!isVisible(progress,i)||state.values[i]===d))continue;
            const evidence=other.map(i=>state.values[i]?i:
              state.peers[i].find(p=>p.digit===d)?.source);
            if(evidence.includes(undefined))continue;
            return {status:'step',level:1,step:{method:'hidden_single',cell,before,
              remaining:[d],removed:before.filter(v=>v!==d),sources:distinct(evidence),
              adventure:true,placement:true,fogEntry:true,level:1,
              reason:house.description+'必须有 '+d+'。其他位置已有数字，或与已填的 '+
                d+' 在同一行、列或宫内，只能在这个雾格填入 '+d+'。'}};
          }
        }
        const subset=fogSubset(cell,[],houses,progress,state,domains,tier);
        if(subset)return subset;
        continue;
      }
      if(!remaining.length)continue;
      const removed=before.filter(d=>seen.has(d));
      return {status:'step',level:1,step:{method:'naked_single',cell,before,remaining,
        removed,sources:removed.map(d=>seen.get(d)),adventure:true,placement:true,
        fogEntry:true,level:1,reason:'这个雾格属于'+rule.name+'。同行、同列或同宫已出现 '+
          removed.join('、')+'，只剩 '+remaining[0]+'。在雾中填入即可探索前方。'}};
    }
  }
  return null;
}
