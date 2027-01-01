import test from 'node:test';
import assert from 'node:assert/strict';
import {adventureLibrary, thirdAdventure, translateAdventureText} from '../src/sudokuvania.js';
import {filterBundledEntries} from '../src/bundled-library.js';

test('third adventure follows Lineage without modifying offline entries',()=>{
  const catalog=[{id:'digits-of-despair'},{id:'lineage-of-logic'},{id:'other'}];
  const library=adventureLibrary(catalog);
  assert.equal(catalog.length,3);
  assert.equal(library[2],thirdAdventure);
  assert.equal(thirdAdventure.puzzleUrl,'https://sudokupad.app/t1zzam1m8g?setting-largepuzzle=1');
  for(const query of ['恶魔城数独 3','sudokuvania','t1zzam1m8g'])
    assert.deepEqual(filterBundledEntries(library,{category:'adventure',query}),[thirdAdventure]);
  assert.deepEqual(filterBundledEntries(library,{category:'generated'}),[]);
});

test('whole passages win, standalone terms preserve whitespace and unknown rules',()=>{
  const dictionary={'Entryway':'入口','Entryway\nCourtyard':'入口与庭院'};
  assert.equal(translateAdventureText('Entryway\nCourtyard',dictionary),'入口与庭院');
  assert.equal(translateAdventureText('  Entryway\r\n\nEntryway 2\nconstructor',dictionary),
    '  入口\r\n\nEntryway 2\nconstructor');
  assert.equal(translateAdventureText(null,dictionary),null);
});
