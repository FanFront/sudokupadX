// Targeted Coach Mode:
// 1. "Explain My Mistake" (diagnoseMistakes): explains *why* a placed digit or
//    pencilmark is wrong using visible peers, typed variant constraints,
//    verified logical domains, and synchronous dead-end propagation — without
//    spoiling the solution.
// 2. "Region-Scoped Nudge" (buildRegionOptions / resolveRegionScope /
//    regionScopedNudge): restricts hints to a chosen box, row, column, or
//    sector so players can ask for help only where they are looking.
import {buildConflictHouses} from '../conflicts.js';
import {typedConstraints} from './constraint-data.js';
import {pairRules} from './constraint-propagation.js';
import {standardBoxDimensions} from './normalize-rules.js';
import {cellName} from './format.js';
import {nextAdventureHint} from './adventure.js';
import {gridsAndHouses} from './board-layout.js';
import {computeVerifiedDomains} from './domain-propagation.js';

const digitValue=v=>/^[1-9]$/.test(String(v??''))?Number(v):0;
const uniqueList=items=>[...new Set(items)];
const PRIMES=new Set([2,3,5,7,11,13,17]);

function visibleValues(puzzle,progress){
  const total=puzzle?.cells?.length||0;
  return Array.from({length:total},(_,i)=>{
    if(progress?.visible?.[i]===false)return 0;
    const raw=puzzle.cells[i]?.given??progress?.cells?.[i]?.value??null;
    return digitValue(raw);
  });
}

function noteSetForCell(progress,index){
  const cell=progress?.cells?.[index];
  if(!cell)return [];
  return uniqueList([...(cell.center||[]),...(cell.corner||[])].map(digitValue).filter(Boolean));
}

function standardBoxCells(puzzle,cellIndex){
  const {rows,cols}=puzzle||{};
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||cellIndex<0||cellIndex>=rows*cols)return null;
  if(Array.isArray(puzzle.regions)&&puzzle.regions.length){
    for(let idx=0;idx<puzzle.regions.length;idx++){
      const region=puzzle.regions[idx];
      if(!Array.isArray(region))continue;
      const cells=region.map(pair=>Array.isArray(pair)&&pair.length>=2?pair[0]*cols+pair[1]:-1)
        .filter(i=>i>=0&&i<rows*cols);
      if(cells.includes(cellIndex))return {label:'第 '+(idx+1)+' 宫',cells};
    }
  }
  const spec=rows===cols?standardBoxDimensions(rows):null;
  if(!spec)return null;
  const [bh,bw]=spec;
  const r=Math.floor(cellIndex/cols),c=cellIndex%cols;
  const br=Math.floor(r/bh),bc=Math.floor(c/bw);
  const boxNum=br*(cols/bw)+bc+1;
  const cells=[];
  for(let dr=0;dr<bh;dr++)for(let dc=0;dc<bw;dc++)cells.push((br*bh+dr)*cols+(bc*bw+dc));
  return {label:'第 '+boxNum+' 宫',cells};
}

export function resolveRegionScope(puzzle,progress,selectedCell,scopeKind='all'){
  if(!puzzle||scopeKind==='all'||!scopeKind)return null;
  const {rows,cols}=puzzle;
  if(!Number.isInteger(rows)||!Number.isInteger(cols))return null;
  const visible=i=>progress?.visible?.[i]!==false;

  if(scopeKind.startsWith('box:')){
    const boxNum=Number(scopeKind.slice(4));
    const spec=rows===cols?standardBoxDimensions(rows):null;
    if(spec&&Number.isInteger(boxNum)&&boxNum>=1&&boxNum<=rows){
      const [bh,bw]=spec;
      const boxesPerRow=cols/bw;
      const br=Math.floor((boxNum-1)/boxesPerRow),bc=(boxNum-1)%boxesPerRow;
      const cells=[];
      for(let dr=0;dr<bh;dr++)for(let dc=0;dc<bw;dc++){
        const idx=(br*bh+dr)*cols+(bc*bw+dc);
        if(visible(idx))cells.push(idx);
      }
      return cells.length?{kind:scopeKind,label:'第 '+boxNum+' 宫',cells}:null;
    }
  }

  if(!Number.isInteger(selectedCell)||selectedCell<0||selectedCell>=rows*cols)return null;
  const r=Math.floor(selectedCell/cols),c=selectedCell%cols;
  if(scopeKind==='box'){
    const box=standardBoxCells(puzzle,selectedCell);
    if(!box)return null;
    const cells=box.cells.filter(visible);
    return cells.length?{kind:'box',label:box.label,cells}:null;
  }
  if(scopeKind==='row'){
    const cells=Array.from({length:cols},(_,k)=>r*cols+k).filter(visible);
    return cells.length?{kind:'row',label:'第 '+(r+1)+' 行',cells}:null;
  }
  if(scopeKind==='col'){
    const cells=Array.from({length:rows},(_,k)=>k*cols+c).filter(visible);
    return cells.length?{kind:'col',label:'第 '+(c+1)+' 列',cells}:null;
  }
  return null;
}

export function buildRegionOptions(puzzle,progress,selectedCell=-1){
  const options=[{value:'all',label:'全盘（默认）',cells:null}];
  if(!puzzle)return options;
  for(const kind of ['box','row','col']){
    const scope=resolveRegionScope(puzzle,progress,selectedCell,kind);
    if(scope)options.push({value:kind,label:'仅'+scope.label,cells:scope.cells});
  }
  return options;
}

function checkMonotoneForDigit(cells,pos,candidate,values,maxDigit,ascending,name){
  for(let k=0;k<cells.length;k++){
    if(k===pos)continue;
    const ov=values[cells[k]];
    if(!ov)continue;
    const gap=Math.abs(k-pos);
    if(ascending){
      if(k<pos&&candidate<ov+gap)
        return {sources:[cells[k]],reason:'温度计要求从圆头到尖端严格递增，'+name(cells[k])+' 已填 '+ov+'，此处至少应为 '+(ov+gap)+'。'};
      if(k>pos&&candidate>ov-gap)
        return {sources:[cells[k]],reason:'温度计要求从圆头到尖端严格递增，'+name(cells[k])+' 已填 '+ov+'，此处至多为 '+(ov-gap)+'。'};
    }else{
      if(k<pos&&candidate>ov-gap)
        return {sources:[cells[k]],reason:'逆温度计要求从圆头到尖端严格递减，'+name(cells[k])+' 已填 '+ov+'，此处至多为 '+(ov-gap)+'。'};
      if(k>pos&&candidate<ov+gap)
        return {sources:[cells[k]],reason:'逆温度计要求从圆头到尖端严格递减，'+name(cells[k])+' 已填 '+ov+'，此处至少应为 '+(ov+gap)+'。'};
    }
  }
  const minNeeded=ascending?pos+1:(cells.length-pos);
  const maxAllowed=ascending?(maxDigit-(cells.length-1-pos)):(maxDigit-pos);
  if(candidate<minNeeded||candidate>maxAllowed){
    return {sources:[cells[0],cells[cells.length-1]],
      reason:'温度计长度限制使该格范围在 '+minNeeded+' 至 '+maxAllowed+' 之间，'+candidate+' 越界。'};
  }
  return null;
}

function checkSumBounds(labelText,cells,pos,candidate,values,targetSum,maxDigit,distinct){
  const otherPlaced=cells.filter((i,k)=>k!==pos&&values[i]);
  if(distinct){
    const dup=otherPlaced.find(i=>values[i]===candidate);
    if(dup!=null)return {dup,reason:labelText+'内不能重复数字，'};
  }
  const sumOthers=otherPlaced.reduce((acc,i)=>acc+values[i],0);
  const unfilledOthers=cells.length-1-otherPlaced.length;
  if(unfilledOthers===0){
    if(sumOthers+candidate!==targetSum){
      return {sources:otherPlaced,reason:labelText+'总和应为 '+targetSum+'，填入 '+candidate+' 后总和为 '+(sumOthers+candidate)+'。'};
    }
    return null;
  }
  let minRest=unfilledOthers,maxRest=unfilledOthers*maxDigit;
  if(distinct){
    const used=new Set([...otherPlaced.map(i=>values[i]),candidate]);
    const avail=Array.from({length:maxDigit},(_,k)=>k+1).filter(d=>!used.has(d));
    if(avail.length<unfilledOthers){
      return {sources:otherPlaced.length?otherPlaced:cells,reason:labelText+'剩余可用不重复数字不足。'};
    }
    minRest=avail.slice(0,unfilledOthers).reduce((a,b)=>a+b,0);
    maxRest=avail.slice(avail.length-unfilledOthers).reduce((a,b)=>a+b,0);
  }
  if(sumOthers+candidate+minRest>targetSum||sumOthers+candidate+maxRest<targetSum){
    return {sources:otherPlaced.length?otherPlaced:cells,
      reason:labelText+'总和为 '+targetSum+'，填入 '+candidate+' 后剩余 '+unfilledOthers+' 格无法凑出合法总和（可凑区间 '+(sumOthers+candidate+minRest)+'–'+(sumOthers+candidate+maxRest)+'）。'};
  }
  return null;
}

function visibleSkylineCount(line){
  let seen=0,tallest=0;
  for(const v of line){
    if(v>tallest){tallest=v;seen++;}
  }
  return seen;
}

function checkTypedConstraintForDigit(rule,cellIndex,candidate,values,rows,cols,maxDigit=9){
  const cells=rule.cells||[];
  const pos=cells.indexOf(cellIndex);
  const name=i=>cellName(i,cols);

  // Anchor rules may apply to neighbors not in rule.cells
  if(['anti_knight_anchors','anti_whisper_anchors'].includes(rule.type)){
    const r=Math.floor(cellIndex/cols),c=cellIndex%cols;
    const jumps=rule.type==='anti_knight_anchors'
      ?[[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]]
      :[[0,1],[0,-1],[1,0],[-1,0]];
    const isAnchor=pos>=0;
    for(const [dr,dc] of jumps){
      const rr=r+dr,cc=c+dc;
      if(rr<0||rr>=rows||cc<0||cc>=cols)continue;
      const other=rr*cols+cc;
      if(!isAnchor&&!cells.includes(other))continue;
      const ov=values[other];
      if(!ov)continue;
      if(rule.type==='anti_knight_anchors'&&ov===candidate){
        return {sources:[other],reason:'棋马锚点要求相距马步的两格数字不同，'+name(other)+' 已填 '+ov+'。'};
      }
      if(rule.type==='anti_whisper_anchors'&&Math.abs(ov-candidate)>=5){
        return {sources:[other],reason:'灰格锚点要求正交相邻两格差值小于 5，'+name(other)+' 已填 '+ov+'，与 '+candidate+' 相差 '+Math.abs(ov-candidate)+'。'};
      }
    }
    return null;
  }

  if(pos<0)return null;

  if(rule.type==='odd'&&candidate%2===0){
    return {sources:[cellIndex],reason:'奇偶格要求填入奇数，候选 '+candidate+' 为偶数。'};
  }
  if(rule.type==='even'&&candidate%2===1){
    return {sources:[cellIndex],reason:'奇偶格要求填入偶数，候选 '+candidate+' 为奇数。'};
  }
  if(rule.type==='kropki'&&cells.length===2){
    const other=cells[1-pos],ov=values[other];
    const dot=rule.dot||rule.kind;
    if(ov){
      if(dot==='white'&&Math.abs(candidate-ov)!==1)
        return {sources:[other],reason:'白点要求相邻两格相差 1，'+name(other)+' 已填 '+ov+'，不能配对 '+candidate+'。'};
      if(dot==='black'&&candidate!==ov*2&&ov!==candidate*2)
        return {sources:[other],reason:'黑点要求相邻两格为 1∶2 关系，'+name(other)+' 已填 '+ov+'，不能配对 '+candidate+'。'};
    }
  }
  if(rule.type==='xv'&&cells.length===2){
    const other=cells[1-pos],ov=values[other];
    const target=Number.isInteger(rule.sum)?rule.sum:(rule.kind==='x'?10:5);
    if(ov&&candidate+ov!==target)
      return {sources:[other],reason:(target===10?'X':'V')+' 标记要求两格之和为 '+target+'，'+name(other)+' 已填 '+ov+'，不能配对 '+candidate+'。'};
  }
  if(rule.type==='inequality'&&cells.length===2){
    const other=cells[1-pos],ov=values[other];
    if(ov){
      const smallerFirst=rule.kind==='>'||rule.kind==='gt'?false:true;
      const mustBeLess=smallerFirst?pos===0:pos===1;
      if(mustBeLess&&!(candidate<ov))
        return {sources:[other],reason:'不等号要求 '+name(cellIndex)+' 小于 '+name(other)+'（'+ov+'），不能填 '+candidate+'。'};
      if(!mustBeLess&&!(candidate>ov))
        return {sources:[other],reason:'不等号要求 '+name(cellIndex)+' 大于 '+name(other)+'（'+ov+'），不能填 '+candidate+'。'};
    }
  }
  if(rule.type==='thermo'){
    return checkMonotoneForDigit(cells,pos,candidate,values,maxDigit,true,name);
  }
  if(rule.type==='reverse_thermo'){
    return checkMonotoneForDigit(cells,pos,candidate,values,maxDigit,false,name);
  }
  if(rule.type==='ambiguous_thermo'){
    const asc=checkMonotoneForDigit(cells,pos,candidate,values,maxDigit,true,name);
    const desc=checkMonotoneForDigit(cells,pos,candidate,values,maxDigit,false,name);
    if(asc&&desc){
      return {sources:uniqueList([...asc.sources,...desc.sources]),
        reason:'无圆头温度计无论递增还是递减，'+name(cellIndex)+' 填 '+candidate+' 均无法满足单调性。'};
    }
  }
  if(rule.type==='whisper'){
    const minDiff=Number.isInteger(rule.diff)?rule.diff:5;
    for(const adj of [pos-1,pos+1]){
      if(adj<0||adj>=cells.length)continue;
      const ov=values[cells[adj]];
      if(ov&&Math.abs(candidate-ov)<minDiff)
        return {sources:[cells[adj]],reason:'耳语线相邻两格差值至少为 '+minDiff+'，'+name(cells[adj])+' 已填 '+ov+'，不能配对 '+candidate+'。'};
    }
  }
  if(rule.type==='reverse_whisper'){
    const pairs=[[pos-1,pos+1]];
    if(rule.closed){
      if(pos===0)pairs[0].push(cells.length-1);
      if(pos===cells.length-1)pairs[0].push(0);
    }
    for(const adj of pairs[0]){
      if(adj<0||adj>=cells.length||adj===pos)continue;
      const ov=values[cells[adj]];
      if(ov&&Math.abs(candidate-ov)>=5)
        return {sources:[cells[adj]],reason:'反低语线相邻两格差值必须小于 5，'+name(cells[adj])+' 已填 '+ov+'，不能配对 '+candidate+'。'};
    }
  }
  if(rule.type==='parity_line'){
    for(const adj of [pos-1,pos+1]){
      if(adj<0||adj>=cells.length)continue;
      const ov=values[cells[adj]];
      if(ov&&ov%2===candidate%2)
        return {sources:[cells[adj]],reason:'奇偶交替线要求相邻两格一奇一偶，'+name(cells[adj])+' 已填 '+ov+'。'};
    }
  }
  if(rule.type==='prime_sum'){
    for(const adj of [pos-1,pos+1]){
      if(adj<0||adj>=cells.length)continue;
      const ov=values[cells[adj]];
      if(ov&&!PRIMES.has(ov+candidate))
        return {sources:[cells[adj]],reason:'相邻质数和线要求两格之和为质数，'+ov+' + '+candidate+' = '+(ov+candidate)+' 不是质数。'};
    }
  }
  if(rule.type==='palindrome'){
    const mirror=cells[cells.length-1-pos],ov=values[mirror];
    if(mirror!==cellIndex&&ov&&ov!==candidate)
      return {sources:[mirror],reason:'回文线对称位置数字必须相同，'+name(mirror)+' 已填 '+ov+'，不能填 '+candidate+'。'};
  }
  if(rule.type==='zipline'){
    const mid=cells.length>>1;
    if(pos===mid){
      for(let j=0;j<mid;j++){
        const va=values[cells[j]],vb=values[cells[cells.length-1-j]];
        if(va&&vb&&va+vb!==candidate)
          return {sources:[cells[j],cells[cells.length-1-j]],reason:'拉链线中心格应等于对称两格之和 '+va+' + '+vb+' = '+(va+vb)+'。'};
        if(va&&va>=candidate)
          return {sources:[cells[j]],reason:'拉链线中心格必须大于对称格 '+name(cells[j])+'（'+va+'）。'};
        if(vb&&vb>=candidate)
          return {sources:[cells[cells.length-1-j]],reason:'拉链线中心格必须大于对称格 '+name(cells[cells.length-1-j])+'（'+vb+'）。'};
      }
    }else{
      const mirror=cells[cells.length-1-pos],ov=values[mirror],cv=values[cells[mid]];
      if(cv&&candidate>=cv)
        return {sources:[cells[mid]],reason:'拉链线边格必须小于中心格 '+name(cells[mid])+'（'+cv+'）。'};
      if(cv&&ov&&candidate+ov!==cv)
        return {sources:[cells[mid],mirror],reason:'拉链线对称两格之和应等于中心格 '+cv+'，当前 '+ov+' + '+candidate+' = '+(ov+candidate)+'。'};
    }
  }
  if(rule.type==='clone'&&Array.isArray(rule.groups)&&rule.groups.length>=2){
    const groupIdx=rule.groups.findIndex(g=>g.includes(cellIndex));
    if(groupIdx>=0){
      const slot=rule.groups[groupIdx].indexOf(cellIndex);
      for(let g=0;g<rule.groups.length;g++){
        if(g===groupIdx)continue;
        const mirror=rule.groups[g][slot],ov=values[mirror];
        if(ov&&ov!==candidate)
          return {sources:[mirror],reason:'克隆格对应位置数字必须相同，'+name(mirror)+' 已填 '+ov+'，不能填 '+candidate+'。'};
      }
    }
  }
  if(rule.type==='killer'){
    if(Number.isInteger(rule.sum)){
      const res=checkSumBounds('杀手笼',cells,pos,candidate,values,rule.sum,maxDigit,rule.unique!==false);
      if(res){
        if(res.dup!=null)return {sources:[res.dup],reason:'杀手笼内不能重复数字，'+name(res.dup)+' 已填 '+candidate+'。'};
        return res;
      }
    }else if(rule.unique!==false){
      const dup=cells.find((i,k)=>k!==pos&&values[i]===candidate);
      if(dup!=null)return {sources:[dup],reason:'杀手笼内不能重复数字，'+name(dup)+' 已填 '+candidate+'。'};
    }
  }
  if(rule.type==='little_killer'&&Number.isInteger(rule.sum)){
    const res=checkSumBounds('小杀手斜线',cells,pos,candidate,values,rule.sum,maxDigit,false);
    if(res)return res;
  }
  if(rule.type==='arrow'&&cells.length>=2){
    const head=cells[0],shaft=cells.slice(1);
    if(pos===0){
      const placed=shaft.filter(i=>values[i]);
      const sumPlaced=placed.reduce((a,i)=>a+values[i],0);
      const rest=shaft.length-placed.length;
      if(candidate<sumPlaced+rest||candidate>sumPlaced+rest*maxDigit){
        return {sources:shaft,reason:'箭头圆圈应等于箭杆总和，当前箭杆范围在 '+(sumPlaced+rest)+' 至 '+(sumPlaced+rest*maxDigit)+' 之间。'};
      }
    }else{
      const hv=values[head];
      if(hv){
        const res=checkSumBounds('箭头箭杆',shaft,pos-1,candidate,values,hv,maxDigit,false);
        if(res)return {sources:[head,...res.sources],reason:res.reason};
      }else{
        const otherPlaced=shaft.filter(i=>i!==cellIndex&&values[i]);
        const sumOthers=otherPlaced.reduce((a,i)=>a+values[i],0);
        const minRest=shaft.length-1-otherPlaced.length;
        if(sumOthers+candidate+minRest>maxDigit){
          return {sources:[head,...otherPlaced],reason:'箭头箭杆之和超过圆圈上限 '+maxDigit+'。'};
        }
      }
    }
  }
  if(rule.type==='renban'){
    const otherPlaced=cells.filter(i=>i!==cellIndex&&values[i]);
    const dup=otherPlaced.find(i=>values[i]===candidate);
    if(dup!=null)return {sources:[dup],reason:'连续线内不能重复数字，'+name(dup)+' 已填 '+candidate+'。'};
    const spread=otherPlaced.find(i=>Math.abs(values[i]-candidate)>=cells.length);
    if(spread!=null)
      return {sources:[spread],reason:'长度为 '+cells.length+' 的连续线最大差值为 '+(cells.length-1)+'，'+name(spread)+' 已填 '+values[spread]+'，不能与 '+candidate+' 共存。'};
  }
  if(rule.type==='between'&&cells.length>=3){
    const a=cells[0],b=cells[cells.length-1];
    const va=pos===0?candidate:values[a],vb=pos===cells.length-1?candidate:values[b];
    if(va&&vb){
      const lo=Math.min(va,vb),hi=Math.max(va,vb);
      if(pos>0&&pos<cells.length-1&&(candidate<=lo||candidate>=hi)){
        return {sources:[a,b],reason:'夹心线内部数字必须严格介于两端 '+lo+' 和 '+hi+' 之间，不能填 '+candidate+'。'};
      }
      if(pos===0||pos===cells.length-1){
        const bad=cells.slice(1,-1).find(i=>values[i]&&(values[i]<=lo||values[i]>=hi));
        if(bad!=null)return {sources:[bad,pos===0?b:a],reason:'夹心线内部格 '+name(bad)+'（'+values[bad]+'）不在 '+lo+' 与 '+hi+' 之间。'};
      }
    }
  }
  if((rule.type==='entropic'||rule.type==='modular')&&cells.length>=3){
    const cls=d=>rule.type==='modular'?(d-1)%3:Math.floor((d-1)/(maxDigit/3));
    if(rule.type==='modular'||maxDigit%3===0){
      const myCls=cls(candidate);
      for(let k=0;k<cells.length;k++){
        if(k===pos)continue;
        const ov=values[cells[k]];
        if(!ov)continue;
        const otherCls=cls(ov);
        if(Math.abs(k-pos)<3&&otherCls===myCls){
          return {sources:[cells[k]],reason:(rule.type==='modular'?'模三线':'熵线')+'连续三格不能属于同一类别，'+name(cells[k])+' 已填 '+ov+'。'};
        }
        if(k%3===pos%3&&otherCls!==myCls){
          return {sources:[cells[k]],reason:(rule.type==='modular'?'模三线':'熵线')+'同余位置须属于同一类别，'+name(cells[k])+' 已填 '+ov+'。'};
        }
      }
    }
  }
  if(rule.type==='region_sum'&&Array.isArray(rule.segments)&&rule.segments.length>=2){
    const mySegIdx=rule.segments.findIndex(seg=>seg.includes(cellIndex));
    if(mySegIdx>=0){
      const mySeg=rule.segments[mySegIdx];
      const knownSegSums=rule.segments.map((seg,idx)=>{
        if(idx===mySegIdx)return null;
        if(seg.every(i=>values[i]))return {sum:seg.reduce((a,i)=>a+values[i],0),cells:seg};
        return null;
      }).filter(Boolean);
      if(knownSegSums.length){
        const goal=knownSegSums[0].sum;
        const posInSeg=mySeg.indexOf(cellIndex);
        const res=checkSumBounds('区域等和线段',mySeg,posInSeg,candidate,values,goal,maxDigit,false);
        if(res)return {sources:[...knownSegSums[0].cells,...res.sources],reason:res.reason};
      }
    }
  }
  if(['anti_king','anti_knight','lava','anti_xv','anti_kropki_black'].includes(rule.type)){
    const group=new Set(cells);
    const r=Math.floor(cellIndex/cols),c=cellIndex%cols;
    const jumps=rule.type==='anti_knight'
      ?[[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]]
      :rule.type==='anti_king'?[[1,1],[1,-1],[-1,1],[-1,-1]]
      :[[0,1],[0,-1],[1,0],[-1,0]];
    for(const [dr,dc] of jumps){
      const rr=r+dr,cc=c+dc;
      if(rr<0||rr>=rows||cc<0||cc>=cols)continue;
      const other=rr*cols+cc;
      if(!group.has(other))continue;
      const ov=values[other];
      if(!ov)continue;
      if((rule.type==='anti_king'||rule.type==='anti_knight')&&ov===candidate)
        return {sources:[other],reason:(rule.type==='anti_king'?'反王':'反马')+'约束下，'+name(other)+' 已填 '+ov+'，不能重复。'};
      if(rule.type==='lava'&&Math.abs(ov-candidate)<2)
        return {sources:[other],reason:'岩浆格要求正交相邻两格差值至少为 2，'+name(other)+' 已填 '+ov+'。'};
      if(rule.type==='anti_xv'&&(ov+candidate===5||ov+candidate===10))
        return {sources:[other],reason:'反 XV 约束禁止相邻两格之和为 5 或 10，'+ov+' + '+candidate+' = '+(ov+candidate)+'。'};
      if(rule.type==='anti_kropki_black'&&(ov===candidate*2||candidate===ov*2))
        return {sources:[other],reason:'反黑点约束禁止相邻两格成 1∶2 关系，'+name(other)+' 已填 '+ov+'。'};
    }
  }
  if(rule.type==='shadow_lower'){
    if(pos===0){
      const bad=cells.slice(1).find(i=>values[i]&&!(candidate<values[i]));
      if(bad!=null)return {sources:[bad],reason:'暗格要求严格小于邻格 '+name(bad)+'（'+values[bad]+'），不能填 '+candidate+'。'};
    }else if(values[cells[0]]&&!(values[cells[0]]<candidate)){
      return {sources:[cells[0]],reason:'邻格 '+name(cells[0])+'（'+values[cells[0]]+'）要求小于 '+name(cellIndex)+'，不能填 '+candidate+'。'};
    }
  }
  if(rule.type==='greater_neighbors'){
    if(pos===0){
      const bad=cells.slice(1).find(i=>values[i]&&!(candidate>values[i]));
      if(bad!=null)return {sources:[bad],reason:'该格要求严格大于邻格 '+name(bad)+'（'+values[bad]+'），不能填 '+candidate+'。'};
    }else if(values[cells[0]]&&!(values[cells[0]]>candidate)){
      return {sources:[cells[0]],reason:'邻格 '+name(cells[0])+'（'+values[cells[0]]+'）要求大于 '+name(cellIndex)+'，不能填 '+candidate+'。'};
    }
  }
  if(rule.type==='magic_square'&&cells.length===9){
    const dup=cells.find((i,k)=>k!==pos&&values[i]===candidate);
    if(dup!=null)return {sources:[dup],reason:'三阶魔方阵中 1 至 9 不能重复，'+name(dup)+' 已填 '+candidate+'。'};
    const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for(const line of lines){
      if(!line.includes(pos))continue;
      const lineCells=line.map(k=>cells[k]);
      const res=checkSumBounds('魔方阵直线',lineCells,line.indexOf(pos),candidate,values,15,9,true);
      if(res&&res.dup==null)return res;
    }
  }
  if(rule.type==='crystal_cage'&&Array.isArray(rule.groups)&&Number.isInteger(rule.sum)){
    for(const group of rule.groups){
      const idx=group.indexOf(cellIndex);
      if(idx<0)continue;
      const res=checkSumBounds('晶体笼分组',group,idx,candidate,values,rule.sum,maxDigit,false);
      if(res)return res;
    }
  }
  if(rule.type==='x_sums'&&Number.isInteger(rule.sum)&&cells.length===maxDigit){
    const headVal=pos===0?candidate:values[cells[0]];
    if(headVal){
      const segment=cells.slice(0,headVal);
      if(segment.every((i,k)=>k===pos||values[i])){
        const total=segment.reduce((a,i,k)=>a+(k===pos?candidate:values[i]),0);
        if(total!==rule.sum)return {sources:segment,reason:'X-Sums 前 '+headVal+' 格之和应为 '+rule.sum+'，实际为 '+total+'。'};
      }
    }
  }
  if(rule.type==='sandwich'&&Number.isInteger(rule.sum)&&cells.length===maxDigit){
    const filled=cells.map((i,k)=>k===pos?candidate:values[i]);
    if(filled.every(Boolean)){
      const i1=filled.indexOf(1),i9=filled.indexOf(9);
      if(i1>=0&&i9>=0){
        const lo=Math.min(i1,i9),hi=Math.max(i1,i9);
        const sum=filled.slice(lo+1,hi).reduce((a,b)=>a+b,0);
        if(sum!==rule.sum)return {sources:cells,reason:'三明治线索要求 1 与 9 之间数字之和为 '+rule.sum+'，实际为 '+sum+'。'};
      }
    }
  }
  if(rule.type==='skyscraper'&&Number.isInteger(rule.count)&&cells.length===maxDigit){
    const filled=cells.map((i,k)=>k===pos?candidate:values[i]);
    if(filled.every(Boolean)){
      const seen=visibleSkylineCount(filled);
      if(seen!==rule.count)return {sources:cells,reason:'摩天楼可见数应为 '+rule.count+'，当前排列可见 '+seen+' 栋。'};
    }
  }
  if(rule.type==='numbered_room'&&Number.isInteger(rule.clue)&&cells.length===maxDigit){
    if(pos===0){
      const target=cells[candidate-1],ov=values[target];
      if(ov&&ov!==rule.clue)
        return {sources:[target],reason:'房间编号要求第 '+candidate+' 格填 '+rule.clue+'，但 '+name(target)+' 已填 '+ov+'。'};
    }else if(candidate===rule.clue&&values[cells[0]]&&values[cells[0]]!==pos+1){
      return {sources:[cells[0]],reason:'房间编号首格为 '+values[cells[0]]+'，线索数 '+rule.clue+' 应位于第 '+values[cells[0]]+' 格。'};
    }else if(values[cells[0]]===pos+1&&candidate!==rule.clue){
      return {sources:[cells[0]],reason:'房间编号首格为 '+values[cells[0]]+'，因此本位置必须填 '+rule.clue+'。'};
    }
  }
  if(rule.type==='indexing_rows'){
    const r=Math.floor(cellIndex/cols),c=cellIndex%cols;
    if(c!==candidate-1){
      const mirror=r*cols+(candidate-1),ov=values[mirror];
      if(ov&&ov!==c+1)
        return {sources:[mirror],reason:'列索引要求本行填 '+candidate+' 时第 '+candidate+' 列必须填 '+(c+1)+'，但 '+name(mirror)+' 已填 '+ov+'。'};
    }
  }
  return null;
}

// Lightweight synchronous propagation for dead-end detection (no solution search).
function propagateContradiction(values,houses,pairs,sumRules,maxDigit,cols){
  const total=values.length;
  const full=Array.from({length:maxDigit},(_,k)=>k+1);
  const domains=values.map(v=>v?[v]:full.slice());
  for(let pass=0;pass<8;pass++){
    let changed=false;
    for(const house of houses){
      const placed=new Set();
      for(const i of house.cells){
        if(domains[i].length===1){
          const d=domains[i][0];
          if(placed.has(d))return {cell:i,reason:house.description+'内出现无法同时满足的重复数字 '+d+'。'};
          placed.add(d);
        }
      }
      for(const i of house.cells){
        if(domains[i].length>1){
          const next=domains[i].filter(d=>!placed.has(d));
          if(!next.length)return {cell:i,reason:cellName(i,cols)+' 的候选数已被同行/列/宫规则全部排除。'};
          if(next.length<domains[i].length){domains[i]=next;changed=true;}
        }
      }
      if(house.n&&house.cells.length===house.n){
        for(let d=1;d<=house.n;d++){
          const homes=house.cells.filter(i=>domains[i].includes(d));
          if(!homes.length)return {cell:house.cells[0],reason:house.description+'中数字 '+d+' 已无处可填。'};
          if(homes.length===1&&domains[homes[0]].length>1){
            domains[homes[0]]=[d];changed=true;
          }
        }
      }
    }
    for(const p of pairs){
      if(p.a>=total||p.b>=total)continue;
      const keepA=domains[p.a].filter(a=>domains[p.b].some(b=>p.test(a,b)));
      const keepB=domains[p.b].filter(b=>domains[p.a].some(a=>p.test(a,b)));
      if(!keepA.length)return {cell:p.a,reason:cellName(p.a,cols)+' 与 '+cellName(p.b,cols)+' 无法同时满足题面约束。'};
      if(!keepB.length)return {cell:p.b,reason:cellName(p.b,cols)+' 与 '+cellName(p.a,cols)+' 无法同时满足题面约束。'};
      if(keepA.length<domains[p.a].length){domains[p.a]=keepA;changed=true;}
      if(keepB.length<domains[p.b].length){domains[p.b]=keepB;changed=true;}
    }
    for(const r of sumRules){
      const cells=r.type==='arrow'?r.cells.slice(1):r.cells;
      const lo=cells.reduce((s,i)=>s+domains[i][0],0);
      const hi=cells.reduce((s,i)=>s+domains[i].at(-1),0);
      if(r.type==='arrow'){
        const head=r.cells[0];
        const next=domains[head].filter(d=>d>=lo&&d<=hi);
        if(!next.length)return {cell:head,reason:'箭头圆圈 '+cellName(head,cols)+' 与箭杆可行和范围 '+lo+'–'+hi+' 矛盾。'};
        if(next.length<domains[head].length){domains[head]=next;changed=true;}
        const minH=domains[head][0],maxH=domains[head].at(-1);
        for(const i of cells){
          const minD=minH-hi+domains[i].at(-1),maxD=maxH-lo+domains[i][0];
          const keep=domains[i].filter(d=>d>=minD&&d<=maxD);
          if(!keep.length)return {cell:i,reason:'箭头箭杆格 '+cellName(i,cols)+' 无法凑出圆圈总和。'};
          if(keep.length<domains[i].length){domains[i]=keep;changed=true;}
        }
      }else if(Number.isInteger(r.sum)){
        if(lo>r.sum||hi<r.sum)return {cell:cells[0],reason:'求和约束范围 '+lo+'–'+hi+' 与目标 '+r.sum+' 矛盾。'};
      }
    }
    if(!changed)break;
  }
  return null;
}

function diagnoseDeadEnd(puzzle,progress,values,houses,activeRules,focus){
  const {rows,cols}=puzzle;
  if(rows*cols>121||progress.visible?.some(v=>v===false))return [];
  const playerPlaced=[];
  for(let i=0;i<rows*cols;i++){
    if(puzzle.cells[i]?.given==null&&values[i])playerPlaced.push(i);
  }
  if(!playerPlaced.length)return [];
  const maxDigit=rows===cols&&[4,6,9].includes(rows)?rows:9;
  const pairs=pairRules(puzzle,activeRules);
  const sumRules=activeRules.filter(r=>['killer','little_killer','arrow'].includes(r.type));
  const contradiction=propagateContradiction(values,houses,pairs,sumRules,maxDigit,cols);
  if(!contradiction)return [];
  const ordered=playerPlaced.slice().sort((a,b)=>Number(b===focus)-Number(a===focus)||b-a).slice(0,32);
  const suspects=[];
  for(const idx of ordered){
    const copy=values.slice();
    copy[idx]=0;
    if(!propagateContradiction(copy,houses,pairs,sumRules,maxDigit,cols)){
      suspects.push(idx);
    }
  }
  if(suspects.length){
    return suspects.map(idx=>({
      kind:'dead_end_suspect',
      cell:idx,
      digit:values[idx],
      sources:[contradiction.cell].filter(i=>i!==idx),
      title:'疑似导致无解的填数 · '+cellName(idx,cols),
      description:'保留其他已填数字时，'+cellName(idx,cols)+' 填入 '+values[idx]+' 会触发后续矛盾：'+contradiction.reason+' 请复查该格（诊断不会泄露答案）。',
      severity:2
    }));
  }
  return [{
    kind:'board_contradiction',
    cell:contradiction.cell,
    digit:values[contradiction.cell]||0,
    sources:[],
    title:'盘面存在隐性矛盾 · '+cellName(contradiction.cell,cols),
    description:'当前已填数字组合导致无法继续推理：'+contradiction.reason+' 请复查最近填写的几格。',
    severity:2
  }];
}

export function diagnoseMistakes(puzzle,progress,options={}){
  const {focus=-1,proven={}}=options;
  const rows=puzzle?.rows,cols=puzzle?.cols;
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||!Array.isArray(puzzle?.cells)||!Array.isArray(progress?.cells)){
    return {status:'clean',issues:[],primary:null,summary:'当前盘面未发现明显冲突。'};
  }
  const maxDigit=rows===cols&&[4,6,9].includes(rows)?rows:9;
  const values=visibleValues(puzzle,progress);
  const houses=buildConflictHouses(puzzle);
  const activeRules=typedConstraints(puzzle,progress);
  const cellHouses=Array.from({length:rows*cols},()=>[]);
  for(const house of houses){
    for(const idx of house)cellHouses[idx]?.push(house);
  }
  const houseObjects=houses.map((cells,idx)=>({cells,n:cells.length===maxDigit?maxDigit:0,description:'第 '+(idx+1)+' 组'}));

  const issues=[];
  const flaggedWrong=new Set();
  const flaggedMissing=new Set();
  const addIssue=(kind,cell,digit,sources,title,description,severity)=>{
    issues.push({kind,cell,digit,sources:uniqueList(sources.filter(i=>i>=0)),title,description,severity});
  };

  const inspectCell=i=>{
    if(progress.visible?.[i]===false)return;
    const isGiven=puzzle.cells[i]?.given!=null;
    const val=values[i];
    const label=cellName(i,cols);

    // 1. Check player-placed digit against houses & typed variant rules.
    if(val&&!isGiven){
      for(const house of cellHouses[i]){
        const peer=house.find(j=>j!==i&&values[j]===val);
        if(peer!=null){
          addIssue('placed_conflict',i,val,[peer],
            '已填数字冲突 · '+label,
            label+' 填入的 '+val+' 与同组 '+cellName(peer,cols)+' 的 '+val+' 重复。',3);
          break;
        }
      }
      for(const rule of activeRules){
        const hit=checkTypedConstraintForDigit(rule,i,val,values,rows,cols,maxDigit);
        if(hit){
          addIssue('placed_conflict',i,val,hit.sources,
            '已填数字违反变体规则 · '+label,
            label+' 填入的 '+val+' 不满足规则：'+hit.reason,3);
          break;
        }
      }
      if(Array.isArray(proven[i])&&proven[i].length&&!proven[i].includes(val)){
        addIssue('placed_conflict',i,val,[i],
          '已填数字超出已验证候选 · '+label,
          label+' 此前已验证仅剩候选 '+proven[i].join('、')+'，填入 '+val+' 与此前推导矛盾。',3);
      }
      return;
    }

    if(val)return;
    const notes=noteSetForCell(progress,i);
    if(!notes.length)return;

    // 2. Check each pencilmark against visible peers, typed constraints, and proven domains.
    for(const d of notes){
      let peerFound=null;
      for(const house of cellHouses[i]){
        const peer=house.find(j=>j!==i&&values[j]===d);
        if(peer!=null){peerFound=peer;break;}
      }
      if(peerFound!=null){
        flaggedWrong.add(i+':'+d);
        addIssue('wrong_pencilmark',i,d,[peerFound],
          '手记候选已排除 · '+label,
          label+' 的手记候选 '+d+' 已被同组 '+cellName(peerFound,cols)+' 中已填的 '+d+' 排除。',2);
        continue;
      }
      let variantHit=null;
      for(const rule of activeRules){
        variantHit=checkTypedConstraintForDigit(rule,i,d,values,rows,cols,maxDigit);
        if(variantHit)break;
      }
      if(variantHit){
        flaggedWrong.add(i+':'+d);
        addIssue('wrong_pencilmark',i,d,variantHit.sources,
          '手记候选违反变体规则 · '+label,
          label+' 的手记候选 '+d+' 不合法：'+variantHit.reason,2);
        continue;
      }
      if(Array.isArray(proven[i])&&proven[i].length&&!proven[i].includes(d)){
        flaggedWrong.add(i+':'+d);
        addIssue('wrong_pencilmark',i,d,[i],
          '手记包含已证明排除的候选 · '+label,
          label+' 的手记候选 '+d+' 已在之前的逻辑推导中被排除（当前已验证候选为 '+proven[i].join('、')+'）。',2);
      }
    }

    // 3. Check if player's center notes omitted the sole surviving proven candidate.
    const center=(progress.cells[i]?.center||[]).map(digitValue).filter(Boolean);
    if(center.length&&Array.isArray(proven[i])&&proven[i].length===1&&!center.includes(proven[i][0])){
      flaggedMissing.add(i);
      addIssue('missing_candidate',i,proven[i][0],[i],
        '手记可能漏标关键候选 · '+label,
        label+' 的中心手记为 '+center.join('、')+'，但已验证推导显示必需候选不在其中，请核对手记。',1);
    }
  };

  for(let i=0;i<rows*cols;i++)inspectCell(i);

  // 3b. Deep verified domain diagnosis (never trusts pencilmarks, never leaks solution).
  let ranDeepDeadEnd=false;
  let verified=null;
  let layoutHouses=[];
  if(rows*cols<=256&&!issues.some(item=>item.kind==='placed_conflict')){
    let layoutBoard=puzzle;
    if(Array.isArray(puzzle.hintRules)&&rows===cols&&[4,6,9].includes(rows)&&!puzzle.sectors?.length){
      layoutBoard={...puzzle,sectors:[{top:0,left:0,width:rows,height:cols,
        title:'数独',rules:'标准数独：每行、每列、每个宫均填写不重复的数字。'}]};
    }
    const layout=gridsAndHouses(layoutBoard,activeRules);
    const layoutDomains=layout.domains;
    layoutHouses=layout.houses;
    const anyEmptyNotes=progress.cells.some((c,i)=>
      progress.visible?.[i]!==false&&!values[i]&&noteSetForCell(progress,i).length>0);
    const playerPlaced=[];
    for(let i=0;i<rows*cols;i++){
      if(progress.visible?.[i]!==false&&puzzle.cells[i]?.given==null&&values[i])playerPlaced.push(i);
    }
    if(layoutHouses.length>0&&(anyEmptyNotes||playerPlaced.length>0)){
      verified=computeVerifiedDomains({
        puzzle,progress,domains:layoutDomains,houses:layoutHouses,activeRules,tier:2,maxRounds:6
      });
      if(verified.conflict){
        ranDeepDeadEnd=true;
        const ordered=playerPlaced.slice().sort((a,b)=>Number(b===focus)-Number(a===focus)||b-a).slice(0,24);
        const detailReason=verified.detail?.reason||'当前约束下出现矛盾。';
        const suspects=[];
        for(const idx of ordered){
          const nextCells=progress.cells.slice();
          nextCells[idx]={...nextCells[idx],value:null};
          const probe=computeVerifiedDomains({
            puzzle,progress:{...progress,cells:nextCells},
            domains:layoutDomains,houses:layoutHouses,activeRules,tier:2,maxRounds:6
          });
          if(!probe.conflict)suspects.push(idx);
        }
        if(suspects.length){
          for(const idx of suspects){
            addIssue('dead_end_suspect',idx,values[idx],
              (verified.detail?.sources||[verified.detail?.cell]).filter(s=>s!=null&&s!==idx),
              '疑似导致无解的填数 · '+cellName(idx,cols),
              '保留其他已填数字时，'+cellName(idx,cols)+' 填入 '+values[idx]+' 会触发后续矛盾：'+detailReason+' 请复查该格（诊断不会泄露答案）。',2);
          }
        }else if(verified.detail){
          const dc=verified.detail.cell;
          addIssue('board_contradiction',dc,values[dc]||0,verified.detail.sources||[],
            '盘面存在隐性矛盾 · '+cellName(dc,cols),
            '当前已填数字组合导致无法继续推理：'+detailReason+' 请复查最近填写的几格。',2);
        }
      }else{
        for(let i=0;i<rows*cols;i++){
          if(progress.visible?.[i]===false||values[i]||!layoutDomains[i])continue;
          const vm=verified.masks[i];
          if(!vm)continue;
          const cause=verified.causes[i];
          const label=cellName(i,cols);
          const notes=noteSetForCell(progress,i);
          for(const d of notes){
            if(!(vm&(1<<(d-1)))&&!flaggedWrong.has(i+':'+d)){
              flaggedWrong.add(i+':'+d);
              addIssue('wrong_pencilmark',i,d,cause?.sources||[i],
                '手记候选经推导已排除 · '+label,
                label+' 的手记候选 '+d+' 经可见数字与题面规则多轮推导已不可行：'+(cause?.reason||'当前约束下无合法组合。'),2);
            }
          }
          const center=uniqueList((progress.cells[i]?.center||[]).map(digitValue).filter(Boolean));
          if(center.length&&!flaggedMissing.has(i)){
            const cm=center.reduce((m,d)=>m|(1<<(d-1)),0);
            if((cm&vm)===0){
              const soleDigit=(vm&(vm-1))===0?(32-Math.clz32(vm)):0;
              flaggedMissing.add(i);
              addIssue('missing_candidate',i,soleDigit,cause?.sources||[i],
                '中心手记遗漏了所有合法候选 · '+label,
                label+' 当前中心手记（'+center.join('、')+'）经可见规则推导已全部不可行，说明您可能误删了必需候选，请核对手记（诊断不会泄露答案）。',2);
            }
          }
        }
      }
    }
  }

  // 3c. User center-note self-contradiction diagnosis.
  if(!issues.some(x=>x.kind==='placed_conflict')&&!verified?.conflict){
    const dupSeen=new Set();
    const checkHouses=layoutHouses.length?layoutHouses:houseObjects;
    for(const h of checkHouses){
      if(!(h.n>=2)||h.cells.length!==h.n||h.cells.some(c=>progress.visible?.[c]===false))continue;
      const singleByDigit=new Map();
      const emptyCells=[];
      let allCentered=true;
      const presentMask=new Set();
      for(const c of h.cells){
        if(values[c]){presentMask.add(values[c]);continue;}
        emptyCells.push(c);
        const center=uniqueList((progress.cells[c]?.center||[]).map(digitValue).filter(Boolean));
        if(!center.length){allCentered=false;continue;}
        for(const d of center)presentMask.add(d);
        if(center.length===1){
          const d=center[0];
          if(singleByDigit.has(d)){
            const prev=singleByDigit.get(d);
            const key=Math.min(prev,c)+':'+Math.max(prev,c)+':'+d;
            if(!dupSeen.has(key)){
              dupSeen.add(key);
              addIssue('notes_conflict',c,d,[prev],
                '同组手记重复 · '+cellName(c,cols),
                cellName(c,cols)+' 与 '+cellName(prev,cols)+' 在'+h.description+'中都只剩中心手记 '+d+'，请核对是否误删了其他候选。',2);
            }
          }else{
            singleByDigit.set(d,c);
          }
        }
      }
      if(emptyCells.length&&allCentered){
        for(let d=1;d<=h.n;d++){
          if(!presentMask.has(d)){
            addIssue('notes_conflict',emptyCells[0],d,emptyCells.slice(1),
              h.description+'缺少手记候选 '+d,
              h.description+'的所有空格均已标中心手记，但没有一格包含数字 '+d+'，说明手记中可能误删了 '+d+'。',2);
          }
        }
      }
    }
  }

  // 4. Synchronous 2nd-order dead-end check when no direct conflict exists.
  if(!issues.length&&!ranDeepDeadEnd){
    issues.push(...diagnoseDeadEnd(puzzle,progress,values,houseObjects,activeRules,focus));
  }

  issues.sort((a,b)=>{
    const aFocus=a.cell===focus?1:0,bFocus=b.cell===focus?1:0;
    if(aFocus!==bFocus)return bFocus-aFocus;
    if(a.severity!==b.severity)return b.severity-a.severity;
    return a.cell-b.cell;
  });

  if(!issues.length){
    const scopeNote=focus>=0?'选中格 '+cellName(focus,cols)+' 及当前可见盘面':'当前可见盘面';
    return {
      status:'clean',
      issues:[],
      primary:null,
      summary:scopeNote+'未发现已填数字冲突或明显错误的手记候选。'
    };
  }
  const primary=issues[0];
  const focusClean=focus>=0&&primary.cell!==focus;
  const summary=(focusClean?'选中格 '+cellName(focus,cols)+' 未发现错误；全盘共发现 ':'共发现 ')+
    issues.length+' 处可疑填数或手记，已优先定位 '+cellName(primary.cell,cols)+'。';
  return {status:'mistake',issues,primary,summary};
}

export function regionScopedNudge(puzzle,progress,scopeCells,tier=4,trustNotes=false){
  const list=Array.isArray(scopeCells)?scopeCells:[...(scopeCells||[])];
  if(!list.length){
    return {status:'region_stalled',level:tier,step:null};
  }
  const focus=list[0];
  const scopedProgress={...progress,scopeCells:list};
  return nextAdventureHint(puzzle,scopedProgress,tier,focus,trustNotes);
}
