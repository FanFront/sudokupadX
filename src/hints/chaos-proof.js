import {planMark} from './chaos-marks.js';
// Build from the three printed clue families. The certified partition and
// answer grid are deliberately absent from the inputs to this search.
const all=Array.from({length:81},(_,i)=>i);
const near=all.map(i=>[i-9,i+9,i%9?i-1:-1,i%9<8?i+1:-1].filter(j=>j>=0&&j<81));
function tagShape(cells){
  let m0=0,m1=0,m2=0;
  for(const i of cells){
    if(i<32)m0|=1<<i;
    else if(i<64)m1|=1<<(i-32);
    else m2|=1<<(i-64);
  }
  cells.m0=m0;cells.m1=m1;cells.m2=m2;
  return cells;
}
function hasCell(box,i){
  return i<32?Boolean(box.m0&(1<<i)):i<64?Boolean(box.m1&(1<<(i-32))):Boolean(box.m2&(1<<(i-64)));
}
const lines=all.slice(0,9).flatMap(k=>[tagShape(all.slice(k*9,k*9+9)),tagShape(all.filter(i=>i%9===k))]);
const bit=d=>1<<(d-1);
const digits=Array.from({length:512},(_,m)=>[1,2,3,4,5,6,7,8,9].filter(d=>m&bit(d)));
const only=m=>m>0&&!(m&(m-1));
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(1+i%9);
const list=a=>a.map(name).join('、');

function connections(rules,cross){
  const together=all.map(i=>[i]),apart=all.map(()=>[]);
  for(const {type,cells} of rules){
    if(type!==cross){
      const block=[...new Set(cells.flatMap(i=>together[i]))];
      for(const i of block)together[i]=block;
    }else for(let k=1;k<cells.length;k++){
      const a=cells[k-1],b=cells[k];
      apart[a].push(b);apart[b].push(a);
    }
  }
  return {together,apart};
}

// Frontier enumeration, with earlier choices excluded to avoid duplicates.
// Reject islands left over with a size that is not a multiple of nine.
function shapes({together,apart},anchor){
  const state=new Uint8Array(81),path=[],result=[];
  const visited=new Uint32Array(81),queue=new Uint8Array(81);
  let stamp=0;
  function divides(){
    stamp++;
    for(const start of all){
      if(state[start]===1||visited[start]===stamp)continue;
      visited[start]=stamp;queue[0]=start;
      let n=1;
      for(let j=0;j<n;j++)for(const i of near[queue[j]]){
        if(visited[i]!==stamp&&state[i]!==1){visited[i]=stamp;queue[n++]=i;}
      }
      if(n%9)return false;
    }
    return true;
  }
  function grow(front){
    if(path.length===9){
      if(path.every(i=>together[i].every(j=>state[j]===1))&&(anchor!=null||divides()))
        result.push(tagShape(path.slice().sort((a,b)=>a-b)));
      return;
    }
    for(let j=0;j<front.length;j++){
      const i=front[j];
      if(together[i].every(x=>state[x]!==2)&&!apart[i].some(x=>state[x]===1)){
        state[i]=1;path.push(i);
        const next=front.slice(j+1);
        for(const x of near[i])if(!state[x]&&!next.includes(x))next.push(x);
        grow(next);
        path.pop();
      }
      state[i]=2;
    }
    for(const i of front)state[i]=0;
  }
  if(anchor!=null)grow([anchor]);
  else for(const i of all){grow([i]);state[i]=2;}
  return result;
}

function indexShapes(boxes){
  const index=all.map(()=>[]);
  for(const b of boxes)for(const i of b)index[i].push(b);
  return index;
}
function intersect(options){
  let m0=options[0].m0,m1=options[0].m1,m2=options[0].m2;
  for(let k=1;k<options.length;k++){
    m0&=options[k].m0;m1&=options[k].m1;m2&=options[k].m2;
  }
  return options[0].filter(i=>i<32?(m0&(1<<i)):i<64?(m1&(1<<(i-32))):(m2&(1<<(i-64))));
}
function disjoint(a,b){return !(a.m0&b.m0)&&!(a.m1&b.m1)&&!(a.m2&b.m2);}
function prune(boxes,board){
  const used=all.map(()=>0);
  for(const line of lines){
    let mask=0;
    for(const i of line)if(only(board[i]))mask|=board[i];
    for(const i of line)used[i]|=mask;
  }
  const examples=[];
  function ruledOut(box,reason){
    for(const i of box)if(!examples[i])examples[i]={box,reason};
    return false;
  }
  boxes=boxes.filter(b=>{
    let fixed=0,possible=0;
    for(const i of b){
      const v=board[i];
      if(only(v)){
        if(fixed&v){
          const j=b.find(x=>x!==i&&board[x]===v);
          return ruledOut(b,name(j)+' 和 '+name(i)+' 都是 '+digits[v][0]+'，同宫就会重复');
        }
        fixed|=v;
      }else possible|=v&~used[i];
    }
    return (fixed|possible)===511||ruledOut(b,'行列排除后，宫内没有位置填 '+digits[511&~(fixed|possible)][0]);
  });
  // Every cell outside a proposed region still needs a disjoint home.
  for(;;){
    const byCell=indexShapes(boxes);
    if(byCell.some(g=>!g.length))return null;
    const before=boxes.length;
    for(const anchor of all.slice().sort((a,b)=>byCell[a].length-byCell[b].length)){
      const options=byCell[anchor];
      if(options.length>40)break;
      let t0=0,t1=0,t2=0;
      for(const b of options){t0|=b.m0;t1|=b.m1;t2|=b.m2;}
      boxes=boxes.filter(b=>!((b.m0&t0)||(b.m1&t1)||(b.m2&t2))||options.includes(b)||options.some(x=>disjoint(b,x))||
        ruledOut(b,'它会占用 '+name(anchor)+' 所有可行宫形都需要的空间'));
    }
    if(boxes.length===before)return {boxes,byCell,examples};
  }
}

function relations(rules){
  const pairs=[],sums=[];
  for(const {type,cells} of rules){
    if(type==='zipline'){
      const mid=cells.length>>1;
      for(let k=0;k<mid;k++)sums.push([cells[k],cells.at(-1-k),cells[mid]]);
      continue;
    }
    const table=new Uint16Array(512);
    for(let m=1;m<512;m++)for(const a of digits[m])for(const b of digits[511])
      if(type==='whisper'?Math.abs(a-b)>=5:a===2*b||b===2*a)table[m]|=bit(b);
    for(let k=1;k<cells.length;k++)pairs.push([cells[k-1],cells[k],table]);
  }
  return {pairs,sums};
}

// A nine-cell region needs a bijection with 1..9. The used-digit mask
// determines the depth, so at most 512 suffixes need to be checked.
// Only successful transitions from reachable prefixes contribute support.
function matching(board,box){
  const memo=new Int8Array(512),support=board.slice();
  for(const i of box)support[i]=0;
  function walk(k,used){
    if(k===9)return true;
    if(memo[used])return memo[used]===1;
    const i=box[k];
    let ok=false;
    for(let m=board[i]&~used;m;m&=m-1){
      const b=m&-m;
      if(!walk(k+1,used|b))continue;
      support[i]|=b;
      ok=true;
    }
    memo[used]=ok?1:-1;
    return ok;
  }
  if(!walk(0,0))return null;
  return support;
}

// The cells of the line outside the region use exactly the same digits
// as the cells of the region outside that line. Transfer restrictions in
// both directions, then recheck the remaining slots for distinct digits.
function supported(board,box,trace){
  let support=matching(board,box);
  trace?.(board,support,box);
  if(!support)return null;
  const overlaps=lines.filter(line=>!disjoint(line,box)).map(line=>({
    line,off:box.filter(i=>!line.includes(i)),outside:line.filter(i=>!box.includes(i))
  }));
  const mask=cells=>cells.reduce((m,i)=>m|support[i],0);
  // Capping passes can leave extra candidates, never remove a supported one.
  for(let pass=0;pass<3;pass++){
    const before=support.slice();
    for(const {line,off,outside} of overlaps){
      const a=mask(off),b=mask(outside);
      const prior=trace&&support.slice();
      for(const i of outside)support[i]&=a;
      for(const i of off)support[i]&=b;
      trace?.(prior,support,outside,off);
      trace?.(prior,support,off,outside);
      const prev=support;
      support=matching(support,line);
      trace?.(prev,support,line);
      if(!support)return null;
    }
    const prev=support;
    support=matching(support,box);
    trace?.(prev,support,box);
    if(!support)return null;
    if(all.every(i=>before[i]===support[i]))break;
  }
  return support;
}

// Recover a small, checkable explanation for a matching result. If a set
// of k cells has only k digits, those digits are locked there. A smaller
// union proves that this shape cannot accommodate the house at all.
function witness(board,house,target,removed){
  const other=house.filter(i=>i!==target);
  let best;
  for(let mask=1;mask<(1<<other.length);mask++){
    const group=other.filter((_,k)=>mask&(1<<k));
    if(best&&group.length>=best.group.length)continue;
    const union=group.reduce((m,i)=>m|board[i],0);
    if(target==null?digits[union].length<group.length:
      digits[union].length===group.length&&(union&removed)===removed)best={group,union};
  }
  return best;
}

// Replay just the deductions that feed the selected cell or the failed
// matching. Nothing here writes back to the engine or the player's ink.
function shapeWalk(board,box,anchor,target,number,conclusion){
  const history=[];
  const result=supported(board,box,(before,after,house,other)=>{
    if(!after){
      const {group,union}=witness(before,house);
      history.push({kind:'conflict',cells:group,
        text:list(group)+' 共 '+group.length+' 格，却只有 '+digits[union].length+' 种可用数字，无法放齐。'});
      return;
    }
    for(const i of house){
      if(before[i]===after[i])continue;
      const removed=before[i]&~after[i];
      const w=other?null:witness(before,house,i,removed);
      const sources=other||w.group;
      const rule=other?'宫与行列去掉交集后，两边要用相同的数字。'+list(other)+' 都没有 '+digits[removed].join('、'):
        list(sources)+' 这 '+sources.length+' 格占用 '+digits[w.union].join('、');
      history.push({kind:'deduction',cells:[i,...sources],before:before[i],after:after[i],
        text:rule+'，所以 '+name(i)+' 只剩 '+digits[after[i]].join('、')+'。'});
    }
  });
  const needed=new Set([target]);
  const steps=history.reverse().filter(e=>{
    if(e.kind!=='conflict'&&!needed.has(e.cells[0]))return false;
    for(const i of e.cells)needed.add(i);
    return true;
  }).reverse();
  const label='宫形 '+number;
  steps.unshift({kind:'assume',cells:[anchor],text:'查看 '+name(anchor)+' 的第 '+number+' 种宫形。虚线内九格要恰好放齐 1 至 9。'});
  return {matching:true,region:box,label,steps,conclusion:(result?'这种形状下 '+name(target)+' 可取 '+digits[result[target]].join('、')+'。':
    '这种形状不可行。')+conclusion};
}

function matchShapes(board,index,progress){
  const memo=new Map(),bad=new Set();
  for(const i of all.slice().sort((a,b)=>index[a].length-index[b].length)){
    const options=index[i];
    if(options.length>200)break;
    const union=new Uint16Array(81);
    for(const box of options){
      if(!memo.has(box))memo.set(box,supported(board,box));
      const support=memo.get(box);
      if(!support){bad.add(box);continue;}
      for(const j of all)union[j]|=support[j];
    }
    if(!union[i])return {conflict:true};
    for(const j of all){
      if(union[j]===board[j])continue;
      const before=digits[board[j]],remaining=digits[union[j]];
      const removed=before.filter(d=>!remaining.includes(d));
      const {center=[],corner=[]}=progress.cells[j],notes=[...center,...corner];
      if(remaining.length>1&&notes.length&&!notes.some(d=>removed.includes(+d)))continue;
      const viable=options.filter(b=>!bad.has(b));
      const common=intersect(viable);
      const conclusion='合并所有可行宫形，'+name(j)+' 只剩 '+remaining.join('、')+'。';
      const walks=options.map((box,k)=>shapeWalk(board,box,i,j,k+1,conclusion));
      const reason=name(i)+' 所在宫有 '+options.length+' 种待查形状。宫和行列都要放齐 1 至 9，去掉交集后，两边用的数字必须相同。'+
        conclusion+'点「看推导」可逐个核对。';
      return {step:{method:'chaos_shape',level:4,adventure:true,cell:j,removed,before,remaining,
        sources:common,reason,walks}};
    }
  }
  return {bad};
}

// A single proposed shape, followed only by deterministic propagation.
function trial({pairs,sums},groups,board){
  const houses=[...lines,...groups];
  let clash;
  const last=new Map(),history=[];
  function record(m,i,after,sources,rule){
    if(m[i]===after)return;
    const cells=[i,...sources.filter(j=>j!==i)];
    const event={kind:'deduction',cells,before:m[i],after,
      text:rule+'，'+name(i)+' 从 '+digits[m[i]].join('、')+' 缩到 '+digits[after].join('、')+'。'};
    history.push({event,parents:cells.map(j=>last.get(j)).filter(Boolean)});
    last.set(i,history.at(-1));
    m[i]=after;
  }
  function fail(text,cells){
    // Trace only the changes needed by this contradiction, in forward order.
    const used=new Set();
    function trace(change){
      if(!change||used.has(change))return;
      used.add(change);
      change.parents.forEach(trace);
    }
    cells.forEach(i=>trace(last.get(i)));
    clash={text,cells,steps:history.filter(change=>used.has(change)).map(change=>change.event)};
    return false;
  }
  function propagate(m){
    let changed;
    do{
      changed=false;
      for(const house of houses){
        let fixed=0,seen=0,twice=0;
        for(const i of house){
          const v=m[i];
          if(!v)return fail(name(i)+' 已无可填数字',[i]);
          if(only(v)){
            if(fixed&v){
              const other=house.find(j=>m[j]===v&&j!==i);
              return fail(name(other)+' 与 '+name(i)+' 同组重复 '+digits[v][0],[other,i]);
            }
            fixed|=v;
          }
          twice|=seen&v;seen|=v;
        }
        if(house.length===9&&seen!==511){
          const k=houses.indexOf(house);
          const label=k<18?'第 '+(1+Math.floor(k/2))+(k%2?' 列':' 行'):
            k===houses.length-1?'这个九格组':name(house[0])+' 所在宫';
          return fail(label+'无处填 '+digits[511&~seen][0],house);
        }
        for(const i of house){
          const v=m[i];
          if(only(v))continue;
          const one=house.length===9?v&~twice:0;
          const next=one||v&~fixed;
          if(!next)return fail(name(i)+' 已无可填数字',[i,...house.filter(j=>only(m[j])&&(v&m[j]))]);
          if(one&&(one&(one-1)))return fail(digits[one].join('、')+' 都只能填在 '+name(i),[i,...house.filter(j=>j!==i)]);
          if(next!==v){
            const sources=one?house:house.filter(j=>only(m[j])&&(m[j]&v));
            const k=houses.indexOf(house);
            const label=k<18?'第 '+(1+Math.floor(k/2))+(k%2?' 列':' 行'):
              k===houses.length-1?'试拼的宫':name(house[0])+' 所在同宫组';
            record(m,i,next,sources,label+(one?'只有这里能放 '+digits[next][0]:'已有 '+digits[v&~next].join('、')));
            changed=true;
          }
        }
      }
      for(const [a,b,t] of pairs){
        const x=m[a]&t[m[b]],y=m[b]&t[m[a]];
        if(!x||!y)return fail(name(a)+' 和 '+name(b)+' 没有可行配对',[a,b]);
        if(x!==m[a]||y!==m[b]){
          const rule=t[1]===bit(2)?'黑点两端必须互为两倍':'低语两端必须相差至少 5';
          record(m,a,x,[b],rule);record(m,b,y,[a],rule);changed=true;
        }
      }
      for(const [a,b,c] of sums){
        let x=0,y=0,z=0;
        for(const d of digits[m[a]]){
          const other=(m[c]>>d)&m[b]&~bit(d);
          if(other){x|=bit(d);y|=other;z|=other<<d;}
        }
        if(!x)return fail(name(a)+' 与 '+name(b)+' 的和无法填入 '+name(c),[a,b,c]);
        if(x!==m[a]||y!==m[b]||z!==m[c]){
          const rule='拉链要求 '+name(a)+' 与 '+name(b)+' 的和等于 '+name(c);
          record(m,a,x,[b,c],rule);record(m,b,y,[a,c],rule);record(m,c,z,[a,b],rule);
          changed=true;
        }
      }
    }while(changed);
    return true;
  }
  propagate(board.slice());
  return clash;
}

const baseChaosCache=new Map();

function baseChaosFor(rules){
  const key=rules.map(r=>r.type+':'+r.cells.join(',')).join('|');
  let cached=baseChaosCache.get(key);
  if(!cached){
    const crossBlocked=Boolean(
      shapes(connections(rules,'kropki'),63).length||shapes(connections(rules,'zipline'),70).length
    );
    cached=crossBlocked
      ?{crossBlocked:true,baseBoxes:[],rel:null}
      :{crossBlocked:false,baseBoxes:shapes(connections(rules,'whisper')),rel:relations(rules)};
    if(baseChaosCache.size>=8){
      baseChaosCache.delete(baseChaosCache.keys().next().value);
    }
    baseChaosCache.set(key,cached);
  }
  return cached;
}

// Work only with this position. A new digit, color or border can change
// the cheapest next inference. No partition or future digit is pre-solved.
export function nextChaosMark(clues,progress,state,focus,tier,stalled){
  const rules=clues.filter(r=>['whisper','kropki','zipline'].includes(r.type));
  const {marks}=clues.find(r=>r.type==='chaos');
  if(rules.length!==16||marks.issues.length)return;
  const cached=baseChaosFor(rules);
  if(cached.crossBlocked)return;
  const board=Uint16Array.from(state.values,(v,i)=>v?bit(v):
    (state.candidates[i]||[]).reduce((mask,d)=>mask|bit(d),0));
  const rel=cached.rel;
  const walls=marks.walls,joins=marks.joins;
  let boxes=(walls.length||joins.length)
    ?cached.baseBoxes.filter(b=>{
      for(let k=0;k<walls.length;k++)if(hasCell(b,walls[k].i)&&hasCell(b,walls[k].j))return false;
      for(let k=0;k<joins.length;k++)if(hasCell(b,joins[k].i)!==hasCell(b,joins[k].j))return false;
      return true;
    })
    :cached.baseBoxes;
  const invalid=()=>({status:'variant_conflict',step:null});
  const excluded=[];
  let matched=false;
  for(let round=0;round<12;round++){
    const result=prune(boxes,board);
    if(!result)return invalid();
    boxes=result.boxes;
    const index=result.byCell;
    const groups=index.map(intersect).filter((g,i)=>g.length>1&&g[0]===i);
    const priority=g=>100*Number(g.includes(focus))+g.length;
    for(const group of groups.slice().sort((a,b)=>priority(b)-priority(a))){
      const i=group[0],options=index[i];
      const mark=planMark(group,marks,progress);
      if(!mark)continue;

      const rejected=result.examples[i];
      const filled=group.filter(j=>state.values[j]).map(j=>name(j)+'='+state.values[j]);
      const used=marks.joins.some(e=>group.includes(e.i))?'保留相邻同色格，':'';
      const boundary=marks.walls.some(e=>group.includes(e.i)||group.includes(e.j))?'不跨已画边线，':'';
      const premise=used+boundary+(filled.length?'同宫不能再用 '+filled.join('、')+' 中的数字。':'按行列与线索筛选。');
      const explanation=group.includes(73)&&group.length===9?
        'R9C2 向上被低语隔开，向左绕行又会撞上与 R8C2 同宫的黑点。只能经过 R9C3 接上拉链和两端的黑点，合计九格。':
        options.length===1?'从 '+name(i)+' 出发，按当前数字和标记向上下左右扩展，只剩这一种连通九格。':
        '从 '+name(i)+' 出发，保留的 '+options.length+' 种九格形状都包含这 '+group.length+' 格。还差 '+(9-group.length)+' 格，先不封宫。';
      const evidence=excluded.length?excluded[0].assumption+'，'+excluded[0].text+'。'+
        (excluded.length>1?'共排除 '+excluded.length+' 种试拼，可逐一查看推导。':''):
        matched?'排除无法放齐 1 至 9 或与行列冲突的宫形后，检查剩下宫形共有的格子。':(rejected?premise+'例如试选 '+list(rejected.box)+'，'+rejected.reason+'。':
        '若黑点跨宫，R8C1 最多连出两格。若拉链跨宫，R8C8 最多连出三格。只有低语跨宫，黑点和拉链不能拆开。');
      return {status:'region',step:null,group,mark,explanation,evidence,
        trials:excluded,level:excluded.length?5:matched?4:3};
    }
    if(!stalled||tier<4)return;
    const match=matchShapes(board,index,progress);
    if(match.conflict)return invalid();
    if(match.step&&!progress.regionOnly&&!excluded.length)
      return {status:'step',level:4,step:match.step};
    if(match.bad?.size){
      boxes=boxes.filter(b=>!match.bad.has(b));
      matched=true;
      continue;
    }
    if(tier<5)return;
    // Test a few small shape families only once ordinary digit hints dry up.
    let removed=false;
    for(const g of groups.sort((a,b)=>index[a[0]].length-index[b[0]].length)){
      const options=index[g[0]];
      if(options.length<2||options.length>12)continue;
      const bad=[];
      for(const b of options){
        const conflict=trial(rel,[...groups,b],board);
        if(!conflict)continue;
        const extra=b.filter(i=>!g.includes(i));
        excluded.push({...conflict,extra,anchor:g[0],
          assumption:'若把 '+list(extra)+' 加入 '+name(g[0])+' 所在宫'});
        bad.push(b);
      }
      if(bad.length){
        boxes=boxes.filter(b=>!bad.includes(b));removed=true;break;
      }
    }
    if(!removed)break;
  }
}
