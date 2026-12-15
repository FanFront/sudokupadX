import {crossingHint,mapDoors} from './map-crossings.js';
import {recipeHint} from './map-food.js';
import {miniHint} from './map-mini.js';
import {portalHint} from './map-portal.js';
import {mapSearch} from './map-search.js';
import {finaleHint} from './map-finale.js';
import {throneHint} from './map-throne.js';

export function overworldHint(p,g,rules){
  const zones=rules.map(r=>r.type==='map_grid'?
    {...r,fogEntries:[...new Set([...r.fogEntries,...r.cells.filter(i=>mapDoors.has(i))])]}:r);
  return crossingHint(p,g,zones)||recipeHint(p,g)||miniHint(p,g,zones)||portalHint(p,g)||
    mapSearch(p,g,zones)||finaleHint(p,g,zones)||throneHint(p,g);
}
