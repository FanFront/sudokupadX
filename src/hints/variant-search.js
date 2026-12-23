import {lineageBoss,isLineageSpecial} from './lineage-boss-id.js';
import {typedConstraints} from './constraint-data.js';
import {adventureLine} from './adventure-lines.js';
import {blinkFilter,blinkReason} from './blink.js';
import {creatorLine,derive,explain,cheaper,groupPeers} from './walkthrough.js';
import {snakeFilter,tenSupport,standardBoxes} from './path-support.js';
import {queenBishopFilter} from './queen-bishop.js';
import {equalSumPathFilter,equalSumPathTemplates} from './equal-sum-path.js';
import {pairRules} from './constraint-propagation.js';
import {adventureHintCoverage} from './coverage.js';

export function canSearchVariant(puzzle,visible,id){
  if(!puzzle||!Array.isArray(visible)||visible.length!==puzzle.rows*puzzle.cols||
     !visible.every(v=>v===true)||adventureHintCoverage(id)?.status!=='certified')return false;
  if(puzzle.rows===11&&puzzle.cols===11&&
     puzzle.hintConstraints?.some(r=>r.type==='equal_sum_path'))return true;
  return puzzle.rows===9&&puzzle.cols===9&&
    (isLineageSpecial(id)?
      Boolean(lineageBoss(puzzle,id)):id==='boss-mtrhhm8g95'?typedConstraints(puzzle,{visible}).some(r=>r.type==='chaos'):
      puzzle.hintConstraints?.some(r=>r.type==='classic_sudoku')&&
      (id!=='boss-84lyno986x'||typedConstraints(puzzle,{visible}).some(r=>r.type==='cave')));
}

const bit=d=>1<<(d-1);
const digits=Array.from({length:512},(_,mask)=>
  Array.from({length:9},(_,i)=>i+1).filter(d=>mask&bit(d)));
const mask=ds=>ds.reduce((m,d)=>m|bit(d),0);
const single=m=>m!==0&&!(m&(m-1));
const min=m=>32-Math.clz32(m&-m);
const max=m=>32-Math.clz32(m);
// A skyline prefix needs only the set of used digits and the number
// of visible records. Reuse successful suffixes across prefix permutations.
function skyline(cells,count,board){
  const n=cells.length,support=new Uint16Array(n),memo=new Int8Array(5120);
  function walk(used,seen){
    const k=digits[used].length,tallest=max(used);
    if(seen>count||seen+n-tallest<count)return false;
    if(k===n)return seen===count;
    const key=used*10+seen;
    if(memo[key])return memo[key]===1;
    let ok=false;
    for(const d of digits[board[cells[k]]&~used]){
      if(walk(used|bit(d),seen+Number(d>tallest))){
        support[k]|=bit(d);ok=true;
      }
    }
    memo[key]=ok?1:-1;
    return ok;
  }
  return walk(0,0)?support:null;
}

// Both the direct hint and the search must use the same visibility count.
export function skylineCandidates(cells,count,lists){
  const board=Object.create(null);
  cells.forEach((i,k)=>{board[i]=mask(lists[k]);});
  const support=skyline(cells,count,board);
  return support?Array.from(support,m=>digits[m]):null;
}

// Strictly increasing sequences correspond exactly to digit subsets in
// sorted order. A broken bulb additionally allows the full reverse order.
function thermometer(cells,board,n=9){
  const support=new Uint16Array(cells.length);
  for(const list of digits){
    if(list.length!==cells.length||list.some(d=>d>n))continue;
    for(const reverse of [false,true]){
      const position=k=>reverse?cells.length-1-k:k;
      if(list.every((d,k)=>board[cells[position(k)]]&bit(d)))
        list.forEach((d,k)=>{support[position(k)]|=bit(d);});
    }
  }
  return support[0]?support:null;
}
const LIMIT=Symbol('budget');

// Use a relaxation of the puzzle. Omitting a condition may miss a proof,
// but even this larger set must have no completion before we remove a digit.
// A witness is only used to choose a branch. It is never returned as a hint.
export function variantProof(puzzle,houses,rules,state,focus=-1,budget=160000,onlyFocus=false){
  const rows=puzzle.rows,cols=puzzle.cols,total=rows*cols;
  const digitMax=state.creator?cols:9,full=(1<<digitMax)-1;
  const activeCells=Array.from({length:total},(_,i)=>i).filter(i=>state.values[i]||state.candidates[i]?.length);
  const hasEqualSum=rules.some(r=>r.type==='equal_sum_path');
  if(!state.creator&&
     !(rules.some(r=>r.type==='classic_sudoku'||r.type==='chaos')&&state.values.length===81)&&
     !(hasEqualSum&&activeCells.length===81))return null;
  const start=Uint16Array.from(state.values,(v,i)=>v?bit(v):mask(state.candidates[i]||[]));
  const model=compileVariant(puzzle,houses,rules,start);
  if(!model||model.status)return model;
  const {initial,groups,pairs,sums,lines}=model;
  const compact=walk=>walk&&({...walk,steps:groupPeers(walk.steps,cols)});
  // Compile each binary predicate. A table maps a domain on one
  // side to the union of all compatible digits on the other side.
  const arcs=[],tables=new Map();
  for(const {a,b,test} of pairs){
    const tableRows=digits[full].map(x=>mask(digits[full].filter(y=>test(x,y))));
    const key=tableRows.join(',');
    if(!tables.has(key)){
      const forward=new Uint16Array(full+1),reverse=new Uint16Array(full+1);
      for(let m=1;m<=full;m++){
        const low=m&-m,x=min(low);
        forward[m]=forward[m-low]|tableRows[x-1];
        reverse[m]=reverse[m-low]|mask(digits[full].filter(y=>tableRows[y-1]&low));
      }
      tables.set(key,{forward,reverse});
    }
    arcs.push({a,b,...tables.get(key)});
  }
  const degree=new Uint16Array(total);
  for(const {a,b} of arcs){degree[a]++;degree[b]++;}
  for(const {cells,head} of sums){
    for(const i of cells)degree[i]++;
    if(head!==undefined)degree[head]++;
  }
  // Anchors create a dense fan of exclusions. Counting those edges
  // separately overweights a marked cell, so prefer the narrowest domain.
  if(rules.some(r=>r.type==='anti_knight_anchors'))degree.fill(0);
  const started=Date.now();
  let nodes=0;
  let cutoff=budget;
  function solve(board){
    if(++nodes>cutoff||(nodes%16===0&&Date.now()-started>1800))return LIMIT;
    let changed;
    do{
      changed=false;
      for(const cells of groups){
        let fixed=0,union=0,twice=0;
        for(const i of cells){
          const v=board[i];
          if(!v)return null;
          if(single(v)){
            if(fixed&v)return null;
            fixed|=v;
          }
          twice|=union&v;union|=v;
        }
        if(digits[union].length<cells.length)return null;
        const unique=cells.length===digitMax?union&~twice:0;
        for(const i of cells){
          const v=board[i];
          if(single(v))continue;
          if((v&unique)&&!single(v&unique))return null;
          const next=(v&unique)||(v&~fixed);
          if(!next)return null;
          if(v!==next){board[i]=next;changed=true;}
        }
      }
      for(const {a,b,forward,reverse} of arcs){
        const x=board[a]&reverse[board[b]],y=board[b]&forward[board[a]];
        if(!x||!y)return null;
        if(x!==board[a]||y!==board[b]){board[a]=x;board[b]=y;changed=true;}
      }
      for(const {cells,allowed} of lines){
        const keep=allowed(board);
        if(!keep)return null;
        for(let k=0;k<cells.length;k++){
          const i=cells[k];
          if(keep[k]!==board[i]){board[i]=keep[k];changed=true;}
        }
      }
      for(const {cells,total:sumTotal,head} of sums){
        let lo=0,hi=0;
        for(const i of cells){lo+=min(board[i]);hi+=max(board[i]);}
        const low=sumTotal??min(board[head]),high=sumTotal??max(board[head]);
        if(lo>high||hi<low)return null;
        if(head!==undefined){
          const next=board[head]&((1<<Math.min(hi,digitMax))-(1<<(lo-1)));
          if(!next)return null;
          if(next!==board[head]){board[head]=next;changed=true;}
        }
        for(const i of cells){
          const v=board[i],from=Math.max(1,low-hi+max(v)),to=Math.min(digitMax,high-lo+min(v));
          const next=v&((1<<to)-(1<<(from-1)));
          if(!next)return null;
          if(next!==v){board[i]=next;changed=true;}
        }
      }
    }while(changed);
    let cell=-1,width=digitMax+1;
    for(const i of activeCells){
      const w=digits[board[i]].length;
      if(w>1&&(cell===-1||w*(degree[cell]+1)<width*(degree[i]+1))){cell=i;width=w;}
    }
    if(cell===-1)return board;
    for(const d of digits[board[cell]]){
      const child=board.slice();child[cell]=bit(d);
      const result=solve(child);
      if(result!==null)return result;
    }
    return null;
  }
  // The timer is sampled periodically to avoid a clock read in each node.
  const first=solve(initial.slice());
  if(first===LIMIT)return {status:'search_limit',level:5,step:null};
  if(!first)return {status:'variant_conflict',level:5,step:null};
  const targets=activeCells.filter(i=>!state.values[i]&&
    (onlyFocus?i===focus:!single(initial[i])));
  targets.sort((a,b)=>Number(b===focus)-Number(a===focus)||
    digits[initial[a]].length-digits[initial[b]].length);
  if(!onlyFocus&&!state.preferPlacement){
    // A witness can rule out fruitless trials, never justify a deletion.
    // Test cheap contradictions across the board before allowing branches.
    const trials=[];
    for(const cell of targets)for(const d of digits[initial[cell]]){
      if(first[cell]===bit(d))continue;
      const notes=state.marks?.[cell];
      if(notes?.length&&!notes.includes(d)&&digits[initial[cell]].length>2)continue;
      trials.push({cell,d});
    }
    let best=null,limited=false,compared=0;
    const end=started+1750;
    // Iterative deepening prevents a difficult early cell using the whole budget.
    for(const limit of [1,5,32,256]){
      for(const t of trials){
        if(t.done)continue;
        if(nodes>=budget||Date.now()>end){limited=true;break;}
        cutoff=Math.min(nodes+limit,budget);
        const trial=initial.slice();trial[t.cell]=bit(t.d);
        const other=solve(trial);
        if(other===LIMIT)continue;
        t.done=true;
        if(other)continue;
        const walk=compact(limit===1?{steps:derive(model,t.cell,t.d),digit:t.d,partial:false}:
          explain(model,t.cell,t.d,end));
        if(!walk?.steps.length)continue;
        compared++;
        if(!best||Number(walk.partial)<Number(best.walk.partial)||
            walk.partial===best.walk.partial&&cheaper(walk.steps,best.walk.steps))
          best={...t,walk};
        if(walk.steps.length===2&&walk.steps[1].cells.length<=2)break;
      }
      if(best||limited)break;
    }
    if(best){
      const {cell,d,walk}=best,before=state.candidates[cell];
      const remaining=before.filter(x=>x!==d);
      const sources=[...new Set(walk.steps.flatMap(e=>e.cells))].filter(i=>i!==cell);
      return {status:'step',level:5,step:{cell,method:'variant_contradiction',level:5,
        adventure:true,placement:remaining.length===1,removed:[d],remaining,before,
        proofDomains:{[cell]:before},sources,walks:[walk],compared,
        reason:'假设填 '+d+'。'+(walk.partial?'需要分支反证。':walk.steps.at(-1).text)}};
    }
    if(limited)return {status:'search_limit',level:5,step:null};
    cutoff=budget;
  }
  // For a placement the proof must rule out every alternative in the cell.
  // Rank the actual explanations of all required exclusions together.
  // After one certificate is available, cap the work on each challenger.
  let chosen=null;
  const comparisonStart=Date.now();
  for(const cell of targets){
    if(chosen&&Date.now()-comparisonStart>300)break;
    const d=min(first[cell]),before=state.candidates[cell],removed=before.filter(x=>x!==d);
    if(chosen&&!chosen.partial&&chosen.linear&&removed.length*2>chosen.path.length)continue;
    cutoff=chosen?Math.min(budget,nodes+32):budget;
    const alternative=initial.slice();
    alternative[cell]&=~first[cell];
    const other=solve(alternative);
    if(other===LIMIT){
      if(!chosen)return {status:'search_limit',level:5,step:null};
      if(nodes>=budget||Date.now()-started>1760)break;
      continue;
    }
    if(other)continue;
    const walks=removed.map(x=>compact(explain(model,cell,x,started+1750))).filter(Boolean);
    const path=walks.flatMap(w=>w.steps);
    const partial=walks.length!==removed.length||walks.some(w=>w.partial);
    const linear=!path.some(e=>e.kind==='split');
    if(!chosen||Number(partial)<Number(chosen.partial)||
       partial===chosen.partial&&cheaper(path,chosen.path))
      chosen={cell,before,d,removed,walks,path,partial,linear};
    if(!partial&&path.length===2&&path[1].cells.length<=2)break;
  }
  if(chosen){
    const {cell,before,d,removed,walks}=chosen;
    walks.sort((a,b)=>Number(a.partial)-Number(b.partial)||
      (cheaper(a.steps,b.steps)?-1:cheaper(b.steps,a.steps)?1:0));
    return {status:'step',level:5,step:{cell,level:5,method:'variant_contradiction',
      before,remaining:[d],removed,placement:true,walks,
      sources:[],adventure:true,reason:before.length===1
        ?'根据已验证的排除与行列宫限制，此格仅余一个候选。'
        :'其余候选 '+removed.join('、')+' 均导致矛盾。'}};
  }
  return {status:onlyFocus?'focus_unproved':'stalled',level:5,step:null};
}

// Within a certified chaos region the center and both pairs must all
// differ. Bounds alone miss gaps in the domains and repeated summands.
function regionZipper(cells){
  const mid=cells.length>>1,tuples=[];
  for(let sum=3;sum<=9;sum++){
    const tuple=[];tuple[mid]=bit(sum);
    function pair(k,used){
      if(k===mid){tuples.push(tuple.slice());return;}
      for(let left=1;left<sum;left++){
        const a=bit(left),b=bit(sum-left);
        if(a===b||(used&(a|b)))continue;
        tuple[k]=a;tuple[cells.length-1-k]=b;
        pair(k+1,used|a|b);
      }
    }
    pair(0,bit(sum));
  }
  return board=>{
    const keep=new Uint16Array(cells.length);
    for(const row of tuples){
      if(row.some((v,k)=>!(board[cells[k]]&v)))continue;
      for(let k=0;k<row.length;k++)keep[k]|=row[k];
    }
    return keep[0]?keep:null;
  };
}

export function compileVariant(puzzle,houses,rules,start){
  const initial=start.slice();
  const groups=houses.map(h=>h.cells);
  const pairs=pairRules(puzzle,rules);
  const sums=[],lines=[];
  for(const r of rules){
    const c=r.cells;
    if(r.type==='cave')for(const {cell,digit} of r.counts)initial[cell]&=bit(digit);
    if(['renban','between','region_sum','entropic','modular'].includes(r.type))
      lines.push({type:r.type,cells:c,allowed:creatorLine(r,puzzle.cols)});
    const extra=adventureLine(r);
    if(extra&&rules.some(x=>x.type==='classic_sudoku'))lines.push(extra);
    if(r.type==='blink'&&rules.some(x=>x.type==='classic_sudoku'))
      lines.push({type:r.type,cells:c,allowed:blinkFilter(r),reason:blinkReason(r)});
    if(r.type==='shared_ten')lines.push({type:r.type,cells:c,allowed:b=>tenSupport(c,r.divisors,b)});
    if(r.type==='snake'){
      for(const i of r.books){
        const start=i-i%9;
        for(let j=0;j<9;j++)if(j!==i%9)
          pairs.push({type:r.type,a:i,b:start+j,test:(x,y)=>(x===j+1)===(y===i%9+1)});
      }
    }
    if(r.type==='ambiguous_thermo')lines.push({type:r.type,cells:c,allowed:b=>thermometer(c,b,puzzle.cols)});
    if(r.type==='skyscraper'&&groups.some(h=>h.length===9&&c.every(i=>h.includes(i))))
      lines.push({type:r.type,cells:c,allowed:b=>skyline(c,r.count,b)});
    if(r.type==='numbered_room'&&groups.some(h=>h.length===9&&c.every(i=>h.includes(i)))){
      // In a complete house the clue occurs exactly once, at position N.
      initial[c[0]]&=r.clue===1?511:511&~(bit(1)|bit(r.clue));
      for(let k=1;k<9;k++)
        pairs.push({type:r.type,a:c[0],b:c[k],test:(a,b)=>(a===k+1)===(b===r.clue)});
    }
    if(r.type==='indexing_rows'){
      // In each row, X at column Y implies Y at column X and conversely.
      for(let row=0;row<81;row+=9)for(let x=1;x<=9;x++)for(let y=x+1;y<=9;y++)
        pairs.push({type:r.type,a:row+x-1,b:row+y-1,test:(a,b)=>(a===y)===(b===x)});
    }
    if(r.type==='killer'||r.type==='little_killer'){
      sums.push({type:r.type,cells:c,total:r.sum});
      if(r.type==='killer'&&r.unique)groups.push(c);
    }
    if(r.type==='arrow')sums.push({type:r.type,cells:c.slice(1),head:c[0]});
    if(r.type==='zipline'){
      if((c.length===3||c.length===5)&&rules.some(x=>x.type==='chaos')&&
         groups.some(group=>c.every(i=>group.includes(i))))
        lines.push({type:r.type,cells:c,allowed:regionZipper(c),
          reason:'这条拉链线在同一宫内。两端等距数字的和等于中心数，整条线上不能重复。'});
      const mid=c.length>>1;
      for(let j=0;j<mid;j++)sums.push({type:r.type,cells:[c[j],c[c.length-1-j]],head:c[mid]});
    }
    if(r.type==='odd'||r.type==='even'){
      const full=(1<<puzzle.cols)-1;
      for(const i of c)initial[i]&=full&(r.type==='odd'?341:170);
    }
    if(r.type==='greater_neighbors')for(const b of c.slice(1))pairs.push({type:r.type,a:c[0],b,test:(x,y)=>x>y});
  }
  for(const r of rules)if(r.type==='snake'){
    if(!standardBoxes(houses))return null;
    const allowed=snakeFilter(r,initial);
    if(!allowed)return {status:'search_limit',level:5,step:null};
    lines.push({type:r.type,cells:Array.from(initial.keys()),allowed});
  }
  for(const r of rules)if(r.type==='queen_bishop_path'&&rules.some(x=>x.type==='classic_sudoku')){
    lines.push({type:r.type,cells:Array.from(initial.keys()),allowed:queenBishopFilter(r)});
  }
  const rows=puzzle.rows,cols=puzzle.cols,total=rows*cols;
  const digitMax=rows===cols&&[4,6,9].includes(cols)?cols:9;
  const activeCells=Array.from({length:total},(_,i)=>i).filter(i=>initial[i]!==0);
  for(const r of rules)if(r.type==='equal_sum_path'){
    const tpl=equalSumPathTemplates(r,houses,rows,cols);
    const allowed=tpl&&equalSumPathFilter(r,houses,rows,cols);
    if(!allowed)return {status:'search_limit',level:5,step:null};
    lines.push({type:r.type,cells:tpl.activeCells,allowed});
  }
  return {initial,groups,pairs,sums,lines,houses,n:digitMax,cols,total,activeCells};
}
