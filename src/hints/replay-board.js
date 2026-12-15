// The proof is a preview, independent of player ink and the undo stack.
// Each expanded leaf replays its own premises from the root assumption.
export function replayBoard(path,index){
  const marks=new Map();
  if(index<0||index>=path.steps.length)return marks;
  const root=path.steps[0].cells[0];
  const restart=()=>{
    marks.clear();
    marks.set(root,{digit:path.digit,trial:true});
  };
  restart();
  for(let i=1;i<=index;i++){
    const event=path.steps[i],cell=event.cells[0];
    if(path.steps[i-1].kind==='conflict'||event.kind==='closed')restart();
    if(event.kind==='split')marks.set(cell,{digit:event.digit,trial:true});
    if(event.kind==='deduction'&&event.after){
      const mask=event.after;
      if(!(mask&(mask-1)))marks.set(cell,{digit:Math.log2(mask)+1,trial:false});
      else if(i===index)marks.set(cell,{mask,removed:event.before&~mask});
    }
  }
  return marks;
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
