// Every 4x4 grid has just 288 Latin completions respecting its four boxes.
function allMiniBoards(){
  const boards=[],a=[];
  function fill(){
    const k=a.length;
    if(k===16){boards.push(a.slice());return;}
    for(let d=1;d<=4;d++){
      if(a.some((v,j)=>v===d&&(j%4===k%4||(j>>2)===(k>>2)||
        (j&10)===(k&10))))continue;
      a.push(d);fill();a.pop();
    }
  }
  fill();
  return boards;
}
const miniBoards=allMiniBoards();
function count(row){
  let height=0,n=0;
  for(const v of row)if(v>height){height=v;n++;}
  return n;
}
const puzzles=[
  {name:'舞者',extra:[1708,1709],explain:'四支箭共用同一个圆圈，每条箭杆的和必须相等且不超过 9。',
    project(v){
      const sums=[[1757,1807,1857],[1759,1808,1858,1908],[1758,1809,1860]]
        .map(ray=>ray.reduce((s,i)=>s+v[i],0));
      const d=sums[0],other=d-v[1760]-v[1810]-v[1859]-v[1909];
      if(d>9||d<5||sums.some(x=>x!==d)||other<0)return false;
      v[1708]=d;v[1709]=other;return true;
    }},
  {name:'蛇',extra:[1164,1315,1316,1317],explain:'先沿四个方向数可见的数字，再从蓝线两头往里读，等距位置必须相同。',
    project(v){
      v[1164]=count([1165,1166,1167,1168].map(i=>v[i]));
      for(let j=0;j<3;j++)v[1315+j]=count([1265,1215,1165,1115].map(i=>v[i+j]));
      const line=[1164,1165,1116,1167,1216,1265,1315,1316,1266,1217,1267,1317];
      return line.every((i,k)=>v[i]===v[line[line.length-1-k]]);
    }},
  {name:'狼',extra:[780,730,678,775,927],explain:'以红线中心为起点，把两边等距的数字配对。每一对的和相同，且等于中心数字。',
    project(v){
      const d=v[780];
      for(const [a,b] of [[730,779],[729,778],[678,827],[728,876],[727,877],[726,927],[775,878],[826,828],[777,829]]){
        if(v[a]==null)v[a]=d-v[b];
        if(v[b]==null)v[b]=d-v[a];
        if(v[a]+v[b]!==d||v[a]<0||v[b]<0)return false;
      }
      return true;
    }},
  {name:'蜘蛛',extra:[],explain:'沿每条温度计从圆头往外读，跳过网格外空格，网格内的数必须严格递增。',
    project:v=>[[316,365,416],[366,415,464],[465,414,363],[314,315],[413,364,313]]
      .every(([a,b,c])=>v[a]<v[b]&&(c===undefined||v[b]<v[c]))}
];
export function miniHint(puzzle,g,rules){
  for(const {name,extra,project,explain} of puzzles){
    const zone=rules.find(r=>r.type==='map_grid'&&r.name===name);
    if(!zone||name==='狼'&&!g.visible[351])continue;
    const {cells}=zone,indices=[...cells,...extra];
    const read=i=>puzzle.cells[i]?.given??g.cells[i]?.value;
    if(!indices.every(i=>g.visible[i])||indices.every(i=>read(i)!=null))continue;
    const legal=[];
    for(const board of miniBoards)for(const center of (name==='狼'?[2,3,4,5,6,7,8]:[null])){
      const v=Object.fromEntries(cells.map((i,j)=>[i,board[j]]));
      if(name==='狼')v[780]=center;
      if(project(v)&&indices.every(i=>read(i)==null||Number(read(i))===v[i]))legal.push(v);
    }
    if(!legal.length)continue;
    for(const i of indices){
      const d=legal[0][i];
      if(read(i)!=null||!legal.every(v=>v[i]===d))continue;
      return {cell:i,method:'map_mini',level:4,placement:true,remaining:[d],removed:[],before:[],
        adventure:true,sources:indices.filter(j=>read(j)!=null),
        reason:name+'小盘的行、列、宫各含 1 至 4。'+explain+'符合条件的 '+legal.length+' 种排法在此格都填 '+d+'。'};
    }
  }
}
