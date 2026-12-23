// Persistent read-only hint solver on its own WASM instance.
// Reuses the initialized WASM engine and avoids re-parsing unchanged puzzles.
let wasmModulePromise=null;
let engine=null;
let loadedInput=null;

async function ensureEngine(){
  if(engine)return engine;
  if(!wasmModulePromise){
    const url=new URL(import.meta.env.BASE_URL+'wasm/sudokupadx_web.js',self.location.origin);
    wasmModulePromise=(async()=>{
      const module=await import(/* @vite-ignore */ url.href);
      await module.default();
      return module;
    })().catch(error=>{
      wasmModulePromise=null;
      throw error;
    });
  }
  const module=await wasmModulePromise;
  engine=new module.WasmPuzzleEngine();
  return engine;
}

self.onmessage=async event=>{
  const {id,input,cells,tier,focus,trustNotes,scopeCells}=event.data||{};
  if(!input||!Array.isArray(cells))return;
  try{
    const instance=await ensureEngine();
    if(input!==loadedInput){
      instance.open_puzzle(input,'null');
      loadedInput=input;
    }
    instance.restore_progress(JSON.stringify(cells));
    const scopeJson=Array.isArray(scopeCells)&&scopeCells.length?JSON.stringify(scopeCells):'';
    const result=JSON.parse(
      typeof instance.hint_step_scoped==='function'
        ?instance.hint_step_scoped(tier,focus||'',Boolean(trustNotes),scopeJson)
        :(trustNotes?instance.hint_step_trusting_notes(tier,focus||''):
          focus?instance.hint_step_focus(tier,focus):instance.hint_step(tier))
    );
    self.postMessage({id,type:'done',result});
  }catch(error){
    loadedInput=null;
    self.postMessage({id,type:'error',error:String(error?.message||error)});
  }
};
