import {classicProof} from './classic-proof.js';
import {nextAdventureHint} from './adventure.js';

// Persistent browser/Tauri worker: receives read-only game snapshots tagged by id.
self.onmessage=event=>{
  const {id,puzzle,progress,tier,focus,trustNotes}=event.data||{};
  try{
    const result=progress.autoProof&&Array.isArray(puzzle.hintRules)
      ?classicProof(puzzle,progress)
      :nextAdventureHint(puzzle,progress,tier,focus,trustNotes);
    self.postMessage({id,type:'done',result});
  }catch(error){
    self.postMessage({id,type:'error',error:String(error?.message||error)});
  }
};
