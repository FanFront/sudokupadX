// Board layout, house extraction, and shared primitives for adventure hint evaluation.
import {standardBoxDimensions} from './normalize-rules.js';

export const SIZES=new Set([4,6,9]);
export const whole=n=>Array.from({length:n},(_,i)=>i+1);
export const distinct=a=>[...new Set(a)];
export function combinations(items,k){
  if(k===0)return [[]];
  if(items.length<k)return [];
  const out=[];
  for(let i=0;i<=items.length-k;i++){
    for(const tail of combinations(items.slice(i+1),k-1))out.push([items[i],...tail]);
  }
  return out;
}
export const digit=(value,n=9)=>/^[1-9]$/.test(String(value??''))&&Number(value)<=n?Number(value):0;
export const isVisible=(progress,i)=>progress.visible?.[i]!==false;
export const noteDigits=(cell,n)=>distinct((cell?.center?.length?cell.center:cell?.corner||[])
  .map(x=>digit(x,n)).filter(Boolean));
export const point=(pair,rows,cols)=>{
  if(!Array.isArray(pair)||pair.length<2)return -1;
  const [r,c]=pair;
  return Number.isInteger(r)&&Number.isInteger(c)&&r>=0&&c>=0&&r<rows&&c<cols
    ?r*cols+c:-1;
};
// The source SCL line and overlay collections contain render instructions.
// They are not a source of solver axioms. Variant rules come from typed data.
function squareSector(s,rows,cols){
  if(!SIZES.has(s?.width)||s.width!==s.height||
     ![s.top,s.left].every(Number.isInteger)||s.top<0||s.left<0||
     s.top+s.height>rows||s.left+s.width>cols)return false;
  const rules=s.rules||'';
  if(!/sudoku|数独|宫|box|row.*col/i.test(rules)||
     /fillomino|数填方|not a sudoku|无数独规则/i.test(rules))return false;
  // A 9x9 story panel describing a different-size puzzle is not proof that
  // the 9x9 rectangle has standard 9x9 row/column restrictions.
  const range=rules.match(/(?:填入|digits?|数字)[^。\n]{0,40}1\s*(?:至|到|–|-|~|through|to)\s*(\d+)/i);
  if(range&&Number(range[1])!==s.width)return false;
  return true;
}
function explicitlyClassicalNine(puzzle){
  if(puzzle.rows!==9||puzzle.cols!==9)return false;
  const description=String(puzzle.rules||'');
  if(/not a sudoku|no sudoku rules|不是.*数独|无数独规则|非数独|not standard sudoku/i.test(description))
    return false;
  // The authored phrase "ordinary/standard Sudoku" explicitly includes
  // classic row/column/box rules, even when it does not spell them out.
  if(/标准数独|普通数独|standard sudoku|classic sudoku|regular sudoku/i
      .test(description))return true;
  // SudokuMaker commonly writes "each row, column and box", with
  // "each" appearing only once. The second word is still an explicit
  // column constraint, not an inference from any drawing/color.
  const rows=/(每行|各行|each row|every row|all rows)/i.test(description);
  const columns=/(每列|各列|each column|every column|all columns)/i
    .test(description)||
    /\brows?\s*[,，、]\s*(?:and\s+)?(?:columns?|cols?)\b/i.test(description);
  return rows&&columns;
}
function hiddenRegionLayout(puzzle){
  // A number grid whose jigsaw regions are part of the *puzzle* must not
  // acquire those regions from a solved/author-private layout. Until the
  // player actually establishes the partition, only shown row/column rules
  // and separately typed clues may support a hint.
  const text=String(puzzle.rules||'');
  return /(?:区域|宫|星系)[^。\n]{0,28}(?:自行推导|待推断|未知|自行构建|自行划分)|(?:deduce|construct|unknown|hidden)[^.!\n]{0,45}(?:regions?|region boundaries|jigsaw)/i
    .test(text);
}
export function gridsAndHouses(puzzle,typedRules=[]){
  const {rows,cols}=puzzle,total=rows*cols;
  const domains=Array(total).fill(0),houses=[],seen=new Set();
  const latin=typedRules.some(r=>r.type==='latin_square');
  const authoredRegions=latin||hiddenRegionLayout(puzzle)?[]:puzzle.regions||[];
  const add=(indices,kind,n,description)=>{
    const members=distinct(indices.filter(i=>Number.isInteger(i)&&i>=0&&i<total));
    if(members.length<2)return;
    const key=[...members].sort((a,b)=>a-b).join(',');
    if(seen.has(key))return;
    seen.add(key);houses.push({cells:members,kind,n,description});
  };
  // Pinned maps have an exact partition, including jigsaw regions.
  // Never fill gaps in that partition using prose or decorative cages.
  if(Array.isArray(puzzle.hintConstraints)&&puzzle.hintConstraints.some(r=>r?.type==='map_grid')){
    const sectors=[];
    for(const {type,cells,groups,name} of typedRules){
      if(type!=='map_grid')continue;
      const n=groups.length;
      sectors.push({top:Math.floor(cells[0]/cols),left:cells[0]%cols,width:n,height:n,title:name});
      for(const i of cells)domains[i]=Math.min(domains[i]||n,n);
      for(let j=0;j<n;j++){
        add(cells.slice(j*n,j*n+n),'row',n,name+'第 '+(j+1)+' 行');
        add(whole(n).map(r=>cells[(r-1)*n+j]),'column',n,name+'第 '+(j+1)+' 列');
        add(groups[j],'box',n,name+'第 '+(j+1)+' 宫');
      }
    }
    return {domains,houses,sectors};
  }
  const sectors=(puzzle.sectors||[]).filter(s=>squareSector(s,rows,cols));
  const mini=typedRules.find(r=>r.type==='mini_regions');
  if(mini){
    const n=mini.groups[0].length;
    for(const i of mini.cells)domains[i]=n;
    for(const group of mini.groups)add(group,'region',n,'迷你区域');
    for(const axis of ['row','column']){
      const lines=new Map();
      for(const i of mini.cells){
        const key=axis==='row'?Math.floor(i/cols):i%cols;
        if(!lines.has(key))lines.set(key,[]);
        lines.get(key).push(i);
      }
      for(const indices of lines.values())add(indices,axis,n,'迷你数独'+(axis==='row'?'行':'列'));
    }
    return {domains,houses,sectors:[]};
  }
  // Standalone linked puzzles are regular 9×9 boards, not giant sectors.
  // The explicit author rule / typed declaration establishes the domain.
  // Variant-only artwork NEVER establishes full-board Sudoku restrictions.
  const classic=typedRules.some(rule=>rule.type==='classic_sudoku')||
    explicitlyClassicalNine(puzzle);
  if(classic||latin){
    for(let i=0;i<81;i++)domains[i]=9;
    for(let r=0;r<9;r++){
      add(whole(9).map(c=>r*9+c-1),'row',9,'标准数独第 '+(r+1)+' 行');
      add(whole(9).map(c=>(c-1)*9+r),'column',9,
        '标准数独第 '+(r+1)+' 列');
    }
    const chaos=typedRules.find(r=>r.type==='chaos');
    if(latin&&chaos?.groups)chaos.groups.forEach(cells=>add(cells,cells.length===9?'box':'unique',
      cells.length===9?9:0,cells.length===9?'已核验的九格宫':'已核验的同色同宫格'));
    const regions=authoredRegions.filter(group=>
      Array.isArray(group)&&group.length===9);
    const listed=regions.map(group=>group.map(pair=>point(pair,rows,cols)));
    const valid=listed.length===9&&listed.flat().length===81&&
      new Set(listed.flat()).size===81&&listed.flat().every(i=>i>=0);
    if(valid)listed.forEach((cells,index)=>add(cells,'box',9,
      '标准数独第 '+(index+1)+' 宫'));
    else if(!latin&&(/(每宫|每个宫|每个九宫格|box|3[×x]3)/i.test(puzzle.rules||'')||
      typedRules.some(rule=>rule.type==='classic_sudoku'))){
      for(let r=0;r<9;r+=3)for(let c=0;c<9;c+=3)
        add(Array.from({length:9},(_,i)=>(r+Math.floor(i/3))*9+c+i%3),
          'box',9,'标准数独 3×3 宫');
    }
    sectors.push({top:0,left:0,width:9,height:9,
      title:'9×9 完整数独',rules:'标准数独'});
  }
  for(const s of (puzzle.sectors||[]).filter(s=>squareSector(s,rows,cols))){
    const n=s.width;
    for(let r=0;r<n;r++)for(let c=0;c<n;c++){
      const i=(s.top+r)*cols+s.left+c;
      domains[i]=domains[i]?Math.min(domains[i],n):n;
    }
    const title=s.title||n+'×'+n+' 数独';
    for(let i=0;i<n;i++){
      add(whole(n).map(v=>(s.top+i)*cols+s.left+v-1),'row',n,title+'第 '+(i+1)+' 行');
      add(whole(n).map(v=>(s.top+v-1)*cols+s.left+i),'column',n,title+'第 '+(i+1)+' 列');
    }
    const text=s.rules||'';
    if(!/irregular|jigsaw|不规则|无宫|no boxes|latin square/i.test(text)){
      // Sector box dimensions follow width × height notation. In the
      // original Sudokuvania 1, "2×3 宫" is two columns and three rows.
      // Reversing the dimensions falsely treats correct digits as duplicates.
      let h=n===9?3:2,w=n===9?3:2;
      if(n===6){
        const explicit=text.match(/([23])\s*[×xX*]\s*([23])\s*(?:宫|box|region)/i);
        // A 6×6 Sudoku might have either 2×3 or 3×2 boxes. When the
        // authored sector does not specify which, do not invent a box house.
        if(!explicit||Number(explicit[1])*Number(explicit[2])!==6)continue;
        w=Number(explicit[1]);h=Number(explicit[2]);
      }
      for(let r=0;r<n;r+=h)for(let c=0;c<n;c+=w){
        add(Array.from({length:h*w},(_,j)=>
          (s.top+r+Math.floor(j/w))*cols+s.left+c+j%w),'box',n,
          title+' · '+h+'×'+w+' 宫');
      }
    }
  }
  for(const r of typedRules){
    if(r.type!=='unique_set')continue;
    if(r.domain&&r.n){
      for(const i of r.cells)domains[i]=domains[i]?Math.min(domains[i],r.n):r.n;
    }
    add(r.cells,r.domain?'box':'unique',r.n||0,r.label||'题面指定的不重复组');
  }
  for(const region of authoredRegions){
    if(Array.isArray(region)){
      const cells=region.map(p=>point(p,rows,cols));
      const n=SIZES.has(cells.length)?cells.length:0;
      add(cells,'region',n,'题面标示的不重复区域');
    }
  }
  for(const cage of puzzle.cages||[]){
    if(cage?.unique!==true||!Array.isArray(cage.cells))continue;
    const cells=cage.cells.map(p=>point(p,rows,cols));
    if(cells.length<=9) add(cells,'unique',0,'题面指定的不重复组');
  }
  if(!houses.length&&Array.isArray(puzzle.hintRules)&&rows===cols&&SIZES.has(rows)){
    const spec=standardBoxDimensions(rows);
    if(spec){
      const [bh,bw]=spec;
      domains.fill(rows);
      for(let i=0;i<rows;i++){
        add(whole(rows).map(c=>i*cols+c-1),'row',rows,'标准数独第 '+(i+1)+' 行');
        add(whole(rows).map(r=>(r-1)*cols+i),'column',rows,'标准数独第 '+(i+1)+' 列');
      }
      for(let r=0;r<rows;r+=bh)for(let c=0;c<cols;c+=bw){
        add(Array.from({length:bh*bw},(_,j)=>(r+Math.floor(j/bw))*cols+c+j%bw),
          'box',rows,'标准数独 · '+bh+'×'+bw+' 宫');
      }
      sectors.push({top:0,left:0,width:rows,height:cols,
        title:rows+'×'+cols+' 数独',rules:'标准数独'});
    }
  }
  return {domains,houses,sectors};
}
