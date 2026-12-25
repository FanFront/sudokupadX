// Iterative multi-round verified domain propagator for typed/adventure puzzles.
// Runs only on visible values, complete visible houses, and active typed rules
// (never treating unverified player pencil marks as axioms unless state.assumed).
// Prevents the engine from stalling when the player has already manually erased
// shallow eliminations and needs the next deeper deduction along the proof chain.
import {whole,distinct,combinations,isVisible} from './board-layout.js';
import {hintImpact} from './priority.js';
import {evaluateVariantRules} from './variant-evaluators.js';
import {verifiedGraphHint} from './trusted-graph.js';

const POP=Uint8Array.from({length:512},(_,m)=>{let c=0,x=m;while(x){x&=x-1;c++;}return c;});
const MASK_SUM=Uint8Array.from({length:512},(_,m)=>{let s=0;for(let d=1;d<=9;d++)if(m&(1<<(d-1)))s+=d;return s;});
const DIGITS_OF=Array.from({length:512},(_,m)=>Array.from({length:9},(_,i)=>i+1).filter(d=>m&(1<<(d-1))));
const toMask=arr=>arr?arr.reduce((m,d)=>m|(1<<(d-1)),0):0;
const ctz=m=>31-Math.clz32(m&-m);
const bit=d=>1<<(d-1);
const fmtCell=(i,cols)=>'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1);
const fmtDigits=mask=>{
  const ds=DIGITS_OF[mask];
  return ds.length>=5&&ds[ds.length-1]-ds[0]+1===ds.length?ds[0]+'–'+ds[ds.length-1]:ds.join('、');
};
const flatInner=s=>s.replace(/。$/,'').replace(/（([^（）]*)）/g,'，$1');

function hasMatching(cellMasks,digitMask){
  const k=cellMasks.length;
  const owner=new Int8Array(9).fill(-1);
  function dfs(i,visited){
    let avail=cellMasks[i]&digitMask&~visited;
    while(avail){
      const b=avail&-avail;avail^=b;
      const d=ctz(b);
      visited|=b;
      if(owner[d]<0||dfs(owner[d],visited)){owner[d]=i;return true;}
    }
    return false;
  }
  for(let i=0;i<k;i++){
    if(!(cellMasks[i]&digitMask)||!dfs(i,0))return false;
  }
  return true;
}

export function uniqueSumMandatory(cellMasks,goals){
  const k=cellMasks.length;
  if(k<2||k>9)return {valid:false,mandatory:0};
  let union=0;
  for(const m of cellMasks)union|=m;
  if(POP[union]<k)return {valid:false,mandatory:0};
  const goalSet=new Set(goals);
  let valid=false,mandatory=511;
  for(let sub=union;sub;sub=(sub-1)&union){
    if(POP[sub]!==k||!goalSet.has(MASK_SUM[sub]))continue;
    if(hasMatching(cellMasks,sub)){
      valid=true;
      mandatory&=sub;
      if(!mandatory)break;
    }
  }
  return {valid,mandatory:valid?mandatory:0};
}

export function renbanMandatory(cellMasks){
  const k=cellMasks.length;
  if(k<2||k>9)return {valid:false,mandatory:0};
  const base=(1<<k)-1;
  let valid=false,mandatory=511;
  for(let start=0;start+k<=9;start++){
    const win=base<<start;
    if(hasMatching(cellMasks,win)){
      valid=true;
      mandatory&=win;
    }
  }
  return {valid,mandatory:valid?mandatory:0};
}

const METHOD_NAMES={
  peer_elimination:'已知数排除',
  naked_single:'显性唯一数',
  hidden_single:'隐性唯一数',
  locked_candidate:'区块排除',
  naked_subset:'显性数组',
  hidden_subset:'隐性数组',
  constraint_locked_digit:'变体必含数字锁定',
  x_wing:'X-Wing',
  finned_x_wing:'Finned X-Wing',
  swordfish:'Swordfish',
  jellyfish:'Jellyfish',
  xy_wing:'XY-Wing',
  xyz_wing:'XYZ-Wing',
  empty_rectangle:'空矩形',
  skyscraper:'摩天楼',
  two_string_kite:'双弦风筝',
  w_wing:'W-Wing',
  xy_chain:'XY-Chain',
  simple_coloring:'简单染色',
  medusa_wrap:'3D Medusa',
  medusa_trap:'3D Medusa',
  aic:'AIC 交替链',
  kropki:'黑白点',
  thermo:'温度计',
  reverse_thermo:'逆温度计',
  ambiguous_thermo:'无圆头温度计',
  whisper:'低语线',
  reverse_whisper:'反低语线',
  killer_sum:'杀手笼',
  arrow:'箭头求和',
  renban:'连续数线',
  xv:'XV 和',
  entropic:'熵线',
  modular:'模三线',
  between:'夹心线',
  region_sum:'区域等和线',
  palindrome:'回文线',
  odd:'奇数格',
  even:'偶数格',
  parity_line:'奇偶线',
  zipline:'拉链线',
  prime_sum:'质数和线',
  inequality:'不等号',
  clone:'克隆区域',
  indexing_rows:'列索引',
  little_killer:'小杀手斜线',
  x_sums:'X-Sums',
  sandwich:'三明治',
  numbered_room:'房间编号',
  star_count:'星格计数',
  blink:'闪现',
  shared_ten:'分摊十和线',
  snake:'蛇线',
  queen_bishop_path:'后象视线路径',
  equal_sum_path:'跨宫等和路径',
  linked_group:'黑白点联合推理',
  magic_square:'三阶魔方阵'
};

function labelOf(method){
  return METHOD_NAMES[method]||method;
}

function sumsPossibleMask(lists,limit,exclude=0){
  let sums=new Set([0]);
  for(const list of lists){
    const next=new Set();
    for(const s of sums)for(const d of list){
      if(d===exclude)continue;
      if(s+d<=limit)next.add(s+d);
    }
    sums=next;
    if(!sums.size)break;
  }
  return sums;
}

const MARKER_TYPES=new Set(['classic_sudoku','latin_square','map_grid','mini_regions','chaos','cave']);
const GLOBAL_VARIANT_TYPES=new Set([
  'snake','queen_bishop_path','equal_sum_path','indexing_rows',
  'anti_knight_anchors','anti_whisper_anchors','anti_kropki_black',
  'lava','anti_king','anti_knight','anti_xv','map_coins','star_count','blink'
]);

function ruleHasDirtyCell(rule,prevDirty){
  if(Array.isArray(rule.cells)){
    for(let k=0;k<rule.cells.length;k++){
      const c=rule.cells[k];
      if(c>=0&&c<prevDirty.length&&prevDirty[c])return true;
    }
  }
  if(Array.isArray(rule.groups)){
    for(const g of rule.groups){
      if(!Array.isArray(g))continue;
      for(let k=0;k<g.length;k++){
        const c=g[k];
        if(c>=0&&c<prevDirty.length&&prevDirty[c])return true;
      }
    }
  }
  return false;
}

function filterDirtyRules(activeRules,prevDirty,variantTier){
  let anyDirty=false;
  for(let i=0;i<prevDirty.length;i++){
    if(prevDirty[i]){anyDirty=true;break;}
  }
  if(!anyDirty)return [];
  const needLinkedGroup=variantTier>=3&&activeRules.some(r=>
    (r.type==='kropki'||r.type==='killer')&&ruleHasDirtyCell(r,prevDirty));
  const selected=[];
  const dirtyMissileHeads=new Set();
  for(const r of activeRules){
    if(MARKER_TYPES.has(r.type)){selected.push(r);continue;}
    if(GLOBAL_VARIANT_TYPES.has(r.type)){selected.push(r);continue;}
    if(needLinkedGroup&&(r.type==='kropki'||r.type==='killer')){selected.push(r);continue;}
    if(ruleHasDirtyCell(r,prevDirty)){
      selected.push(r);
      if(r.type==='missile'&&Array.isArray(r.cells)&&r.cells.length){
        dirtyMissileHeads.add(r.cells[0]);
      }
    }
  }
  if(dirtyMissileHeads.size){
    const chosen=new Set(selected);
    for(const r of activeRules){
      if(r.type==='arrow'&&!chosen.has(r)&&Array.isArray(r.cells)&&dirtyMissileHeads.has(r.cells[0])){
        selected.push(r);
      }
    }
  }
  return selected;
}

function buildCompletePairs(completeVisible,total){
  const completePairs=[];
  if(completeVisible.length<2)return completePairs;
  const membership=Array.from({length:total},()=>[]);
  completeVisible.forEach((h,idx)=>h.cells.forEach(i=>membership[i].push(idx)));
  for(let a=0;a<completeVisible.length;a++){
    const from=completeVisible[a];
    const seen=new Set();
    for(const cell of from.cells){
      for(const b of membership[cell]){
        if(b===a||seen.has(b))continue;
        seen.add(b);
        const dest=completeVisible[b];
        const shared=from.cells.filter(i=>dest.cells.includes(i));
        if(shared.length>=2&&shared.length<from.cells.length){
          completePairs.push({from,dest,shared,outside:dest.cells.filter(i=>!shared.includes(i))});
        }
      }
    }
  }
  return completePairs;
}

function propagateTier1({visibleHouses,completeVisible,masks,cols,applyKeep,onConflict,isConflict}){
  // 1. Peer Elimination & Naked Singles (Tier 1)
  for(const h of visibleHouses){
    let fixed=0;
    for(const i of h.cells){
      const m=masks[i];
      if(POP[m]===1){
        if(fixed&m){
          const dupSrc=h.cells.filter(j=>j!==i&&masks[j]===m);
          onConflict(i,h.description+'内出现无法同时满足的重复数字 '+DIGITS_OF[m][0]+'。',dupSrc);
          return;
        }
        fixed|=m;
      }
    }
    if(fixed){
      const clear=~fixed;
      for(const i of h.cells){
        const m=masks[i];
        if(POP[m]>1&&(m&fixed)){
          const hit=m&fixed;
          const srcs=h.cells.filter(j=>j!==i&&POP[masks[j]]===1&&(masks[j]&hit));
          const next=m&clear;
          const single=POP[next]===1;
          applyKeep(i,clear,single?'naked_single':'peer_elimination',srcs,
            single
              ?'结合所在不重复组已确定的数字，'+fmtCell(i,cols)+' 仅剩唯一候选 '+DIGITS_OF[next][0]+'。'
              :h.description+'已确定 '+DIGITS_OF[hit].join('、')+'，'+fmtCell(i,cols)+' 可排除这些候选。',1);
          if(isConflict())return;
        }
      }
    }
  }
  // 2. Hidden Singles (Tier 1)
  for(const h of completeVisible){
    let fixed=0;
    for(const i of h.cells)if(POP[masks[i]]===1)fixed|=masks[i];
    for(let d=1;d<=h.n;d++){
      const b=bit(d);
      if(fixed&b)continue;
      let holder=-1,cnt=0;
      for(const i of h.cells){
        if(masks[i]&b){holder=i;cnt++;if(cnt>1)break;}
      }
      if(cnt===0){
        onConflict(h.cells[0],h.description+'中数字 '+d+' 已无处可填。',h.cells);
        return;
      }
      if(cnt===1&&POP[masks[holder]]>1){
        applyKeep(holder,b,'hidden_single',h.cells.filter(j=>j!==holder&&POP[masks[j]]===1),
          h.description+'中只有 '+fmtCell(holder,cols)+' 还能填写 '+d+'。',1);
        if(isConflict())return;
      }
    }
  }
}

function propagateTier2({visibleHouses,completeVisible,completePairs,localLockRules,masks,cols,applyKeep,onConflict,isConflict}){
  // Locked Candidates across intersecting complete visible houses.
  for(const {from,dest,shared,outside} of completePairs){
    let sharedMask=0,nonSharedMask=0;
    for(const i of from.cells){
      if(shared.includes(i))sharedMask|=masks[i];
      else nonSharedMask|=masks[i];
    }
    const locked=sharedMask&~nonSharedMask;
    if(!locked)continue;
    for(let m=locked;m;m&=m-1){
      const b=m&-m,d=ctz(b)+1;
      if(shared.some(i=>masks[i]===b))continue;
      const srcs=shared.filter(i=>masks[i]&b);
      if(srcs.length<2)continue;
      for(const target of outside){
        if(masks[target]&b){
          applyKeep(target,~b,'locked_candidate',srcs,
            from.description+'中的 '+d+' 只落在与'+dest.description+'的交集（'+srcs.map(c=>fmtCell(c,cols)).join('、')+'）内，因而可从交集外排除 '+d+'。',2);
          if(isConflict())return;
        }
      }
    }
  }

  // Naked & Hidden Subsets via 9-bit bitmask DP.
  for(const h of completeVisible){
    const multi=h.cells.filter(i=>POP[masks[i]]>1);
    const m=multi.length;
    if(m>=3&&m<=9){
      const cMasks=multi.map(i=>masks[i]);
      const union=new Uint16Array(1<<m);
      for(let mask=1,lim=(1<<m)-1;mask<lim;mask++){
        const lsb=mask&-mask;
        const u=union[mask]=union[mask^lsb]|cMasks[ctz(lsb)];
        const cnt=POP[mask];
        if(cnt<2||cnt>=m||POP[u]!==cnt)continue;
        const clear=~u;
        let srcs=null;
        for(let k=0;k<m;k++)if(!(mask&(1<<k))&&(masks[multi[k]]&u)){
          if(!srcs){srcs=[];for(let j=0;j<m;j++)if(mask&(1<<j))srcs.push(multi[j]);}
          applyKeep(multi[k],clear,'naked_subset',srcs,
            h.description+'中的 '+srcs.map(c=>fmtCell(c,cols)).join('、')+' 候选数恰好只有 '+DIGITS_OF[u].join('、')+'，其他格可排除这些数字。',2);
          if(isConflict())return;
          cMasks[k]=masks[multi[k]];
        }
      }
    }

    // Hidden subsets.
    let hFixed=0;
    const openCells=[];
    for(const i of h.cells){
      if(POP[masks[i]]===1)hFixed|=masks[i];
      else openCells.push(i);
    }
    const freeDigits=[];
    for(let d=1;d<=h.n;d++)if(!(hFixed&bit(d)))freeDigits.push(d);
    const fLen=freeDigits.length;
    if(fLen>=3&&fLen<=9&&openCells.length<=9){
      const dPos=new Uint16Array(fLen),dBit=new Uint16Array(fLen);
      let zeroMask=0,missingDigit=0;
      for(let k=0;k<fLen;k++){
        const b=bit(freeDigits[k]);
        dBit[k]=b;
        let pm=0;
        for(let j=0;j<openCells.length;j++)if(masks[openCells[j]]&b)pm|=1<<j;
        dPos[k]=pm;
        if(!pm){zeroMask|=1<<k;if(!missingDigit)missingDigit=freeDigits[k];}
      }
      if(zeroMask){
        onConflict(h.cells[0],h.description+'中数字 '+missingDigit+' 已无处可填。',h.cells);
        return;
      }
      const posUnion=new Uint16Array(1<<fLen),digitUnion=new Uint16Array(1<<fLen);
      for(let mask=1,lim=(1<<fLen)-1;mask<lim;mask++){
        const lsb=mask&-mask;
        const bi=ctz(lsb);
        const pu=posUnion[mask]=posUnion[mask^lsb]|dPos[bi];
        const du=digitUnion[mask]=digitUnion[mask^lsb]|dBit[bi];
        const cnt=POP[mask];
        if(cnt<2||cnt>=openCells.length||POP[pu]!==cnt)continue;
        let places=null;
        for(let bits=pu;bits;bits&=bits-1){
          const j=ctz(bits&-bits),ci=openCells[j];
          if(masks[ci]&~du){
            if(!places){
              places=[];
              for(let b2=pu;b2;b2&=b2-1)places.push(openCells[ctz(b2&-b2)]);
            }
            applyKeep(ci,du,'hidden_subset',places.filter(x=>x!==ci),
              h.description+'中数字 '+DIGITS_OF[du].join('、')+' 只会出现在 '+places.map(c=>fmtCell(c,cols)).join('、')+'，可排除这些格的其他候选。',2);
            if(isConflict())return;
          }
        }
      }
    }
  }

  // Constraint Locked Digit (mandatory digits inside killer/arrow/little_killer/renban -> shared houses).
  for(const rule of localLockRules){
    const shaft=rule.type==='arrow'?rule.cells.slice(1):rule.cells;
    if(shaft.length<2)continue;
    const shaftMasks=shaft.map(i=>masks[i]);
    if(shaftMasks.some(m=>!m))continue;
    let mandatoryMask=0;
    if(rule.type==='renban'){
      const res=renbanMandatory(shaftMasks);
      if(!res.valid){
        onConflict(shaft[0],'连续数线无法凑出合法的连续不重复数字组合。',rule.cells);
        return;
      }
      mandatoryMask=res.mandatory;
    }else{
      const circles=rule.type==='arrow'?DIGITS_OF[masks[rule.cells[0]]]:[rule.sum];
      if(!circles.length)continue;
      const mustDistinct=rule.unique===true||
        visibleHouses.some(h=>shaft.every(i=>h.cells.includes(i)));
      if(mustDistinct&&shaft.length<=9){
        const res=uniqueSumMandatory(shaftMasks,circles);
        if(!res.valid){
          onConflict(rule.cells[0],(rule.type==='arrow'?'箭头求和':'求和约束')+'无法凑出合法的不重复数字组合。',rule.cells);
          return;
        }
        mandatoryMask=res.mandatory;
      }else{
        const lists=shaftMasks.map(m=>DIGITS_OF[m]);
        const maxSum=Math.max(...circles);
        const actual=sumsPossibleMask(lists,maxSum);
        if(!circles.some(s=>actual.has(s))){
          onConflict(rule.cells[0],(rule.type==='arrow'?'箭头求和':'求和约束')+'无法凑出合法总和。',rule.cells);
          return;
        }
        let unionMask=0;
        for(const m of shaftMasks)unionMask|=m;
        for(let m=unionMask;m;m&=m-1){
          const b=m&-m,d=ctz(b)+1;
          const without=sumsPossibleMask(lists,maxSum,d);
          if(!circles.some(s=>without.has(s)))mandatoryMask|=b;
        }
      }
    }
    if(!mandatoryMask)continue;
    const ruleLabel=rule.type==='arrow'?'箭头求和':rule.type==='renban'?'连续数线':'求和约束';
    for(let m=mandatoryMask;m;m&=m-1){
      const b=m&-m,d=ctz(b)+1;
      const holders=shaft.filter(i=>masks[i]&b);
      if(holders.length<2||holders.some(i=>masks[i]===b))continue;
      for(const h of visibleHouses){
        if(!holders.every(i=>h.cells.includes(i)))continue;
        for(const target of h.cells){
          if(shaft.includes(target)||!(masks[target]&b))continue;
          applyKeep(target,~b,'constraint_locked_digit',rule.cells,
            ruleLabel+'（'+shaft.map(c=>fmtCell(c,cols)).join('、')+'）的所有可行组合都必含 '+d+
            '，且可能位置全在'+h.description+'内，可从其余格排除 '+d+'。',2);
          if(isConflict())return;
        }
      }
    }
  }
}

export function computeVerifiedDomains({
  puzzle,progress,domains,houses,activeRules=[],tier=2,maxRounds=6
}){
  const {rows,cols}=puzzle,total=rows*cols;
  if(total>256)return {conflict:false,masks:new Uint16Array(0),causes:[]};
  const values=Array(total).fill(0);
  const masks=new Uint16Array(total);
  for(let i=0;i<total;i++){
    if(!isVisible(progress,i))continue;
    const raw=puzzle.cells[i]?.given??progress.cells?.[i]?.value??null;
    const v=/^[1-9]$/.test(String(raw??''))?Number(raw):0;
    if(v&&(!domains[i]||v<=domains[i])){
      values[i]=v;
      masks[i]=bit(v);
    }else if(domains[i]){
      masks[i]=(1<<domains[i])-1;
    }
  }
  const visibleHouses=houses.filter(h=>h.cells.length>=2&&h.cells.length<=16&&
    h.cells.some(i=>masks[i]!==0));
  const completeVisible=houses.filter(h=>h.n>=2&&h.n<=9&&h.cells.length===h.n&&
    h.cells.every(i=>isVisible(progress,i)&&masks[i]!==0));
  const completePairs=tier>=2?buildCompletePairs(completeVisible,total):[];
  const localLockRules=activeRules.filter(r=>
    ['arrow','killer','little_killer','renban'].includes(r.type)&&
    r.cells.every(i=>isVisible(progress,i)&&masks[i]!==0));
  const peers=Array.from({length:total},()=>[]);
  if(activeRules.some(r=>r.type==='map_grid')){
    for(const h of visibleHouses){
      for(const i of h.cells){
        if(values[i])continue;
        for(const j of h.cells){
          if(i!==j&&values[j])peers[i].push({digit:values[j],source:j,house:h});
        }
      }
    }
  }
  const emptyNotes=Array.from({length:total},()=>[]);
  const causes=Array(total).fill(null);
  const dirty=new Uint8Array(total);
  let conflict=false,conflictDetail=null,roundChanged=false;

  const onConflict=(cell,reason,sources)=>{
    if(conflict)return;
    conflict=true;
    conflictDetail={
      cell,
      reason,
      sources:distinct((sources||[]).filter(j=>j>=0&&isVisible(progress,j)))
    };
  };
  const applyKeep=(cell,keepMask,method,sources,reason)=>{
    const prev=masks[cell];
    if(!prev||conflict)return false;
    const next=prev&keepMask;
    if(!next){
      onConflict(cell,reason||'当前约束下无合法数字。',sources);
      return false;
    }
    if(next===prev)return false;
    masks[cell]=next;
    dirty[cell]=1;
    roundChanged=true;
    causes[cell]={
      method,
      sources:distinct((sources||[]).filter(j=>j>=0&&j!==cell&&isVisible(progress,j))),
      reason
    };
    return true;
  };

  const variantTier=Math.min(tier,2);
  for(let round=0;round<maxRounds;round++){
    roundChanged=false;
    propagateTier1({visibleHouses,completeVisible,masks,cols,applyKeep,onConflict,isConflict:()=>conflict});
    if(conflict)return {conflict:true,detail:conflictDetail};

    if(activeRules.length){
      const prevDirty=round===0?null:dirty.slice();
      dirty.fill(0);
      const rulesToRun=round===0?activeRules:filterDirtyRules(activeRules,prevDirty,variantTier);
      if(rulesToRun.some(r=>!MARKER_TYPES.has(r.type))){
        const curValues=Array(total).fill(0);
        const curCandidates=Array(total).fill(null);
        for(let i=0;i<total;i++){
          if(!masks[i])continue;
          if(values[i])curValues[i]=values[i];
          else if(POP[masks[i]]===1)curValues[i]=ctz(masks[i])+1;
          else curCandidates[i]=DIGITS_OF[masks[i]];
        }
        const curState={values:curValues,candidates:curCandidates,peers,assumed:false};
        const variantAdd=(method,cell,removed,remaining,sources,reason)=>{
          if(conflict||!removed?.length||!masks[cell])return;
          const rmMask=toMask(removed);
          if(!(masks[cell]&rmMask))return;
          applyKeep(cell,~rmMask,method,sources,reason);
        };
        evaluateVariantRules({
          puzzle,progress,domains,houses,state:curState,active:rulesToRun,
          tier:variantTier,focus:-1,scopeSet:null,add:variantAdd,options:[],notes:emptyNotes,
          skipMapRules:true
        });
        if(conflict)return {conflict:true,detail:conflictDetail};
      }
    }

    if(tier>=2){
      propagateTier2({visibleHouses,completeVisible,completePairs,localLockRules,masks,cols,applyKeep,onConflict,isConflict:()=>conflict});
      if(conflict)return {conflict:true,detail:conflictDetail};
    }

    if(!roundChanged)break;
  }
  return {conflict:false,masks,causes};
}

export function findDeepPropagatedHint({
  puzzle,progress,domains,houses,sectors,state,activeRules,tier,focus=-1,scopeSet=null,notes=[],allowGraph=true
}){
  const {rows,cols}=puzzle,total=rows*cols;
  if(total>26000)return null;
  const origValues=state.values;
  const baselineMask=new Uint16Array(total);
  for(let i=0;i<total;i++){
    if(!isVisible(progress,i))continue;
    if(origValues[i])baselineMask[i]=bit(origValues[i]);
    else if(domains[i]&&state.candidates[i]?.length)baselineMask[i]=toMask(state.candidates[i]);
  }
  const masks=baselineMask.slice();
  const noteMask=new Uint16Array(total);
  let anyBoardNotes=false;
  for(let i=0;i<total;i++){
    if(notes[i]?.length&&!origValues[i]&&isVisible(progress,i)){
      noteMask[i]=toMask(notes[i]);
      if(noteMask[i])anyBoardNotes=true;
    }
  }

  const visibleHouses=houses.filter(h=>h.cells.length>=2&&h.cells.length<=16&&
    h.cells.some(i=>masks[i]!==0));
  const completeVisible=houses.filter(h=>h.n>=2&&h.n<=9&&h.cells.length===h.n&&
    h.cells.every(i=>isVisible(progress,i)&&masks[i]!==0));
  const completePairs=tier>=2?buildCompletePairs(completeVisible,total):[];

  const localLockRules=activeRules.filter(r=>
    ['arrow','killer','little_killer','renban'].includes(r.type)&&
    r.cells.every(i=>isVisible(progress,i)&&masks[i]!==0));

  const lastCause=Array(total).fill(null);
  const eventsByCell=Array.from({length:total},()=>[]);
  let eventSeq=0;
  const dirty=new Uint8Array(total);
  let maxUsedLevel=1;
  let conflict=false;
  let roundChanged=false;
  let graphStepBest=null;

  function applyKeep(cell,keepMask,method,sources,reason,level=1,extra=null){
    const prev=masks[cell];
    if(!prev)return false;
    const next=prev&keepMask;
    if(!next){conflict=true;return false;}
    if(next===prev)return false;
    masks[cell]=next;
    dirty[cell]=1;
    roundChanged=true;
    if(level>maxUsedLevel)maxUsedLevel=level;
    const ev={
      cell,
      method,
      sources:distinct((sources||[]).filter(j=>j>=0&&j!==cell&&isVisible(progress,j))),
      reason,
      level,
      beforeMask:prev,
      afterMask:next,
      removedMask:prev&~next,
      seq:++eventSeq,
      ...(extra||{})
    };
    eventsByCell[cell].push(ev);
    lastCause[cell]=ev;
    return true;
  }

  const inScope=i=>!scopeSet||scopeSet.has(i);

  function buildCausalProof(targetCell,finalEv,finalMask,overrideSources=null){
    const ownAll=targetCell>=0&&targetCell<total?eventsByCell[targetCell].slice(0,-1):[];
    const ownPrior=[];
    const seenOwn=new Set();
    for(const ev of ownAll){
      if(ev.method==='peer_elimination'&&!ev.sources.some(s=>eventsByCell[s].length>0))continue;
      if(ev.reason===finalEv.reason)continue;
      if(seenOwn.has(ev.reason))continue;
      seenOwn.add(ev.reason);
      ownPrior.push(ev);
    }
    const keptOwn=ownPrior.slice(-2);
    const seedSources=distinct([...(overrideSources||finalEv.sources||[]),...keptOwn.flatMap(e=>e.sources||[])]);
    const prereqMap=new Map();
    const visited=new Set([targetCell]);
    const queue=seedSources.map(s=>({cell:s,depth:0}));
    while(queue.length){
      const {cell:src,depth}=queue.shift();
      if(src<0||src>=total||visited.has(src)||origValues[src])continue;
      visited.add(src);
      const evs=eventsByCell[src];
      if(!evs.length)continue;
      const keyEv=POP[masks[src]]===1?evs.find(e=>POP[e.afterMask]===1)||evs.at(-1):evs.at(-1);
      if(keyEv.method==='peer_elimination'&&POP[keyEv.afterMask]!==1&&!keyEv.sources.some(s=>eventsByCell[s].length>0))continue;
      prereqMap.set(keyEv.seq,keyEv);
      if(depth<1){
        for(const nextSrc of keyEv.sources)if(!visited.has(nextSrc))queue.push({cell:nextSrc,depth:depth+1});
      }
    }
    const prereqEvents=[...prereqMap.values()].sort((a,b)=>a.seq-b.seq).slice(-4);
    if(!prereqEvents.length&&!keptOwn.length){
      return {reason:finalEv.reason,extraSources:[],walks:null};
    }
    const clauses=[],extraSources=[],seenClause=new Set();
    const pushClause=txt=>{
      const norm=txt.replace(/。$/,'').trim();
      if(!norm||seenClause.has(norm))return;
      seenClause.add(norm);
      clauses.push(txt);
    };
    const walkSteps=[{
      kind:'deduction',
      cells:distinct([targetCell,...seedSources]).filter(j=>j>=0&&isVisible(progress,j)).slice(0,7),
      text:'目标格 '+fmtCell(targetCell,cols)+(baselineMask[targetCell]?'（当前候选 '+fmtDigits(baselineMask[targetCell])+'）':'')+'，按以下步骤推导。'
    }];
    for(const pev of prereqEvents){
      const isSingle=POP[pev.afterMask]===1;
      const txt=isSingle
        ?'先推得 '+fmtCell(pev.cell,cols)+'＝'+DIGITS_OF[pev.afterMask][0]+'（'+flatInner(pev.reason)+'）。'
        :'前提：'+fmtCell(pev.cell,cols)+' 缩小到 '+fmtDigits(pev.afterMask)+'（'+flatInner(pev.reason)+'）。';
      pushClause(txt);
      extraSources.push(pev.cell,...pev.sources);
      walkSteps.push({
        kind:'deduction',
        cells:distinct([pev.cell,...pev.sources]).filter(j=>j>=0&&isVisible(progress,j)).slice(0,7),
        before:pev.beforeMask,
        after:pev.afterMask,
        text:txt
      });
    }
    for(const oev of keptOwn){
      const txt=oev.reason.replace(/。$/,'')+'，使 '+fmtCell(targetCell,cols)+' 缩小到 '+fmtDigits(oev.afterMask)+'。';
      pushClause(txt);
      extraSources.push(...oev.sources);
      walkSteps.push({
        kind:'deduction',
        cells:distinct([targetCell,...oev.sources]).filter(j=>j>=0&&isVisible(progress,j)).slice(0,7),
        before:oev.beforeMask,
        after:oev.afterMask,
        text:txt
      });
    }
    let finalText=finalEv.reason;
    if(finalMask&&POP[finalMask]===1&&keptOwn.length&&finalEv.method!=='hidden_single'&&finalEv.method!=='naked_single'){
      if(!finalText.includes('仅剩'))finalText=finalText.replace(/。$/,'')+'，仅剩 '+DIGITS_OF[finalMask][0]+'。';
    }
    pushClause(finalText);
    if(finalMask){
      walkSteps.push({
        kind:'deduction',
        cells:distinct([targetCell,...(overrideSources||finalEv.sources||[])]).filter(j=>j>=0&&isVisible(progress,j)).slice(0,7),
        before:finalEv.beforeMask??baselineMask[targetCell],
        after:finalMask,
        text:finalText
      });
    }
    const conclusion=finalMask&&POP[finalMask]===1
      ?fmtCell(targetCell,cols)+' 填 '+DIGITS_OF[finalMask][0]+'。'
      :fmtCell(targetCell,cols)+' 排除 '+DIGITS_OF[(finalEv.beforeMask??baselineMask[targetCell])&~finalMask].join('、')+'。';
    const walks=walkSteps.length>=2?[{region:[targetCell],label:'逐步推导',conclusion,steps:walkSteps}]:null;
    return {reason:clauses.join('\n'),extraSources:distinct(extraSources),walks};
  }

  function collectActionableStep(allowFallback=false){
    const candidatesOut=[];
    for(let i=0;i<total;i++){
      if(origValues[i]||!domains[i]||!isVisible(progress,i)||!inScope(i))continue;
      const baseM=baselineMask[i],curM=masks[i];
      if(!baseM||!curM||curM===baseM)continue;
      const cause=lastCause[i];
      if(!cause)continue;
      const isPlacement=POP[curM]===1;
      const elimMask=baseM&~curM;
      const markedHitMask=noteMask[i]&elimMask;
      if(!isPlacement&&!markedHitMask&&!allowFallback)continue;
      const before=DIGITS_OF[baseM];
      const remaining=DIGITS_OF[curM];
      const removed=DIGITS_OF[elimMask];
      const level=Math.min(Math.max(cause.level,maxUsedLevel),Math.min(tier,4));
      const causal=buildCausalProof(i,cause,curM);
      const sources=distinct([...cause.sources,...causal.extraSources]).filter(j=>j>=0&&j!==i&&isVisible(progress,j));
      const step={
        method:cause.method,
        cell:i,
        removed,
        remaining,
        before,
        sources,
        reason:causal.reason,
        level,
        adventure:true,
        forceElimination:!isPlacement,
        placement:isPlacement,
        proofDomains:{[i]:before},
        ...(state.assumed?{assumptionBased:true}:{}),
        ...(cause.proof&&cause.removedMask===elimMask?{proof:cause.proof}:{}),
        ...(causal.walks?{walks:causal.walks}:{})
      };
      const impact=hintImpact(step,notes[i]||[]);
      if(!impact.rank)continue;
      let score=impact.rank*100000+impact.count*1800;
      if(!(notes[i]?.length)&&impact.rank!==3)score-=400000;
      if(notes[i]?.length)score+=150;
      if(i===focus)score+=400;
      else if(focus>=0)score+=Math.max(0,90-Math.abs(i-focus));
      score-=level*10;
      candidatesOut.push({step,score});
    }
    if(graphStepBest){
      const gs=graphStepBest;
      const targets=(gs.affectedCells||[gs.cell]).filter(i=>!origValues[i]&&isVisible(progress,i)&&inScope(i));
      if(targets.length){
        const hasMark=targets.some(i=>noteMask[i]&&(noteMask[i]&bit(gs.removed[0])));
        if(gs.placement||hasMark||allowFallback){
          const primary=targets.find(i=>noteMask[i]&bit(gs.removed[0]))??targets[0];
          const impact=hintImpact({...gs,cell:primary,affectedCells:targets},notes[primary]||[]);
          if(impact.rank){
            let score=impact.rank*100000+impact.count*1800+(hasMark?300:0);
            if(!hasMark&&!(notes[primary]?.length)&&impact.rank!==3)score-=400000;
            if(primary===focus)score+=400;
            candidatesOut.push({step:{...gs,cell:primary,affectedCells:targets.length>1?targets:undefined},score});
          }
        }
      }
    }
    candidatesOut.sort((a,b)=>b.score-a.score||a.step.level-b.step.level||a.step.cell-b.step.cell);
    return candidatesOut[0]?.step||null;
  }

  let graphRuns=0;
  const maxRounds=allowGraph?14:4;
  const variantTier=allowGraph?Math.min(tier,4):Math.min(tier,2);
  const onConflict=()=>{conflict=true;};
  const isConflict=()=>conflict;
  for(let round=0;round<maxRounds;round++){
    roundChanged=false;

    propagateTier1({visibleHouses,completeVisible,masks,cols,applyKeep,onConflict,isConflict});
    if(conflict)return {conflict:true};

    // 3. Typed Variant Rules (dirty-rule filtered after round 0)
    if(activeRules.length){
      const prevDirty=round===0?null:dirty.slice();
      dirty.fill(0);
      const rulesToRun=round===0?activeRules:filterDirtyRules(activeRules,prevDirty,variantTier);
      if(rulesToRun.some(r=>!MARKER_TYPES.has(r.type))){
        const curValues=Array(total).fill(0);
        const curCandidates=Array(total).fill(null);
        for(let i=0;i<total;i++){
          if(!masks[i])continue;
          if(origValues[i])curValues[i]=origValues[i];
          else if(POP[masks[i]]===1)curValues[i]=ctz(masks[i])+1;
          else curCandidates[i]=DIGITS_OF[masks[i]];
        }
        const curState={values:curValues,candidates:curCandidates,peers:state.peers,assumed:state.assumed};
        const variantAdd=(method,cell,removed,remaining,sources,reason,level=1)=>{
          if(conflict||!removed?.length||!masks[cell])return;
          const rmMask=toMask(removed);
          if(!(masks[cell]&rmMask))return;
          applyKeep(cell,~rmMask,method,sources,reason,level);
        };
        evaluateVariantRules({
          puzzle,progress,domains,houses,state:curState,active:rulesToRun,
          tier:variantTier,focus,scopeSet:null,add:variantAdd,options:[],notes,
          skipMapRules:true
        });
        if(conflict)return {conflict:true};
      }
    }

    // 4. Tier 2: Locked Candidates, Naked/Hidden Subsets, and Constraint Locked Digits
    if(tier>=2){
      propagateTier2({visibleHouses,completeVisible,completePairs,localLockRules,masks,cols,applyKeep,onConflict,isConflict});
      if(conflict)return {conflict:true};
    }

    // Early check: if a placement already emerged in basic/variant rounds, stop early for shortest chain!
    const earlyPlacement=collectActionableStep(false);
    if(earlyPlacement&&earlyPlacement.placement)return {step:earlyPlacement};

    if(roundChanged)continue;

    // 5. Tier 3-4: Fish and Candidate Graph Patterns (only when basic + variant stalled and allowGraph)
    if(allowGraph&&tier>=3){
      let advancedChanged=false;
      for(const s of sectors){
        const n=s.width;
        if(![4,6,9].includes(n)||(!state.assumed&&n!==9))continue;
        for(let axis=0;axis<2&&!advancedChanged;axis++)for(let d=1;d<=n&&!advancedChanged;d++){
          const b=bit(d);
          const lines=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>
            axis===0?(s.top+r)*cols+s.left+c:(s.top+c)*cols+s.left+r));
          const locations=lines.map(line=>line.filter(i=>POP[masks[i]]>1&&(masks[i]&b)));
          const fixedLine=lines.map(line=>line.some(i=>masks[i]===b));
          for(let size=2;size<=Math.min(tier>=4?4:3,n-1)&&!advancedChanged;size++){
            const eligible=whole(n).map(x=>x-1).filter(i=>
              !fixedLine[i]&&locations[i].length>=2&&locations[i].length<=size&&
              lines[i].every(j=>isVisible(progress,j)));
            for(const base of combinations(eligible,size)){
              const cover=distinct(base.flatMap(i=>locations[i].map(j=>axis===0?
                j%cols-s.left:Math.floor(j/cols)-s.top)));
              if(cover.length!==size)continue;
              const method=['','','x_wing','swordfish','jellyfish'][size];
              const level=size===4?4:3,srcs=base.flatMap(i=>locations[i]);
              const baseLabels=base.map(k=>(axis===0?s.top:s.left)+k+1).join('、');
              const coverLabels=cover.map(k=>(axis===0?s.left:s.top)+k+1).join('、');
              const baseAxis=axis===0?'行':'列',coverAxis=axis===0?'列':'行';
              const fishReason='第 '+baseLabels+' '+baseAxis+'中的 '+d+' 只落在第 '+coverLabels+' '+coverAxis+
                '（'+srcs.map(x=>fmtCell(x,cols)).join('、')+'），因此这几'+coverAxis+'的其他位置不能再填 '+d+'。';
              for(let line=0;line<n;line++){
                if(base.includes(line))continue;
                for(const c of cover){
                  const target=lines[line][c];
                  if(POP[masks[target]]>1&&(masks[target]&b)&&isVisible(progress,target)){
                    if(applyKeep(target,~b,method,srcs,fishReason,level)){
                      advancedChanged=true;
                    }
                  }
                }
              }
              if(advancedChanged||conflict)break;
            }
          }
        }
      }
      if(conflict)return {conflict:true};

      if(!advancedChanged&&graphRuns<3){
        graphRuns++;
        const curValues=Array(total).fill(0);
        const curCandidates=Array(total).fill(null);
        for(let i=0;i<total;i++){
          if(!masks[i])continue;
          if(origValues[i])curValues[i]=origValues[i];
          else if(POP[masks[i]]===1)curValues[i]=ctz(masks[i])+1;
          else curCandidates[i]=DIGITS_OF[masks[i]];
        }
        const gStep=verifiedGraphHint(
          progress,{domains,houses},{values:curValues,candidates:curCandidates},
          cols,Math.min(tier,4),focus,null,Boolean(state.assumed)
        );
        if(gStep&&gStep.removed?.length){
          const rmMask=toMask(gStep.removed);
          const targets=gStep.affectedCells||[gStep.cell];
          const causal=buildCausalProof(gStep.cell,{
            cell:gStep.cell,method:gStep.method,sources:gStep.sources||[],
            reason:gStep.reason,beforeMask:masks[gStep.cell],afterMask:masks[gStep.cell]&~rmMask
          },masks[gStep.cell]&~rmMask,gStep.sources);
          const enriched={
            ...gStep,
            sources:distinct([...(gStep.sources||[]),...causal.extraSources]).filter(j=>j>=0&&j!==gStep.cell&&isVisible(progress,j)),
            reason:causal.reason,
            proofDomains:Object.fromEntries(targets.map(c=>[c,DIGITS_OF[masks[c]]])),
            ...(causal.walks?{walks:causal.walks}:{})
          };
          for(const t of targets){
            if(applyKeep(t,~rmMask,gStep.method,gStep.sources,gStep.reason,gStep.level,{proof:gStep.proof})){
              advancedChanged=true;
            }
          }
          if(advancedChanged&&!graphStepBest)graphStepBest=enriched;
          if(conflict)return {conflict:true};
        }
      }
      if(advancedChanged)continue;
    }
    break;
  }

  const actionable=collectActionableStep(false);
  if(actionable)return {step:actionable};
  const fallback=collectActionableStep(true);
  return fallback?{step:fallback}:null;
}
