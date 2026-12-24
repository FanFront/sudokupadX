import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HINT_PREFS_KEY,
  DEFAULT_HINT_PREFS,
  readHintPreferences,
  writeHintPreferences
} from '../src/hints/preferences.js';
import {resolveHintLesson,resolveHintLessonId} from '../src/hints/lesson-link.js';
import {nextAdventureHint,gridsAndHouses} from '../src/hints/adventure.js';

function memoryStorage(initial={}){
  const map=new Map(Object.entries(initial));
  return {
    getItem:key=>map.has(key)?map.get(key):null,
    setItem:(key,value)=>{map.set(key,String(value));}
  };
}

test('hint preferences return defaults when storage is absent or corrupt',()=>{
  assert.deepEqual(readHintPreferences(null),DEFAULT_HINT_PREFS);
  assert.deepEqual(readHintPreferences(memoryStorage()),DEFAULT_HINT_PREFS);
  assert.deepEqual(readHintPreferences(memoryStorage({[HINT_PREFS_KEY]:'{bad json'})),DEFAULT_HINT_PREFS);
});

test('hint preferences persist valid updates and sanitize invalid values',()=>{
  const store=memoryStorage();
  const updated=writeHintPreferences(store,{tier:3,cleanup:false,showProofLines:false,defaultScope:'box',trustNotes:false});
  assert.deepEqual(updated,{tier:3,cleanup:false,showProofLines:false,defaultScope:'box',trustNotes:false});
  assert.deepEqual(readHintPreferences(store),updated);

  const sanitized=writeHintPreferences(store,{tier:99,cleanup:'yes',showProofLines:1,defaultScope:'diagonal',trustNotes:'yes'});
  assert.deepEqual(sanitized,DEFAULT_HINT_PREFS);
  assert.deepEqual(readHintPreferences(store),DEFAULT_HINT_PREFS);
});

test('resolveHintLesson maps built-in lessons 1-25 and Sudopedia 26+ accurately',()=>{
  assert.equal(resolveHintLessonId({method:'peer_elimination'}),1);
  assert.equal(resolveHintLessonId({method:'naked_single'}),2);
  assert.equal(resolveHintLessonId({method:'naked_subset',subsetSize:2}),3);
  assert.equal(resolveHintLessonId({method:'naked_subset',subsetSize:3}),4);
  assert.equal(resolveHintLessonId({method:'hidden_subset'}),5);
  assert.equal(resolveHintLessonId({method:'locked_candidate'}),6);
  assert.equal(resolveHintLessonId({method:'x_wing'}),7);
  assert.equal(resolveHintLessonId({method:'swordfish'}),8);
  assert.equal(resolveHintLessonId({method:'jellyfish'}),9);
  assert.equal(resolveHintLessonId({method:'xy_wing'}),10);
  assert.equal(resolveHintLessonId({method:'xyz_wing'}),11);
  assert.equal(resolveHintLessonId({method:'skyscraper'}),12);
  assert.equal(resolveHintLessonId({method:'killer_sum'}),13);
  assert.equal(resolveHintLessonId({method:'thermo'}),15);
  assert.equal(resolveHintLessonId({method:'kropki'}),16);
  assert.equal(resolveHintLessonId({method:'renban'}),17);
  assert.equal(resolveHintLessonId({method:'whisper'}),18);
  assert.equal(resolveHintLessonId({method:'arrow'}),19);
  assert.equal(resolveHintLessonId({method:'xv'}),19);
  assert.equal(resolveHintLessonId({method:'region_sum'}),20);
  assert.equal(resolveHintLessonId({method:'entropic'}),21);
  assert.equal(resolveHintLessonId({method:'modular'}),22);
  assert.equal(resolveHintLessonId({method:'between'}),24);

  const skyscraperLesson=resolveHintLesson({method:'skyscraper'});
  assert.equal(skyscraperLesson.lessonId,12);
  assert.equal(skyscraperLesson.title,'Skyscraper');
  assert.equal(typeof skyscraperLesson.canPractice,'boolean');

  const kiteId=resolveHintLessonId({method:'two_string_kite'});
  assert.ok(kiteId>=26);
  const trapId=resolveHintLessonId({method:'simple_coloring'});
  assert.ok(trapId>=26);
  assert.equal(resolveHintLessonId({method:'medusa_3d'}),resolveHintLessonId({method:'medusa_wrap'}));
});

test('resolveHintLesson excludes variant skyline, adventure, assumption, and contradiction steps',()=>{
  assert.equal(resolveHintLesson({method:'skyscraper',adventure:true,level:2}),null);
  assert.equal(resolveHintLesson({method:'map_book'}),null);
  assert.equal(resolveHintLesson({method:'lineage_gate'}),null);
  assert.equal(resolveHintLesson({method:'chaos_line'}),null);
  assert.equal(resolveHintLesson({method:'search_contradiction'}),null);
  assert.equal(resolveHintLesson({method:'variant_contradiction'}),null);
  assert.equal(resolveHintLesson({method:'pencil_subset'}),null);
  assert.equal(resolveHintLesson({method:'x_wing',assumptionBased:true}),null);
  assert.equal(resolveHintLesson(null),null);
});

test('decomposed adventure.js preserves public exports and 4x4 classic solving',()=>{
  assert.equal(typeof nextAdventureHint,'function');
  assert.equal(typeof gridsAndHouses,'function');
  const puzzle={
    rows:4,cols:4,
    hintRules:['classic'],
    cells:Array.from({length:16},(_,i)=>({given:i===0?1:i===1?2:i===2?3:null}))
  };
  const progress={
    cells:puzzle.cells.map(c=>({value:c.given,corner:[],center:[],color:null})),
    visible:Array(16).fill(true)
  };
  const {domains,houses}=gridsAndHouses(puzzle,[]);
  assert.ok(domains.every(d=>d===4));
  assert.equal(houses.length,12);
  const res=nextAdventureHint(puzzle,progress,4,-1,false);
  assert.equal(res.status,'step');
  assert.equal(res.step.cell,3);
  assert.deepEqual(res.step.remaining,[4]);
});
