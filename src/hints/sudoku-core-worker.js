// sudoku-core runs away from the UI on both Android WebView and browsers.
import {teachHint,analyze,hasAnySolution,isUniqueSolution,candidatesFromBoard} from 'sudoku-core';
import {adaptCoreTeaching,buildTrustedClassicCandidates,markTrustedResult} from './sudoku-core-adapter.js';

self.onmessage=event=>{
  const {id,board,tier,action,notes,placedIndices}=event.data||{};
  try{
    if(!Array.isArray(board)||board.length!==81)
      throw Error('标准数独棋盘格式不正确');
    if(action==='analyze'){
      self.postMessage({id,type:'done',result:analyze(board)});
      return;
    }
    if(action==='diagnose'){
      if(hasAnySolution(board)){
        self.postMessage({id,type:'done',result:{solvable:true,suspects:[]}});
        return;
      }
      const candidates=Array.isArray(placedIndices)?placedIndices.slice(0,32):[];
      const suspects=[];
      for(const idx of candidates){
        if(!Number.isInteger(idx)||idx<0||idx>=81||board[idx]==null)continue;
        const copy=board.slice();
        copy[idx]=null;
        if(hasAnySolution(copy))suspects.push(idx);
      }
      // Never return any solution digits; only indices whose removal restores solvability.
      self.postMessage({id,type:'done',result:{solvable:false,suspects}});
      return;
    }
    if(!hasAnySolution(board)){
      self.postMessage({id,type:'done',result:null});
      return;
    }
    const trust=Array.isArray(notes)&&notes.some(list=>list.length);
    const candidates=trust?buildTrustedClassicCandidates(board,candidatesFromBoard(board),notes):null;
    if(trust&&!candidates){self.postMessage({id,type:'done',result:null});return;}
    const tip=trust?teachHint(board,candidates,'continue'):teachHint(board);
    const method=String(tip?.strategy||'');
    const unique=/Unique Rectangle|BUG\+1/.test(method)
      ?isUniqueSolution(board):false;
    const result=markTrustedResult(adaptCoreTeaching(tip,board,tier,unique),trust);
    self.postMessage({id,type:'done',result});
  }catch(error){
    self.postMessage({id,type:'error',error:String(error?.message||error)});
  }
};
