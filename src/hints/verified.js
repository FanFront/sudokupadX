import {lineage} from './lineage.js';
import {originalMap,mapDoors} from './map-crossings.js';
// Only an executed proof may narrow these domains. Keep them on the same
// undo record as the visible edit, never reconstruct them from saved notes.
export function currentDomains(history,visible){
  for(let i=history.length-1;i>=0;i--){
    const record=history[i];
    if(record.kind==='pen')continue;
    if(record.domains&&record.visibility===visible.join(','))return record.domains;
    break;
  }
  return {};
}

export function proofRecord(previous,visible,step,updates,expanded=null){
  const record={kind:'cell'};
  if(!step||step.assumptionBased)return record;
  const domains={...previous};
  for(const update of updates){
    const i=update.index;
    if(update.value!=null){delete domains[i];continue;}
    const before=step.proofDomains?.[i];
    if(!before?.length)continue;
    const keep=before.filter(d=>!step.removed.includes(d)&&
      (!previous[i]||previous[i].includes(d)));
    if(keep.length)domains[i]=keep;
  }
  // On the overworld a proven placement can add clues but cannot revoke
  // prior deductions. Undo restores the preceding record and its own mask.
  const mask=expanded?.length===visible.length&&visible.every((v,i)=>!v||expanded[i])
    ?expanded:visible;
  return {...record,domains,visibility:mask.join(',')};
}

// A single handwritten symbol is not a proof, even after a valid deletion.
// On an unmarked target show the remaining legal candidates, never copy
// the primary target's domain onto another cell of a grouped elimination.
export function verifiedUpdates(puzzle,progress,result,canPlace=()=>true){
  const step=result?.step;
  if(result?.status!=='step'||!step||step.assumptionBased)return [];
  const removed=new Set(step.removed.map(String));
  const direct=!step.forceElimination&&step.method!=='search_contradiction'&&
    step.remaining?.length===1&&(step.placement||step.before?.length>1);
  const updates=[];
  for(const index of new Set([step.cell,...(step.affectedCells||[])])){
    const cell=progress.cells[index];
    const exit=step.fogEntry===true&&direct&&index===step.cell&&
      (puzzle.hintConstraints?.some(r=>r.type==='map_grid'&&r.fogEntries?.includes(index))||
        originalMap(puzzle)&&mapDoors.has(index)||
        lineage(puzzle)&&step.method==='lineage_logic');
    if(!cell||!puzzle.cells[index]||(!exit&&progress.visible?.[index]===false)||
       cell.value!=null||puzzle.cells[index].given!=null)continue;
    if(index===step.cell&&direct&&canPlace(index)){
      updates.push({index,value:String(step.remaining[0]),center:[],corner:[]});
      continue;
    }
    if(exit)continue;
    const center=(cell.center||[]).filter(d=>!removed.has(String(d)));
    const corner=(cell.corner||[]).filter(d=>!removed.has(String(d)));
    const count=(cell.center?.length||0)+(cell.corner?.length||0);
    if(count===0){
      const domain=step.proofDomains?.[index]||
        (!step.adventure&&index===step.cell?step.before:null);
      if(!domain?.some(d=>removed.has(String(d))))continue;
      center.push(...domain.map(String).filter(d=>!removed.has(d)));
      if(!center.length)continue;
    }else if(count===center.length+corner.length)continue;
    updates.push({index,center,corner});
  }
  return updates;
}
