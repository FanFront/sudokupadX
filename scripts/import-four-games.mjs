#!/usr/bin/env node
/**
 * Capture source SudokuPad puzzles, retaining puzzle constraints/solutions
 * verbatim. A separately reviewed zh-Hans locale is applied only at display
 * time. Existing local snapshots never require the network at build time.
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {readScl as normalize} from './read-scl.mjs';

const roots=[
  {id:'k4995f3fx1',url:'https://sudokupad.app/k4995f3fx1?setting-outlinesonlines=0'},
  {id:'utmh5dybvf',url:'https://sudokupad.app/utmh5dybvf?setting-digitoutlines=0'},
  {id:'mfhh567b60',url:'https://sudokupad.app/mfhh567b60'},
  {id:'k7qc98e00u',url:'https://sudokupad.app/k7qc98e00u?setting-nogrid'}
];
const directory='public/puzzles';
await mkdir(directory,{recursive:true});
const summaries={};
const puzzles=roots.map(p=>({...p,depth:0})),seen=new Set(roots.map(p=>p.id));
const MAX_RELATED=120,MAX_DEPTH=15;


async function download(id) {
  const endpoints=[
    'https://sudokupad.app/api/puzzle/'+id,
    'https://sudokupad.svencodes.com/ctclegacy/'+id
  ];
  const failures=[];
  for(const url of endpoints) {
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(45000),headers:{accept:'text/plain, application/json'}});
      if(!response.ok)throw Error('HTTP '+response.status);
      return normalize(await response.text());
    }catch(error){failures.push(url+': '+error.message);}
  }
  throw Error('Unable to capture '+id+'\n'+failures.join('\n'));
}
for(const game of puzzles) {
  const file=join(directory,'new-'+game.id+'.scl');
  let parsed;
  try {
    const stored=await readFile(file,'utf8');
    parsed=normalize(stored);
    console.log(game.id+': using committed offline source');
  }catch {
    parsed=await download(game.id);
    await writeFile(file,parsed.value+'\n');
    console.log(game.id+': downloaded and verified original SCL');
  }
  const data=parsed.data, meta=data.metadata||data.me||{};
  const cells=data.cells||data.ce;
  summaries[game.id]={
    url:game.url, group:game.group||game.id, parent:game.parent||null,
    depth:game.depth, kind:game.group?'linked':'standalone', rows:cells.length,
    cols:Math.max(0,...cells.map(row=>Array.isArray(row)?row.length:0)),
    title:meta.title||data.title||'',
    author:meta.author||'',
    rules:meta.rules||'',
    msgcorrect:meta.msgcorrect||'',
    grids:(meta.grids||[]).map(grid=>({
      title:grid.title||'',rules:grid.rules||'',author:grid.author||''
    }))
  };
  if(game.depth<MAX_DEPTH) {
    const sources=[String(meta.rules||''),String(meta.msgcorrect||''),
      ...(meta.grids||[]).map(grid=>String(grid.rules||''))];
    for(const link of sources.join('\n').matchAll(/https:\/\/sudokupad\.app\/([a-z0-9]{10})(?:\?[^\s)\]]*)?/gi)) {
      const id=link[1].toLowerCase();
      if(seen.has(id))continue;
      seen.add(id);
      if(puzzles.length>=MAX_RELATED)throw Error('Too many related puzzles; review navigation graph');
      puzzles.push({id,url:link[0],group:game.group||game.id,parent:game.id,depth:game.depth+1});
    }
  }
  console.log(game.id+': '+summaries[game.id].rows+'x'+summaries[game.id].cols+
    ' ('+summaries[game.id].title+')');
}
console.log('Captured '+puzzles.length+' main/linked puzzles');
await writeFile(join(directory,'new-games-source-text.json'),
  JSON.stringify(summaries,null,2)+'\n');
