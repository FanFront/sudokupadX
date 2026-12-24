import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {describeHint} from '../src/hints/format.js';
import {nextAdventureHint} from '../src/hints/adventure.js';
import {DEFAULT_HINT_PREFS} from '../src/hints/preferences.js';
import {withPeerCleanup} from '../src/hints/peer-cleanup.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const wasmJsPath=resolve(root,'public/wasm/sudokupadx_web.js');
const wasmBinPath=resolve(root,'public/wasm/sudokupadx_web_bg.wasm');
const hasWasm=existsSync(wasmJsPath)&&existsSync(wasmBinPath);

let wasmModule=null;
async function ensureWasm(){
  if(!wasmModule){
    const mod=await import(pathToFileURL(wasmJsPath).href);
    await mod.default({module_or_path:readFileSync(wasmBinPath)});
    wasmModule=mod;
  }
  return wasmModule;
}

function makeClassicScl(rows){
  const grid=rows.join('');
  const cells=Array.from({length:9},(_,r)=>Array.from({length:9},(_,c)=>{
    const ch=grid[r*9+c];
    return ch==='.'?{}:{value:ch};
  }));
  const regions=[];
  for(let br=0;br<3;br++)for(let bc=0;bc<3;bc++){
    const reg=[];
    for(let dr=0;dr<3;dr++)for(let dc=0;dc<3;dc++)reg.push([br*3+dr,bc*3+dc]);
    regions.push(reg);
  }
  return JSON.stringify({
    cells,regions,cages:[],lines:[],arrows:[],overlays:[],underlays:[],
    metadata:{rules:'标准数独',solverRules:[]}
  });
}

test('describeHint formats Box/Row/Column labels for hidden_single',()=>{
  const emptyCells=Array.from({length:81},()=>({value:null,center:[],corner:[]}));
  const box3=[6,7,8,15,16,17,24,25,26];
  const boxFormatted=describeHint({
    status:'step',
    level:1,
    step:{method:'hidden_single',cell:6,removed:[4],remaining:[3],before:[3,4],sources:box3}
  },9,emptyCells);
  assert.match(boxFormatted.description,/第 3 宫/);
  assert.match(boxFormatted.description,/R1C7/);
  assert.match(boxFormatted.description,/3/);

  const row2=Array.from({length:9},(_,c)=>9+c);
  const rowFormatted=describeHint({
    status:'step',
    level:1,
    step:{method:'hidden_single',cell:10,removed:[8],remaining:[2],before:[2,8],sources:row2}
  },9,emptyCells);
  assert.match(rowFormatted.description,/第 2 行/);
  assert.match(rowFormatted.description,/R2C2/);
  assert.match(rowFormatted.description,/2/);

  const col4=Array.from({length:9},(_,r)=>r*9+3);
  const colFormatted=describeHint({
    status:'step',
    level:1,
    step:{method:'hidden_single',cell:3,removed:[1],remaining:[4],before:[1,4],sources:col4}
  },9,emptyCells);
  assert.match(colFormatted.description,/第 4 列/);
  assert.match(colFormatted.description,/R1C4/);
  assert.match(colFormatted.description,/4/);
});

test('WASM engine reproduces screenshot board and returns direct Box 3 hidden_single R1C7=3',
  {skip:!hasWasm?'public/wasm not built':false},async ()=>{
  const {WasmPuzzleEngine}=await ensureWasm();
  const rows=[
    '.69.75.2.',
    '3...6....',
    '.7.283...',
    '947851263',
    '236.4.185',
    '158632...',
    '..3.267..',
    '79..18.4.',
    '6...9.8..'
  ];
  const noteMap={
    0:'48',3:'14',6:'34',8:'148',
    10:'28',11:'1245',12:'149',14:'49',15:'45',16:'1579',17:'78',
    18:'45',20:'145',24:'469',25:'159',26:'169',
    39:'79',41:'79',
    51:'49',52:'79',53:'479',
    54:'458',55:'18',57:'45',61:'159',62:'19',
    65:'25',66:'35',69:'356',71:'26',
    73:'12',74:'45',75:'457',77:'47',79:'35',80:'12'
  };
  const prog=Array.from({length:81},(_,i)=>({
    value:null,
    center:noteMap[i]?noteMap[i].split(''):[],
    corner:[],
    colors:[]
  }));
  const engine=new WasmPuzzleEngine();
  engine.open_puzzle(makeClassicScl(rows),'null');
  engine.restore_progress(JSON.stringify(prog));

  const trusted=JSON.parse(engine.hint_step_scoped(4,'',true,''));
  const regular=JSON.parse(engine.hint_step(4));
  const box3=[6,7,8,15,16,17,24,25,26];
  for(const res of [trusted,regular]){
    assert.equal(res.status,'step');
    assert.equal(res.level,1);
    assert.equal(res.step.method,'hidden_single');
    assert.equal(res.step.cell,6);
    assert.deepEqual(res.step.remaining,[3]);
    assert.deepEqual(res.step.sources,box3);
  }
  const formatted=describeHint(trusted,9,prog);
  assert.match(formatted.description,/第 3 宫/);
  assert.match(formatted.description,/R1C7/);
  assert.match(formatted.description,/3/);
});

test('Snyder corner-only marks never trigger notes_conflict in WASM or JS trustNotes mode',async ()=>{
  const prog=Array.from({length:81},(_,i)=>({
    value:null,
    center:[],
    corner:i===0||i===1?['5']:[],
    colors:[]
  }));
  if(hasWasm){
    const {WasmPuzzleEngine}=await ensureWasm();
    const emptyRows=Array(9).fill('.........');
    const engine=new WasmPuzzleEngine();
    engine.open_puzzle(makeClassicScl(emptyRows),'null');
    engine.restore_progress(JSON.stringify(prog));
    const wasmRes=JSON.parse(engine.hint_step_scoped(4,'',true,''));
    assert.notEqual(wasmRes.status,'notes_conflict');
  }

  const puzzle={
    rows:9,cols:9,rules:'标准数独',
    cells:Array.from({length:81},()=>({given:null})),
    regions:[],sectors:[],
    hintConstraints:[{type:'classic_sudoku',cells:Array.from({length:81},(_,i)=>i)}]
  };
  const progress={visible:Array(81).fill(true),cells:prog};
  const jsRes=nextAdventureHint(puzzle,progress,4,-1,true);
  assert.notEqual(jsRes.status,'notes_conflict');
});

test('DEFAULT_HINT_PREFS enables trustNotes and withPeerCleanup supports allowAssumed',()=>{
  assert.equal(DEFAULT_HINT_PREFS.trustNotes,true);
  const puzzle={
    rows:4,cols:4,
    cells:Array.from({length:16},()=>({given:null})),
    hintRules:[]
  };
  const progress={
    visible:Array(16).fill(true),
    cells:Array.from({length:16},(_,i)=>({
      value:null,
      center:i===1?['2','3']:i===0?['2']:[],
      corner:[]
    }))
  };
  const result={
    status:'step',
    step:{method:'naked_single',cell:0,remaining:[2],before:[2],removed:[],sources:[0],assumptionBased:true}
  };
  const primary=[{index:0,corner:[],center:[],value:'2'}];
  assert.deepEqual(withPeerCleanup(puzzle,progress,result,primary,false),primary);
  assert.deepEqual(withPeerCleanup(puzzle,progress,result,primary,true),[
    ...primary,
    {index:1,center:['3'],corner:[]}
  ]);
});

test('index.html defaults #hintTrustNotes to checked and main.js wires persistence',()=>{
  const html=readFileSync(resolve(root,'index.html'),'utf8');
  const mainJs=readFileSync(resolve(root,'src/main.js'),'utf8');
  assert.match(html,/<input[^>]*id="hintTrustNotes"[^>]*type="checkbox"[^>]*checked/);
  assert.match(mainJs,/\$\('hintTrustNotes'\)\)\$\('hintTrustNotes'\)\.checked=hintPrefs\.trustNotes/);
  assert.match(mainJs,/writeHintPreferences\(localStorage,\{trustNotes:/);
});

test('requestHint captures confirmedPreview before resetHintView and guards specialAdventure chaos flow',async ()=>{
  const mainJs=readFileSync(resolve(root,'src/main.js'),'utf8');
  const reqIdx=mainJs.indexOf('async function requestHint(');
  const cachedIdx=mainJs.indexOf('const cached=applyAutomatically&&useNotes!==true?confirmedPreview:null;',reqIdx);
  const resetIdx=mainJs.indexOf('resetHintView();',reqIdx);
  assert.ok(cachedIdx>reqIdx&&resetIdx>cachedIdx,'confirmedPreview must be captured before resetHintView()');
  assert.match(mainJs,/const specialAdventure=typed&&\(visible\.some\(v=>v===false\)\|\|[\s\S]*?\['chaos','cave','map_grid','lineage_boss'\]\.includes\(r\.type\)\)\);/);
  assert.match(mainJs,/!specialAdventure&&!onlyFocus&&!pathPreview&&!autoProof&&!regionOnly/);

  const {readScl}=await import('../scripts/read-scl.mjs');
  const {verifiedUpdates}=await import('../src/hints/verified.js');
  const {regionView}=await import('../src/hints/chaos-marks.js');
  const id='boss-mtrhhm8g95';
  const {data:source}=readScl(readFileSync(resolve(root,'public/puzzles',id+'.scl'),'utf8'));
  const rawRows=source.cells??source.ce;
  const manifest=JSON.parse(readFileSync(resolve(root,'public/puzzles/hint-constraints',id+'.json'),'utf8'));
  const puzzle={
    key:source.id,rows:9,cols:9,rules:source.metadata.rules,sectors:[],
    cells:rawRows.flatMap(row=>Array.from({length:9},(_,i)=>({given:row[i]?.value??row[i]?.v??null}))),
    regions:source.regions||source.re||[],cages:source.cages||[],hintConstraints:manifest.constraints
  };
  const progress={
    entryId:id,visible:Array(81).fill(true),penLines:[],
    cells:puzzle.cells.map(()=>({center:[],corner:[],value:null,color:null}))
  };

  const r1=nextAdventureHint(puzzle,progress,4,-1,false);
  assert.equal(r1.status,'step');
  for(const u of verifiedUpdates(puzzle,progress,r1))Object.assign(progress.cells[u.index],u);

  const r2=nextAdventureHint(puzzle,{...progress,regionOnly:true},4,-1,false);
  assert.equal(r2.status,'region');
  assert.match(regionView(r2,4).title,/补涂/);
  for(const idx of r2.mark.indices)progress.cells[idx].color=r2.mark.fill;

  const r3=nextAdventureHint(puzzle,{...progress,regionTurn:false},4,-1,false);
  assert.equal(r3.status,'step');
  for(const u of verifiedUpdates(puzzle,progress,r3))Object.assign(progress.cells[u.index],u);

  const r4=nextAdventureHint(puzzle,{...progress,regionTurn:true},4,-1,false);
  assert.equal(r4.status,'region');
  assert.match(regionView(r4,4).title,/补画/);
});
