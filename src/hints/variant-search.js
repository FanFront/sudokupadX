import {snakeFilter,tenSupport,standardBoxes} from './path-support.js';
import {pairRules} from './constraint-propagation.js';
import {adventureHintCoverage} from './coverage.js';

export function canSearchVariant(puzzle,visible,id){
  return puzzle?.rows===9&&puzzle.cols===9&&visible?.length===81&&
    visible.every(v=>v===true)&&adventureHintCoverage(id)?.status==='certified'&&
    puzzle.hintConstraints?.some(r=>r.type==='classic_sudoku');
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
  const support=new Uint16Array(9),memo=new Int8Array(5120);
  function walk(used,seen){
    const k=digits[used].length,tallest=max(used);
    if(seen>count||seen+9-tallest<count)return false;
    if(k===9)return seen===count;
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
function thermometer(cells,board){
  const support=new Uint16Array(cells.length);
  for(const list of digits){
    if(list.length!==cells.length)continue;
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
  if(!rules.some(r=>r.type==='classic_sudoku')||state.values.length!==81)return null;
  const initial=Uint16Array.from(state.values,(v,i)=>v?bit(v):mask(state.candidates[i]||[]));
  const groups=houses.map(h=>h.cells);
  const pairs=pairRules(puzzle,rules);
  const sums=[],lines=[];
  for(const r of rules){
    const c=r.cells;
    if(r.type==='shared_ten')lines.push({cells:c,allowed:b=>tenSupport(c,r.divisors,b)});
    if(r.type==='snake'){
      for(const i of r.books){
        const start=i-i%9;
        for(let j=0;j<9;j++)if(j!==i%9)
          pairs.push({a:i,b:start+j,test:(x,y)=>(x===j+1)===(y===i%9+1)});
      }
    }
    if(r.type==='ambiguous_thermo')lines.push({cells:c,allowed:b=>thermometer(c,b)});
    if(r.type==='skyscraper'&&groups.some(h=>h.length===9&&c.every(i=>h.includes(i))))
      lines.push({cells:c,allowed:b=>skyline(c,r.count,b)});
    if(r.type==='numbered_room'&&groups.some(h=>h.length===9&&c.every(i=>h.includes(i)))){
      // In a complete house the clue occurs exactly once, at position N.
      initial[c[0]]&=r.clue===1?511:511&~(bit(1)|bit(r.clue));
      for(let k=1;k<9;k++)
        pairs.push({a:c[0],b:c[k],test:(a,b)=>(a===k+1)===(b===r.clue)});
    }
    if(r.type==='indexing_rows'){
      // In each row, X at column Y implies Y at column X and conversely.
      for(let row=0;row<81;row+=9)for(let x=1;x<=9;x++)for(let y=x+1;y<=9;y++)
        pairs.push({a:row+x-1,b:row+y-1,test:(a,b)=>(a===y)===(b===x)});
    }
    if(r.type==='killer'||r.type==='little_killer'){
      sums.push({cells:c,total:r.sum});
      if(r.type==='killer'&&r.unique)groups.push(c);
    }
    if(r.type==='arrow')sums.push({cells:c.slice(1),head:c[0]});
    if(r.type==='zipline'){
      const mid=c.length>>1;
      for(let j=0;j<mid;j++)sums.push({cells:[c[j],c[c.length-1-j]],head:c[mid]});
    }
    if(r.type==='odd'||r.type==='even')for(const i of c)initial[i]&=r.type==='odd'?341:170;
    if(r.type==='greater_neighbors')for(const b of c.slice(1))pairs.push({a:c[0],b,test:(x,y)=>x>y});
  }
  for(const r of rules)if(r.type==='snake'){
    if(!standardBoxes(houses))return null;
    const allowed=snakeFilter(r,initial);
    if(!allowed)return {status:'search_limit',level:5,step:null};
    lines.push({cells:Array.from(initial.keys()),allowed});
  }
  // Compile each binary predicate. A table maps a domain on one
  // side to the union of all compatible digits on the other side.
  const arcs=[],tables=new Map();
  for(const {a,b,test} of pairs){
    const rows=digits[511].map(x=>mask(digits[511].filter(y=>test(x,y))));
    const key=rows.join(',');
    if(!tables.has(key)){
      const forward=new Uint16Array(512),reverse=new Uint16Array(512);
      for(let m=1;m<=511;m++){
        const low=m&-m,x=min(low);
        forward[m]=forward[m-low]|rows[x-1];
        reverse[m]=reverse[m-low]|mask(digits[511].filter(y=>rows[y-1]&low));
      }
      tables.set(key,{forward,reverse});
    }
    arcs.push({a,b,...tables.get(key)});
  }
  const degree=new Uint16Array(81);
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
  function solve(board){
    if(++nodes>budget||(nodes%16===0&&Date.now()-started>1800))return LIMIT;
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
        const unique=cells.length===9?union&~twice:0;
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
      for(const {cells,total,head} of sums){
        let lo=0,hi=0;
        for(const i of cells){lo+=min(board[i]);hi+=max(board[i]);}
        const low=total??min(board[head]),high=total??max(board[head]);
        if(lo>high||hi<low)return null;
        if(head!==undefined){
          const next=board[head]&((1<<Math.min(hi,9))-(1<<(lo-1)));
          if(!next)return null;
          if(next!==board[head]){board[head]=next;changed=true;}
        }
        for(const i of cells){
          const v=board[i],from=Math.max(1,low-hi+max(v)),to=Math.min(9,high-lo+min(v));
          const next=v&((1<<to)-(1<<(from-1)));
          if(!next)return null;
          if(next!==v){board[i]=next;changed=true;}
        }
      }
    }while(changed);
    let cell=-1,width=10;
    for(let i=0;i<81;i++){
      const n=digits[board[i]].length;
      if(n>1&&(cell===-1||n*(degree[cell]+1)<width*(degree[i]+1))){cell=i;width=n;}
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
  const targets=Array.from(initial.keys()).filter(i=>!state.values[i]&&
    (onlyFocus?i===focus:!single(initial[i])));
  targets.sort((a,b)=>Number(b===focus)-Number(a===focus)||
    digits[initial[a]].length-digits[initial[b]].length);
  for(const cell of targets){
    const alternative=initial.slice();
    alternative[cell]&=~first[cell];
    const beforeSearch=nodes;
    const other=solve(alternative);
    if(other===LIMIT)return {status:'search_limit',level:5,step:null};
    if(other)continue;
    const before=state.candidates[cell],d=min(first[cell]);
    return {status:'step',level:5,step:{cell,level:5,method:'variant_contradiction',
      before,remaining:[d],removed:before.filter(x=>x!==d),placement:true,
      sources:[],adventure:true,reason:before.length===1
        ?'根据已验证的排除与行列宫限制，此格仅余一个候选。'
        :'假设此格不填 '+d+'，其余候选为 '+before.filter(x=>x!==d).join('、')+
          '。结合行列宫及变体约束，'+(nodes-beforeSearch===1?'直接推得矛盾。':
          '检查 '+(nodes-beforeSearch)+' 个搜索节点后，所有分支均产生矛盾。')}};
  }
  return {status:onlyFocus?'focus_unproved':'stalled',level:5,step:null};
}
