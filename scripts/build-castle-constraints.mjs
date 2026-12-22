// Offline transcription of reviewed clues. Never derive a clue from the
// solution. The author digits are checked independently in the tests.
import {readFileSync,writeFileSync} from 'node:fs';
import {missilePath} from '../src/hints/adventure-lines.js';
import {blinkCells} from '../src/hints/blink.js';
import {readScl} from './read-scl.mjs';
const root=new URL('../public/puzzles/',import.meta.url);
const all=Array.from({length:81},(_,i)=>i);
const classic={type:'classic_sudoku',cells:all};
// Two decimal digits denote one-based row and column in the printed clue.
const cell=rc=>9*(Math.floor(rc/10)-1)+rc%10-1;
const rule=(type,coords,extra={})=>({type,cells:coords.map(cell),...extra});
const dot=(coords,dot='white')=>rule('kropki',coords,{dot});
const line=(start,step,count)=>Array.from({length:count},(_,i)=>start+i*step);
const clones=[[13,14,23,24],[36,37,46,47],[68,69,78,79],[81,82,91,92]];
const scan=[[44,34],[44,43],[47,46],[46,36],[67,66],[76,66],[74,64],[64,63],[55,54],[56,55]].map(c=>dot(c));
// Red vertical bars use the column number; blue horizontal bars use the
// row number. Direction is read from the arrowheads, not inferred from N.
const blink=[
  [66,'column','right'],[63,'column','right'],[49,'column','left'],
  [85,'row','up'],[25,'row','down'],[77,'row','up'],[78,'row','up'],
  [21,'column','right'],[31,'column','right'],[26,'column','right'],
  [52,'row','up'],[11,'column','right'],[44,'row','left'],[72,'column','up']
].map(([at,axis,direction])=>({type:'blink',cells:blinkCells(cell(at)),axis,direction}));
// Only the listed cells belong to the lesson. The surrounding canvas
// contains scenery and must never supply additional Sudoku houses.
const mini=(groups)=>({type:'mini_regions',groups,cells:groups.flat()});
const dragonWalls=[44,45,46,54,55,56,65].map(cell);
const dragonArrows=[[81,71,62],[93,94,84],[41,31,42],[13,12,23],[77,87,97,86],[28,39,48]];
const missiles=dragonArrows.map(arrow=>{
  const tip=cell(arrow.at(-1)),prev=cell(arrow.at(-2));
  const dr=Math.floor(tip/9)-Math.floor(prev/9),dc=tip%9-prev%9;
  return {type:'missile',cells:[cell(arrow[0]),...missilePath(tip,dr,dc,dragonWalls)],
    dr,dc,walls:dragonWalls};
});
// Geometry only. Recheck the unique layouts against the clues with
// scripts/verify-boss-layouts.py. No solved Sudoku digits are stored.
const cave={type:'cave',cells:[0,8,24,29,35,62,63,67,68],
  walls:[0, 5, 8, 9, 10, 11, 12, 21, 24, 25, 26, 27, 29, 30, 35, 43, 44, 47, 56, 59, 62, 63, 65, 67, 68, 74, 76],
  lamps:[1, 7, 17, 20, 23, 34, 38, 53, 54, 58, 61, 64, 66, 71, 72, 77]};
const chaos={type:'chaos',cells:all,cross:'whisper',groups:[
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
    [9, 18, 27, 36, 45, 54, 63, 64, 72],
    [10, 11, 12, 13, 14, 15, 19, 23, 24],
    [16, 17, 25, 26, 31, 32, 33, 34, 35],
    [20, 21, 22, 28, 29, 30, 38, 39, 47],
    [37, 46, 55, 56, 65, 66, 73, 74, 75],
    [40, 41, 42, 43, 44, 51, 53, 60, 62],
    [48, 49, 50, 57, 58, 59, 67, 68, 69],
    [52, 61, 70, 71, 76, 77, 78, 79, 80]
]};
export const castleRules={
  'boss-84lyno986x':[classic,cave],
  'boss-boss-through-the-ringer':[classic],
  'boss-boss-stalking-the-freezer':[classic],
  'boss-boss-hot-cuisine':[classic,
    ...[[22,12,21],[54,34,45],[55,74,65],[76,85,86],[83,81,92],
      [88,98,89],[56,47,57],[28,29,18],[15,27,26]].map(c=>rule('hot_arrow',c)),
    ...[[71,1,42],[41,1,30],[11,10,10],[19,10,12],[51,1,19],[15,10,0]]
      .map(([start,stride,sum])=>rule('hot_sandwich',line(start,stride,9),{sum}))],
  'super-linked-hf8r43jwsj':[
    mini([[81,91,92],[79,88,89],[17,18,28],[22,23,32],[63,73,74],[57,66,67],[35,36,46]]
      .map(g=>g.map(cell))),
    rule('thermo',[92,81]),rule('zipline',[63,73,74]),rule('zipline',[35,36,46])],
  'super-linked-7asln8p2u1':[
    mini([[7,8,13,14],[9,10,15,16],[19,20,25,26],[21,22,27,28]]),
    {type:'arrow',cells:[26,27,22]},
    // This example's four-cell path is drawn explicitly, including both bounces.
    {type:'renban',cells:[22,15,8,13]}],
  'boss-boss-the-witching-hour':[classic,...blink,
    dot([68,69],'black'),dot([47,48],'black'),dot([26,36]),dot([61,62]),
    ...[[64,73,82],[99,88,77],[33,22,11],[46,37,28]].map(c=>rule('arrow',c))],
  // Seven exact totals are usable without disclosing any unlocked recipe.
  // The sushi clue is an inequality, not an exact total.
  'boss-boss-saving-grace':[classic,...blink,
    ...[[14,10,13],[18,10,18],[11,1,11],[51,1,20],[41,1,5],[71,1,0],[11,1,15]]
      .map(([start,stride,sum])=>rule('recipe_sum',line(start,stride,9),{sum}))],
  'boss-boss-a-nights-tale':[classic,
    rule('star_count',[13,15,17,24,27,32,34,38,43,44,46,47,51,54,59,65,66,72,76,78,83],
      {weights:[3,3,3,3,1,1,1,1,1,3,3,3,1,3,1,3,3,1,3,1,3]}),
    ...[[57,58],[43,53],[85,95],[12,22],[72,73],[59,69]].map(c=>dot(c))],
  'boss-boss-bone-constrictor':[{type:'latin_square',cells:all},
    ...[[21,31],[42,52],[13,14],[55,56],[93,94],[27,28]].map(c=>dot(c,'black')),
    ...[[21,1,20],[41,1,20],[93,-10,19],[59,-1,25],[19,-1,14],[19,10,14]]
      .map(([start,step,sum])=>rule('x_sums',line(start,step,9),{sum}))],
  'boss-mtrhhm8g95':[{type:'latin_square',cells:all},chaos,
    ...[[26,27],[28,29],[52,62],[71,81],[81,82],[84,94],[64,65]].map(c=>dot(c,'black')),
    ...[[12,22,21],[82,92],[27,28,18],[79,78,87,96],[15,25]].map(c=>rule('whisper',c)),
    ...[[62,72,73,83,94],[78,88,98,97,96],[39,38,47,48,49],[65,75,66]].map(c=>rule('zipline',c))],
  'super-linked-bpij5pdi3x':[classic,...scan],
  'super-linked-gidcd5jrz7':[classic,...scan],
  'super-linked-dxr2zdfldv':[classic,
    ...dragonArrows.map(c=>rule('arrow',c)),...missiles],
  'super-linked-64c4lkb5ss':[classic,
    ...[[95,94],[24,25],[61,71],[21,11],[91,81],[28,38],[58,57],[19,29]].map(c=>rule('inequality',c))],

  'boss-boss-clones-quad':[classic,
    rule('clone',clones.flat(),{groups:clones.map(g=>g.map(cell))}),
    // Triangle tip first (smaller), base second.
    ...[[18,19],[12,13],[19,29],[25,24],[36,26],[35,36],[68,58],
      [67,68],[79,89],[88,87],[83,93],[93,92],[81,71],[64,74]]
      .map(c=>rule('inequality',c)),
    ...[[42,43],[21,31],[24,34],[34,44],[44,45],[45,46],[47,48],
      [48,49],[49,59],[59,69],[85,86],[62,63]].map(c=>dot(c))],
  'boss-boss-big-little-lines':[classic,
    ...[[36,46],[24,34],[33,34],[33,43],[42,43],[63,64],[51,61],
      [94,95],[97,98],[69,79],[59,69],[49,59],[15,16]].map(c=>dot(c)),
    // Start at the outer clue and walk inwards. Repetitions are legal.
    ...[[92,-11,2,14],[94,-11,4,8],[59,9,5,27],[16,11,4,12],
      [51,-9,5,37],[89,9,2,15],[79,9,3,8],[99,-11,9,33]]
      .map(([start,step,n,sum])=>rule('little_killer',line(start,step,n),{sum}))],
  'boss-boss-in10sity':[classic,
    ...[[14,15,16],[43,44,54],[41,51,61],[39,49,59],[68,69,79],
      [28,27,37],[63,73,74],[82,83,93],[22,23,32,33],[66,67,76,77]]
      .map(c=>rule('killer',c,{sum:10,unique:true})),
    ...[[26,27],[46,47],[53,54],[95,96],[82,92]].map(c=>rule('xv',c,{sum:10}))],
  'boss-boss-fantasy-footwork':[classic,{type:'anti_xv',cells:all},
    ...[[89,99,98],[57,68,77,66],[27,36,47,38],[24,33,44,35]].map(c=>rule('renban',c)),
    ...[[46,47,57,67],[54,65,66],[54,44,34],[37,36,35]].map(c=>rule('arrow',c))],
};

// The original byte fingerprints are reviewed separately from generation.
export function manifest(id){
  const raw=readFileSync(new URL(id+'.scl',root),'utf8').trim();
  const {data}=readScl(raw);
  let hash=0xcbf29ce484222325n;
  for(const byte of Buffer.from(raw))hash=BigInt.asUintN(64,(hash^BigInt(byte))*0x100000001b3n);
  const sourceFingerprint='fnv1a-'+hash.toString(16).padStart(16,'0');
  return {schemaVersion:1,sourcePuzzleId:data.id,sourceFingerprint,sourceDimensions:[(data.cells??data.ce).length,(data.cells??data.ce).length],
    constraints:castleRules[id]};
}
if(process.argv.includes('--write')){
  for(const id of Object.keys(castleRules)){
    const data=manifest(id);
    writeFileSync(new URL('hint-constraints/'+id+'.json',root),JSON.stringify(data,null,2)+'\n');
    console.log(id,data.sourceFingerprint,data.constraints.length);
  }
}
