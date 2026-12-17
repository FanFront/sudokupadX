import {visibleRedPairs,redCenter} from './map-zipline.js';
// Local propagation for one known map sector. No solution or handwritten
// marks are passed to the search. A cutoff is always treated as possible.
import {pairRules} from './constraint-propagation.js';
import {skylineCandidates} from './variant-search.js';
const bit=d=>1<<(d-1),mask=ds=>ds.reduce((m,d)=>m|bit(d),0);
const digits=Array.from({length:512},(_,m)=>Array.from({length:9},(_,i)=>i+1).filter(d=>m&bit(d)));
const one=m=>m&&!(m&(m-1));
export function sectorModel(puzzle,progress,rules,zone){
  const {cells,groups}=zone,n=groups.length;
  const pos=new Map(cells.map((i,k)=>[i,k]));
  const localName=k=>'R'+(Math.floor(k/n)+1)+'C'+(k%n+1);
  const range=Array.from({length:n},(_,i)=>i);
  const houses=[...range.map(r=>range.map(c=>r*n+c)),...range.map(c=>range.map(r=>r*n+c)),
    ...groups.map(g=>g.map(i=>pos.get(i)))];
  const lit=i=>progress.visible[i]===true;
  const value=i=>lit(i)?Number(puzzle.cells[i].given??progress.cells[i].value)||0:0;
  const start=Uint16Array.from(cells,i=>value(i)?bit(value(i)):mask(lit(i)&&progress.proven?.[i]||digits[(1<<n)-1]));
  const links=[],eyes=[],sums=[],types=new Set(),sources=new Set(cells.filter(value));
  const pair=(a,b,test,type)=>{
    if(!pos.has(a)||!pos.has(b))return;
    const table=range.map(x=>mask(range.map(y=>y+1).filter(y=>test(x+1,y))));
    links.push([pos.get(a),pos.get(b),table,type]);types.add(type);
  };
  for(const {a,b,test,type} of pairRules(puzzle,rules)){
    if(type==='anti_knight'||lit(a)||lit(b))pair(a,b,test,type);
  }
  for(const r of rules){
    const [head,...tail]=r.cells;
    if(r.type==='hall_dot')pair(head,tail[0],(x,y)=>Math.max(x,y)!==2*Math.min(x,y),r.type);
    if(r.type==='hall_arrow')pair(head,tail[0],(x,y)=>x!==y,r.type);
    if(r.closed&&r.type==='reverse_whisper')pair(head,tail.at(-1),(x,y)=>Math.abs(x-y)<5,r.type);
    if(r.type==='map_eye'&&value(head)&&tail.every(i=>pos.has(i))&&tail.length===n){
      eyes.push([tail.map(i=>pos.get(i)),value(head)]);sources.add(head);types.add(r.type);
    }
    if(r.type==='map_book'&&r.cells.every(i=>pos.has(i))){
      const b=r.cells[r.column-1];
      r.cells.forEach((i,k)=>{
        if(i===b){if(r.inverted)start[pos.get(b)]&=~bit(r.column);return;}
        pair(b,i,(x,y)=>r.inverted?x!==k+1||y!==r.column:(x===k+1)===(y===r.column),r.type);
      });
    }
    if(['shadow_lower','greater_neighbors'].includes(r.type)&&lit(head)){
      for(const b of tail)pair(head,b,(x,y)=>r.type==='shadow_lower'?x<y:x>y,r.type);
    }
    if(r.type==='arrow'&&r.cells.every(i=>pos.has(i))&&r.cells.slice(1,-1).every(lit)&&r.cells.filter(lit).length>=2){
      sums.push(r.cells.map(i=>pos.get(i)));types.add(r.type);
    }
  }
  const intersections=[];
  for(const h of houses)for(const other of houses){
    if(h===other)continue;
    const left=h.filter(i=>!other.includes(i)),right=other.filter(i=>!h.includes(i));
    if(left.length<=n-2)intersections.push([left,right]);
  }
  const center=redCenter;
  for(const [x,y] of visibleRedPairs(puzzle,progress)){
    if([center,x,y].every(i=>lit(i)&&pos.has(i))){
      sums.push([center,x,y].map(i=>pos.get(i)));types.add('zipline');
    }
  }
  // Wrap clue above the Hall: two other completed rays identify the
  // crust digits. For 19, only a few interior digit sets are possible.
  const wrap=lit(563)&&value(1646)&&value(1647)&&pos.has(613)&&pos.has(1013);
  const line=wrap?Array.from({length:9},(_,k)=>pos.get(613+50*k)):[];
  const crust=bit(value(1646))|bit(value(1647));
  const sets=wrap?digits.map((_,m)=>m).filter(m=>!(m&crust)&&digits[m].reduce((a,b)=>a+b,0)===19):[];
  if(wrap){types.add('sandwich');sources.add(563);sources.add(1646);sources.add(1647);}
  const coins=rules.find(r=>r.type==='map_coins')?.cells||[];
  const local=coins.filter(i=>pos.has(i)&&lit(i)).map(i=>pos.get(i));
  const quotas=Array.from({length:10},(_,d)=>d);
  for(const i of coins)if(!pos.has(i)&&value(i))quotas[value(i)]--;
  if(local.length)types.add('map_coins');
  const cache=new Map();
  const trace=cells.map(()=>[]);
  function propagate(board,record=false){
    let rule;

    let changed=true;
    function cut(k,m){
      const next=board[k]&m;
      if(next!==board[k]){
        if(record)trace[k].push(rule+'排除 '+digits[board[k]&~next].join('、'));
        board[k]=next;changed=true;
      }
      return next;
    }
    while(changed){
      changed=false;
      for(const [idx,h] of houses.entries()){
        rule='第 '+(idx%n+1)+[' 行',' 列',' 宫'][Math.floor(idx/n)];
        let used=0;
        for(const k of h)if(one(board[k])){
          if(used&board[k])return '同组出现重复的 '+digits[board[k]][0];
          used|=board[k];
        }
        for(const k of h)if(!one(board[k])&&!cut(k,~used))return '格内没有候选数';
        for(let d=1;d<=n;d++)if(!(used&bit(d))){
          let last=-1;
          for(const k of h)if(board[k]&bit(d)){if(last>=0){last=-2;break;}last=k;}
          if(last===-1)return '第 '+(idx%n+1)+[' 行',' 列',' 宫'][Math.floor(idx/n)]+' 无处填 '+d;
          if(last>=0)cut(last,bit(d));
        }
      }
      // Two complete houses contain the same digits. When most cells
      // overlap, their two non-overlapping ends must be permutations.
      rule='行列与宫的交集';
      for(const [left,right] of intersections){
        let union=0;
        for(const k of left)union|=board[k];
        if(digits[union].length<left.length)return '交叠区域的可用数字不足';
        for(const k of right)if(!cut(k,union))return '行列与宫的交集无法补齐';
      }
      for(const [a,b,table,type] of links){
        rule=labels[type]||'相邻线索';
        let x=0,y=0;
        for(const d of digits[board[a]])if(table[d-1]&board[b]){
          x|=bit(d);y|=table[d-1];
        }
        if(!cut(a,x)||!cut(b,y))return rule+'在 '+localName(a)+' 与 '+localName(b)+' 之间没有可行配对';
      }
      rule='求和关系';
      for(const [head,...shaft] of sums){
        const support=shaft.map(()=>0),path=[];
        let valid=0;
        function visit(j,s){
          if(s>n)return;
          if(j===shaft.length){
            if(board[head]&bit(s)){valid|=bit(s);path.forEach((d,k)=>support[k]|=bit(d));}
            return;
          }
          for(const d of digits[board[shaft[j]]]){path[j]=d;visit(j+1,s+d);}
        }
        visit(0,0);
        if(!cut(head,valid)||shaft.some((i,k)=>!cut(i,support[k])))return '箭杆之和无法等于圆圈';
      }
      if(local.length){
        rule='硬币数量上限';
        const left=quotas.slice();
        for(const i of local)if(one(board[i])&&--left[digits[board[i]][0]]<0)
          return '同号硬币数量超过上限';
        let allowed=0;
        for(let d=1;d<=n;d++)if(left[d])allowed|=bit(d);
        for(const i of local)if(!one(board[i])&&!cut(i,allowed))return '硬币没有可用数字';
      }
      if(wrap){
        rule='卷饼夹和';
        const support=Array(9).fill(0);
        for(const m of sets)for(let a=0,b=digits[m].length+1;b<9;a++,b++){
          const allowed=line.map((k,j)=>board[k]&(j===a||j===b?crust:
            j>a&&j<b?m:511&~(crust|m)));
          if(allowed.includes(0)||allowed.reduce((x,y)=>x|y,0)!==511)continue;
          allowed.forEach((v,j)=>support[j]|=v);
        }
        if(line.some((k,j)=>!cut(k,support[j])))return '卷饼两端之间无法凑出 19';
      }
      for(const [ray,count] of eyes){
        rule='眼睛视线';
        const key=count+':'+ray.map(k=>board[k]).join(',');
        if(!cache.has(key))cache.set(key,skylineCandidates(ray,count,ray.map(k=>digits[board[k]]))?.map(mask));
        const support=cache.get(key);
        if(!support)return '视线无法恰好看到 '+count+' 个数字';
        ray.forEach((k,j)=>cut(k,support[j]));
      }
    }
    return null;
  }
  function trial(base,k,d,limit=64){
    const board=base.slice();board[k]=bit(d);
    let nodes=0;
    function reject(b){
      if(++nodes>limit)return null;
      const reason=propagate(b);
      if(reason)return reason;
      let best=-1;
      for(let i=0;i<b.length;i++)if(!one(b[i])&&(best<0||digits[b[i]].length<digits[b[best]].length))best=i;
      if(best===-1)return null;
      const reasons=new Set();
      for(const v of digits[b[best]]){
        const next=b.slice();next[best]=bit(v);
        const why=reject(next);
        if(!why)return null;
        reasons.add(why);
      }
      return reasons.size===1?[...reasons][0]:'所有分支均与本区约束冲突';
    }
    const reason=reject(board);
    return {reason,nodes};
  }
  return {trace,start,propagate,trial,digits,types,sources,lit,value};
}

const labels={map_coins:"硬币计数",sandwich:"卷饼夹和",hall_arrow:'颠倒箭头',hall_dot:'颠倒黑点',reverse_thermo:'逆温度计',zipline:"红线对称和",map_eye:'眼睛视线',map_book:'书本索引',anti_knight:'禁马',thermo:'温度计',
  whisper:'耳语线',reverse_whisper:'颠倒耳语线',shadow_lower:'暗格',greater_neighbors:'颠倒暗格',
  arrow:'箭头',kropki:'黑点'};
// Never discard a contradictory sector and then use a neighbour to
// recommend another digit in their intersection.
export function mapPlans(puzzle,progress,rules){
  const plans=[];
  for(const zone of rules.filter(r=>r.type==='map_grid')){
    const {cells,fogEntries,name}=zone;
    const open=cells.filter(i=>progress.visible[i]&&!progress.cells[i].value&&!puzzle.cells[i].given);

    const {trace,start,propagate,trial,digits,types,sources,lit}=sectorModel(puzzle,progress,rules,zone);
    const board=start.slice();
    const conflict=propagate(board,true);
    if(conflict)return {conflict,name,cells};
    const targets=[...new Set([...fogEntries.filter(i=>!progress.cells[i]?.value&&!puzzle.cells[i]?.given),...open])]
      .map(i=>cells.indexOf(i)).sort((a,b)=>digits[board[a]].length-digits[board[b]].length);
    plans.push({trace,propagate,cells,fogEntries,name,board,start,targets,trial,digits,types,sources,lit});
  }
  // Overlap cells must satisfy both sectors. Exchange supported domains
  // until stable before spending the contradiction budget.
  const membership=new Map();
  for(const plan of plans)plan.cells.forEach((i,k)=>{
    if(!membership.has(i))membership.set(i,[]);
    membership.get(i).push([plan,k]);
  });
  for(let pass=0;pass<12;pass++){
    const touched=new Set();
    for(const group of membership.values())if(group.length>1){
      const shared=group.reduce((m,[p,k])=>m&p.board[k],511);
      if(!shared)return {conflict:'重叠格没有共同候选数',name:group.map(([p])=>p.name).join('与'),
        cells:[group[0][0].cells[group[0][1]]]};
      for(const [p,k] of group)if(p.board[k]!==shared){
        p.trace[k].push('重叠分区排除 '+digits[p.board[k]&~shared].join('、'));
        p.board[k]=shared;touched.add(p);
      }
    }
    if(!touched.size)break;
    for(const p of touched){
      const conflict=p.propagate(p.board,true);
      if(conflict)return {conflict,name:p.name,cells:p.cells};
    }
  }
  return {plans};
}

export function mapSearch(plans,limit=64){
  let budget=1700;
  for(const simple of [true,false]){
    let best=null;
    for(const {trace,cells,name,board,start,targets,trial,digits,types,sources,lit} of plans){
      for(const k of targets){
        const ds=digits[board[k]],cell=cells[k];
        if(simple!==(ds.length===1)||budget<=0)continue;
        const rejected=[],keep=[];
        let cost=0;
        for(const d of ds){
          if(simple){keep.push(d);break;}
          const {reason,nodes}=trial(board,k,d,Math.min(limit,budget));
          budget-=nodes;
          if(reason){rejected.push('若填 '+d+'，'+reason);cost+=nodes;}
          else keep.push(d);
          if(keep.length>1)break;
        }
        if(keep.length!==1||best&&cost>=best.cost)continue;
        const before=digits[start[k]];
        const constraints=[...types].map(t=>labels[t]).filter(Boolean);
        const reason=(trace[k].length?name+'内，'+trace[k].join('，')+'。':name+'内先检查每行、列、宫中各数字的可用位置'+
          (constraints.length?'，再结合已解锁的'+constraints.join('、') :'')+'。')+
          (rejected.length?'剩余候选为 '+ds.join('、')+'。'+rejected.join('。')+'。':'')+
          '逐轮排除后，只剩 '+keep[0]+'。';
        const step={method:'map_search',cell,before,remaining:keep,removed:before.filter(d=>d!==keep[0]),
          level:4,adventure:true,fogEntry:!lit(cell),placement:true,sources:[...sources],reason};
        if(simple)return step;
        best={cost,step};
      }
    }
    if(best)return best.step;
  }
  return null;
}
