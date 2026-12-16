// The proof is a preview, independent of player ink and the undo stack.
// Snapshot only permanent deductions in the preview. A sibling inherits
// its parent's marks, never the deductions made under the rejected digit.
export function replayBoard(path,index){
  let marks=new Map();
  if(index<0||index>=path.steps.length)return marks;
  const parents=[];
  if(!path.region)marks.set(path.steps[0].cells[0],{digit:path.digit,trial:true});
  for(let i=1;i<=index;i++){
    const event=path.steps[i],cell=event.cells[0];
    if(event.kind==='split'||event.kind==='closed'){
      const depth=event.depth??0;
      if(parents[depth])marks=new Map(parents[depth]);
      parents.length=depth;
      if(event.kind==='split'){
        parents.push(new Map(marks));
        marks.set(cell,{digit:event.digit,trial:true});
      }
    }
    if(i===index&&event.batch){
      for(const item of event.batch)
        marks.set(item.cells[0],{mask:0,removed:item.before&~item.after});
    }
    if(event.kind==='deduction'&&event.after){
      const mask=event.after;
      if(!(mask&(mask-1)))marks.set(cell,{digit:Math.log2(mask)+1,trial:false});
      else if(i===index)marks.set(cell,{mask,removed:event.before&~mask});
    }
  }
  return marks;
}

// Map either display mode to the same deduction, including the final page.
export function replayDetail(paths,branch,index,expand){
  const steps=paths[branch].steps;
  let detailIndex=0,groupIndex=0;
  for(const event of steps){
    const width=event.batch?.length||1;
    if(expand?groupIndex===index:index<detailIndex+width)break;
    detailIndex+=width;
    groupIndex++;
  }
  return {
    index:expand?detailIndex:groupIndex,
    paths:expand?paths.map(p=>({...p,steps:p.steps.flatMap(e=>e.batch||[e])})):paths
  };
}

// Each alternative has one final page after its last event.
export function replayPosition(paths,branch,index){
  if(index<0&&branch>0)return {branch:branch-1,index:paths[branch-1].steps.length};
  const last=paths[branch].steps.length;
  if(index>last&&branch+1<paths.length)return {branch:branch+1,index:0};
  return {branch,index:Math.max(0,Math.min(index,last))};
}

// A conflict closes a single case. Stop at the following merge before
// advancing to any contradiction belonging to a different parent.
export function replayJump(path,index){
  for(let i=index+1;i<path.steps.length;i++){
    const kind=path.steps[i].kind;
    if(kind==='conflict'||kind==='closed')
      return {index:i,label:kind==='closed'?'看合并':'跳到矛盾'};
  }
  return {index:path.steps.length,label:'看排除'};
}

export function replayConclusion(step,branch,location){
  const path=step.walks[branch],next=step.walks[branch+1];
  const note=path.partial?'这里只展示一条分支，其余分支已由解题器验证。':'';
  const result=note+'因此 '+location+' 不能填 '+path.digit+'。';
  if(next)return result+'下一步检查 '+next.digit+'。';
  if(step.placement&&step.remaining.length===1)
    return result+'排除 '+step.removed.join('、')+' 后，'+location+' 只能填 '+step.remaining[0]+'。';
  return result+'剩余候选为 '+step.remaining.join('、')+'。';
}

export function replayCaption(path,index,location){
  const event=path.steps[index];
  if(!event)return '';
  const next=path.steps[index+1];
  if(['conflict','closed'].includes(event.kind)&&next?.kind==='split')
    return event.text+'\n下一步回到 '+location(next.cells[0])+'，试 '+next.digit+'。';
  if(event.kind!=='split'||!event.options)return event.text;
  const part=event.options.indexOf(event.digit)+1;
  return '第 '+(event.depth+1)+' 层 · 情况 '+part+'/'+event.options.length+'\n'+event.text;
}

export function replayIntro(path,compared,location){
  const cells=new Set(path.steps.flatMap(e=>e.cells)).size;
  const prefix=compared>1?'已比较 '+compared+' 条反证。':'';
  const shape=path.partial?'仅演示一条分支':path.steps.some(e=>e.kind==='split')?'需分情况':'无需再猜';
  return '假设 '+location+' 填 '+path.digit+'。'+prefix+shape+'，'+path.steps.length+' 步涉及 '+cells+' 格。'
    +'\n紫色是假设，绿色是推导结果。';
}

export function drawReplayMark(ctx,mark,x,y,size,n){
  ctx.save();
  ctx.translate(x+size/2,y+size/2);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  if(mark.digit){
    ctx.beginPath();
    ctx.arc(0,0,size*.34,0,Math.PI*2);
    ctx.fillStyle=mark.trial?'#6e409a':'#096752';
    ctx.fill();
    if(mark.trial){
      ctx.setLineDash([size*.075,size*.055]);
      ctx.strokeStyle='#fff';
      ctx.lineWidth=size*.025;
      ctx.stroke();
    }
    ctx.font='bold '+size*.48+'px sans-serif';
    ctx.fillStyle='#fff';
    ctx.fillText(String(mark.digit),0,1);
  }else if(mark.mask===0&&mark.removed){
    // A grouped elimination shows just one crossed digit per cell.
    ctx.beginPath();
    ctx.arc(0,0,size*.29,0,Math.PI*2);
    ctx.fillStyle='#fff';
    ctx.fill();
    ctx.fillStyle='#8e1d30';
    ctx.font='bold '+size*.43+'px sans-serif';
    ctx.fillText(String(Math.log2(mark.removed)+1),0,1);
    ctx.beginPath();
    ctx.moveTo(-size*.21,size*.21);
    ctx.lineTo(size*.21,-size*.21);
    ctx.strokeStyle='#cb1931';
    ctx.lineWidth=size*.052;
    ctx.stroke();
  }else{
    const cols=n===4?2:3,rows=Math.ceil(n/cols);
    const unit=size*.87/cols;
    ctx.font='bold '+unit*.84+'px sans-serif';
    for(let d=1;d<=n;d++){
      const bit=1<<(d-1);
      if(!((mark.mask|mark.removed)&bit))continue;
      const dx=((d-1)%cols-(cols-1)/2)*unit;
      const dy=(Math.floor((d-1)/cols)-(rows-1)/2)*unit;
      ctx.fillStyle='#fff';
      ctx.fillRect(dx-unit*.49,dy-unit*.49,unit*.98,unit*.98);
      ctx.fillStyle=mark.removed&bit?'#a91c36':'#095144';
      ctx.fillText(String(d),dx,dy+0.5);
      if(mark.removed&bit){
        ctx.beginPath();
        ctx.moveTo(dx-unit*.38,dy+unit*.38);
        ctx.lineTo(dx+unit*.38,dy-unit*.38);
        ctx.lineWidth=size*.04;
        ctx.strokeStyle='#c11a35';
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// Keep a fitted board in view. For zoomed boards, pan only the axis that
// needs it and stop at the board boundary instead of centring an edge cell.
export function hintOffset(offset,viewport,count,cellSize,position){
  const span=count*cellSize;
  if(span<=viewport)return Math.max(0,Math.min(viewport-span,offset));
  const margin=Math.min(75,viewport*.2);
  const center=(position+.5)*cellSize;
  const visible=center+offset;
  if(visible>=margin&&visible<=viewport-margin)return offset;
  return Math.min(0,Math.max(viewport-span,viewport/2-center));
}
