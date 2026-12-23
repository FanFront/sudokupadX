import test from 'node:test';
import assert from 'node:assert/strict';
import {describeHint,cellName} from '../src/hints/format.js';

test('hidden single describes its target and source cells',()=>{
  const hint=describeHint({status:'step',level:1,step:{
    method:'hidden_single',cell:4,removed:[1,2],remaining:[3],before:[1,2,3],
    sources:[0,1,2,3,4,5,6,7,8]}},9);
  assert.match(hint.title,/隐性唯一数/);
  assert.match(hint.description,/确定填入 3/);
  assert.deepEqual(hint.sources,[0,1,2,3,5,6,7,8]);
  assert.equal(hint.target,4);
  assert.equal(hint.placement,true);
  assert.equal(cellName(80,9),'R9C9');
});
test('candidate elimination is not incorrectly described as placement',()=>{
  const hint=describeHint({status:'step',level:3,step:{
    method:'x_wing',cell:60,removed:[9],remaining:[2,5],
    before:[2,5,9],sources:[4,13,31,40]}},9);
  assert.equal(hint.placement,false);
  assert.match(hint.description,/排除候选数 9/);
});
test('level-5 contradiction says it is not pure human logic',()=>{
  const hint=describeHint({status:'step',level:5,step:{
    method:'search_contradiction',cell:30,removed:[5],
    remaining:[3,7],before:[3,5,7],sources:[30]}},9);
  assert.match(hint.description,/不是前四级纯逻辑技巧/);
  assert.equal(hint.placement,false);
});
test('no proof means no fabricated highlights',()=>{
  for(const status of ['complete','stalled','search_limit','not_unique']){
    const hint=describeHint({status,level:5,step:null},9);
    assert.equal(hint.target,-1);
    assert.deepEqual(hint.sources,[]);
  }
});


test('2/7 center notes remove redundant 1..9 display and target only marked digits',()=>{
  const cells=Array.from({length:81},()=>({center:[],corner:[]}));
  cells[0]={center:['2','7'],corner:[]};
  const result=describeHint({status:'step',level:1,step:{
    method:'peer_elimination',cell:0,removed:[1,7],remaining:[2,3,4,5,6,8,9],
    before:[1,2,3,4,5,6,7,8,9],sources:[1]}},9,cells);
  assert.match(result.candidates,/已标候选：2、7/);
  assert.match(result.candidates,/本步可删：7/);
  assert.match(result.candidates,/手记剩余：2/);
  assert.doesNotMatch(result.candidates,/此前候选：1、2、3/);
  assert.deepEqual(result.removed,[7]);
  assert.equal(result.placement,false);
  assert.match(result.candidates,/尚未证明唯一/);
});
test('corner note fallback and note exhaustion remain explicit',()=>{
  const cells=Array.from({length:16},()=>({center:[],corner:[]}));
  cells[4]={center:[],corner:['3']};
  const result=describeHint({status:'step',level:1,step:{
    method:'peer_elimination',cell:4,removed:[3],remaining:[1,2,4],
    before:[1,2,3,4],sources:[0]}},4,cells);
  assert.deepEqual(result.removed,[3]);
  assert.match(result.candidates,/请检查是否漏标/);
});
test('no new marked candidate returns a neutral explanation without highlights',()=>{
  const hint=describeHint({status:'notes_current',step:null,level:1},9);
  assert.equal(hint.target,-1);
  assert.match(hint.description,/标记的候选数没有新排除项/);
});

import {readFileSync} from 'node:fs';
import {TECHNIQUES,techniqueTitle} from '../src/hints/format.js';
import {guideView} from '../src/hints/guide.js';

test('format.js TECHNIQUES has no duplicate keys and disambiguates skyscraper',()=>{
  const src=readFileSync(new URL('../src/hints/format.js',import.meta.url),'utf8');
  const match=src.match(/export const TECHNIQUES=Object\.freeze\(\{([\s\S]*?)\}\);/);
  assert.ok(match);
  const keys=[...match[1].matchAll(/(?:^|[,{\s])([a-z0-9_]+)\s*:/gm)].map(m=>m[1]);
  assert.equal(keys.length,new Set(keys).size,'duplicate key in TECHNIQUES');
  assert.equal(techniqueTitle('skyscraper',{adventure:false,level:3}),'摩天楼（Skyscraper）');
  assert.equal(techniqueTitle('skyscraper',{adventure:true,level:2}),'摩天楼可见数');
  const classic=describeHint({status:'step',level:3,step:{method:'skyscraper',cell:0,removed:[5],remaining:[1,2],before:[1,2,5],sources:[1,2,3]}},9);
  const clue=describeHint({status:'step',level:2,step:{method:'skyscraper',adventure:true,level:2,cell:0,removed:[9],remaining:[1,2],before:[1,2,9],sources:[1,2]}},9);
  assert.match(classic.title,/摩天楼（Skyscraper）/);
  assert.match(clue.title,/摩天楼可见数/);
  assert.match(guideView(classic,'skyscraper',9,2).description,/双位置强链/);
  assert.match(guideView(clue,'skyscraper',9,2).description,/外侧可见楼数/);
});

test('every Rust allowed_focus and sudoku-core method has label, explanation, and guide prompt',()=>{
  const rust=readFileSync(new URL('../crates/sudokupadx-core/src/creator.rs',import.meta.url),'utf8');
  const fnMatch=rust.match(/fn allowed_focus[\s\S]*?matches!\(method,([\s\S]*?)\)/);
  assert.ok(fnMatch);
  const rustMethods=[...fnMatch[1].matchAll(/"([a-z0-9_]+)"/g)].map(m=>m[1]);
  const adapter=readFileSync(new URL('../src/hints/sudoku-core-adapter.js',import.meta.url),'utf8');
  const tblMatch=adapter.match(/const techniqueTable=Object\.freeze\(\{([\s\S]*?)\}\);/);
  assert.ok(tblMatch);
  const coreMethods=[...tblMatch[1].matchAll(/\['([a-z0-9_]+)',/g)].map(m=>m[1]);
  const all=[...new Set([...rustMethods,...coreMethods])];
  assert.ok(all.length>=35);
  for(const method of all){
    assert.ok(TECHNIQUES[method],'missing TECHNIQUES label for '+method);
    const desc=describeHint({status:'step',level:3,step:{method,cell:0,removed:[2],remaining:[1,3],before:[1,2,3],sources:[1]}},9);
    assert.ok(!desc.description.includes('遵循已知数独规则。'),'missing ruleText for '+method);
    const g=guideView(desc,method,9,2);
    assert.ok(!g.description.includes('试着用这项技巧缩小这一带的候选范围。'),'missing guide prompt for '+method);
  }
});
