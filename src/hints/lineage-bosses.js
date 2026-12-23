import {galaxyHint} from './galaxy-logic.js';
import {ringerHint} from './ringer-logic.js';
import {openingHint,iceSurvivors,ice,iceTurnChecks} from './lineage-openings.js';
import {galaxyLayouts} from './galaxyLayouts.js';
import {blinkFilter} from './blink.js';
import {restrictColumns} from './ice-geometry.js';

const range=n=>Array.from({length:n},(_,i)=>i),all=range(81),nine=range(9);
const bit=d=>1<<(d-1),digits=range(512).map(m=>nine.map(i=>i+1).filter(d=>m&bit(d)));
const one=m=>m&&!(m&(m-1)),row=i=>Math.floor(i/9),col=i=>i%9,box=i=>Math.floor(i/27)*3+Math.floor(i%9/3);
const name=i=>'R'+(row(i)+1)+'C'+(col(i)+1);
const lines=[row,col].flatMap(f=>nine.map(n=>all.filter(i=>f(i)===n)));
const boxes=nine.map(n=>all.filter(i=>box(i)===n)),classic=[...lines,...boxes];

function propagate(plan,m,events){
  const fail=(cells,text)=>{
    events?.push({kind:'conflict',cells,text});
    return false;
  };
  let changed=true;
  const cut=(i,mask,cells,rule)=>{
    const before=m[i],after=before&mask;
    if(before===after)return true;
    changed=true;
    m[i]=after;
    if(events)events.push({kind:after?'deduction':'conflict',cells:[i,...cells.filter(j=>i!==j)],before,after,
      text:rule+'。'+name(i)+(after?' 从 '+digits[before].join('、')+' 缩小到 '+digits[after].join('、'):' 没有候选')+'。'});
    return !!after;
  };
  while(changed){
    changed=false;
    for(const h of plan.houses){
      let seen=0,multi=0,fixed=0;
      for(const i of h){
        const v=m[i];
        if(!v)return fail([i],name(i)+' 已无候选。');
        if(one(v)&&fixed&v){
          const j=h.find(x=>m[x]===v);
          return fail([j,i],name(j)+' 与 '+name(i)+' 不能同时填 '+digits[v][0]+'。');
        }
        if(one(v))fixed|=v;
        multi|=seen&v;seen|=v;
      }
      if(seen!==511)return fail(h,(lines.includes(h)?(h[0]%9===h[1]%9?'第 '+(col(h[0])+1)+' 列':'第 '+(row(h[0])+1)+' 行'):'高亮区域')+' 无处放置 '+digits[511^seen].join('、')+'。');
      for(const i of h){
        const v=m[i],only=v&~multi;
        if(one(v))continue;
        if(only&&!one(only))return fail(h,digits[only].join('、')+' 都只能填入 '+name(i)+'。');
        if((only||v&fixed)&&!cut(i,only||~fixed,h,events?
          (lines.includes(h)?(h[0]%9===h[1]%9?'第 '+(col(i)+1)+' 列':'第 '+(row(i)+1)+' 行'):
            boxes.includes(h)?'第 '+(box(i)+1)+' 宫':plan.group)+' 需要填齐 1～9，'+(only?'只有这里能填 '+digits[only][0]:'排除已有数字'):''))
          return false;
      }
    }
    for(const rule of plan.rules)if(!rule(m,cut))return false;
  }
  return true;
}

const table=digits.map(ds=>ds.reduce((mask,d)=>mask|(d<=4?bit(2*d):0)|(d%2?0:bit(d/2)),0));
function pair(a,b){
  return (m,cut)=>cut(a,table[m[b]],[a,b],'黑点两格数值成倍')&&cut(b,table[m[a]],[a,b],'黑点两格数值成倍');
}

// Reserve the fixed digits first. For two remaining cells one digit
// determines its partner. Longer remainders use only necessary bounds:
// both the individual cells and the pool of distinct digits must fit.
function fitsSum(rest,left,used){
  if(!rest.length)return left===0;
  const [a,b]=rest;
  if(rest.length===1)return digits[a.mask&~used].some(d=>d*a.weight===left);
  if(rest.length===2)return digits[a.mask&~used].some(d=>{
    const other=(left-d*a.weight)/b.weight;
    return Number.isInteger(other)&&other>=1&&other<=9&&other!==d&&(b.mask&~used&bit(other));
  });
  let pool=0,min=0,max=0;
  for(const {mask,weight} of rest){
    const available=mask&~used;
    if(!available)return false;
    pool|=available;
    min+=weight*digits[available][0];
    max+=weight*digits[available].at(-1);
  }
  if(left<min||left>max||digits[pool].length<rest.length)return false;
  // The heaviest crossing takes the smallest digit for the lower bound.
  let low=0,high=0;
  for(const [k,{weight}] of rest.entries()){
    low+=weight*digits[pool][k];
    high+=weight*digits[pool].at(-1-k);
  }
  return left>=low&&left<=high;
}

function segment(path,total){
  const cells=[...new Set(path)],target=total+path.reduce((s,i)=>s+ice[i],0);
  const parts=cells.map(i=>({i,weight:path.filter(j=>j===i).length})).sort((a,b)=>b.weight-a.weight);
  const text='本段数字和为 '+target+(target!==total?'（段和 '+total+' 加回冰柱 '+(target-total)+'）':'')+
    (cells.length<path.length?'，交叉格计两次':'');
  return (m,cut)=>{
    let left=target,used=0;
    const open=[];
    for(const {i,weight} of parts){
      const mask=m[i];
      if(!one(mask))open.push({i,weight,mask});
      else{
        if(used&mask)return cut(i,0,cells,text+'，同宫数字重复');
        used|=mask;
        left-=digits[mask][0]*weight;
      }
    }
    if(!open.length)return left===0||cut(cells[0],0,cells,text+'，已填数字和不符');
    for(const cell of open){
      const rest=open.filter(c=>c!==cell);
      let keep=0;
      for(const d of digits[cell.mask&~used])
        if(fitsSum(rest,left-d*cell.weight,used|bit(d)))keep|=bit(d);
      if(!cut(cell.i,keep,cells,text))return false;
    }
    return true;
  };
}

// Combine rank domains across both turns. Only a shared segment or
// a house containing every possible location may restrict the board.
function sharedFreezerRanks(routes){
  const m=all.map(()=>511);
  while(routes.length){
    for(const k of nine){
      const spots=new Set(routes.flatMap(r=>r.ranks[k]));
      if(spots.size===1)m[spots.values().next().value]&=bit(k+1);
      for(const h of classic)if([...spots].every(i=>h.includes(i)))
        for(const i of h)if(!spots.has(i))m[i]&=~bit(k+1);
    }
    const {segments,total}=routes[0];
    const common=segments.filter(s=>routes.every(route=>route.total===total&&
      route.segments.some(t=>s.length===t.length&&s.every((i,k)=>t[k]===i))));
    if(!propagate({houses:classic,rules:common.map(s=>segment(s,total))},m))return [];
    const next=routes.map(route=>({...route,ranks:restrictColumns(route.ranks,(i,d)=>m[i]&bit(d))}))
      .filter(route=>route.ranks);
    if(next.length===routes.length&&next.every((r,j)=>r.ranks.every((cells,k)=>
      cells.length===routes[j].ranks[k].length)))return next;
    routes=next;
  }
  return [];
}
let freezerRoutes;

function* freezer(){
  freezerRoutes??=sharedFreezerRanks(iceSurvivors());
  for(const {segments,total,ranks} of freezerRoutes){
    const rules=segments.map(s=>segment(s,total));
    const sources=ranks.flat();
    function waypoints(m,cut){
      const groups=restrictColumns(ranks,(i,d)=>m[i]&bit(d));
      if(!groups)return cut(sources[0],0,sources,'路径点无法分占九列');
      for(const [k,cells] of groups.entries()){
        const d=bit(k+1);
        if(cells.length===1){
          if(!cut(cells[0],d,sources,'路径点按经过顺序填 1～9，每列一个'))return false;
        }else for(const h of classic)if(cells.every(i=>h.includes(i)))
          for(const i of h)if(!cells.includes(i)&&!cut(i,~d,cells,'第 '+(k+1)+' 个路径点在高亮格中'))return false;
      }
      return true;
    }
    yield {houses:classic,rules:[waypoints,...rules],sources,traces:segments,
      label:'路径点依次为 '+ranks.map(c=>c.map(name).join('或')).join('、')+'，每段数值和为 '+total};
  }
}

// [arrow tip, direction, tail offset] in the printed 9-column grid.
const hooks=[[0,9,1],[12,9,-1],[5,1,9],[43,-9,-1],[50,1,-9],[48,9,1],[37,-9,1],[30,-1,9],[32,-9,-1],[66,-1,9],[68,-9,1]];
const dots=[[48,57],[49,58],[23,32],[6,7],[7,8],[35,44],[44,53]];
function* copies(path=[12]){
  if(path.length<9){
    const r=nine.find(k=>!path.some(i=>row(i)===k));
    for(const i of lines[r])if(!path.some(j=>col(j)===col(i)||box(j)===box(i)))yield* copies([...path,i]);
    return;
  }
  const at=i=>path.includes(i)?80-i:i;
  const rules=hooks.map(([i,d,t])=>{
    const a=at(i),b=at(i+t),targets=[];
    for(let j=i+d;j>=0&&j<81&&(Math.abs(d)===9||row(i)===row(j));j+=d)targets.push(at(j));
    const scope=[a,b,...targets],label=name(i)+' 的数值决定抓钩距离，落点与尾格数值相同，模仿格读取中心对称格';
    return (m,cut)=>{
      let dist=0,tail=0;
      for(const n of digits[m[a]]){
        const j=targets[n-1];
        if(j==null)continue;
        if(j!==b&&(row(j)===row(b)||col(j)===col(b)||box(j)===box(b)))continue;
        const same=m[j]&m[b]&((a===b||a===j)?bit(n):511);
        if(same){dist|=bit(n);tail|=same;}
      }
      return cut(a,dist,scope,label)&&cut(b,tail,scope,label)&&
        (!one(dist)||cut(targets[digits[dist][0]-1],tail,scope,label));
    };
  });
  yield {priority:hooks.map(([i])=>at(i)),houses:[...classic,path],group:'九个模仿格',rules:[...rules,...dots.map(([i,j])=>pair(at(i),at(j)))],
    sources:path,label:'每行、列、宫各一个模仿格，且九格数字互异。标记位置为 '+path.map(name).join('、')};
}


// A nine-cell line is a permutation. Enumerate which digits form the
// interior/prefix, then test that every cell keeps a possible digit.
function lineRule(cells,total,ends){
  const patterns=[];
  if(!ends)for(let mask=1;mask<=511;mask++){
    const ds=digits[mask],sum=ds.reduce((a,b)=>a+b,0),n=ds.length;
    if(sum===total&&ds.includes(n)){
      patterns.push(nine.map(k=>k===0?bit(n):k<n?mask^bit(n):511^mask));
    }
  }
  if(ends){
    const [a,b]=ends,edge=bit(a)|bit(b);
    for(let mask=0;mask<=511;mask++){
      if(mask&edge)continue;
      const ds=digits[mask],sum=ds.reduce((a,b)=>a+b,0);
      if(total===null?sum>=20:sum!==total)continue;
      for(let l=0;l+ds.length+1<9;l++){
        const r=l+ds.length+1;
        for(const left of [bit(a),bit(b)])patterns.push(nine.map(k=>k===l?left:k===r?edge^left:k>l&&k<r?mask:511^edge^mask));
      }
    }
  }
  const text=ends?'食谱 '+ends.join('、')+' 之间的数字和'+(total===null?'小于 20':'为 '+total):
    '从 '+name(cells[0])+' 数起，首数 X 决定前 X 格的和为 '+total;
  return (m,cut)=>{
    const support=nine.map(()=>0);
    outer:for(const pattern of patterns){
      for(let k=0;k<9;k++)if(!(pattern[k]&m[cells[k]]))continue outer;
      for(let k=0;k<9;k++)support[k]|=pattern[k];
    }
    return cells.every((i,k)=>cut(i,support[k],cells,text));
  };
}
function* bone(p,rules){
  const regions=p.regions.map(h=>h.map(([r,c])=>9*r+c));
  yield {houses:[...lines,...regions],group:'不规则宫',rules:rules.flatMap(r=>r.type==='kropki'?[pair(...r.cells)]:
    r.type==='x_sums'?[lineRule(r.cells,r.sum)]:[]),label:'按题面九块不规则区域核对行列、黑点和石像鬼首数和',sources:[]};
}
// Recipe book order: pizza (twice), cake, doughnut, ice cream,
// sushi, taco, hamburger. null denotes the strict sushi upper bound.
function* grace(p,rules){
  const checks=rules.filter(r=>r.type==='blink').map(r=>{
    const filter=blinkFilter(r);
    return (m,cut)=>{
      const support=filter(m);
      if(!support)return cut(r.cells[0],0,r.cells,'闪现箭头无法指向唯一最近的 '+r.digit);
      return r.cells.every((i,k)=>cut(i,support[k],r.cells,'闪现箭头指向唯一最近的 '+r.digit));
    };
  });
  for(const [index,sum,a,b] of [[12,13,2,7],[6,0,2,7],[16,18,1,3],[0,11,6,8],[0,15,1,7],[11,null,3,7],[4,20,5,8],[3,5,4,9]])
    checks.push(lineRule(lines[index],sum,[a,b]));
  yield {houses:classic,rules:checks,label:'用大地图食谱书的配料检查八个夹心和及闪现指向',sources:[]};
}

const galaxyTotals={36:10,44:10,30:15,59:40,15:13,6:28};
function galaxySum(cells,sum){
  // Repeated digits in a galaxy are legal. Prefix sums only need the
  // total, not the set of digits used by earlier cells.
  return (m,cut)=>{
    let possible=new Set([0]);
    const layers=[];
    for(const i of cells){
      const next=new Set();
      layers.push(possible);
      for(const prefix of possible)for(const d of digits[m[i]])if(prefix+d<=sum)next.add(prefix+d);
      possible=next;
    }
    if(!possible.has(sum))return cut(cells[0],0,cells,'该星系无法凑出 '+sum);
    possible=new Set([sum]);
    for(let k=cells.length-1;k>=0;k--){
      const prev=new Set(),i=cells[k];
      let support=0;
      for(const prefix of layers[k])for(const d of digits[m[i]])if(possible.has(prefix+d)){
        prev.add(prefix);support|=bit(d);
      }
      if(!cut(i,support,cells,'旋转对称星系内各格合计 '+sum+'，每格只计一次'))return false;
      possible=prev;
    }
    return true;
  };
}
function* stars(p,rules){
  const {cells,weights}=rules.find(r=>r.type==='star_count');
  const weight=i=>weights[cells.indexOf(i)];
  const comets=rules.filter(r=>r.type==='kropki').map(({cells:[i,j]})=>(m,cut)=>{
    const neighbors=v=>v<<1|v>>1;
    return cut(i,neighbors(m[j]),[i,j],'彗星相连两格相差 1')&&cut(j,neighbors(m[i]),[i,j],'彗星相连两格相差 1');
  });
  for(const layout of galaxyLayouts){
    const totals=layout.flatMap(h=>{
      const t=galaxyTotals[h.find(i=>galaxyTotals[i])];
      return t?[galaxySum(h,t)]:[];
    });
    const groups=layout.map(h=>h.filter(weight));
    const quotas=groups.map(h=>range(512).filter(mask=>
      digits[mask].reduce((n,d)=>n+d%3,0)===h.filter(i=>weight(i)===1).length&&
      digits[mask].reduce((n,d)=>n+Math.floor(d/3),0)===h.filter(i=>weight(i)===3).length));
    const placed=[];
    function* assign(k,used){
      if(k===groups.length){
        const fixed=placed.slice();
        yield {houses:classic,sources:cells,label:'同数星格必须同属一个星系。单星格共九个，恰好用完每个数字除以 3 的余数，余下星数由三星格承担',
          rules:[(m,cut)=>fixed.every(([i,d,h])=>cut(i,bit(d),h,'按星系分组，数字 '+d+' 占 '+d+' 颗星')),...comets,...totals]};
        return;
      }
      const h=groups[k];
      for(const mask of quotas[k]){
        if(mask&used)continue;
        function* fill(j){
          if(j===h.length){yield* assign(k+1,used|mask);return;}
          const i=h[j];
          for(const d of digits[mask]){
            const n=weight(i)===1?d%3:Math.floor(d/3);
            if(placed.filter(([a,v])=>v===d&&weight(a)===weight(i)).length>=n)continue;
            if(placed.some(([a,v])=>v===d&&(row(a)===row(i)||col(a)===col(i)||box(a)===box(i))))continue;
            placed.push([i,d,h]);yield* fill(j+1);placed.pop();
          }
        }
        yield* fill(0);
      }
    }
    yield* assign(0,0);
  }
}

const variants={
  'stalking-the-freezer':[freezer,'冰上回路','把两块非冰格之间的直冰道看成一步。每块非冰格恰经过一次，跨宫段等和，路径点每行、列、宫各一个。'],
  'through-the-ringer':[()=>copies(),'模仿格与抓钩','从 R2C4 出发，每行、列、宫各选一格。模仿格的数字互异，抓钩和黑点读取旋转对应格的数字。'],
  'a-nights-tale':[stars,'螺旋星系','星格按 180° 对称且连通的形状分组，彗星两端必须同组且相差 1。逐组核对星数和标出的总和。'],
  'bone-constrictor':[bone,'石像鬼与不规则宫','首格数字决定求和长度。先列出能达到石像鬼总和的组合，再用黑点倍数和不规则宫交叉排除。'],
  'saving-grace':[grace,'食谱与闪现','按食谱书确定配料，夹心不计两端。寿司要求小于 20，闪现箭头的目标必须唯一最近。']
};

// Search every remaining layout, stopping without a hint if uniqueness
// is undecided. Track only the successful branch and rejected siblings.
function solve(plans,start,budget){
  let nodes=0,layouts=0,live=0,found,aborted=false;
  function visit(plan,m,path){
    if(++nodes>budget){aborted=true;return;}
    if(!propagate(plan,m))return;
    if(!path.length)live++;
    let best=-1,size=10;
    for(const i of plan.order){
      const n=digits[m[i]].length;
      if(n>1&&n<size){size=n;best=i;if(n===2)break;}
    }
    if(best<0){
      if(found)aborted=true;
      else found={plan,path,board:m};
      return;
    }
    for(const d of digits[m[best]]){
      const next=m.slice();next[best]=bit(d);
      visit(plan,next,[...path,[best,d]]);
      if(aborted)return;
    }
  }
  for(const plan of plans){
    layouts++;
    plan.order=plan.priority?[...plan.priority,...all]:all;
    visit(plan,start.slice(),[]);
    if(aborted)return {status:'search_limit',step:null};
  }
  if(!found)return {status:'variant_conflict',step:null,
    issue:{cells:[],text:'已填数字无法同时满足首领题线索。请先检查最近填入的数字。'}};
  return {...found,layouts,live};
}

export function bossHint(key,p,g,rules,focus,budget=150000){
  if(!variants[key]||g.visible.length!==81||!g.visible.every(v=>v===true))return;
  if(key==='bone-constrictor'&&(p.regions?.length!==9||p.regions.some(h=>h.length!==9)||
    new Set(p.regions.flat().map(([r,c])=>9*r+c)).size!==81))return;
  const count=type=>rules.filter(r=>r.type===type).length;
  if(key==='a-nights-tale'&&(count('star_count')!==1||count('kropki')!==6))return;
  if(key==='saving-grace'&&count('blink')!==14)return;
  if(key==='bone-constrictor'&&(count('kropki')!==6||count('x_sums')!==6))return;
  const [plans,title,intro]=variants[key];
  const m=Uint16Array.from(all,i=>{
    const v=p.cells[i].given??g.cells[i].value;
    return v==null?511:/^[1-9]$/.test(v)?bit(Number(v)):0;
  });
  if(!m.includes(511))return {status:'filled',step:null};
  if(g.onlyFocus&&m[focus]!==511)return {status:'focus_unproved',step:null};
  const result=solve(plans(p,rules),m,budget);
  if(result.status)return result;
  const {board,plan,path,layouts,live}=result;
  const opening=openingHint(key,m,board,g.onlyFocus?focus:-1);
  if(opening)return opening;
  if(key==='a-nights-tale'){
    const move=galaxyHint(m,board,rules,galaxyTotals,g.onlyFocus?focus:-1);
    if(move)return move;
  }
  if(key==='through-the-ringer'&&[48,57,32,30,66].every(i=>one(m[i]))){
    const move=ringerHint(m,board,g.onlyFocus?focus:-1);
    if(move)return move;
  }
  if(key==='stalking-the-freezer'){
    const local=onIce(m,board,g.onlyFocus?focus:-1);
    if(local)return local;
    // A completed solver plan is not evidence for a still ambiguous waypoint.
    if(g.onlyFocus&&!plan.sources.every(i=>one(m[i])))return {status:'focus_unproved',step:null};
  }
  const history=[],start=m.slice(),branches=[];
  let target=g.onlyFocus?focus:-1;
  const resolvedIce=key==='stalking-the-freezer'&&[71,0,25,73,42,plan.sources[1]].every(i=>one(start[i]));
  const summary=resolvedIce?'沿已确定的冰道检查各段，每段数值和为 15。':layouts>1?'共检查 '+layouts+' 种排法，直接排除 '+(layouts-live)+' 种，联立数字约束后只剩一种。':'';
  const steps=[{kind:'deduction',cells:plan.sources.length?plan.sources:[0],text:intro+summary}];
  if(layouts>1)steps.push({kind:'deduction',cells:plan.sources,text:plan.label+'。',traces:plan.traces});
  for(let k=0;k<=path.length;k++){
    const events=[];
    propagate(plan,m,events);
    if(target<0)target=events.find(e=>one(e.after))?.cells[0]??-1;
    if(target<0&&path[k]){
      // Prefer a two-candidate cell whose other value breaks a clue
      // directly. Compare full traces before picking a trial.
      let shortest;
      for(const i of all){
        if(digits[m[i]].length!==2)continue;
        const test=m.slice(),trace=[];
        test[i]^=board[i];
        if(propagate(plan,test,trace)||trace.at(-1)?.kind!=='conflict')continue;
        if(!shortest||trace.length<shortest.trace.length)shortest={i,trace};
      }
      if(shortest){
        const {i,trace}=shortest,d=digits[m[i]^board[i]][0];
        target=i;
        history.push(...events);
        branches.push({region:[i],label:'排除 '+name(i)+'＝'+d,
          steps:[...steps,...compact(history),{kind:'split',cells:[i],digit:d,depth:0,text:'假设 '+name(i)+' 填 '+d+'。'},...compact(trace)],
          conclusion:'矛盾，排除 '+d+'。'});
        history.push({kind:'deduction',cells:[i,...trace.at(-1).cells],before:m[i],after:board[i],
          text:name(i)+' 只剩 '+digits[m[i]].join('、')+'。若填 '+d+'，'+trace.at(-1).text+'所以只能填 '+digits[board[i]][0]+'。'});
        break;
      }
      target=path[k][0];
    }
    const last=events.findIndex(e=>e.cells[0]===target&&one(e.after));
    if(last>=0){
      history.push(...events.slice(0,last+1));
      break;
    }
    history.push(...events);
    if(!path[k])break;
    const [i,d]=path[k],others=digits[m[i]].filter(v=>v!==d);
    history.push({kind:'deduction',cells:[i],before:m[i],after:bit(d),
      text:name(i)+' 还剩 '+digits[m[i]].join('、')+'。分别尝试 '+others.join('、')+'，均无法同时满足'+title+'和行列宫限制，故填 '+d+'。'});
    m[i]=bit(d);
    if(i===target)break;
  }
  if(target<0||start[target]!==511||!history.length)return {status:'focus_unproved',step:null};
  const end=history.at(-1),value=digits[board[target]][0];
  steps.push(...compact(history));
  const reason=(layouts>1?summary:'')+end.text;
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell:target,sources:end.cells.slice(1),before:[],removed:[],remaining:[value],reason,
    walks:[{region:[target],label:title,steps,conclusion:name(target)+' 填 '+value+'。'},...branches]}};
}

function compact(history){
  const steps=[];
  for(let i=0;i<history.length;){
    if(history[i].kind!=='deduction'){steps.push(history[i++]);continue;}
    const batch=[];
    while(history[i]?.kind==='deduction'&&batch.length<8)batch.push(history[i++]);
    steps.push(batch.length===1?batch[0]:{kind:'deduction',cells:batch.map(e=>e.cells[0]),batch,
      text:'连续缩减 '+batch.length+' 次候选，可点「逐格」查看。'+batch.at(-1).text});
  }
  return steps;
}

// Rebuild the player's route from visible placements. The path may
// already be fixed even when the second and fourth marks are not.
function onIce(start,board,focus){
  if(![71,0,25,73,42].every(i=>one(start[i])))return;
  const routes=iceSurvivors().map(route=>({route,ranks:restrictColumns(route.ranks,(i,d)=>
    (start[i]&bit(d))&&!classic.some(h=>h.includes(i)&&h.some(k=>k!==i&&start[k]===bit(d))))}))
    .filter(p=>p.ranks);
  if(routes.length!==1)return;
  const {ranks,route}=routes[0];
  const traces=route.segments.slice().reverse().map(s=>s.slice().reverse());
  function hint(cell,digit,label,guidePrompt,steps,checks=[]){
    if(board[cell]!==bit(digit)||start[cell]!==511)return;
    const conclusion=name(cell)+' 填 '+digit+'。';
    return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
      cell,guidePrompt,sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
      before:[],removed:[],remaining:[digit],reason:steps.at(-1).text,
      walks:[{region:[cell],label,steps,conclusion},...checks]}};
  }
  const wanted=i=>start[i]===511&&(focus<0||focus===i);
  const path=traces.flat();
  const part=(a,b)=>path.slice(path.indexOf(a),path.indexOf(b)+1);
  const page=(cells,text,trace)=>({kind:'deduction',cells,text,traces:trace?[trace]:undefined});
  if(wanted(30)&&one(start[47])&&ranks[6].length===1&&ranks[6][0]===30){
    return hint(30,7,'沿冰道计数','第 6 和第 8 个点之间，哪一格能当第四行的路径点？',[
      page([30,31,39,40],'R4C4 可以直接向下，也可以绕经 R4C5、R5C5。两种接法都经过 R5C4。'),
      page([42,71,30,31],'绕行会让 R5C7 紧跟起点，必须填 2。这里已填 3，排除绕行。展开「为什么不能绕到 R4C5」可逐段检查。'),
      page([47,30,25],'因此从 R6C3 走向 R3C8，第四行在中央宫只经过 R4C4，所以 R4C4 填 7。',part(47,25))
    ],iceTurnChecks);
  }
  if(one(start[30])&&ranks.every(c=>c.length===1)){
    // The two rows must use different columns. Show the actual blocker,
    // including the case where the player resolved the upper row first.
    for(const [rank,other] of [[2,4],[4,2]]){
      const i=ranks[rank-1][0],j=ranks[other-1][0];
      if(!wanted(i))continue;
      const alt=i+col(j)-col(i),opposite=j+col(i)-col(j);
      const blocker=(cell,d)=>all.find(k=>start[k]===bit(d)&&
        (row(k)===row(cell)||col(k)===col(cell)||box(k)===box(cell)));
      const direct=blocker(alt,rank),cross=blocker(opposite,other);
      const steps=[
        page([71,58,59,42],'从起点走到第 3 个点 R5C7。第七行的路径点只能在 R7C5 或 R7C6，所以这两格中有一个是 2。',part(71,42)),
        page([42,14,13,12,73,30],'从 R5C7 到第 5 个点 R9C2，途中经过第二行。第 4 个点就在这里。第四列已有路径点 R4C4，排除 R2C4。',part(42,73)),
        page([30,13,14,58,59],'第 2 个点在 R7C5 或 R7C6，第 4 个点在 R2C5 或 R2C6。每列只有一个路径点，两行必须分用第 5、6 列。')
      ];
      if(one(start[j]))steps.push(page([j,i],name(j)+' 已填 '+other+'，占用第 '+(col(j)+1)+' 列的路径点。'+name(i)+' 填 '+rank+'。'));
      else if(direct!=null)steps.push(page([direct,alt,i],name(direct)+' 已填 '+rank+'，'+name(alt)+' 不能再填 '+rank+'，所以 '+name(i)+' 填 '+rank+'。'));
      else if(cross!=null)steps.push(page([cross,opposite,j,i],name(cross)+' 的 '+other+' 排除 '+name(opposite)+'，第 '+other+' 个点只能在 '+name(j)+'。另一列的 '+name(i)+' 填 '+rank+'。'));
      else if(one(start[alt]))steps.push(page([alt,i],name(alt)+' 已填 '+digits[start[alt]][0]+'，不能当第 '+rank+' 个点，所以 '+name(i)+' 填 '+rank+'。'));
      else if(one(start[opposite]))steps.push(page([opposite,j,i],name(opposite)+' 已填 '+digits[start[opposite]][0]+'，第 '+other+' 个点只能在 '+name(j)+'。另一列的 '+name(i)+' 填 '+rank+'。'));
      else continue;
      return hint(i,rank,'路径点分列','第 5、6 列各有一个路径点。哪一列已经出现了目标数字？',steps);
    }
  }
  const m=start.slice(),history=[];
  const houseName=h=>lines.includes(h)?(h[0]%9===h[1]%9?'第 '+(col(h[0])+1)+' 列':'第 '+(row(h[0])+1)+' 行'):'第 '+(box(h[0])+1)+' 宫';
  const choices=[];
  function offer(i,d,label,prompt,event,deps=[]){
    if(focus>=0&&focus!==i)return;
    choices.push({i,d,label,prompt,steps:[...deps,event]});
  }
  for(const s of traces){
    const empty=s.filter(i=>!one(m[i]));
    if(empty.length!==1)continue;
    const i=empty[0],fixed=s.filter(j=>j!==i),loss=s.reduce((a,j)=>a+ice[j],0);
    const values=fixed.map(j=>digits[m[j]][0]),d=route.total+loss-values.reduce((a,b)=>a+b,0);
    offer(i,d,'冰道补和','找出只缺一格的冰道段，先加回冰柱扣掉的数值。',{
      kind:'deduction',cells:[i,...fixed],traces:[s],
      text:'这段只缺 '+name(i)+'。'+(loss?'冰柱共扣 '+loss+'，加回后数字和为 '+route.total+'＋'+loss+'＝'+(route.total+loss)+'。':'段和为 '+route.total+'。')+
        (route.total+loss)+'－'+values.join('－')+'＝'+d+'。'
    });
  }
  for(const i of all)if(!one(start[i])){
    const seen=new Map();
    for(const h of classic)if(h.includes(i))for(const j of h)if(one(start[j]))seen.set(start[j],j);
    for(const v of seen.keys())m[i]&=~v;
    const cells=[i,...seen.values()];
    if(one(m[i]))offer(i,digits[m[i]][0],'唯一候选','看看同行、同列和同宫已经出现了哪些数。',{
      kind:'deduction',cells,text:name(i)+' 的同行、同列和同宫已有 '+digits[511^m[i]].join('、')+'，只剩 '+digits[m[i]][0]+'。'
    });
    else if(seen.size)history.push({kind:'deduction',cells,before:511,after:m[i],
      text:name(i)+' 排除同行、同列和同宫已有的数字，剩 '+digits[m[i]].join('、')+'。'});
  }
  // Each candidate restriction carries only the earlier events that
  // justify it. A hidden single needs one exclusion per competing cell.
  const evidence=all.map(()=>[]);
  for(const e of history)evidence[e.cells[0]].push(e);
  function collect(cells){
    return [...new Set(cells.flatMap(i=>evidence[i]))];
  }
  // Try the printed sum with ordinary Sudoku candidates first. If the
  // other one or two cells cannot make the remainder, no earlier cuts
  // on intersecting segments are needed to explain this exclusion.
  const basic=m.slice();
  function exclusion(i,d){
    for(const s of traces){
      if(!s.includes(i)||new Set(s).size!==s.length)continue;
      const rest=s.filter(j=>j!==i&&!one(start[j]));
      if(!rest.length||rest.length>2)continue;
      const total=route.total+s.reduce((a,j)=>a+ice[j],0);
      const known=s.filter(j=>one(start[j])).map(j=>digits[start[j]][0]);
      const need=total-d-known.reduce((a,b)=>a+b,0);
      const options=rest.map(j=>digits[basic[j]&~bit(d)]);
      if(rest.length===1?options[0].includes(need):
        options[0].some(x=>x!==need-x&&options[1].includes(need-x)))continue;
      const equation=[total,...known,d].join('－')+'＝'+need;
      const available=rest.map((j,k)=>name(j)+(options[k].length?' 可取 '+options[k].join('、'):' 无候选')).join('，');
      return [{kind:'deduction',cells:[i,...s.filter(j=>j!==i)],traces:[s],
        text:'若 '+name(i)+' 填 '+d+'，加回冰柱后，余下'+(rest.length===1?'一格需填':'两格需合计')+equation+
          '。排除同行、同列、同宫已有数字和 '+d+' 后，'+available+(rest.length===1?'，不能填 '+need:'，找不到互异的配对')+'。'}];
    }
    return evidence[i];
  }
  // If even the union of the candidates cannot supply the remainder,
  // exclude a digit from the whole segment in one explanation.
  function exclusions(restricted,d){
    const pending=new Set(restricted),proof=[];
    for(const s of traces){
      if(new Set(s).size!==s.length||s.filter(i=>pending.has(i)).length<2)continue;
      const open=s.filter(i=>!one(start[i]));
      if(open.length<2||open.length>3)continue;
      const total=route.total+s.reduce((a,i)=>a+ice[i],0);
      const known=s.filter(i=>one(start[i])).map(i=>digits[start[i]][0]);
      const need=total-d-known.reduce((a,b)=>a+b,0);
      const union=open.reduce((mask,i)=>mask|basic[i],0);
      const pool=digits[union&~bit(d)];
      const options=digits[union],extra=options.length-open.length;
      if(!known.length&&(extra===1||extra===2)){
        const sum=options.reduce((a,b)=>a+b,0),unused=sum-total;
        const pairs=options.filter(x=>x<unused-x&&options.includes(unused-x));
        const excluded=extra===1?[unused]:pairs.length===1?[pairs[0],unused-pairs[0]]:[];
        if(excluded.includes(d)&&options.includes(d)){
          const missing=extra===1?'未用的数是 '+sum+'－'+total+'＝'+d:
            '没用的两个数合计 '+sum+'－'+total+'＝'+unused+'，只能是 '+pairs[0]+' 和 '+(unused-pairs[0]);
          proof.push({kind:'deduction',cells:s,traces:[s],
            text:'这段的 '+open.length+' 格同宫互异，候选合起来只有 '+options.join('、')+'。'+
              options.join('＋')+'＝'+sum+'。本段数字和为 '+(total===route.total?'':route.total+'＋'+(total-route.total)+'＝')+total+'。'+missing+'。'});
          for(const i of s)pending.delete(i);
          continue;
        }
      }
      if(pool.length<open.length-1)continue;
      const equation=[total,...known,d].join('－')+'＝'+need;
      let why;
      if(open.length===2){
        if(pool.includes(need))continue;
        why='另一格要填 '+equation+'，'+(need>9||need<1?'超出 1～9 的范围':'候选中没有 '+need);
      }else{
        if(pool.some(x=>x!==need-x&&pool.includes(need-x)))continue;
        const [a,b]=pool.slice(-2);
        why='另两格要凑 '+equation+'。同行、同列和同宫排除后，剩下的数字只有 '+pool.join('、')+'，'+
          (a+b<need?'互异两数最多 '+b+'＋'+a+'＝'+(a+b):'没有两个不同的数能凑出 '+need);
      }
      proof.push({kind:'deduction',cells:s,traces:[s],
        text:'如果这段含有 '+d+'，'+why+'。整段排除 '+d+'。'});
      for(const i of s)pending.delete(i);
    }
    return [...new Set([...proof,...[...pending].flatMap(i=>exclusion(i,d))])];
  }
  function positions(){
    for(const h of classic)for(let d=1;d<=9;d++){
      const possible=h.filter(i=>m[i]&bit(d));
      if(possible.length!==1||one(start[possible[0]]))continue;
      const i=possible[0],empty=h.filter(j=>j!==i&&!one(start[j]));
      const sources=new Set(),restricted=[];
      for(const j of empty){
        const blocker=all.find(k=>start[k]===bit(d)&&(row(j)===row(k)||col(j)===col(k)||box(j)===box(k)));
        if(blocker!=null)sources.add(blocker);
        else restricted.push(j);
      }
      const reason=(sources.size?[...sources].map(name).join('、')+' 的 '+d+' 排除了同行、同列或同宫的空格。':'')+
        (restricted.length?'冰道段和又排除了 '+restricted.map(name).join('、')+' 中的 '+d+'。':'');
      offer(i,d,'唯一位置','逐个检查'+houseName(h)+'的空格，找出只有一个落点的数字。',{
        kind:'deduction',cells:[i,...h.filter(j=>j!==i),...sources],
        text:reason+houseName(h)+'只有 '+name(i)+' 能填 '+d+'。'
      },exclusions(restricted,d));
    }
  }
  positions();
  let changed=true;
  while(changed&&!choices.length){
    changed=false;
    for(const s of traces){
      const empty=s.filter(i=>!one(start[i]));
      if(empty.length<2)continue;
      const deps=collect(empty),updates=[];
      segment(s,route.total)(m,(i,mask,cells,rule)=>{
        const before=m[i],after=before&mask;
        if(before===after||!after)return true;
        const total=route.total+s.reduce((a,j)=>a+ice[j],0);
        const minimum=cells.length*(cells.length+1)/2;
        const pending=cells.filter(j=>!one(m[j]));
        let why='同宫数字互异，',proof=deps;
        if(s.length===cells.length&&total===minimum&&(before&((1<<cells.length)-1))===after){
          const sum=digits[(1<<cells.length)-1].join('＋');
          why='同宫数字互异，最小和正好是 '+sum+'＝'+minimum+'，所以每格都不能超过 '+cells.length+'。';
          proof=collect([i]);
        }else if(s.length===cells.length&&pending.length===2){
          const j=pending.find(j=>j!==i);
          const known=cells.filter(k=>one(m[k])).map(k=>digits[m[k]][0]);
          const left=total-known.reduce((a,d)=>a+d,0);
          const equation=known.length?[total,...known].join('－')+'＝'+left:String(left);
          const pairs=digits[after].map(d=>d+'＋'+(left-d));
          const half=left/2;
          const repeat=Number.isInteger(half)&&half>=1&&half<=9&&(before&m[j]&bit(half));
          why=name(i)+' 和 '+name(j)+' 要凑 '+equation+'。'+
            (repeat?'同宫不能用 '+half+'＋'+half+'。':'')+
            '按这两格的顺序，只剩 '+pairs.join('、')+'。';
        }
        const event={kind:'deduction',cells:[i,...cells.filter(j=>j!==i)],traces:[s],before,after,
          text:rule+'。'+why+name(i)+(one(after)?' 只能填 ':' 只可取 ')+digits[after].join('、')+'。'};
        if(one(after))offer(i,digits[after][0],'冰道配数','把同一段各格的候选与段和对照。',event,proof);
        updates.push({event,proof});
        return true;
      });
      for(const {event:e,proof} of updates){
        changed=true;
        const i=e.cells[0];
        m[i]=e.after;
        evidence[i]=[...proof,e];
      }
    }
    if(changed)positions();
  }
  const best=choices.sort((a,b)=>a.steps.length-b.steps.length||a.steps[0].cells.length-b.steps[0].cells.length)[0];
  if(best)return hint(best.i,best.d,best.label,best.prompt,best.steps);
}
