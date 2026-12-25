// Typed variant rule evaluators extracted from adventure.js.
import {whole,isVisible} from './board-layout.js';
import {runRegisteredPhase} from './rule-registry.js';
import {starSupports} from './star-count.js';
import {adventureLine} from './adventure-lines.js';
import {blinkFilter,blinkReason} from './blink.js';
import {snakeFilter,tenSupport,standardBoxes} from './path-support.js';
import {skylineCandidates} from './variant-search.js';
import {linkedGroups} from './linked-groups.js';
import {diagonalSupport} from './diagonal.js';
import {queenBishopSupport} from './queen-bishop.js';
import {equalSumPathSupport} from './equal-sum-path.js';

export function evaluateVariantRules({puzzle,progress,domains,houses,state,active,tier,focus,scopeSet,add,options,notes,skipMapRules=false}){
  const {rows,cols}=puzzle,{values,candidates,peers}=state;
  const fmt=i=>'R'+(Math.floor(i/cols)+1)+'C'+(i%cols+1);
  const fmtList=(arr,max=6)=>arr.slice(0,max).map(fmt).join('、')+(arr.length>max?' 等 '+arr.length+' 格':'');
  const fmtDigits=ds=>ds.join('、');
  const fmtState=(i,list)=>values[i]?fmt(i)+' 已填 '+values[i]:
    list?.length===1?fmt(i)+' 仅剩 '+list[0]:
    fmt(i)+' 候选为 {'+(list||[]).join('、')+'}';
  const fmtCompact=(i,list)=>values[i]?fmt(i)+'＝'+values[i]:fmt(i)+'∈{'+(list||[]).join('、')+'}';
  const stripPeriod=s=>s.replace(/[。.]$/,'');
  const orderReason=(prefix,smallerCell,largerCell)=>(target,other,otherVals,keep)=>{
    if(target===largerCell){
      const minO=Math.min(...otherVals);
      return prefix+'（'+fmt(smallerCell)+'＜'+fmt(largerCell)+'）；'+fmtState(other,otherVals)+
        '，至少为 '+minO+'，故 '+fmt(target)+' 至少为 '+(minO+1)+'，余下 '+fmtDigits(keep)+'。';
    }
    const maxO=Math.max(...otherVals);
    return prefix+'（'+fmt(smallerCell)+'＜'+fmt(largerCell)+'）；'+fmtState(other,otherVals)+
      '，至多为 '+maxO+'，故 '+fmt(target)+' 至多为 '+(maxO-1)+'，余下 '+fmtDigits(keep)+'。';
  };
  function formatSumReason(label,indices,goal,target,keep,unique=false){
    const others=indices.filter(i=>i!==target);
    const known=others.filter(i=>values[i]);
    const unk=others.filter(i=>!values[i]);
    const knownSum=known.reduce((s,i)=>s+values[i],0);
    const remGoal=goal-knownSum;
    const listOf=i=>candidates[i]||whole(domains[i]||9);
    const head=label+'（'+fmtList(indices)+'）总和为 '+goal+'；';
    if(!unk.length){
      const kText=known.map(i=>fmt(i)+'＝'+values[i]).join('、');
      return head+'其余格已填 '+kText+(known.length>1?'（合计 '+knownSum+'）':'')+
        '，故 '+fmt(target)+'＝'+goal+'−'+knownSum+'＝'+remGoal+'。';
    }
    const knownPart=known.length?'已填 '+known.map(i=>fmt(i)+'＝'+values[i]).join('、')+
      (known.length>1?'（合计 '+knownSum+'）':'')+'，余下 '+(unk.length+1)+' 格还需凑 '+remGoal+'；':'';
    if(unk.length===1){
      const u=unk[0];
      return head+knownPart+'另一未填格 '+fmtState(u,listOf(u))+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
    }
    let loUnk=0,hiUnk=0;
    for(const u of unk){
      const ul=listOf(u);
      loUnk+=Math.min(...ul);
      hiUnk+=Math.max(...ul);
    }
    return head+knownPart+'其余未填格（'+fmtList(unk,4)+'）之和在 '+loUnk+'–'+hiUnk+' 之间'+
      (unique?'（格内不可重复）':'')+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
  }
  function relation(a,b,method,test,description){
    if(!isVisible(progress,a)||!isVisible(progress,b))return;
    // A neighboring cell without a proven 1..N domain must not be
    // constrained by player pencil notes. At least one side needs a
    // grounded domain or a visible placed digit to establish an exclusion.
    if(!domains[a]&&!domains[b]&&!values[a]&&!values[b])return;
    const ca=values[a]?[values[a]]:(candidates[a]||whole(domains[a]||9));
    const cb=values[b]?[values[b]]:(candidates[b]||whole(domains[b]||9));
    if(!ca.length||!cb.length)return;
    const keepA=ca.filter(x=>cb.some(y=>test(x,y)));
    const keepB=cb.filter(y=>ca.some(x=>test(x,y)));
    if(!keepA.length||!keepB.length)return;
    const build=(target,other,otherVals,keep,removed,isFirst)=>{
      if(typeof description==='function')return description(target,other,otherVals,keep,removed,isFirst);
      if(otherVals.length===1&&removed.length===1&&removed[0]===otherVals[0]&&test(1,2)&&!test(1,1))
        return stripPeriod(description)+'；'+fmtState(other,otherVals)+'，故 '+fmt(target)+' 不能填 '+removed[0]+'。';
      return stripPeriod(description)+'；'+fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
    };
    if(!values[a]&&keepA.length<ca.length){
      const removedA=ca.filter(v=>!keepA.includes(v));
      add(method,a,removedA,keepA,[b],build(a,b,cb,keepA,removedA,true),1,true);
    }
    if(!values[b]&&keepB.length<cb.length){
      const removedB=cb.filter(v=>!keepB.includes(v));
      add(method,b,removedB,keepB,[a],build(b,a,ca,keepB,removedB,false),1,true);
    }
  }
  // Exact sum support via prefix/suffix dynamic programming. Unlike
  // 9^N tuple enumeration this remains inexpensive for 9-cell diagonals,
  // large cages and sandwich interiors. Relaxing all-different only makes
  // the result conservative (never a false elimination).
  function sumSupports(indices,goal,forceFirst=null){
    if(indices.some(i=>!isVisible(progress,i)))return null;
    const lists=indices.map((cell,k)=>{
      const found=values[cell]?[values[cell]]:
        candidates[cell]||whole(domains[cell]||9);
      return k===0&&forceFirst!==null?found.filter(d=>d===forceFirst):found;
    });
    if(lists.some(list=>list.length===0))return null;
    const n=lists.length,prefix=[new Set([0])],suffix=Array(n+1);
    for(let k=0;k<n;k++){
      const next=new Set();
      for(const sum of prefix[k])for(const d of lists[k])
        if(sum+d<=goal)next.add(sum+d);
      prefix.push(next);
    }
    if(!prefix[n].has(goal))return null;
    suffix[n]=new Set([0]);
    for(let k=n-1;k>=0;k--){
      const next=new Set();
      for(const sum of suffix[k+1])for(const d of lists[k])
        if(sum+d<=goal)next.add(sum+d);
      suffix[k]=next;
    }
    return lists.map((list,k)=>new Set(list.filter(d=>
      [...prefix[k]].some(left=>suffix[k+1].has(goal-left-d)))));
  }
  function proveSum(indices,goal,method,label){
    const supported=sumSupports(indices,goal);
    if(!supported)return;
    for(let j=0;j<indices.length;j++){
      const cell=indices[j],before=candidates[cell];
      if(!before)continue;
      const keep=before.filter(d=>supported[j].has(d));
      if(keep.length===before.length)continue;
      add(method,cell,before.filter(d=>!keep.includes(d)),keep,
        indices.filter(i=>i!==cell),formatSumReason(label,indices,goal,cell,keep,false),2,true);
    }
  }
  // Type, cell sequence, numeric values and optional fog unlock conditions
  // are all taken directly from authored constraint records. In particular,
  // no line, dot or cage becomes a rule because of its display color.
  const constraints=[];
  let diagonalBudget=24;
  const mapped=active.some(r=>r.type==='map_grid');
  const mapEntry=skipMapRules?null:runRegisteredPhase('map_rules',{active,houses,progress,state,cols,add,mapped,tier});
  if(mapEntry&&!state.assumed&&(!scopeSet||scopeSet.has(mapEntry.cell)))return {earlyReturn:mapEntry};
  for(const rule of active){
    const {cells,type}=rule;
    // Direct two-cell relations and regional neighbor rules are handled
    // without brute-force search. Each elimination has a concrete witness
    // and never assumes invisible digits or a guessed visual rule.
    if(type==='reverse_whisper'&&rule.closed){
      const a=cells.at(-1),b=cells[0];
      relation(a,b,type,(x,y)=>Math.abs(x-y)<5,
        (target,other,otherVals,keep)=>
          '幻象大厅颠倒耳语线首尾相连，相邻格 '+fmt(a)+' 与 '+fmt(b)+' 之差须小于 5；'+
          fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
    }
    if(['palindrome','parity_line','prime_sum','reverse_whisper'].includes(type)){
      for(let j=0;j<Math.floor((type==='palindrome'?cells.length:0)/2);j++){
        const a=cells[j],b=cells[cells.length-1-j];
        relation(a,b,'palindrome',(x,y)=>x===y,
          (target,other,otherVals,keep)=>
            '回文线对称格 '+fmt(a)+' 与 '+fmt(b)+' 必须相同；'+
            fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
      }
      if(type!=='palindrome')for(let j=1;j<cells.length;j++){
        const a=cells[j-1],b=cells[j];
        const relationTest=type==='parity_line'
          ?(x,y)=>(x%2)!==(y%2)
          :type==='prime_sum'
            ?(x,y)=>[2,3,5,7,11,13,17].includes(x+y)
            :(x,y)=>Math.abs(x-y)<5;
        const description=type==='parity_line'
          ?(target,other,otherVals,keep)=>'奇偶线相邻格 '+fmt(a)+'、'+fmt(b)+' 须一奇一偶；'+
            fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。'
          :type==='prime_sum'
            ?(target,other,otherVals,keep)=>'质数和线相邻格 '+fmt(a)+'、'+fmt(b)+' 之和须为质数；'+
              fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。'
            :(target,other,otherVals,keep)=>'反低语线相邻格 '+fmt(a)+'、'+fmt(b)+' 之差须小于 5；'+
              fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
        relation(a,b,type,relationTest,description);
      }
      continue;
    }
    if(type==='odd'||type==='even'){
      for(const cell of cells){
        if(values[cell]||!isVisible(progress,cell))continue;
        const before=candidates[cell]||whole(domains[cell]||9);
        const keep=before.filter(d=>type==='odd'?d%2===1:d%2===0);
        if(keep.length===before.length)continue;
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,[],
          fmt(cell)+' 标记为'+(type==='odd'?'奇数':'偶数')+'格，只能填'+
          (type==='odd'?'奇数':'偶数')+'，余下 '+fmtDigits(keep)+'。',1,true);
      }
      continue;
    }
    const extraLine=adventureLine(rule);
    if(extraLine){
      if(tier<2||!active.some(r=>r.type==='classic_sudoku'))continue;
      const board=[];
      for(const i of cells)board[i]=values[i]?1<<(values[i]-1):
        (candidates[i]||[]).reduce((m,d)=>m|(1<<(d-1)),0);
      // A circle is also the shaft sum. Only use the stronger triangular
      // lower bound when all shaft cells share an explicit no-repeat house.
      let lowerBound='',shaft=[];
      if(type==='missile'){
        const arrow=active.find(r=>r.type==='arrow'&&r.cells[0]===cells[0]&&
          r.cells.at(-1)===cells[1]&&r.cells.every(j=>isVisible(progress,j)));
        if(arrow){
          shaft=arrow.cells.slice(1);
          const distinct=houses.some(h=>shaft.every(j=>h.cells.includes(j)));
          const terms=distinct?whole(shaft.length):shaft.map(()=>1);
          const min=terms.reduce((a,b)=>a+b,0);
          if(min>9)continue;
          board[cells[0]]&=~((1<<(min-1))-1);
          lowerBound='。箭杆'+(distinct?'各格不能重复，':'')+'最小和为 '+terms.join('＋')+'＝'+min+
            '，路径最多走 '+(cells.length-1)+' 格';
        }
      }
      const support=extraLine.allowed(board);
      if(!support)continue;
      cells.forEach((i,k)=>{
        if(values[i]||!candidates[i])return;
        const keep=candidates[i].filter(d=>support[k]&(1<<(d-1)));
        let detail='';
        if(type==='missile'){
          const lengths=whole(9).filter(d=>support[0]&(1<<(d-1)));
          const route=cells.slice(1,lengths.at(-1)+1).map(j=>'R'+(1+Math.floor(j/9))+'C'+(j%9+1));
          detail=lowerBound+(lengths.length===1?'。线长只能是 ':'。线长还可能是 ')+lengths.join('、')+'，'+(lengths.length>1?'最长':'')+'路线为 '+route.join(' → ');
        }
        add(type,i,candidates[i].filter(d=>!keep.includes(d)),keep,[...cells,...shaft].filter(j=>i!==j),
          extraLine.reason+detail+'。',2,true);
      });
      continue;
    }
    if(type==='star_count'){
      const support=starSupports(rule.weights,cells.map(i=>values[i]?[values[i]]:candidates[i]||whole(9)));
      if(!support)continue;
      cells.forEach((i,k)=>{
        if(values[i]||!candidates[i])return;
        const keep=candidates[i].filter(d=>support[k].has(d));
        const removed=candidates[i].filter(d=>!support[k].has(d));
        const reason=removed.every(d=>d<rule.weights[k])?
          '这个格子有 '+rule.weights[k]+' 颗星，不能填比星数小的数字。':
          '45 颗星恰好等于 1 到 9 的总和。每个数字 N 必须占满 N 颗星，同格的星不能拆分。检查剩余星格的组合后可排除这些候选。';
        add(type,i,removed,keep,cells.filter(j=>i!==j),reason,2,true);
      });
      continue;
    }
    if(type==='blink'){
      if(!active.some(r=>r.type==='classic_sudoku'))continue;
      const board=[];
      for(const i of cells)board[i]=values[i]?1<<(values[i]-1):
        (candidates[i]||[]).reduce((m,d)=>m|(1<<(d-1)),0);
      const masks=blinkFilter(rule)(board);
      if(!masks)continue;
      cells.forEach((i,k)=>{
        if(values[i]||!candidates[i])return;
        const keep=candidates[i].filter(d=>masks[k]&(1<<(d-1)));
        add(type,i,candidates[i].filter(d=>!keep.includes(d)),keep,cells.filter(j=>j!==i),
          blinkReason(rule)+'。比较同行、同列所有可行位置后排除不符合的候选。',2,true);
      });
      continue;
    }
    if(type==='inequality'){
      const a=cells[0],b=cells[1];
      relation(a,b,type,(x,y)=>x<y,orderReason('不等号',a,b));
      continue;
    }
    if(type==='clone'){
      const groups=rule.groups;
      for(let k=0;k<groups[0].length;k++)for(let j=1;j<groups.length;j++){
        const a=groups[0][k],b=groups[j][k];
        relation(a,b,type,(x,y)=>x===y,
          (target,other,otherVals,keep)=>
            '克隆区域对应格 '+fmt(a)+' 与 '+fmt(b)+' 必须相同；'+
            fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
      }
      continue;
    }
    if(type==='map_book'){
      const {column,inverted}=rule,book=cells[column-1];
      for(const [j,target] of cells.entries()){
        if(book===target){
          if(inverted&&candidates[book]?.includes(column))
            add(type,book,[column],null,[],'颠倒书本不能指向自己，否则索引关系会成立。',1,true);
          continue;
        }
        // In a permutation, forbidding the pointer X -> N is equivalent
        // to forbidding the two equalities from holding simultaneously.
        const reason='书本在本区第 '+column+' 列。若填 '+(j+1)+'，同一行第 '+(j+1)+
          ' 列'+(inverted?'因颠倒规则不能':'就必须')+'填 '+column+'。';
        relation(book,target,type,(x,y)=>inverted?x!==j+1||y!==column:
          (x===j+1)===(y===column),reason);
      }
      continue;
    }
    if(type==='map_coins'){
      for(const d of whole(9)){
        const found=cells.filter(i=>values[i]===d);
        if(found.length!==d)continue;
        for(const i of cells)if(candidates[i]?.includes(d))
          add(type,i,[d],null,found,'全图标有 '+d+' 的硬币只能有 '+d+
            ' 枚，已全部找到，其他硬币不能再填 '+d+'。',1,true);
      }
      continue;
    }
    if(type==='indexing_rows'){
      // Row-based column indexing: at RrCc digit X implies RrCX=C.
      // The marked rule is global and should never be inferred from the
      // displayed book illustration alone.
      for(let row=0;row<9;row++)for(let col=0;col<9;col++){
        const witness=row*9+col;
        if(!isVisible(progress,witness)||!values[witness])continue;
        const target=row*9+values[witness]-1,digitNeeded=col+1;
        if(!isVisible(progress,target)||values[target])continue;
        const before=candidates[target]||whole(9);
        if(!before.includes(digitNeeded))continue;
        add(type,target,before.filter(d=>d!==digitNeeded),
          [digitNeeded],[witness],
          '同行的 '+(col+1)+' 列填了 '+values[witness]+
          '，因此该行第 '+values[witness]+' 列必须填 '+(col+1)+'。',
          2,true);
      }
      continue;
    }
    if(type==='ambiguous_thermo'){
      // A damaged thermometer can point either way, but must still be
      // strictly monotonic in one entire direction, not switch mid-line.
      const lists=cells.map(i=>values[i]?[values[i]]:
        candidates[i]||whole(domains[i]||9));
      if(cells.some(i=>!isVisible(progress,i))||
         lists.some(list=>list.length===0))continue;
      const supported=cells.map(()=>new Set()),assign=[];
      let ascValid=false,descValid=false;
      const walk=(k,ascending)=>{
        if(k===cells.length){
          if(ascending)ascValid=true;else descValid=true;
          assign.forEach((d,j)=>supported[j].add(d));
          return;
        }
        for(const d of lists[k]){
          if(k>0&&(ascending?d<=assign[k-1]:d>=assign[k-1]))continue;
          assign.push(d);walk(k+1,ascending);assign.pop();
        }
      };
      walk(0,true);walk(0,false);
      if(!ascValid&&!descValid)continue;
      for(let j=0;j<cells.length;j++){
        const cell=cells[j],before=candidates[cell];
        if(!before)continue;
        const keep=before.filter(d=>supported[j].has(d));
        if(keep.length===before.length)continue;
        const reason=ascValid&&!descValid
          ?'破损温度计（'+fmtList(cells)+'）按当前候选只能从 '+fmt(cells[0])+' 向 '+fmt(cells.at(-1))+' 严格递增（反方向无解）；故 '+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。'
          :descValid&&!ascValid
            ?'破损温度计（'+fmtList(cells)+'）按当前候选只能从 '+fmt(cells.at(-1))+' 向 '+fmt(cells[0])+' 严格递增（反方向无解）；故 '+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。'
            :'破损温度计（'+fmtList(cells)+'）须沿单一方向严格递增，综合两个方向后 '+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。';
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),reason,2,true);
      }
      continue;
    }
    if(['classic_sudoku','latin_square','mini_regions','cave','chaos'].includes(type))continue;
    if(type==='anti_kropki_black'||type==='anti_whisper_anchors'){
      const anchors=cells;
      const group=new Set(cells);
      for(const a of anchors){
        const r=Math.floor(a/cols),c=a%cols;
        const adjacent=type==='anti_kropki_black'?
          [[1,0],[0,1]]:[[1,0],[-1,0],[0,1],[0,-1]];
        for(const [dr,dc] of adjacent){
          const rr=r+dr,cc=c+dc;
          if(rr<0||rr>=rows||cc<0||cc>=cols)continue;
          const b=rr*cols+cc;
          if(type==='anti_kropki_black'&&!group.has(b))continue;
          relation(a,b,type,type==='anti_kropki_black'
            ?(x,y)=>Math.max(x,y)!==2*Math.min(x,y)
            :(x,y)=>Math.abs(x-y)<5,
            type==='anti_kropki_black'
              ?(target,other,otherVals,keep)=>'反黑点规则：相邻格 '+fmt(a)+'、'+fmt(b)+' 不能成 2:1；'+
                fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。'
              :(target,other,otherVals,keep)=>'灰色格 '+fmt(a)+' 与相邻格 '+fmt(b)+' 的差须小于 5；'+
                fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
        }
      }
      continue;
    }
    if(type==='anti_knight_anchors'){
      // Only marked alien/enemy cells are anchors. Every surrounding
      // chess-knight neighbor, whether or not also marked, is constrained.
      const jumps=[[1,2],[1,-2],[-1,2],[-1,-2],
        [2,1],[2,-1],[-2,1],[-2,-1]];
      for(const a of cells){
        const r=Math.floor(a/cols),c=a%cols;
        for(const [dr,dc] of jumps){
          const nr=r+dr,nc=c+dc;
          if(nr<0||nr>=rows||nc<0||nc>=cols)continue;
          relation(a,nr*cols+nc,'anti_knight_anchors',(x,y)=>x!==y,
            '蓝色敌人格不能与马步距离的任意邻格填入相同数字。');
        }
      }
      continue;
    }
    if(['anti_king','anti_knight','anti_xv','lava'].includes(type)){
      const group=new Set(cells),required=type;
      for(const a of cells){
        const r=Math.floor(a/cols),c=a%cols;
        const offsets=required==='anti_knight'
          ?[[1,2],[1,-2],[2,1],[2,-1]]
          :required==='anti_king'
            ?[[1,1],[1,-1]]
            :[[0,1],[1,0]];
        for(const [dr,dc] of offsets){
          const nr=r+dr,nc=c+dc;
          if(nr<0||nc<0||nr>=rows||nc>=cols)continue;
          const b=nr*cols+nc;
          if(!group.has(b))continue;
          if(required==='anti_xv')
            relation(a,b,type,(x,y)=>x+y!==5&&x+y!==10,
              (target,other,otherVals,keep)=>'反 XV 规则：相邻格 '+fmt(a)+'、'+fmt(b)+' 之和不能为 5 或 10；'+
                fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
          else if(required==='lava')
            relation(a,b,type,(x,y)=>Math.abs(x-y)>=2,
              (target,other,otherVals,keep)=>'相邻岩浆格 '+fmt(a)+'、'+fmt(b)+' 之差至少为 2；'+
                fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
          else
            relation(a,b,type,(x,y)=>x!==y,
              required==='anti_knight'
                ?'反马规则：马步相邻的两个格子不能有相同数字。'
                :'反王规则：对角相邻格不能有相同数字。');
        }
      }
      continue;
    }
    if(type==='shadow_lower'||type==='greater_neighbors'){
      for(let j=1;j<cells.length;j++){
        const a=cells[0],b=cells[j],smaller=type==='shadow_lower';
        relation(a,b,type,(x,y)=>smaller?x<y:x>y,
          smaller?orderReason('暗格小于邻格',a,b):orderReason('高值格大于邻格',b,a));
      }
      continue;
    }
    if(type==='zipline'){
      const mid=Math.floor(cells.length/2);
      for(let j=0;j<mid;j++){
        const midCell=cells[mid],a=cells[j],b=cells[cells.length-1-j];
        const triple=[midCell,a,b];
        if(triple.every(i=>values[i]||candidates[i]?.length))
          constraints.push({method:'zipline',cells:triple,unique:false,
            check:arr=>arr[0]===arr[1]+arr[2],
            formatReason:(target,_idx,keep,poss)=>{
              if(target===midCell)
                return '拉链线中心格 '+fmt(midCell)+' 等于对称格 '+fmt(a)+' 与 '+fmt(b)+' 之和；'+
                  fmtCompact(a,poss[1])+'、'+fmtCompact(b,poss[2])+'，故 '+fmt(midCell)+' 只能是 '+fmtDigits(keep)+'。';
              const partner=target===a?b:a;
              const partnerPoss=target===a?poss[2]:poss[1];
              if(values[midCell]&&values[partner])
                return '拉链线中心格 '+fmt(midCell)+'＝'+values[midCell]+'，对称格 '+fmt(partner)+'＝'+values[partner]+
                  '，故 '+fmt(target)+'＝'+values[midCell]+'−'+values[partner]+'＝'+(values[midCell]-values[partner])+'。';
              return '拉链线要求对称格 '+fmt(a)+'＋'+fmt(b)+'＝中心格 '+fmt(midCell)+'；'+
                fmtCompact(midCell,poss[0])+'、'+fmtCompact(partner,partnerPoss)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
            }});
      }
      continue;
    }
    if(type==='magic_square'){
      // A normal 3×3 magic square contains digits 1..9 exactly once;
      // each row, column and both diagonals sum to 15.
      for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++)
        relation(cells[i],cells[j],type,(a,b)=>a!==b,
          '魔方阵中 1 至 9 各出现一次，两个格不能重复。');
      const groups=[];
      for(let i=0;i<3;i++){
        groups.push([cells[i*3],cells[i*3+1],cells[i*3+2]]);
        groups.push([cells[i],cells[3+i],cells[6+i]]);
      }
      groups.push([cells[0],cells[4],cells[8]],
        [cells[2],cells[4],cells[6]]);
      for(const triple of groups)if(triple.every(i=>values[i]||candidates[i]?.length))
        constraints.push({method:'magic_square',cells:triple,unique:true,goal:15,
          check:arr=>arr.reduce((a,b)=>a+b,0)===15,
          formatReason:(target,_idx,keep)=>formatSumReason('魔方阵该线',triple,15,target,keep,true)});
      continue;
    }
    if(type==='crystal_cage'){
      for(const group of rule.groups){
        if(group.length<2||group.length>5||
           group.some(i=>!isVisible(progress,i)))continue;
        const missing=group.filter(i=>!values[i]);
        // Wall cells need not belong to a classic Sudoku domain. If every
        // other cell in one crystal row/column is known, the last *positive*
        // candidate can still be checked without assuming blank=impossible.
        if(missing.length===1){
          const target=missing[0];
          const needed=rule.sum-group.filter(i=>i!==target)
            .reduce((sum,i)=>sum+values[i],0);
          if(needed>=1&&needed<=9)
            add('crystal_cage',target,whole(9).filter(x=>x!==needed),
              [needed],group.filter(i=>i!==target),
              formatSumReason('晶体笼该线',group,rule.sum,target,[needed],false),1,true);
        }
        if(group.some(i=>!values[i]&&!candidates[i]))continue;
        constraints.push({method:'crystal_cage',cells:group,unique:false,
          goal:rule.sum,
          check:arr=>arr.reduce((a,b)=>a+b,0)===rule.sum,
          formatReason:(target,_idx,keep)=>formatSumReason('晶体笼该线',group,rule.sum,target,keep,false)});
      }
      continue;
    }
    if(type==='renban'){
      if(cells.length>9||cells.some(i=>!isVisible(progress,i)))continue;
      const lists=cells.map(i=>values[i]?[values[i]]:
        candidates[i]||whole(domains[i]||9));
      const m=cells.length,maximum=Math.max(...cells.map(i=>domains[i]||9));
      if(m>maximum||lists.some(list=>!list.length))continue;
      const supported=lists.map(()=>new Set()),seenIntervals=[];
      function matching(start,forcedAt=-1,forcedDigit=0){
        const allowed=lists.map((list,i)=>list.filter(d=>
          d>=start&&d<start+m&&
          (i!==forcedAt||d===forcedDigit)));
        if(allowed.some(a=>!a.length))return false;
        const owner=Array(maximum+1).fill(-1);
        const visit=(i,visited)=>{
          for(const d of allowed[i]){
            if(visited.has(d))continue;
            visited.add(d);
            if(owner[d]<0||visit(owner[d],visited)){
              owner[d]=i;return true;
            }
          }
          return false;
        };
        return allowed.every((_,i)=>visit(i,new Set()));
      }
      for(let first=1;first+m-1<=maximum;first++){
        if(matching(first))seenIntervals.push(first);
      }
      if(!seenIntervals.length)continue;
      for(let j=0;j<m;j++)for(const d of lists[j]){
        if(seenIntervals.some(start=>matching(start,j,d)))
          supported[j].add(d);
      }
      const intervalsText=seenIntervals.map(s=>s+'–'+(s+m-1)).join('、');
      const placed=cells.filter(i=>values[i]).map(i=>fmt(i)+'＝'+values[i]);
      const placedPart=placed.length?'已填 '+placed.join('、')+'，':'';
      for(let j=0;j<m;j++){
        const cell=cells[j],prior=candidates[cell];
        if(!prior)continue;
        const keep=prior.filter(d=>supported[j].has(d));
        if(keep.length===prior.length)continue;
        add(type,cell,prior.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),
          '连续数线（'+fmtList(cells)+'，共 '+m+' 格）'+placedPart+
          '合法连续区间仅为 '+intervalsText+'；故 '+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。',
          2,true);
      }
      continue;
    }
    if(type==='little_killer'){
      const exact=tier>=2&&diagonalBudget-- > 0&&cells.every(i=>isVisible(progress,i))&&
        diagonalSupport(cells,cells.map(i=>values[i]?[values[i]]:candidates[i]),rule.sum,houses);
      if(exact){
        cells.forEach((i,k)=>{
          if(values[i])return;
          const keep=candidates[i].filter(d=>exact[k].has(d));
          if(keep.length===candidates[i].length)return;
          add(type,i,candidates[i].filter(d=>!keep.includes(d)),keep,cells.filter(j=>j!==i),
            stripPeriod(formatSumReason('小杀手斜线',cells,rule.sum,i,keep,false))+'（同行、列、宫内不可重复）。',2,true);
        });
      }else proveSum(cells,rule.sum,type,'小杀手斜线');
      continue;
    }
    if(type==='x_sums'){
      const lead=cells[0],before=values[lead]?[values[lead]]:
        candidates[lead]||whole(domains[lead]||9);
      const possible=before.filter(n=>sumSupports(cells.slice(0,n),rule.sum,n));
      if(!values[lead]){
        if(possible.length<before.length)
          add(type,lead,before.filter(d=>!possible.includes(d)),possible,
            cells.slice(1).filter(i=>isVisible(progress,i)),
            'X-Sums 要求从首格 '+fmt(lead)+' 起前 N 格之和为 '+rule.sum+
            '；按当前候选，仅 N＝'+fmtDigits(possible)+' 能凑出 '+rule.sum+
            '，故 '+fmt(lead)+' 只能是 '+fmtDigits(possible)+'。',2,true);
      }else if(possible.length){
        const n=values[lead];
        proveSum(cells.slice(0,n),rule.sum,type,
          'X-Sums 前 '+n+' 格（首格 '+fmt(lead)+'＝'+n+'）');
      }
      continue;
    }
    if(type==='sandwich'){
      if(cells.some(i=>!isVisible(progress,i)))continue;
      const left=cells.findIndex(i=>values[i]===1);
      const right=cells.findIndex(i=>values[i]===9);
      if(left<0||right<0||left===right)continue;
      const interior=cells.slice(Math.min(left,right)+1,Math.max(left,right));
      if(interior.length){
        proveSum(interior,rule.sum,type,
          '三明治（'+fmt(cells[left])+'＝1 与 '+fmt(cells[right])+'＝9 之间）');
      }
      continue;
    }
    if(type==='shared_ten'||type==='snake'){
      if(tier<2||!cells.every(i=>isVisible(progress,i))||
         !active.some(r=>r.type==='classic_sudoku'))continue;
      const board=Uint16Array.from(values,(v,i)=>v?1<<(v-1):
        (candidates[i]||[]).reduce((m,d)=>m|(1<<(d-1)),0));
      const snake=type==='snake';
      if(snake&&!standardBoxes(houses))continue;
      const support=snake?snakeFilter(rule,board)?.(board):tenSupport(cells,rule.divisors,board);
      if(!support)continue;
      const targets=snake?Array.from(board.keys()):cells;
      for(const [k,i] of targets.entries()){
        if(values[i]||!candidates[i])continue;
        const keep=candidates[i].filter(d=>support[k]&(1<<(d-1)));
        const reason=snake?(rule.books.includes(i)&&candidates[i].includes(i%9+1)&&!keep.includes(i%9+1)
          ?'所有可行蛇线都绕开此格。典籍格若索引自身就必须在蛇线上，因此不能填自己的列号。'
          :'所有可行蛇线都经过此格。蛇身只能填'+(rule.kind==='odd'?'奇数':'5 至 9')+'。'):
          '交叉格的数字按经过该格的线数均分。'+(rule.divisors[k]>1?'目标格按数字的 1/'+rule.divisors[k]+' 计入。':'')+
          '检查所有分段方式后，只保留能让每段恰好凑成 10 的候选。';
        add(type,i,candidates[i].filter(d=>!keep.includes(d)),keep,cells.filter(j=>j!==i),reason,2,true);
      }
      continue;
    }
    if(type==='queen_bishop_path'){
      if(tier<2||!active.some(r=>r.type==='classic_sudoku')||
         progress.visible.length!==81||!progress.visible.every(Boolean))continue;
      const board=Uint16Array.from(values,(v,i)=>v?1<<(v-1):
        (candidates[i]||[]).reduce((m,d)=>m|(1<<(d-1)),0));
      const res=queenBishopSupport(rule,board);
      if(!res)continue;
      const mandatorySet=new Set(res.mandatory);
      for(let i=0;i<81;i++){
        if(values[i]||!candidates[i])continue;
        const keep=candidates[i].filter(d=>res.keep[i]&(1<<(d-1)));
        const removed=candidates[i].filter(d=>!keep.includes(d));
        if(!removed.length)continue;
        const reason=mandatorySet.has(i)
          ?'从左下（R9C1）到右上（R1C9）的平地路径必须经过此格，因此只能填 4 至 7 的平地数字。'
          :keep.every(d=>d<=3)
            ?'该格是阻挡王后（9）或主教（8）视线落到必经路径格的唯一位置，因此必须填 1 至 3 作为挡墙。'
            :'必经路径格沿视线方向无挡墙相隔，该格不能填会看到路径的王后（9）或主教（8）。';
        add('queen_bishop_path',i,removed,keep,res.mandatory.filter(j=>j!==i),reason,2,true);
      }
      continue;
    }
    if(type==='equal_sum_path'){
      if(tier<2||!progress.visible.every(Boolean))continue;
      const board=Uint16Array.from(values,(v,i)=>v?1<<(v-1):
        (candidates[i]||[]).reduce((m,d)=>m|(1<<(d-1)),0));
      const res=equalSumPathSupport(rule,houses,rows,cols,board);
      if(!res)continue;
      const reason='从火箭到武器的跨宫等和路径不可自接触且必须避开星格；检查剩余 '+res.validCount+
        ' 条可行路径（每宫段和可能为 '+res.sums.join('、')+'）后，可排除该格不满足等和条件的候选。';
      const sources=[...cells,...res.commonCells];
      for(const [k,i] of res.activeCells.entries()){
        if(values[i]||!candidates[i])continue;
        const keep=candidates[i].filter(d=>res.keep[k]&(1<<(d-1)));
        const removed=candidates[i].filter(d=>!keep.includes(d));
        if(!removed.length)continue;
        add('equal_sum_path',i,removed,keep,sources.filter(j=>j!==i).slice(0,12),reason,2,true);
      }
      continue;
    }
    if(type==='numbered_room'){
      if(!cells.every(i=>isVisible(progress,i))||
         !houses.some(h=>h.n===9&&h.cells.length===9&&cells.every(i=>h.cells.includes(i))))continue;
      const lists=cells.map(i=>values[i]?[values[i]]:candidates[i]||[]);
      const possible=lists[0].filter(n=>n===1?rule.clue===1:
        n!==rule.clue&&lists[n-1].includes(rule.clue));
      if(!possible.length)continue;
      cells.forEach((cell,k)=>{
        if(values[cell])return;
        const before=lists[k];
        const keep=k===0?possible:before.filter(d=>d===rule.clue?
          possible.includes(k+1):possible.some(n=>n!==k+1));
        if(keep.length===before.length)return;
        const explanation='数字房线索要求首格 '+fmt(cells[0])+' 决定 '+rule.clue+' 所在位置；按当前候选，仅可能落在 '+
          possible.map(n=>'第 '+n+' 格 '+fmt(cells[n-1])).join('、')+
          '，故 '+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。';
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),explanation,2,true);
      });
      continue;
    }
    if(type==='map_eye'){
      const [clue,...ray]=cells,count=values[clue];
      if(!count||count>ray.length||!houses.some(h=>h.n===ray.length&&
        ['row','column'].includes(h.kind)&&ray.every(i=>h.cells.includes(i))))continue;
      // Do not inspect covered givens or marks. Allow every digit on the
      // covered part of the ray and only report visible consequences.
      const lists=ray.map(i=>!isVisible(progress,i)?whole(ray.length):
        values[i]?[values[i]]:candidates[i]||[]);
      const supports=skylineCandidates(ray,count,lists);
      if(!supports)continue;
      ray.forEach((i,k)=>{
        if(!isVisible(progress,i)||values[i])return;
        const bound=ray.length-count+1;
        const reason=k===0&&lists[k].some(d=>d>bound)?
          '要看见 '+count+' 个数，首格后面至少还要有 '+(count-1)+' 个更大的数。'+
          '本区最大数字是 '+ray.length+'，所以首格至多为 '+bound+'。':'';
        add(type,i,lists[k].filter(d=>!supports[k].includes(d)),
          supports[k],cells.filter(j=>j!==i),reason+'顺着眼睛的箭头，只看相邻分区的 '+
          ray.length+' 格。每遇到比前面所有数都大的数字才计一次，必须恰好看见 '+
          count+' 个数字。',3,true);
      });
      continue;
    }
    if(type==='skyscraper'){
      // True skyline visibility is counted only when all nine distinct
      // numbers form a proven row/column house. Reuse the same exact
      // prefix-state search as the level-five verifier.
      if(cells.length!==9||cells.some(i=>!isVisible(progress,i))||
         !houses.some(h=>h.n===9&&h.cells.length===9&&
           cells.every(i=>h.cells.includes(i))))continue;
      const lists=cells.map(i=>values[i]?[values[i]]:candidates[i]||[]);
      if(lists.some(list=>!list.length))continue;
      const supports=skylineCandidates(cells,rule.count,lists);
      if(!supports)continue;
      for(let k=0;k<9;k++){
        const cell=cells[k],before=candidates[cell];
        if(!before)continue;
        const keep=before.filter(d=>supports[k].includes(d));
        if(keep.length===before.length)continue;
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),
          '摩天楼线索要求从 '+fmt(cells[0])+' 向 '+fmt(cells.at(-1))+' 方向恰好可见 '+
          rule.count+' 栋楼；按当前候选组合，'+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。',3,true);
      }
      continue;
    }
    if(type==='arrow'){
      // An arrow has one circle digit and any number of shaft digits. Every
      // full-shaft sum is supported by exact DP, not by a 5-cell cutoff.
      const circle=cells[0],shaft=cells.slice(1);
      if(cells.some(i=>!isVisible(progress,i)))continue;
      const possibleCircle=values[circle]?[values[circle]]:
        candidates[circle]||whole(domains[circle]||9);
      const circleKeep=new Set(),shaftKeep=shaft.map(()=>new Set());
      for(const n of possibleCircle){
        const support=sumSupports(shaft,n);
        if(!support)continue;
        circleKeep.add(n);
        support.forEach((set,j)=>set.forEach(d=>shaftKeep[j].add(d)));
      }
      if(!circleKeep.size||shaftKeep.some(set=>set.size===0))continue;
      const circleList=[...circleKeep].sort((a,b)=>a-b);
      const before=candidates[circle];
      if(before){
        const keep=before.filter(d=>circleKeep.has(d));
        if(keep.length<before.length){
          const allShaftKnown=shaft.every(i=>values[i]);
          const shaftParts=shaft.map(i=>fmtCompact(i,values[i]?[values[i]]:(candidates[i]||whole(domains[i]||9))));
          let explanation;
          if(allShaftKnown){
            const sSum=shaft.reduce((s,i)=>s+values[i],0);
            explanation='箭头圆圈 '+fmt(circle)+' 等于箭杆（'+shaftParts.join('、')+'）之和，即 '+
              shaft.map(i=>values[i]).join('＋')+'＝'+sSum+'，故 '+fmt(circle)+'＝'+sSum+'。';
          }else{
            explanation='箭头圆圈 '+fmt(circle)+' 等于箭杆（'+
              (shaft.length<=4?shaftParts.join('、'):fmtList(shaft))+'）之和；按箭杆当前候选，总和只能是 '+
              fmtDigits(circleList)+'，故 '+fmt(circle)+' 只能是 '+fmtDigits(keep)+'。';
          }
          add(type,circle,before.filter(d=>!keep.includes(d)),keep,
            shaft,explanation,1,true);
        }
      }
      for(let j=0;j<shaft.length;j++){
        const cell=shaft[j],prior=candidates[cell];
        if(!prior)continue;
        const keep=prior.filter(d=>shaftKeep[j].has(d));
        if(keep.length===prior.length)continue;
        const otherShaft=shaft.filter(i=>i!==cell);
        const knownOther=otherShaft.filter(i=>values[i]);
        const unkOther=otherShaft.filter(i=>!values[i]);
        const circleDesc=values[circle]?fmt(circle)+'＝'+values[circle]:
          fmt(circle)+'∈{'+fmtDigits(circleList)+'}';
        let explanation;
        if(values[circle]&&!unkOther.length){
          const kSum=knownOther.reduce((s,i)=>s+values[i],0);
          explanation='箭头圆圈 '+circleDesc+'，箭杆其余格已填 '+
            knownOther.map(i=>fmt(i)+'＝'+values[i]).join('、')+
            (knownOther.length>1?'（合计 '+kSum+'）':'')+
            '，故 '+fmt(cell)+'＝'+values[circle]+'−'+kSum+'＝'+(values[circle]-kSum)+'。';
        }else{
          const otherText=otherShaft.length<=4
            ?otherShaft.map(i=>fmtCompact(i,values[i]?[values[i]]:(candidates[i]||whole(domains[i]||9)))).join('、')
            :fmtList(otherShaft);
          explanation='箭头圆圈 '+circleDesc+'，箭杆其余格为 '+otherText+
            '；为凑出圆圈之和，'+fmt(cell)+' 只能是 '+fmtDigits(keep)+'。';
        }
        add(type,cell,prior.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),explanation,1,true);
      }
      continue;
    }
    if(type==='killer'&&cells.length>5){
      proveSum(cells,rule.sum,'killer_sum','杀手笼');
      continue;
    }
    if(type==='kropki'){
      const [a,b]=cells;
      if(rule.dot==='white')
        relation(a,b,'kropki',(x,y)=>Math.abs(x-y)===1,
          (target,other,otherVals,keep)=>'白点两端（'+fmt(a)+'、'+fmt(b)+'）必须相差 1；'+
            fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
      else
        relation(a,b,'kropki',(x,y)=>Math.max(x,y)===2*Math.min(x,y),
          (target,other,otherVals,keep)=>'黑点两端（'+fmt(a)+'、'+fmt(b)+'）必须成 1:2；'+
            fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
      continue;
    }
    if(type==='xv'){
      const [a,b]=cells,sum=rule.sum;
      relation(a,b,'xv',(x,y)=>x+y===sum,
        (target,other,otherVals,keep)=>otherVals.length===1
          ?'XV 线索要求 '+fmt(a)+'＋'+fmt(b)+'＝'+sum+'；'+fmtState(other,otherVals)+
            '，故 '+fmt(target)+'＝'+sum+'−'+otherVals[0]+'＝'+(sum-otherVals[0])+'。'
          :'XV 线索要求 '+fmt(a)+'＋'+fmt(b)+'＝'+sum+'；'+fmtState(other,otherVals)+
            '，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
      continue;
    }
    if(type==='thermo'&&mapped&&
       cells.every(i=>domains[i])&&cells.slice(1).every(i=>isVisible(progress,i))&&
       !isVisible(progress,cells[0])){
      // The visible line runs back into fog. Its predecessor is in a
      // positive-digit grid, so the first exposed square cannot be 1.
      for(let j=1;j<cells.length;j++){
        const before=candidates[cells[j]];
        if(!before)continue;
        add(type,cells[j],before.filter(d=>d<=j),null,cells.slice(1,j),
          '温度计从相邻雾格伸出，雾格至少为 1。到这里已严格递增 '+j+
          ' 次，所以至少为 '+(j+1)+'。',1,true);
      }
    }
    if(mapped&&type==='whisper'){
      for(let k=1;k<cells.length;k++){
        const a=cells[k-1],b=cells[k];
        if(isVisible(progress,a)===isVisible(progress,b))continue;
        const [lit,fog]=isVisible(progress,a)?[a,b]:[b,a];
        if(!candidates[lit]||!candidates[fog])continue;
        const keep=candidates[lit].filter(d=>candidates[fog].some(x=>Math.abs(x-d)>=5));
        add(type,lit,candidates[lit].filter(d=>!keep.includes(d)),keep,
          peers[fog].map(p=>p.source),'耳语线伸进相邻雾格。用已填数字排除后，雾格只能选 '+
            candidates[fog].join('、')+'。目标格必须与其中一个数至少相差 5。',1,true);
      }
    }
    if(type==='whisper'||type==='thermo'||type==='reverse_thermo'){
      for(let j=1;j<cells.length;j++){
        const a=cells[j-1],b=cells[j];
        if(type==='whisper')
          relation(a,b,'whisper',(x,y)=>Math.abs(x-y)>=5,
            (target,other,otherVals,keep)=>'低语线相邻格 '+fmt(a)+'、'+fmt(b)+' 相差至少 5；'+
              fmtState(other,otherVals)+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。');
        else if(type==='thermo')
          relation(a,b,'thermo',(x,y)=>x<y,orderReason('温度计',a,b));
        else
          relation(a,b,'reverse_thermo',(x,y)=>x>y,orderReason('热风口线',b,a));
      }
      continue;
    }
    if(cells.length>5)continue; // Finite local proof budget for large maps.
    const eligible=cells.every(i=>values[i]||candidates[i]?.length);
    if(!eligible)continue;
    if(type==='killer'){
      const goal=rule.sum;
      constraints.push({method:'killer_sum',cells,unique:rule.unique,goal,
        check:arr=>arr.reduce((a,b)=>a+b,0)===goal,
        formatReason:(target,_idx,keep)=>formatSumReason('杀手笼',cells,goal,target,keep,rule.unique)});
    }else if(type==='between'&&cells.length>=3){
      const e1=cells[0],e2=cells.at(-1),mids=cells.slice(1,-1);
      constraints.push({method:'between',cells,unique:false,
        check:arr=>{
          const low=Math.min(arr[0],arr[arr.length-1]);
          const high=Math.max(arr[0],arr[arr.length-1]);
          return arr.slice(1,-1).every(x=>x>low&&x<high);
        },
        formatReason:(target,_idx,keep,poss)=>{
          if(target!==e1&&target!==e2)
            return '夹心线端点 '+fmtCompact(e1,poss[0])+'、'+fmtCompact(e2,poss.at(-1))+
              '，中间格 '+fmt(target)+' 必须严格介于两端之间，故只能是 '+fmtDigits(keep)+'。';
          const otherEnd=target===e1?e2:e1;
          const otherPoss=target===e1?poss.at(-1):poss[0];
          return '夹心线两端 '+fmt(target)+' 与 '+fmtCompact(otherEnd,otherPoss)+
            ' 须严格包住中间格（'+mids.map((m,idx)=>fmtCompact(m,poss[idx+1])).join('、')+
            '），故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
        }});
    }else if(type==='region_sum'){
      const indices=rule.segments.map(group=>group.map(i=>cells.indexOf(i)));
      const validSegSums=new Set();
      constraints.push({method:'region_sum',cells,unique:false,
        check:arr=>{
          const sums=indices.map(group=>group.reduce((sum,i)=>sum+arr[i],0));
          const ok=sums.every(s=>s===sums[0]);
          if(ok)validSegSums.add(sums[0]);
          return ok;
        },
        formatReason:(target,_idx,keep)=>{
          const segText=rule.segments.map(g=>fmtList(g,4)).join('；');
          const sumText=[...validSegSums].sort((a,b)=>a-b).join('、');
          return '区域和线各段（'+segText+'）总和须相等；按当前候选，公共段和只能是 '+
            sumText+'，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
        }});
    }else if(type==='entropic'||type==='modular'){
      const n=domains[cells[0]];
      if(!n||cells.some(i=>domains[i]!==n)||n%3!==0||cells.length<3)continue;
      const groupNames=type==='entropic'
        ?(n===6?['低(1–2)','中(3–4)','高(5–6)']:['低(1–3)','中(4–6)','高(7–9)'])
        :(n===6?['{1、4}','{2、5}','{3、6}']:['{1、4、7}','{2、5、8}','{3、6、9}']);
      for(let j=0;j+2<cells.length;j++){
        const segment=cells.slice(j,j+3);
        const group=type==='entropic'
          ?d=>Math.floor((d-1)/(n/3))
          :d=>(d-1)%3;
        constraints.push({method:type,cells:segment,unique:false,
          check:arr=>new Set(arr.map(group)).size===3,
          formatReason:(target,_idx,keep,poss)=>{
            const otherDesc=segment.map((o,k)=>({o,k})).filter(({o})=>o!==target).map(({o,k})=>{
              const gs=[...new Set(poss[k].map(group))];
              if(gs.length===1)return fmt(o)+' 仅属 '+groupNames[gs[0]];
              return fmtCompact(o,poss[k]);
            });
            return (type==='entropic'?'熵线':'模三线')+'连续三格（'+segment.map(fmt).join('、')+
              '）须分属 '+groupNames.join('、')+' 三组；'+otherDesc.join('，')+
              '，故 '+fmt(target)+' 只能是 '+fmtDigits(keep)+'。';
          }});
      }
    }
  }
  // Tiny arithmetic/sequence constraints are exhaustively enumerated, but
  // only to generate *supported candidates*, never a speculative solution.
  for(const rule of constraints){
    const {cells}=rule,poss=cells.map(i=>values[i]?[values[i]]:candidates[i]||[]);
    if(poss.some(x=>!x.length))continue;
    let budget=30000,stopped=false;
    const supported=cells.map(()=>new Set()),assign=[];
    const walk=k=>{
      if(--budget<0){stopped=true;return;}
      if(k===cells.length){
        if(rule.check(assign))for(let j=0;j<cells.length;j++)supported[j].add(assign[j]);
        return;
      }
      for(const d of poss[k]){
        if(rule.unique&&assign.includes(d))continue;
        if(rule.goal!==undefined&&assign.reduce((a,b)=>a+b,0)+d>rule.goal)continue;
        assign.push(d);walk(k+1);assign.pop();
        if(stopped)return;
      }
    };
    walk(0);
    if(stopped||supported.some(s=>s.size===0))continue;
    for(let j=0;j<cells.length;j++){
      const i=cells[j],original=candidates[i];
      if(!original)continue;
      const keep=original.filter(d=>supported[j].has(d));
      if(keep.length===original.length)continue;
      const reason=rule.formatReason?rule.formatReason(i,j,keep,poss):rule.reason;
      add(rule.method,i,original.filter(d=>!keep.includes(d)),keep,
        cells.filter(x=>x!==i),reason,1,true);
    }
  }
  // A direct dot deduction on a selected pencil mark takes priority over
  // a more complex chain in a different part of the board.
  const focusedDot=options.some(({step})=>step.method==='kropki'&&step.cell===focus&&
    step.removed.some(d=>notes[focus].includes(d)));
  if(!focusedDot&&tier>=3&&active.some(rule=>rule.type==='kropki')){
    const lists=candidates.map((ds,i)=>!isVisible(progress,i)?null:values[i]?[values[i]]:ds);
    for(const {cells,support,count,cages} of linkedGroups(active,houses,lists)){
      for(const i of cells){
        if(values[i])continue;
        const keep=[...support.get(i)].sort((a,b)=>a-b);
        if(keep.length===candidates[i].length)continue;
        const reason='相连的黑白点组（'+fmtList(cells,8)+'）'+
          (cages.length?'结合笼和 '+cages.join('、')+' ':'')+
          '共有 '+count+' 种局部排列，故 '+fmt(i)+' 只能取 '+fmtDigits(keep)+'。';
        add('linked_group',i,candidates[i].filter(d=>!support.get(i).has(d)),keep,
          cells.filter(j=>j!==i),reason,3,true);
      }
    }
  }
  return null;
}
