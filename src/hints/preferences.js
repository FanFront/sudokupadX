// Persistent hint preferences stored safely in localStorage.
export const HINT_PREFS_KEY='sudokupadx:hint-prefs:v1';
const VALID_TIERS=new Set([1,2,3,4,5]);
const VALID_SCOPES=new Set(['all','box','row','col']);

export const DEFAULT_HINT_PREFS=Object.freeze({
  tier:4,
  cleanup:true,
  showProofLines:true,
  defaultScope:'all',
  trustNotes:true
});

function sanitizePrefs(raw){
  const tier=Number(raw?.tier);
  return {
    tier:VALID_TIERS.has(tier)?tier:DEFAULT_HINT_PREFS.tier,
    cleanup:typeof raw?.cleanup==='boolean'?raw.cleanup:DEFAULT_HINT_PREFS.cleanup,
    showProofLines:typeof raw?.showProofLines==='boolean'?raw.showProofLines:DEFAULT_HINT_PREFS.showProofLines,
    defaultScope:VALID_SCOPES.has(raw?.defaultScope)?raw.defaultScope:DEFAULT_HINT_PREFS.defaultScope,
    trustNotes:typeof raw?.trustNotes==='boolean'?raw.trustNotes:DEFAULT_HINT_PREFS.trustNotes
  };
}

export function readHintPreferences(storage){
  try{
    if(!storage?.getItem)return {...DEFAULT_HINT_PREFS};
    const raw=storage.getItem(HINT_PREFS_KEY);
    if(!raw)return {...DEFAULT_HINT_PREFS};
    return sanitizePrefs(JSON.parse(raw));
  }catch{
    return {...DEFAULT_HINT_PREFS};
  }
}

export function writeHintPreferences(storage,patch={}){
  const merged=sanitizePrefs({...readHintPreferences(storage),...patch});
  try{
    if(storage?.setItem)storage.setItem(HINT_PREFS_KEY,JSON.stringify(merged));
  }catch{}
  return merged;
}
