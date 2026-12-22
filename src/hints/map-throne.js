import {lowerTurn,upperTurn,rightTurn,whisperDigit,cornerDigit,lookoutDigit} from './throne-whisper.js';
import {throneLayouts,local,nextOutline,square,sums,dots} from './throne-layout.js';
const range=n=>Array.from({length:n},(_,i)=>i);
const rows=range(11).map(r=>range(11).map(c=>235+50*r+c));
const cols=range(11).map(c=>rows.map(r=>r[c]));
const eyes=[rows[1],cols[9],rows[6].slice().reverse()];
const books=[340,640,493,487];
const digits=range(512).map(m=>range(9).map(j=>j+1).filter(d=>m&(1<<(d-1))));
const bit=d=>1<<(d-1);

function model(tops){
  const boxes=tops.map(square);
  const cells=boxes.flat(),inBox=i=>cells.includes(i);
  const houses=[...boxes,...[...rows,...cols].map(a=>a.filter(inBox)).filter(a=>a.length)];
  // A complete house must contain each digit. All remaining positions
  // in the intersection exclude that digit elsewhere in the other house.
  const houseName=h=>boxes.includes(h)?local(h[0])+' 起始的宫':
    h[0]%50===h[1]%50?'厅内第 '+(h[0]%50-34)+' 列':'厅内第 '+(Math.floor(h[0]/50)-3)+' 行';
  const locks=houses.filter(h=>h.length===9).flatMap(h=>houses.filter(t=>t!==h)
    .map(t=>({h,inside:h.filter(i=>t.includes(i)),outside:t.filter(i=>!h.includes(i))}))
    .filter(l=>l.inside.length>1&&l.outside.length));
  const links=[];
  function pair(a,b,test,label){
    links.push([a,b,label,range(10).map(d=>digits[511].reduce((m,e)=>test(d,e)?m|bit(e):m,0))]);
  }
  for(const [a,b] of dots)pair(a,b,(x,y)=>x===2*y||y===2*x,'黑点两端成两倍');
  for(const [j,line] of [[492,491,440,390],[389,438,487,538,589,640,591,542,493],
    [441,392,343,294]].entries()){
    const path=line.filter(inBox);
    for(let k=1;k<path.length;k++)pair(path[k-1],path[k],j?(x,y)=>Math.abs(x-y)>=5:(x,y)=>x<y,j?'耳语相邻差至少 5':'温度计严格递增');
  }
  const initial=new Uint16Array(750);
  for(const i of cells)initial[i]=511;
  for(const i of books){
    const n=i%50-34;
    for(let x=1;x<=9;x++){
      const j=i+x-n;
      if(!inBox(j))initial[i]&=~bit(x);
      else if(i!==j)pair(i,j,(a,b)=>(a===x)===(b===n),'书本指向本行数字 '+n+' 所在列');
    }
  }
  const totals=sums.map(a=>a.filter(inBox));
  const order=[...new Set([...sums.flat(),...books,...links.flatMap(x=>x.slice(0,2)),...cells])].filter(inBox);
  function propagate(m,events){
    let source,label;
    function conflict(reason){
      events?.push({kind:'conflict',cells:source,text:label+'，'+reason+'。'});
      return false;
    }
    let changed=true;
    while(changed){
      changed=false;
      function narrow(i,v){
        if(!v){
          if(!source.includes(i))source=[i,...source];
          return conflict(local(i)+' 无候选');
        }
        if(m[i]!==v){
          events?.push({kind:'deduction',cells:[i,...source.filter(j=>j!==i)],before:m[i],after:v,
            text:label+'。'+local(i)+' 从 '+digits[m[i]].join('、')+' 缩小到 '+digits[v].join('、')+'。'});
          changed=true;m[i]=v;
        }
        return v!==0;
      }
      for(const house of houses){
        source=house;
        label=houseName(house)+'不能重复'+(house.length===9?'，且要用齐 1～9':'');
        let fixed=0,seen=0,multi=0;
        for(const i of house){
          const v=m[i];
          if(!(v&(v-1))){
            if(!v)return conflict(local(i)+' 无候选');
            if(fixed&v){
              source=[house.find(j=>m[j]===v),i];
              return conflict(source.map(local).join(' 和 ')+' 都只能填 '+digits[v][0]);
            }
            fixed|=v;
          }
          multi|=seen&v;seen|=v;
        }
        if(house.length===9&&seen!==511)return conflict('无处填 '+digits[511^seen].join('、'));
        for(const i of house){
          const v=m[i];
          if(!(v&(v-1)))continue;
          const only=house.length===9?v&~multi:0;
          if(only&(only-1)){
            source=house;
            label=houseName(house)+' 需要填齐 1～9';
            return conflict(digits[only].join('、')+' 都只能放在 '+local(i));
          }
          if(!only&&!(v&fixed))continue;
          source=only?house:house.filter(j=>(m[j]&v&fixed)&&digits[m[j]].length===1);
          label=houseName(house)+(only?' 只有 '+local(i)+' 能填 '+digits[only][0]:
            ' 已有 '+source.map(j=>local(j)+'＝'+digits[m[j]][0]).join('、'));
          if(!narrow(i,only||v&~fixed))return false;
        }
      }
      for(const {h,inside,outside} of locks){
        let locked=511;
        for(const i of h)if(!inside.includes(i))locked&=~m[i];
        if(!locked)continue;
        for(const i of outside){
          if(!(m[i]&locked))continue;
          const excluded=m[i]&locked;
          source=h.filter(j=>!inside.includes(j));
          label=houseName(h)+' 中，'+digits[excluded].join('、')+' 只能落在 '+
            inside.map(local).join('、')+'，'+local(i)+' 能看到这几格';
          if(!narrow(i,m[i]&~locked))return false;
        }
      }
      for(const [a,b,rule,table] of links){
        source=[a,b];label=local(a)+' 与 '+local(b)+' 的'+rule;
        let x=0,y=0;
        for(const d of digits[m[a]]){
          const support=table[d]&m[b];
          if(support){x|=bit(d);y|=support;}
        }
        if(!narrow(a,x)||!narrow(b,y))return false;
      }
      for(const terms of totals){
        const [h,a,b,c]=terms;
        source=terms;label=(h===490?'箭头':'红线')+'要求 '+local(h)+'＝'+terms.slice(1).map(local).join('＋');
        if(c){
          let u=0,v=0,w=0,z=0;
          for(const d of digits[m[a]])for(const e of digits[m[b]]){
            if(d===e)continue;
            const other=(m[h]>>(d+e))&m[c]&~(bit(d)|bit(e));
            if(other){u|=other<<(d+e);v|=bit(d);w|=bit(e);z|=other;}
          }
          if(!narrow(h,u)||!narrow(a,v)||!narrow(b,w)||!narrow(c,z))return false;
          continue;
        }
        if(!b){
          const v=m[h]&m[a];
          if(!narrow(h,v)||!narrow(a,v))return false;
          continue;
        }
        let u=0,v=0,w=0;
        for(const d of digits[m[a]]){
          const other=(m[h]>>d)&m[b];
          if(other){u|=other<<d;v|=bit(d);w|=other;}
        }
        if(!narrow(h,u)||!narrow(a,v)||!narrow(b,w))return false;
      }
      for(const ray of eyes){
        const line=ray.filter(inBox);
        // A state encodes (visible count, greatest height). Backtrack through
        // all prefixes that can end with exactly three visible buildings.
        source=line;label='从 '+local(line[0])+' 看去，恰好三次出现比此前更大的数';
        let possible=new Set([0]);
        const layers=[];
        for(const i of line){
          const next=new Set();
          layers.push(possible);
          for(const id of possible)for(const d of digits[m[i]]){
            const max=id%10,count=Math.floor(id/10)+(d>max);
            if(count<=3&&(count===3||d!==9))next.add(10*count+Math.max(max,d));
          }
          possible=next;
        }
        possible=new Set([...possible].filter(x=>x>=30&&(line.length<9||x===39)));
        for(let k=line.length-1;k>=0;k--){
          const prev=new Set(),i=line[k];
          let mask=0;
          for(const id of layers[k])for(const d of digits[m[i]]){
            const max=id%10,count=Math.floor(id/10)+(d>max);
            if(possible.has(count*10+Math.max(d,max))){mask|=bit(d);prev.add(id);}
          }
          possible=prev;
          if(!narrow(i,mask))return false;
        }
      }
    }
    return true;
  }
  const peers=new Map(cells.map(i=>[i,new Set(houses.filter(h=>h.includes(i)).flat())]));
  return {tops,cells,initial,propagate,order,houses,houseName,peers};
}

// Explore every branch needed to reject a layout. Never use a partial
// traversal as evidence. Keep the fork points for the proof player.
function examine(plan,read,limit){
  const {initial,order,propagate,tops}=plan;
  const board=initial.slice(),steps=[],solutions=[];
  for(const i of books){
    if(initial[i]===511)continue;
    const gaps=digits[511^initial[i]];
    steps.push({kind:'deduction',cells:[i,...gaps.map(x=>i+x-(i%50-34))],before:511,after:initial[i],
      text:local(i)+' 的书本数字要指向本行有数的列。第 '+gaps.join('、')+' 列在宫外，故只保留 '+digits[initial[i]].join('、')+'。'});
  }
  for(const i of rows.flat()){
    if(read(i)==null)continue;
    board[i]&=bit(Number(read(i)));
    if(!board[i]){
      steps.push({kind:'conflict',cells:[i],text:local(i)+(initial[i]?' 的已填数字与书本索引冲突。':' 已填数，不能落在宫外。')});
      return {steps,solutions};
    }
  }
  let nodes=0;
  function visit(m,depth){
    if(++nodes>limit)return false;
    if(!propagate(m,steps))return true;
    let best,size=10;
    for(const i of order){
      const n=digits[m[i]].length;
      if(n>1&&n<size){size=n;best=i;}
    }
    if(!best){
      steps.push({kind:'deduction',cells:[order[0]],text:'本支的 81 格均已确定，所有线索都成立。'});
      solutions.push(m);return solutions.length===1;
    }
    for(const d of digits[m[best]]){
      steps.push({kind:'split',depth,cells:[best],digit:d,text:local(best)+' 剩 '+digits[m[best]].join('、')+'，本支取 '+d+'。'});
      const copy=m.slice();copy[best]=bit(d);
      if(!visit(copy,depth+1))return false;
    }
    steps.push({kind:'closed',depth,cells:[best],text:local(best)+' 的 '+size+' 个分支已逐一检查。'});
    return true;
  }
  if(!visit(board,0))return null;
  return {board,solutions,steps,tops};
}

function relevant(events,targets){
  // Walk straight-line deductions backwards. Keep previous reductions
  // of each prerequisite, and never slice across alternative branches.
  if(events.some(e=>e.kind==='split'))return events;
  const needed=new Set(targets),result=[];
  for(let j=events.length-1;j>=0;j--){
    const e=events[j];
    if(e.kind!=='conflict'&&(!e.after||!needed.has(e.cells[0])))continue;
    result.push(e);
    for(const i of e.cells)needed.add(i);
  }
  return result.reverse();
}

// Collapse successive domain changes for reading. Each individual
// reduction remains available via the proof player's 逐格 toggle.
function compact(events){
  const steps=[];
  for(let i=0;i<events.length;){
    if(events[i].kind!=='deduction'){steps.push(events[i++]);continue;}
    const batch=[];
    while(events[i]?.kind==='deduction'&&batch.length<12)batch.push(events[i++]);
    const last=batch.at(-1);
    steps.push(batch.length===1?last:{kind:'deduction',cells:batch.map(e=>e.cells[0]),batch,
      text:'连续缩减 '+batch.length+' 次候选，可点「逐格」查看依据。最后一步为'+last.text});
  }
  return steps;
}

// Rank visible singles before reusing the constraint solver's trace.
// Only written digits can exclude a position here, never a pencil mark.
function visibleSingle({houses,houseName,cells,peers},read){
  const options=[];
  for(const h of houses){
    if(h.length!==9)continue;
    const open=h.filter(i=>read(i)==null);
    for(let d=1;d<=9;d++){
      if(h.some(i=>Number(read(i))===d))continue;
      const possible=open.filter(i=>![...peers.get(i)].some(j=>Number(read(j))===d));
      if(possible.length!==1)continue;
      const [cell]=possible,blocked=open.filter(i=>i!==cell);
      const witnesses=[];
      while(blocked.length){
        const hits=j=>blocked.filter(i=>peers.get(i).has(j));
        const best=cells.filter(j=>Number(read(j))===d).sort((a,b)=>hits(b).length-hits(a).length)[0];
        witnesses.push(best);
        for(const i of hits(best))blocked.splice(blocked.indexOf(i),1);
      }
      options.push({h,open,cell,d,witnesses,cost:open.length+2*witnesses.length});
    }
  }
  // A cell may see all eight other digits across different houses.
  for(const cell of cells){
    if(read(cell)!=null)continue;
    const byDigit=new Map();
    for(const j of peers.get(cell))if(read(j)!=null)byDigit.set(Number(read(j)),j);
    if(byDigit.size!==8)continue;
    const d=digits[511].find(v=>!byDigit.has(v));
    const witnesses=[...byDigit.values()].sort((a,b)=>read(a)-read(b));
    options.push({cell,d,witnesses,cost:8});
  }
  if(!options.length){
    // A locked digit in the intersection can eliminate a position
    // without propagating unrelated candidates through the board.
    for(const h of houses.filter(h=>h.length===9)){
      const open=h.filter(i=>read(i)==null);
      if(open.length!==2)continue;
      for(const d of digits[511].filter(d=>!h.some(i=>Number(read(i))===d))){
        for(const other of houses.filter(t=>t.length===9&&!t.some(i=>Number(read(i))===d))){
          const possible=other.filter(i=>read(i)==null&&![...peers.get(i)].some(j=>Number(read(j))===d));
          if(possible.length<2)continue;
          for(const excluded of open){
            if(other.includes(excluded)||!possible.every(i=>peers.get(i).has(excluded)))continue;
            const cell=open.find(i=>i!==excluded);
            const blockers=[...new Set(other.filter(i=>read(i)==null&&!possible.includes(i))
              .map(i=>[...peers.get(i)].find(j=>Number(read(j))===d)))];
            const conclusion=local(cell)+' 填 '+d+'。';
            const first=houseName(other)+'里，'+d+' 只能在 '+possible.map(local).join('、')+'。';
            const last=houseName(h)+'只空两格。'+local(excluded)+' 能看到这些位置，所以 '+conclusion;
            return {method:'map_throne',cell,level:4,adventure:true,placement:true,before:[],removed:[],
              guidePrompt:'先看'+houseName(other)+'的空格。',sources:[...possible,...blockers,excluded],remaining:[d],reason:first+last,
              walks:[{region:[cell],label:'锁定位置',conclusion,steps:[
                {kind:'deduction',cells:[...possible,...blockers],text:(blockers.length?blockers.map(local).join('、')+' 已有 '+d+'。':'')+first},
                {kind:'deduction',cells:[cell,excluded,...possible],text:last}
              ]}]};
          }
        }
      }
    }
  }
  if(!options.length)return;
  const {h,open,cell,d,witnesses}=options.sort((a,b)=>a.cost-b.cost)[0];
  const label=h?houseName(h):"行、列和宫";
  const conclusion=local(cell)+' 填 '+d+'。';
  const text=!h?'同行、同列或同宫已出现 '+witnesses.map(read).join('、')+'。':witnesses.length?label+'还缺 '+d+'。'+witnesses.map(local).join('、')+' 已有 '+d+'，排除其他空格。':label+'只剩一个空格，缺少 '+d+'。';
  const sources=!h?witnesses:witnesses.length?[...witnesses,...open.filter(i=>i!==cell)]:h.filter(i=>i!==cell);
  return {method:'map_throne',cell,level:4,adventure:true,placement:true,before:[],removed:[],
    guidePrompt:h?'看'+label+'还缺哪些数。':'合看同一行、列和宫里已经出现的数。',sources,remaining:[d],reason:text+conclusion,
    walks:[{region:[cell],label:'宫内或行列唯一位置',conclusion,steps:[
      {kind:'deduction',cells:[cell,...sources],text:text+conclusion}
    ]}]};
}

let plans;
export function throneHint(p,g,limit=100000){
  const read=i=>p.cells[i].given??g.cells[i].value;
  if(![151,156,201,206,251,301,351,501].every(i=>g.visible[i])||
    !rows.flat().every(i=>g.visible[i]&&(read(i)==null||/^[1-9]$/.test(read(i))))||
    ![194,284,546].every(i=>g.visible[i]&&Number(read(i))===3))return;
  plans??=throneLayouts().map(model);
  const compatible=plans.filter(plan=>rows.flat().every(i=>read(i)==null||plan.initial[i]));
  if(!compatible.length||compatible.every(plan=>plan.cells.every(i=>read(i)!=null)))return;
  // R7C4 and R9C6 cannot be whisper neighbours. Only layouts
  // covering R8C5 survive, regardless of the three top offsets.
  const lower=plans.filter(x=>x.cells.includes(589));
  if(!lower.some(plan=>compatible.includes(plan)))return;
  const first=nextOutline(lower.map(x=>x.tops),g,{7:lowerTurn});
  if(first)return first;
  // Independently check the player's entries. Search traces from
  // rejected offsets never become prerequisites for an outline.
  const valid=[];
  for(const plan of lower){
    const result=examine(plan,read,limit);
    if(!result)return;
    if(result.solutions.length)valid.push(result);
  }
  if(valid.length!==1)return;
  const [{tops,board,solutions:[solution],steps}]=valid;
  const digit=whisperDigit(read,solution);
  if(digit)return digit;
  const outline=nextOutline([tops],g,{0:upperTurn,2:rightTurn});
  if(outline&&outline.group[0]!==tops[2])return outline;
  const corner=cornerDigit(read,solution);
  if(corner)return corner;
  if(outline)return outline;

  const single=visibleSingle(lower.find(x=>x.tops===tops),read);
  if(single)return single;
  const lookout=lookoutDigit(read,solution);
  if(lookout)return lookout;
  const split=steps.findIndex(e=>e.kind==='split');
  const direct=split<0?steps:steps.slice(0,split);
  const last=direct.find(e=>e.after===solution[e.cells[0]]&&read(e.cells[0])==null);
  const cell=last?.cells[0]??steps.find(e=>e.kind==='split')?.cells[0];
  if(cell==null)return;
  const remaining=digits[solution[cell]];
  const reason=last?.text??(local(cell)+' 有候选 '+digits[board[cell]].join('、')+
    '。逐一检验这些分支，只有 '+remaining[0]+' 能同时满足宫界、视线与线索。');
  const events=last?direct.slice(0,direct.indexOf(last)+1):steps;
  const walks=[{region:[cell],label:'数字依据',conclusion:local(cell)+' 填 '+remaining[0]+'。',
    steps:[{kind:'deduction',cells:[cell],text:'从已确定的宫界和已填数字出发，逐步缩减候选。'},...compact(relevant(events,[cell]))]}];
  return {method:'map_throne',cell,level:4,adventure:true,placement:true,before:[],removed:[],
    sources:last?.cells.slice(1)??[194,284,546],remaining,reason,walks};
}
