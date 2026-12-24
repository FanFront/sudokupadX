// Declarative registry for adventure hint handlers and typed-constraint adapters.
// Centralizes puzzle-specific legacy adapters alongside data-driven typed rules
// so adventure.js dispatches through a single inspectable table instead of
// scattered puzzle-ID branches.
import {lineageBoss} from './lineage-boss-id.js';
import {bossHint} from './lineage-bosses.js';
import {lineage,lineageHint} from './lineage.js';
import {originalMap} from './map-crossings.js';
import {overworldHint,prepareOverworld,mapIssue} from './overworld.js';
import {mapReward} from './map-rewards.js';
import {caveHint} from './boss-layout.js';
import {mapDotHint} from './map-dots.js';
import {factoryHint} from './map-factory.js';
import {mapWhispers} from './map-whispers.js';
import {mapArrows} from './map-arrows.js';
import {mapThermoBox} from './map-thermo.js';

export const ADVENTURE_HANDLERS=Object.freeze([
  Object.freeze({
    id:'lineage_overworld',
    phase:'pre_solve',
    kind:'legacy_adapter',
    priority:100,
    puzzleIds:Object.freeze(['lineage-of-logic']),
    ruleTypes:Object.freeze([]),
    minTier:1,
    supportsScope:false,
    matches:({puzzle,progress})=>progress.entryId==='lineage-of-logic'&&lineage(puzzle),
    evaluate:({puzzle,progress,tier,focus,trustNotes})=>lineageHint(puzzle,progress,tier,focus,trustNotes)
  }),
  Object.freeze({
    id:'lineage_boss',
    phase:'pre_solve',
    kind:'legacy_adapter',
    priority:95,
    puzzleIds:Object.freeze(['lineage-bosses']),
    ruleTypes:Object.freeze([]),
    minTier:4,
    supportsScope:false,
    matches:({puzzle,progress,tier,trustNotes})=>
      tier>=4&&!trustNotes&&!progress.pathPreview&&Boolean(lineageBoss(puzzle,progress.entryId)),
    evaluate:({puzzle,progress,activeRules,focus})=>{
      const boss=lineageBoss(puzzle,progress.entryId);
      return boss?bossHint(boss,puzzle,progress,activeRules,focus):null;
    }
  }),
  Object.freeze({
    id:'despair_overworld_reward',
    phase:'pre_solve',
    kind:'legacy_adapter',
    priority:85,
    puzzleIds:Object.freeze(['digits-of-despair']),
    ruleTypes:Object.freeze([]),
    minTier:1,
    supportsScope:false,
    matches:({progress,trustNotes,map})=>
      !map?.conflict&&!trustNotes&&!progress.onlyFocus&&!progress.pathPreview&&!progress.autoProof,
    evaluate:({puzzle,progress})=>mapReward(puzzle,progress)||null
  }),
  Object.freeze({
    id:'despair_overworld_step',
    phase:'post_candidates',
    kind:'legacy_adapter',
    priority:80,
    puzzleIds:Object.freeze(['digits-of-despair']),
    ruleTypes:Object.freeze(['map_grid']),
    minTier:4,
    supportsScope:false,
    matches:({map,progress,tier,trustNotes})=>
      Boolean(map)&&tier>=4&&!trustNotes&&!progress.onlyFocus&&
      !progress.pathPreview&&!progress.autoProof,
    evaluate:({puzzle,progress,map})=>{
      const step=overworldHint(puzzle,progress,map);
      if(!step)return null;
      return step.status?step:{status:'step',level:step.level,step};
    }
  }),
  Object.freeze({
    id:'typed_cave_layout',
    phase:'post_candidates',
    kind:'typed',
    priority:75,
    puzzleIds:Object.freeze([]),
    ruleTypes:Object.freeze(['cave']),
    minTier:1,
    supportsScope:true,
    matches:({activeRules,trustNotes})=>
      !trustNotes&&activeRules.some(r=>r.type==='cave'),
    evaluate:({activeRules,state,progress,tier,focus})=>{
      const cave=activeRules.find(r=>r.type==='cave');
      if(!cave)return null;
      if(cave.counts.some(({cell,digit})=>state.values[cell]?state.values[cell]!==digit:
        !state.candidates[cell]?.includes(digit))){
        return {status:'variant_conflict',level:0,step:null};
      }
      if(tier>=3&&!progress.autoProof&&!progress.onlyFocus){
        const step=caveHint(cave,state,focus);
        if(step)return {status:'step',level:step.level,step};
      }
      return null;
    }
  }),
  Object.freeze({
    id:'typed_map_thermo',
    phase:'map_rules',
    kind:'typed',
    priority:60,
    puzzleIds:Object.freeze([]),
    ruleTypes:Object.freeze(['map_grid','thermo']),
    minTier:3,
    supportsScope:true,
    matches:({mapped,tier})=>mapped&&tier>=3,
    evaluate:({active,houses,progress,state,add})=>{
      mapThermoBox(active,houses,progress,state,add);
    }
  }),
  Object.freeze({
    id:'typed_map_arrows',
    phase:'map_rules',
    kind:'typed',
    priority:55,
    puzzleIds:Object.freeze([]),
    ruleTypes:Object.freeze(['map_grid','arrow']),
    minTier:3,
    supportsScope:true,
    matches:({mapped,tier})=>mapped&&tier>=3,
    evaluate:({active,houses,progress,state,cols,add})=>
      mapArrows(active,houses,progress,state,cols,add)
  }),
  Object.freeze({
    id:'typed_map_dots',
    phase:'map_fallback',
    kind:'typed',
    priority:50,
    puzzleIds:Object.freeze([]),
    ruleTypes:Object.freeze(['map_grid','kropki','hall_dot']),
    minTier:3,
    supportsScope:true,
    matches:({mapped,tier,trustNotes})=>mapped&&!trustNotes&&tier>=3,
    evaluate:({activeRules,houses,progress,state,cols})=>
      mapDotHint(activeRules,houses,progress,state,cols)||null
  }),
  Object.freeze({
    id:'typed_map_whispers',
    phase:'map_fallback',
    kind:'typed',
    priority:45,
    puzzleIds:Object.freeze([]),
    ruleTypes:Object.freeze(['map_grid','whisper']),
    minTier:3,
    supportsScope:true,
    matches:({mapped,tier,trustNotes})=>mapped&&!trustNotes&&tier>=3,
    evaluate:({activeRules,houses,progress,state,cols})=>
      mapWhispers(activeRules,houses,progress,state,cols)||null
  }),
  Object.freeze({
    id:'typed_map_factory',
    phase:'map_fallback',
    kind:'typed',
    priority:40,
    puzzleIds:Object.freeze([]),
    ruleTypes:Object.freeze(['map_grid','anti_knight']),
    minTier:4,
    supportsScope:true,
    matches:({mapped,tier,trustNotes})=>mapped&&!trustNotes&&tier>=4,
    evaluate:({puzzle,activeRules,houses,progress,state})=>
      factoryHint(puzzle,activeRules,houses,progress,state)||null
  })
]);

export function listRegisteredHandlers(phase=null){
  const list=phase?ADVENTURE_HANDLERS.filter(h=>h.phase===phase):ADVENTURE_HANDLERS;
  return [...list].sort((a,b)=>b.priority-a.priority);
}

export function prepareRegisteredOverworld(puzzle,progress,activeRules){
  if(progress?.entryId==='digits-of-despair'&&originalMap(puzzle)&&progress.cells?.[1126]?.value==='8'){
    return prepareOverworld(puzzle,progress,activeRules);
  }
  return null;
}

export function registeredOverworldIssue(puzzle,progress,map,focus){
  return mapIssue(puzzle,progress,map,focus);
}

export function runRegisteredPhase(phase,ctx){
  for(const handler of listRegisteredHandlers(phase)){
    if(!handler.matches(ctx))continue;
    const result=handler.evaluate(ctx);
    if(result)return result;
  }
  return null;
}

export function describePuzzleHintProfile(puzzle,entryId=''){
  const rawRules=[
    ...(Array.isArray(puzzle?.hintRules)?puzzle.hintRules:[]),
    ...(Array.isArray(puzzle?.hintConstraints)?puzzle.hintConstraints:[])
  ];
  const ruleTypes=[...new Set(rawRules.map(r=>r?.type).filter(Boolean))].sort();
  const matchedLegacy=ADVENTURE_HANDLERS.filter(h=>
    h.kind==='legacy_adapter'&&
    (h.puzzleIds.includes(entryId)||
      (h.id==='lineage_boss'&&Boolean(lineageBoss(puzzle,entryId))))
  ).map(h=>h.id);
  const matchedTyped=ADVENTURE_HANDLERS.filter(h=>
    h.kind==='typed'&&h.ruleTypes.some(t=>ruleTypes.includes(t))
  ).map(h=>h.id);
  return {
    entryId:entryId||null,
    ruleTypes,
    typedRuleCount:rawRules.length,
    legacyAdapters:matchedLegacy,
    typedHandlers:matchedTyped,
    dataDriven:matchedLegacy.length===0&&rawRules.length>0
  };
}
