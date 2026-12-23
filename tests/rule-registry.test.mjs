import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADVENTURE_HANDLERS,
  listRegisteredHandlers,
  describePuzzleHintProfile
} from '../src/hints/rule-registry.js';

test('rule registry exposes sorted handlers across all execution phases',()=>{
  const phases=['pre_solve','post_candidates','map_rules','map_fallback'];
  for(const phase of phases){
    const handlers=listRegisteredHandlers(phase);
    assert.ok(handlers.length>=1,`expected handlers in phase ${phase}`);
    for(let i=1;i<handlers.length;i++){
      assert.ok(handlers[i-1].priority>=handlers[i].priority,'handlers must be sorted by descending priority');
    }
  }
  const ids=new Set(ADVENTURE_HANDLERS.map(h=>h.id));
  assert.equal(ids.size,ADVENTURE_HANDLERS.length,'handler IDs must be unique');
});

test('describePuzzleHintProfile distinguishes data-driven typed puzzles from legacy adapters',()=>{
  const typedPuzzle={
    rows:9,
    cols:9,
    hintRules:[
      {type:'killer',cells:[0,1],sum:5},
      {type:'thermo',cells:[2,3,4]}
    ]
  };
  const typedProfile=describePuzzleHintProfile(typedPuzzle,'custom-typed-1');
  assert.equal(typedProfile.dataDriven,true);
  assert.deepEqual(typedProfile.legacyAdapters,[]);
  assert.deepEqual(typedProfile.ruleTypes,['killer','thermo']);

  const legacyPuzzle={rows:50,cols:50,hintConstraints:[{type:'map_grid'}]};
  const legacyProfile=describePuzzleHintProfile(legacyPuzzle,'digits-of-despair');
  assert.equal(legacyProfile.dataDriven,false);
  assert.ok(legacyProfile.legacyAdapters.includes('despair_overworld_reward'));
  assert.ok(legacyProfile.typedHandlers.includes('typed_map_thermo'));
});
