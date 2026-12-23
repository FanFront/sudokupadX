#!/usr/bin/env node
// Hint engine benchmark & regression harness.
// Usage: node scripts/benchmark-hints.mjs [--mode=quick|full] [--filter=<substr>] [--json] [--out=<path>]
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readScl} from './read-scl.mjs';
import {ADVENTURE_HINT_COVERAGE} from '../src/hints/coverage.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {selectHint} from '../src/hints/pencil-subsets.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';
import {currentDomains,proofRecord,verifiedUpdates} from '../src/hints/verified.js';
import {planMark,inspectChaos} from '../src/hints/chaos-marks.js';
import {createHintCache,buildHintCacheKey} from '../src/hints/cache.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const readPuzzle=rel=>readFileSync(resolve(root,'public/puzzles',rel),'utf8');

function parseArgs(argv){
  const opts={mode:'quick',filter:'',json:false,out:''};
  for(const arg of argv){
    if(arg.startsWith('--mode='))opts.mode=arg.slice(7);
    else if(arg.startsWith('--filter='))opts.filter=arg.slice(9);
    else if(arg==='--json')opts.json=true;
    else if(arg.startsWith('--out='))opts.out=arg.slice(6);
  }
  if(!['quick','full'].includes(opts.mode)){
    throw new Error('Invalid --mode='+opts.mode+' (expected quick or full)');
  }
  return opts;
}

function percentile(values,p){
  if(!values.length)return 0;
  const sorted=[...values].sort((a,b)=>a-b);
  const idx=Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1);
  return Number(sorted[Math.max(0,idx)].toFixed(3));
}

function round3(v){return Number(v.toFixed(3));}

function benchmarkCache(){
  const boards=[
    {
      puzzle:{
        key:'bench-4x4',rows:4,cols:4,hintRules:['classic'],
        cells:Array.from({length:16},(_,i)=>({given:i===0?1:i===1?2:i===2?3:null}))
      },
      progress:{
        entryId:'bench-4x4',visible:Array(16).fill(true),
        cells:Array.from({length:16},()=>({value:null,center:[],corner:[],color:null}))
      }
    },
    {
      puzzle:{
        key:'bench-9x9',rows:9,cols:9,hintRules:['classic'],
        cells:Array.from({length:81},(_,i)=>({given:i<8?i+1:null}))
      },
      progress:{
        entryId:'bench-9x9',visible:Array(81).fill(true),
        cells:Array.from({length:81},()=>({value:null,center:[],corner:[],color:null}))
      }
    }
  ];
  const cache=createHintCache(16);
  let hits=0,misses=0;
  const coldTimes=[],warmTimes=[];
  const rounds=10;
  for(const {puzzle,progress} of boards){
    const key=buildHintCacheKey('adventure',{puzzle,progress,tier:4,focus:-1,trustNotes:false});
    const t0=performance.now();
    const res=nextAdventureHint(puzzle,progress,4,-1,false);
    coldTimes.push(performance.now()-t0);
    misses++;
    cache.set(key,res);
  }
  for(let r=0;r<rounds;r++){
    for(const {puzzle,progress} of boards){
      const key=buildHintCacheKey('adventure',{puzzle,progress,tier:4,focus:-1,trustNotes:false});
      const t0=performance.now();
      const hit=cache.get(key);
      warmTimes.push(performance.now()-t0);
      if(hit!==undefined)hits++;else misses++;
    }
  }
  const avg=arr=>round3(arr.reduce((a,b)=>a+b,0)/Math.max(1,arr.length));
  return {coldAvgMs:avg(coldTimes),warmAvgMs:avg(warmTimes),hits,misses};
}

function replayPuzzle(id,mode){
  const {data:source}=readScl(readPuzzle(id+'.scl'));
  const rows=source.cells??source.ce;
  const solution=Array.from(source.metadata.solution,ch=>/^[1-9]$/.test(ch)?Number(ch):0);
  const size=rows.length;
  const puzzle={
    key:source.id,rows:size,cols:size,rules:source.metadata.rules,sectors:[],
    cells:rows.flatMap(row=>Array.from({length:size},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],
    hintConstraints:JSON.parse(readPuzzle('hint-constraints/'+id+'.json')).constraints
  };
  for(const [field,type] of [['antiknight','anti_knight'],['antiking','anti_king']]){
    if(source.metadata[field]===true&&!puzzle.hintConstraints.some(r=>r.type===type))
      puzzle.hintConstraints.push({type,cells:Array.from({length:81},(_,i)=>i)});
  }
  const progress={
    entryId:id,visible:Array(solution.length).fill(true),
    cells:puzzle.cells.map(()=>({center:[],corner:[],value:null}))
  };
  const mini=puzzle.hintConstraints.find(r=>r.type==='mini_regions');
  const full=mode==='full'||Boolean(mini);
  const tier=full?5:4;
  const maxSteps=full?810:['super-linked-70qpd43i45','super-linked-f4c9vuptqj'].includes(id)?50:12;
  const history=[];
  const latencies=[];
  let steps=0,contradictions=0,falseEliminations=0,completed=false;
  const startAll=performance.now();

  for(let turn=0;turn<maxSteps;turn++){
    progress.proven=currentDomains(history,progress.visible);
    const t0=performance.now();
    const base=nextAdventureHint(puzzle,progress,tier,-1);
    latencies.push(performance.now()-t0);
    if(base.status==='region'){
      const {mark}=base;
      if(mark.type==='edge')progress.penLines=[...(progress.penLines||[]),...mark.lines];
      else for(const i of mark.indices)progress.cells[i].color=mark.fill;
      const issues=inspectChaos(progress,puzzle.hintConstraints[1].groups).issues;
      if(issues.length){falseEliminations++;break;}
      progress.regionTurn=false;
      continue;
    }
    progress.regionTurn=true;
    if(base.status==='filled'||base.status==='complete'){
      const active=mini?.cells??solution.map((v,i)=>v>0?i:-1).filter(i=>i>=0);
      const ok=active.every(i=>Number(puzzle.cells[i].given??progress.cells[i].value)===solution[i]);
      if(!ok)falseEliminations++;
      completed=ok;
      break;
    }
    if(base.status!=='step'){
      if(full)falseEliminations++;
      break;
    }
    steps++;
    if(base.step?.method==='variant_contradiction')contradictions++;
    const result=selectHint(base,puzzle,progress,tier,-1);
    const primary=verifiedUpdates(puzzle,progress,result);
    const updates=withPeerCleanup(puzzle,progress,result,primary);
    if(!updates.length){
      if(full)falseEliminations++;
      break;
    }
    for(const u of updates){
      const answer=solution[u.index];
      if(primary.includes(u)&&result.step.removed?.includes(answer))falseEliminations++;
      if(u.value!=null&&Number(u.value)!==answer)falseEliminations++;
      else if(u.value==null&&!u.center.includes(String(answer)))falseEliminations++;
      Object.assign(progress.cells[u.index],u);
    }
    history.push(proofRecord(progress.proven,progress.visible,result.step,updates));
  }
  const totalMs=round3(performance.now()-startAll);
  const avgMs=round3(latencies.reduce((a,b)=>a+b,0)/Math.max(1,latencies.length));
  return {
    id,steps,contradictions,falseEliminations,completed,
    avgMs,p95Ms:percentile(latencies,0.95),maxMs:round3(Math.max(0,...latencies)),totalMs,
    _latencies:latencies
  };
}

function main(){
  const opts=parseArgs(process.argv.slice(2));
  const entries=Object.entries(ADVENTURE_HINT_COVERAGE);
  const certifiedIds=entries.filter(([,v])=>v.status==='certified').map(([id])=>id);
  const partialEntries=entries.filter(([,v])=>v.status==='partial').map(([id,v])=>({id,unmodelled:v.unmodelled}));
  const selectedIds=opts.filter?certifiedIds.filter(id=>id.includes(opts.filter)):certifiedIds;

  const coverage={
    total:entries.length,
    certified:certifiedIds.length,
    partial:partialEntries.length,
    partialEntries
  };
  const cache=benchmarkCache();
  const replays=[];
  const allLatencies=[];
  let totalSteps=0,totalContradictions=0,falseEliminations=0,totalMs=0,errorCount=0;
  for(const id of selectedIds){
    try{
      const r=replayPuzzle(id,opts.mode);
      allLatencies.push(...r._latencies);
      delete r._latencies;
      totalSteps+=r.steps;
      totalContradictions+=r.contradictions;
      falseEliminations+=r.falseEliminations;
      totalMs+=r.totalMs;
      replays.push(r);
    }catch(err){
      errorCount++;
      replays.push({id,error:String(err?.message||err),falseEliminations:1});
    }
  }
  const summary={
    mode:opts.mode,
    puzzlesRun:replays.length,
    totalSteps,
    totalContradictions,
    falseEliminations,
    errors:errorCount,
    overallAvgMs:round3(allLatencies.reduce((a,b)=>a+b,0)/Math.max(1,allLatencies.length)),
    overallP95Ms:percentile(allLatencies,0.95),
    maxStepMs:round3(Math.max(0,...allLatencies)),
    totalMs:round3(totalMs)
  };
  const report={coverage,cache,summary,replays};
  if(opts.out){
    writeFileSync(resolve(process.cwd(),opts.out),JSON.stringify(report,null,2)+'\n','utf8');
  }
  if(opts.json){
    console.log(JSON.stringify(report,null,2));
  }else{
    console.log(`=== SudokuPadX Hint Benchmark (${opts.mode}) ===`);
    console.log(`Coverage: ${coverage.certified} certified / ${coverage.partial} partial / ${coverage.total} total`);
    console.log(`Cache: cold avg ${cache.coldAvgMs}ms | warm avg ${cache.warmAvgMs}ms | hits=${cache.hits} misses=${cache.misses}`);
    console.log(`Summary: ${summary.puzzlesRun} puzzles | ${summary.totalSteps} steps | ${summary.totalContradictions} contradictions | falseElims=${summary.falseEliminations} | avg=${summary.overallAvgMs}ms p95=${summary.overallP95Ms}ms max=${summary.maxStepMs}ms | total=${summary.totalMs}ms`);
    const slowest=[...replays].filter(r=>!r.error).sort((a,b)=>b.p95Ms-a.p95Ms).slice(0,5);
    if(slowest.length){
      console.log('Top slowest (p95):');
      for(const r of slowest){
        console.log(`  - ${r.id}: steps=${r.steps} avg=${r.avgMs}ms p95=${r.p95Ms}ms max=${r.maxMs}ms${r.completed?' [completed]':''}`);
      }
    }
    for(const r of replays.filter(x=>x.error||x.falseEliminations>0)){
      console.error(`  ! ${r.id}: ${r.error||('falseEliminations='+r.falseEliminations)}`);
    }
  }
  if(falseEliminations>0||errorCount>0)process.exitCode=1;
}

main();
