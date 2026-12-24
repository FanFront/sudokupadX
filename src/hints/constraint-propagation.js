// Visible, authored-constraint deduction. Nothing from player center/corner
// marks enters candidate domains. A constraint propagates only supported
// values, then verified all-different houses can use the strengthened domains.
// This supports arbitrary naked N-tuples and forced digits in a sum group.
import {uniqueSumMandatory,renbanMandatory} from './domain-propagation.js';
const unique=a=>[...new Set(a)];
const digits=n=>Array.from({length:n},(_,i)=>i+1);
const visible=(progress,i)=>progress.visible?.[i]!==false;
const noteSet=cell=>new Set((cell?.center?.length?cell.center:cell?.corner||[])
  .map(Number).filter(x=>Number.isInteger(x)&&x>=1&&x<=9));
const POP=Uint8Array.from({length:512},(_,m)=>{let c=0,x=m;while(x){x&=x-1;c++;}return c;});
const DIGITS_OF=Array.from({length:512},(_,m)=>Array.from({length:9},(_,i)=>i+1).filter(d=>m&(1<<(d-1))));
const toMask=arr=>arr.reduce((m,d)=>m|(1<<(d-1)),0);
const ctz=m=>31-Math.clz32(m&-m);
function sumsPossible(lists,limit,exclude=0){
  let sums=new Set([0]);
  for(const list of lists){
    const next=new Set();
    for(const s of sums)for(const d of list){
      if(d===exclude)continue;
      if(s+d<=limit)next.add(s+d);
    }
    sums=next;
    if(!sums.size)break;
  }
  return sums;
}
function sumSupports(lists,goal){
  if(!Number.isInteger(goal)||goal<0||lists.some(list=>!list.length))
    return null;
  const pref=[new Set([0])],suff=Array(lists.length+1);
  for(const list of lists){
    const next=new Set();
    for(const s of pref.at(-1))for(const d of list)
      if(s+d<=goal)next.add(s+d);
    pref.push(next);
  }
  if(!pref.at(-1).has(goal))return null;
  suff[lists.length]=new Set([0]);
  for(let i=lists.length-1;i>=0;i--){
    const next=new Set();
    for(const s of suff[i+1])for(const d of lists[i])
      if(s+d<=goal)next.add(s+d);
    suff[i]=next;
  }
  return lists.map((list,i)=>new Set(list.filter(d=>
    [...pref[i]].some(s=>suff[i+1].has(goal-s-d)))));
}
export function pairRules(puzzle,rules){
  const {rows,cols}=puzzle,pairs=[];
  let typeName;
  function pair(a,b,test){
    if(Number.isInteger(a)&&Number.isInteger(b)&&a!==b)
      pairs.push({a,b,test,type:typeName});
  }
  for(const rule of rules){
    const {type,cells}=rule;
    typeName=type;
    if(type==='odd'||type==='even')continue;
    if(type==='kropki'&&cells.length===2){
      pair(...cells,rule.dot==='white'
        ?(a,b)=>Math.abs(a-b)===1:(a,b)=>Math.max(a,b)===2*Math.min(a,b));
    }else if(type==='xv'&&cells.length===2){
      pair(...cells,(a,b)=>a+b===rule.sum);
    }else if(type==='inequality'&&cells.length===2){
      pair(...cells,(a,b)=>a<b);
    }else if(type==='clone'){
      for(let j=1;j<rule.groups.length;j++)
        for(let k=0;k<rule.groups[0].length;k++)
          pair(rule.groups[0][k],rule.groups[j][k],(a,b)=>a===b);
    }else if(type==='palindrome'){
      for(let j=0;j<Math.floor(cells.length/2);j++)
        pair(cells[j],cells[cells.length-1-j],(a,b)=>a===b);
    }else if(['thermo','reverse_thermo','whisper','reverse_whisper',
      'parity_line','prime_sum'].includes(type)){
      for(let j=1;j<cells.length;j++){
        const test=type==='thermo'?(a,b)=>a<b:
          type==='reverse_thermo'?(a,b)=>a>b:
          type==='whisper'?(a,b)=>Math.abs(a-b)>=5:
          type==='reverse_whisper'?(a,b)=>Math.abs(a-b)<5:
          type==='parity_line'?(a,b)=>a%2!==b%2:
          (a,b)=>[2,3,5,7,11,13,17].includes(a+b);
        pair(cells[j-1],cells[j],test);
      }
    }else if(['anti_king','anti_knight','lava','anti_xv',
      'anti_knight_anchors','anti_whisper_anchors','anti_kropki_black']
      .includes(type)){
      const group=new Set(cells);
      const jumps=type.includes('knight')?
        [[1,2],[1,-2],[-1,2],[-1,-2],[2,1],[2,-1],[-2,1],[-2,-1]]:
        type==='anti_king'?[[1,1],[1,-1],[-1,1],[-1,-1]]:
        [[0,1],[0,-1],[1,0],[-1,0]];
      const test=type==='lava'?(a,b)=>Math.abs(a-b)>=2:
        type==='anti_xv'?(a,b)=>a+b!==5&&a+b!==10:
        type==='anti_whisper_anchors'?(a,b)=>Math.abs(a-b)<5:
        type==='anti_kropki_black'
          ?(a,b)=>Math.max(a,b)!==2*Math.min(a,b):
          (a,b)=>a!==b;
      for(const a of cells){
        const r=Math.floor(a/cols),c=a%cols;
        for(const [dr,dc] of jumps){
          const rr=r+dr,cc=c+dc,b=rr*cols+cc;
          if(rr<0||rr>=rows||cc<0||cc>=cols)continue;
          if(!['anti_knight_anchors','anti_whisper_anchors'].includes(type)
            &&!group.has(b))continue;
          pair(a,b,test);
        }
      }
    }
  }
  return pairs;
}

const PAIR_TABLE_CACHE=new Map();
function compilePairTable(test){
  const rows=new Uint16Array(9);
  const colRows=new Uint16Array(9);
  for(let a=1;a<=9;a++){
    let r=0;
    for(let b=1;b<=9;b++){
      if(test(a,b)){
        r|=1<<(b-1);
        colRows[b-1]|=1<<(a-1);
      }
    }
    rows[a-1]=r;
  }
  const key=rows.join(',');
  let table=PAIR_TABLE_CACHE.get(key);
  if(table)return table;
  const fwd=new Uint16Array(512);
  const rev=new Uint16Array(512);
  for(let m=1;m<512;m++){
    const lsb=m&-m;
    const idx=ctz(lsb);
    fwd[m]=fwd[m^lsb]|rows[idx];
    rev[m]=rev[m^lsb]|colRows[idx];
  }
  table={fwd,rev};
  PAIR_TABLE_CACHE.set(key,table);
  return table;
}

export function findCombinedConstraintHint(puzzle,progress,layout,state,rules,tier=4,focus=-1){
  if(tier<2)return null;
  const total=puzzle.rows*puzzle.cols,cols=puzzle.cols;
  const {houses,domains}=layout;
  const {values,candidates:baseline}=state;
  const bound=Array.from({length:total},(_,i)=>{
    if(!visible(progress,i)||!domains[i]&&!values[i])return null;
    return values[i]?[values[i]]:baseline[i]?[...baseline[i]]:null;
  });
  const boundMask=new Uint16Array(total);
  for(let i=0;i<total;i++)if(bound[i])boundMask[i]=toMask(bound[i]);
  const houseList=houses.filter(h=>h.cells.length>=2&&h.cells.length<=12);
  const localRules=rules.filter(r=>r.cells.every(i=>visible(progress,i)&&bound[i]));
  const relevant=localRules.filter(r=>
    ['arrow','killer','little_killer','xv','kropki','thermo','renban',
      'whisper','odd','even','clone','inequality','parity_line',
      'anti_knight_anchors','anti_kropki_black','lava'].includes(r.type));
  if(!relevant.length&&!houseList.some(h=>h.cells.length>=4))return null;
  const noteCache=new Map();
  const hasNote=i=>{
    let s=noteCache.get(i);
    if(!s){s=noteSet(progress.cells[i]);noteCache.set(i,s);}
    return s;
  };
  let invalid=false,changed=false;
  function restrictMask(i,keepMask){
    const prev=boundMask[i];
    if(!prev)return false;
    const next=prev&keepMask;
    if(!next){invalid=true;return false;}
    if(next===prev)return false;
    boundMask[i]=next;
    bound[i]=DIGITS_OF[next];
    changed=true;
    return true;
  }
  function restrict(i,supported){
    const prior=bound[i];
    if(!prior)return false;
    const keep=prior.filter(d=>supported.has(d));
    if(!keep.length){invalid=true;return false;}
    if(keep.length===prior.length)return false;
    bound[i]=keep;
    boundMask[i]=toMask(keep);
    changed=true;
    return true;
  }
  // Conservative fixed-point propagation. We do not use unvalidated center
  // pencil marks as premises and do not run speculative solution search.
  const pairs=pairRules(puzzle,localRules);
  const fnCache=new Map();
  const compiledPairs=pairs.map(p=>{
    let tbl=fnCache.get(p.test);
    if(!tbl){tbl=compilePairTable(p.test);fnCache.set(p.test,tbl);}
    return {a:p.a,b:p.b,fwd:tbl.fwd,rev:tbl.rev};
  });
  let earliestSupported=null;
  for(let pass=0;pass<8;pass++){
    changed=false;
    for(const r of localRules){
      if(r.type==='odd'||r.type==='even'){
        for(const i of r.cells)restrictMask(i,r.type==='odd'?341:170);
      }
      if(r.type==='arrow'){
        const circle=r.cells[0],shaft=r.cells.slice(1);
        const supports=shaft.map(()=>new Set()),allowCircle=new Set();
        for(const sum of bound[circle]){
          const possible=sumSupports(shaft.map(i=>bound[i]),sum);
          if(!possible)continue;
          allowCircle.add(sum);
          possible.forEach((set,j)=>set.forEach(d=>supports[j].add(d)));
        }
        if(!allowCircle.size){invalid=true;break;}
        restrict(circle,allowCircle);
        shaft.forEach((i,j)=>restrict(i,supports[j]));
      }else if((r.type==='killer'||r.type==='little_killer')&&
        Number.isInteger(r.sum)){
        const supports=sumSupports(r.cells.map(i=>bound[i]),r.sum);
        if(!supports){invalid=true;break;}
        r.cells.forEach((i,j)=>restrict(i,supports[j]));
      }
      if(invalid)break;
    }
    if(invalid)break;
    for(const p of compiledPairs){
      const ma=boundMask[p.a],mb=boundMask[p.b];
      if(!ma||!mb)continue;
      const nextA=ma&p.rev[mb];
      const nextB=mb&p.fwd[ma];
      if(!nextA||!nextB){invalid=true;break;}
      if(nextA!==ma)restrictMask(p.a,nextA);
      if(nextB!==mb)restrictMask(p.b,nextB);
    }
    if(invalid)break;
    // Keep the first *verified* arithmetic support snapshot before later
    // hidden singles or N-tuples solve the interesting arrow shaft. It is
    // often the short human-readable "35 + 45 = 89" aha moment.
    if(pass===0)earliestSupported=bound.map(a=>a?[...a]:null);
    for(const house of houseList){
      const open=house.cells.filter(i=>boundMask[i]);
      let fixedMask=0;
      for(const i of open){
        const m=boundMask[i];
        if(POP[m]===1){
          if(fixedMask&m){invalid=true;break;}
          fixedMask|=m;
        }
      }
      if(invalid)break;
      if(fixedMask){
        const clearMask=~fixedMask;
        for(const j of open){
          if(POP[boundMask[j]]>1&&(boundMask[j]&fixedMask)){
            restrictMask(j,clearMask);
            if(invalid)break;
          }
        }
        if(invalid)break;
      }
      // Hall subsets of any size using O(1) 9-bit bitmask DP.
      const multi=open.filter(i=>POP[boundMask[i]]>1);
      if(multi.length>=3&&multi.length<=9){
        const m=multi.length;
        const cMasks=multi.map(i=>boundMask[i]);
        const union=new Uint16Array(1<<m);
        for(let mask=1,lim=(1<<m)-1;mask<lim;mask++){
          const lsb=mask&-mask;
          const u=union[mask]=union[mask^lsb]|cMasks[ctz(lsb)];
          const count=POP[mask];
          if(count<2||count>=m||POP[u]!==count)continue;
          const clearMask=~u;
          for(let k=0;k<m;k++)if(!(mask&(1<<k))){
            const i=multi[k];
            if(boundMask[i]&u){
              restrictMask(i,clearMask);
              if(invalid)break;
              cMasks[k]=boundMask[i];
            }
          }
          if(invalid)break;
        }
        if(invalid)break;
      }
      // Hidden N-subsets using O(1) 9-bit bitmask DP.
      if(house.n===house.cells.length&&house.n<=9&&
         house.cells.every(i=>boundMask[i])){
        let hFixed=0;
        const openCells=[];
        for(const i of house.cells){
          const m=boundMask[i];
          if(POP[m]===1)hFixed|=m;
          else openCells.push(i);
        }
        const freeDigits=[];
        for(let d=1;d<=house.n;d++)if(!(hFixed&(1<<(d-1))))freeDigits.push(d);
        if(freeDigits.length>=1&&freeDigits.length<=9&&openCells.length<=9){
          const fLen=freeDigits.length;
          const dPos=new Uint16Array(fLen);
          const dBit=new Uint16Array(fLen);
          let zeroMask=0;
          for(let k=0;k<fLen;k++){
            const b=1<<(freeDigits[k]-1);
            dBit[k]=b;
            let pm=0;
            for(let j=0;j<openCells.length;j++)if(boundMask[openCells[j]]&b)pm|=1<<j;
            dPos[k]=pm;
            if(!pm)zeroMask|=1<<k;
          }
          const posUnion=new Uint16Array(1<<fLen);
          const digitUnion=new Uint16Array(1<<fLen);
          for(let mask=1,lim=1<<fLen;mask<lim;mask++){
            const lsb=mask&-mask;
            const bi=ctz(lsb);
            const pu=posUnion[mask]=posUnion[mask^lsb]|dPos[bi];
            const du=digitUnion[mask]=digitUnion[mask^lsb]|dBit[bi];
            if((mask&zeroMask)||POP[pu]!==POP[mask])continue;
            let bits=pu;
            while(bits){
              const pb=bits&-bits;
              bits^=pb;
              const j=ctz(pb);
              const ci=openCells[j];
              if(boundMask[ci]&~du){
                restrictMask(ci,du);
                if(invalid)break;
              }
            }
            if(invalid)break;
          }
        }
      }
      if(invalid)break;
    }
    if(invalid||!changed)break;
  }
  if(invalid)return null;
  const options=[];
  const add=(method,target,removed,sources,reason,level=2,weight=0,groupKey=null)=>{
    if(!visible(progress,target)||values[target]||!removed.length)return;
    const before=baseline[target]||digits(domains[target]||9);
    const eliminated=unique(removed.filter(d=>before.includes(d))).sort((a,b)=>a-b);
    if(!eliminated.length)return;
    const remain=before.filter(d=>!eliminated.includes(d));
    if(!remain.length)return;
    const marked=hasNote(target),highlight=marked.size&&eliminated.some(d=>marked.has(d));
    const score=(sources.includes(focus)?2200:0)+(target===focus?3000:0)+
      (highlight?2500:0)+(marked.size===0?-200:0)+weight+
      (sources.length<=4?300:0);
    options.push({score,step:{
      method,cell:target,removed:eliminated,remaining:remain,before,
      sources:unique(sources).filter(i=>i!==target&&visible(progress,i)),
      reason,level,adventure:true,forceElimination:true,
      ...(groupKey?{lockedGroupKey:groupKey,lockedDigit:eliminated[0]}:{})
    }});
  };
  // General naked N-tuples made possible by the cross-constraint narrowing.
  // Select subsets strictly from multi-candidate cells so singles narrowed
  // by lava/variants do not explode into redundant combinations.
  for(const h of houseList){
    const open=h.cells.filter(i=>boundMask[i]&&!values[i]&&visible(progress,i));
    if(open.length<3)continue;
    const multi=open.filter(i=>POP[boundMask[i]]>1);
    const m=multi.length;
    if(m<2||m>9)continue;
    const cMasks=multi.map(i=>boundMask[i]);
    const openBit=multi.map(i=>1<<open.indexOf(i));
    const openBaseline=open.map(i=>toMask(baseline[i]||digits(domains[i]||9)));
    const union=new Uint16Array(1<<m);
    const openMask=new Uint16Array(1<<m);
    for(let mask=1,lim=1<<m;mask<lim;mask++){
      const lsb=mask&-mask;
      const bi=ctz(lsb);
      const u=union[mask]=union[mask^lsb]|cMasks[bi];
      const om=openMask[mask]=openMask[mask^lsb]|openBit[bi];
      const n=POP[mask];
      if(n<2||n>=open.length||POP[u]!==n)continue;
      let anyHit=false;
      for(let k=0;k<open.length;k++)if(!(om&(1<<k))&&(openBaseline[k]&u)){anyHit=true;break;}
      if(!anyHit)continue;
      const sources=[];
      for(let k=0;k<m;k++)if(mask&(1<<k))sources.push(multi[k]);
      const set=DIGITS_OF[u];
      const details=sources.map(i=>'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1)+
        '∈{'+bound[i].join('、')+'}').join('、');
      for(let k=0;k<open.length;k++)if(!(om&(1<<k))&&(openBaseline[k]&u)){
        add('naked_subset',open[k],set,sources,
          '多轮题面约束传播后，'+h.description+'中的 '+n+
          ' 格恰好被 '+n+' 个数字 '+set.join('、')+
          ' 占满：'+details+'。其他格必须排除这些数字。',
          2,400+n*20);
      }
    }
  }
  // A sum/renban group may guarantee a digit occurs somewhere inside its cells
  // without fixing which cell. All common all-different houses can remove
  // that digit outside the possible-holder cells (constraint -> locked digit).
  for(const rule of localRules){
    if(!['arrow','killer','little_killer','renban'].includes(rule.type))continue;
    const shaft=rule.type==='arrow'?rule.cells.slice(1):rule.cells;
    if(shaft.length<2)continue;
    const lists=shaft.map(i=>bound[i]);
    if(lists.some(list=>!list?.length))continue;
    const shaftMasks=shaft.map(i=>boundMask[i]);
    const circles=rule.type==='arrow'?bound[rule.cells[0]]:rule.type==='renban'?null:[rule.sum];
    if(rule.type!=='renban'&&!circles?.length)continue;
    const mustDistinct=rule.type==='renban'||rule.unique===true||
      houseList.some(h=>shaft.every(i=>h.cells.includes(i)));
    let mandatoryDigits=[];
    if(rule.type==='renban'){
      const res=renbanMandatory(shaftMasks);
      if(!res.valid||!res.mandatory)continue;
      mandatoryDigits=DIGITS_OF[res.mandatory];
    }else if(mustDistinct&&shaft.length<=9){
      const res=uniqueSumMandatory(shaftMasks,circles);
      if(!res.valid||!res.mandatory)continue;
      mandatoryDigits=DIGITS_OF[res.mandatory];
    }else{
      const maxSum=Math.max(...circles);
      const actual=sumsPossible(lists,maxSum);
      if(!circles.some(d=>actual.has(d)))continue; // contradictory premises
      const allDigits=new Set(lists.flat());
      for(const d of allDigits){
        const without=sumsPossible(lists,maxSum,d);
        if(!circles.some(sum=>without.has(sum)))mandatoryDigits.push(d);
      }
    }
    for(const d of mandatoryDigits){
      const holders=shaft.filter(i=>bound[i].includes(d));
      const earliestHolders=shaft.filter(i=>
        (earliestSupported?.[i]||bound[i]).includes(d));
      // This technique is a *group* lock: at least two shaft cells must
      // initially be possible homes for the digit. If there is only one,
      // prefer a direct arrow placement or ordinary single instead.
      if(earliestHolders.length<2||!holders.length||
         holders.some(i=>values[i]===d))continue;
      const sharedHouses=houseList.filter(h=>
        holders.every(i=>h.cells.includes(i))&&h.cells.some(i=>
          !shaft.includes(i)&&!values[i]&&visible(progress,i)&&
          baseline[i]?.includes(d)));
      for(const house of sharedHouses){
        // Prefer the earliest independently established domains whenever
        // they already prove this locked digit within the very same house.
        // Never use them if the early digit might still be outside the house.
        let proofLists=lists,proofCircles=circles;
        if(rule.type!=='renban'&&earliestSupported&&rule.cells.every(i=>earliestSupported[i]?.length)){
          const earlyLists=shaft.map(i=>earliestSupported[i]);
          const earlyCircles=rule.type==='arrow'
            ?earliestSupported[rule.cells[0]]:[rule.sum];
          const earlyHolders=shaft.filter((i,j)=>earlyLists[j].includes(d));
          const earlyOk=mustDistinct&&shaft.length<=9
            ?Boolean(uniqueSumMandatory(earlyLists.map(toMask),earlyCircles).mandatory&(1<<(d-1)))
            :(earlyCircles.some(sum=>sumsPossible(earlyLists,Math.max(...earlyCircles)).has(sum))&&
              !earlyCircles.some(sum=>sumsPossible(earlyLists,Math.max(...earlyCircles),d).has(sum)));
          if(earlyOk&&earlyHolders.every(i=>house.cells.includes(i))){
            proofLists=earlyLists;proofCircles=earlyCircles;
          }
        }
        const label=rule.type==='arrow'?'箭头求和':rule.type==='renban'?'连续数线':'求和约束';
        const fmt=i=>'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1);
        const sourceDetails=shaft.map((i,j)=>fmt(i)+'∈{'+
          proofLists[j].join('、')+'}').join('、');
        const circleDetail=rule.type==='arrow'
          ?'，圆圈 '+fmt(rule.cells[0])+'∈{'+proofCircles.join('、')+'}'
          :rule.type==='renban'?'，连续不重复':'，总和为 '+rule.sum;
        // Two-shaft arrows admit a compact exhaustive list that a person
        // can read and check without any hidden solver search.
        const triples=rule.type==='arrow'&&shaft.length===2
          ?proofLists[0].flatMap(a=>proofLists[1].filter(b=>
            proofCircles.includes(a+b)).map(b=>'('+a+'，'+b+'，'+(a+b)+')'))
          :[];
        const combinationsText=triples.length>0&&triples.length<=8
          ?' 合法的（'+fmt(shaft[0])+'，'+fmt(shaft[1])+'，圆圈）组合：'+
             triples.join('、')+'。'
          :'';
        const reason=label+'要求 '+sourceDetails+circleDetail+'。'+
          combinationsText+
          '如果所有这些格都不填 '+d+'，就无法满足'+(rule.type==='renban'?'连续数要求':'总和')+
          '；因此至少一格必有 '+d+
          '。这些可能位置同时落在'+
          unique(sharedHouses.map(h=>h.description)).join('、')+
          '中，可以从这些行、列或宫里的其他格排除 '+d+'。';
        for(const target of house.cells){
          if(!visible(progress,target)||shaft.includes(target)||values[target])continue;
          add('constraint_locked_digit',target,[d],rule.cells,reason,3,
            900+(rule.cells.includes(focus)?2800:0),
            rule.type+':'+rule.cells.join(',')+':'+d);
        }
      }
    }
  }
  options.sort((a,b)=>b.score-a.score||
    a.step.cell-b.step.cell||a.step.method.localeCompare(b.step.method));
  const chosen=options[0]?.step;
  if(chosen?.method==='constraint_locked_digit'){
    // A locked digit proves the same elimination in *every* other visible
    // cell of the shared houses. Highlight all of them while retaining
    // one precise target for conventional keyboard/board interactions.
    chosen.affectedCells=unique(options.filter(o=>
      o.step.lockedGroupKey===chosen.lockedGroupKey)
      .map(o=>o.step.cell)).sort((a,b)=>a-b);
  }
  if(chosen){
    delete chosen.lockedGroupKey;
    delete chosen.lockedDigit;
  }
  return chosen||null;
}
