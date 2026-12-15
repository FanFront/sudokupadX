// A blink clue sees two occurrences of N: one in its row and one in its
// column. The indicated one must be strictly closer. Index 0 is the clue,
// indices 1..8 the rest of its row and 9..16 the rest of its column.
export function blinkCells(i){
  const row=i-i%9,col=i%9;
  return [i,...Array.from({length:9},(_,k)=>row+k).filter(x=>x!==i),
    ...Array.from({length:9},(_,k)=>col+9*k).filter(x=>x!==i)];
}
export function blinkFilter({cells,digit,direction}){
  const bit=1<<(digit-1),origin=cells[0],pairs=[];
  for(let a=1;a<=8;a++)for(let b=9;b<=16;b++){
    const x=cells[a]-origin,y=(cells[b]-origin)/9;
    if(Math.abs(x)===Math.abs(y))continue;
    const nearest=Math.abs(x)<Math.abs(y)?(x<0?'left':'right'):(y<0?'up':'down');
    if(nearest===direction)pairs.push((1<<a)|(1<<b));
  }
  return board=>{
    let allowed=0,required=0;
    for(let j=0;j<cells.length;j++){
      const m=board[cells[j]];
      if(m&bit)allowed|=1<<j;
      if(!(m&~bit))required|=1<<j;
    }
    let some=0,every=0x1ffff;
    for(const pair of pairs){
      if((pair&allowed)!==pair||(pair&required)!==required)continue;
      some|=pair;every&=pair;
    }
    if(!some)return null;
    return cells.map((i,j)=>board[i]&(every&(1<<j)?bit:some&(1<<j)?511:511^bit));
  };
}
export function blinkReason({cells,direction,digit}){
  const i=cells[0],name='R'+(Math.floor(i/9)+1)+'C'+(i%9+1);
  const side={left:'左',right:'右',up:'上',down:'下'}[direction];
  return name+' 的箭头指向'+side+'方，最近的 '+digit+' 必须在这一侧，且比另一方向的 '+digit+' 更近，不能并列';
}
