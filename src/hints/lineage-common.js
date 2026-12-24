// Numeric domains include zero for the secret rooms and cipher table.
const range=n=>Array.from({length:n},(_,k)=>k);
const bit=d=>1<<d;
const digits=range(1024).map(m=>range(10).filter(d=>m&bit(d)));
const single=m=>m&&!(m&(m-1));
const at=([r,c])=>Math.floor(r)*50+Math.floor(c);
const name=i=>'R'+(1+Math.floor(i/50))+'C'+(i%50+1);
const artifacts=(p,lit)=>[...new Set([...p.underlays,...(p.overlays??[])].filter(a=>a.text==='🏺').map(a=>at(a.center)).filter(i=>lit(i)&&!p.sectors[35].cells.includes(i)))];

function placement(cell,d,reason,sources,method='lineage_logic',before=[]){
  const domain=Array.isArray(before)&&before.length?before:[];
  const removed=domain.length?domain.filter(x=>x!==d):[];
  return {status:'step',level:4,step:{cell,method,level:4,before:domain,remaining:[d],removed,
    sources,reason,adventure:true,placement:true}};
}

function elimination(cell,removed,remaining,before,reason,sources,method='lineage_logic',assumptionBased=false){
  return {status:'step',level:4,step:{cell,method,level:4,before,remaining,removed,
    sources,reason,adventure:true,placement:false,forceElimination:true,
    ...(assumptionBased?{assumptionBased:true}:{})}};
}


export {range,bit,digits,single,at,name,artifacts,placement,elimination};
