// The clue cells and rays are fixed by the three food icons in the map.
export const recipes=[
  [1596,17,[[1454,1],[654,50],[1522,-1]]],
  [1646,19,[[1924,1],[1379,-50],[563,50]]],
  [1696,9,[[1472,-1],[1868,-50],[1380,-50]]]
];
export function recipeHint(puzzle,g){
  for(const [target,total,rays] of recipes){
    const read=i=>g.visible[i]?Number(puzzle.cells[i].given??g.cells[i].value)||0:0;
    if(!g.visible[target]||!rays.every(([i])=>g.visible[i]))continue;
    let options=null;
    const sources=[];
    for(const [start,step] of rays){
      const row=Array.from({length:9},(_,k)=>read(start+(k+1)*step));
      if(row.includes(0)||new Set(row).size!==9)continue;
      sources.push(start);
      const pairs=new Set();
      for(let a=0;a<8;a++)for(let b=a+2;b<9;b++)
        if(row.slice(a+1,b).reduce((x,y)=>x+y,0)===total)
          pairs.add([row[a],row[b]].sort().join(''));
      options=options?[...options].filter(s=>pairs.has(s)):pairs;
    }
    if(sources.length<2||[...options].length!==1)continue;
    const ds=[...[...options][0]].map(Number);
    for(const [k,d] of ds.entries()){
      if(read(target+k)&&read(target+k)!==d)break;
      if(read(target+k)||!g.visible[target+k])continue;
      return {method:'map_recipe',cell:target+k,remaining:[d],level:3,adventure:true,
        before:[],removed:[],placement:true,sources,
        reason:'在 '+sources.length+' 条已填满的同类食物线上，分别找出中间数字之和为 '+
          total+' 的两个端点。共同的端点只有 '+ds.join(' 和 ')+'，按从小到大填入任务栏。'};
    }
  }
}
