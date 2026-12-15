import {pairRules} from './constraint-propagation.js';

const bits=Array.from({length:512},(_,m)=>Array.from({length:9},(_,i)=>i+1)
  .filter(d=>m&(1<<(d-1))));
const mask=ds=>ds.reduce((m,d)=>m|(1<<(d-1)),0);
const single=m=>m&&!(m&(m-1));

// Propagate only the unlocked factory's own houses and knight moves.
// A visible end of a line can restrict its immediate fogged neighbor,
// but never use an edge with both ends covered.
export function factoryHint(puzzle,rules,houses,progress,state){
  const factory=rules.find(r=>r.type==='anti_knight');
  if(!factory)return null;
  const zone=rules.find(r=>r.type==='map_grid'&&r.cells.length===81&&
    r.cells.every(i=>factory.cells.includes(i)));
  if(!zone)return null;
  const {cells,fogEntries}=zone,visible=i=>progress.visible[i]===true;
  const groups=houses.filter(h=>h.n===9&&h.cells.every(i=>cells.includes(i)));
  const at=i=>'R'+(Math.floor(i/puzzle.cols)+1)+'C'+(i%puzzle.cols+1);
  const start=new Map(cells.map(i=>[i,mask(state.values[i]?[state.values[i]]:state.candidates[i]||[])]));
  if([...start.values()].some(m=>!m))return null;
  const adj=new Map(cells.map(i=>[i,new Set()]));
  for(const h of groups)for(const i of h.cells)for(const j of h.cells)if(i!==j)adj.get(i).add(j);
  const lines=[];
  for(const edge of pairRules(puzzle,rules.filter(r=>['anti_knight','thermo','whisper'].includes(r.type)))){
    const {a,b,type}=edge;
    if(!adj.has(a)||!adj.has(b))continue;
    if(type==='anti_knight'){
      adj.get(a).add(b);adj.get(b).add(a);
    }else if(visible(a)||visible(b))lines.push(edge);
  }
  function propagate(initial){
    const board=new Map(initial),events=[];
    let changed=true,conflict='';
    function reduce(i,m,why){
      const old=board.get(i),next=m&old;
      if(old===next||conflict)return;
      if(!next){conflict=why+'，'+at(i)+' 无数可填';return;}
      if(single(next))events.push({i,text:why+'，'+at(i)+' 只能填 '+bits[next][0]});
      board.set(i,next);changed=true;
    }
    while(changed&&!conflict){
      changed=false;
      for(const {a,b,type,test} of lines){
        const why=type==='thermo'?'温度计从 '+at(a)+' 向 '+at(b)+' 递增':
          at(a)+' 与 '+at(b)+' 至少相差 5';
        reduce(a,mask(bits[board.get(a)].filter(x=>bits[board.get(b)].some(y=>test(x,y)))),why);
        reduce(b,mask(bits[board.get(b)].filter(y=>bits[board.get(a)].some(x=>test(x,y)))),why);
      }
      for(const [i,m] of board)if(single(m)){
        for(const j of adj.get(i))if(board.get(j)&m)
          reduce(j,~m,at(i)+' 为 '+bits[m][0]+
            (groups.some(h=>h.cells.includes(i)&&h.cells.includes(j))?'，同组不能重复':'，马步位置不能同数'));
      }
      for(const h of groups){
        for(let m=1;m<=256;m<<=1){
          const spots=h.cells.filter(i=>board.get(i)&m);
          if(!spots.length){conflict=h.description+'无法放入 '+bits[m][0];break;}
          if(spots.length===1)reduce(spots[0],m,h.description+'只剩一个位置能填 '+bits[m][0]);
          else if(spots.length<=4){
            for(const j of adj.get(spots[0]))if((board.get(j)&m)&&spots.every(i=>adj.get(i).has(j)))
              reduce(j,~m,h.description+'中 '+bits[m][0]+' 的所有落点都排斥 '+at(j));
          }
        }
        if(conflict)break;
      }
    }
    return {board,events,conflict};
  }
  const base=propagate(start);
  if(base.conflict)return null;
  // Offer one visible conclusion before asking for a placement in fog.
  const eligible=({i})=>!state.values[i]&&progress.cells[i]?.value==null;
  const goal=base.events.find(e=>eligible(e)&&visible(e.i))||
    base.events.find(e=>eligible(e)&&fogEntries.includes(e.i));
  if(!goal)return null;
  const cell=goal.i,before=bits[start.get(cell)],keep=bits[base.board.get(cell)];
  const facts=base.events.slice(0,base.events.indexOf(goal)+1).map(e=>e.text+'。').join('');
  return {method:'factory_chain',cell,before,remaining:keep,level:4,adventure:true,
    removed:before.filter(d=>!keep.includes(d)),proofDomains:{[cell]:before},
    placement:true,fogEntry:!visible(cell),
    sources:cells.filter(i=>i!==cell&&visible(i)&&state.values[i]),
    reason:'工厂内先排除同行、同列、同宫及马步位置的已知数字。'+facts};
}
