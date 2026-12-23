// A separate, read-only derivation. Each narrowing remembers the events
// used to justify it, so replay can omit unrelated propagation.
import {cellName,TECHNIQUES} from './format.js';
const bit=d=>1<<(d-1);
const ds=Array.from({length:512},(_,m)=>Array.from({length:9},(_,i)=>i+1).filter(d=>m&bit(d)));
const mask=list=>list.reduce((m,d)=>m|bit(d),0);
const show=m=>ds[m].join('、')||'空';
const one=m=>ds[m].length===1;
const unique=a=>[...new Set(a)];
const label=t=>t==='killer'?'杀手笼':TECHNIQUES[t]||'题面规则';

function relation(type,test){
  switch(type){
    case 'clone':return '克隆区域内相同位置必须填相同数字';
    case 'inequality':return '三角形尖端的数字必须小于底边一侧的数字';
    case 'anti_xv':return '相邻两数之和不能为 5 或 10';
    case 'xv':return '标记两侧数字之和必须为 '+(test(1,9)?10:5);
    case 'whisper':return '低语线相邻数字至少相差 5';
    case 'anti_whisper_anchors':case 'reverse_whisper':return '两格数字之差必须小于 5';
    case 'anti_kropki_black':return '反黑点禁止相邻两数成 2∶1';
    case 'kropki':return test(2,3)?'白点两侧数字必须相差 1':'黑点两侧数字必须成 2∶1';
    case 'lava':return '岩浆格的相邻数字至少相差 2';
    case 'anti_knight':case 'anti_knight_anchors':return '马步相距的两格不可同数';
    case 'anti_king':return '斜邻的两格不可同数';
    case 'parity_line':return '相邻两格必须一奇一偶';
    case 'thermo':return '从温度计圆头到末端必须严格递增';
    case 'snake':case 'indexing_rows':return '列号和对应格数字必须互相索引';
    default:return label(type)+'限制了这两格的组合';
  }
}

export function derive(model,root,digit,{choices=[],branch=false,maxRounds=900,order,defer,unused,example}={}){
  const {initial,groups,pairs,sums,lines,houses,n}=model;
  const cols=model.cols||n,total=model.total||initial.length;
  const activeCells=model.activeCells||Array.from({length:total},(_,i)=>i);
  const board=initial.slice(),name=i=>cellName(i,cols);
  const events=[],last=Array(total).fill(-1);
  // A hidden single only needs the removal of that specific digit from
  // other cells. Later edits to unrelated digits are not prerequisites.
  const removedAt=new Int32Array(total*10).fill(-1);
  const restrict=(i,next,event)=>{
    for(const d of ds[board[i]&~next])removedAt[i*10+d]=event;
    board[i]=next;
    last[i]=event;
  };
  const add=(kind,text,cells,extra={})=>{
    const deps=unique(cells.map(i=>last[i]).filter(x=>x>=0));
    events.push({kind,text,cells:unique(cells),deps,...extra});
    return events.length-1;
  };
  function finish(){
    const needed=new Set([0,events.length-1]);
    // A single failed leaf may not need all decisions taken on the way.
    // This is a scheduling hint only: its siblings still need verification.
    if(unused){
      const causes=new Set([0,events.length-1]);
      for(let k=events.length-1;k>=0;k--){
        if(causes.has(k))for(const dep of events[k].deps)causes.add(dep);
        else if(events[k].kind==='split')unused.add(events[k].cells[0]);
      }
      if(unused.size&&example){
        let depth=0;
        for(let k=0;k<events.length;k++)if(causes.has(k)){
          const {deps,...e}=events[k];
          if(e.kind==='split')e.depth=depth++;
          example.push(e);
        }
      }
    }
    for(let k=events.length-1;k>=0;k--)if(needed.has(k)||events[k].kind==='split'){
      needed.add(k);for(const dep of events[k].deps)needed.add(dep);
    }
    const path=[];
    for(let k=0;k<events.length;k++)if(needed.has(k)){
      const {deps,...event}=events[k];
      order?.set(event,k);
      path.push(event);
    }
    return path;
  }
  function fail(text,cells){add('conflict',text,cells);return finish();}
  function narrow(i,m,why,from,extra={}){
    const old=board[i],next=old&m;
    if(next===old)return true;
    const cells=[i,...from];
    if(!next){
      add('conflict',why+'。'+name(i)+' 原有的 '+show(old)+' 全被排除，无数可填。',cells);
      return false;
    }
    const change=one(next)?'只能填 '+show(next):'排除 '+show(old&~next)+'，剩 '+show(next);
    const event=add('deduction',why+'，'+name(i)+change+'。',cells,{before:old,after:next,...extra});
    restrict(i,next,event);
    return true;
  }
  last[root]=add('assume','假设 '+name(root)+' 填 '+digit+'。检查它对周围格子的影响。',[root]);
  if(!(board[root]&bit(digit)))return fail('题面或已验证的候选范围已排除 '+digit+'。',[root]);
  restrict(root,bit(digit),last[root]);
  let depth=0;
  for(let round=0;round<maxRounds;round++){
    const count=events.length;
    for(const [idx,cells] of groups.entries()){
      const title=houses[idx]?.description||'杀手笼';
      const fixed=new Map();
      for(const i of cells)if(one(board[i])){
        const m=board[i];
        if(fixed.has(m))return fail(title+'内，'+name(fixed.get(m))+' 和 '+name(i)+' 都只能填 '+show(m)+'，违反不重复规则。',[i,fixed.get(m)]);
        fixed.set(m,i);
      }
      for(const i of cells)if(!one(board[i])){
        const affected=[...fixed].filter(([m])=>m&board[i]);
        if(!affected.length)continue;
        const from=affected.map(([,j])=>j);
        if(!narrow(i,~affected.reduce((a,[m])=>a|m,0),title+'中 '+from.map(j=>name(j)+'＝'+show(board[j])).join('、'),from,from.length===1?{peer:title}:{}))return finish();
      }
      if(cells.length===n)for(let d=1;d<=n;d++){
        const places=cells.filter(i=>board[i]&bit(d));
        if(places.length>1||places.length===1&&one(board[places[0]]))continue;
        const deps=unique(cells.map(i=>removedAt[i*10+d]).filter(k=>k>=0));
        if(!places.length){
          const original=cells.filter(i=>initial[i]&bit(d));
          const text=original.length===1
            ?title+'中 '+d+' 原本只能填在 '+name(original[0])+'，现在无处可填。'
            :title+'没有任何位置能填 '+d+'，但这一组必须出现 '+d+'。';
          add('conflict',text,unique([...original,...cells]),{deps});
          return finish();
        }
        const i=places[0];
        if(last[i]>=0)deps.push(last[i]);
        narrow(i,bit(d),title+'中 '+d+' 只剩一个位置',cells,{deps});
      }
    }
    for(const {a,b,test,type} of pairs){
      for(const [i,j] of [[a,b],[b,a]]){
        const keep=ds[board[i]].filter(d=>ds[board[j]].some(x=>i===a?test(d,x):test(x,d)));
        if(keep.length===ds[board[i]].length)continue;
        const rule=relation(type,test);
        if(!keep.length&&one(board[i])){
          const d=ds[board[i]][0];
          const possible=ds[(1<<n)-1].filter(x=>i===a?test(d,x):test(x,d));
          const why=possible.length?name(j)+' 必须取 '+possible.join('、')+'，但只剩 '+show(board[j])+'。':
            name(j)+' 在 1 至 '+n+' 中找不到可配对的数。';
          return fail(rule+'。'+name(i)+' 填 '+d+' 时，'+why,[i,j]);
        }
        const why=rule+'，'+name(j)+' 只可取 '+show(board[j]);
        if(!narrow(i,mask(keep),why,[j]))return finish();
      }
    }
    for(const {type,cells,total,head} of sums){
      const all=head==null?cells:[head,...cells];
      const title=label(type)+(head==null?'总和为 '+total:'的和须等于 '+name(head));
      const low=i=>ds[board[i]][0],high=i=>ds[board[i]].at(-1);
      const lo=cells.reduce((s,i)=>s+low(i),0),hi=cells.reduce((s,i)=>s+high(i),0);
      const left=total??low(head),right=total??high(head);
      if(lo>right||hi<left)return fail(title+'，但各格之和只能在 '+lo+' 到 '+hi+' 之间，无法满足。',all);
      if(head!=null&&!narrow(head,mask(ds[board[head]].filter(d=>d>=lo&&d<=hi)),title+'，范围为 '+lo+' 至 '+hi,cells))return finish();
      for(const i of cells){
        const min=left-hi+high(i),max=right-lo+low(i);
        if(!narrow(i,mask(ds[board[i]].filter(d=>d>=min&&d<=max)),title+'，扣除其余格后可取 '+Math.max(1,min)+' 至 '+Math.min(n,max),all))return finish();
      }
    }
    for(const {type,cells,allowed,reason} of lines){
      const keep=allowed(board);
      if(!keep){
        if(type==='queen_bishop_path')
          return fail('后象视线路径：左下（R9C1）到右上（R1C9）已无法形成不被王后（9）或主教（8）看到的平地路径。',cells);
        if(type==='equal_sum_path')
          return fail('跨宫等和路径：从起点到终点已无法构成避开星格、不自接触且各宫段和相等的路径。',cells);
        const detail=reason?reason+'，没有可行的位置组合':type==='snake'?'必经点已无法连成不自接触的合法蛇线':
          type==='shared_ten'?'按交叉格分摊后，无法在格子边界把整条线分成每段和为 10 的组合':
          type==='skyscraper'?'没有一种排列能满足外侧可见楼数':
          '已找不到任何满足条件的排列';
        return fail(label(type)+'（'+name(cells[0])+' 至 '+name(cells.at(-1))+'）'+detail+'。',cells);
      }
      for(const [k,i] of cells.entries())if(!narrow(i,keep[k],reason||label(type)+'的可行组合限制',cells))return finish();
    }
    if(events.length!==count)continue;
    if(!branch)break;
    const open=activeCells.filter(i=>!one(board[i]));
    open.sort((a,b)=>(defer?Number(defer.has(a))-Number(defer.has(b)):0)||
      ds[board[a]].length-ds[board[b]].length);
    if(!open.length)break;
    const i=open[0],options=ds[board[i]],d=options.includes(choices[depth])?choices[depth]:options[0];
    last[i]=add('split',name(i)+' 还有 '+show(board[i])+'。需要分情况验证，这条分支先试 '+d+'。',[i],{options,digit:d,depth});
    depth++;restrict(i,bit(d),last[i]);
  }
  return [];
}

// Keep the original events for step-by-step inspection. A forced value
// always gets its own page, even if its elimination has the same source.
export function groupPeers(steps,n){
  const result=[];
  for(let i=0;i<steps.length;){
    const first=steps[i++];
    if(!first.peer||one(first.after)){result.push(first);continue;}
    const source=first.cells[1],removed=first.before&~first.after;
    const start=i-1;
    while(i<steps.length){
      const e=steps[i];
      if(!e.peer||one(e.after)||e.cells[1]!==source||(e.before&~e.after)!==removed)break;
      i++;
    }
    if(i-start===1){result.push(first);continue;}
    const batch=steps.slice(start,i);
    const areas=unique(batch.map(e=>e.peer.replace(/^标准数独/,''))).join('、');
    const digit=show(removed);
    result.push({kind:'deduction',batch,cells:[source,...batch.map(e=>e.cells[0])],
      text:'若 '+cellName(source,n)+' 填 '+digit+'，'+areas+'内不能再填 '+digit+'。标出的 '+batch.length+' 格都可排除它。'});
  }
  return result;
}

export function cost(path){
  return [path.filter(e=>e.kind==='split').length,path.length,new Set(path.flatMap(e=>e.cells)).size];
}
export function cheaper(a,b){
  if(!b)return true;
  const x=cost(a),y=cost(b);
  return (x[0]-y[0]||x[1]-y[1]||x[2]-y[2])<0;
}

// Expand short case splits completely, including the siblings of every
// failed assumption. For a large proof keep a labelled example branch.
export function explain(model,cell,digit,deadline=Infinity){
  // Before a fork, propagation is deterministic but pruning may retain
  // different premises in different leaves. Merge by the unpruned order.
  const order=new WeakMap();
  const unused=new Set(),example=[];
  const sample=derive(model,cell,digit,{branch:true,order,unused,example});
  if(!sample.length)return null;
  function expand(path,choices,plan){
    const depth=choices.length;
    const atFork=e=>e.kind==='split'&&e.depth===depth;
    const fork=path.find(atFork);
    if(!fork)return ++plan.leaves>10?null:path;
    if(depth>=4||Date.now()>deadline)return null;
    const prefix=new Map(),branches=[];
    const name=cellName(fork.cells[0],model.cols||model.n);
    for(const [index,d] of fork.options.entries()){
      if(plan.leaves>=10||Date.now()>deadline)return null;
      const child=[...choices,d];
      const next=d===fork.digit?path:derive(model,cell,digit,
        {branch:true,choices:child,order,defer:plan.defer});
      if(!next.length)return null;
      const full=expand(next,child,plan);
      if(!full)return null;
      const split=full.findIndex(atFork);
      if(split<0)return null;
      for(const event of full.slice(0,split))prefix.set(order.get(event),event);
      const reason=index===0?name+' 只剩 '+fork.options.join('、')+'，先试 '+d:
        '回到 '+name+'，已排除 '+fork.options.slice(0,index).join('、')+'，再试 '+d;
      full[split].text=reason+'。';
      branches.push(...full.slice(split));
      if(prefix.size+branches.length>=110)return null;
    }
    const parent=depth?path.find(e=>e.kind==='split'&&e.depth===depth-1):path[0];
    const premise=cellName(parent.cells[0],model.cols||model.n)+'＝'+(parent.digit??digit);
    const text=name+' 的候选 '+fork.options.join('、')+' 都导致矛盾，所以'+
      (depth?'当前分支的假设 ':'最初的假设 ')+premise+' 不成立。';
    const shared=[...prefix.values()].sort((a,b)=>order.get(a)-order.get(b));
    return [...shared,...branches,{kind:'closed',depth,cells:[parent.cells[0],fork.cells[0]],text}];
  }
  // Keep a complete certificate if the alternate ordering exceeds the
  // budget. Never drop an assumption just because one leaf didn't use it.
  const complete=expand(sample,[],{leaves:0});
  if(unused.size&&Date.now()<deadline){
    const alternate=derive(model,cell,digit,{branch:true,order,defer:unused});
    if(alternate.length){
      const short=expand(alternate,[],{leaves:0,defer:unused});
      if(short&&cheaper(short,complete))return {digit,steps:short,partial:false};
    }
  }
  // A sample is explicitly one failed leaf, not a proof of its siblings.
  // Show only the assumptions and deductions supporting that leaf.
  return {digit,steps:complete||(example.length?example:sample),partial:!complete};
}

// Short creator-only lines. Unfinished enumeration leaves domains unchanged.
export function creatorLine({type,cells},n){
  const h=n===9?3:2,w=n/h;
  const box=i=>Math.floor(i/n/h)*h+Math.floor(i%n/w);
  return board=>{
    const tuple=[],keep=cells.map(()=>0);
    let budget=40000;
    function visit(k){
      if(--budget<0)return false;
      if(k===cells.length){
        let valid;
        if(type==='renban')valid=new Set(tuple).size===k&&Math.max(...tuple)-Math.min(...tuple)===k-1;
        else if(type==='between')valid=tuple.slice(1,-1).every(x=>(x-tuple[0])*(x-tuple[k-1])<0);
        else if(type==='region_sum'){
          const sums=[];
          cells.forEach((i,j)=>{
            if(!j||box(i)!==box(cells[j-1]))sums.push(0);
            sums[sums.length-1]+=tuple[j];
          });
          valid=new Set(sums).size===1;
        }else{
          const cls=tuple.map(d=>type==='modular'?(d-1)%3:Math.floor((d-1)/(n/3)));
          valid=cls.every((v,i)=>i<3||v===cls[i%3])&&new Set(cls.slice(0,3)).size===Math.min(k,3);
        }
        if(valid)tuple.forEach((d,i)=>keep[i]|=bit(d));
        return true;
      }
      for(const d of ds[board[cells[k]]]){
        tuple[k]=d;
        if(!visit(k+1))return false;
      }
      return true;
    }
    return visit(0)?keep:cells.map(i=>board[i]);
  };
}
