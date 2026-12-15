import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const outputs=read('scripts/prepare_assets.py').split('REQUIRED = (')[1].split(')')[0];
const generated=new Set(['public/puzzles/.generator-fingerprint','src/lesson-fixtures.js']);
for(const [,folder] of outputs.matchAll(/"(public\/puzzles\/[^/]+)\//g))generated.add(folder);

test('CI caches and PR artifact transfer only generated assets',()=>{
  for(const file of ['pr-check','checks','pages']){
    const workflow=read('.github/workflows/'+file+'.yml');
    const paths=[...workflow.matchAll(/^          path: \|\n((?:            [^\n]+\n)+)/gm)];
    assert.equal(paths.length,file==='pr-check'?2:1,file);
    for(const [,lines] of paths){
      assert.deepEqual(new Set(lines.trim().split(/\s+/)),generated,file);
    }
    assert.match(workflow,/key: generated-puzzles-v2-/);
  }
});
