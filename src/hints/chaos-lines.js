// Each table covers only connected printed clues. Domains come from placed
// digits and executed proofs. Pencil marks only tell us whether an edit helps.
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(i%9+1);
const labels={zipline:'拉链',whisper:'低语',kropki:'黑点'};
const unique=a=>[...new Set(a)];
const names=a=>a.map(name).join('、');

function clusters(rules){
  const parts=[];
  for(const rule of rules){
    if(!labels[rule.type]||rule.type==='kropki'&&rule.dot!=='black')continue;
    const cells=new Set(rule.cells),lines=[rule];
    for(const part of parts.slice()){
      if(!part.cells.some(i=>cells.has(i)))continue;
      for(const i of part.cells)cells.add(i);
      lines.push(...part.lines);
      parts.splice(parts.indexOf(part),1);
    }
    parts.push({cells:[...cells],lines});
  }
  return parts;
}

function fits({type,cells},row){
  if(type==='zipline'){
    const mid=cells.length>>1,z=row[cells[mid]];
    for(let k=0;k<mid;k++){
      const a=row[cells[k]],b=row[cells.at(-1-k)];
      if(a&&b&&z&&a+b!==z)return false;
    }
  }else for(let k=1;k<cells.length;k++){
    const a=row[cells[k-1]],b=row[cells[k]];
    if(a&&b&&(type==='whisper'?Math.abs(a-b)<5:a!==2*b&&b!==2*a))return false;
  }
  return true;
}

function enumerate({cells,lines},domains,peers){
  const row={},rows=[];
  function visit(k){
    if(k===cells.length){rows.push({...row});return true;}
    const i=cells[k];
    for(const d of domains[i]){
      if(cells.some(j=>peers[i].has(j)&&row[j]===d))continue;
      row[i]=d;
      if(lines.every(line=>fits(line,row))&&!visit(k+1))return false;
      delete row[i];
      if(rows.length>256)return false; // Never use an incomplete table.
    }
    return true;
  }
  return visit(0)?rows:null;
}

function explain(table,move,peers){
  const {lines,cells,rows,links}=table;
  const {cell,removed,remaining,method}=move;
  const zip=lines.find(r=>r.type==='zipline')?.cells;
  const whisper=lines.find(r=>r.type==='whisper')?.cells;
  const distinct=group=>group.every(i=>group.every(j=>i===j||peers[i].has(j)));
  const k=whisper?.indexOf(cell);
  if(zip?.length===5&&distinct(zip)&&k>0&&k<whisper.length-1&&
    [whisper[k-1],whisper[k+1]].every(i=>i===zip[0]||i===zip[4])&&remaining.join('')==='89'){
    return '拉链五格互不重复。两对数同和，最小是 1＋4＝2＋3，最大是 9。两端中小数至多为 4，大数至少为 3。低语要求与两端都相差至少 5，所以这里先要达到 6，再看较大端就至少是 8。';
  }
  const dots=lines.filter(r=>r.type==='kropki');
  const chain=unique(dots.flatMap(r=>r.cells));
  if(method==='chaos_lock'&&dots.length===2&&chain.length===3&&distinct(chain)&&
    chain.every(j=>peers[cell].has(j))&&removed.every(d=>d===2||d===4)){
    const mid=chain.find(i=>dots.every(r=>r.cells.includes(i)));
    return '以 '+name(mid)+' 为中间格，连续两个黑点的三格不能重复。忽略方向，只有 1→2→4 或 2→4→8。两种都占用 2 和 4，能同时看到三格的位置不能再用它们。';
  }
  const title=unique(lines.map(r=>labels[r.type])).join('和');
  const link=links.length?'再对照 '+name(links[0])+' 等格的线索，保留能配对且不重复的组合。':'';
  if(method==='chaos_lock'){
    const positions=unique(removed.flatMap(d=>cells.filter(i=>peers[cell].has(i)&&rows.some(r=>r[i]===d))));
    return '按'+title+'筛选。'+link+'每种排法都要在 '+names(positions)+' 中用到 '+removed.join('、')+
      '。这些格子都与目标格同行、同列或同宫。';
  }
  const constraints=lines.map(({type,cells:c})=>type==='kropki'?'黑点成倍':
    type==='whisper'?'低语相差至少 5':'对称两数之和等于 '+name(c[c.length>>1]));
  const rule=unique(constraints).join('，')+'，同行、同列和已标同宫格不能重复。';
  if(zip){
    const mid=zip[zip.length>>1],sums=unique(rows.map(r=>r[mid])).sort();
    if(zip.length===5&&cell===mid&&distinct(zip)&&sums.join('')==='56789')
      return '两对数字互不重复，且两对之和相等。最小是 1＋4＝2＋3，拉链中心至少为 5。';
    const pairs=sums.map(sum=>{
      const choices=unique(rows.filter(r=>r[mid]===sum).map(r=>r[cell])).sort();
      return sum+' 时可填 '+choices.join('、');
    });
    if(cell!==mid&&pairs.length<=3)return rule+link+'中心为 '+pairs.join('，为 ')+'。';
  }
  const detail=rows.length<=3?'按 '+names(cells)+' 的顺序只剩 '+
    rows.map(row=>cells.map(i=>row[i]).join('·')).join(' 或 ')+'。':
    '可行组合中这一格只出现 '+remaining.join('、')+'。';
  return rule+link+detail;
}

export function jointLineStep(state,houses,rules,progress){
  const domains=state.values.map((v,i)=>v?[v]:state.candidates[i]||[]);
  const peers=domains.map(()=>new Set());
  for(const {cells} of houses)for(const i of cells)for(const j of cells)if(i!==j)peers[i].add(j);
  const tables=[];
  for(const part of clusters(rules)){
    if(part.cells.length>7)continue;
    const rows=enumerate(part,domains,peers);
    if(!rows)continue;
    if(!rows.length)return {conflict:true};
    tables.push({...part,rows,links:[]});
  }
  for(let round=0;round<=tables.length;round++){
    const moves=[];
    for(const t of tables)for(let i=0;i<domains.length;i++){
      const before=domains[i];
      if(before.length<2)continue;
      const local=t.cells.includes(i);
      const seen=local?[i]:t.cells.filter(j=>peers[i].has(j));
      if(!seen.length)continue;
      const removed=before.filter(d=>!t.rows.some(r=>local?r[i]===d:seen.every(j=>r[j]!==d)));
      if(!removed.length)continue;
      const remaining=before.filter(d=>!removed.includes(d));
      if(!remaining.length)return {conflict:true};
      const {center=[],corner=[]}=progress.cells[i];
      const notes=[...center,...corner];
      if(remaining.length>1&&notes.length&&!notes.some(d=>removed.includes(+d)))continue;
      moves.push({table:t,method:local?'chaos_joint':'chaos_lock',cell:i,before,remaining,removed});
    }
    if(moves.length){
      moves.sort((a,b)=>a.remaining.length-b.remaining.length||a.table.cells.length-b.table.cells.length);
      const {table,...step}=moves[0];
      if(step.method==='chaos_lock'&&step.remaining.length>1){
        step.affectedCells=moves.filter(m=>m.table===table&&m.method===step.method&&
          m.removed.join()===step.removed.join()).map(m=>m.cell);
      }
      return {...step,level:4,adventure:true,sources:unique([...table.cells,...table.links]),
        reason:explain(table,step,peers)};
    }
    // Remove a pattern only when no compatible partner exists. Keep the
    // supporting cells of earlier comparisons for the board highlight.
    let changed=false;
    for(const t of tables)for(const u of tables){
      if(t===u)continue;
      const pairs=t.cells.flatMap(i=>u.cells.filter(j=>peers[i].has(j)).map(j=>[i,j]));
      if(!pairs.length)continue;
      const keep=t.rows.filter(r=>u.rows.some(s=>pairs.every(([i,j])=>r[i]!==s[j])));
      if(!keep.length)return {conflict:true};
      if(keep.length<t.rows.length){
        t.links=unique([...t.links,...u.cells,...u.links]).filter(i=>!t.cells.includes(i));
        t.rows=keep;
        changed=true;
      }
    }
    if(!changed)break;
  }
}
