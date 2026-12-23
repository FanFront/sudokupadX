import {planMark,inspectChaos} from '../src/hints/chaos-marks.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readScl} from '../scripts/read-scl.mjs';
import {ADVENTURE_HINT_COVERAGE} from '../src/hints/coverage.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';

const read=path=>readFileSync(new URL('../public/puzzles/'+path,import.meta.url),'utf8');
for(const [id,entry] of Object.entries(ADVENTURE_HINT_COVERAGE)){
  if(entry.status!=='certified')continue;
  test('verified replay · '+id,()=>{
    const {data:source}=readScl(read(id+'.scl'));
    const rows=source.cells??source.ce;
    const solution=Array.from(source.metadata.solution,ch=>/^[1-9]$/.test(ch)?Number(ch):0);
    const size=rows.length;
    assert.equal(solution.length,size*size);
    const puzzle={key:source.id,rows:size,cols:size,rules:source.metadata.rules,sectors:[],
      cells:rows.flatMap(row=>Array.from({length:size},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
      regions:source.regions||source.re||[],cages:source.cages||[],
      hintConstraints:JSON.parse(read('hint-constraints/'+id+'.json')).constraints};
    // Mirror Rust's import of explicit boolean metadata in addition to the sidecar.
    for(const [field,type] of [['antiknight','anti_knight'],['antiking','anti_king']]){
      if(source.metadata[field]===true&&!puzzle.hintConstraints.some(r=>r.type===type))
        puzzle.hintConstraints.push({type,cells:Array.from({length:81},(_,i)=>i)});
    }
    const progress={entryId:id,visible:Array(solution.length).fill(true),
      cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))};
    // Direct verification gets no solution field, and must ignore even a
    // deliberately misleading single pencil mark on the selected square.
    const mini=puzzle.hintConstraints.find(r=>r.type==='mini_regions');
    const target=puzzle.cells.findIndex((c,i)=>c.given==null&&solution[i]>0&&(!mini||mini.cells.includes(i)));
    const marked=structuredClone(progress);
    if(id==='boss-mtrhhm8g95'){
      // Verify the single-square proof with all player borders present.
      // Replay itself still starts completely blank.
      for(const group of puzzle.hintConstraints[1].groups){
        const mark=planMark(group,{walls:[]},{cells:marked.cells.map(()=>({color:'filled'}))});
        marked.penLines=[...(marked.penLines||[]),...mark.lines];
      }
    }
    marked.onlyFocus=true;
    marked.cells[target].center=[String(solution[target]%9+1)];
    const direct=nextAdventureHint(puzzle,marked,5,target);
    if(mini)assert.equal(direct.status,'focus_unproved');
    else{
      assert.equal(direct.step?.cell,target,id+' '+direct.status);
      assert.deepEqual(direct.step.remaining,[solution[target]]);
    }
    const history=[];
    let focus=-1;
    const full=Boolean(mini)||process.env.REPLAY_FULL==='1';
    const tier=full?Number(process.env.REPLAY_TIER||5):4;
    let proofs=0;
    const steps=['super-linked-70qpd43i45','super-linked-f4c9vuptqj'].includes(id)?50:12;
    for(let turn=0;turn<(full?810:Number(process.env.REPLAY_STEPS||steps));turn++){
      progress.proven=currentDomains(history,progress.visible);
      const base=nextAdventureHint(puzzle,progress,tier,focus);
      if(base.status==='region'){
        const {mark}=base;
        if(mark.type==='edge')progress.penLines=[...(progress.penLines||[]),...mark.lines];
        else for(const i of mark.indices)progress.cells[i].color=mark.fill;
        assert.deepEqual(inspectChaos(progress,puzzle.hintConstraints[1].groups).issues,[]);
        progress.regionTurn=false;
        continue;
      }
      progress.regionTurn=true;
      if(full&&base.status==='filled'){
        const active=mini?.cells??solution.map((v,i)=>v>0?i:-1).filter(i=>i>=0);
        for(const i of active)assert.equal(Number(puzzle.cells[i].given??progress.cells[i].value),solution[i]);
        console.log(id,turn,'steps',proofs,'contradictions');
        return;
      }
      if(base.step?.method==='variant_contradiction')proofs++;
      const result=selectHint(base,puzzle,progress,tier,focus);
      const primary=verifiedUpdates(puzzle,progress,result);
      const updates=process.env.REPLAY_CLEANUP==='0'?primary:
        withPeerCleanup(puzzle,progress,result,primary);
      const info=JSON.stringify({turn,result});
      assert.ok(updates.length,info);
      for(const u of updates){
        if(mini)assert.ok(mini.cells.includes(u.index));
        const answer=solution[u.index];
        if(primary.includes(u))assert.ok(!result.step.removed.includes(answer),info);
        if(u.value)assert.equal(Number(u.value),answer,info);
        else assert.ok(u.center.includes(String(answer)),info);
        const old=progress.cells[u.index];
        assert.ok(u.value||!old.center.length||u.center.length<old.center.length,info);
        Object.assign(old,u);
      }
      history.push(proofRecord(progress.proven,progress.visible,result.step,updates));
      if(process.env.REPLAY_FOLLOW_TARGET)focus=result.step.cell;
    }
    if(full)assert.fail("Replay exceeded the step limit");
  });
}
