// Curated artwork IDs for the bundled Digits of Despair only. The author
// solution is an offline assertion, never a selector or a serialized field.
import assert from 'node:assert/strict';

export function addDespairRules(puzzle,out,lineCells){
  const {grids,solution}=puzzle.metadata;
  const range=(n,start=0)=>Array.from({length:n},(_,k)=>start+k);
  const index=([r,c])=>Math.floor(r)*50+Math.floor(c);
  const digit=i=>Number(solution[i]);
  const names=['城堡正门','庭院','居住区','工厂','城墙','图书馆','维修区',null,
    '异界','幻象大厅','黄金神殿',null,'舞者','蛇','狼','蜘蛛'];
  const zones=[],inside=new Set();
  function add(type,sourceKind,sourceIndex,cells,extra={}){
    assert.equal(new Set(cells).size,cells.length);
    assert(cells.every(i=>inside.has(i)),type+' outside Sudoku '+sourceIndex);
    out.push({type,sourceKind,sourceIndex,cells,...extra});
  }
  names.forEach((name,k)=>{
    if(!name)return;
    const {top,left,width:n,height}=grids[k];
    assert(n===height&&[4,6,9].includes(n));
    const cells=range(n*n).map(j=>(top+Math.floor(j/n))*50+left+j%n);
    cells.forEach(i=>inside.add(i));
    const groups=puzzle.cages.filter(c=>c.unique&&c.cells.length===n)
      .map(c=>c.cells.map(index)).filter(g=>g.every(i=>cells.includes(i))&&
        g.some(i=>i%50!==g[0]%50)&&g.some(i=>Math.floor(i/50)!==Math.floor(g[0]/50)));
    assert.equal(groups.length,n);
    assert.equal(new Set(groups.flat()).size,n*n);
    for(const group of [...groups,...range(n).flatMap(j=>[
      cells.slice(j*n,j*n+n),range(n).map(r=>cells[r*n+j])])]){
      const known=group.filter(i=>solution[i]!=='?').map(digit);
      assert(known.every(d=>d>=1&&d<=n)&&new Set(known).size===known.length,name);
    }
    zones.push({cells,k,n});
    // Some transitions require typing into a still-covered cell. Normally only
    // single-cell triggers which reveal themselves are safe entry points.
    const fogEntries=[];
    for(const {trigger,effect} of puzzle.triggereffect){
      const m=/^r(\d+)c(\d+)$/.exec(trigger.cell);
      if(!m||trigger.type!=='cellvalue'||effect.type!=='foglight'||
        !effect.cells.match(/r\d+c\d+/g)?.includes(trigger.cell))continue;
      const entry=index([Number(m[1])-1,Number(m[2])-1]);
      if(cells.includes(entry)&&!fogEntries.includes(entry))fogEntries.push(entry);
    }
    // Courtyard east door: two visible shaft pairs end in covered
    // circles. Both circles must be entered before either is revealed.
    if(k===1){
      const door=puzzle.triggereffect.find(a=>a.trigger.cell==='r32c14r31c14r30c14r33c14');
      assert(door?.effect.cells.includes('r30c14')&&door.effect.cells.includes('r33c14'));
      fogEntries.push(index([29,13]),index([32,13]));
    }
    add('map_grid','metadata.grids',k,cells,{name,groups,...fogEntries.length?{fogEntries}:{}});
  });
  for(const k of [...range(10),27,28,29,30,31,32]){
    const points=puzzle.arrows[k].wayPoints.map(p=>p.map(x=>Math.floor(x)+.5));
    const cells=lineCells(points,40,50);
    assert.equal(digit(cells[0]),cells.slice(1).reduce((a,i)=>a+digit(i),0));
    add('arrow','arrows',k,cells,{unlockCells:[[3,6]]});
  }
  for(const k of [3,4,6,7]){
    const cells=lineCells(puzzle.lines[k].wayPoints,40,50).reverse();
    assert.equal(index(puzzle.underlays[76+k].center),cells[0]);
    assert(cells.every((i,j)=>!j||digit(i)>digit(cells[j-1])));
    add('thermo','lines',k,cells,{unlockCells:[[3,1]]});
  }
  // Only eyes looking into a full, authored Sudoku row or column.
  // Food clues use the same arrow glyph but a different rule.
  for(const k of [...range(6,36),...range(7,45),...range(4,52),65]){
    const [a,b]=puzzle.arrows[k].wayPoints;
    const clue=index(a),stride=Math.sign(b[0]-a[0])*50+Math.sign(b[1]-a[1]);
    const zone=zones.find(z=>z.cells.includes(clue+stride)&&!z.cells.includes(clue));
    const ray=range(zone.n,1).map(d=>clue+d*stride);
    assert(ray.every(i=>zone.cells.includes(i)));
    let high=0,seen=0;
    for(const i of ray)if(digit(i)>high){high=digit(i);seen++;}
    if(!ray.some(i=>solution[i]==='?'))assert.equal(seen,digit(clue));
    out.push({type:'map_eye',sourceKind:'arrows',sourceIndex:k,
      cells:[clue,...ray],unlockCells:[[5,1]]});
  }
  const hall={alsoUnlock:[[9,6]]};
  // The author deliberately leaves some Hall digits unspecified.
  // Only check known endpoints. Never encode a particular completion.
  for(const k of range(6,347)){
    const cells=lineCells(puzzle.lines[k].wayPoints,40,50);
    if(index(puzzle.underlays[381+k-347].center)!==cells[0])cells.reverse();
    assert.equal(cells[0],index(puzzle.underlays[381+k-347].center));
    if(cells.every(i=>solution[i]!=='?'))assert(digit(cells[0])>digit(cells[1]));
    add('reverse_thermo','lines',k,cells,{unlockCells:[[3,1]],...hall});
  }
  for(const k of [143,144,145]){
    const [r,c]=puzzle.overlays[k].center,j=index([r,c]);
    const cells=[j-(Number.isInteger(r)?50:1),j];
    add('hall_dot','overlays',k,cells,{unlockCells:[[4,6]],...hall});
  }
  for(const k of range(8,19)){
    const cells=puzzle.arrows[k].wayPoints.map(index);
    assert.equal(cells.length,2);
    add('hall_arrow','arrows',k,cells,{unlockCells:[[3,6]],...hall});
  }
  // The Hall whisper closes on itself. Record its closing edge separately
  // from the path so the cell list stays unique.
  const loop=puzzle.lines[63].wayPoints;
  const path=lineCells(loop.slice(0,-1),40,50);
  const closing=lineCells(loop.slice(-2),40,50);
  const cycle=[...path,...closing.slice(1,-1)];
  assert.equal(closing.at(-1),cycle[0]);
  for(const [j,i] of cycle.entries()){
    const next=cycle[(j+1)%cycle.length];
    if(solution[i]!=='?'&&solution[next]!=='?')assert(Math.abs(digit(i)-digit(next))<5);
  }
  add('reverse_whisper','lines',63,cycle,{closed:true,unlockCells:[[4,1]],...hall});
  const shadows=range(45,31).map(k=>index(puzzle.underlays[k].center));
  shadows.forEach((i,j)=>{
    const neighbors=[i-50,i+50,i-1,i+1].filter(a=>inside.has(a)&&
      Math.abs(a%50-i%50)<=1&&!shadows.includes(a));
    if(!neighbors.length)return;
    const inverse=j<9;
    for(const a of neighbors)if(solution[i]!=='?'&&solution[a]!=='?')
      assert(inverse?digit(i)>digit(a):digit(i)<digit(a),'shadow '+(31+j));
    add(inverse?'greater_neighbors':'shadow_lower','underlays',31+j,[i,...neighbors],
      {unlockCells:[[6,6]],...inverse?hall:{}});
  });
  for(const [kind,ids] of [['overlays',range(10,53)],
      ['underlays',[...range(8,105),124,...range(5,137),144,145,146]]]){
    for(const k of ids){
      const book=index(puzzle[kind][k].center);
      const {cells,k:zone,n}=zones.find(z=>z.cells.includes(book));
      assert.equal(n,9);
      const row=cells.filter(i=>Math.floor(i/50)===Math.floor(book/50));
      const column=row.indexOf(book)+1,inverted=zone===9;
      if(solution[book]!=='?'){
        const target=row[digit(book)-1];
        if(solution[target]!=='?')assert.equal(digit(target)===column,!inverted);
      }
      add('map_book',kind,k,row,{column,inverted,unlockCells:[[6,1]],...inverted?hall:{}});
    }
  }
  const coins=[...puzzle.underlays,...puzzle.overlays]
    .filter(a=>a.backgroundColor==='#e9c566ff').map(a=>index(a.center));
  assert.equal(coins.length,45);
  for(const d of range(9,1))assert.equal(coins.filter(i=>digit(i)===d).length,d);
  add('map_coins','overlays',68,coins,{unlockCells:[[7,6]]});
}
