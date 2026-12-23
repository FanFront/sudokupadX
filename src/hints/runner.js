// Browser inference happens off the UI thread using persistent pooled workers
// and a bounded LRU cache. Cancelling or replacing a busy task terminates only
// that slot's worker so runaway searches cannot block subsequent requests.
import {createHintCache,buildHintCacheKey} from './cache.js';

const hintCache=createHintCache(24);
const workerFactories={
  wasm:()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),
  adventure:()=>new Worker(new URL('./adventure-worker.js',import.meta.url),{type:'module'}),
  core:()=>new Worker(new URL('./sudoku-core-worker.js',import.meta.url),{type:'module'})
};
const pool=new Map();
let requestSeq=0;

function evictSlot(slot){
  const entry=pool.get(slot);
  if(!entry)return;
  pool.delete(slot);
  try{entry.worker.terminate();}catch{}
}

function runPooledWorker(slot,payload,errorLabel,cancelLabel,cacheable=true){
  const key=cacheable?buildHintCacheKey(slot,payload):null;
  if(key){
    const hit=hintCache.get(key);
    if(hit!==undefined){
      return {promise:Promise.resolve(hit),cancel(){}};
    }
  }
  const existing=pool.get(slot);
  if(existing?.busy){
    const prev=existing.active;
    evictSlot(slot);
    prev?.reject(Error(cancelLabel));
  }
  let entry=pool.get(slot);
  if(!entry){
    entry={worker:workerFactories[slot](),busy:false,active:null};
    pool.set(slot,entry);
  }
  const id=++requestSeq;
  let settled=false,rejectTask;
  const promise=new Promise((resolve,reject)=>{
    rejectTask=reject;
    const finish=(ok,value)=>{
      if(settled)return;
      settled=true;
      if(entry.active?.id===id){
        entry.busy=false;
        entry.active=null;
      }
      if(ok){
        if(key)hintCache.set(key,value);
        resolve(value);
      }else{
        reject(value);
      }
    };
    entry.busy=true;
    entry.active={id,reject:err=>finish(false,err)};
    entry.worker.onmessage=event=>{
      if(event.data?.id!==id)return;
      if(event.data?.type==='done')finish(true,event.data.result);
      else finish(false,Error(event.data?.error||errorLabel));
    };
    entry.worker.onerror=error=>{
      if(settled)return;
      evictSlot(slot);
      finish(false,Error(error.message||errorLabel));
    };
  });
  entry.worker.postMessage({id,...payload});
  return {promise,cancel(){
    if(settled)return;
    settled=true;
    if(entry.active?.id===id){
      evictSlot(slot);
    }
    rejectTask(Error(cancelLabel));
  }};
}

export function computeBrowserHint(input,cells,tier,focus=null,trustNotes=false,scopeCells=null){
  return runPooledWorker('wasm',{input,cells,tier,focus,trustNotes,scopeCells},'WASM 提示线程异常','已取消提示');
}

export function computeAdventureHint(puzzle,progress,tier,focus=-1,trustNotes=false){
  return runPooledWorker('adventure',{puzzle,progress,tier,focus,trustNotes},'冒险谜题推理线程异常','已取消提示');
}

export function computeClassicHint(board,tier,notes=null){
  return runPooledWorker('core',{board,tier,action:'hint',notes},'sudoku-core Worker 异常','已取消推理');
}

export function analyzeClassicBoard(board){
  return runPooledWorker('core',{board,tier:4,action:'analyze',notes:null},'sudoku-core Worker 异常','已取消推理');
}

export function diagnoseClassicBoard(board,placedIndices=[]){
  return runPooledWorker('core',{board,tier:4,action:'diagnose',notes:null,placedIndices},'sudoku-core Worker 异常','已取消诊断',false);
}

export function clearHintCache(){
  hintCache.clear();
}

export function terminateHintWorkers(){
  for(const slot of [...pool.keys()])evictSlot(slot);
}
