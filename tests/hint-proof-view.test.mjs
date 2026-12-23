import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCandidateProof,proofLinks,candidatePosition,
  describeProofLinks,drawProofLinks,drawProofNodes,proofLabel} from '../src/hints/proof-view.js';

function makeMockCtx(){
  const calls=[];
  const ctx={save(){calls.push('save');},restore(){calls.push('restore');},
    beginPath(){},moveTo(){},lineTo(){},stroke(){calls.push('stroke');},
    setLineDash(){},roundRect(){calls.push('roundRect');},fill(){calls.push('fill');},
    fillText(t){calls.push('text:'+t);},set strokeStyle(x){},set fillStyle(x){},
    set lineWidth(x){},set font(x){},set textAlign(x){},
    set textBaseline(x){},set lineCap(x){}};
  return {ctx,calls};
}

test('strong/weak links from original SudokuCoach chain remain alternating',()=>{
  const proof=normalizeCandidateProof({kind:'chain',nodes:[
    {cell:0,digit:1},{cell:0,digit:2},{cell:1,digit:2},
    {cell:1,digit:3},{cell:10,digit:3},{cell:10,digit:1}
  ]},9);
  assert.deepEqual(proofLinks(proof).map(x=>x.strong),[true,false,true,false,true]);
  assert.match(describeProofLinks(proof,9)[0],/R1C1/);
  assert.match(describeProofLinks(proof,9)[1],/弱链接/);
});

test('color links support both coach pair edges and Rust explicit edges',()=>{
  const coach={kind:'colour',nodes:[
    {cell:0,digit:1,colour:0},{cell:1,digit:1,colour:1}
  ],edges:[[0,1]]};
  const rust={...coach,edges:[{from:0,to:1,strong:true}]};
  for(const data of [coach,rust]){
    const parsed=normalizeCandidateProof(data,4);
    assert.ok(parsed);
    assert.deepEqual(parsed.edges,[{from:0,to:1,strong:true}]);
  }
});

test('proof positions scale without assuming 9x9 or 3x3 boxes',()=>{
  const pos4=candidatePosition(4,3,4,52);
  assert.equal(pos4.y,52+39);
  const pos6=candidatePosition(7,6,6,52);
  assert.equal(pos6.x,52+52/6*5);
  const pos9=candidatePosition(10,5,9,52);
  assert.equal(pos9.x,52+26);
});

test('malformed proofs are never painted or displayed',()=>{
  const valid={kind:'colour',nodes:[
    {cell:0,digit:1,colour:0},{cell:1,digit:1,colour:1}
  ],edges:[[0,1]]};
  assert.equal(normalizeCandidateProof({...valid,nodes:[{cell:81,digit:2}]},9),null);
  assert.equal(normalizeCandidateProof({...valid,edges:[[0,55]]},9),null);
  assert.equal(normalizeCandidateProof({...valid,edges:[[0,0]]},9),null);
  assert.equal(normalizeCandidateProof({...valid,nodes:[{cell:0,digit:1,colour:3},
    valid.nodes[1]]},9),null);
  assert.equal(normalizeCandidateProof({...valid,kind:'search'},9),null);
  assert.equal(normalizeCandidateProof({...valid,edges:[]},9),null);
  assert.equal(normalizeCandidateProof({kind:'chain',nodes:[{cell:0,digit:1},{cell:1,digit:1}],edges:[]},9),null);
});

test('canvas paints links before candidate nodes and respects fog visibility',()=>{
  const {ctx,calls}=makeMockCtx();
  const proof={kind:'colour',nodes:[
    {cell:0,digit:1,colour:0},{cell:1,digit:1,colour:1}
  ],edges:[[0,1]]};
  drawProofLinks(ctx,proof,4,52,true,cell=>cell===0);
  assert.equal(calls.includes('stroke'),false);
  drawProofNodes(ctx,proof,4,52,cell=>cell===0);
  assert.equal(calls.filter(x=>x==='fill').length,1);
});

test('fish proofs allow empty edges, describe bands, and mask fogged bands',()=>{
  const fish={
    kind:'fish',
    nodes:[
      {cell:0,digit:7},{cell:3,digit:7},
      {cell:18,digit:7},{cell:21,digit:7},{cell:20,digit:7,role:'fin'}
    ],
    edges:[],
    bands:[
      {axis:'row',index:0,role:'base'},
      {axis:'row',index:2,role:'base'},
      {axis:'col',index:0,role:'cover'},
      {axis:'col',index:3,role:'cover'}
    ]
  };
  const parsed=normalizeCandidateProof(fish,9);
  assert.ok(parsed);
  assert.equal(proofLabel(parsed),'鱼形结构');
  const lines=describeProofLinks(parsed,9);
  assert.ok(lines.some(l=>l.includes('基准单位')&&l.includes('第 1 行')));
  assert.ok(lines.some(l=>l.includes('覆盖单位')&&l.includes('第 1 列')));
  assert.ok(lines.some(l=>l.includes('鳍格候选')&&l.includes('R3C3')));

  const full=makeMockCtx();
  drawProofLinks(full.ctx,fish,9,52,true,()=>true);
  assert.equal(full.calls.filter(c=>c==='roundRect').length,4);

  const fogged=makeMockCtx();
  drawProofLinks(fogged.ctx,fish,9,52,true,cell=>cell>=9);
  // Only row index 2 (cells 18..26) is fully visible.
  assert.equal(fogged.calls.filter(c=>c==='roundRect').length,1);
  const foggedNodes=makeMockCtx();
  drawProofNodes(foggedNodes.ctx,fish,9,52,cell=>cell===20);
  assert.equal(foggedNodes.calls.filter(c=>c==='fill').length,1);
});

test('wing proofs preserve pivot/pincer roles and respect fog on edges',()=>{
  const wing={
    kind:'wing',
    nodes:[
      {cell:0,digit:1,role:'pivot'},
      {cell:1,digit:1,role:'pincer'},
      {cell:9,digit:2,role:'pincer'}
    ],
    edges:[
      {from:0,to:1,strong:true},
      {from:0,to:2,strong:false}
    ]
  };
  const parsed=normalizeCandidateProof(wing,9);
  assert.ok(parsed);
  assert.equal(proofLabel(parsed),'翼形结构');
  const lines=describeProofLinks(parsed,9);
  assert.ok(lines.some(l=>l.includes('枢纽格')&&l.includes('R1C1')));
  assert.ok(lines.some(l=>l.includes('翼格')&&l.includes('R1C2')));

  const vis=makeMockCtx();
  drawProofLinks(vis.ctx,wing,9,52,true,cell=>cell!==9);
  // Only edge 0->1 has both endpoints visible (each edge draws halo + stroke = 2 strokes).
  assert.equal(vis.calls.filter(c=>c==='stroke').length,2);
});

test('als proofs allow empty edges, render group cells, and skip hidden cells',()=>{
  const als={
    kind:'als',
    nodes:[
      {cell:1,digit:3,role:'stem'},
      {cell:2,digit:4,role:'rcc'}
    ],
    edges:[],
    groups:[
      {label:'ALS A',cells:[0,1],digits:[2,3,4]},
      {label:'ALS B',cells:[2,3],digits:[3,4,5]}
    ]
  };
  const parsed=normalizeCandidateProof(als,9);
  assert.ok(parsed);
  assert.equal(proofLabel(parsed),'准锁定集（ALS）');
  const lines=describeProofLinks(parsed,9);
  assert.ok(lines.some(l=>l.includes('ALS A')&&l.includes('R1C1')));
  assert.ok(lines.some(l=>l.includes('花蕊格')&&l.includes('R1C2')));

  const mock=makeMockCtx();
  drawProofLinks(mock.ctx,als,9,52,true,cell=>cell===0||cell===2);
  assert.equal(mock.calls.filter(c=>c==='roundRect').length,2);
  assert.ok(mock.calls.includes('text:A'));
  assert.ok(mock.calls.includes('text:B'));
  const nodeMock=makeMockCtx();
  drawProofNodes(nodeMock.ctx,als,9,52,cell=>cell===2);
  assert.equal(nodeMock.calls.filter(c=>c==='fill').length,1);
});
