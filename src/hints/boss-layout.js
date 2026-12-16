// Offline geometry is tied to the exact SCL by the Rust manifest loader.
// Recompute every lamp count from rays, including the lamp itself.
const board=Array.from({length:81},(_,i)=>i);
const neighbors=board.map(i=>board.filter(j=>
  Math.abs(i%9-j%9)+Math.abs(Math.floor(i/9)-Math.floor(j/9))===1));
function connected(cells,seeds=cells.slice(0,1)){
  const reached=new Set(seeds);
  for(const i of reached)for(const j of neighbors[i])if(cells.includes(j))reached.add(j);
  return reached.size===cells.length;
}
export function caveCounts({cells,walls,lamps}){
  if(!walls||!lamps||!cells.every(i=>walls.includes(i))||
    lamps.some(i=>walls.includes(i)))return null;
  const open=board.filter(i=>!walls.includes(i));
  if(!connected(open)||!connected(walls,walls.filter(i=>neighbors[i].length<4)))return null;
  const counts=[],lit=new Set();
  for(const cell of cells){
    const sources=neighbors[cell].filter(i=>lamps.includes(i));
    if(!sources.length)return null;
    counts.push({cell,sources,digit:sources.length,wall:true});
  }
  for(const cell of lamps){
    const sources=[];
    for(const step of [-9,9,-1,1]){
      for(let i=cell+step;neighbors[i-step].includes(i)&&!walls.includes(i);i+=step){
        if(lamps.includes(i))return null;
        sources.push(i);lit.add(i);
      }
    }
    if(sources.length>8)return null;
    lit.add(cell);
    counts.push({cell,sources,digit:sources.length+1,wall:false});
  }
  return lit.size===open.length?counts:null;
}
export function validChaos(groups,rules){
  if(groups?.length!==9||groups.some(g=>g?.length!==9||!connected(g))||
    new Set(groups.flat()).size!==81)return false;
  const index=board.map(i=>groups.findIndex(g=>g.includes(i)));
  for(const [type,count] of [['whisper',5],['zipline',4],['kropki',7]]){
    const lines=rules.filter(r=>r.type===type);
    if(lines.length!==count)return false;
    for(const {cells} of lines)for(let k=1;k<cells.length;k++){
      if((index[cells[k]]!==index[cells[k-1]])!==(type==='whisper'))return false;
    }
  }
  return true;
}
export function caveHint(rule,state,focus){
  const coords=i=>'R'+(Math.floor(i/9)+1)+'C'+(i%9+1);
  const open=rule.counts.filter(x=>!state.values[x.cell]);
  const clue=open.find(x=>x.cell===focus)||open[0];
  if(!clue)return;
  const {cell,sources,digit,wall}=clue,before=state.candidates[cell];
  if(!before?.includes(digit))return;
  const reason='按已验证的洞穴布局，'+(wall?
    '这格是墙。上下左右的提灯位于 '+sources.map(coords).join('、')+'，因此墙上填 '+digit+'。':
    '这里有灯。沿行列看，光在墙前停止。灯本身也算一格，所以填 1 ＋ '+sources.length+' ＝ '+digit+'。');
  return {method:'cave',level:3,adventure:true,placement:true,cell,sources,reason,
    before,remaining:[digit],removed:before.filter(d=>d!==digit)};
}

// A transient overlay. Nothing here touches player colors, values or history.
export function drawBossLayout(ctx,layout,size){
  ctx.save();
  if(layout.type==='cave'){
    for(const i of layout.walls){
      ctx.fillStyle='#19305255';
      ctx.fillRect(i%9*size,Math.floor(i/9)*size,size,size);
    }
    for(const i of layout.lamps){
      ctx.beginPath();
      ctx.arc((i%9+.5)*size,(Math.floor(i/9)+.5)*size,size*.37,0,2*Math.PI);
      ctx.fillStyle='#ffcc4366';ctx.fill();
      ctx.strokeStyle='#ae6700';ctx.lineWidth=2;ctx.stroke();
    }
  }else{
    for(const [cells,ink] of [[layout.focus,'#168cdc52'],[layout.accent,'#ff951354']]){
      if(!cells)continue;
      ctx.fillStyle=ink;
      for(const i of cells)ctx.fillRect(i%9*size,Math.floor(i/9)*size,size,size);
    }
    ctx.lineWidth=3;
    ctx.strokeStyle='#155b83';
    ctx.beginPath();
    for(const group of layout.groups)for(const i of group){
      const x=i%9*size,y=Math.floor(i/9)*size;
      if(!group.includes(i-9)){ctx.moveTo(x,y);ctx.lineTo(x+size,y);}
      if(!group.includes(i+9)){ctx.moveTo(x,y+size);ctx.lineTo(x+size,y+size);}
      if(i%9===8||!group.includes(i+1)){ctx.moveTo(x+size,y);ctx.lineTo(x+size,y+size);}
      if(i%9===0||!group.includes(i-1)){ctx.moveTo(x,y);ctx.lineTo(x,y+size);}
    }
    ctx.rect(0,0,size*9,size*9);
    ctx.stroke();
  }
  ctx.restore();
}
