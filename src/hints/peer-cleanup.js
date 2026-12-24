import {gridsAndHouses} from './adventure.js';
import {typedConstraints} from './constraint-data.js';
import {canSearchVariant} from './variant-search.js';

export function canPeerCleanup(puzzle,visible,entryId){
  if(!Array.isArray(visible)||!visible.length||visible.some(v=>v!==true))return false;
  if(canSearchVariant(puzzle,visible,entryId))return true;
  return Boolean(Array.isArray(puzzle?.hintRules)&&[4,6,9].includes(puzzle.rows)&&puzzle.rows===puzzle.cols);
}

// Only a committed placement or a fixed witness of the current peer
// deduction can justify extra erasures. Never create secondary placements.
export function withPeerCleanup(puzzle,progress,result,updates,allowAssumed=false){
  const step=result?.step;
  if(!updates.length||!step||(step.assumptionBased&&!allowAssumed)||
     !canPeerCleanup(puzzle,progress.visible,progress.entryId))return updates;
  const placed=updates.find(u=>u.index===step.cell&&u.value!=null);
  if(!placed&&step.method!=='peer_elimination')return updates;
  const occupied=new Set(updates.map(u=>u.index));
  const {houses}=gridsAndHouses(puzzle,typedConstraints(puzzle,progress));
  const removals=new Map();
  for(const source of placed?[placed.index]:step.sources){
    const digit=String(placed?.value??puzzle.cells[source]?.given??progress.cells[source]?.value);
    if(!/^[1-9]$/.test(digit))continue;
    for(const house of houses){
      if(!house.cells.includes(source))continue;
      for(const index of house.cells){
        if(occupied.has(index)||progress.visible[index]!==true||
          puzzle.cells[index].given!=null||progress.cells[index].value!=null)continue;
        if(!removals.has(index))removals.set(index,new Set());
        removals.get(index).add(digit);
      }
    }
  }
  const batch=[...updates];
  for(const [index,remove] of removals){
    const {center=[],corner=[]}=progress.cells[index];
    const keep=d=>!remove.has(String(d));
    const next={index,center:center.filter(keep),corner:corner.filter(keep)};
    if(next.center.length+next.corner.length<center.length+corner.length)batch.push(next);
  }
  return batch;
}
