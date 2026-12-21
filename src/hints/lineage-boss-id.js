// These two SCLs predate embedded hint manifests. Attach the reviewed
// classic grid only at the catalog boundary, never to arbitrary imports.
const fingerprints={
  'boss-boss-through-the-ringer':'6ecbaa35585a8990',
  'boss-boss-stalking-the-freezer':'0a1b3d30479403f1'
};
export function bindLineageGrid(id,input,puzzle){
  if(!Object.hasOwn(fingerprints,id)||puzzle.rows!==9||puzzle.cols!==9)return;
  let hash=0xcbf29ce484222325n;
  for(const byte of new TextEncoder().encode(input.trim()))
    hash=BigInt.asUintN(64,(hash^BigInt(byte))*0x100000001b3n);
  if(hash.toString(16).padStart(16,'0')===fingerprints[id])
    puzzle.hintConstraints=[{type:'classic_sudoku',cells:Array.from({length:81},(_,i)=>i)}];
}

const keys={
  'stalking-the-freezer':'2c772c703a48c56f2e4436db776a01d3',
  'through-the-ringer':'08d46834aa41a14271537f469d1a6c88',
  'a-nights-tale':'db64027b075776f0c865045f12336dc2',
  'saving-grace':'277e99a63d8d8331a2481a66f6faee7a',
  'bone-constrictor':'a28a1bba2d81db0365df56a41bf8fb36'
};
export const isLineageSpecial=id=>typeof id==='string'&&id.startsWith('boss-boss-')&&Object.hasOwn(keys,id.slice(10));
export function lineageBoss(p,id){
  if(!isLineageSpecial(id)||p?.rows!==9||p.cols!==9)return;
  const key=id.slice(10);
  if(p.key!=='sxsm_SkepticalMario_'+keys[key])return;
  const type=key==='bone-constrictor'?'latin_square':'classic_sudoku';
  if(p.hintConstraints?.some(r=>r.type===type&&r.cells?.length===81&&r.cells.every((v,i)=>i===v)))return key;
}
