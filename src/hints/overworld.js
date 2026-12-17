import {mapLocation} from './guide.js';
import {crossingHint,mapDoors} from './map-crossings.js';
import {recipeHint} from './map-food.js';
import {miniHint} from './map-mini.js';
import {portalHint} from './map-portal.js';
import {mapSearch,mapPlans} from './map-search.js';
import {finaleHint} from './map-finale.js';
import {throneHint} from './map-throne.js';

export function prepareOverworld(p,g,rules){
  const zones=rules.map(r=>r.type==='map_grid'?
    {...r,fogEntries:[...new Set([...r.fogEntries,...r.cells.filter(i=>mapDoors.has(i))])]}:r);
  return {zones,...mapPlans(p,g,zones)};
}

// Isolate a suspect input by removing it on a copy. This is conditional
// on the other entries, so never silently change the digit or use an answer.
export function mapIssue(p,g,prepared,focus=-1){
  const {conflict,name,cells,zones}=prepared;
  if(!conflict)return null;
  const grids=zones.filter(r=>r.type==='map_grid');
  const filled=cells.filter(i=>g.visible[i]&&g.cells[i]?.value!=null&&p.cells[i].given==null);
  const shared=i=>grids.filter(z=>z.cells.includes(i)).length>1;
  const candidates=filled.filter(i=>i===focus||shared(i));
  if(candidates.includes(focus))candidates.sort((a,b)=>Number(b===focus)-Number(a===focus));
  for(const i of candidates){
    const copy={...g,cells:g.cells.slice(),proven:{}};
    copy.cells[i]={...g.cells[i],value:null};
    const {plans}=mapPlans(p,copy,zones);
    if(!plans)continue;
    const d=Number(g.cells[i].value);
    const location='R'+(Math.floor(i/p.cols)+1)+'C'+(i%p.cols+1)+'（'+mapLocation(grids,i).label+'）';
    for(const plan of plans){
      const k=plan.cells.indexOf(i);
      if(k<0)continue;
      const allowed=plan.digits[plan.board[k]];
      const reason=allowed.includes(d)?plan.trial(plan.board,k,d).reason:'本格只剩 '+allowed.join('、');
      if(reason)return {cells:[i],text:location+'。保留其他已填数字时，这里填 '+d+' 会导致'+plan.name+'内'+reason+'。请先复查该格及相关数字。'};
    }
  }
  return {cells:[],text:name+'内'+conflict+'。请复查本区已填数字。'};
}

export function overworldHint(p,g,{zones,plans}){
  return crossingHint(p,g,zones)||recipeHint(p,g)||miniHint(p,g,zones)||portalHint(p,g)||
    mapSearch(plans)||finaleHint(p,g,zones)||throneHint(p,g);
}
