// Lightweight LRU hint cache keyed by full deterministic solver inputs.
// Never mutates returned cached objects; callers treat hint results read-only.
export function createHintCache(maxEntries=24){
  const entries=new Map();
  return {
    get(key){
      if(!entries.has(key))return undefined;
      const value=entries.get(key);
      entries.delete(key);
      entries.set(key,value);
      return value;
    },
    set(key,value){
      if(entries.has(key))entries.delete(key);
      entries.set(key,value);
      while(entries.size>maxEntries){
        const oldest=entries.keys().next().value;
        entries.delete(oldest);
      }
    },
    clear(){entries.clear();},
    size(){return entries.size;}
  };
}

function encodeCells(cells){
  if(!Array.isArray(cells))return '';
  return cells.map(c=>{
    const v=c?.value??'';
    const center=Array.isArray(c?.center)&&c.center.length?c.center.join(''):'';
    const corner=Array.isArray(c?.corner)&&c.corner.length?c.corner.join(''):'';
    const color=c?.color??'';
    return v+'|'+center+'|'+corner+'|'+color;
  }).join(';');
}

function fastHash(text){
  let h1=0x811c9dc5>>>0;
  let h2=0x01000193>>>0;
  for(let i=0;i<text.length;i++){
    const ch=text.charCodeAt(i);
    h1=Math.imul(h1^ch,0x01000193)>>>0;
    h2=Math.imul(h2^(ch+i),0x85ebca6b)>>>0;
  }
  return text.length+':'+h1.toString(36)+':'+h2.toString(36);
}

export function buildHintCacheKey(slot,payload){
  if(slot==='wasm'){
    const raw=JSON.stringify([
      payload.tier,
      payload.focus||'',
      Boolean(payload.trustNotes),
      Array.isArray(payload.scopeCells)?payload.scopeCells:[],
      encodeCells(payload.cells),
      typeof payload.input==='string'?fastHash(payload.input):''
    ]);
    return 'wasm:'+fastHash(raw);
  }
  if(slot==='adventure'){
    const p=payload.progress||{};
    const raw=JSON.stringify([
      payload.puzzle?.key||payload.puzzle?.title||'',
      payload.puzzle?.rows,
      payload.puzzle?.cols,
      payload.tier,
      payload.focus??-1,
      Boolean(payload.trustNotes),
      p.entryId||'',
      Boolean(p.autoProof),
      Boolean(p.onlyFocus),
      Boolean(p.pathPreview),
      Boolean(p.solved),
      Boolean(p.regionTurn),
      Boolean(p.regionOnly),
      Array.isArray(p.scopeCells)?p.scopeCells:null,
      p.proven||null,
      Array.isArray(p.visible)?p.visible.map(v=>v===false?'0':'1').join(''):'',
      Array.isArray(p.penLines)?p.penLines.length+':'+JSON.stringify(p.penLines):'',
      encodeCells(p.cells),
      fastHash(JSON.stringify(payload.puzzle?.hintConstraints||payload.puzzle?.hintRules||[]))
    ]);
    return 'adv:'+fastHash(raw);
  }
  if(slot==='core'){
    const raw=JSON.stringify([
      payload.action||'hint',
      payload.tier,
      payload.board||[],
      payload.notes||null,
      payload.placedIndices||null
    ]);
    return 'core:'+fastHash(raw);
  }
  return slot+':'+fastHash(JSON.stringify(payload));
}
