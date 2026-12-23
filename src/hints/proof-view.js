// Candidate-level chain, colouring, fish, wing, and ALS proof UI.
// Only verified solver proof nodes are drawn; these are not player pencil marks.
const validSize=size=>[4,6,9].includes(size);
const finiteInt=value=>Number.isInteger(value);
const PROOF_KINDS=new Set(['chain','colour','fish','wing','als']);
const NODE_ROLES=new Set(['pivot','pincer','fin','rcc','stem','elim']);
const BAND_AXES=new Set(['row','col','box']);
const BAND_ROLES=new Set(['base','cover']);
const ALS_COLOURS=['#2368ab','#80549a','#0e8364','#c96f16'];

function normalizeBands(rawBands,size){
  if(!Array.isArray(rawBands)||!rawBands.length||rawBands.length>16)return [];
  const bands=[];
  for(const band of rawBands){
    if(!band||!BAND_AXES.has(band.axis)||!BAND_ROLES.has(band.role)||
       !finiteInt(band.index)||band.index<0||band.index>=size)return null;
    bands.push({axis:band.axis,index:band.index,role:band.role});
  }
  return bands;
}

function normalizeGroups(rawGroups,size){
  if(!Array.isArray(rawGroups)||!rawGroups.length||rawGroups.length>8)return [];
  const groups=[];
  for(const group of rawGroups){
    if(!group||typeof group.label!=='string'||!group.label.trim()||
       !Array.isArray(group.cells)||!group.cells.length||group.cells.length>16||
       !Array.isArray(group.digits)||!group.digits.length||group.digits.length>size)return null;
    if(!group.cells.every(c=>finiteInt(c)&&c>=0&&c<size*size))return null;
    if(!group.digits.every(d=>finiteInt(d)&&d>=1&&d<=size))return null;
    groups.push({label:group.label.trim(),cells:[...new Set(group.cells)],digits:[...new Set(group.digits)]});
  }
  return groups;
}

export function normalizeCandidateProof(raw,size){
  if(!validSize(size)||!raw||!PROOF_KINDS.has(raw.kind))return null;
  const rawNodes=Array.isArray(raw.nodes)?raw.nodes:[];
  if(rawNodes.length>128)return null;
  if(['chain','colour','wing'].includes(raw.kind)&&rawNodes.length<2)return null;
  const nodes=[];
  for(const entry of rawNodes){
    if(!entry||!finiteInt(entry.cell)||entry.cell<0||
       entry.cell>=size*size||!finiteInt(entry.digit)||
       entry.digit<1||entry.digit>size)return null;
    const colour=entry.colour;
    if(raw.kind==='colour'&&![0,1].includes(colour))return null;
    const role=NODE_ROLES.has(entry.role)?entry.role:null;
    nodes.push({
      cell:entry.cell,
      digit:entry.digit,
      ...(raw.kind==='colour'?{colour}:{}),
      ...(role?{role}:{})
    });
  }
  const bands=raw.bands!=null?normalizeBands(raw.bands,size):[];
  if(bands===null)return null;
  const groups=raw.groups!=null?normalizeGroups(raw.groups,size):[];
  if(groups===null)return null;

  const links=[];
  let edges=raw.edges;
  if(edges==null&&raw.kind==='chain')
    edges=nodes.slice(1).map((_,i)=>({from:i,to:i+1,strong:i%2===0}));
  if(edges==null)edges=[];
  if(!Array.isArray(edges)||edges.length>256)return null;
  for(const edge of edges){
    let from,to,strong;
    if(Array.isArray(edge)){
      [from,to]=edge;strong=true;
    }else if(edge){
      ({from,to,strong}=edge);
    }
    if(!finiteInt(from)||!finiteInt(to)||
       from<0||to<0||from>=nodes.length||to>=nodes.length||
       from===to||typeof strong!=='boolean')return null;
    links.push({from,to,strong});
  }
  if(raw.kind==='chain'||raw.kind==='colour'){
    if(!links.length)return null;
  }else if(raw.kind==='fish'){
    if(!bands.length&&!nodes.length)return null;
  }else if(raw.kind==='als'){
    if(!groups.length&&!nodes.length)return null;
  }else if(raw.kind==='wing'){
    if(!links.length&&nodes.length<2)return null;
  }
  return {
    kind:raw.kind,
    nodes,
    edges:links,
    ...(bands.length?{bands}:{}),
    ...(groups.length?{groups}:{})
  };
}

export function proofLinks(proof){
  return Array.isArray(proof?.edges)?proof.edges:[];
}
export function candidatePosition(cell,digit,size,cellSize=52){
  const columns=size===4?2:3;
  const rows=Math.ceil(size/columns);
  const unitX=cellSize/columns,unitY=cellSize/rows;
  return {
    x:(cell%size)*cellSize+((digit-1)%columns+.5)*unitX,
    y:Math.floor(cell/size)*cellSize+
      (Math.floor((digit-1)/columns)+.5)*unitY
  };
}
export function describeProofLinks(proof,size){
  const valid=normalizeCandidateProof(proof,size);
  if(!valid)return [];
  const cellLabel=cell=>'R'+(Math.floor(cell/size)+1)+'C'+(cell%size+1);
  const label=node=>cellLabel(node.cell)+' · '+node.digit;
  if(valid.kind==='fish'){
    const out=[];
    const base=(valid.bands||[]).filter(b=>b.role==='base');
    const cover=(valid.bands||[]).filter(b=>b.role==='cover');
    const fmtBand=b=>(b.axis==='row'?'第 '+(b.index+1)+' 行':b.axis==='col'?'第 '+(b.index+1)+' 列':'第 '+(b.index+1)+' 宫');
    if(base.length)out.push('基准单位：'+base.map(fmtBand).join('、'));
    if(cover.length)out.push('覆盖单位：'+cover.map(fmtBand).join('、'));
    const body=valid.nodes.filter(n=>n.role!=='fin');
    const fins=valid.nodes.filter(n=>n.role==='fin');
    if(body.length)out.push('鱼体候选：'+body.map(label).join('、'));
    if(fins.length)out.push('鳍格候选：'+fins.map(label).join('、'));
    return out;
  }
  if(valid.kind==='wing'){
    const out=[];
    const pivots=valid.nodes.filter(n=>n.role==='pivot');
    const pincers=valid.nodes.filter(n=>n.role==='pincer');
    if(pivots.length)out.push('枢纽格：'+[...new Set(pivots.map(label))].join('、'));
    if(pincers.length)out.push('翼格：'+[...new Set(pincers.map(label))].join('、'));
    for(const {from,to,strong} of valid.edges){
      out.push(label(valid.nodes[from])+(strong?' ━ 强链接 ━ ':' ┄ 关联 ┄ ')+label(valid.nodes[to]));
    }
    return out;
  }
  if(valid.kind==='als'){
    const out=[];
    for(const g of valid.groups||[]){
      out.push(g.label+'：'+g.cells.map(cellLabel).join('、')+' ∈ {'+g.digits.join('、')+'}');
    }
    const stems=valid.nodes.filter(n=>n.role==='stem');
    if(stems.length)out.push('花蕊格：'+[...new Set(stems.map(label))].join('、'));
    for(const {from,to,strong} of valid.edges){
      out.push(label(valid.nodes[from])+(strong?' ━ 强链接 ━ ':' ┄ 受限公共候选 RCC ┄ ')+label(valid.nodes[to]));
    }
    return out;
  }
  return valid.edges.map(({from,to,strong})=>
    label(valid.nodes[from])+(strong?' ━ 强链接 ━ ':' ┄ 弱链接 ┄ ')+
      label(valid.nodes[to]));
}
export function proofLabel(proof){
  if(proof?.kind==='colour')return '双色推理';
  if(proof?.kind==='fish')return '鱼形结构';
  if(proof?.kind==='wing')return '翼形结构';
  if(proof?.kind==='als')return '准锁定集（ALS）';
  return '交替推理链';
}

function bandRect(band,size,cellSize){
  if(band.axis==='row')return {x:1,y:band.index*cellSize+1,w:size*cellSize-2,h:cellSize-2};
  if(band.axis==='col')return {x:band.index*cellSize+1,y:1,w:cellSize-2,h:size*cellSize-2};
  if(band.axis==='box'){
    const bh=size===9?3:2,bw=size===4?2:3,perRow=size/bw;
    const br=Math.floor(band.index/perRow),bc=band.index%perRow;
    return {x:bc*bw*cellSize+1,y:br*bh*cellSize+1,w:bw*cellSize-2,h:bh*cellSize-2};
  }
  return null;
}

function bandFullyVisible(band,size,visible){
  if(band.axis==='row'){
    for(let c=0;c<size;c++)if(!visible(band.index*size+c))return false;
    return true;
  }
  if(band.axis==='col'){
    for(let r=0;r<size;r++)if(!visible(r*size+band.index))return false;
    return true;
  }
  if(band.axis==='box'){
    const bh=size===9?3:2,bw=size===4?2:3,perRow=size/bw;
    const br=Math.floor(band.index/perRow),bc=band.index%perRow;
    for(let dr=0;dr<bh;dr++)for(let dc=0;dc<bw;dc++)
      if(!visible((br*bh+dr)*size+(bc*bw+dc)))return false;
    return true;
  }
  return false;
}

export function drawProofLinks(ctx,proof,size,cellSize=52,enabled=true,visible=()=>true){
  if(!enabled)return;
  const valid=normalizeCandidateProof(proof,size);
  if(!valid)return;
  ctx.save();
  ctx.lineWidth=2.1;ctx.lineCap='round';
  if(valid.kind==='fish'&&valid.bands?.length){
    for(const band of valid.bands){
      if(!bandFullyVisible(band,size,visible))continue;
      const r=bandRect(band,size,cellSize);
      if(!r)continue;
      ctx.beginPath();
      ctx.roundRect(r.x,r.y,r.w,r.h,4);
      if(band.role==='base'){
        ctx.fillStyle='rgba(35,104,171,0.12)';
        ctx.fill();
        ctx.setLineDash([]);
        ctx.strokeStyle='rgba(35,104,171,0.55)';
        ctx.lineWidth=1.8;
        ctx.stroke();
      }else{
        ctx.fillStyle='rgba(121,77,155,0.08)';
        ctx.fill();
        ctx.setLineDash([6,4]);
        ctx.strokeStyle='rgba(121,77,155,0.65)';
        ctx.lineWidth=1.8;
        ctx.stroke();
      }
    }
  }
  if(valid.kind==='als'&&valid.groups?.length){
    for(const [gi,group] of valid.groups.entries()){
      const visCells=group.cells.filter(c=>visible(c));
      if(!visCells.length)continue;
      const stroke=ALS_COLOURS[gi%ALS_COLOURS.length];
      ctx.setLineDash([5,3]);
      ctx.strokeStyle=stroke;
      ctx.lineWidth=2.2;
      ctx.fillStyle=stroke+'18';
      for(const c of visCells){
        const x=(c%size)*cellSize+2.5,y=Math.floor(c/size)*cellSize+2.5;
        ctx.beginPath();
        ctx.roundRect(x,y,cellSize-5,cellSize-5,4);
        ctx.fill();
        ctx.stroke();
      }
      const first=visCells[0];
      const tag=group.label.replace(/^ALS\s+/,'')||String.fromCharCode(65+gi);
      ctx.setLineDash([]);
      ctx.font='bold '+Math.max(9,cellSize*.2)+'px sans-serif';
      ctx.textAlign='left';ctx.textBaseline='top';
      ctx.fillStyle=stroke;
      ctx.fillText(tag,(first%size)*cellSize+4,Math.floor(first/size)*cellSize+3);
    }
  }
  for(const {from,to,strong} of valid.edges){
    const a=valid.nodes[from],b=valid.nodes[to];
    if(!visible(a.cell)||!visible(b.cell))continue;
    const start=candidatePosition(a.cell,a.digit,size,cellSize);
    const end=candidatePosition(b.cell,b.digit,size,cellSize);
    ctx.beginPath();ctx.setLineDash([]);
    ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);
    ctx.strokeStyle='rgba(255,255,255,.84)';ctx.lineWidth=4.3;ctx.stroke();
    ctx.beginPath();ctx.setLineDash(strong?[]:[5,4]);
    ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);
    ctx.lineWidth=2.1;
    ctx.strokeStyle=valid.kind==='wing'?'#c96f16':valid.kind==='als'?'#0e8364':strong?'#2368ab':'#794d9b';
    ctx.stroke();
  }
  ctx.restore();
}
export function drawProofNodes(ctx,proof,size,cellSize=52,visible=()=>true){
  const valid=normalizeCandidateProof(proof,size);
  if(!valid)return;
  ctx.save();
  ctx.font='bold '+Math.max(10,cellSize*.22)+'px sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const last=valid.nodes.length-1;
  for(const [index,node] of valid.nodes.entries()){
    if(!visible(node.cell))continue;
    const p=candidatePosition(node.cell,node.digit,size,cellSize);
    const radius=cellSize*(size===4?.185:.135);
    let fill='#bed9f8',stroke='#366a9e',ink='#153753',dashed=false;
    if(valid.kind==='colour'){
      if(node.colour!==0){fill='#e0c7f3';stroke='#80549a';ink='#46255f';}
    }else if(valid.kind==='chain'){
      if(index===0||index===last){fill='#e0c7f3';stroke='#80549a';ink='#46255f';}
    }else if(valid.kind==='fish'){
      if(node.role==='fin'){fill='#ffe4c4';stroke='#c96f16';ink='#693200';dashed=true;}
    }else if(valid.kind==='wing'){
      if(node.role==='pivot'){fill='#ffe1b8';stroke='#c96f16';ink='#693200';}
    }else if(valid.kind==='als'){
      if(node.role==='stem'){fill='#ffe1b8';stroke='#c96f16';ink='#693200';}
      else if(node.role==='rcc'){fill='#c9f0e4';stroke='#0e8364';ink='#094736';}
    }
    ctx.beginPath();ctx.setLineDash(dashed?[3,2]:[]);
    ctx.roundRect(p.x-radius,p.y-radius,2*radius,2*radius,3);
    ctx.fillStyle=fill;ctx.fill();
    ctx.lineWidth=1.1;ctx.strokeStyle=stroke;ctx.stroke();
    ctx.fillStyle=ink;
    ctx.fillText(String(node.digit),p.x,p.y+.2);
  }
  ctx.restore();
}
