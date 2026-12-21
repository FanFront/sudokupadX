import {penSegmentKey} from '../pen-lines.js';
import {PALETTE} from '../checkpoint.js';

const cells=Array.from({length:81},(_,i)=>i);
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
const sides=cells.flatMap(i=>{
  const x=i%9*2,y=Math.floor(i/9)*2,edges=[];
  if(x<16)edges.push([i,i+1,[x+2,y],[x+2,y+2]]);
  if(y<16)edges.push([i,i+9,[x,y+2],[x+2,y+2]]);
  return edges.map(([i,j,a,b])=>({i,j,key:penSegmentKey(a,b),line:{a,b,color:'#2486b3'}}));
});

function components(edges){
  const sets=cells.map(i=>[i]);
  for(const {i,j} of edges){
    if(sets[i]===sets[j])continue;
    const union=sets[i].concat(sets[j]);
    for(const k of union)sets[k]=union;
  }
  return [...new Set(sets)].map(g=>g.sort((a,b)=>a-b));
}

// Compare only the relations the player actually marked. A color can be
// reused in disconnected areas. Center lines, diagonal strokes and dots
// have no region semantics. An explicit boundary splits a color.
export function inspectChaos(progress,certificate){
  const color=i=>progress.cells?.[i]?.color;
  const ink=new Set((progress.penLines||[]).map(({a,b})=>penSegmentKey(a,b)));
  const walls=sides.filter(e=>ink.has(e.key));
  const open=sides.filter(e=>!ink.has(e.key));
  const joins=open.filter(({i,j})=>color(i)&&color(i)===color(j));
  const issues=[];
  for(const edge of [...walls,...joins]){
    const {i,j,key}=edge,wall=ink.has(key);
    if(certificate.some(g=>g.includes(i)&&g.includes(j))===wall)
      issues.push({cells:[i,j],text:name(i)+' 和 '+name(j)+(wall?
        ' 属于同一宫，请检查中间的网格边线。':' 分属不同宫，请检查相邻同色标记，或在中间画宫界。')});
  }
  const closed=components(open).filter(g=>g.length===9);
  const blocks=components(joins).filter(g=>g.length>1&&!closed.some(b=>b.includes(g[0])));
  return {walls,joins,closed,blocks,issues};
}

// A single action is either one grouped palette gesture or one pen stroke.
// Never replace an existing fill or recolor a player's border.
export function planMark(group,marks,progress){
  const inside=new Set(group);
  const outside=sides.filter(({i,j})=>inside.has(i)!==inside.has(j));
  const missing=outside.filter(e=>!marks.walls.includes(e));
  if(group.length===9&&!missing.length)return null;
  const color=i=>progress.cells[i].color;
  const blank=group.filter(i=>!color(i));
  if(blank.length){
    const forbidden=new Set(missing.map(({i,j})=>color(inside.has(i)?j:i)));
    const preferred=group.map(color).filter(Boolean);
    const fill=[...preferred,...PALETTE].find(c=>!forbidden.has(c));
    if(fill)return {type:'color',indices:blank,fill};
  }
  if(group.length===9&&missing.length)return {type:'edge',lines:missing.map(e=>e.line)};
  return null;
}

export function regionView(result,stage){
  const {mark,group,explanation,evidence}=result;
  const paint=mark.type==='color';
  const target=paint?mark.indices[0]:group[result.cols===50?4:0];
  const action=paint?'补涂 '+mark.indices.length+' 格':'补画 '+mark.lines.length+' 段宫界';
  const titles=['先看哪里','同宫与跨宫','分宫依据',action];
  const descriptions=result.cols===50?[
    '观察王座厅的'+('第 '+(Math.floor(target/50)-3)+' 行第 '+(target%50-34)+' 列')+'附近。厅内坐标从左上角算起。',
    '九个 3×3 宫互不重叠，每宫恰好覆盖第 3、6、9 行与第 3、6、9 列的一个交点。',
    evidence,explanation
  ]:[
    '观察 '+name(target)+' 周围的线索和已有标记。',
    '沿黑点和拉链扩展同宫格，低语相邻格必须分开。每宫最终要有九个连通格。',
    evidence,result.trials?.length?explanation+' 点「看推导」检查试拼如何产生矛盾。':explanation
  ];
  return {title:titles[stage-1],description:descriptions[stage-1],target,
    candidates:stage===4?'当前为预览。点「执行」'+action+'，可整步撤销。':'',
    sources:[],removed:[],concealed:true,region:stage>=3?result:null};
}

export function drawRegionPreview(ctx,preview,size){
  ctx.save();
  const {mark,group,cols=9}=preview;
  ctx.fillStyle='#1486b929';
  for(const i of group)ctx.fillRect(i%cols*size,Math.floor(i/cols)*size,size,size);
  ctx.setLineDash([5,3]);ctx.strokeStyle='#b65c07';ctx.lineWidth=2.5;
  if(mark.type==='color'){
    ctx.fillStyle=mark.fill+'a8';
    for(const i of mark.indices){
      const x=i%cols*size,y=Math.floor(i/cols)*size;
      ctx.fillRect(x,y,size,size);
      ctx.strokeRect(x+3,y+3,size-6,size-6);
    }
  }else{
    ctx.beginPath();
    for(const {a,b} of mark.lines){
      ctx.moveTo(a[0]*size/2,a[1]*size/2);ctx.lineTo(b[0]*size/2,b[1]*size/2);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// Use the existing proof player. A hypothetical region is a transient
// overlay, never a palette edit or a pen stroke in the player's history.
export function regionWalk(result){
  if(result.walks?.length)return {cell:result.group[0],walks:result.walks};
  if(!result.trials?.length)return;
  return {cell:result.group[0],walks:result.trials.map((t,i)=>({
    region:[t.anchor,...t.extra],label:'试拼 '+(i+1),
    conclusion:'排除这种宫形。'+(i+1<result.trials.length?'继续检查下一种试拼。':result.explanation),
    steps:[
      {kind:'assume',cells:[t.anchor,...t.extra],text:t.assumption+'。紫色虚线为临时标记。'},
      ...t.steps,
      {kind:'conflict',cells:t.cells,text:t.text+'，这种宫形不成立。'}
    ]
  }))};
}
