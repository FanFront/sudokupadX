import {inspectChaos} from './chaos-marks.js';
import {caveCounts,validChaos} from './boss-layout.js';
// A puzzle's solver rules must be *typed data*, never inferred from strokes,
// colors, line thickness, overlay backgrounds, or human-language rule prose.
// The compact SudokuPad SCL format frequently stores artwork only.
import {missilePath} from './adventure-lines.js';
import {blinkCells} from './blink.js';
import {normalizeRule} from './normalize-rules.js';
const TYPES=new Set([
  'hall_dot','hall_arrow','map_grid','map_book','map_coins','map_eye',
  'hot_arrow','hot_sandwich','recipe_sum','missile',
  'chaos','cave','blink','latin_square','mini_regions','star_count',
  'killer','kropki','xv','whisper','thermo','renban','between',
  'entropic','modular','region_sum','arrow','reverse_thermo',
  'palindrome','parity_line','zipline','prime_sum','anti_xv',
  'anti_king','anti_knight','lava','reverse_whisper',
  'shadow_lower','greater_neighbors','magic_square','crystal_cage',
  'classic_sudoku','anti_knight_anchors','anti_kropki_black',
  'anti_whisper_anchors','odd','even','inequality','clone',
  'indexing_rows','numbered_room','little_killer','x_sums','sandwich',
  'skyscraper','ambiguous_thermo','shared_ten','snake',
  'queen_bishop_path','unique_set','equal_sum_path'
]);
const pos=(value,rows,cols)=>{
  if(Number.isInteger(value))return value>=0&&value<rows*cols?value:-1;
  if(!Array.isArray(value)||value.length!==2)return -1;
  const [r,c]=value;
  return Number.isInteger(r)&&Number.isInteger(c)&&r>=0&&r<rows&&c>=0&&c<cols
    ?r*cols+c:-1;
};
function positions(items,rows,cols,maxCells=20){
  if(!Array.isArray(items)||items.length===0||items.length>maxCells)return null;
  const cells=items.map(p=>pos(p,rows,cols));
  if(cells.some(i=>i<0)||new Set(cells).size!==cells.length)return null;
  return cells;
}
const validDigit=(value,limit=9)=>Number.isInteger(value)&&value>0&&value<=limit;

/** Only independently authored/serialized semantics are admitted as solver
 * axioms; missing types are not guessed from the SudokuPad render layer.
 *
 * - puzzle.hintRules originates from metadata.solverRules (Rust generator).
 * - puzzle.hintConstraints originates from metadata.hintConstraints.
 * - optionally each rule has unlockCells (grid indices or [row,col]); at
 *   least one explicit unlock cell must be visible for the rule to be active.
 */
export function typedConstraints(puzzle,progress){
  const {rows,cols}=puzzle||{};
  if(!Number.isInteger(rows)||!Number.isInteger(cols)||
      !Array.isArray(progress?.visible))return [];
  const supplied=[
    ...(Array.isArray(puzzle.hintRules)?puzzle.hintRules:[]),
    ...(Array.isArray(puzzle.hintConstraints)?puzzle.hintConstraints:[])
  ].slice(0,4000);
  const constraints=[];
  for(const rawInput of supplied){
    const raw=normalizeRule(rawInput,rows,cols);
    if(!raw||typeof raw!=='object')continue;
    const type=raw.type;
    if(!TYPES.has(type))continue;
    const items=type==='arrow'&&Array.isArray(raw.circle)&&Array.isArray(raw.shaft)
      ?[...raw.circle,...raw.shaft]:raw.cells;
    const cells=positions(items,rows,cols,
      ['map_grid','map_coins','star_count','mini_regions','anti_king','anti_knight','anti_xv','lava',
        'classic_sudoku','latin_square','chaos','anti_knight_anchors','anti_kropki_black',
        'anti_whisper_anchors','indexing_rows','odd','even'].includes(type)?121:20);
    // An unlocked constraint may span fog. Its already visible local parts
    // can be used independently; the solver must still reject hidden
    // witnesses and targets when applying each specific deduction.
    if(!cells||cells.length<(['odd','even'].includes(type)?1:2)||
       cells.every(i=>progress.visible[i]!==true))continue;
    const unlock=raw.unlockCells===undefined?null:positions(raw.unlockCells,rows,cols);
    if(raw.unlockCells!==undefined&&!unlock)continue;
    if(unlock&&!unlock.some(i=>progress.visible[i]===true))continue;
    if(raw.alsoUnlock!==undefined){
      const extra=positions(raw.alsoUnlock,rows,cols);
      if(!extra||!extra.some(i=>progress.visible[i]===true))continue;
    }
    const rule={type,cells};
    if(type==='cave'||type==='chaos'){
      if(rows!==9||cols!==9||progress.visible.length!==81||!progress.visible.every(v=>v===true))continue;
      if(type==='cave'){
        if(puzzle.key!=='sxsm_SkepticalMario_41db5750c4ba7e770b5c7ae1a1755136'||cells.length!==9)continue;
        rule.lamps=positions(raw.lamps,9,9,81);
        rule.walls=positions(raw.walls,9,9,81);
        rule.counts=caveCounts(rule);
        if(!rule.counts)continue;
      }else{
        if(puzzle.key!=='sxsm_SkepticalMario_83951de9165b6f80c766180fc791d5cd'||cells.length!==81||
          raw.cross!=='whisper'||!Array.isArray(raw.groups)||raw.groups.length!==9)continue;
        rule.groups=raw.groups.map(g=>positions(g,9,9,9));
      }
    }
    if((type==='hall_dot'||type==='hall_arrow')&&cells.length!==2)continue;
    if(type==='map_grid'){
      const n=Math.sqrt(cells.length);
      if(![4,6,9].includes(n)||cells[0]%cols+n>cols||
        cells.some((i,k)=>i!==cells[0]+Math.floor(k/n)*cols+k%n)||
        !Array.isArray(raw.groups)||raw.groups.length!==n||
        typeof raw.name!=='string'||!raw.name.trim())continue;
      const groups=raw.groups.map(g=>positions(g,rows,cols,n));
      if(groups.some(g=>g?.length!==n||g.some(i=>!cells.includes(i)))||
        new Set(groups.flat()).size!==cells.length)continue;
      const fogEntries=raw.fogEntries===undefined?[]:positions(raw.fogEntries,rows,cols);
      if(!fogEntries||fogEntries.some(i=>!cells.includes(i)))continue;
      Object.assign(rule,{groups,name:raw.name,fogEntries});
    }
    if(type==='reverse_whisper'&&raw.closed===true)rule.closed=true;
    if(type==='map_eye'){
      const stride=cells[1]-cells[0];
      if(![5,7,10].includes(cells.length)||![1,cols].includes(Math.abs(stride))||
        !progress.visible[cells[0]]||
        cells.some((i,k)=>i!==cells[0]+stride*k||
          Math.abs(stride)===1&&Math.floor(i/cols)!==Math.floor(cells[0]/cols)))continue;
    }
    if(type==='map_book'){
      if(cells.length!==9||cells[0]%cols+9>cols||cells.some((i,j)=>i!==cells[0]+j)||
        !validDigit(raw.column)||typeof raw.inverted!=='boolean'||
        !progress.visible[cells[raw.column-1]])continue;
      Object.assign(rule,{column:raw.column,inverted:raw.inverted});
    }
    if(type==='map_coins'&&cells.length!==45)continue;
    if(['hot_arrow','hot_sandwich','recipe_sum','missile'].includes(type)){
      if(rows!==9||cols!==9||!cells.every(i=>progress.visible[i]===true))continue;
      if(type==='hot_arrow'){
        if(cells.length!==3)continue;
      }else if(type==='missile'){
        const {dr,dc}=raw,walls=positions(raw.walls,9,9,81);
        if(!walls||!walls.every(i=>progress.visible[i]===true)||
          ![-1,0,1].includes(dr)||![-1,0,1].includes(dc)||(!dr&&!dc))continue;
        const path=missilePath(cells[1],dr,dc,walls);
        if(path.length+1!==cells.length||path.some((i,k)=>i!==cells[k+1]))continue;
        Object.assign(rule,{dr,dc,walls});
      }else{
        const stride=cells[1]-cells[0];
        if(cells.length!==9||![1,9].includes(stride)||
          stride===1&&cells[0]%9!==0||cells.some((i,k)=>i!==cells[0]+stride*k)||
          !Number.isInteger(raw.sum)||raw.sum<0||raw.sum>52)continue;
        rule.sum=raw.sum;
      }
    }
    if(type==='mini_regions'){
      if(!Array.isArray(raw.groups)||!raw.groups.length||raw.groups.length>32)continue;
      const groups=raw.groups.map(g=>positions(g,rows,cols,4));
      if(![3,4].includes(groups[0]?.length)||groups.some(g=>g?.length!==groups[0].length)||
         groups.flat().length!==cells.length||groups.flat().some((i,k)=>cells[k]!==i))continue;
      rule.groups=groups;
    }
    if(type==='star_count'){
      const weights=raw.weights;
      if(rows!==9||cols!==9||!Array.isArray(weights)||weights.length!==cells.length||
        !weights.every(w=>validDigit(w))||weights.reduce((a,b)=>a+b,0)!==45||
        !cells.every(i=>progress.visible[i]===true))continue;
      rule.weights=weights.slice();
    }
    if(type==='blink'){
      const expected=blinkCells(cells[0]);
      if(rows!==9||cols!==9||cells.length!==17||cells.some((i,j)=>i!==expected[j]||progress.visible[i]!==true)||
        !['left','right','up','down'].includes(raw.direction)||!['row','column'].includes(raw.axis))continue;
      rule.direction=raw.direction;
      rule.digit=raw.axis==='row'?Math.floor(cells[0]/9)+1:cells[0]%9+1;
    }
    if(type==='classic_sudoku'||type==='latin_square'){
      // Only a completely specified 9×9 board can introduce its 27 houses.
      if(rows!==9||cols!==9||cells.length!==81||
         cells.some((cell,i)=>cell!==i))continue;
    }
    if(['anti_knight_anchors','anti_whisper_anchors']
      .includes(type)&&(rows!==cols||![4,6,9].includes(rows)))continue;
    if(type==='anti_kropki_black'&&
       (rows!==9||cols!==9||cells.length!==81||cells.some((v,i)=>v!==i)))continue;
    if(type==='shared_ten'){
      if(rows!==9||cols!==9||!Array.isArray(raw.divisors)||raw.divisors.length!==cells.length||
        !raw.divisors.every(d=>[1,2,4,8].includes(d))||
        !cells.every((i,k)=>!k||Math.max(Math.abs(i%9-cells[k-1]%9),
          Math.abs(Math.floor(i/9)-Math.floor(cells[k-1]/9)))===1))continue;
      rule.divisors=[...raw.divisors];
    }
    if(type==='snake'){
      if(rows!==9||cols!==9||!['odd','high'].includes(raw.kind)||
         progress.visible.length!==81||!progress.visible.every(v=>v===true))continue;
      const list=a=>Array.isArray(a)&&a.length===0?[]:positions(a,9,9,81);
      const blocked=list(raw.blocked),books=list(raw.books);
      if(!blocked||!books||blocked.some(i=>cells.includes(i)))continue;
      Object.assign(rule,{kind:raw.kind,blocked,books});
    }
    if(type==='queen_bishop_path'){
      if(rows!==9||cols!==9||cells.length!==2||
         progress.visible.length!==81||!progress.visible.every(v=>v===true))continue;
    }
    if(type==='equal_sum_path'){
      if(cells.length!==2||!progress.visible.every(v=>v===true))continue;
      const blocked=raw.blocked===undefined?[]:positions(raw.blocked,rows,cols,81);
      if(!blocked||blocked.some(i=>cells.includes(i)))continue;
      rule.blocked=blocked;
    }
    if(type==='unique_set'){
      if(cells.length<2||cells.length>9)continue;
      if(raw.n!==undefined&&(!([4,6,9].includes(raw.n))||raw.n!==cells.length))continue;
      rule.n=[4,6,9].includes(raw.n)?raw.n:0;
      rule.domain=raw.domain===true;
      rule.label=typeof raw.label==='string'&&raw.label.trim()?raw.label.trim():'';
    }
    if(type==='numbered_room'){
      if(rows!==9||cols!==9||cells.length!==9||!validDigit(raw.clue))continue;
      const stride=cells[1]-cells[0];
      if(![1,9].includes(Math.abs(stride))||
        (Math.abs(stride)===1&&Math.floor(cells[0]/9)!==Math.floor(cells[8]/9))||
        !cells.every((v,k)=>v===cells[0]+k*stride))continue;
      rule.clue=raw.clue;
    }
    if(type==='indexing_rows'&&
       (rows!==9||cols!==9||cells.length!==81||cells.some((v,i)=>v!==i)))
      continue;
    if(type==='inequality'&&cells.length!==2)continue;
    if(type==='clone'){
      if(!Array.isArray(raw.groups)||raw.groups.length<2||raw.groups.length>8)
        continue;
      const groups=raw.groups.map(part=>positions(part,rows,cols));
      if(groups.some(g=>!g)||groups.some(g=>g.length!==groups[0].length)||
         groups[0].length>9||
         new Set(groups.flat()).size!==groups.flat().length||
         groups.flat().length!==cells.length||
         groups.flat().some(i=>!cells.includes(i)))continue;
      rule.groups=groups;
    }
    if(type==='ambiguous_thermo'&&cells.length>9)continue;
    if(['little_killer','x_sums','sandwich','skyscraper'].includes(type)){
      const ordered=cells.every((i,j)=>{
        if(j===0)return true;
        const a=cells[j-1],dr=Math.floor(i/cols)-Math.floor(a/cols),
          dc=i%cols-a%cols;
        return type==='little_killer'
          ?Math.abs(dr)===1&&Math.abs(dc)===1
          :Math.abs(dr)+Math.abs(dc)===1;
      });
      if(!ordered||cells.length>9||
         ['x_sums','sandwich','skyscraper'].includes(type)&&cells.length!==9)
        continue;
      if(type==='skyscraper'){
        if(!Number.isInteger(raw.count)||raw.count<1||raw.count>9)continue;
        rule.count=raw.count;
      }else{
        if(!Number.isInteger(raw.sum)||raw.sum<0||raw.sum>90)continue;
        rule.sum=raw.sum;
      }
    }
    if(type==='killer'){
      const sum=raw.sum;
      if(!Number.isInteger(sum)||sum<1||sum>180||cells.length>9)continue;
      rule.sum=sum;
      rule.unique=raw.unique!==false;
    }
    if(type==='kropki'){
      if(cells.length!==2||!['white','black'].includes(raw.dot))continue;
      rule.dot=raw.dot;
    }
    if(type==='xv'){
      if(cells.length!==2||![5,10].includes(raw.sum))continue;
      rule.sum=raw.sum;
    }
    if(['thermo','reverse_thermo','whisper','renban','between','arrow','entropic','modular','region_sum']
      .includes(type)&&cells.length>20)continue;
    if(['palindrome','parity_line','zipline','prime_sum','reverse_whisper'].includes(type) &&
       cells.length>20)continue;
    if(type==='zipline'&&(cells.length<3||cells.length%2!==1))continue;
    if(['shadow_lower','greater_neighbors'].includes(type)&&cells.length<2)continue;
    if(type==='magic_square'){
      if(cells.length!==9)continue;
      const coords=cells.map(i=>[Math.floor(i/cols),i%cols]);
      const r=coords[0][0],c=coords[0][1];
      if(coords.some(([row,col],i)=>row!==r+Math.floor(i/3)||
        col!==c+i%3))continue;
    }
    if(type==='crystal_cage'){
      if(!Number.isInteger(raw.sum)||raw.sum<1||raw.sum>100||
         !Array.isArray(raw.groups)||raw.groups.length<2)continue;
      const groups=raw.groups.map(group=>positions(group,rows,cols));
      if(groups.some(group=>!group||group.some(i=>!cells.includes(i))))continue;
      rule.sum=raw.sum;
      rule.groups=groups;
    }
    if(type==='region_sum'){
      if(!Array.isArray(raw.segments)||raw.segments.length<2)continue;
      const segments=raw.segments.map(items=>positions(items,rows,cols));
      if(segments.some(segment=>!segment)||
         segments.flat().length!==cells.length||
         new Set(segments.flat()).size!==cells.length||
         !cells.every(i=>segments.flat().includes(i)))continue;
      rule.segments=segments;
    }
    constraints.push(rule);
  }
  return constraints.filter(rule=>{
    if(rule.type!=='chaos')return true;
    // The certificate only checks user ink. Only marked connections or
    // a closed nine-cell boundary can contribute a Sudoku house.
    if(!validChaos(rule.groups,constraints))return false;
    rule.marks=inspectChaos(progress,rule.groups);
    delete rule.groups;
    if(!rule.marks.issues.length)
      rule.groups=[...rule.marks.closed,...rule.marks.blocks];
    return true;
  });
}
