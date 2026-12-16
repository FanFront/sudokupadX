// Build from the three printed clue families. The certified partition and
// answer grid are deliberately absent from the inputs to this search.
const all=Array.from({length:81},(_,i)=>i);
const near=all.map(i=>[i-9,i+9,i%9?i-1:-1,i%9<8?i+1:-1].filter(j=>j>=0&&j<81));
const lines=all.slice(0,9).flatMap(k=>[all.slice(k*9,k*9+9),all.filter(i=>i%9===k)]);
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
        result.push(path.slice().sort((a,b)=>a-b));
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
  return options[0].filter(i=>options.every(b=>b.includes(i)));
}
function disjoint(a,b){return !a.some(i=>b.includes(i));}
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
    if(byCell.some(g=>!g.length))throw Error('分宫条件互相冲突');
    const before=boxes.length;
    for(const anchor of all.slice().sort((a,b)=>byCell[a].length-byCell[b].length)){
      const options=byCell[anchor];
      if(options.length>40)break;
      const touch=new Uint8Array(81);
      for(const b of options)for(const i of b)touch[i]=1;
      boxes=boxes.filter(b=>!b.some(i=>touch[i])||options.includes(b)||options.some(x=>disjoint(b,x))||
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

// Search a relaxation: a partial group forbids repetition but does not
// require all nine digits. No guessed complete partition enters this model.
function numeric({pairs,sums},groups){
  const houses=[...lines,...groups],degree=new Uint8Array(81);
  for(const [a,b] of pairs){degree[a]++;degree[b]++;}
  for(const triple of sums)for(const i of triple)degree[i]++;
  let clash='',branches=0,failures=0,trail=[],example='';
  function reset(){
    clash='';branches=0;failures=0;trail=[];example='';
  }
  function fail(text){
    failures++;
    if(!clash){clash=text;example=example||trail.join('，');}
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
          if(!v)return fail(name(i)+' 已无可填数字');
          if(only(v)){
            if(fixed&v){
              const other=house.find(j=>m[j]===v&&j!==i);
              return fail(name(other)+' 与 '+name(i)+' 同组重复 '+digits[v][0]);
            }
            fixed|=v;
          }
          twice|=seen&v;seen|=v;
        }
        if(house.length===9&&seen!==511){
          const k=houses.indexOf(house);
          const label=k<18?'第 '+(1+Math.floor(k/2))+(k%2?' 列':' 行'):
            k===houses.length-1?'这个九格组':name(house[0])+' 所在宫';
          if(!clash&&!trail.length)example='该组各格剩余候选为 '+house.map(i=>name(i)+'〔'+digits[m[i]].join('')+'〕').join('、');
          return fail(label+'无处填 '+digits[511&~seen][0]);
        }
        for(const i of house){
          const v=m[i];
          if(only(v))continue;
          const one=house.length===9?v&~twice:0;
          const next=one||v&~fixed;
          if(!next)return fail(name(i)+' 已无可填数字');
          if(one&&(one&(one-1)))return fail(digits[one].join('、')+' 都只能填在 '+name(i));
          if(next!==v){m[i]=next;changed=true;}
        }
      }
      for(const [a,b,t] of pairs){
        const x=m[a]&t[m[b]],y=m[b]&t[m[a]];
        if(!x||!y)return fail(name(a)+' 和 '+name(b)+' 没有可行配对');
        if(x!==m[a]||y!==m[b]){m[a]=x;m[b]=y;changed=true;}
      }
      for(const [a,b,c] of sums){
        let x=0,y=0,z=0;
        for(const d of digits[m[a]]){
          const other=(m[c]>>d)&m[b]&~bit(d);
          if(other){x|=bit(d);y|=other;z|=other<<d;}
        }
        if(!x)return fail(name(a)+' 与 '+name(b)+' 的和无法填入 '+name(c));
        if(x!==m[a]||y!==m[b]||z!==m[c]){m[a]=x;m[b]=y;m[c]=z;changed=true;}
      }
    }while(changed);
    return true;
  }
  let nodes=0;
  function solve(m){
    if(++nodes>250000)throw Error('分宫推理达到搜索上限');
    if(!propagate(m))return null;
    let best=-1,cost=100;
    for(let i=0;i<81;i++)if(!only(m[i])){
      const score=digits[m[i]].length/(degree[i]+1);
      if(score<cost){best=i;cost=score;}
    }
    if(best<0)return m;
    branches++;
    for(const d of digits[m[best]]){
      const next=m.slice();next[best]=bit(d);
      if(!clash)trail.push(name(best)+' 取 '+d);
      const solved=solve(next);
      trail.pop();
      if(solved)return solved;
    }
    return null;
  }
  return {solve,reset,detail(){
    if(!branches)return example?example+'，所以'+clash+'。':'直接排除就会出现矛盾。';
    return example?'共检查 '+failures+' 条失败路径。举例，'+example+'，导致'+clash+'。':'直接排除就会出现矛盾。';
  },explanation(){
    return branches?'所有分支都矛盾。其中一条推到 '+clash:clash;
  }};
}

// One valid completion is only a witness. For each potentially forced
// digit, forbid it and exhaust the alternatives before using it as evidence.
function forcedDigits(rel,groups,board){
  const model=numeric(rel,groups);
  const first=model.solve(board.slice()),optional=new Set(),forced=[];
  if(!first)throw Error('已知线索没有可行填法');
  for(const i of all){
    if(only(board[i])||optional.has(i))continue;
    const trial=board.slice();trial[i]&=~first[i];
    model.reset();
    const other=model.solve(trial);
    if(other){
      for(const j of all)if(other[j]!==first[j])optional.add(j);
    }else{
      forced.push({i,why:model.explanation()});
      board[i]=first[i];
    }
  }
  return forced;
}

export function deriveChaos(clues){
  const rules=clues.filter(r=>['whisper','kropki','zipline'].includes(r.type));
  if(rules.length!==16)throw Error('跨宫线索不完整');
  const frames=[],complete=[];
  function add(title,text,focus,accent=[],detail=''){
    frames.push({title,text,focus,accent,detail,groups:complete.slice()});
  }
  if(shapes(connections(rules,'kropki'),63).length||shapes(connections(rules,'zipline'),70).length)
    throw Error('仍有其他跨宫方式');
  add('假设黑点跨宫','从 R8C1 出发。上、右都是黑点，只剩下方 R9C1。再向右会碰到 R9C2，它和 R8C2 在同一条低语线上。',[63,72],[54,64,73],
    '若黑点跨宫，低语就必须同宫。走进 R9C2 会把已被黑点隔开的 R8C2 拉回来。最多只有两格，凑不够九格。');
  add('假设拉链跨宫','R8C8 上下都是拉链邻格，不能走。左边 R8C7 和上方 R7C8 在同一条低语线上，也不能走。',[70,71,80],[61,79,69,62],
    '向右只能到 R8C9、R9C9。再向上是同一低语线的 R7C9，向左又遇到被隔开的 R9C8。最多三格，也不够。');
  const links=connections(rules,'whisper');
  add('只剩低语跨宫','只有一类线索跨宫。黑点和拉链都排除后，绿色低语每一步都要换宫。黑点或拉链相连的格子要整组保留。',
    links.together[46],rules.filter(r=>r.type==='whisper').flatMap(r=>r.cells),
    '以蓝色七格为例。拉链的五格不能拆，两端又各用黑点接出一格。一个宫还剩两个位置。');
  let boxes=shapes(links);
  const board=new Uint16Array(81).fill(511),rel=relations(rules);
  const seen=new Set();
  for(let round=0;round<32;round++){
    const result=prune(boxes,board);
    boxes=result.boxes;
    const index=result.byCell;
    const groups=index.map(intersect).filter((g,i)=>g.length>1&&g[0]===i);
    for(const group of groups.slice().sort((a,b)=>b.length-a.length)){
      const id=group.join(',');
      if(seen.has(id)||group.length<5)continue;
      seen.add(id);
      const i=group[0],options=index[i];
      const extra=[...new Set(options.flat())].filter(j=>!group.includes(j));
      const fixed=group.filter(j=>only(board[j]));
      if(group.length===9)complete.push(group);
      if(!round&&group.includes(73)){
        add('锁定左下九格','低语两端异宫，R9C2 不能向上扩宫。向左绕行会经过与 R8C2 同宫的 R8C1。要连出九格，必须向右经 R9C3 接上蓝色七格。',group,[64,63],
          'R9C2、R9C3 加上拉链和两个黑点共九格。沿蓝色外缘封宫，后面的宫都不能再占用这些格子。');
        continue;
      }
      const text=group.length===9?
        name(i)+' 只剩这一种连通九格。锁定蓝色边界，其他宫不能再占用这些位置。':
        '从 '+name(i)+' 出发，还有 '+options.length+' 种九格形状。蓝色 '+group.length+' 格每种都出现，余下 '+(9-group.length)+' 格只能从橙色范围选。';
      const hint=(!round&&group.includes(72))?'R9C1 被刚确定的宫堵住右侧，往上要带走黑点串。沿第一列延伸才有足够空间。':
        (!round&&group.includes(16))?'右上角的黑点向左被低语隔开，往上只剩最右角一格。要连出九格，只能向下接上整条拉链。':
        '同一条黑点串或拉链不能拆，低语相邻格不能同宫。剩余孤岛的格数必须是 9 的倍数。';
      const rejected=result.examples[i];
      const contrast=rejected?' 例如，试选九格 '+list(rejected.box)+'，'+rejected.reason+'。':'';
      const numbers=fixed.length?' 目前可确认 '+fixed.map(j=>name(j)+'='+digits[board[j]][0]).join('、')+'。':'';
      add(group.length===9?'第 '+complete.length+' 宫成形':'找必同宫的格子',text,group,extra,
        hint+contrast+numbers+(extra.length&&options.length<=6?' 可补的组合为 '+options.map(b=>list(b.filter(x=>!group.includes(x)))).join(' 或 ')+'。':''));
    }
    if(boxes.length===9){
      if(complete.length!==9||new Set(complete.flat()).size!==81)break;
      add('九宫全部确定','九个宫各有九格，连通且不重叠。沿绿色线检查，每走一步都换宫。接下来按蓝色宫界推数字。',[]);
      return {groups:complete,frames};
    }
    const forced=forcedDigits(rel,groups,board);
    if(forced.length){
      const sample=forced.find(x=>!x.why.includes('所有分支'))||forced[0];
      add('用数字筛选宫形','只用行、列、线索和已证实的同宫关系，又有 '+forced.length+' 格的数字确定。含重复数或缺少某个数字落点的宫形可以排除。',
        forced.map(x=>x.i),[],'举例，若 '+name(sample.i)+' 不填 '+digits[board[sample.i]][0]+'，'+sample.why+
          '。这里只用反证所得的数字检查宫形，不会写入棋盘。');
      continue;
    }
    // Test the smallest family first. Discard a shape only if even the
    // relaxed numeric problem with that one additional house has no solution.
    let removed=false;
    for(const g of groups.sort((a,b)=>index[a[0]].length-index[b[0]].length)){
      const options=index[g[0]];
      if(options.length<2||options.length>40)continue;
      const bad=[];
      for(const b of options){
        const test=numeric(rel,[...groups,b]);
        if(test.solve(board.slice()))continue;
        const extra=b.filter(i=>!g.includes(i));
        add('排除一种拼法','试把橙色 '+list(extra)+' 与蓝色部分拼成一宫。'+test.explanation()+'。排除这个组合。',
          g,extra,test.detail()+' 排除的是整个组合，橙色格仍可能单独加入。');
        bad.push(b);
      }
      if(bad.length){
        boxes=boxes.filter(b=>!bad.includes(b));removed=true;break;
      }
    }
    if(!removed)break;
  }
  throw Error('尚未推出完整分宫');
}
