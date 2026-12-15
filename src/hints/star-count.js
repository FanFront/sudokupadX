// Forty-five stars exhaust 1+...+9. Digit d must therefore cover exactly
// d stars. Treat each cell as indivisible even if it contains three stars.
export function starSupports(weights,domains){
  const keep=domains.map(list=>new Set(list));
  for(let d=1;d<=9;d++){
    const optional=[];
    let left=d;
    domains.forEach((list,k)=>{
      if(!list.includes(d))return;
      if(list.length===1)left-=weights[k];
      else optional.push(k);
    });
    if(left<0)return null;
    // Bit s denotes a reachable total s. Higher totals cannot contribute.
    const sums=skip=>{
      let bits=1;
      for(const k of optional)if(k!==skip)bits|=bits<<weights[k];
      return bits&1023;
    };
    if(!(sums(-1)&(1<<left)))return null;
    for(const k of optional){
      const rest=sums(k);
      if(left<weights[k]||!(rest&(1<<(left-weights[k]))))keep[k].delete(d);
      if(!(rest&(1<<left))){
        for(const other of keep[k])if(other!==d)keep[k].delete(other);
      }
    }
  }
  return keep.every(list=>list.size)?keep:null;
}
