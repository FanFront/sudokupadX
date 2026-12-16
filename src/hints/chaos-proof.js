import {planMark} from './chaos-marks.js';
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
    if(byCell.some(g=>!g.length))return null;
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
  let clash='',branches=0,failures=0,example='';
  const trail=[];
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
  return {solve,detail(){
    if(!branches)return example?example+'，所以'+clash+'。':'直接排除就会出现矛盾。';
    return example?'共检查 '+failures+' 条失败路径。举例，'+example+'，导致'+clash+'。':'直接排除就会出现矛盾。';
  },explanation(){
    return branches?'所有分支都矛盾。其中一条推到 '+clash:clash;
  }};
}

// Work only with this position. A new digit, color or border can change
// the cheapest next inference. No partition or future digit is pre-solved.
export function nextChaosMark(clues,progress,state,focus,tier,stalled){
  const rules=clues.filter(r=>['whisper','kropki','zipline'].includes(r.type));
  const {marks}=clues.find(r=>r.type==='chaos');
  if(rules.length!==16||marks.issues.length)return;
  if(shapes(connections(rules,'kropki'),63).length||shapes(connections(rules,'zipline'),70).length)return;
  const links=connections(rules,'whisper');
  for(const {i,j} of marks.walls){links.apart[i].push(j);links.apart[j].push(i);}
  for(const {i,j} of marks.joins){
    if(links.together[i]===links.together[j])continue;
    const group=[...new Set([...links.together[i],...links.together[j]])];
    for(const k of group)links.together[k]=group;
  }
  const board=Uint16Array.from(state.values,(v,i)=>v?bit(v):
    (state.candidates[i]||[]).reduce((mask,d)=>mask|bit(d),0));
  const rel=relations(rules);
  let boxes=shapes(links);
  const invalid=()=>({status:'variant_conflict',step:null});
  const excluded=[];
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
      const evidence=excluded.at(-1)||(rejected?premise+'例如试选 '+list(rejected.box)+'，'+rejected.reason+'。':
        '若黑点跨宫，R8C1 最多连出两格。若拉链跨宫，R8C8 最多连出三格。只有低语跨宫，黑点和拉链不能拆开。');
      return {status:'region',step:null,group,mark,explanation,evidence,
        level:excluded.length?5:3};
    }
    if(!stalled||tier<5)return;
    // Test a few small shape families only once ordinary digit hints dry up.
    let removed=false;
    for(const g of groups.sort((a,b)=>index[a[0]].length-index[b[0]].length)){
      const options=index[g[0]];
      if(options.length<2||options.length>12)continue;
      const bad=[];
      for(const b of options){
        const test=numeric(rel,[...groups,b]);
        if(test.solve(board.slice()))continue;
        excluded.push('若把 '+list(b.filter(i=>!g.includes(i)))+' 加入 '+name(g[0])+' 所在宫，'+test.explanation()+'。'+test.detail());
        bad.push(b);
      }
      if(bad.length){
        boxes=boxes.filter(b=>!bad.includes(b));removed=true;break;
      }
    }
    if(!removed)break;
  }
}
