// Targeted Coach Mode:
// 1. "Explain My Mistake" (diagnoseMistakes): explains *why* a placed digit or
//    pencilmark is wrong using visible peers, typed variant constraints, and
//    verified logical domains — without spoiling the solution.
// 2. "Region-Scoped Nudge" (buildRegionOptions / resolveRegionScope /
//    regionScopedNudge): restricts hints to a chosen box, row, column, or
//    sector so players can ask for help only where they are looking.
import {buildConflictHouses} from '../conflicts.js';
import {typedConstraints} from './constraint-data.js';
import {cellName} from './format.js';
import {nextAdventureHint} from './adventure.js';

const digitValue=v=>/^[1-9]$/.test(String(v??''))?Number(v):0;
const uniqueList=items=>[...new Set(items)];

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
  const boxSpecs={9:[3,3],6:[2,3],4:[2,2]};
  const spec=rows===cols?boxSpecs[rows]:null;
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
    const boxSpecs={9:[3,3],6:[2,3],4:[2,2]};
    const spec=rows===cols?boxSpecs[rows]:null;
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

function checkTypedConstraintForDigit(rule,cellIndex,candidate,values,cols){
  const cells=rule.cells||[];
  const pos=cells.indexOf(cellIndex);
  if(pos<0)return null;
  const name=i=>cellName(i,cols);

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
      if(dot==='white'&&Math.abs(candidate-ov)!==1){
        return {sources:[other],reason:'白点要求相邻两格相差 1，'+name(other)+' 已填 '+ov+'，不能配对 '+candidate+'。'};
      }
      if(dot==='black'&&candidate!==ov*2&&ov!==candidate*2){
        return {sources:[other],reason:'黑点要求相邻两格为 1∶2 关系，'+name(other)+' 已填 '+ov+'，不能配对 '+candidate+'。'};
      }
    }
  }
  if(rule.type==='xv'&&cells.length===2){
    const other=cells[1-pos],ov=values[other];
    const target=Number.isInteger(rule.sum)?rule.sum:(rule.kind==='x'?10:5);
    if(ov&&candidate+ov!==target){
      return {sources:[other],reason:(target===10?'X':'V')+' 标记要求两格之和为 '+target+'，'+name(other)+' 已填 '+ov+'，不能配对 '+candidate+'。'};
    }
  }
  if(rule.type==='inequality'&&cells.length===2){
    const other=cells[1-pos],ov=values[other];
    if(ov){
      const smallerFirst=rule.kind==='>'||rule.kind==='gt'?false:true;
      const mustBeLess=smallerFirst?pos===0:pos===1;
      if(mustBeLess&&!(candidate<ov)){
        return {sources:[other],reason:'不等号要求 '+name(cellIndex)+' 小于 '+name(other)+'（'+ov+'），不能填 '+candidate+'。'};
      }
      if(!mustBeLess&&!(candidate>ov)){
        return {sources:[other],reason:'不等号要求 '+name(cellIndex)+' 大于 '+name(other)+'（'+ov+'），不能填 '+candidate+'。'};
      }
    }
  }
  if(rule.type==='thermo'){
    for(let k=0;k<cells.length;k++){
      if(k===pos)continue;
      const ov=values[cells[k]];
      if(!ov)continue;
      const gap=Math.abs(k-pos);
      if(k<pos&&candidate<ov+gap){
        return {sources:[cells[k]],reason:'温度计要求从圆头到尖端严格递增，'+name(cells[k])+' 已填 '+ov+'，此处至少应为 '+(ov+gap)+'。'};
      }
      if(k>pos&&candidate>ov-gap){
        return {sources:[cells[k]],reason:'温度计要求从圆头到尖端严格递增，'+name(cells[k])+' 已填 '+ov+'，此处至多为 '+(ov-gap)+'。'};
      }
    }
    const minNeeded=pos+1,maxAllowed=Math.max(9,cells.length)-(cells.length-1-pos);
    if(candidate<minNeeded||candidate>maxAllowed){
      return {sources:[cells[0],cells[cells.length-1]],reason:'温度计长度限制使该格范围在 '+minNeeded+' 至 '+maxAllowed+' 之间，'+candidate+' 越界。'};
    }
  }
  if(rule.type==='whisper'){
    const minDiff=Number.isInteger(rule.diff)?rule.diff:5;
    for(const adj of [pos-1,pos+1]){
      if(adj<0||adj>=cells.length)continue;
      const ov=values[cells[adj]];
      if(ov&&Math.abs(candidate-ov)<minDiff){
        return {sources:[cells[adj]],reason:'耳语线相邻两格差值至少为 '+minDiff+'，'+name(cells[adj])+' 已填 '+ov+'，不能配对 '+candidate+'。'};
      }
    }
  }
  if(rule.type==='palindrome'){
    const mirror=cells[cells.length-1-pos],ov=values[mirror];
    if(mirror!==cellIndex&&ov&&ov!==candidate){
      return {sources:[mirror],reason:'回文线对称位置数字必须相同，'+name(mirror)+' 已填 '+ov+'，不能填 '+candidate+'。'};
    }
  }
  if(rule.type==='clone'&&Array.isArray(rule.groups)&&rule.groups.length>=2){
    const groupIdx=rule.groups.findIndex(g=>g.includes(cellIndex));
    if(groupIdx>=0){
      const slot=rule.groups[groupIdx].indexOf(cellIndex);
      for(let g=0;g<rule.groups.length;g++){
        if(g===groupIdx)continue;
        const mirror=rule.groups[g][slot],ov=values[mirror];
        if(ov&&ov!==candidate){
          return {sources:[mirror],reason:'克隆格对应位置数字必须相同，'+name(mirror)+' 已填 '+ov+'，不能填 '+candidate+'。'};
        }
      }
    }
  }
  if(rule.type==='killer'){
    const otherPlaced=cells.filter(i=>i!==cellIndex&&values[i]);
    const dup=otherPlaced.find(i=>values[i]===candidate);
    if(dup){
      return {sources:[dup],reason:'杀手笼内不能重复数字，'+name(dup)+' 已填 '+candidate+'。'};
    }
    if(Number.isInteger(rule.sum)){
      const sumOthers=otherPlaced.reduce((acc,i)=>acc+values[i],0);
      const unfilledOthers=cells.length-1-otherPlaced.length;
      if(unfilledOthers===0&&sumOthers+candidate!==rule.sum){
        return {sources:otherPlaced,reason:'杀手笼总和应为 '+rule.sum+'，填入 '+candidate+' 后总和为 '+(sumOthers+candidate)+'。'};
      }
      if(unfilledOthers>0){
        const minRest=unfilledOthers*(unfilledOthers+1)/2;
        if(sumOthers+candidate+minRest>rule.sum){
          return {sources:otherPlaced.length?otherPlaced:cells,reason:'杀手笼总和为 '+rule.sum+'，填入 '+candidate+' 后剩余格无法凑出合法正整数和。'};
        }
      }
    }
  }
  if(rule.type==='renban'){
    const otherPlaced=cells.filter(i=>i!==cellIndex&&values[i]);
    const dup=otherPlaced.find(i=>values[i]===candidate);
    if(dup){
      return {sources:[dup],reason:'连续线内不能重复数字，'+name(dup)+' 已填 '+candidate+'。'};
    }
    const spread=otherPlaced.find(i=>Math.abs(values[i]-candidate)>=cells.length);
    if(spread){
      return {sources:[spread],reason:'长度为 '+cells.length+' 的连续线最大差值为 '+(cells.length-1)+'，'+name(spread)+' 已填 '+values[spread]+'，不能与 '+candidate+' 共存。'};
    }
  }
  return null;
}

export function diagnoseMistakes(puzzle,progress,options={}){
  const {focus=-1,proven={}}=options;
  const rows=puzzle?.rows,cols=puzzle?.cols;
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||!Array.isArray(puzzle?.cells)||!Array.isArray(progress?.cells)){
    return {status:'clean',issues:[],primary:null,summary:'当前盘面未发现明显冲突。'};
  }
  const values=visibleValues(puzzle,progress);
  const houses=buildConflictHouses(puzzle);
  const activeRules=typedConstraints(puzzle,progress);
  const cellHouses=Array.from({length:rows*cols},()=>[]);
  for(const house of houses){
    for(const idx of house)cellHouses[idx]?.push(house);
  }

  const issues=[];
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
        const hit=checkTypedConstraintForDigit(rule,i,val,values,cols);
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
        addIssue('wrong_pencilmark',i,d,[peerFound],
          '手记候选已排除 · '+label,
          label+' 的手记候选 '+d+' 已被同组 '+cellName(peerFound,cols)+' 中已填的 '+d+' 排除。',2);
        continue;
      }
      let variantHit=null;
      for(const rule of activeRules){
        variantHit=checkTypedConstraintForDigit(rule,i,d,values,cols);
        if(variantHit)break;
      }
      if(variantHit){
        addIssue('wrong_pencilmark',i,d,variantHit.sources,
          '手记候选违反变体规则 · '+label,
          label+' 的手记候选 '+d+' 不合法：'+variantHit.reason,2);
        continue;
      }
      if(Array.isArray(proven[i])&&proven[i].length&&!proven[i].includes(d)){
        addIssue('wrong_pencilmark',i,d,[i],
          '手记包含已证明排除的候选 · '+label,
          label+' 的手记候选 '+d+' 已在之前的逻辑推导中被排除（当前已验证候选为 '+proven[i].join('、')+'）。',2);
      }
    }

    // 3. Check if player's center notes omitted the sole surviving proven candidate.
    const center=(progress.cells[i]?.center||[]).map(digitValue).filter(Boolean);
    if(center.length&&Array.isArray(proven[i])&&proven[i].length===1&&!center.includes(proven[i][0])){
      addIssue('missing_candidate',i,proven[i][0],[i],
        '手记可能漏标关键候选 · '+label,
        label+' 的中心手记为 '+center.join('、')+'，但已验证推导显示必需候选不在其中，请核对手记。',1);
    }
  };

  for(let i=0;i<rows*cols;i++)inspectCell(i);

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
