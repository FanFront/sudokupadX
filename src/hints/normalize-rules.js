// Pure normalizer mapping Rust generator `hintRules` into the unified typed
// constraint schema consumed by constraint-data.js, classic-proof.js, and coach.js.

export function standardBoxDimensions(size){
  if(size===9)return [3,3];
  if(size===6)return [2,3];
  if(size===4)return [2,2];
  return null;
}

function cellIndex(value,rows,cols){
  if(Number.isInteger(value))return value>=0&&value<rows*cols?value:-1;
  if(Array.isArray(value)&&value.length>=2&&Number.isInteger(value[0])&&Number.isInteger(value[1])){
    const [r,c]=value;
    return r>=0&&r<rows&&c>=0&&c<cols?r*cols+c:-1;
  }
  return -1;
}

export function normalizeRule(raw,rows,cols){
  if(!raw||typeof raw!=='object')return raw;
  const type=raw.type;
  if(type==='parity'){
    if(raw.dot==='odd'||raw.dot==='even')return {...raw,type:raw.dot};
    return null;
  }
  if(type==='thermo_unknown'){
    return {...raw,type:'ambiguous_thermo'};
  }
  if(type==='clone'){
    if(!Array.isArray(raw.groups)&&Array.isArray(raw.cells)&&raw.cells.length===2){
      return {...raw,groups:[[raw.cells[0]],[raw.cells[1]]]};
    }
    return raw;
  }
  if(type==='region_sum'){
    if(!Array.isArray(raw.segments)&&rows===cols&&[4,6,9].includes(rows)&&
       Array.isArray(raw.cells)&&raw.cells.length>=2){
      const spec=standardBoxDimensions(rows);
      if(!spec)return raw;
      const [bh,bw]=spec;
      const boxesPerRow=cols/bw;
      const segments=[];
      let lastBox=-1;
      for(const entry of raw.cells){
        const idx=cellIndex(entry,rows,cols);
        if(idx<0)return raw;
        const r=Math.floor(idx/cols),c=idx%cols;
        const box=Math.floor(r/bh)*boxesPerRow+Math.floor(c/bw);
        if(box!==lastBox){
          segments.push([idx]);
          lastBox=box;
        }else{
          segments[segments.length-1].push(idx);
        }
      }
      if(segments.length>=2)return {...raw,segments};
    }
    return raw;
  }
  return raw;
}
