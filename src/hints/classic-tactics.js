// Candidate propagation, step scoring, and classic Sudoku tactics for adventure hints.
import {whole,distinct,combinations,digit,isVisible,noteDigits} from './board-layout.js';
import {hintImpact} from './priority.js';

export function runCandidates(puzzle,progress,houses,domains,trustNotes=false,activeRules=[]){
  const total=puzzle.rows*puzzle.cols;
  const values=Array(total).fill(0),candidates=Array(total).fill(null),peers=Array.from({length:total},()=>[]);
  for(let i=0;i<total;i++){
    if(isVisible(progress,i)){
      values[i]=digit(puzzle.cells[i]?.given??progress.cells[i]?.value,9);
    }
    if(domains[i]&&values[i]===0)candidates[i]=whole(domains[i]);
  }
  for(const house of houses){
    for(const i of house.cells){
      if(values[i])continue;
      for(const j of house.cells){
        if(i!==j&&values[j]&&isVisible(progress,j)){
          peers[i].push({digit:values[j],source:j,house});
        }
      }
    }
  }
  for(let i=0;i<total;i++)if(candidates[i]){
    const excluded=new Set(peers[i].map(p=>p.digit));
    candidates[i]=candidates[i].filter(d=>!excluded.has(d));
    if(!candidates[i].length)candidates[i]=null;
  }
  // Session-only proofs are supplied by the editor, never by imported SCL.
  if(!trustNotes&&progress.proven){
    for(const [key,allowed] of Object.entries(progress.proven)){
      const i=Number(key);
      if(!isVisible(progress,i)||!candidates[i]||values[i])continue;
      candidates[i]=candidates[i].filter(d=>allowed.includes(d));
      if(!candidates[i].length)return {invalidDomain:true};
    }
  }
  let assumed=false,notesConflict=false;
  if(trustNotes){
    const ruleCells=new Set(activeRules.flatMap(rule=>rule.cells||[]));
    for(let i=0;i<total;i++){
      if(!isVisible(progress,i)||values[i]||(!domains[i]&&!ruleCells.has(i)))continue;
      const marks=noteDigits(progress.cells[i],domains[i]||9);
      if(!marks.length)continue;
      assumed=true;
      const legal=domains[i]?candidates[i]||[]:whole(9);
      candidates[i]=legal.filter(d=>marks.includes(d));
      if(!candidates[i].length)notesConflict=true;
    }
    for(const house of houses){
      const singles=house.cells.flatMap(i=>values[i]?[values[i]]:
        candidates[i]?.length===1?candidates[i]:[]);
      if(new Set(singles).size!==singles.length)notesConflict=true;
      if(house.n&&house.cells.length===house.n&&whole(house.n).some(d=>
        !house.cells.some(i=>values[i]===d||candidates[i]?.includes(d))))notesConflict=true;
    }
  }
  return {values,candidates,peers,assumed,notesConflict};
}

export function scoreStep(step,notes,focus,tier,variant=false){
  if(step.level>tier)return -Infinity;
  const marked=notes[step.cell]||[];
  const impact=hintImpact(step,marked);
  if(!impact.rank)return -Infinity;
  // Impact category dominates focus, note presence, method and technique level.
  let points=impact.rank*100000+impact.count*1800;
  // An unmarked empty cell may have many theoretical exclusions from 1..9.
  // These are not actual player progress: prefer a proved deletion from a
  // written candidate (including advanced variant rules) instead. Keep such
  // unmarked hints only as a fallback for players who do not use notes.
  if(!marked.length&&impact.rank!==3)points-=400000;
  if(marked.length)points+=150;
  if(variant)points+=160;
  if(step.cell===focus)points+=400;
  else if(focus>=0)points+=Math.max(0,90-Math.abs(step.cell-focus));
  return points-step.level*7;
}

export function evaluateClassicTactics({puzzle,progress,domains,houses,sectors,state,tier,add}){
  const {rows,cols}=puzzle,total=rows*cols,{values,candidates,peers}=state;
  // A candidate already excluded by a visible digit is not a useful hint
  // unless the player still has that digit in their notes.
  for(let i=0;i<total;i++)if(isVisible(progress,i)&&!values[i]){
    const known=peers[i];
    const initial=whole(domains[i]||9);
    const unique=distinct(known.map(p=>p.digit)).filter(d=>initial.includes(d));
    if(unique.length){
      // These exclusions all follow independently from visible fixed digits.
      // Offer one actionable batch instead of repeating a one-digit hint.
      const witnesses=unique.map(d=>known.find(p=>p.digit===d));
      const marked=progress.entryId==='boss-mtrhhm8g95'&&witnesses.find(p=>
        p.house.kind==='box'||p.house.kind==='unique');
      add(witnesses.every(p=>p.house.kind==='magic')?'magic_square':'peer_elimination',
        i,unique,initial.filter(v=>!unique.includes(v)),
        witnesses.map(p=>p.source),
        (marked?marked.house.description+'中，R'+(Math.floor(marked.source/9)+1)+'C'+
          (marked.source%9+1)+' 已填 '+marked.digit+'，目标格不能重复。':'')+
        '目标格所在已验证不重复组中已填入 '+unique.join('、')+
        '，因此这些数字都不能再填入目标格。',1,
        witnesses.some(p=>p.house.kind==='magic'),initial);
    }
    if(candidates[i]?.length===1){
      const d=candidates[i][0];
      add('naked_single',i,initial.filter(v=>v!==d),[d],
        known.filter(p=>p.digit!==d).map(p=>p.source),
        '根据目标格所在各行、列和宫（或其他不重复组）内已知数字的排除，唯一剩下的候选数是 '+d+'。',1,false,initial);
    }
  }
  const completeHouses=houses.filter(h=>h.n&&h.cells.length===h.n);
  for(const house of completeHouses){
    for(const d of whole(house.n)){
      if(house.cells.some(i=>values[i]===d))continue;
      const places=house.cells.filter(i=>values[i]===0&&
        candidates[i]?.includes(d));
      if(places.length!==1)continue;
      const i=places[0];
      if(!isVisible(progress,i))continue;
      const original=candidates[i]||[];
      if(original.length<=1)continue;
      add('hidden_single',i,original.filter(v=>v!==d),[d],
        house.cells.filter(j=>j!==i&&values[j]>0),
        house.description+'中只有目标格还能填写 '+d+'。',1);
    }
  }
  if(tier>=2){
    // Level 2: candidate-set arguments are computed from the full set of
    // admissible digits, not from untrusted handwritten notes.
    for(const house of completeHouses){
      const open=house.cells.filter(i=>!values[i]&&candidates[i]?.length>1);
      for(let count=2;count<Math.min(9,open.length);count++){
        for(const subset of combinations(open.filter(i=>isVisible(progress,i)),count)){
          const union=distinct(subset.flatMap(i=>candidates[i]));
          if(union.length!==count)continue;
          for(const target of open){
            if(subset.includes(target)||!isVisible(progress,target))continue;
            const before=candidates[target],remaining=before.filter(d=>!union.includes(d));
            if(remaining.length===before.length)continue;
            add('naked_subset',target,before.filter(d=>union.includes(d)),
              remaining,subset,house.description+'中这 '+count+' 格的候选数恰好只有 '+
              union.join('、')+'，这些数不能再出现在该组其他格。',2,true);
          }
        }
        // Hidden pairs/triples: precisely count where the selected digits
        // can appear within one complete row, column or box.
        const available=whole(house.n).filter(d=>
          !house.cells.some(i=>values[i]===d));
        for(const ds of combinations(available,count)){
          const places=house.cells.filter(i=>!values[i]&&
            candidates[i]?.some(v=>ds.includes(v)));
          if(places.length!==count||
             ds.some(d=>!places.some(i=>candidates[i]?.includes(d)))||
             places.some(i=>!isVisible(progress,i)))continue;
          for(const target of places){
            const before=candidates[target],remaining=before.filter(d=>ds.includes(d));
            if(remaining.length===before.length)continue;
            add('hidden_subset',target,before.filter(d=>!ds.includes(d)),
              remaining,places.filter(i=>i!==target),
              house.description+'中数字 '+ds.join('、')+' 只会出现在这些格，因此可排除其他候选。',2,true);
          }
        }
      }
    }
    // Index memberships first so a giant adventure map does not compare
    // every house with hundreds of unrelated distant houses.
    const houseMembership=Array.from({length:total},()=>[]);
    completeHouses.forEach((h,j)=>h.cells.forEach(i=>houseMembership[i].push(j)));
    // Locked candidates across intersecting complete houses. The covered
    // region must contain ALL positions of a digit in the source house.
    for(let a=0;a<completeHouses.length;a++){
      const from=completeHouses[a];
      const touching=distinct(from.cells.flatMap(i=>houseMembership[i]));
      for(const b of touching){
        if(a===b)continue;
        const dest=completeHouses[b],shared=from.cells.filter(i=>dest.cells.includes(i));
        if(shared.length<2||shared.length===from.cells.length)continue;
        for(const d of whole(Math.min(from.n,dest.n))){
          if(from.cells.some(i=>values[i]===d))continue;
          const sources=from.cells.filter(i=>candidates[i]?.includes(d));
          if(sources.length<2||sources.some(i=>!shared.includes(i)||!isVisible(progress,i)))
            continue;
          for(const target of dest.cells){
            if(shared.includes(target)||!candidates[target]?.includes(d)||
               !isVisible(progress,target))continue;
            add('locked_candidate',target,[d],
              candidates[target].filter(x=>x!==d),sources,
              from.description+'中的 '+d+' 只在与'+dest.description+
              '的交集中出现，因而可从交集外排除 '+d+'。',2,true);
          }
        }
      }
    }
  }
  if(tier>=3){
    // Fish are scoped to one explicit Sudoku grid. Never form a fish
    // across physically separate grids that merely share global coordinates.
    for(const s of sectors){
      const n=s.width;
      if(![4,6,9].includes(n)||(!state.assumed&&n!==9))continue;
      for(let axis=0;axis<2;axis++)for(let d=1;d<=n;d++){
        const lines=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>
          axis===0?(s.top+r)*cols+s.left+c:(s.top+c)*cols+s.left+r));
        const locations=lines.map(line=>line.filter(i=>candidates[i]?.includes(d)));
        for(let size=2;size<=Math.min(tier>=4?4:3,n-1);size++){
          const eligible=whole(n).map(x=>x-1).filter(i=>
            locations[i].length>=2&&locations[i].length<=size&&
            locations[i].every(j=>isVisible(progress,j)));
          for(const base of combinations(eligible,size)){
            const cover=distinct(base.flatMap(i=>locations[i].map(j=>axis===0?
              j%cols-s.left:Math.floor(j/cols)-s.top)));
            if(cover.length!==size)continue;
            const method=['','', 'x_wing','swordfish','jellyfish'][size];
            const level=size===4?4:3,sources=base.flatMap(i=>locations[i]);
            for(let line=0;line<n;line++){
              if(base.includes(line))continue;
              for(const c of cover){
                const target=lines[line][c];
                if(!candidates[target]?.includes(d)||!isVisible(progress,target))continue;
                add(method,target,[d],candidates[target].filter(x=>x!==d),
                  sources,'在此 '+n+'×'+n+' 数独内，'+size+' 条行或列把 '+d+
                  ' 限制在相同的 '+size+' 条交叉单位中，其他位置不能再填 '+d+'。',level,true);
              }
            }
          }
        }
      }
    }
  }
}
