import {classicProof} from './classic-proof.js';
import {nextAdventureHint} from './adventure.js';

// Self-contained browser/Tauri worker: receives a read-only game snapshot.
self.onmessage=event=>{
  try{
    const {puzzle,progress,tier,focus,trustNotes}=event.data||{};
    const result=progress.autoProof&&Array.isArray(puzzle.hintRules)?classicProof(puzzle,progress):nextAdventureHint(puzzle,progress,tier,focus,trustNotes);
    self.postMessage({type:'done',result});
  }catch(error){
    self.postMessage({type:'error',error:String(error?.message||error)});
  }
};
