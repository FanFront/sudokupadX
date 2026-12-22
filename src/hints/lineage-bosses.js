import {galaxyHint} from './galaxy-logic.js';
import {ringerHint} from './ringer-logic.js';
import {openingHint,iceSurvivors,ice} from './lineage-openings.js';
import {galaxyLayouts} from './galaxyLayouts.js';
import {blinkFilter} from './blink.js';
import {iceRoutes} from './iceRoutes.js';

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

// A segment may visit the same ice square twice. Distinct cells in
// a segment belong to one box, so assign each digit at most once.
function segment(path,total,examples){
  const cells=[...new Set(path)],weights=cells.map(i=>path.filter(j=>j===i).length);
  const target=total+path.reduce((s,i)=>s+ice[i],0);
  const text='跨宫前本段数值和为 '+total+'，加回冰柱后数字和为 '+target+(cells.length<path.length?'，交叉格计两次':'');
  return (m,cut)=>{
    const support=cells.map(()=>0);
    const tuple=examples?[]:null;
    function walk(k,left,used){
      if(k===cells.length){
        if(!left&&examples&&examples.length<4)examples.push(tuple.join(''));
        return left===0;
      }
      let ok=false;
      for(const d of digits[m[cells[k]]&~used]){
        if(d*weights[k]>left)break;
        if(tuple)tuple[k]=d;
        if(walk(k+1,left-d*weights[k],used|bit(d))){support[k]|=bit(d);ok=true;}
      }
      return ok;
    }
    if(!walk(0,target,0))return cut(cells[0],0,cells,text+'，没有可行组合');
    return cells.every((i,k)=>cut(i,support[k],cells,text));
  };
}

// Intersect geometry before considering a particular order. A rank
// confined to one house excludes that digit from its other cells.
function sharedFreezerOrders(orders){
  if(!orders.length)return orders;
  const m=all.map(()=>511);
  for(const k of nine){
    const spots=new Set(orders.map(p=>p.marks[k]));
    if(spots.size===1)m[orders[0].marks[k]]=bit(k+1);
    for(const h of classic)if([...spots].every(i=>h.includes(i)))
      for(const i of h)if(!spots.has(i))m[i]&=~bit(k+1);
  }
  const {segments,total}=orders[0].route;
  const common=segments.filter(s=>orders.every(({route})=>route.total===total&&
    route.segments.some(t=>s.length===t.length&&s.every((i,k)=>t[k]===i))));
  if(!propagate({houses:classic,rules:common.map(s=>segment(s,total))},m))return orders;
  const kept=orders.filter(({marks})=>marks.every((i,k)=>m[i]&bit(k+1)));
  return kept.length?kept:orders;
}
const freezerOrders=sharedFreezerOrders(iceSurvivors);

function* freezer(){
  // The opening proves the direction, segment sum and waypoint ranks
  // from geometry alone. Retain the full search if those premises change.
  const routes=freezerOrders.length?[...new Set(freezerOrders.map(p=>p.route))]:iceRoutes;
  for(const route of routes){
    const {segments,total,marks}=route;
    const paths=freezerOrders.length?freezerOrders.filter(p=>p.route===route).map(p=>p.marks):
      marks.flatMap(order=>[order,order.slice().reverse()]);
    const rules=segments.map(s=>segment(s,total));
    for(const path of paths){
      yield {houses:classic,rules:[(m,cut)=>path.every((i,j)=>cut(i,bit(j+1),path,'路径点按经过顺序填 1～9')),...rules],
        sources:path,traces:segments,label:'路径点依次为 '+path.map(name).join('、')+'，每段数值和为 '+total};
    }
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
    if(!g.onlyFocus){
      const hint=compareIce(m,board,plan.sources);
      if(hint)return hint;
    }
    const local=onIce(m,board,g.onlyFocus?focus:-1);
    if(local)return local;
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

// After the opening, test each surviving waypoint order with segment
// sums and singles only. Retain the actual eliminations for replay.
function compareIce(start,board,order){
  if(![71,0,25,73].every(i=>one(start[i])))return;
  const cases=iceSurvivors.filter(({marks})=>marks.every((i,j)=>start[i]&bit(j+1)));
  if(cases.length<2)return;
  for(const i of [42,order[1]]){
    if(start[i]!==511)continue;
    const position=order.indexOf(i);
    if(position<0||board[i]!==bit(position+1))continue;
    const rejected=cases.filter(({marks})=>marks[position]!==i);
    if(!rejected.length)continue;
    const walks=[];
    for(const {route,marks} of rejected){
      const traces=route.segments.slice().reverse().map(s=>s.slice().reverse());
      const trial=start.slice(),events=[];
      marks.forEach((j,k)=>trial[j]=bit(k+1));
      const rules=traces.map(s=>segment(s,route.total));
      if(propagate({houses:classic,rules},trial,events)||events.at(-1)?.kind!=='conflict')return;
      const j=marks.includes(i)?i:marks[position];
      const label='排法 '+(walks.length+1)+' · '+name(j)+'＝'+(marks.indexOf(j)+1);
      walks.push({label,region:[i],steps:[{kind:'assume',cells:marks,traces,waypoints:marks,
        text:label+'。按紫色路径点依次填 1～9，逐段检查数值和 15。'},...compact(events)],
        conclusion:'这组路径点与数字限制矛盾，排除。'});
    }
    const value=digits[board[i]][0],conclusion=name(i)+' 只能填 '+value+'。';
    const reason='剩余 '+cases.length+' 种路径点排法中，'+walks.length+' 种与目标不符。'+
      (walks.length===1?walks[0].label+' 会导致 '+walks[0].steps.at(-1).text:'逐段检查后都出现矛盾。')+conclusion;
    const steps=walks.map(w=>({...w.steps.at(-1),traces:w.steps[0].traces,waypoints:w.steps[0].waypoints,text:w.label+'。'+w.steps.at(-1).text}));
    return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
      guidePrompt:'逐段核对路径点排法，检查段和与行列中已用的数字。',
      cell:i,sources:[71,0,25,73],before:[],removed:[],remaining:[value],reason,
      walks:[{label:'对照排法',region:[i],steps,conclusion},...walks]}};
  }
}

// The opening eliminated every other order by segment sums and singles.
// Re-establish this from the player's placements before using the route.
function onIce(start,board,focus){
  if(![71,0,25,73,42].every(i=>one(start[i])))return;
  const routes=iceSurvivors.filter(({marks})=>marks.every((i,j)=>(start[i]&bit(j+1))&&
    !classic.some(h=>h.includes(i)&&h.some(k=>k!==i&&start[k]===bit(j+1)))));
  if(routes.length!==1)return;
  const {marks,route}=routes[0];
  const traces=route.segments.slice().reverse().map(s=>s.slice().reverse());
  function hint(cell,digit,label,guidePrompt,steps){
    if(board[cell]!==bit(digit)||start[cell]!==511)return;
    const conclusion=name(cell)+' 填 '+digit+'。';
    return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
      cell,guidePrompt,sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
      before:[],removed:[],remaining:[digit],reason:steps.at(-1).text,
      walks:[{region:[cell],label,steps,conclusion}]}};
  }
  const next=marks.find(i=>start[i]===511&&(focus<0||focus===i));
  if(next!=null){
    const k=marks.indexOf(next),prev=marks.slice(0,k).reverse().find(i=>one(start[i]));
    const path=traces.flat(),part=path.slice(path.indexOf(prev),path.indexOf(next)+1);
    return hint(next,k+1,'沿冰道计数','从上一个已填路径点沿冰道前进，数到目标格。',[
      {kind:'deduction',cells:marks,traces,text:'符合已填数字的路径点排法只剩一种。从 R8C9 出发，每行、列、宫各经过一个路径点。'},
      {kind:'deduction',cells:[next,prev],traces:[part],text:'从第 '+(marks.indexOf(prev)+1)+' 个路径点 '+name(prev)+' 沿高亮冰道前进，'+name(next)+' 是第 '+(k+1)+' 个路径点，填 '+(k+1)+'。'}
    ]);
  }
  if(!marks.every(i=>one(start[i])))return;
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
      },[...new Set(restricted.flatMap(j=>exclusion(j,d)))]);
    }
  }
  positions();
  let changed=true;
  while(changed&&!choices.length){
    changed=false;
    for(const s of traces){
      const empty=s.filter(i=>!one(start[i]));
      if(empty.length<2)continue;
      const deps=collect(empty),updates=[],examples=[];
      segment(s,route.total,examples)(m,(i,mask,cells,rule)=>{
        const before=m[i],after=before&mask;
        if(before===after||!after)return true;
        const minimum=cells.length*(cells.length+1)/2;
        const tight=s.length===cells.length&&route.total+s.reduce((a,j)=>a+ice[j],0)===minimum;
        const why=examples.length<4?'依次看 '+cells.map(name).join('、')+'，仅有 '+examples.join('、')+'。':
          tight?'同宫互异，最小和 '+minimum+' 要用齐 1～'+cells.length+'。对照各格候选，':'同宫数字互异，';
        const event={kind:'deduction',cells:[i,...cells.filter(j=>j!==i)],traces:[s],before,after,
          text:rule+'。'+why+name(i)+(one(after)?' 只能填 ':' 只可取 ')+digits[after].join('、')+'。'};
        if(one(after))offer(i,digits[after][0],'冰道配数','把同一段各格的候选与段和对照。',event,deps);
        updates.push(event);
        return true;
      });
      for(const e of updates){
        changed=true;
        const i=e.cells[0];
        m[i]=e.after;
        evidence[i]=[...deps,e];
      }
    }
    if(changed)positions();
  }
  const best=choices.sort((a,b)=>a.steps.length-b.steps.length||a.steps[0].cells.length-b.steps[0].cells.length)[0];
  if(best)return hint(best.i,best.d,best.label,best.prompt,best.steps);
}
