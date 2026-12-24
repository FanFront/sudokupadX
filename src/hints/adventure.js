import {jointLineStep} from './chaos-lines.js';
import {nextChaosMark} from './chaos-proof.js';
import {
  runRegisteredPhase,
  prepareRegisteredOverworld,
  registeredOverworldIssue
} from './rule-registry.js';
// Conservative, read-only hint engine for overlapping adventure Sudoku maps.
// Every inference is derived from *visible* values and explicitly authored
// all-different sets and explicitly typed variants, not colors or fogged givens.
import {snakeFilter,standardBoxes} from './path-support.js';
import {canSearchVariant,variantProof} from './variant-search.js';
import {typedConstraints} from './constraint-data.js';
import {findCombinedConstraintHint} from './constraint-propagation.js';
import {hintImpact} from './priority.js';
import {trustedGraphHint,verifiedGraphHint} from './trusted-graph.js';
import {whole,distinct,isVisible,noteDigits,gridsAndHouses} from './board-layout.js';
import {runCandidates,scoreStep,evaluateClassicTactics} from './classic-tactics.js';
import {evaluateVariantRules} from './variant-evaluators.js';
import {findFogEntryStep} from './fog-entries.js';
import {findDeepPropagatedHint} from './domain-propagation.js';

function chooseStep(puzzle,progress,domains,houses,sectors,state,tier,focus,scopeSet=null){
  const {rows,cols}=puzzle,total=rows*cols,{values,candidates,assumed}=state;
  const notes=Array.from({length:total},(_,i)=>noteDigits(progress.cells[i],domains[i]||9));
  const options=[];
  const add=(method,cell,removed,remaining,sources,reason,level=1,variant=false,beforeOverride=null)=>{
    if(scopeSet&&!scopeSet.has(cell))return;
    if(!isVisible(progress,cell)||values[cell]||!removed.length)return;
    const original=beforeOverride||candidates[cell]||whole(domains[cell]||9);
    const allowed=remaining||original.filter(d=>!removed.includes(d));
    if(!allowed.length)return;
    const step={method,cell,removed:distinct(removed),remaining:allowed,
      before:original,sources:distinct(sources.filter(i=>i>=0&&isVisible(progress,i))),
      reason,level,adventure:true,forceElimination:!domains[cell],
      ...(assumed?{assumptionBased:true,placement:Boolean(domains[cell]&&allowed.length===1)}:{})};
    const rank=scoreStep(step,notes,focus,tier,variant);
    if(Number.isFinite(rank))options.push({step,rank});
  };
  evaluateClassicTactics({puzzle,progress,domains,houses,sectors,state,tier,add});
  const active=typedConstraints(puzzle,progress);
  const variantOutcome=evaluateVariantRules({
    puzzle,progress,domains,houses,state,active,tier,focus,scopeSet,add,options,notes
  });
  if(variantOutcome?.earlyReturn)return variantOutcome.earlyReturn;
  // Select a reproducible first proof; no guess/exhaustive solution search.
  options.sort((a,b)=>b.rank-a.rank||a.step.level-b.step.level||a.step.cell-b.step.cell);
  return options[0]?.step||null;
}

export function nextAdventureHint(puzzle,progress,tier=4,focus=-1,trustNotes=false){
  const rows=puzzle?.rows,cols=puzzle?.cols;
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||!Array.isArray(puzzle.cells)||
     !Array.isArray(progress?.cells)||rows*cols!==puzzle.cells.length||
     rows*cols!==progress.cells.length||rows>160||cols>160||
     !Number.isInteger(tier)||tier<1||tier>5){
    return {status:'unsupported',level:0,step:null};
  }
  const scopeSet=Array.isArray(progress.scopeCells)&&progress.scopeCells.length
    ?new Set(progress.scopeCells):null;
  const activeRules=typedConstraints(puzzle,progress);
  const map=prepareRegisteredOverworld(puzzle,progress,activeRules);
  if(!scopeSet){
    const preResult=runRegisteredPhase('pre_solve',{puzzle,progress,activeRules,tier,focus,trustNotes,map});
    if(preResult)return preResult;
  }
  if(map?.conflict)return {status:'variant_conflict',step:null,issue:registeredOverworldIssue(puzzle,progress,map,focus)};
  const chaos=activeRules.find(r=>r.type==='chaos');
  if(chaos?.marks.issues.length)
    return {status:'mark_conflict',step:null,issue:chaos.marks.issues[0]};
  const {domains,houses,sectors}=gridsAndHouses(puzzle,activeRules);
  // The 3×3 magic square in Super Sudokoid is a *separate* digit system,
  // not a Sudoku sector: its author explicitly requires digits 1..9 once.
  // Build that domain from the typed rule rather than visual 3×3 artwork.
  for(const rule of activeRules)if(rule.type==='magic_square'){
    for(const i of rule.cells)domains[i]=Math.max(domains[i],9);
    houses.push({cells:rule.cells,kind:'magic',n:9,
      description:'三阶魔方阵中 1 至 9 各出现一次'});
  }
  if(!houses.length&&!activeRules.length)
    return {status:'unsupported',level:0,step:null};
  const state=runCandidates(puzzle,progress,houses,domains,trustNotes,activeRules);
  if(state.invalidDomain)return {status:'domain_conflict',level:0,step:null};
  // Visible duplicate digits contradict an all-different rule: no logical
  // deduction from an inconsistent premise should be suggested.
  for(const house of houses){
    const placed=house.cells.map(i=>state.values[i]).filter(Boolean);
    if(distinct(placed).length!==placed.length)
      return {status:'conflict',level:0,step:null};
  }
  if(state.notesConflict)return {status:'notes_conflict',level:0,step:null};
  if(!scopeSet){
    const postResult=runRegisteredPhase('post_candidates',{puzzle,progress,activeRules,state,tier,focus,trustNotes,map});
    if(postResult)return postResult;
  }
  if(progress.pathPreview){
    const rule=activeRules.find(r=>r.type==='snake');
    if(trustNotes||!rule||!standardBoxes(houses)||
       !canSearchVariant(puzzle,progress.visible,progress.entryId))
      return {status:'unsupported',step:null};
    const board=Uint16Array.from(state.values,(v,i)=>v?1<<(v-1):
      (state.candidates[i]||[]).reduce((m,d)=>m|(1<<(d-1)),0));
    const filter=snakeFilter(rule,board);
    if(!filter)return {status:'search_limit',step:null};
    const summary={};
    if(!filter(board,summary))return {status:'variant_conflict',step:null};
    return {status:'path_preview',step:null,summary};
  }
  const searchable=tier===5&&!trustNotes&&canSearchVariant(puzzle,progress.visible,progress.entryId);
  if(searchable)state.marks=progress.cells.map(c=>noteDigits(c,9));
  if(progress.autoProof&&searchable)
    return variantProof(puzzle,houses,activeRules,state,-1);
  if(progress.onlyFocus){
    if(!searchable||!Number.isInteger(focus)||focus<0||focus>=rows*cols||!domains[focus]||state.values[focus])
      return {status:'focus_unproved',level:0,step:null};
    return variantProof(puzzle,houses,activeRules,state,focus,undefined,true)||
      {status:'focus_unproved',level:5,step:null};
  }
  const mini=activeRules.find(r=>r.type==='mini_regions');
  if(mini&&mini.cells.every(i=>state.values[i]))
    return {status:progress.solved?'complete':'filled',level:0,step:null};
  if(state.values.every(Boolean)&&domains.every(n=>n===9)&&rows===9&&cols===9)
    return {status:progress.solved?'complete':'filled',level:0,step:null};
  if(activeRules.some(r=>r.type==='equal_sum_path')&&domains.some(Boolean)&&
     domains.every((n,i)=>!n||state.values[i]))
    return {status:progress.solved?'complete':'filled',level:0,step:null};
  let step=chooseStep(puzzle,progress,domains,houses,sectors,state,
    Math.min(tier,4),focus,scopeSet);
  if(state.assumed&&tier>=3){
    const rawGraph=trustedGraphHint(progress,{domains,houses},state,cols,focus,Math.min(tier,4),scopeSet);
    const graph=rawGraph&&(!scopeSet||scopeSet.has(rawGraph.cell))?rawGraph:null;
    const impact=s=>s?hintImpact(s,noteDigits(progress.cells[s.cell],domains[s.cell]||9)): {rank:0,count:0};
    const a=impact(step),b=impact(graph);
    if(graph&&(b.rank>a.rank||b.rank===a.rank&&(b.count>a.count||
      graph.cell===focus&&step?.cell!==focus)))step=graph;
  }
  const notesAt=i=>noteDigits(progress.cells[i],domains[i]||9);
  const basicImpact=step?hintImpact(step,notesAt(step.cell)).rank:0;
  // Join independently proven variant arithmetic with Sudoku all-different
  // reasoning. A sum group can guarantee a digit within a house without
  // fixing which of its arrow-shaft cells contains it.
  const rawCombined=basicImpact<3?findCombinedConstraintHint(puzzle,progress,
    {domains,houses},state,activeRules,Math.min(tier,4),focus):null;
  const combined=rawCombined&&(!scopeSet||scopeSet.has(rawCombined.cell))?rawCombined:null;
  if(combined&&state.assumed)combined.assumptionBased=true;
  // Keep a direct, immediately explained variant proof if one exists.
  // Generalized N-subsets should not drown out arrow/thermo/clone/odd hints
  // just because both methods can eliminate the focused candidate.
  const basic=['peer_elimination','locked_candidate',
    'hidden_single','naked_subset'].includes(step?.method);
  const relevant=combined?.sources.includes(focus)||combined?.cell===focus;
  const combinedImpact=combined?hintImpact(combined,notesAt(combined.cell)).rank:0;
  // A direct placement must never be displaced by a multi-cell elimination.
  // Within the same impact category, retain the existing variant relevance.
  const preferCombined=Boolean(combined)&&combinedImpact>0&&
    (combinedImpact>basicImpact||
      (combinedImpact===basicImpact&&
        (combined.method==='constraint_locked_digit'
          ? (relevant||basic)
          : (basic&&relevant))));
  if(preferCombined)step=combined;
  // On non-assumed boards (Tier 3–4), run verified candidate-graph patterns
  // (XY-Wing, Skyscraper, Two-String Kite, W-Wing, Simple Colouring, Medusa, AIC)
  // when simpler deductions found no placement or multi-cell elimination.
  const currentImpact=step?hintImpact(step,notesAt(step.cell)):{rank:0,count:0};
  if(!state.assumed&&tier>=3&&currentImpact.rank<2){
    const graphStep=verifiedGraphHint(progress,{domains,houses},state,cols,Math.min(tier,4),focus,scopeSet);
    if(graphStep){
      const graphImpact=hintImpact(graphStep,notesAt(graphStep.cell));
      if(!step||graphImpact.rank>currentImpact.rank||
         (graphImpact.rank===currentImpact.rank&&graphImpact.count>currentImpact.count)){
        step=graphStep;
      }
    }
  }
  // Iterative multi-round verified propagation: when the player has already
  // manually pruned shallow candidates (or a multi-step logical chain is
  // needed), propagate proven domains forward instead of stalling early.
  const allNotes=Array.from({length:rows*cols},(_,i)=>notesAt(i));
  const stepImpact=step?hintImpact(step,allNotes[step.cell]):{rank:0,count:0};
  const stepHitsMark=Boolean(step&&allNotes[step.cell].some(d=>(step.removed||[]).includes(d)));
  let boardHasNotes=false,allOpenAnnotated=true,openDomainCount=0;
  for(let i=0;i<rows*cols;i++){
    if(allNotes[i].length)boardHasNotes=true;
    if(domains[i]&&isVisible(progress,i)&&!state.values[i]){
      openDomainCount++;
      if(!allNotes[i].length)allOpenAnnotated=false;
    }
  }
  if(!openDomainCount)allOpenAnnotated=false;
  const needDeepGraph=!step||(allOpenAnnotated&&stepImpact.rank<3&&!stepHitsMark);
  if(!progress.regionOnly&&(!step||(boardHasNotes&&stepImpact.rank<3&&!stepHitsMark))){
    const deep=findDeepPropagatedHint({
      puzzle,progress,domains,houses,sectors,state,activeRules,
      tier:Math.min(tier,4),focus,scopeSet,notes:allNotes,allowGraph:needDeepGraph
    });
    if(deep?.conflict){
      return {status:state.assumed?'notes_conflict':'variant_conflict',level:0,step:null};
    }
    if(deep?.step){
      const deepImpact=hintImpact(deep.step,allNotes[deep.step.cell]);
      const deepHitsMark=allNotes[deep.step.cell].some(d=>(deep.step.removed||[]).includes(d));
      if(!step||deepImpact.rank===3||(deepHitsMark&&!stepHitsMark)){
        step=deep.step;
      }
    }
  }
  // Only designated entries may be filled under fog. Proofs can use
  // visible digits and executed deductions, never handwritten guesses.
  if(!trustNotes&&step?.remaining?.length!==1){
    const fogStep=findFogEntryStep({activeRules,domains,houses,progress,state,tier});
    if(fogStep)return fogStep;
  }
  if(chaos&&!step&&!trustNotes&&tier>=4&&!progress.regionOnly){
    step=jointLineStep(state,houses,activeRules,progress);
    if(step?.conflict)return {status:'variant_conflict',step:null};
  }
  if(chaos&&!trustNotes&&tier>=3&&chaos.marks.closed.length<9&&
    (progress.regionOnly||!step||progress.regionTurn)){
    const region=nextChaosMark(activeRules,progress,state,focus,tier,!step);
    // Wrong player digits can make a valid shape appear impossible.
    // Only check the proposed deduction, never pick a group from the key.
    if(region?.group&&!puzzle.hintConstraints.find(r=>r.type==='chaos').groups
        .some(group=>region.group.every(i=>group.includes(i))))
      return {status:'variant_conflict',step:null};
    // A known digit outranks a partial fill, but allow a completed
    // nine-cell boundary to be recorded between consecutive placements.
    if(region?.step)step=region.step;
    else if(region&&(progress.regionOnly||step?.remaining?.length!==1||region.group?.length===9||
       region.status==='variant_conflict'))return region;
    if(progress.regionOnly)return {status:'region_wait',step:null};
  }
  if(step&&progress.proven&&!trustNotes){
    const proofDomains={};
    for(const i of new Set([step.cell,...(step.affectedCells||[])])){
      if(!domains[i]||!isVisible(progress,i)||state.values[i])continue;
      const before=step.method==='peer_elimination'?whole(domains[i]):state.candidates[i];
      if(before)proofDomains[i]=before.filter(d=>!progress.proven[i]||progress.proven[i].includes(d));
    }
    step.proofDomains=proofDomains;
    if(!step.method.startsWith('chaos_')&&Object.keys(progress.proven).length)
      step.reason='结合此前已验证的候选排除，'+step.reason;
  }
  if(step)return {status:'step',level:step.level,step};
  const mapped=activeRules.some(r=>r.type==='map_grid');
  const extra=runRegisteredPhase('map_fallback',{puzzle,activeRules,houses,progress,state,cols,mapped,tier,trustNotes});
  if(extra&&(!scopeSet||scopeSet.has(extra.cell)))return {status:'step',level:extra.level,step:extra};
  if(scopeSet)return {status:'region_stalled',level:Math.min(tier,4),step:null};
  if(searchable){
    state.preferPlacement=true;
    const proof=variantProof(puzzle,houses,activeRules,state,-1);
    if(proof)return proof;
  }
  return {status:progress.visible?.some(flag=>flag===false)
    ?'fog_stalled':'stalled',level:Math.min(tier,4),step:null};
}
export {gridsAndHouses};
