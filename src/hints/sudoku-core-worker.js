// sudoku-core runs away from the UI on both Android WebView and browsers.
import {teachHint,analyze,hasAnySolution,isUniqueSolution,candidatesFromBoard} from 'sudoku-core';
import {adaptCoreTeaching,buildTrustedClassicCandidates,markTrustedResult} from './sudoku-core-adapter.js';

self.onmessage=event=>{
  try{
    const {board,tier,action,notes}=event.data||{};
    if(!Array.isArray(board)||board.length!==81)
      throw Error('标准数独棋盘格式不正确');
    if(action==='analyze'){
      self.postMessage({type:'done',result:analyze(board)});
      return;
    }
    if(!hasAnySolution(board)){
      self.postMessage({type:'done',result:null});
      return;
    }
    const trust=Array.isArray(notes)&&notes.some(list=>list.length);
    const candidates=trust?buildTrustedClassicCandidates(board,candidatesFromBoard(board),notes):null;
    if(trust&&!candidates){self.postMessage({type:'done',result:null});return;}
    const tip=trust?teachHint(board,candidates,'continue'):teachHint(board);
    const method=String(tip?.strategy||'');
    const unique=/Unique Rectangle|BUG\+1/.test(method)
      ?isUniqueSolution(board):false;
    const result=markTrustedResult(adaptCoreTeaching(tip,board,tier,unique),trust);
    self.postMessage({type:'done',result});
  }catch(error){
    self.postMessage({type:'error',error:String(error?.message||error)});
  }
};
