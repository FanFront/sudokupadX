// Browser and Android use this identical comparison for generator boards.
import {variantProof} from './variant-search.js';
import {normalizeRule} from './normalize-rules.js';
export function classicProof(puzzle,progress){
  const n=puzzle.cols;
  if(![4,6,9].includes(n)||puzzle.rows!==n||!Array.isArray(puzzle.hintRules)||
     progress.visible.length!==n*n||!progress.visible.every(Boolean))
    return {status:'unsupported',step:null};
  const h=n===9?3:2,w=n/h,houses=[];
  const add=(f,description)=>houses.push({cells:Array.from({length:n},(_,k)=>f(k)),description});
  for(let i=0;i<n;i++){
    add(k=>i*n+k,'第 '+(i+1)+' 行');
    add(k=>k*n+i,'第 '+(i+1)+' 列');
    add(k=>(Math.floor(i/h)*h+Math.floor(k/w))*n+(i%h)*w+k%w,'第 '+(i+1)+' 宫');
  }
  const values=puzzle.cells.map((c,i)=>Number(c.given??progress.cells[i].value??0));
  if(!values.every(v=>Number.isInteger(v)&&v>=0&&v<=n))return {status:'conflict',step:null};
  const candidates=values.map((v,i)=>{
    if(v)return [];
    const fixed=new Set(houses.filter(g=>g.cells.includes(i)).flatMap(g=>g.cells.map(j=>values[j])));
    return Array.from({length:n},(_,k)=>k+1).filter(d=>!fixed.has(d));
  });
  const marks=progress.cells.map(c=>(c.center?.length?c.center:c.corner||[]).map(Number));
  const rules=puzzle.hintRules
    .map(r=>normalizeRule(r,n,n))
    .filter(Boolean)
    .map(r=>r.type==='killer'?{...r,unique:true}:r);
  return variantProof(puzzle,houses,rules,{values,candidates,marks,creator:true});
}
