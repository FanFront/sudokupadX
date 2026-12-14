import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {ADVENTURE_HINT_COVERAGE} from '../src/hints/coverage.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';

const read=path=>readFileSync(new URL('../public/puzzles/'+path,import.meta.url),'utf8');
for(const [id,entry] of Object.entries(ADVENTURE_HINT_COVERAGE)){
  if(entry.status!=='certified')continue;
  test('verified replay · '+id,()=>{
    const source=JSON.parse(LZString.decompressFromBase64(read(id+'.scl').trim().slice(3)));
    const solution=Array.from(source.metadata.solution,Number);
    assert.equal(solution.length,81);
    const puzzle={rows:9,cols:9,rules:source.metadata.rules,sectors:[],
      cells:source.cells.flat().map(c=>({given:c.value??null})),
      regions:source.regions||[],cages:source.cages||[],
      hintConstraints:JSON.parse(read('hint-constraints/'+id+'.json')).constraints};
    const progress={visible:Array(81).fill(true),
      cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))};
    const history=[];
    let focus=-1;
    const steps=['super-linked-70qpd43i45','super-linked-f4c9vuptqj'].includes(id)?50:12;
    for(let turn=0;turn<Number(process.env.REPLAY_STEPS||steps);turn++){
      progress.proven=currentDomains(history,progress.visible);
      const base=nextAdventureHint(puzzle,progress,4,focus);
      const result=selectHint(base,puzzle,progress,4,focus);
      const updates=verifiedUpdates(puzzle,progress,result);
      const info=JSON.stringify({turn,result});
      assert.ok(updates.length,info);
      for(const u of updates){
        const answer=solution[u.index];
        assert.ok(!result.step.removed.includes(answer),info);
        if(u.value)assert.equal(Number(u.value),answer,info);
        else assert.ok(u.center.includes(String(answer)),info);
        const old=progress.cells[u.index];
        assert.ok(u.value||!old.center.length||u.center.length<old.center.length,info);
        Object.assign(old,u);
      }
      history.push(proofRecord(progress.proven,progress.visible,result.step,updates));
      if(process.env.REPLAY_FOLLOW_TARGET)focus=result.step.cell;
    }
  });
}
