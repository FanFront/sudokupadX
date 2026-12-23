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
    if(!values[a])add(method,a,ca.filter(v=>!keepA.includes(v)),keepA,[b],description,1,true);
    if(!values[b])add(method,b,cb.filter(v=>!keepB.includes(v)),keepB,[a],description,1,true);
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
  function proveSum(indices,goal,method,reason){
    const supported=sumSupports(indices,goal);
    if(!supported)return;
    for(let j=0;j<indices.length;j++){
      const cell=indices[j],before=candidates[cell];
      if(!before)continue;
      const keep=before.filter(d=>supported[j].has(d));
      add(method,cell,before.filter(d=>!keep.includes(d)),keep,
        indices.filter(i=>i!==cell),reason,2,true);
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
    if(type==='reverse_whisper'&&rule.closed)
      relation(cells.at(-1),cells[0],type,(x,y)=>Math.abs(x-y)<5,
        '幻象大厅的颠倒耳语线首尾相接，相邻数字之差必须小于 5。');
    if(['palindrome','parity_line','prime_sum','reverse_whisper'].includes(type)){
      for(let j=0;j<Math.floor((type==='palindrome'?cells.length:0)/2);j++)
        relation(cells[j],cells[cells.length-1-j],'palindrome',
          (x,y)=>x===y,'回文线以中心对称的两格必须填写相同数字。');
      if(type!=='palindrome')for(let j=1;j<cells.length;j++){
        const relationTest=type==='parity_line'
          ?(x,y)=>(x%2)!==(y%2)
          :type==='prime_sum'
            ?(x,y)=>[2,3,5,7,11,13,17].includes(x+y)
            :(x,y)=>Math.abs(x-y)<5;
        const description=type==='parity_line'
          ?'奇偶线相邻数字必须一奇一偶。'
          :type==='prime_sum'?'相邻数字之和必须是质数。'
            :'反低语线相邻数字的差必须小于 5。';
        relation(cells[j-1],cells[j],type,relationTest,description);
      }
      continue;
    }
    if(type==='odd'||type==='even'){
      for(const cell of cells){
        if(values[cell]||!isVisible(progress,cell))continue;
        const before=candidates[cell]||whole(domains[cell]||9);
        const keep=before.filter(d=>type==='odd'?d%2===1:d%2===0);
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,[],
          type==='odd'?'题目明确将此格标记为奇数。':
            '题目明确将此格标记为偶数。',1,true);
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
      relation(cells[0],cells[1],type,(x,y)=>x<y,
        '结构化不等号指定第一个格的数字严格小于第二个格。');
      continue;
    }
    if(type==='clone'){
      const groups=rule.groups;
      for(let k=0;k<groups[0].length;k++)for(let j=1;j<groups.length;j++)
        relation(groups[0][k],groups[j][k],type,(a,b)=>a===b,
          '克隆区域中相同位置的数字必须完全相同。');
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
      let valid=false;
      const walk=(k,ascending)=>{
        if(k===cells.length){
          valid=true;
          assign.forEach((d,j)=>supported[j].add(d));
          return;
        }
        for(const d of lists[k]){
          if(k>0&&(ascending?d<=assign[k-1]:d>=assign[k-1]))continue;
          assign.push(d);walk(k+1,ascending);assign.pop();
        }
      };
      walk(0,true);walk(0,false);
      if(!valid)continue;
      for(let j=0;j<cells.length;j++){
        const cell=cells[j],before=candidates[cell];
        if(!before)continue;
        const keep=before.filter(d=>supported[j].has(d));
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),
          '破损温度计的圆头虽然未知，但整条线必须沿某一个方向严格递增。两种方向都不允许的候选数可以排除。',
          2,true);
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
              ?'反黑点规则：任意正交相邻两格的数字不能成 2:1 倍数关系。'
              :'灰色格与任一正交邻格的数字差不能达到 5。');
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
              '反 XV 区域中的正交相邻格数字和不能为 5 或 10。');
          else if(required==='lava')
            relation(a,b,type,(x,y)=>Math.abs(x-y)>=2,
              '相邻岩浆格的数字差至少为 2。');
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
        const smaller=type==='shadow_lower';
        relation(cells[0],cells[j],type,(x,y)=>smaller?x<y:x>y,
          smaller?'暗格数字必须小于指定的相邻普通格数字。'
            :'高值格数字必须大于指定的相邻格数字。');
      }
      continue;
    }
    if(type==='zipline'){
      const mid=Math.floor(cells.length/2);
      for(let j=0;j<mid;j++){
        const triple=[cells[mid],cells[j],cells[cells.length-1-j]];
        if(triple.every(i=>values[i]||candidates[i]?.length))
          constraints.push({method:'zipline',cells:triple,unique:false,
            check:arr=>arr[0]===arr[1]+arr[2],
            reason:'拉链线中距中心等远的两格数字之和等于中心格数字。'});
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
          reason:'魔方阵的每行、每列和两条主对角线的数字之和都是 15。'});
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
              '晶体笼这一行或列总和为 '+rule.sum+
              '，减去已填数字后，这格只可能是 '+needed+'。',1,true);
        }
        if(group.some(i=>!values[i]&&!candidates[i]))continue;
        constraints.push({method:'crystal_cage',cells:group,unique:false,
          goal:rule.sum,
          check:arr=>arr.reduce((a,b)=>a+b,0)===rule.sum,
          reason:'晶体笼每条指定的行或列数字之和必须为 '+rule.sum+'。'});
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
      for(let j=0;j<m;j++){
        const cell=cells[j],prior=candidates[cell];
        if(!prior)continue;
        const keep=prior.filter(d=>supported[j].has(d));
        add(type,cell,prior.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),
          '连续线中所有数字必须恰好构成一段互不重复的连续整数，排除无法参与任何完整匹配的候选数。',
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
          add(type,i,candidates[i].filter(d=>!keep.includes(d)),keep,cells.filter(j=>j!==i),
            '小杀手斜线总和为 '+rule.sum+'。同一行、列、宫或其他不重复组内不能重复，排除不符合这些条件的组合。',2,true);
        });
      }else proveSum(cells,rule.sum,type,
        '小杀手斜线上全部数字之和等于 '+rule.sum+'；对角线允许重复数字。');
      continue;
    }
    if(type==='x_sums'){
      const lead=cells[0],before=values[lead]?[values[lead]]:
        candidates[lead]||whole(domains[lead]||9);
      const possible=before.filter(n=>sumSupports(cells.slice(0,n),rule.sum,n));
      if(!values[lead])
        add(type,lead,before.filter(d=>!possible.includes(d)),possible,
          cells.slice(1).filter(i=>isVisible(progress,i)),
          '从提示所在边向内数前 N 格的和为 '+rule.sum+
          '，其中 N 就是首格的数字。',2,true);
      else if(possible.length){
        const n=values[lead];
        proveSum(cells.slice(0,n),rule.sum,type,
          '本行或列的首格是 '+n+'，因此靠近外侧的前 '+n+
          ' 格数字之和等于 '+rule.sum+'。');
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
          '两端数字 1 和 9 已确定，其间格子的数字之和等于 '+rule.sum+'。');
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
      const explanation='从线索侧看，首格的数字决定 '+rule.clue+' 所在的位置。'+
        '按首格和各落点的候选，可能的位置为第 '+possible.join('、')+' 格。';
      cells.forEach((cell,k)=>{
        if(values[cell])return;
        const before=lists[k];
        const keep=k===0?possible:before.filter(d=>d===rule.clue?
          possible.includes(k+1):possible.some(n=>n!==k+1));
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
        add(type,cell,before.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),
          '从题目箭头方向看去，只有 '+rule.count+
          ' 栋楼可见；高数字会遮挡后方较小的数字。',3,true);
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
      const explanation='圆圈中的数字必须等于整条箭杆上数字之和；'+
        '排除不能被另一侧剩余数字组合支持的候选。';
      const before=candidates[circle];
      if(before){
        const keep=before.filter(d=>circleKeep.has(d));
        add(type,circle,before.filter(d=>!keep.includes(d)),keep,
          shaft,explanation,1,true);
      }
      for(let j=0;j<shaft.length;j++){
        const cell=shaft[j],prior=candidates[cell];
        if(!prior)continue;
        const keep=prior.filter(d=>shaftKeep[j].has(d));
        add(type,cell,prior.filter(d=>!keep.includes(d)),keep,
          cells.filter(i=>i!==cell),explanation,1,true);
      }
      continue;
    }
    if(type==='killer'&&cells.length>5){
      proveSum(cells,rule.sum,'killer_sum',
        '该杀手笼内数字之和等于 '+rule.sum+
        '；在所有可能的和中都不存在的候选可排除。');
      continue;
    }
    if(type==='kropki'){
      const [a,b]=cells;
      if(rule.dot==='white')
        relation(a,b,'kropki',(x,y)=>Math.abs(x-y)===1,
          '白点两端必须相差 1。');
      else
        relation(a,b,'kropki',(x,y)=>Math.max(x,y)===2*Math.min(x,y),
          '黑点两端的数字必须为 1:2。');
      continue;
    }
    if(type==='xv'){
      const [a,b]=cells,sum=rule.sum;
      relation(a,b,'xv',(x,y)=>x+y===sum,
        '题目指定这两格的数字之和为 '+sum+'。');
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
        if(type==='whisper')
          relation(cells[j-1],cells[j],'whisper',
            (x,y)=>Math.abs(x-y)>=5,
            '低语线相邻两格的数字相差至少 5。');
        else if(type==='thermo')
          relation(cells[j-1],cells[j],'thermo',(x,y)=>x<y,
            '已注明的温度计从圆头开始严格递增。');
        else
          relation(cells[j-1],cells[j],'reverse_thermo',(x,y)=>x>y,
            '已标注的热风口线从圆头开始严格递减。');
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
        reason:'明确标注的杀手笼总和是 '+goal+
          (rule.unique?'，各格数字不能重复。':'。')});
    }else if(type==='renban'){
      constraints.push({method:'renban',cells,unique:true,
        check:arr=>Math.max(...arr)-Math.min(...arr)===arr.length-1,
        reason:'连续数线的数字是一组互不重复的连续整数。'});
    }else if(type==='between'&&cells.length>=3){
      constraints.push({method:'between',cells,unique:false,
        check:arr=>{
          const low=Math.min(arr[0],arr[arr.length-1]);
          const high=Math.max(arr[0],arr[arr.length-1]);
          return arr.slice(1,-1).every(x=>x>low&&x<high);
        },
        reason:'夹心线中间的数字必须介于两个端点之间。'});
    }else if(type==='arrow'&&cells.length>=3){
      constraints.push({method:'arrow',cells,unique:false,
        check:arr=>arr[0]===arr.slice(1).reduce((sum,x)=>sum+x,0),
        reason:'箭头圆圈的数字等于箭杆数字之和。'});
    }else if(type==='region_sum'){
      const indices=rule.segments.map(group=>group.map(i=>cells.indexOf(i)));
      constraints.push({method:'region_sum',cells,unique:false,
        check:arr=>{
          const sums=indices.map(group=>group.reduce((sum,i)=>sum+arr[i],0));
          return sums.every(s=>s===sums[0]);
        },reason:'结构化区域和线注明各段数字的总和相同。'});
    }else if(type==='entropic'||type==='modular'){
      const n=domains[cells[0]];
      if(!n||cells.some(i=>domains[i]!==n)||n%3!==0||cells.length<3)continue;
      for(let j=0;j+2<cells.length;j++){
        const segment=cells.slice(j,j+3);
        const group=type==='entropic'
          ?d=>Math.floor((d-1)/(n/3))
          :d=>(d-1)%3;
        constraints.push({method:type,cells:segment,unique:false,
          check:arr=>new Set(arr.map(group)).size===3,
          reason:type==='entropic'
            ?'熵线连续三格分别来自三个不同数字区间。'
            :'模三线连续三格对 3 的余数互不相同。'});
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
      add(rule.method,i,original.filter(d=>!keep.includes(d)),keep,
        cells.filter(x=>x!==i),rule.reason,1,true);
    }
  }
  // A direct dot deduction on a selected pencil mark takes priority over
  // a more complex chain in a different part of the board.
  const focusedDot=options.some(({step})=>step.method==='kropki'&&step.cell===focus&&
    step.removed.some(d=>notes[focus].includes(d)));
  if(!focusedDot&&tier>=3&&active.some(rule=>rule.type==='kropki')){
    const lists=candidates.map((ds,i)=>!isVisible(progress,i)?null:values[i]?[values[i]]:ds);
    for(const {cells,support,count,cages} of linkedGroups(active,houses,lists)){
      const reason='同时满足相连的黑白点关系'+(cages.length?'、笼和 '+cages.join('、'):'')+
        '及所在不重复组的限制后，共有 '+count+' 种局部排列。';
      for(const i of cells){
        if(values[i])continue;
        const keep=[...support.get(i)].sort((a,b)=>a-b);
        add('linked_group',i,candidates[i].filter(d=>!support.get(i).has(d)),keep,
          cells.filter(j=>j!==i),reason+'目标格只能取 '+keep.join('、')+'。',3,true);
      }
    }
  }
  return null;
}
