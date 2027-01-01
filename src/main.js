import {thirdAdventure, adventureLibrary, adventureDictionary, translateAdventureText} from './sudokuvania.js';
import {bindLineageGrid} from './hints/lineage-boss-id.js';
import {prepareOverworld,mapIssue} from './hints/overworld.js';
import {originalMap} from './hints/map-crossings.js';
import {regionView,drawRegionPreview,regionWalk} from './hints/chaos-marks.js';
import {drawBossLayout} from './hints/boss-layout.js';
import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import { installExternalLinkHandler } from './external-links.js';
import {invokeBrowser} from './web-runtime.js';
import {drawArrows,drawCages,drawPathMarks,drawFog,drawDecorations,drawPuzzleLines,drawSectorBorders,drawEmbeddedSudokuGrids,getSectors,isVisible,canSelectCell,dragCellIndices,focusInitialFog} from './adventure-ui.js';
import {createCheckpoint,inspectCheckpoint,verifyCheckpoint,matchingCatalogEntry,puzzleSlug} from './checkpoint.js';
import {buildConflictHouses,detectConflicts} from './conflicts.js';
import {buildCenterCandidateUpdates} from './quick-notes.js';
import {cellInk} from './cell-ink.js';
import {SELECTION_MODE_KEY,readSelectionMode,switchSelectionMode,selectionAfterModeChange,tapSelection,dragSelection} from './selection-mode.js';
import {TAP_MOVE_TOLERANCE,cellLargeValue,isHighlightedNumber,advanceNumberHighlight} from './number-highlight.js';
import {PEN_COLORS,normalizePenLines,normalizePenMarks,penNodeAt,penMarkAt,tapPenMark,tracePenNodes,straightDiagonalPenNodes,createPenStroke,applyPenStep,penStrokeLines,drawPenLines,drawPenMarks} from './pen-lines.js';
import {linksAtCell,returnDestination,rulePuzzleEntry} from './linked-navigation.js';
import {markBossCleared,lockedBossGate,bossGateAt,applyBossReveals} from './boss-gates.js';
import {editableCellIndices} from './fog-editing.js';
import {variantKeypadSymbols} from './variant-keypad.js';
import {setupOnlineLibrary} from './online-ui.js';
import {filterBundledEntries, bundledEntrySubtitle} from './bundled-library.js';
import {setupLessonPage} from './lesson-page.js';
import {setupCreatorUI} from './creator/ui.js';
import {computeBrowserHint,computeAdventureHint,computeClassicHint,analyzeClassicBoard,diagnoseClassicBoard} from './hints/runner.js';
import {eligibleClassicNine,currentClassicBoard,chooseClassicHint,formatClassicAnalysis,markTrustedResult} from './hints/sudoku-core-adapter.js';
import {usesTypedHintEngine} from './hints/mode.js';
import {selectHint} from './hints/pencil-subsets.js';
import {adventureHintCoverage} from './hints/coverage.js';
import {withPeerCleanup,canPeerCleanup} from './hints/peer-cleanup.js';
import {canSearchVariant} from './hints/variant-search.js';
import {hintOffset,replayBoard,replayDetail,replayIntro,replayCaption,replayPosition,replayJump,replayConclusion,drawReplayMark} from './hints/replay-board.js';
import {typedConstraints} from './hints/constraint-data.js';
import {guideView,mapLocation} from './hints/guide.js';
import {diagnoseMistakes,buildRegionOptions,resolveRegionScope} from './hints/coach.js';
import {describeHint} from './hints/format.js';
import {drawProofLinks,drawProofNodes,describeProofLinks,proofLabel,candidatePosition} from './hints/proof-view.js';
import {readHintPreferences,writeHintPreferences} from './hints/preferences.js';
import {resolveHintLesson} from './hints/lesson-link.js';
import {nativeChainMethod,createNativeChainPractice} from './lesson-native-chain.js';
import {startGeneration} from './creator/runner.js';
import {currentDomains,proofRecord,verifiedUpdates} from './hints/verified.js';
import {buildHintPlusUpdates,buildClearRedPlusUpdates} from './hints/apply.js';
import {listCreated,readCreated,createdCatalogEntries} from './creator/storage.js';
import {createLessonPractice,checkLessonMove} from './lesson-puzzles.js';
import {puzzleIdFromUrl,readResumePuzzle,saveResumePuzzle,deleteResumePuzzle,fetchOnlinePuzzle,readOfflinePuzzle,cacheRemoteLinkedPuzzle,cacheRulePuzzle} from './online-library.js';
import {parsePenpaUrl,directPenpaEntry} from './penpa-import.js';
import {RESUME_KEY,captureView,restoreView,bundledSource,cachedSource,parseResume,serializeResume} from './resume-session.js';
import {bilingualTitle,displayBilingual,renderLinkedRules} from './bilingual.js';
import './style.css';

const $ = id => document.getElementById(id);
const native = !!window.__TAURI_INTERNALS__;
// Android WebViews may render behind the status bar without exposing a
// nonzero CSS safe-area inset. Apply a native-only cutout-safe fallback.
document.documentElement.classList.toggle('android-native',native && /Android/i.test(navigator.userAgent));
const CELL = 52;
const MAX_IMPORT = 8 * 1024 * 1024;
const colors = ['#f8cd75','#a9d9a1','#9fcbff','#e9b0d6','#bfb5fa'];
let puzzle = null;
let progress = null;
let selected = -1;
let selectedCells = [];
let selectionMode = readSelectionMode(localStorage);
let highlightedNumber = null;
let lastBoardTap = null;
let currentHint = null;
let hintGuide=null;
let walk=null;
let confirmedPreview=null;
let hintPrefs = readHintPreferences(localStorage);
let showHintProofLines = hintPrefs.showProofLines;
let activeHintLesson = null;
let hintScopeSeeded = false;
let hintTask = null;
let hintSerial = 0;
let diagnosisState = null;
let mode = 'value';
let penLines = [];
let penMarks = [];
let penColor = PEN_COLORS[0];
let penGrid = 'center';
let penErase = false;
let alphabet = false;
let letterPage = 0;
let camera = {x:0,y:0,scale:1};
let regionMap = [];
let conflictHouses = [];
let conflicts = {valueCells:new Set(),noteSymbols:[]};
let drawQueued = false;
let pending = false;
let undoStack = [];
let redoStack = [];
let toastTimer = 0;
let saveTimer = 0;
let catalog = [], localeZh = {}, mainDictionary = {};
let currentEntry = null, navigationStack = [], matchingSectors = [], sectorCursor = 0;
let activeLinkedPuzzles = [];
let lastCompletion = false;
let showGridLines = true;
let activeSource = null;
let activeRawInput = null;
let lessonPractice = null;
let resumeRecord = null;
let frameSize = {width:0,height:0};
const board = $('boardCanvas');
const frame = $('boardFrame');
const ctx = board.getContext('2d', {alpha:false});
const pointers = new Map();
let gesture = null;

function cloneCell(v) {
  return {value:v.value ?? null,corner:[...(v.corner || [])],center:[...(v.center || [])],color:v.color ?? null};
}
function clearCell() { return {value:null,corner:[],center:[],color:null}; }
function hintSettings(open){
  $('hintSettings').hidden=!open;
  $('hintOptions').setAttribute('aria-expanded',String(open));
  $('hintOptions').textContent=open?'完成':'设置';
  $('hintPanel').classList.toggle('configuring',open);
  if(open)$('hintSettings').scrollTop=0;
}
function updateHintLessonLink(step,visibleFlag){
  activeHintLesson=visibleFlag?resolveHintLesson(step):null;
  const box=$('hintLessonLink');
  if(!box)return;
  box.hidden=!activeHintLesson;
  if(!activeHintLesson)return;
  $('hintLessonLabel').textContent='相关技巧：'+activeHintLesson.title;
  $('hintLessonPractice').hidden=!activeHintLesson.canPractice;
}
function resetHintView(){
  walk=null;
  confirmedPreview=null;
  diagnosisState=null;
  updateHintLessonLink(null,false);
  const nextDiag=$('hintDiagnoseNext');
  if(nextDiag)nextDiag.hidden=true;
  if($('hintTryNotes'))$('hintTryNotes').hidden=true;
  $('hintApply').textContent='提示+';
  $('hintAutoProof').disabled=false;
  hintSettings(false);
  $('hintBody').scrollTop=0;
  $('hintWalk').hidden=true;
  $('walkOpen').hidden=true;
  $('hintPanel').classList.remove('walking');
}
let bossLayout=null;
function currentChaos(){
  if(currentEntry?.id!=='boss-mtrhhm8g95'||!progress||!puzzle)return null;
  return typedConstraints(puzzle,{...progress,penLines}).find(r=>r.type==='chaos');
}

async function applyRegion(result,proven){
  const {mark}=result;
  pending=true;
  try{
    if(mark.type==='color'){
      if(mark.indices.some(i=>progress.cells[i].color))return;
      const change=await call('update_cells',{indices:mark.indices,mode:'color',symbol:mark.fill});
      applyChange(change);
      if(!change.changes?.length)return;
      undoStack.push({kind:'cell',region:true,domains:proven,visibility:progress.visible.join(',')});
    }else{
      const before=penLines;
      const after=normalizePenLines([...before,...mark.lines],puzzle.rows,puzzle.cols);
      if(after.length!==before.length+mark.lines.length)return;
      penLines=after;
      undoStack.push({kind:'pen',region:true,before,after:penLines,beforeMarks:penMarks,afterMarks:penMarks});
      refreshConflicts();
    }
    redoStack=[];
    currentHint=null;
    updateControls();scheduleSave();requestDraw();
    $('hintPanel').hidden=false;
    if(result.cols===50){
      setWalk(regionWalk(result));
      focusHintTarget(result.group[4]);
    }
    $('hintTitle').textContent='提示+ 已执行 · '+regionView(result,4).title;
    $('hintDescription').textContent=result.explanation;
    $('hintCandidates').textContent='数字和手记未改动。点「撤销」可移除本步标注。';
  }finally{pending=false;}
}

function clearHint(){
  bossLayout=null;
  $('bossLayout').setAttribute('aria-pressed','false');
  hintSerial++;
  if(hintTask){hintTask.cancel?.();hintTask=null;}
  resetHintView();
  currentHint=null;
  hintGuide=null;
  $('hintGuide').hidden=true;
  $('hintPanel').hidden=true;
  $('hintProofPanel').hidden=true;
  requestDraw();
}
function focusHintTarget(index){
  if(index<0||!puzzle||!frame.clientWidth||!frame.clientHeight)return;
  const size=CELL*camera.scale;
  const x=hintOffset(camera.x,frame.clientWidth,puzzle.cols,size,index%puzzle.cols);
  const y=hintOffset(camera.y,frame.clientHeight,puzzle.rows,size,Math.floor(index/puzzle.cols));
  if(x===camera.x&&y===camera.y)return;
  camera.x=x;
  camera.y=y;
  scheduleViewSave();
}
function legendItem(swatchClass,label){
  const span=document.createElement('span');
  const icon=document.createElement('i');
  icon.className=swatchClass;
  span.append(icon,label);
  return span;
}
function showHintProof(proof,size){
  const panel=$('hintProofPanel');
  panel.hidden=!proof;
  if(!proof)return;
  $('hintProofName').textContent=proofLabel(proof);
  $('hintProofToggle').textContent=showHintProofLines?'隐藏连线':'显示连线';
  $('hintProofToggle').setAttribute('aria-pressed',String(showHintProofLines));
  const legend=$('hintProofLegend');
  if(legend){
    const items=proof.kind==='fish'
      ?[legendItem('hint-colour-swatch blue','基准线 / 鱼体'),
        legendItem('hint-colour-swatch purple','覆盖线'),
        legendItem('hint-colour-swatch amber','鳍')]
      :proof.kind==='wing'
        ?[legendItem('hint-colour-swatch amber','枢纽格'),
          legendItem('hint-colour-swatch blue','翼格')]
        :proof.kind==='als'
          ?[legendItem('hint-colour-swatch blue','ALS 集合'),
            legendItem('hint-colour-swatch teal','受限公共候选 RCC'),
            legendItem('hint-colour-swatch amber','花蕊格')]
          :[legendItem('hint-colour-swatch blue','蓝组 / 链中'),
            legendItem('hint-colour-swatch purple','紫组 / 端点'),
            legendItem('hint-link-swatch','强链接'),
            legendItem('hint-link-swatch weak','弱链接')];
    legend.replaceChildren(...items);
  }
  const rows=describeProofLinks(proof,size);
  const list=$('hintProofLinks');
  list.replaceChildren();
  for(const row of rows.slice(0,80)){
    const item=document.createElement('li');
    item.textContent=row;
    list.append(item);
  }
}
function setWalk(step){
  if(!step?.walks?.length)return;
  walk={paths:step.walks,index:0,step,expanded:false};
  const select=$('walkBranch');
  select.replaceChildren(...walk.paths.map((path,i)=>new Option(path.label||'假设 '+path.digit,String(i))));
  select.hidden=walk.paths.length<2;
  $('walkOpen').hidden=false;
}
function showWalk(index=0){
  if(!walk)return;
  const select=$('walkBranch');
  const position=replayPosition(walk.paths,Number(select.value),index);
  const branch=position.branch;
  select.value=String(branch);
  walk.index=position.index;
  const path=walk.paths[branch],last=path.steps.length;
  const event=path.steps[walk.index];
  $('walkDetail').hidden=!walk.step.walks[branch].steps.some(e=>e.batch);
  $('walkDetail').textContent=walk.expanded?'合并':'逐格';
  const target=path.matching?walk.step.cell:(path.region?.[0]??walk.step.cell);
  const location=i=>'R'+(Math.floor(i/puzzle.cols)+1)+'C'+(i%puzzle.cols+1);
  const tags={assume:'假设',deduction:'推导',conflict:'矛盾',split:'分情况',closed:'合并分支'};
  $('hintPanel').classList.add('walking');
  $('hintWalk').hidden=false;
  const phase=path.matching&&event?.kind==='assume'?path.label:tags[event?.kind];
  $('hintTitle').textContent=location(target)+' · '+(phase||(path.region?'结论':'排除'))+
    (path.partial?' · 分支示例':'');
  $('walkText').textContent=path.region?(event?.text||path.conclusion):walk.index===0?replayIntro(path,walk.step.compared,location(target)):
    event?replayCaption(path,walk.index,location):replayConclusion(walk.step,branch,location(target));
  $('walkText').scrollTop=0;
  $('walkPrev').disabled=walk.index===0&&branch===0;
  $('walkNext').disabled=walk.index===last&&branch===walk.paths.length-1;
  $('walkCount').textContent=event?(walk.index+1)+' / '+last:'结论';
  $('walkEnd').textContent=event?'看结论':'返回提示';
  $('walkSeek').hidden=last<7;
  if(last>=7){
    const range=$('walkRange');
    range.max=String(last);
    range.value=String(walk.index);
    range.setAttribute('aria-valuetext',event?'第 '+(walk.index+1)+' 步，共 '+last+' 步，'+tags[event.kind]:'结论');
    const jump=replayJump(path,walk.index);
    $('walkJump').textContent=jump.label;
    $('walkJump').disabled=!event;
    $('walkJump').dataset.index=String(jump.index);
  }
  const [cell,...sources]=event?.cells||[target];
  currentHint={preview:replayBoard(path,walk.index),trialRegion:event&&path.region,traces:event?.traces,galaxies:event?.regions,starGroups:event?.starGroups,target:cell,sources:event?.batch?[]:sources,
    concealed:true,affectedCells:event?.batch?sources:[],removed:[],
    conflict:['conflict','closed'].includes(event?.kind),assumptionBased:['assume','split'].includes(event?.kind)};
  const waypoints=event?.waypoints||(event&&path.steps[0]?.waypoints);
  waypoints?.forEach((i,k)=>{
    if(progress.cells[i].value==null)currentHint.preview.set(i,{digit:k+1,trial:true});
  });
  focusHintTarget(cell);
  requestDraw();
}
function revealHint(stage){
  if(!hintGuide)return;
  const {data,method}=hintGuide;
  $('hintPanel').classList.remove('walking');
  $('hintWalk').hidden=true;
  $('walkOpen').hidden=!walk||stage<3;
  currentHint=method==='region'?regionView(hintGuide.result,stage):guideView(data,method,puzzle.cols,stage);
  $('hintGuide').hidden=false;
  for(const button of $('hintGuide').querySelectorAll('button'))
    button.setAttribute('aria-pressed',String(Number(button.dataset.stage)===stage));
  $('hintTitle').textContent=currentHint.title;
  $('hintDescription').textContent=currentHint.description;
  $('hintCandidates').textContent=currentHint.candidates;
  showHintProof(currentHint.proof,puzzle.cols);
  updateHintLessonLink(hintGuide.step,stage===4);
  if(stage>=3)focusHintTarget(data.target);
  $('hintBody').scrollTop=0;
  $('hintPanel').scrollTop=0;
  requestDraw();
}
async function requestHint(applyAutomatically=false,useNotes=null,onlyFocus=false,pathPreview=false,autoProof=false,regionOnly=false){
  if(!puzzle||!progress||pending||lessonPractice)return;
  const cached=applyAutomatically&&useNotes!==true?confirmedPreview:null;
  const serial=++hintSerial;
  if(hintTask){hintTask.cancel?.();hintTask=null;}
  resetHintView();
  currentHint=null;
  hintGuide=null;
  $('hintGuide').hidden=true;
  if($('hintTryNotes'))$('hintTryNotes').hidden=true;
  showHintProof(null);
  $('hintPanel').hidden=false;
  $('hintBody').scrollTop=0;
  $('hintPanel').scrollTop=0;
  $('hintTitle').textContent='正在计算逻辑步骤…';
  $('hintDescription').textContent='正在基于当前大数字、中心手记与题面规则计算下一步…';
  if(applyAutomatically)$('hintDescription').textContent='正在基于当前题面和中心手记计算可执行步骤…';
  else if(useNotes===true)$('hintDescription').textContent='正在基于当前中心手记与题面规则预览下一步（不会修改盘面）…';
  $('hintCandidates').textContent='';
  requestDraw();
  const technique=autoProof?'':$('hintTechnique').value;
  const limit=Number($('hintTier').value);
  const tier=onlyFocus||autoProof?5:regionOnly?Math.max(3,limit):technique?4:limit;
  const focus=selected;
  if(autoProof){
    $('hintTitle').textContent='正在比较反证…';
    $('hintDescription').textContent='优先找不需要再假设、推理更短、涉及格子更少的反证。';
    $('hintAutoProof').disabled=true;
  }
  if(onlyFocus){
    $('hintTitle').textContent='正在验证选中格…';
    $('hintDescription').textContent='只检查这一个格子，不采用手记假设，也不会自动填数。';
  }
  const visible=[...progress.visible];
  const cells=progress.cells.map(cloneCell);
  const centerNotes=cells.map((cell,i)=>visible[i]===false||puzzle.cells[i]?.given!=null||cell.value!=null?[]:
    [...new Set((cell.center||[]).map(Number).filter(d=>Number.isInteger(d)&&d>=1&&d<=9))]);
  const hasCenterNotes=centerNotes.some(list=>list.length);
  const typed=usesTypedHintEngine(puzzle);
  const specialAdventure=typed&&(visible.some(v=>v===false)||
    puzzle.hintConstraints?.some(r=>['chaos','cave','map_grid','lineage_boss'].includes(r.type)));
  const preferNotes=useNotes===true?true:useNotes===false?false:
    Boolean($('hintTrustNotes')?.checked??true)&&!specialAdventure&&!onlyFocus&&!pathPreview&&!autoProof&&!regionOnly;
  const trustNotes=!cached&&preferNotes&&hasCenterNotes;
  if(useNotes===true&&!trustNotes){
    $('hintTitle').textContent='没有可用的中心手记';
    $('hintDescription').textContent='请先标记中心候选数，或使用提示+执行常规推理。';
    $('hintSupportNote').textContent='';
    return;
  }
  const proven=currentDomains(undoStack,visible);
  const classicBoard=eligibleClassicNine(puzzle,visible)?currentClassicBoard(puzzle,cells):null;
  $('hintAnalyzeButton').hidden=!classicBoard;
  $('hintSupportNote').textContent=typed
    ?'绿色：依据格；橙色：目标格。旧版冒险与首领题采用题目明确声明的约束类型，不会根据颜色猜测规则；迷雾下的数字不参与推理。'+(canSearchVariant(puzzle,visible,currentEntry?.id)&&!trustNotes?'等级 5 仅在常规推理停滞时尝试有界反证。':'当前模式不使用等级 5 反证。')
    :'绿色：依据格；橙色：目标格。未启用手记前提或无中心手记时，中心/角标手记只用来跳过重复排除。普通提示不改盘面。';
  if(onlyFocus)$('hintSupportNote').textContent='本次仅验证选中格。反证不会读取答案或把手记当成事实。';
  const coverage=adventureHintCoverage(currentEntry?.id);
  if(coverage?.status==='partial'){
    const missing=coverage.unmodelled;
    $('hintSupportNote').textContent+=' 本题尚未完整支持：'+
      missing.slice(0,3).join('、')+
      (missing.length>3?' 等':'')+
      '。本次只使用已支持的题面约束。';
  }
  if(trustNotes)$('hintSupportNote').textContent+=' 已将中心手记作为推理前提（角标不收窄候选域）；可在设置中关闭。';
  try{
    // Legacy standalone 9×9 linked/Boss SCLs lack local-generator solverRules.
    // Route them to independently verified typed constraints on both platforms.
    const targetTechnique=typed?'':technique;
    const last=undoStack.at(-1);
    const regionTurn=last?.kind==='cell'&&!last.region;
    const scopeKind=$('hintScope')?.value||'all';
    const regionScope=resolveRegionScope(puzzle,progress,selected,scopeKind);
    if(regionScope){
      $('hintSupportNote').textContent='仅在'+regionScope.label+'内查找下一步逻辑推理，不剧透其他区域。 '+$('hintSupportNote').textContent;
    }
    const adventureProgress={cells,visible,proven,autoProof,entryId:currentEntry?.id,onlyFocus,
      pathPreview,solved:progress.solved,regionTurn,regionOnly,
      scopeCells:regionScope?regionScope.cells:null,
      penLines:['boss-mtrhhm8g95','digits-of-despair'].includes(currentEntry?.id)?penLines:[]};
    const scopeCells=regionScope?regionScope.cells:null;
    const task=cached?{promise:Promise.resolve(cached)}:typed||autoProof
      ?computeAdventureHint(puzzle,adventureProgress,tier,scopeCells?scopeCells[0]:focus,trustNotes)
      :native?{promise:call(targetTechnique?'hint_step_focus':'hint_step',
          targetTechnique
            ?{tier,focus:targetTechnique,trustNotes,...(scopeCells?{scopeCells}:{})}
            :{tier,trustNotes,...(scopeCells?{scopeCells}:{})})}
        :computeBrowserHint(activeRawInput,cells,tier,targetTechnique,trustNotes,scopeCells);
    const coreTask=!cached&&!autoProof&&!targetTechnique&&!regionScope&&classicBoard&&tier>1?
      computeClassicHint(classicBoard,tier,trustNotes?centerNotes:null):null;
    hintTask={cancel(){
      task.cancel?.();
      coreTask?.cancel();
    }};
    const [originalResult,coreResult]=await Promise.all([
      task.promise,
      coreTask?coreTask.promise.catch(()=>null):Promise.resolve(null)
    ]);
    if(serial!==hintSerial)return;
    hintTask=null;
    if(pending){clearHint();return;}
    if(originalResult.status==='variant_conflict'&&originalResult.issue){
      const {cells,text}=originalResult.issue;
      $('hintTitle').textContent='请先检查分区冲突';
      $('hintDescription').textContent=text;
      $('hintCandidates').textContent='已暂停提示，盘面保持不变。';
      if(cells.length){
        currentHint={target:cells[0],sources:[],conflict:true,concealed:true};
        focusHintTarget(cells[0]);requestDraw();
      }
      return;
    }
    if(originalResult.status==='mark_conflict'){
      const {cells,text}=originalResult.issue;
      currentHint={target:cells[0],sources:[cells[1]],conflict:true,concealed:true};
      $('hintTitle').textContent='请检查分宫标记';
      $('hintDescription').textContent=text;
      $('hintCandidates').textContent='已暂停执行。原有标记不会被覆盖。';
      focusHintTarget(cells[0]);requestDraw();return;
    }
    if(originalResult.status==='region'){
      if(applyAutomatically){await applyRegion(originalResult,proven);return;}
      confirmedPreview=originalResult;
      $('hintApply').textContent='执行';
      setWalk(regionWalk(originalResult));
      hintGuide={method:'region',result:originalResult,data:regionView(originalResult,4)};
      revealHint(4);
      return;
    }
    if(regionOnly&&originalResult.status!=='variant_conflict'){
      $('hintTitle').textContent='暂无新宫界';
      $('hintDescription').textContent='可以先推进数字。相邻同色表示同宫，沿网格画横竖边线表示宫界。';
      return;
    }
    if(pathPreview){
      if(originalResult.status==='path_preview'){
        const {required,excluded,count}=originalResult.summary;
        currentHint={sources:required,excluded,target:-1};
        $('hintTitle').textContent='蛇线 · '+required.length+' 格必经，'+excluded.length+' 格不可走';
        $('hintDescription').textContent='绿色为必经格，灰色斜线为不可走格，其余位置待定。';
        $('hintCandidates').textContent='当前保留 '+count+' 条候选路径。';
        $('hintSupportNote').textContent='按路径形状、必经点和已验证的数字范围筛选。候选路径不保证都能完成数独。手记和手绘线不会影响判断。';
      }else{
        $('hintTitle').textContent='无法确认蛇线';
        $('hintDescription').textContent=originalResult.status==='search_limit'?
          '路径过多，未显示不完整的结果。请先确定更多数字。':describeHint(originalResult,puzzle.cols,cells).description;
        $('hintSupportNote').textContent='';
      }
      requestDraw();
      return;
    }
    let effectiveTrust=trustNotes;
    let nativeResult=typed?originalResult:markTrustedResult(originalResult,effectiveTrust);
    if(!typed&&!effectiveTrust&&nativeResult?.step?.method==='search_contradiction'){
      const comparison=computeAdventureHint(puzzle,{cells,visible,autoProof:true},5,-1,false);
      hintTask=comparison;
      const ranked=await comparison.promise;
      if(serial!==hintSerial)return;
      hintTask=null;
      if(ranked?.step)nativeResult=ranked;
    }
    const usefulCore=coreResult?.step&&!effectiveTrust&&
      !verifiedUpdates(puzzle,progress,coreResult).length?null:coreResult;
    const baseResult=nativeResult?.step?.walks||onlyFocus||technique||nativeResult?.status==='notes_conflict'?nativeResult:
      chooseClassicHint(nativeResult,usefulCore,cells);
    // Focused chain/colour output must NOT be displaced by a pencil subset
    // or an unrelated third-party 9×9 deduction.
    let result=cached||autoProof||onlyFocus||technique||baseResult?.step?.walks?baseResult:
      selectHint(baseResult,puzzle,{cells,visible},tier,focus,effectiveTrust);
    const canFallbackVerified=useNotes===null&&effectiveTrust&&
      ['stalled','notes_current','fog_stalled'].includes(result.status)&&
      ((typed&&(visible.some(v=>v===false)||
        puzzle.hintConstraints?.some(r=>['chaos','cave','map_grid','lineage_boss'].includes(r.type))||
        (tier===5&&canSearchVariant(puzzle,visible,currentEntry?.id))))||
       (!typed&&tier===5));
    if(canFallbackVerified){
      const fbTask=typed
        ?computeAdventureHint(puzzle,adventureProgress,tier,scopeCells?scopeCells[0]:focus,false)
        :native?{promise:call(targetTechnique?'hint_step_focus':'hint_step',
            targetTechnique
              ?{tier,focus:targetTechnique,trustNotes:false,...(scopeCells?{scopeCells}:{})}
              :{tier,trustNotes:false,...(scopeCells?{scopeCells}:{})})}
          :computeBrowserHint(activeRawInput,cells,tier,targetTechnique,false,scopeCells);
      const fbCoreTask=!autoProof&&!targetTechnique&&!regionScope&&classicBoard&&tier>1?
        computeClassicHint(classicBoard,tier,null):null;
      hintTask={cancel(){fbTask.cancel?.();fbCoreTask?.cancel();}};
      const [fbRaw,fbCore]=await Promise.all([
        fbTask.promise,
        fbCoreTask?fbCoreTask.promise.catch(()=>null):Promise.resolve(null)
      ]);
      if(serial!==hintSerial)return;
      hintTask=null;
      if(pending){clearHint();return;}
      const fbUseful=fbCore?.step&&!verifiedUpdates(puzzle,progress,fbCore).length?null:fbCore;
      const fbBase=fbRaw?.step?.walks||onlyFocus||technique||fbRaw?.status==='notes_conflict'?fbRaw:
        chooseClassicHint(fbRaw,fbUseful,cells);
      const fbResult=autoProof||onlyFocus||technique||fbBase?.step?.walks?fbBase:
        selectHint(fbBase,puzzle,{cells,visible},tier,focus,false);
      if(fbResult?.status==='step'||fbResult?.status==='region'){
        result=fbResult;
        effectiveTrust=false;
      }
    }
    if(result.status==='notes_conflict'){
      const diag=diagnoseMistakes(puzzle,progress,{focus:selected,proven});
      if(diag.status==='mistake'&&diag.issues.length){
        diagnosisState={issues:diag.issues,summary:'手记冲突定位：'+diag.summary,index:0};
        showDiagnosisIssue(0);
        return;
      }
    }
    const data=describeHint(result,puzzle.cols,cells);
    if(effectiveTrust&&result.status==='step'&&result.step?.assumptionBased){
      data.title=data.title.replace('待验证 · ','基于手记 · ');
      data.description=data.description.replace('【基于玩家手记的条件推理，不是已证明的排除】 ','【基于当前手记】 ');
    }
    if(data.target>=0&&puzzle.hintConstraints?.some(r=>r.type==='map_grid')){
      data.location=mapLocation(typedConstraints(puzzle,{visible}),data.target);
      if(data.location)data.description=data.location.label+' · '+data.description;
    }
    if(result.step?.walks?.length&&!result.step.walks[0].matching&&!result.step.walks[0].region)data.title='反证 · '+(result.step.placement?'确定数字':'排除候选');
    if(autoProof&&result.status==='stalled')
      data.description='未找到可证明的反证，试试常规提示。';
    if(result.status==='stalled'&&typed&&tier===4&&!effectiveTrust&&canSearchVariant(puzzle,visible,currentEntry?.id))
      data.description='常规推理暂时停住。点「找反证」自动比较候选，或在设置中选等级 5，让提示+在需要时自动反证。';
    else if(result.status==='stalled'&&typed&&tier>=4)
      data.description='已检查当前可见区域的已知规则。可检查已填数字、切换区域或查看本题尚未支持的规则。';
    const canTryNotes=!effectiveTrust&&['stalled','notes_current','fog_stalled'].includes(result.status)&&
       hasCenterNotes;
    if($('hintTryNotes'))$('hintTryNotes').hidden=!canTryNotes;
    if(canTryNotes){
      data.description+=' 若您已在中心手记中通过额外推理排除了部分候选，可点击「按手记执行」基于当前手记继续推导。';
    }
    if(technique&&!typed){
      $('hintSupportNote').textContent+=' 本步强弱链接与染色来自 SudokuPadX 原生 Rust / WASM 求解器，'+
        '棋盘将显示该步骤开始前的候选数；'+(effectiveTrust?'以中心手记为推理前提。':'不会利用玩家手记作证明。');
    }
    if(result?.step?.source==='sudoku-core')
      $('hintSupportNote').textContent+=effectiveTrust?' 已使用 sudoku-core 基于中心手记的标准数独逻辑。':' 已使用 sudoku-core 独立验证的标准数独逻辑；不适用于变体或未揭开的谜题。';
    if(!autoProof)$('hintSupportNote').textContent+=' 建议等级：A 确定数字 ＞ B 批量排除 ＞ C 单一排除；技巧等级是使用的推理复杂度，与建议等级不同。';
    if(result?.step?.assumptionBased)
      $('hintSupportNote').textContent+=applyAutomatically
        ?' 将以当前中心手记为前提直接执行；若手记有误，结果也可能有误。'
        :' 本次基于当前中心手记推导；若手记有遗漏或错误，结论也会随之变化。';
    if(!applyAutomatically&&result.status==='step'){
      setWalk(result.step);
      if(walk&&!onlyFocus){
        confirmedPreview=result;
        $('hintApply').textContent='执行';
      }
      hintGuide={data,method:result.step.method,step:result.step};
      revealHint(autoProof||onlyFocus||technique||result.step.method==='map_reward'?4:1);
      if(walk&&(autoProof||onlyFocus))showWalk();
      return;
    }
    currentHint=result.status==='step'?data:null;
    showHintProof(currentHint?.proof,puzzle.cols);
    updateHintLessonLink(result.step,result.status==='step');
    if((typed||applyAutomatically)&&currentHint)focusHintTarget(data.target);
    $('hintTitle').textContent=data.title;
    $('hintDescription').textContent=data.description;
    $('hintCandidates').textContent=data.candidates;
    requestDraw();
    if(!applyAutomatically||result.status!=='step'||!result.step)return;
    const plan=effectiveTrust?buildHintPlusUpdates:verifiedUpdates;
    const primary=plan(puzzle,progress,result,
      index=>!lockedBossGate(puzzle,index,localStorage));
    const updates=!$('hintCleanup').checked?primary:
      withPeerCleanup(puzzle,{...progress,penLines,entryId:currentEntry?.id},result,primary,effectiveTrust);
    if(!updates.length){
      toast('这一步没有可清除的已标候选数或可填入的大数字');
      return;
    }
    clearNumberHighlight();
    pending=true;
    try{
      // Note removal and any singleton placements share one Rust undo record.
      const change=result.step.fogEntry
        ?await call('update_cell',{index:updates[0].index,mode:'value',symbol:updates[0].value})
        :await call('update_notes',{updates});
      const layout=bossLayout;
      applyChange(change);
      if(layout&&progress.visible.every(Boolean)){
        bossLayout=layout;
        $('bossLayout').setAttribute('aria-pressed','true');
      }
      if(change.changes?.length){
        undoStack.push(typed&&!effectiveTrust?proofRecord(proven,visible,result.step,updates,
          currentEntry?.id==='digits-of-despair'?progress.visible:null):{kind:'cell'});redoStack=[];
        updateControls();scheduleSave();requestDraw();
        showCompletionIfNew();
      }
      const filled=updates.filter(update=>update.value!=null).length;
      setWalk(result.step);
      // Keep the reason visible after clearing stale target highlights.
      $('hintPanel').hidden=false;
      updateHintLessonLink(result.step,true);
      $('hintTitle').textContent=(effectiveTrust?'已按手记执行 · ':'提示+ 已执行 · ')+data.title;
      $('hintDescription').textContent=data.description;
      $('hintCandidates').textContent='已更新 '+(change.changes?.length||0)+
        ' 格'+(filled?'，其中 '+filled+' 格已填入大数字':'') +
        (updates.length>primary.length?'，已同步清理 '+(updates.length-primary.length)+' 格手记':'')+
        '。可通过撤销恢复。';
      $('hintSupportNote').textContent=effectiveTrust
        ?'本步以当前中心手记为前提执行，未独立验证手记是否完整；若手记有误，结果也可能有误。普通提示仍不会修改盘面，可撤销本步。'
        :'本步已验证。空白目标格会显示剩余候选，手记只剩一个数字时仍需独立证明才能填入。';
    }finally{pending=false;}
  }catch(error){
    if(serial!==hintSerial)return;
    hintTask=null;
    $('hintTitle').textContent='无法安全提示';
    $('hintDescription').textContent=String(error?.message||error);
    $('hintCandidates').textContent='';
    requestDraw();
  }finally{
    if(serial===hintSerial)$('hintAutoProof').disabled=false;
  }
}

async function analyzeCurrentClassicBoard(){
  if(!puzzle||!progress||pending||lessonPractice)return;
  const visible=[...progress.visible];
  const cells=progress.cells.map(cloneCell);
  if(!eligibleClassicNine(puzzle,visible))return;
  const board=currentClassicBoard(puzzle,cells);
  if(!board)return;
  const serial=++hintSerial;
  if(hintTask)hintTask.cancel?.();
  resetHintView();
  currentHint=null;
  hintGuide=null;
  $('hintGuide').hidden=true;
  showHintProof(null);
  $('hintPanel').hidden=false;
  $('hintTitle').textContent='正在分析标准数独…';
  $('hintDescription').textContent='基于当前大数字重新评估难度，不读取手写候选数。';
  $('hintCandidates').textContent='';
  requestDraw();
  const task=analyzeClassicBoard(board);
  hintTask=task;
  try{
    const result=await task.promise;
    if(serial!==hintSerial)return;
    hintTask=null;
    const report=formatClassicAnalysis(result);
    $('hintTitle').textContent=report.title;
    $('hintDescription').textContent=report.description;
    $('hintCandidates').textContent=report.details;
    $('hintSupportNote').textContent='此评级来自 sudoku-core 的标准 9×9 技巧模型，仅描述当前剩余盘面，不替代 SudokuPadX 的变体规则验证或生成器技巧等级。';
  }catch(error){
    if(serial!==hintSerial)return;
    hintTask=null;
    $('hintTitle').textContent='标准数独分析失败';
    $('hintDescription').textContent=String(error?.message||error);
    $('hintCandidates').textContent='';
  }
  requestDraw();
}

function refreshConflicts() {
  const chaos=currentChaos();
  if(chaos)conflictHouses=[...buildConflictHouses(puzzle),...(chaos.groups||[])];
  // Tutorial candidates deliberately include the one to eliminate.
  // Treat them as a staged logical state rather than flashing red hints.
  conflicts=lessonPractice
    ?{valueCells:new Set(),noteSymbols:[]}
    :detectConflicts(puzzle,progress,conflictHouses);
}
// Draw individual marks rather than a single string so only the conflicting
// candidate is red (not every corner/center note in the cell).
function drawNoteRow(entry,kind,x,y,redMarks,fogged=false) {
  const marks=entry?.[kind];
  if(!Array.isArray(marks)||marks.length===0)return;
  const centered=kind==='center';
  ctx.save();
  ctx.font='600 '+(centered?11:10)+'px sans-serif';
  ctx.textAlign='left';ctx.textBaseline=centered?'middle':'top';
  const parts=marks.slice(0,26).map(String),gap=2.5;
  const widths=parts.map(part=>ctx.measureText(part).width);
  const total=widths.reduce((sum,width)=>sum+width,0)+gap*Math.max(0,parts.length-1);
  const scale=Math.min(1,(CELL-8)/Math.max(1,total));
  const left=centered?x+CELL/2-total*scale/2:x+4;
  ctx.translate(left,centered?y+CELL*.76:y+3);
  ctx.scale(scale,1);
  let offset=0;
  for(let i=0;i<parts.length;i++){
    ctx.fillStyle=redMarks?.has(parts[i])?(fogged?'#ff8c9b':'#c82038'):
      fogged?(centered?'#e2ecfc':'#f2e9cb'):centered?'#48617e':'#325b89';
    ctx.fillText(parts[i],offset,0);
    offset+=widths[i]+gap;
  }
  ctx.restore();
}
// The original puzzle and player ink are separate layers. Visible cells are
// painted before fog; player ink in hidden cells is painted *after* fog.
function drawCellInk(index,x,y,fogLayer=false) {
  const ink=cellInk(puzzle,progress,index);
  if(!ink || ink.fogged!==fogLayer)return;
  const mark=currentHint?.preview?.get(index);
  if(mark&&!ink.fogged&&!ink.given){
    drawReplayMark(ctx,mark,x,y,CELL,Math.min(puzzle.cols,9));
    return;
  }
  if(ink.value){
    ctx.font=(ink.given?'700 ':'600 ')+CELL*.61+'px sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=conflicts.valueCells.has(index)
      ?(ink.fogged?'#ff8c9b':'#c82038')
      :ink.fogged?'#f0f6ff':ink.given?'#263345':'#2560a1';
    ctx.fillText(String(ink.value),x+CELL/2,y+CELL/2+1,CELL*.9);
  } else {
    if(lessonPractice?.visualProof){
      const n=puzzle.cols;
      const columns=n===4?2:3;
      const rows=Math.ceil(n/columns);
      ctx.save();
      ctx.font='600 '+Math.max(10,CELL*.20)+'px sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=ink.fogged?'#e2ecfc':'#48617e';
      for(const digitText of ink.center||[]){
        const digit=Number(digitText);
        if(!Number.isInteger(digit)||digit<1||digit>n)continue;
        const p=candidatePosition(index,digit,n,CELL);
        ctx.fillText(digitText,p.x,p.y,Math.min(CELL/columns,CELL/rows));
      }
      ctx.restore();
    }else{
      drawNoteRow(ink,'corner',x,y,conflicts.noteSymbols[index],ink.fogged);
      drawNoteRow(ink,'center',x,y,conflicts.noteSymbols[index],ink.fogged);
    }
  }
}
function validSymbol(s) {return /^[0-9A-Z]$/.test(s);}
function saveKey() {return puzzle ? 'sudokupadx:v1:'+puzzle.key : '';}
// The home view hides gameplay without destroying its Rust session or camera.
function updateHomeCard() {
  const source=resumeRecord?.source;
  const available=Boolean(puzzle) || Boolean(source);
  $('homeContinueSection').hidden=!available;
  if(!available)return;
  const previous=source?.type==='bundled'
    ?catalog.find(entry=>entry.id===source.id)
    :source?.type==='online'?source.entry:
      source?.type==='imported'?catalog.find(e=>e.id===source.key):null;
  $('homePuzzleTitle').textContent=puzzle?.title || previous?.title || '最近导入的谜题';
  $('homePuzzleMeta').textContent=puzzle
    ?puzzle.rows+' × '+puzzle.cols
    :'恢复棋盘与解题进度';
}
function showGame() {
  $('lessonScreen').hidden=true;
  $('homeScreen').hidden=true;
  $('gameScreen').hidden=false;
  // Canvas is zero-sized on Home; measure it after Game becomes visible.
  resizeCanvas();
}
function showHome() {
  if(puzzle && !$('gameScreen').hidden)save();
  $('gameScreen').hidden=true;
  $('lessonScreen').hidden=true;
  $('homeScreen').hidden=false;
  updateHomeCard();
}
function save() {
  // Practice exercises never overwrite the last played puzzle, session
  // resume pointer, checkpoints, or normal puzzle save namespace.
  if (lessonPractice || !puzzle || !progress) return;
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(saveKey(),JSON.stringify({version:1,cells:progress.cells,penLines,penMarks}));
    // Home hides the board; retain its last measured dimensions when saving there.
    const view=captureView(camera,frame.clientWidth||frameSize.width,
      frame.clientHeight||frameSize.height,selectedCells,showGridLines);
    const resume=serializeResume(activeSource,view,navigationStack);
    if(resume) localStorage.setItem(RESUME_KEY,resume);
    $('saveLabel').textContent = '已保存到本机';
  } catch {
    $('saveLabel').textContent = '本机保存失败';
  }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  $('saveLabel').textContent = '待保存';
  saveTimer=setTimeout(save,350);
}
function scheduleViewSave() {
  if (!pending && activeSource) scheduleSave();
}
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState==='hidden') save();
});
window.addEventListener('pagehide', save);
// Open original SudokuPad / Logic Masters links in the system browser on
// Android, so the OS back gesture returns to this still-running puzzle.
installExternalLinkHandler({
  root: document,
  native,
  openNative: url => openUrl(url),
  openWeb: url => window.open(url,'_blank','noopener,noreferrer'),
  save,
  notify
});
async function restoreSaved() {
  let stored;
  try {stored=JSON.parse(localStorage.getItem(saveKey()) || 'null');} catch {return;}
  if (!stored || stored.version!==1 || !Array.isArray(stored.cells) || stored.cells.length!==puzzle.cells.length) return;
  try {progress = await call('restore_progress',{cells:stored.cells});}
  catch (error) {notify('存档未载入: '+String(error));}
  try {penLines=normalizePenLines(stored.penLines??[],puzzle.rows,puzzle.cols);}
  catch {penLines=[];notify('画线存档无效，已保留数字进度');}
  try {penMarks=normalizePenMarks(stored.penMarks??[],puzzle.rows,puzzle.cols);}
  catch {penMarks=[];notify('圆圈和叉号存档无效，已保留其他进度');}
}
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('show'),2500);
}
function notify(error) {toast(String(error));}

async function call(command,args={}) {
  return native ? invoke(command,args) : invokeBrowser(command,args);
}

function buildRegions() {
  regionMap=Array(puzzle.rows*puzzle.cols).fill(-1);
  (puzzle.regions||[]).forEach((list,id)=>{
    if (!Array.isArray(list)) return;
    for (const pair of list) {
      if (!Array.isArray(pair)||pair.length<2) continue;
      const r=Number(pair[0]),c=Number(pair[1]);
      if (Number.isInteger(r)&&Number.isInteger(c)&&r>=0&&r<puzzle.rows&&c>=0&&c<puzzle.cols)
        regionMap[r*puzzle.cols+c]=id;
    }
  });
}
function translateBoard(board,translate){
  // Display-only translations preserve Rust's puzzle constraints/solutions.
  board.rules=translate(board.rules);
  for(const sector of board.sectors||[]){
    sector.rules=translate(sector.rules);
    sector.author=translate(sector.author);
    sector.title=translate(sector.title);
  }
  for(const kind of ['overlays','underlays'])
    for(const mark of board[kind]||[])
      if(mark&&typeof mark.text==='string')mark.text=translate(mark.text);
}
function translateDisplay(text) {
  return typeof text === 'string' ? (mainDictionary[text] || text) : text;
}
function updateBack(){
  const destination=returnDestination(currentEntry,catalog,navigationStack);
  const button=$('backButton');
  button.hidden=!destination;
  const label=destination?.fromStack &&
    !['main','standalone'].includes(catalog.find(entry=>entry.id===destination.id)?.kind)
      ?'返回上一谜题':'返回主谜题';
  button.setAttribute('aria-label',label);
  button.title=label;
}
function updateGridButton(){
  const button=$('gridButton');
  const label=showGridLines?'隐藏格线':'显示格线';
  button.setAttribute('aria-label',label);
  button.title=label;
  button.setAttribute('aria-pressed',String(showGridLines));
}
function renderSectorLinks(container,items) {
  container.replaceChildren();
  for(const entry of items){
    const btn=document.createElement('button');btn.type='button';
    btn.className='sector-link-button';btn.textContent='进入 · '+entry.title;
    btn.addEventListener('click',()=>openBundled(entry.id,true).catch(notify));
    container.appendChild(btn);
  }
}
function updateSector() {
  if(!puzzle)return;
  const eligible=selected>=0&&isVisible(progress,selected);
  matchingSectors=eligible?getSectors(puzzle,selected):[];
  if(sectorCursor>=matchingSectors.length)sectorCursor=0;
  const sector=matchingSectors[sectorCursor];
  const rules=translateDisplay(sector?.rules||puzzle.rules||'暂无规则');
  const title=sector?[sector.author,sector.title].filter(Boolean).join(' · '):'全局谜题规则';
  $('sectorHeading').textContent=title;
  const local=localeZh[currentEntry?.id];
  $('modalSectorTitle').textContent=sector?title:bilingualTitle(puzzle.title,local?.titleOriginal);
  $('nextSector').hidden=matchingSectors.length<2;
  // Links may be held by a larger underlying grid rather than the currently
  // displayed (smallest) overlapping story sector. Do not expose fogged links.
  activeLinkedPuzzles=eligible?linksAtCell(puzzle,progress,selected,catalog,currentEntry?.id):[];
  // Prefer a bundled destination. Unindexed links in displayed rules also
  // open in-app, but generated boss gates and hidden catalog links retain
  // their original eligibility checks.
  const localAction=url=>{
    let path;
    try{path=new URL(url).pathname;}catch{return null;}
    const entry=activeLinkedPuzzles.find(item=>{
      try{return new URL(item.url).pathname===path;}
      catch{return false;}
    });
    if(entry)return ()=>openBundled(entry.id,true).catch(notify);
    if(puzzle.bossGates?.length || lessonPractice)return null;
    const known=catalog.find(item=>{
      try{return new URL(item.url).pathname===path;}catch{return false;}
    });
    if(known){
      // An imported/online puzzle's displayed global rules do not require
      // a selected grid cell. Bundled adventure links retain the old gate.
      if(currentEntry && currentEntry.kind!=='online' || (!known.file && !known.remote) ||
        known.id===currentEntry?.id)return null;
      return ()=>openBundled(known.id,true).catch(notify);
    }
    const remote=rulePuzzleEntry(url);
    if(!remote)return null;
    try{if(currentEntry?.url && new URL(currentEntry.url).pathname===path)return null;}catch{}
    return ()=>openRulePuzzle(remote).catch(notify);
  };
  renderLinkedRules($('rulesPreview'),rules,localAction);
  displayBilingual($('fullRules'),rules,sector?null:local?.rulesOriginal,
    sector?null:local?.boardGlossary,localAction);
  renderSectorLinks($('sectorLinks'),activeLinkedPuzzles);
  renderSectorLinks($('modalLinks'),activeLinkedPuzzles);
  const entrance=$('linkedPuzzleButton');
  const count=activeLinkedPuzzles.length;
  entrance.hidden=count===0;
  const label=count===1?'进入关联谜题：'+activeLinkedPuzzles[0].title:
    '查看本区域的 '+count+' 道关联谜题';
  entrance.setAttribute('aria-label',label);
  entrance.title=label;
  const badge=$('linkedPuzzleCount');
  badge.hidden=count<=1;
  badge.textContent=count>9?'9+':String(count);
}
function thirdAdventureCard(){
  const card=document.createElement('div');
  card.className='library-entry third-adventure';
  const title=document.createElement('strong');
  title.textContent=thirdAdventure.title;
  const detail=document.createElement('small');
  detail.textContent='导入本地题面后，常用规则和地图术语显示中文，其余保留原文。';
  const actions=document.createElement('div');
  const link=document.createElement('a');
  link.href=thirdAdventure.puzzleUrl;
  link.textContent='打开原站（大地图）';
  const picker=document.createElement('input');
  picker.type='file';
  picker.accept='.scl,.json,.txt';
  picker.hidden=true;
  const button=document.createElement('button');
  button.type='button';
  button.textContent='导入第三代题面';
  button.onclick=()=>picker.click();
  picker.onchange=async()=>{
    const file=picker.files[0];
    if(!file)return;
    picker.value='';
    try{
      if(!file.size || file.size>MAX_IMPORT)throw Error('请选择不超过 8 MiB 的非空题面文件');
      await openIndexedPuzzle(thirdAdventure,await file.text(),true);
      if($('libraryDialog').open)$('libraryDialog').close();
    }catch(error){notify(error);}
  };
  actions.append(button,link,picker);
  card.append(title,detail,actions);
  return card;
}
function renderLibrary(){
  const list=$('libraryList');list.replaceChildren();
  const entries=filterBundledEntries(adventureLibrary(catalog), {
    category:$('bundledCategory').value,
    query:$('bundledSearch').value,
    showLinked:$('showAllPuzzles').checked
  });
  $('bundledResultCount').textContent=entries.length
    ?entries.length+' 道谜题'
    :'没有符合条件的谜题';
  for(const entry of entries){
    if(entry===thirdAdventure){list.append(thirdAdventureCard());continue;}
    const btn=document.createElement('button');btn.type='button';btn.className='library-entry';
    const title=document.createElement('strong');title.textContent=entry.title;
    const sub=document.createElement('small');sub.textContent=bundledEntrySubtitle(entry);
    btn.append(title,sub);
    btn.addEventListener('click',()=>openBundled(entry.id,false).catch(notify));
    list.appendChild(btn);
  }
}
async function loadCatalog(){
  const [items,translations]=await Promise.all([
    fetch('puzzles/catalog.json').then(r=>{if(!r.ok)throw Error('Missing catalog');return r.json();}),
    fetch('puzzles/locale-zh.json').then(r=>{if(!r.ok)throw Error('Missing translation metadata');return r.json();})
  ]);
  // Generated adventures are produced by scripts/generate_adventure.py
  // during dev/build/test. Keep the original bundled catalog immutable.
  let generated={items:[]};
  try {
    const response=await fetch('puzzles/generated/catalog-entries.json');
    if(response.ok)generated=await response.json();
  } catch {}
  let variants={items:[]};
  try {
    const response=await fetch('puzzles/variants/catalog-entries.json');
    if(response.ok)variants=await response.json();
  } catch {}
  let batch9={items:[]};
  try {
    const response=await fetch('puzzles/batch9/catalog-entries.json');
    if(response.ok)batch9=await response.json();
  } catch {}
  let singleRules={items:[]};
  try {
    const response=await fetch('puzzles/single-rule/catalog-entries.json');
    if(response.ok)singleRules=await response.json();
  } catch {}
  let advanced={items:[]};
  try {
    const response=await fetch('puzzles/advanced/catalog-entries.json');
    if(response.ok)advanced=await response.json();
  } catch {}
  catalog=[...(items.items||[]),...(generated.items||[]),...(variants.items||[]),...(batch9.items||[]),...(singleRules.items||[]),...(advanced.items||[])];
  localeZh=translations;
  try{await syncCreatedCatalog(await listCreated());}
  catch(error){console.warn('Personal Sudoku database unavailable:',error);renderLibrary();}
}
function captureNavigationParent(){
  const view=captureView(camera,frame.clientWidth,frame.clientHeight,selectedCells,showGridLines);
  if(!view||!activeSource)throw Error('当前谜题尚未完成本机保存，无法安全跳转');
  return activeSource.type==='bundled'?{id:activeSource.id,view}:{source:activeSource,view};
}
async function openRulePuzzle(entry){
  if(pending)return;
  // Fetch before changing the Rust session. A network failure keeps the
  // original board, its dialog and its return stack unchanged.
  let input,offline;
  const parentPuzzle=puzzle;
  pending=true;
  try{
    input=await readOfflinePuzzle(entry.id).catch(()=>null);
    offline=Boolean(input);
    if(!input)input=await fetchOnlinePuzzle(entry);
  }finally{pending=false;}
  if(puzzle!==parentPuzzle || $('gameScreen').hidden)return;
  await openIndexedPuzzle(entry,input,offline,null,false,true);
  if($('rulesDialog').open)$('rulesDialog').close();
  if(!offline)try{await cacheRulePuzzle(entry.id,input);}catch(error){console.warn('关联题缓存失败',error);}
}
async function openBundled(id,push=false,backState=null){
  if(pending)return;
  const entry=catalog.find(e=>e.id===id);
  if(!entry)throw Error('未找到已打包谜题: '+id);
  if(entry.group==='personal-created'){
    const record=await readCreated(id);
    if(!record)throw Error('本机保存的生成题已被删除');
    await openInput(JSON.stringify(record.puzzle),backState?.view);
    if($('libraryDialog').open)$('libraryDialog').close();
    return;
  }
  const fromHome=$('gameScreen').hidden;
  if(puzzle && push){
    save();navigationStack.push(captureNavigationParent());
  }else if(!backState && !push) {
    if(puzzle)save();navigationStack=[];
  }
  if(fromHome)showGame();
  pending=true;
  try{
    let input,needsCache=false;
    if(entry.remote){
      // Curated optional enemies are not included in the shipped SCL pack.
      // Fetch them only on first play; subsequent visits use local IndexedDB.
      const cached=await readOfflinePuzzle(entry.id).catch(()=>null);
      needsCache=!cached;
      input=cached||await fetchOnlinePuzzle({puzzleUrl:entry.url});
    }else{
      const response=await fetch(entry.file);
      if(!response.ok)throw Error('缺少离线文件: '+entry.file);
      input=await response.text();
    }
    const result=await call('open_puzzle',{input,localization:localeZh[id]||null});
    if(needsCache){
      try {await cacheRemoteLinkedPuzzle(entry.id,input);}
      catch(error){console.warn('无法缓存可选敌人谜题：',error);}
    }
    bindLineageGrid(id,input,result.puzzle);
    currentEntry=entry;
    mainDictionary={};
    if(entry.kind==='main') {
      try {
        const dict=await fetch('puzzles/i18n/'+entry.id+'.json');
        if(dict.ok) mainDictionary=await dict.json();
      } catch{}
    }
    if(localeZh[id]?.author)result.puzzle.author=localeZh[id].author;
    translateBoard(result.puzzle,translateDisplay);
    await openResult(result);
    activeRawInput=input;
    activeSource=bundledSource(id);
    if(backState?.view) applyStoredView(backState.view);
    updateBack();
    save();
    resumeRecord=null;
    updateHomeCard();
    if($('rulesDialog').open)$('rulesDialog').close();
    if($('libraryDialog').open)$('libraryDialog').close();
    toast('已载入离线谜题');
  }catch(error){
    if(push)navigationStack.pop();
    if(fromHome)showHome();
    throw error;
  }finally{pending=false;}
}
async function goBack(){
  if(pending)return;
  const destination=returnDestination(currentEntry,catalog,navigationStack);
  if(!destination)return;
  save();
  // Keep the return state until the parent has loaded successfully. A missing
  // puzzle asset or failed restore must not destroy the route back.
  const previousStack=navigationStack.slice();
  if(destination.source){
    const input=await readResumePuzzle(destination.source.key);
    if(!input)throw Error('上一谜题的本机缓存不存在');
    if(destination.source.type==='online')
      await openIndexedPuzzle(destination.source.entry,input,true,destination.backState.view,true);
    else await openInput(input,destination.backState.view,true);
  }else await openBundled(destination.id,false,destination.backState);
  navigationStack=destination.fromStack?previousStack.slice(0,-1):previousStack;
  updateBack();
  save();
}

function updateInfo() {
  const original=$('originalPuzzleLink');
  original.hidden=!currentEntry?.url;
  if(currentEntry?.url) original.href=currentEntry.url;
  else original.removeAttribute('href');
  original.textContent = parsePenpaUrl(currentEntry?.url) ? '在 Penpa+ 中查看原题' : '在原版 SudokuPad 中对比此谜题';
  const lmdSource=$('lmdSourceLink');
  lmdSource.hidden=!currentEntry?.sourceUrl;
  if(currentEntry?.sourceUrl) lmdSource.href=currentEntry.sourceUrl;
  else lmdSource.removeAttribute('href');
  const local=localeZh[currentEntry?.id];
  $('puzzleTitle').textContent = bilingualTitle(puzzle.title,local?.titleOriginal);
  $('puzzleAuthor').textContent = bilingualTitle(puzzle.author || 'SudokuPad / SudokuMaker',local?.authorOriginal);
  $('boardMeta').textContent = puzzle.rows+' × '+puzzle.cols+' · '+(puzzle.lines||[]).length+' lines';
  updateSector();
  const warning=$('warningList');
  warning.replaceChildren();
  warning.hidden=!puzzle.warnings?.length;
  for (const message of puzzle.warnings||[]) {
    const p=document.createElement('p');
    p.textContent='⚠ '+message;
    warning.appendChild(p);
  }
}
async function openResult(result) {
  clearHint();
  puzzle=result.puzzle;
  progress=result.progress;
  undoStack=[];redoStack=[];penLines=[];penMarks=[];
  selected=-1;selectedCells=[];
  highlightedNumber=null;lastBoardTap=null;
  gesture=null;pointers.clear();
  buildRegions();
  updateInfo();
  await restoreSaved();
  // A restored completed boss must still award its permanent gate code.
  markBossCleared(puzzle,progress,localStorage);
  applyBossReveals(puzzle,progress,localStorage);
  conflictHouses=buildConflictHouses(puzzle);
  refreshConflicts();
  lastCompletion=Boolean(progress.solved);
  // Sudokuvania source URLs explicitly used setting-nogrid=1.
  // Super Sudokoid source URLs did not: retain their fine grid by default.
  showGridLines=!['digits-of-despair','lineage-of-logic'].includes(currentEntry?.id) &&
    !(currentEntry?.url && new URL(currentEntry.url).searchParams.has('setting-nogrid'));
  updateGridButton();
  updateControls();
  fit();
  if(progress.visible?.some(lit=>!lit)){
    const focus=focusInitialFog(puzzle,progress,{width:frame.clientWidth,height:frame.clientHeight});
    if(focus)camera=focus;
  }
  updateSector();
  requestDraw();
}
async function cacheActivePuzzle(input, entry = null) {
  try {
    await saveResumePuzzle(puzzle.key,input);
    activeSource=cachedSource(puzzle.key,entry);
    if(!activeSource) throw Error('缺少有效的谜题恢复信息');
  } catch(error) {
    activeSource=null;
    try {localStorage.removeItem(RESUME_KEY);} catch {}
    notify('自动恢复题面保存失败：'+String(error?.message || error));
  }
}
async function openInput(input, restoredView = null, resuming = false) {
  if (pending) return;
  if (!input || input.length>MAX_IMPORT) throw new Error('请选择小于 8 MiB 的谜题文件');
  if(puzzle)save();
  const fromHome=$('gameScreen').hidden;
  if(fromHome)showGame();
  pending=true;
  try {
    const result=await call('open_puzzle',{input,localization:null});
    currentEntry=null;navigationStack=[];mainDictionary={};
    await openResult(result);
    activeRawInput=input;
    await cacheActivePuzzle(input);
    if(restoredView)applyStoredView(restoredView);
    updateBack();
    save();
    resumeRecord=null;
    updateHomeCard();
    if($('importDialog').open)$('importDialog').close();
    $('pasteInput').value='';
    $('filePicker').value='';
    if(!resuming)toast('谜题已导入');
  } catch(error) {if(fromHome)showHome();throw error;}
  finally {pending=false;}
}

async function openIndexedPuzzle(entry,input,offline,restoredView = null,resuming = false,push = false) {
  if (pending) throw Error('请先等待当前谜题加载结束');
  if (puzzle) save();
  const parent=push?captureNavigationParent():null;
  const previousStack=navigationStack.slice();
  const fromHome=$('gameScreen').hidden;
  if(fromHome)showGame();
  pending=true;
  try {
    const third=puzzleIdFromUrl(entry.puzzleUrl)===thirdAdventure.id;
    const dictionary=third?await adventureDictionary():{};
    // Parsing failure leaves the current Rust session intact.
    const result=await call('open_puzzle',{input,localization:null});
    currentEntry={id:'online:'+entry.id,kind:'online',title:entry.title,
      group:entry.sourceName,url:entry.puzzleUrl,sourceUrl:entry.sourceUrl || null};
    navigationStack=parent?[...previousStack,parent]:[];
    mainDictionary=dictionary;
    if(third){
      const board=result.puzzle;
      board.title=board.title?'恶魔城数独 3 · '+board.title:thirdAdventure.title;
      translateBoard(board,text=>translateAdventureText(text,dictionary));
    }
    await openResult(result);
    activeRawInput=input;
    await cacheActivePuzzle(input,entry);
    if(restoredView)applyStoredView(restoredView);
    updateBack();
    save();
    resumeRecord=null;
    updateHomeCard();
    if(!resuming)toast(offline?'已打开离线下载的谜题':'已打开在线谜题');
  } catch(error) {navigationStack=previousStack;if(fromHome)showHome();throw error;}
  finally {pending=false;}
}

function updateControls() {
  $('alphabetButton').setAttribute('aria-pressed',String(alphabet));
  $('alphabetButton').textContent=alphabet?'123':'ABC';
  $('alphabetButton').setAttribute('aria-label',alphabet?'切换到数字输入':'切换到字母输入');
  $('alphabetButton').disabled=mode==='pen';
  $('letterPage').hidden=!alphabet||mode==='pen';
  $('letterPage').textContent=['A–I','J–R','S–Z'][letterPage];
  $('padTitle').textContent=mode==='pen'?'画线工具':mode==='color'?'颜色标记':
    alphabet?'字母输入 · '+(['A–I','J–R','S–Z'][letterPage]):'数字输入';
  $('palette').hidden=mode!=='color';
  $('penTools').hidden=mode!=='pen';
  $('keypad').hidden=mode==='pen'||mode==='color';
  $('eraseButton').textContent=mode==='pen'?(penErase?'✎':'⌫'):'⌫';
  $('eraseButton').setAttribute('aria-label',mode==='pen'?(penErase?'切换绘线':'切换擦线'):'清除');
  $('eraseButton').title=$('eraseButton').getAttribute('aria-label');
  $('eraseButton').setAttribute('aria-pressed',String(mode==='pen'&&penErase));
  document.querySelectorAll('[data-pen-color]').forEach(el=>{
    el.setAttribute('aria-pressed',String(el.dataset.penColor===penColor));
  });
  document.querySelectorAll('[data-pen-grid]').forEach(el=>{
    el.setAttribute('aria-pressed',String(el.dataset.penGrid===penGrid));
  });
  board.classList.toggle('pen-active',mode==='pen');
  const selectionButton=$('selectionModeButton');
  const multi=selectionMode==='multiple';
  selectionButton.textContent=multi?'多选':'单选';
  selectionButton.setAttribute('aria-pressed',String(multi));
  selectionButton.setAttribute('aria-label',multi?'多选模式，点击切换为单选':'单选模式，点击切换为多选');
  selectionButton.title=multi?'多选：点击格子可选择或反选，拖拽追加选区':'单选：点击新格子替换选区，拖拽可选择多个格子';
  board.setAttribute('aria-label',mode==='pen'?'棋盘：单指拖动画线，点击格子画圆圈，点击格线画叉号，双指平移缩放':
    multi?'棋盘：点击格子可追加或取消选择，拖拽追加多格，双指平移缩放':
      '棋盘：单指滑选格子，双击数字高亮相同数字，再双击取消，双指平移缩放');
  document.querySelectorAll('[data-mode]').forEach(el=>{
    el.classList.toggle('active',el.dataset.mode===mode);
    el.setAttribute('aria-pressed',String(el.dataset.mode===mode));
  });
  const keys=variantKeypadSymbols(puzzle,currentEntry,alphabet,letterPage);
  const pad=$('keypad');
  pad.replaceChildren();
  for (const symbol of keys) {
    const btn=document.createElement('button');
    btn.type='button';btn.textContent=symbol;btn.dataset.symbol=symbol;
    btn.disabled=mode==='color'||mode==='pen';
    pad.appendChild(btn);
  }
  $('undoButton').disabled=$('hintUndo').disabled=undoStack.length===0;
  $('redoButton').disabled=redoStack.length===0;
  $('hintButton').disabled=Boolean(lessonPractice);
  if($('hintNotesPreviewButton'))$('hintNotesPreviewButton').disabled=Boolean(lessonPractice);
  $('hintNotesButton').disabled=Boolean(lessonPractice);
  if($('hintTryNotes'))$('hintTryNotes').disabled=Boolean(lessonPractice);
  $('hintPlusButton').disabled=Boolean(lessonPractice);
  $('autoCenterButton').disabled=Boolean(lessonPractice);
  $('clearRedNotesButton').disabled=Boolean(lessonPractice) ||
    !buildClearRedPlusUpdates(puzzle,progress,conflicts,
      index=>!lockedBossGate(puzzle,index,localStorage)).length;
  const typed=usesTypedHintEngine(puzzle);
  $('hintTechnique').disabled=typed||Boolean(lessonPractice);
  if(typed)$('hintTechnique').value='';
  // Rust's classic Sudoku solver handles 4×4, 6×6 and 9×9 using the
  // same logical tiers; do not silently downgrade small-board hints.
  const restrictSearch=typed&&!canSearchVariant(puzzle,progress.visible,currentEntry?.id);
  for(const option of $('hintTier').options)
    option.disabled=restrictSearch&&Number(option.value)===5;
  if(restrictSearch&&Number($('hintTier').value)===5)$('hintTier').value='4';
  $('zoomLabel').textContent=Math.round(camera.scale*100)+'%';
  updateSelection();
}
function updateSelection() {
  const scopeEl=$('hintScope');
  if(scopeEl){
    const prev=hintScopeSeeded?(scopeEl.value||'all'):hintPrefs.defaultScope;
    const opts=buildRegionOptions(puzzle,progress,selected);
    scopeEl.innerHTML='';
    for(const opt of opts){
      const o=document.createElement('option');
      o.value=opt.value;o.textContent=opt.label;
      scopeEl.appendChild(o);
    }
    scopeEl.value=opts.some(o=>o.value===prev)?prev:'all';
    if(puzzle&&opts.some(o=>o.value===hintPrefs.defaultScope))hintScopeSeeded=true;
    scopeEl.disabled=!puzzle||Boolean(lessonPractice);
  }
  const diagBtn=$('hintDiagnoseButton');
  if(diagBtn)diagBtn.hidden=!puzzle||Boolean(lessonPractice);
  const verify=$('hintFocusButton');
  verify.hidden=!!lessonPractice||!usesTypedHintEngine(puzzle)||
    !canSearchVariant(puzzle,progress?.visible,currentEntry?.id);
  $('hintCleanupRow').hidden=!!lessonPractice||!canPeerCleanup(puzzle,progress?.visible,currentEntry?.id);
  $('hintAutoProof').hidden=!!lessonPractice||!puzzle||
    (usesTypedHintEngine(puzzle)?verify.hidden:!progress.visible.every(Boolean));
  $('regionHelp').hidden=currentEntry?.id!=='boss-mtrhhm8g95';
  const layoutButton=$('bossLayout');
  const layoutType=verify.hidden?null:puzzle.hintConstraints.find(r=>['chaos','cave'].includes(r.type))?.type;
  layoutButton.hidden=!layoutType;
  layoutButton.textContent=layoutType==='cave'?'灯墙':'推宫';
  $('snakePreviewButton').hidden=verify.hidden||!puzzle.hintConstraints.some(r=>r.type==='snake');
  const hintTools=$('hintTools');
  if(hintTools)hintTools.hidden=layoutButton.hidden&&$('snakePreviewButton').hidden&&$('hintAutoProof').hidden;
  if(!verify.hidden){
    verify.disabled=selectedCells.length!==1||selected<0||
      puzzle.cells[selected].given!=null||progress.cells[selected].value!=null;
    verify.textContent=verify.disabled?'选择空格后可单独验证':'仅验证选中格 · 等级 5';
    verify.title=verify.disabled?'请先选择一个空格':'验证 R'+(Math.floor(selected/puzzle.cols)+1)+'C'+(selected%puzzle.cols+1)+' · 等级 5';
    verify.setAttribute('aria-label',verify.title);
  }
  const highlightLabel=highlightedNumber===null?'':' · 高亮 '+highlightedNumber;
  if(mode==='pen'){
    $('selectionLabel').textContent=(penErase?'擦线模式 · 单指擦除':'画线模式 · 单指描线')+highlightLabel;
    return;
  }
  if (!puzzle||selected<0) {
    $('selectionLabel').textContent=(selectionMode==='multiple'?'多选 · 选择格子':'选择一个格子')+highlightLabel;
    if(puzzle)updateSector();
    return;
  }
  const row=Math.floor(selected/puzzle.cols)+1,col=selected%puzzle.cols+1;
  const fogged=!isVisible(progress,selected);
  $('selectionLabel').textContent=(selectionMode==='multiple'?'多选 · ':'')+'R'+row+'C'+col+
    (selectedCells.length>1?' · 已选 '+selectedCells.length+' 格':
      fogged?' · 迷雾':puzzle.cells[selected].given!==null?' · 提示':'')+highlightLabel;
  updateSector();
}

function requestDraw() {
  if(drawQueued) return;
  drawQueued=true;
  requestAnimationFrame(()=>{drawQueued=false;draw();});
}
function resizeCanvas() {
  const bounds=frame.getBoundingClientRect();
  const width=frame.clientWidth,height=frame.clientHeight;
  if(puzzle && activeSource && width>0 && height>0 &&
      frameSize.width>0 && frameSize.height>0 &&
      (width!==frameSize.width || height!==frameSize.height)){
    const before=captureView(camera,frameSize.width,frameSize.height,selectedCells,showGridLines);
    const adjusted=restoreView(before,width,height,puzzle.cells.length);
    if(adjusted) camera=adjusted.camera;
    $('zoomLabel').textContent=Math.round(camera.scale*100)+'%';
    scheduleViewSave();
  }
  if(width>0 && height>0)frameSize={width,height};
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(1,Math.round(bounds.width*dpr)),h=Math.max(1,Math.round(bounds.height*dpr));
  if(board.width!==w||board.height!==h){board.width=w;board.height=h;}
  requestDraw();
}
function fit() {
  if(!puzzle) return;
  const w=frame.clientWidth,h=frame.clientHeight;
  camera.scale=Math.max(.08,Math.min(2.2,(w-48)/(puzzle.cols*CELL),(h-48)/(puzzle.rows*CELL)));
  camera.x=(w-puzzle.cols*CELL*camera.scale)/2;
  camera.y=(h-puzzle.rows*CELL*camera.scale)/2;
  updateControls();
  requestDraw();
  scheduleViewSave();
}
function setZoom(newScale,anchorX=frame.clientWidth/2,anchorY=frame.clientHeight/2) {
  const next=Math.max(.065,Math.min(5,newScale));
  const ratio=next/camera.scale;
  camera.x=anchorX-(anchorX-camera.x)*ratio;
  camera.y=anchorY-(anchorY-camera.y)*ratio;
  camera.scale=next;
  $('zoomLabel').textContent=Math.round(next*100)+'%';
  requestDraw();
  scheduleViewSave();
}
function applyStoredView(view){
  if(!puzzle)return false;
  const restored=restoreView(view,frame.clientWidth,frame.clientHeight,puzzle.cells.length);
  if(!restored)return false;
  camera=restored.camera;
  if(restored.gridLines!==null){
    showGridLines=restored.gridLines;
    updateGridButton();
  }
  setSelection(restored.selectedCells);
  $('zoomLabel').textContent=Math.round(camera.scale*100)+'%';
  requestDraw();
  return true;
}
function gridIndex(x,y) {
  if(!puzzle) return -1;
  const c=Math.floor(((x-camera.x)/camera.scale)/CELL);
  const r=Math.floor(((y-camera.y)/camera.scale)/CELL);
  return r>=0&&c>=0&&r<puzzle.rows&&c<puzzle.cols?r*puzzle.cols+c:-1;
}
function draw() {
  if(!puzzle||!progress||!ctx)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=board.width/dpr,h=board.height/dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#dfe9e6';ctx.fillRect(0,0,w,h);
  ctx.setTransform(dpr*camera.scale,0,0,dpr*camera.scale,dpr*camera.x,dpr*camera.y);
  // Keep the viewport's off-board margins: authored arrows and sum clues
  // can sit just outside the first row or column. Cell iteration is clamped
  // separately below, but artwork must not be culled at row/column zero.
  const clip={
    left:-camera.x/camera.scale,top:-camera.y/camera.scale,
    right:(w-camera.x)/camera.scale,bottom:(h-camera.y)/camera.scale
  };
  const c0=Math.max(0,Math.floor(clip.left/CELL)-1),c1=Math.min(puzzle.cols,Math.ceil(clip.right/CELL)+1);
  const r0=Math.max(0,Math.floor(clip.top/CELL)-1),r1=Math.min(puzzle.rows,Math.ceil(clip.bottom/CELL)+1);
  ctx.fillStyle='#fbfdfb';ctx.fillRect(0,0,puzzle.cols*CELL,puzzle.rows*CELL);
  drawPathMarks(ctx,puzzle.underlays);
  drawDecorations(ctx,puzzle.underlays,clip);
  drawPuzzleLines(ctx,puzzle.lines,clip,'underlay');
  for(let r=r0;r<r1;r++)for(let c=c0;c<c1;c++){
    const idx=r*puzzle.cols+c,entry=progress.cells[idx]||clearCell();
    const x=c*CELL,y=r*CELL;
    if(entry.color){ctx.fillStyle=entry.color;ctx.fillRect(x+1,y+1,CELL-2,CELL-2);}
    if(lessonPractice?.focus.includes(idx)){
      ctx.fillStyle='#90d5e754';
      ctx.fillRect(x+2,y+2,CELL-4,CELL-4);
    }
    if(lessonPractice?.goal.index===idx){
      ctx.fillStyle='#ffca7366';
      ctx.fillRect(x+1,y+1,CELL-2,CELL-2);
    }
    if(currentHint?.excluded?.includes(idx)&&isVisible(progress,idx)){
      ctx.save();
      ctx.strokeStyle='#52607077';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x+5,y+CELL-5);ctx.lineTo(x+CELL-5,y+5);ctx.stroke();
      ctx.restore();
    }
    if(currentHint?.sources.includes(idx)){
      ctx.fillStyle=currentHint.assumptionBased?'#ad85da66':'#4bcc9c55';
       ctx.fillRect(x+2,y+2,CELL-4,CELL-4);
    }
    if(currentHint?.affectedCells?.includes(idx)&&currentHint.target!==idx){
      ctx.fillStyle='#ffad5b66';
      ctx.fillRect(x+2,y+2,CELL-4,CELL-4);
    }
    if(currentHint?.target===idx){
      ctx.fillStyle=currentHint.conflict?'#fa666688':currentHint.assumptionBased?'#cba3ee88':'#ffad5b88';
       ctx.fillRect(x+2,y+2,CELL-4,CELL-4);
    }
    if(selectedCells.includes(idx)){ctx.fillStyle='#a0d5eb6d';ctx.fillRect(x,y,CELL,CELL);}
    // Highlight matching visible givens/entries beneath authored constraints.
    if(highlightedNumber!==null && isVisible(progress,idx) &&
       isHighlightedNumber(puzzle,progress,idx,highlightedNumber)){
      ctx.fillStyle='#ffc95e9c';ctx.fillRect(x+2,y+2,CELL-4,CELL-4);
    }
    if(showGridLines) {
      ctx.strokeStyle='#bec7c9';ctx.lineWidth=.65;ctx.strokeRect(x,y,CELL,CELL);
    }
  }
  // Each 6×6/9×9 adventure board has its own fine grid, perimeter and
  // 3×2 / 2×3 / 3×3 boxes; hiding the map-wide fine grid must not hide these.
  // Draw under fog, without mistaking authored castle walls for Sudoku boxes.
  drawEmbeddedSudokuGrids(ctx,puzzle.sectors,clip);
  // Explicit imported regions keep their original grid-toggle behavior.
  if(showGridLines && regionMap.some(v=>v>=0)){
    ctx.strokeStyle='#3d566b';ctx.lineWidth=2.6;
    ctx.beginPath();
    for(let r=r0;r<r1;r++)for(let c=c0;c<c1;c++){
      const idx=r*puzzle.cols+c,id=regionMap[idx];
      if(id<0)continue;
      const x=c*CELL,y=r*CELL;
      if(r===0||regionMap[idx-puzzle.cols]!==id){ctx.moveTo(x,y);ctx.lineTo(x+CELL,y);}
      if(c===0||regionMap[idx-1]!==id){ctx.moveTo(x,y);ctx.lineTo(x,y+CELL);}
      if(r===puzzle.rows-1||regionMap[idx+puzzle.cols]!==id){ctx.moveTo(x,y+CELL);ctx.lineTo(x+CELL,y+CELL);}
      if(c===puzzle.cols-1||regionMap[idx+1]!==id){ctx.moveTo(x+CELL,y);ctx.lineTo(x+CELL,y+CELL);}
    }
    ctx.stroke();
  }
  drawPuzzleLines(ctx,puzzle.lines,clip);
  drawArrows(ctx,puzzle,clip);
  drawCages(ctx,puzzle,clip);
  // Circle-arrow rings and other authored overlays sit above the board's
  // decoration/constraints, but below the player's large and pencil digits.
  // Keeping this layer before the values prevents opaque overlay shapes from
  // obscuring givens, corner notes, or center notes.
  drawPathMarks(ctx,puzzle.overlays);
  drawDecorations(ctx,puzzle.overlays,clip);
  drawPuzzleLines(ctx,puzzle.lines,clip,'overlay');
  // Source-authored cell-grids paths are the canonical adventure walls.
  // Do not add speculative rectangles around story metadata when they exist.
  const authoredBorders=(puzzle.lines||[]).some(line=>line?.target==='cell-grids');
  if(!authoredBorders)drawSectorBorders(ctx,puzzle.sectors,clip);
  drawFog(ctx,puzzle,progress,clip);
  // Keep deliberate scene outlines visible through the fog without exposing
  // hidden clues. They are independent of the optional fine grid lines.
  if(authoredBorders)drawPuzzleLines(ctx,puzzle.lines,clip,'grid');
  // Fogged player entries can be highlighted, but fogged original givens
  // must not be revealed: isHighlightedNumber uses cellInk's fog filtering.
  if(highlightedNumber!==null){
    for(let r=r0;r<r1;r++)for(let c=c0;c<c1;c++){
      const idx=r*puzzle.cols+c;
      if(!isVisible(progress,idx) &&
         isHighlightedNumber(puzzle,progress,idx,highlightedNumber)){
        ctx.fillStyle='#ffc95e9c';
        ctx.fillRect(c*CELL+2,r*CELL+2,CELL-4,CELL-4);
      }
    }
  }
  // Solver-drawn lines, circles and crosses belong beneath *all* cell ink.
  // Keep these marks visible through fog, without allowing them to obscure
  // original givens, player values or corner/center pencil marks.
  if(currentHint?.starGroups){
    ctx.save();
    currentHint.starGroups.forEach((group,k)=>{
      ctx.fillStyle=k===0?'#0086d438':'#f5810040';
      ctx.strokeStyle=k===0?'#0066a4':'#bb5600';
      ctx.lineWidth=3;
      for(const i of group){
        ctx.beginPath();
        ctx.arc((i%9+.5)*CELL,(Math.floor(i/9)+.5)*CELL,CELL*.39,0,2*Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    });
    ctx.restore();
  }
  if(currentHint?.galaxies?.length){
    ctx.save();
    currentHint.galaxies.forEach((group,k)=>{
      ctx.fillStyle=['#0086d431','#f581003d','#a040cb2e','#38964d36','#cb334734','#6971c639'][k];
      ctx.strokeStyle=['#0066a4','#bb5600','#8934a8','#287332','#b32c47','#494eb0'][k];
      ctx.lineWidth=3;
      ctx.beginPath();
      for(const i of group){
        const x=i%9*CELL,y=Math.floor(i/9)*CELL;
        ctx.fillRect(x,y,CELL,CELL);
        const edge=(a,b,c,d)=>{ctx.moveTo(x+a*CELL,y+b*CELL);ctx.lineTo(x+c*CELL,y+d*CELL);};
        if(!group.includes(i-9))edge(0,0,1,0);
        if(i%9===8||!group.includes(i+1))edge(1,0,1,1);
        if(!group.includes(i+9))edge(1,1,0,1);
        if(i%9===0||!group.includes(i-1))edge(0,1,0,0);
      }
      ctx.stroke();
    });
    ctx.restore();
  }
  if(currentHint?.traces){
    ctx.save();
    ctx.lineCap='round';
    ctx.lineJoin='round';
    currentHint.traces.forEach((line,k)=>{
      ctx.beginPath();
      for(const [j,i] of line.entries()){
        const x=(i%puzzle.cols+.5)*CELL,y=(Math.floor(i/puzzle.cols)+.5)*CELL;
        if(!j)ctx.moveTo(x,y);
        else ctx.lineTo(x,y);
      }
      ctx.strokeStyle='#ffffffdf';ctx.lineWidth=7;ctx.stroke();
      ctx.strokeStyle=k%2?'#a43a73':'#007576';ctx.lineWidth=4;ctx.stroke();
    });
    ctx.restore();
  }
  if(currentHint?.trialRegion){
    ctx.save();
    ctx.strokeStyle='#945dc4';ctx.setLineDash([5,3]);ctx.lineWidth=2.5;
    for(const i of currentHint.trialRegion)
      ctx.strokeRect(i%puzzle.cols*CELL+5,Math.floor(i/puzzle.cols)*CELL+5,CELL-10,CELL-10);
    ctx.restore();
  }
  if(currentHint?.region)drawRegionPreview(ctx,currentHint.region,CELL);
  else if(bossLayout)drawBossLayout(ctx,bossLayout,CELL);
  drawPenLines(ctx,penLines,CELL,clip);
  drawPenMarks(ctx,penMarks,CELL,clip);
  const boardProof=currentHint?.proof||lessonPractice?.visualProof;
  if(boardProof)drawProofLinks(ctx,boardProof,puzzle.cols,
    CELL,showHintProofLines,index=>isVisible(progress,index));
  for(let r=r0;r<r1;r++)for(let c=c0;c<c1;c++){
    const idx=r*puzzle.cols+c;
    drawCellInk(idx,c*CELL,r*CELL,!isVisible(progress,idx));
  }
  if(boardProof)drawProofNodes(ctx,boardProof,puzzle.cols,
    CELL,index=>isVisible(progress,index));
  if(currentHint && currentHint.target>=0){
    ctx.save();
    for(const source of currentHint.sources){
      const x=(source%puzzle.cols)*CELL,y=Math.floor(source/puzzle.cols)*CELL;
      ctx.strokeStyle=currentHint.trialRegion&&currentHint.conflict?'#c32929':currentHint.assumptionBased?'#8c6cb6':'#169a74';
       ctx.lineWidth=2.5;
       if(currentHint.assumptionBased)ctx.setLineDash([4,3]);
      ctx.strokeRect(x+2,y+2,CELL-4,CELL-4);
    }
    for(const other of currentHint.affectedCells||[]){
      if(other===currentHint.target||other<0||other>=puzzle.rows*puzzle.cols)
        continue;
      const x=(other%puzzle.cols)*CELL,y=Math.floor(other/puzzle.cols)*CELL;
      ctx.setLineDash([3,3]);ctx.strokeStyle='#ea8433';ctx.lineWidth=2;
      ctx.strokeRect(x+3,y+3,CELL-6,CELL-6);
    }
    const index=currentHint.target;
    const x=(index%puzzle.cols)*CELL,y=Math.floor(index/puzzle.cols)*CELL;
    ctx.setLineDash(currentHint.assumptionBased?[4,3]:[]);
     ctx.strokeStyle=currentHint.conflict?'#c32929':currentHint.assumptionBased?'#945dc4':'#ea8433';
     ctx.lineWidth=3.5;
    ctx.strokeRect(x+2,y+2,CELL-4,CELL-4);
    if(!currentHint.concealed){
      const mark=currentHint.placement?'✓':
        '−'+currentHint.removed.join(',');
      ctx.font='bold 10px sans-serif';
      ctx.textAlign='right';ctx.textBaseline='bottom';
      const chipWidth=Math.min(CELL-6,ctx.measureText(mark).width+6);
      ctx.fillStyle='#fff6eb';ctx.fillRect(x+CELL-chipWidth-3,y+CELL-16,chipWidth,14);
      ctx.fillStyle='#c3422c';ctx.fillText(mark,x+CELL-5,y+CELL-4,CELL-8);
    }
    ctx.restore();
  }
  for(const index of selectedCells){
    const x=(index%puzzle.cols)*CELL,y=Math.floor(index/puzzle.cols)*CELL;
    // Highlight covered cells without exposing their contents.
    ctx.strokeStyle=isVisible(progress,index)?'#137fbc':'#ffcf73';
    ctx.lineWidth=index===selected?3.5:2.4;
    ctx.strokeRect(x+1,y+1,CELL-2,CELL-2);
  }
  if(showGridLines){
    ctx.strokeStyle='#263c51';ctx.lineWidth=3;
    ctx.strokeRect(0,0,puzzle.cols*CELL,puzzle.rows*CELL);
  }
}

function showCompletionIfNew(){
  if(lessonPractice)return;
  const solved=Boolean(progress?.solved);
  if(solved&&!lastCompletion){
    markBossCleared(puzzle,progress,localStorage);
    const completion=puzzleIdFromUrl(currentEntry?.url)===thirdAdventure.id
      ?translateAdventureText(progress.completion,mainDictionary):progress.completion;
    displayBilingual($('completionText'),completion||'已完成当前谜题。',
      localeZh[currentEntry?.id]?.msgcorrectOriginal);
    $('completionBack').hidden=!returnDestination(currentEntry,catalog,navigationStack);
    if(!$('completionDialog').open)$('completionDialog').showModal();
  }
  lastCompletion=solved;
}
function applyChange(change) {
  clearHint();
  const changed=Array.isArray(change.changes)?change.changes:[{index:change.index,cell:change.cell}];
  for(const entry of changed)progress.cells[entry.index]=entry.cell;
  progress.canUndo=change.canUndo;progress.canRedo=change.canRedo;
  if(Array.isArray(change.visible))progress.visible=change.visible;
  applyBossReveals(puzzle,progress,localStorage);
  progress.solved=Boolean(change.solved);
  progress.completion=change.completion??null;
  refreshConflicts();
}
async function edit(action,symbol='') {
  clearNumberHighlight();
  if(pending||!puzzle)return;
  // Boss reward digits still require completing the linked puzzle, but
  // ordinary pencil marks/colours/erasure are never locked by the boss or
  // fog. A concealed authored clue behaves like an empty editable cell.
  if(action==='value'&&selectedCells.some(index=>bossGateAt(puzzle,index) &&
      !isVisible(progress,index))){
    toast('该首领入口尚未探索');return;
  }
  if(action==='value'&&selectedCells.some(index=>lockedBossGate(puzzle,index,localStorage))){
    toast('请先完成关联首领谜题，取得通关数字');return;
  }
  const indices=editableCellIndices(puzzle,progress,selectedCells,action);
  if(!indices.length){
    if(!selectedCells.length)toast('请先选择格子');
    return;
  }
  pending=true;
  try {
    const before=indices.map(index=>JSON.stringify(progress.cells[index]));
    const practiceBefore=lessonPractice?progress.cells.map(cell=>({
      value:cell.value,center:[...(cell.center||[])]
    })):null;
    const change=indices.length===1
      ?await call('update_cell',{index:indices[0],mode:action,symbol})
      :await call('update_cells',{indices,mode:action,symbol});
    applyChange(change);
    if(indices.some((index,i)=>JSON.stringify(progress.cells[index])!==before[i])){
      const pureNoteEdit=action==='center'||action==='corner';
      const priorProven=pureNoteEdit?currentDomains(undoStack,progress.visible):{};
      undoStack.push(pureNoteEdit&&Object.keys(priorProven).length
        ?{kind:'cell',domains:priorProven,visibility:progress.visible.join(',')}
        :{kind:'cell'});
      redoStack=[];
    }
    if(lessonPractice&&!lessonPractice.completed &&
       checkLessonMove(lessonPractice,practiceBefore,progress.cells,
                       action,symbol,indices)){
      lessonPractice.completed=true;
      $('lessonPracticeStatus').textContent='✓ 推理正确！'+lessonPractice.explanation;
      $('lessonPracticeStatus').classList.add('complete');
      // A prerequisite review is not a proof of the selected advanced method.
      if(lessonPractice.practiceKind==='targeted')
        lessonPage.markPracticed(lessonPractice.id);
    }
    updateControls();scheduleSave();requestDraw();
    showCompletionIfNew();
  } catch(error){notify(error);}
  finally{pending=false;}
}
// Quick pencil actions always work across the visible board. An existing
// center list represents the player's own deductions and is not overwritten.
async function quickNotes(kind) {
  clearNumberHighlight();
  if(pending||!puzzle||!progress||lessonPractice)return;
  const updates=kind==='fill'
    ?buildCenterCandidateUpdates(puzzle,progress,conflictHouses)
    :buildClearRedPlusUpdates(puzzle,progress,conflicts,
      index=>!lockedBossGate(puzzle,index,localStorage));
  if(!updates.length){
    toast(kind==='fill'?'没有需要自动填写的空白中心候选数':'没有红色候选数或可转换为大数字的单候选格');
    return;
  }
  pending=true;
  try{
    const change=await call('update_notes',{updates});
    applyChange(change);
    if(change.changes?.length){
      const placedAny=updates.some(u=>u.value!=null);
      const priorProven=!placedAny?currentDomains(undoStack,progress.visible):{};
      undoStack.push(!placedAny&&Object.keys(priorProven).length
        ?{kind:'cell',domains:priorProven,visibility:progress.visible.join(',')}
        :{kind:'cell'});
      redoStack=[];
    }
    updateControls();scheduleSave();requestDraw();
    const filled=updates.filter(update=>update.value!=null).length;
    toast(kind==='fill'
      ?'已为 '+change.changes.length+' 格填写中心候选数（仅按已知不重复规则排除）'
      :'清红完成：更新 '+change.changes.length+' 格，自动填入 '+filled+' 格单候选');
    showCompletionIfNew();
  }catch(error){notify(error);}
  finally{pending=false;}
}
async function history(direction) {
  clearNumberHighlight();
  clearHint();
  if(pending||!puzzle)return;
  const from=direction==='undo'?undoStack:redoStack;
  const to=direction==='undo'?redoStack:undoStack;
  const record=from.at(-1);
  if(!record)return;
  pending=true;
  try {
    if(record.kind==='pen'){
      penLines=direction==='undo'?record.before:record.after;
      penMarks=direction==='undo'?record.beforeMarks:record.afterMarks;
      refreshConflicts();
    }else{
      const change=await call(direction);
      applyChange(change);
      if(selectedCells.length<=1&&canSelectCell(puzzle,change.index))
        setSelection([change.index]);
    }
    from.pop();to.push(record);
    updateControls();
    requestDraw();
    scheduleSave();
    showCompletionIfNew();
  } catch(error){notify(error);}
  finally{pending=false;}
}
function setSelection(indices) {
  const valid=[...new Set(indices.filter(index=>canSelectCell(puzzle,index)))];
  if(valid.length===selectedCells.length&&valid.every((id,i)=>id===selectedCells[i]))return;
  const next=valid.at(-1)??-1;
  if(next!==selected)sectorCursor=0;
  selectedCells=valid;selected=next;
  updateSelection();requestDraw();
  scheduleViewSave();
  board.focus({preventScroll:true});
}
// Number focus is a temporary clue-finding aid, not a persistent mark.
function clearNumberHighlight(resetTap=true) {
  if(resetTap)lastBoardTap=null;
  if(highlightedNumber===null)return;
  highlightedNumber=null;
  updateSelection();
  requestDraw();
}
function select(index) {setSelection(index<0?[]:[index]);}
function extendSelection(indices) {
  const set=new Set(selectedCells),next=[...selectedCells];
  for(const index of indices){
    if(canSelectCell(puzzle,index)&&!set.has(index)){
      next.push(index);set.add(index);
    }
  }
  if(next.length!==selectedCells.length)setSelection(next);
}
function locationInFrame(event) {
  const b=frame.getBoundingClientRect();
  return {x:event.clientX-b.left,y:event.clientY-b.top};
}
function pointerDistance(a,b) {return Math.hypot(a.x-b.x,a.y-b.y);}
function pointerCenter(a,b) {return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};}
// A short motion is a tap, not a stroke. Do not create tiny accidental lines
// when a finger wobbles over a grid boundary while tapping an O or X.
function movePenGesture(g,p) {
  const threshold=Math.max(5,Math.min(12,CELL*camera.scale*.16));
  if(!g.dragged && pointerDistance(g.start,p)<threshold){
    g.last=p;
    return;
  }
  const from=g.dragged?g.last:g.start;
  g.dragged=true;
  let last=g.node;
  for(const next of tracePenNodes(from,p,camera,CELL,puzzle,g.grid)){
    if(last&&next)applyPenStep(g.stroke,last,next);
    last=next;
  }
  g.node=last;g.last=p;
  penLines=penStrokeLines(g.stroke);
  requestDraw();
}
function finishPenGesture(g,p,cancelled) {
  if(cancelled){
    penLines=g.stroke.before;
    penMarks=g.beforeMarks;
    requestDraw();
    return;
  }
  if(!g.samples.length || pointerDistance(g.samples.at(-1),p)>0)
    g.samples.push(p);
  movePenGesture(g,p);
  if(g.dragged){
    const diagonal=straightDiagonalPenNodes(
      g.start,p,g.samples,camera,CELL,puzzle,g.grid);
    if(diagonal){
      // Replace a spurious right-angle detour with a true diagonal, including
      // gestures that only received down/up events from Android's WebView.
      const stroke=createPenStroke(g.stroke.before,g.stroke.color,g.erasing);
      for(let i=1;i<diagonal.length;i++)
        applyPenStep(stroke,diagonal[i-1],diagonal[i]);
      g.stroke=stroke;
    }
    penLines=penStrokeLines(g.stroke);
  }else{
    const at=penMarkAt(p,camera,CELL,puzzle);
    penMarks=tapPenMark(g.beforeMarks,at,g.stroke.color,g.erasing);
  }
  if(JSON.stringify(penLines)!==JSON.stringify(g.stroke.before) ||
     penMarks!==g.beforeMarks){
    if(currentChaos()){clearHint();refreshConflicts();}
    undoStack.push({kind:'pen',before:g.stroke.before,after:penLines,
      beforeMarks:g.beforeMarks,afterMarks:penMarks});
    redoStack=[];
    updateControls();scheduleSave();
  }
  requestDraw();
}
board.addEventListener('contextmenu',event=>event.preventDefault());
// Other controls (keypad, toolbar, dialogs) dismiss number highlighting.
document.addEventListener('pointerdown',event=>{
  if(event.target!==board)clearNumberHighlight();
},true);
board.addEventListener('pointerdown',event=>{
  if(!puzzle)return;
  const highlightBeforeTap=highlightedNumber;
  // A tap, drag, or pinch dismisses the highlight immediately. Retain
  // the previous tap so the second click can still activate a new number.
  clearNumberHighlight(false);
  event.preventDefault();board.setPointerCapture(event.pointerId);
  const p=locationInFrame(event);pointers.set(event.pointerId,p);
  if(pointers.size===1){
    const panMouse=event.pointerType==='mouse' &&
      (event.button===1||event.button===2||event.shiftKey||event.altKey);
    if(panMouse||mode==='pen'||selectionMode==='multiple')lastBoardTap=null;
    if(!panMouse&&mode==='pen'){
      gesture={kind:'pen',start:p,last:p,samples:[p],dragged:false,
        node:penNodeAt(p,camera,CELL,puzzle,penGrid),grid:penGrid,
        beforeMarks:penMarks,erasing:penErase,
        stroke:createPenStroke(penLines,penColor,penErase)};
    }else{
      const oldSelection=[...selectedCells];
      const startIndex=gridIndex(p.x,p.y);
      gesture={kind:panMouse?'mouse-pan':'select',start:p,last:p,moved:false,
        tapMoved:false,dragStarted:false,startIndex,oldSelection,highlightBeforeTap,
        selectionMode};
      if(!panMouse&&selectionMode==='single')select(startIndex);
    }
  }else if(pointers.size===2){
    lastBoardTap=null;
    if(gesture?.kind==='pen'){
      penLines=gesture.stroke.before;
      penMarks=gesture.beforeMarks;
      requestDraw();
    }
    if(gesture?.kind==='select')setSelection(gesture.oldSelection);
    const [a,b]=[...pointers.values()];
    gesture={kind:'transform',lastCenter:pointerCenter(a,b),lastDistance:pointerDistance(a,b)};
  }else {lastBoardTap=null;gesture={kind:'ignore'};}
});
board.addEventListener('pointermove',event=>{
  if(!pointers.has(event.pointerId)||!gesture)return;
  const p=locationInFrame(event),previous=pointers.get(event.pointerId);
  pointers.set(event.pointerId,p);
  if(pointers.size===2&&gesture.kind==='transform'){
    const [a,b]=[...pointers.values()];
    const center=pointerCenter(a,b),distance=pointerDistance(a,b);
    camera.x+=center.x-gesture.lastCenter.x;
    camera.y+=center.y-gesture.lastCenter.y;
    if(gesture.lastDistance>0&&distance>0)
      setZoom(camera.scale*distance/gesture.lastDistance,center.x,center.y);
    else requestDraw();
    gesture.lastCenter=center;gesture.lastDistance=distance;
    scheduleViewSave();
  }else if(pointers.size===1&&gesture.kind==='mouse-pan'){
    camera.x+=p.x-previous.x;camera.y+=p.y-previous.y;
    gesture.last=p;requestDraw();scheduleViewSave();
  }else if(pointers.size===1&&gesture.kind==='select'){
    if(pointerDistance(p,gesture.last)>0.5)gesture.moved=true;
    if(pointerDistance(p,gesture.start)>TAP_MOVE_TOLERANCE)gesture.tapMoved=true;
    if(gesture.selectionMode==='multiple'){
      if(gesture.tapMoved){
        const from=gesture.dragStarted?gesture.last:gesture.start;
        setSelection(dragSelection('multiple',selectedCells,gesture.startIndex,
          dragCellIndices(from,p,camera,puzzle)));
        gesture.dragStarted=true;
      }
    }else extendSelection(dragCellIndices(previous,p,camera,puzzle));
    gesture.last=p;
  }else if(pointers.size===1&&gesture.kind==='pen'){
    if(gesture.samples.length<4000)gesture.samples.push(p);
    movePenGesture(gesture,p);
  }
});
function endPointer(event){
  if(!pointers.has(event.pointerId))return;
  if(pointers.size===1&&gesture?.kind==='pen')
    finishPenGesture(gesture,locationInFrame(event),event.type==='pointercancel');
  if(pointers.size===1&&gesture?.kind==='select'){
    const p=locationInFrame(event),index=gridIndex(p.x,p.y);
    if(event.type==='pointercancel'){
      setSelection(gesture.oldSelection);
      lastBoardTap=null;
    }else if(gesture.selectionMode==='multiple'){
      if(gesture.tapMoved){
        const from=gesture.dragStarted?gesture.last:gesture.start;
        setSelection(dragSelection('multiple',selectedCells,gesture.startIndex,
          dragCellIndices(from,p,camera,puzzle)));
      }else if(index>=0 && index===gesture.startIndex){
        setSelection(tapSelection('multiple',gesture.oldSelection,index));
      }
      lastBoardTap=null;
    }else if(event.type==='pointerup' && !gesture.tapMoved &&
       pointerDistance(p,gesture.start)<=TAP_MOVE_TOLERANCE &&
       index>=0 && index===gesture.startIndex &&
       selectedCells.length===1 && selected===index){
      const tap={index,x:p.x,y:p.y,time:event.timeStamp,
        pointerType:event.pointerType,value:cellLargeValue(puzzle,progress,index)};
      const result=advanceNumberHighlight(lastBoardTap,tap,gesture.highlightBeforeTap);
      lastBoardTap=result.previousTap;
      if(result.selectedNumber!==highlightedNumber){
        highlightedNumber=result.selectedNumber;
        updateSelection();requestDraw();
      }
    }else lastBoardTap=null;
  }else lastBoardTap=null;
  pointers.delete(event.pointerId);
  if(pointers.size===1)gesture={kind:'ignore'};
  else if(pointers.size===0)gesture=null;
  scheduleViewSave();
}
board.addEventListener('pointerup',endPointer);
board.addEventListener('pointercancel',endPointer);
board.addEventListener('wheel',event=>{
  clearNumberHighlight();
  event.preventDefault();
  const p=locationInFrame(event);setZoom(camera.scale*Math.exp(-event.deltaY*.0015),p.x,p.y);
},{passive:false});

// The native Rust/Tauri engine owns a single active game. Preserve the
// entire existing puzzle state before temporarily loading a lesson board;
// the lesson never touches the user's cached puzzle or resume pointer.
function snapshotForLesson(){
  if(!puzzle)return null;
  if(!activeRawInput)throw Error('当前谜题还没有可恢复的原始数据');
  return {
    input:activeRawInput,puzzle,source:activeSource,entry:currentEntry,
    cells:progress.cells.map(cloneCell),penLines:[...penLines],
    penMarks:[...penMarks],camera:{...camera},
    selectedCells:[...selectedCells],gridLines:showGridLines,
    stack:navigationStack.map(item=>({...item})),
    dictionary:mainDictionary,mode,alphabet,letterPage,
    resumeRecord,lastCompletion
  };
}
function practiceBanner(active){
  clearHint();
  $('lessonPracticeBar').hidden=!active;
  $('checkButton').disabled=Boolean(active);
  $('backButton').hidden=Boolean(active)||$('backButton').hidden;
  if(!active){
    $('lessonPracticeStatus').classList.remove('complete');
    $('lessonProofDetails').hidden=true;
    return;
  }
  $('lessonPracticeName').textContent='第 '+active.id+' 课 · '+active.goalLabel;
  $('lessonPracticeStatus').textContent=active.task;
  $('lessonPracticeStatus').classList.remove('complete');
  $('lessonPracticeHint').textContent='查看思路';
  const details=$('lessonProofDetails');
  details.hidden=!active.visualProof;
  details.open=false;
  $('lessonProofLinks').replaceChildren();
  if(active.visualProof)for(const description of describeProofLinks(active.visualProof,active.n)){
    const item=document.createElement('li');
    item.textContent=description;
    $('lessonProofLinks').append(item);
  }
}
async function beginLessonPractice(id,{size=9,returnToGame=false}={}){
  if(pending||lessonPractice)throw Error('当前正在载入另一道谜题');
  const nativeMethod=nativeChainMethod(id);
  let practice;
  if(nativeMethod){
    if(![4,6,9].includes(size))throw Error('仅支持 4×4、6×6、9×9 专项训练');
    // This is the SAME Rust creator used by the ordinary puzzle generator.
    // A missing exact technique certificate is an error, not a fake lesson.
    const seed=Math.floor(Math.random()*0xffffffff);
    const request={id:'sudokupadx-chain-lesson-'+id+'-'+size+'-'+seed,
      size,tier:4,variants:[],focus:nativeMethod,
      density:'light',seed,attempts:80,practice:true};
    const result=await startGeneration(request).promise;
    practice=createNativeChainPractice(result,id,nativeMethod);
  }else{
    practice=createLessonPractice(id,{randomize:true,allowReview:true});
  }
  if(puzzle)save();
  const previous=snapshotForLesson();
  lessonPractice={...practice,previous,completed:false,returnToGame};
  activeSource=null;activeRawInput=practice.input;
  currentEntry=null;navigationStack=[];mainDictionary={};
  $('lessonScreen').hidden=true;
  showGame();
  pending=true;
  try{
    const result=await call('open_puzzle',{input:practice.input,localization:null});
    await openResult(result);
    progress=await call('restore_progress',{cells:practice.seed});
    conflictHouses=buildConflictHouses(puzzle);
    refreshConflicts();
    mode=practice.goal.kind==='fill'?'value':'center';
    alphabet=false;
    letterPage=0;
    lastCompletion=false;
    updateControls();
    setSelection([practice.goal.index]);
    practiceBanner(lessonPractice);
    updateBack();
    requestDraw();
  }catch(error){
    try{await restoreOriginalAfterLesson();}catch(restoreError){
      notify('原谜题恢复失败：'+String(restoreError));
    }
    if(returnToGame&&puzzle)showGame();
    else{$('lessonScreen').hidden=false;$('gameScreen').hidden=true;}
    throw error;
  }finally{pending=false;}
}
async function restoreOriginalAfterLesson(){
  const former=lessonPractice?.previous??null;
  if(former){
    // Reopen the exact original raw puzzle in the same Rust/WASM engine,
    // then reinstate its saved cells and UI view. Undo/redo stacks
    // deliberately reset: the engine history belongs to the old session.
    await call('open_puzzle',{input:former.input,
      localization:former.entry?.id?localeZh[former.entry.id]||null:null});
    puzzle=former.puzzle;
    progress=await call('restore_progress',{cells:former.cells});
    currentEntry=former.entry;activeSource=former.source;
    activeRawInput=former.input;
    navigationStack=former.stack;
    mainDictionary=former.dictionary;
    penLines=former.penLines;penMarks=former.penMarks;
    camera={...former.camera};
    selectedCells=[...former.selectedCells];
    selected=selectedCells.at(-1)??-1;
    showGridLines=former.gridLines;
    mode=former.mode;alphabet=former.alphabet;letterPage=former.letterPage;
    resumeRecord=former.resumeRecord;lastCompletion=former.lastCompletion;
    undoStack=[];redoStack=[];
    buildRegions();
    updateInfo();
    conflictHouses=buildConflictHouses(puzzle);
  }else{
    puzzle=null;progress=null;
    currentEntry=null;activeSource=null;activeRawInput=null;
    navigationStack=[];mainDictionary={};
    penLines=[];penMarks=[];selected=-1;selectedCells=[];
    undoStack=[];redoStack=[];lastCompletion=false;
  }
  lessonPractice=null;
  practiceBanner(null);
  if(puzzle){
    refreshConflicts();
    updateBack();updateGridButton();updateControls();requestDraw();
    save();
  }
  updateHomeCard();
}
async function endLessonPractice(){
  if(!lessonPractice||pending)return;
  const backToGame=Boolean(lessonPractice.returnToGame);
  pending=true;
  try{
    await restoreOriginalAfterLesson();
    if(backToGame&&puzzle)showGame();
    else lessonPage.returnFromPractice();
  }finally{pending=false;}
}
async function resetLessonPractice(){
  if(!lessonPractice||pending)return;
  pending=true;
  try{
    progress=await call('restore_progress',{cells:lessonPractice.seed});
    undoStack=[];redoStack=[];
    lessonPractice.completed=false;
    practiceBanner(lessonPractice);
    refreshConflicts();updateControls();
    setSelection([lessonPractice.goal.index]);
    requestDraw();
  }finally{pending=false;}
}
// Lessons are a separate page; opening them never unloads the puzzle or
// resets the camera/progress. The rules shortcut saves before hiding play.
const lessonPage=setupLessonPage({
  showHome,showGame,
  launchPractice:(lesson,options)=>beginLessonPractice(lesson.id,options)
});
$('lessonButton').addEventListener('click',()=>lessonPage.open());
$('lessonPracticeReturn').addEventListener('click',()=>endLessonPractice().catch(notify));
$('lessonPracticeReset').addEventListener('click',()=>resetLessonPractice().catch(notify));
$('lessonPracticeHint').addEventListener('click',()=>{
  if(!lessonPractice)return;
  const shown=$('lessonPracticeHint').textContent==='收起思路';
  $('lessonPracticeHint').textContent=shown?'查看思路':'收起思路';
  $('lessonPracticeStatus').textContent=shown?lessonPractice.task:
    '思路：'+lessonPractice.explanation;
});
$('lessonFromRulesButton').addEventListener('click',()=>{
  if($('rulesDialog').open)$('rulesDialog').close();
  if(lessonPractice){endLessonPractice().catch(notify);return;}
  save();
  lessonPage.open();
});
$('homeButton').addEventListener('click',()=>{
  if(lessonPractice)endLessonPractice().catch(notify);
  else showHome();
});
$('continueButton').addEventListener('click',async()=>{
  if(puzzle){showGame();return;}
  const record=resumeRecord;
  if(!record)return;
  $('continueButton').disabled=true;
  try{
    if(record.source.type==='bundled'){
      if(!catalog.some(entry=>entry.id===record.source.id))throw Error('内置谜题已不存在');
      await openBundled(record.source.id,false,{view:record.view});
    }else{
      const input=await readResumePuzzle(record.source.key);
      if(!input)throw Error('本机已缓存的谜题资源不存在');
      if(record.source.type==='online')
        await openIndexedPuzzle(record.source.entry,input,true,record.view,true);
      else await openInput(input,record.view,true);
    }
    navigationStack=record.stack.filter(item=>item.source||catalog.some(entry=>entry.id===item.id));
    resumeRecord=null;
    updateBack();save();updateHomeCard();
  }catch(error){
    showHome();
    notify('恢复上次谜题失败：'+String(error?.message||error));
    resumeRecord=null;
    try{localStorage.removeItem(RESUME_KEY);}catch{}
    updateHomeCard();
  }finally{$('continueButton').disabled=false;}
});
$('selectionModeButton').addEventListener('click',()=>{
  selectionMode=switchSelectionMode(selectionMode);
  setSelection(selectionAfterModeChange(selectionMode,selectedCells));
  clearNumberHighlight();
  try{localStorage.setItem(SELECTION_MODE_KEY,selectionMode);}catch{}
  updateControls();
});
$('fitButton').addEventListener('click',()=>{fit();save();});
$('gridButton').addEventListener('click',()=>{
  showGridLines=!showGridLines;
  updateGridButton();
  requestDraw();
  save();
});
$('zoomIn').addEventListener('click',()=>{setZoom(camera.scale*1.25);save();});
$('zoomOut').addEventListener('click',()=>{setZoom(camera.scale/1.25);save();});
$('alphabetButton').addEventListener('click',()=>{alphabet=!alphabet;letterPage=0;updateControls();});
$('letterPage').addEventListener('click',()=>{letterPage=(letterPage+1)%3;updateControls();});
$('modeBar').addEventListener('click',event=>{
  const button=event.target.closest('button[data-mode]');
  if(button){mode=button.dataset.mode;lastBoardTap=null;updateControls();}
});
$('penTools').addEventListener('click',event=>{
  const swatch=event.target.closest('button[data-pen-color]');
  const grid=event.target.closest('button[data-pen-grid]');
  if(swatch){penColor=swatch.dataset.penColor;penErase=false;updateControls();}
  if(grid){penGrid=grid.dataset.penGrid;updateControls();}
});
$('keypad').addEventListener('click',event=>{
  const button=event.target.closest('button[data-symbol]');
  if(button&&!button.disabled)edit(mode,button.dataset.symbol);
});
$('palette').addEventListener('click',event=>{
  const button=event.target.closest('button[data-color]');
  if(button)edit('color',button.dataset.color);
});
$('eraseButton').addEventListener('click',()=>{
  if(mode==='pen'){penErase=!penErase;updateControls();}
  else edit('erase');
});
$('autoCenterButton').addEventListener('click',()=>quickNotes('fill'));
$('clearRedNotesButton').addEventListener('click',()=>quickNotes('clear'));
$('undoButton').addEventListener('click',()=>history('undo'));
$('redoButton').addEventListener('click',()=>history('redo'));
$('hintGuide').addEventListener('click',event=>{
  const button=event.target.closest('button[data-stage]');
  if(button)revealHint(Number(button.dataset.stage));
});
function showDiagnosisIssue(index){
  if(!diagnosisState||!diagnosisState.issues.length)return;
  const total=diagnosisState.issues.length;
  const idx=((index%total)+total)%total;
  diagnosisState.index=idx;
  const item=diagnosisState.issues[idx];
  currentHint={target:item.cell,sources:item.sources,conflict:true,concealed:true};
  $('hintTitle').textContent=item.title;
  $('hintDescription').textContent=item.description;
  $('hintCandidates').textContent='第 '+(idx+1)+'/'+total+' 处 · '+diagnosisState.summary;
  $('hintSupportNote').textContent='诊断仅核对当前可见数字、题面变体规则和已验证推导，不会泄露答案。';
  const nextBtn=$('hintDiagnoseNext');
  if(nextBtn){
    nextBtn.hidden=total<=1;
    nextBtn.textContent='下一处（'+(idx+1)+'/'+total+'）';
  }
  focusHintTarget(item.cell);
  requestDraw();
}
async function runCoachDiagnosis(){
  if(!puzzle||!progress)return;
  clearHint();
  const serial=++hintSerial;
  $('hintPanel').hidden=false;
  const visible=[...progress.visible];
  const cells=progress.cells.map(cloneCell);
  const proven=currentDomains(undoStack,visible);
  const report=diagnoseMistakes(puzzle,progress,{focus:selected,proven});
  if(report.status==='mistake'&&report.issues.length){
    diagnosisState={issues:report.issues,summary:report.summary,index:0};
    showDiagnosisIssue(0);
    return;
  }
  $('hintTitle').textContent='手记与填数检查通过';
  $('hintDescription').textContent=report.summary;
  $('hintCandidates').textContent='';
  $('hintSupportNote').textContent='未发现与当前可见数字或已声明变体规则直接矛盾的填数或手记。';
  // On eligible classic 9×9 boards with player-placed digits, run deep unsolvability isolation.
  if(!eligibleClassicNine(puzzle,visible))return;
  const board=currentClassicBoard(puzzle,cells);
  if(!board)return;
  const placedIndices=[];
  for(let i=0;i<81;i++){
    if(puzzle.cells[i]?.given==null&&cells[i]?.value!=null)placedIndices.push(i);
  }
  if(!placedIndices.length)return;
  placedIndices.sort((a,b)=>Number(b===selected)-Number(a===selected)||b-a);
  $('hintSupportNote').textContent='正在进一步检查当前填数是否仍存在合法解（不会泄露答案）…';
  const task=diagnoseClassicBoard(board,placedIndices);
  hintTask=task;
  try{
    const deep=await task.promise;
    if(serial!==hintSerial)return;
    hintTask=null;
    if(!deep||deep.solvable){
      $('hintSupportNote').textContent='未发现与当前可见数字或已声明变体规则矛盾的填数或手记，当前盘面仍可求解。';
      return;
    }
    const cols=puzzle.cols||9;
    const issues=deep.suspects.length
      ?deep.suspects.map(idx=>({
          kind:'dead_end_suspect',
          cell:idx,
          digit:Number(cells[idx].value)||0,
          sources:[],
          title:'疑似导致无解的填数 · R'+(Math.floor(idx/cols)+1)+'C'+(idx%cols+1),
          description:'撤回 R'+(Math.floor(idx/cols)+1)+'C'+(idx%cols+1)+' 的 '+cells[idx].value+' 后盘面可恢复有解，请复查该格（诊断不会泄露答案）。',
          severity:2
        }))
      :[{
          kind:'board_contradiction',
          cell:placedIndices[0],
          digit:Number(cells[placedIndices[0]].value)||0,
          sources:placedIndices.slice(1,6),
          title:'当前填数组合已无解',
          description:'已填数字之间存在深层冲突，单独撤回某一格仍无法恢复有解，请复查最近填写的几格。',
          severity:2
        }];
    diagnosisState={
      issues,
      summary:deep.suspects.length?'共发现 '+issues.length+' 处疑似误填格。':'存在多格共同导致的无解冲突。',
      index:0
    };
    showDiagnosisIssue(0);
  }catch(err){
    if(serial!==hintSerial)return;
    hintTask=null;
    $('hintSupportNote').textContent='未发现直接冲突；深层可解性检查未完成。';
  }
}
$('hintDiagnoseButton')?.addEventListener('click',runCoachDiagnosis);
$('hintDiagnoseNext')?.addEventListener('click',()=>{
  if(diagnosisState)showDiagnosisIssue(diagnosisState.index+1);
});
$('hintTier').value=String(hintPrefs.tier);
$('hintCleanup').checked=hintPrefs.cleanup;
if($('hintTrustNotes'))$('hintTrustNotes').checked=hintPrefs.trustNotes;
$('hintScope')?.addEventListener('change',()=>{
  hintScopeSeeded=true;
  hintPrefs=writeHintPreferences(localStorage,{defaultScope:$('hintScope').value});
  if(!$('hintPanel').hidden)requestHint();
});
$('hintCleanup').addEventListener('change',()=>{
  hintPrefs=writeHintPreferences(localStorage,{cleanup:$('hintCleanup').checked});
});
$('hintTrustNotes')?.addEventListener('change',()=>{
  hintPrefs=writeHintPreferences(localStorage,{trustNotes:$('hintTrustNotes').checked});
  if(!$('hintPanel').hidden)requestHint();
});
$('hintLessonOpen')?.addEventListener('click',()=>{
  if(!activeHintLesson)return;
  if(puzzle)save();
  lessonPage.open(activeHintLesson.lessonId);
});
$('hintLessonPractice')?.addEventListener('click',()=>{
  if(!activeHintLesson?.canPractice)return;
  const sz=[4,6,9].includes(puzzle?.cols)?puzzle.cols:9;
  beginLessonPractice(activeHintLesson.lessonId,{size:sz,returnToGame:true}).catch(notify);
});
$('hintAutoProof').addEventListener('click',()=>requestHint(false,false,false,false,true));
$('walkOpen').addEventListener('click',()=>showWalk());
$('walkDetail').addEventListener('click',()=>{
  if(!walk)return;
  walk.expanded=!walk.expanded;
  const view=replayDetail(walk.step.walks,Number($('walkBranch').value),walk.index,walk.expanded);
  walk.paths=view.paths;
  showWalk(view.index);
});
$('walkBranch').addEventListener('change',()=>showWalk());
$('walkRange').addEventListener('input',e=>showWalk(Number(e.target.value)));
$('walkJump').addEventListener('click',e=>showWalk(Number(e.currentTarget.dataset.index)));
$('walkNext').addEventListener('click',()=>showWalk(walk.index+1));
$('walkPrev').addEventListener('click',()=>showWalk(walk.index-1));
$('walkEnd').addEventListener('click',()=>{
  if(hintGuide)revealHint(4);
  else{
    $('hintPanel').classList.remove('walking');
    $('hintWalk').hidden=true;
    $('hintTitle').textContent='上一步 · 已执行';
    currentHint=null;requestDraw();
  }
});
$('bossLayout').addEventListener('click',()=>{
  if(currentChaos())return requestHint(false,false,false,false,false,true);
  bossLayout=bossLayout?null:typedConstraints(puzzle,progress).find(r=>r.type==='cave');
  $('bossLayout').setAttribute('aria-pressed',String(Boolean(bossLayout)));
  if(bossLayout)toast('蓝灰格是墙，金圈是灯。墙数四邻灯，灯数照亮格（含自身）。');
  requestDraw();
});
$('snakePreviewButton').addEventListener('click',()=>requestHint(false,false,false,true));
$('hintFocusButton').addEventListener('click',()=>requestHint(false,false,true));
$('hintButton').addEventListener('click',()=>requestHint());
$('hintNotesPreviewButton')?.addEventListener('click',()=>requestHint(false,true));
$('hintNotesButton').addEventListener('click',()=>requestHint(true,true));
$('hintTryNotes')?.addEventListener('click',()=>requestHint(true,true));
$('hintPlusButton').addEventListener('click',()=>requestHint(true));
$('hintOptions').addEventListener('click',()=>hintSettings($('hintSettings').hidden));
$('hintRefresh').addEventListener('click',()=>requestHint());
$('hintApply').addEventListener('click',()=>requestHint(true));
$('hintUndo').addEventListener('click',()=>history('undo'));
$('hintClose').addEventListener('click',clearHint);
$('hintTier').addEventListener('change',()=>{
  hintPrefs=writeHintPreferences(localStorage,{tier:Number($('hintTier').value)});
  if(!$('hintPanel').hidden)requestHint();
});
$('hintTechnique').addEventListener('change',()=>{
  if($('hintTechnique').value)$('hintTier').value='4';
  if(!$('hintPanel').hidden)requestHint();
});
$('hintAnalyzeButton').addEventListener('click',analyzeCurrentClassicBoard);
$('hintProofToggle').addEventListener('click',()=>{
  showHintProofLines=!showHintProofLines;
  hintPrefs=writeHintPreferences(localStorage,{showProofLines:showHintProofLines});
  showHintProof(currentHint?.proof,puzzle?.cols||9);
  requestDraw();
});
$('checkButton').addEventListener('click',async()=>{
  if(pending||!puzzle||!progress)return;
  pending=true;
  try{
    const result=await call('check_progress');
    let message;
    if(!result.hasSolution || (result.checked===0 && result.unverifiable>0))
      message='当前谜题缺少可用的答案数据，无法核对已填写的大数字。请参考普通冲突提示。';
    else if(result.checked===0)
      message='还没有可以核对的已填大数字。请先填写数字再检查。';
    else if(result.mistakes>0)
      message='检查结果：当前已填写的大数字存在错误。请重新检查盘面。';
    else if(progress.solved&&currentEntry?.id==='digits-of-despair')
      message='大地图已通关。已核对 '+result.checked+' 格，全部正确。'+
        (result.unverifiable?'另有 '+result.unverifiable+' 格原题未提供答案，未计入核对。':'');
    else if(result.unverifiable>0)
      message='有 '+result.unverifiable+' 格缺少答案，无法判断对错。其余 '+result.checked+' 格已核对，未发现错误。';
    else
      message='检查结果：当前已填写的大数字均正确。注意这不代表整道谜题已经完成。';
    if(result.mistakes>0&&originalMap(puzzle)){
      const prepared=prepareOverworld(puzzle,progress,typedConstraints(puzzle,progress));
      const issue=mapIssue(puzzle,progress,prepared,selected);
      if(issue){
        message+='\n\n'+issue.text;
        if(issue.cells.length){
          clearHint();
          currentHint={target:issue.cells[0],sources:[],conflict:true,concealed:true};
          focusHintTarget(issue.cells[0]);requestDraw();
        }
      }
    }
    const marks=currentChaos()?.marks;
    if(marks){
      if(result.checked===0)message='尚未填写数字，已单独核对分宫标记。';
      message+='\n\n分宫标记 · '+marks.closed.length+' 个封闭九格区，'+marks.walls.length+' 段内边线。';
      if(marks.issues.length){
        const [target,other]=marks.issues[0].cells;
        clearHint();
        currentHint={target,sources:[other],conflict:true,concealed:true};
        focusHintTarget(target);requestDraw();
      }
      message+=marks.issues.length?'\n'+marks.issues.slice(0,3).map(x=>x.text).join('\n'):
        marks.joins.length||marks.walls.length?'已标关系均符合分宫。':'相邻同色表示同宫，网格横竖边线表示宫界。';
    }
    $('checkResult').textContent=message;
    if(!$('checkDialog').open)$('checkDialog').showModal();
  }catch(error){notify('检查失败: '+String(error));}
  finally{pending=false;}
});
$('closeCheck').addEventListener('click',()=>$('checkDialog').close());
$('dismissCheck').addEventListener('click',()=>$('checkDialog').close());
function showRules(){if(!$('rulesDialog').open)$('rulesDialog').showModal();}
$('rulesButton').addEventListener('click',showRules);
$('nextSector').addEventListener('click',()=>{
  if(!matchingSectors.length)return;
  sectorCursor=(sectorCursor+1)%matchingSectors.length;updateSector();
});
setupOnlineLibrary({openPuzzle:openIndexedPuzzle,notify});
// Local-generated puzzle entries live in their own IndexedDB store,
 // but participate in the ordinary library filters without any network.
 async function syncCreatedCatalog(records){
   catalog=[...catalog.filter(entry=>entry.group!=='personal-created'),
     ...createdCatalogEntries(records)];
   renderLibrary();updateHomeCard();
 }
 async function openCreatedRecord(record){
   await openInput(JSON.stringify(record.puzzle));
   if($('libraryDialog').open)$('libraryDialog').close();
 }
 async function handleDeletedCreated(id){
   try{localStorage.removeItem('sudokupadx:v1:'+id);}catch{}
   try{
     const resume=parseResume(localStorage.getItem(RESUME_KEY));
     if(resume?.source?.key===id)localStorage.removeItem(RESUME_KEY);
   }catch{}
   await deleteResumePuzzle(id);
   if(puzzle?.key===id){
     // Deleting the active puzzle must not allow save()/pagehide to silently
     // recreate a removed checkpoint or the last-session pointer.
     puzzle=null;progress=null;currentEntry=null;activeSource=null;
     activeRawInput=null;resumeRecord=null;navigationStack=[];
     showHome();
   }
 }
 const personalCreator=setupCreatorUI({
   openPuzzle:openCreatedRecord,
   onCatalogChanged:syncCreatedCatalog,
   handleDelete:handleDeletedCreated,
   notify
 });
 $('libraryButton').addEventListener('click',()=>{
   renderLibrary();$('libraryDialog').showModal();
 });
$('closeLibrary').addEventListener('click',()=>$('libraryDialog').close());
$('showAllPuzzles').addEventListener('change',renderLibrary);
$('bundledCategory').addEventListener('change',renderLibrary);
$('bundledSearch').addEventListener('input',renderLibrary);
$('backButton').addEventListener('click',()=>goBack().catch(notify));
$('linkedPuzzleButton').addEventListener('click',()=>{
  if(!activeLinkedPuzzles.length || pending)return;
  if(activeLinkedPuzzles.length===1)
    openBundled(activeLinkedPuzzles[0].id,true).catch(notify);
  else showRules();
});
$('closeCompletion').addEventListener('click',()=>$('completionDialog').close());
$('completionBack').addEventListener('click',()=>{
  $('completionDialog').close();
  if(returnDestination(currentEntry,catalog,navigationStack))goBack().catch(notify);
});
$('moreRules').addEventListener('click',showRules);
$('closeRules').addEventListener('click',()=>$('rulesDialog').close());
$('dismissRules').addEventListener('click',()=>$('rulesDialog').close());
$('importButton').addEventListener('click',()=>{
  $('importError').textContent='';
  $('importDialog').showModal();
});
$('cancelImport').addEventListener('click',()=>$('importDialog').close());
$('confirmImport').addEventListener('click',async()=>{
  try{
    const file=$('filePicker').files?.[0];
    const input=file?await file.text():$('pasteInput').value.trim();
    if (parsePenpaUrl(input)) {
      // Penpa+ conversion happens entirely in-app; no request to the source site.
      const entry = directPenpaEntry(input);
      const scl = await fetchOnlinePuzzle(entry);
      await openIndexedPuzzle(entry,scl,false);
      if ($('importDialog').open) $('importDialog').close();
      $('pasteInput').value='';
      $('filePicker').value='';
      toast('Penpa+ 已转换为可玩的 SudokuPad 棋盘；非数独画线/涂色玩法可能受限');
    } else {
      await openInput(input);
    }
  }catch(error){$('importError').textContent=String(error);}
});
// Cross-app checkpoints are verified against puzzle dimensions and all givens
// before calling Rust's validated restore_progress. No remote upload is involved.
$('checkpointButton').addEventListener('click',()=>{
  $('checkpointError').textContent='';
  $('checkpointDialog').showModal();
});
$('closeCheckpoint').addEventListener('click',()=>$('checkpointDialog').close());
$('exportCheckpoint').addEventListener('click',()=>{
  try{
    if(!puzzle||!progress)throw Error('请先打开一道谜题');
    save();
    const data=createCheckpoint(puzzle,currentEntry,progress,penLines,penMarks);
    const contents=JSON.stringify(data);
    $('checkpointText').value=contents;
    $('checkpointFile').value='';
    const filename='sudokupadx-'+(currentEntry?.id||'puzzle')+'-'+new Date().toISOString().slice(0,10)+'.json';
    const url=URL.createObjectURL(new Blob([contents],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download=filename;
    document.body.append(link);link.click();link.remove();
    // Android WebViews may not expose a download handler; the JSON remains
    // available for copying and for transfer through a messaging app.
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    $('checkpointError').textContent='已生成存档。若设备未下载文件，请使用“复制 JSON”。';
  }catch(error){$('checkpointError').textContent=String(error.message||error);}
});
$('copyCheckpoint').addEventListener('click',async()=>{
  try{
    if(!$('checkpointText').value.trim()&&puzzle)
      $('checkpointText').value=JSON.stringify(createCheckpoint(puzzle,currentEntry,progress,penLines,penMarks));
    const text=$('checkpointText').value.trim();
    if(!text)throw Error('没有可复制的存档');
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
    else {
      $('checkpointText').select();
      if(!document.execCommand('copy'))throw Error('无法自动复制，请手动选择文本');
    }
    $('checkpointError').textContent='存档已复制到剪贴板';
  }catch(error){$('checkpointError').textContent=String(error.message||error);}
});
$('importCheckpoint').addEventListener('click',async()=>{
  if(pending)return;
  const errorLabel=$('checkpointError');
  errorLabel.textContent='';
  try{
    const file=$('checkpointFile').files?.[0];
    if(file && file.size>8*1024*1024)throw Error('存档文件超过 8 MiB');
    const raw=file?await file.text():$('checkpointText').value.trim();
    const cp=inspectCheckpoint(raw);
    const target=matchingCatalogEntry(cp,catalog);
    const sameSource=puzzleSlug(currentEntry?.url)&&
      puzzleSlug(currentEntry?.url)===puzzleSlug(cp.sourceUrl);
    const sameKey=cp.key&&cp.key===puzzle?.key;
    if(!target&&!sameSource&&!sameKey)
      throw Error('找不到对应的内置谜题。请先手动打开同一谜题再导入。');
    if(!window.confirm('导入“'+(cp.title||cp.puzzleId||'存档')+
        '”会替换目标谜题当前进度。继续？'))return;
    if(target&&currentEntry?.id!==target.id)
      await openBundled(target.id,false);
    const cells=verifyCheckpoint(cp,puzzle,currentEntry);
    // Save any previous progress before importing. Rust rejects malformed
    // cells and given-cell edits without mutating the current session.
    save();
    progress=await call('restore_progress',{cells});
    clearHint();
    markBossCleared(puzzle,progress,localStorage);
    applyBossReveals(puzzle,progress,localStorage);
    penLines=cp.penLines;
    penMarks=cp.penMarks;
    undoStack=[];redoStack=[];
    refreshConflicts();
    save();lastCompletion=Boolean(progress.solved);
    selected=-1;selectedCells=[];
    highlightedNumber=null;lastBoardTap=null;
    updateControls();requestDraw();
    $('checkpointDialog').close();
    showGame();
    updateHomeCard();
    toast('存档导入成功 · '+cells.filter(c=>c.value||c.corner.length||c.center.length||c.color).length+' 格已恢复');
  }catch(error){errorLabel.textContent=String(error.message||error);}
});
document.addEventListener('keydown',event=>{
  if($('gameScreen').hidden)return;
  const active=document.activeElement;
  if(active?.matches('input,textarea')||$('importDialog').open||$('rulesDialog').open||
      $('libraryDialog').open||$('completionDialog').open||$('checkDialog').open)return;
  clearNumberHighlight();
  if(event.key==='Escape'&&!$('hintPanel').hidden){
    event.preventDefault();clearHint();return;
  }
  if(event.key==='Escape'&&navigationStack.length){
    event.preventDefault();goBack().catch(notify);return;
  }
  if((event.ctrlKey||event.metaKey)&&(event.key.toLowerCase()==='z'||event.key.toLowerCase()==='y')){
    event.preventDefault();history(event.shiftKey||event.key.toLowerCase()==='y'?'redo':'undo');return;
  }
  if(event.key==='Backspace'||event.key==='Delete'){
    event.preventDefault();
    if(mode==='pen'){penErase=!penErase;updateControls();}
    else edit('erase');
    return;
  }
  const k=event.key.toUpperCase();
  if(k.length===1&&validSymbol(k)){
    event.preventDefault();
    if(mode!=='color'&&mode!=='pen')edit(mode,k);
    return;
  }
  const delta={ArrowUp:-puzzle?.cols,ArrowDown:puzzle?.cols,ArrowLeft:-1,ArrowRight:1}[event.key];
  if(delta&&puzzle){
    event.preventDefault();
    const next=Math.max(0,Math.min(puzzle.cells.length-1,(selected<0?0:selected)+delta));
    select(next);
  }
});
new ResizeObserver(resizeCanvas).observe(frame);
resizeCanvas();
// Only the HTTPS web build uses a service worker. Android already bundles
// these assets through Tauri, so no service worker is needed there.
if(!native && import.meta.env.PROD && location.protocol==='https:' &&
   'serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register(import.meta.env.BASE_URL+'offline-sw.js')
      .catch(error=>console.warn('Offline web cache unavailable:',error));
  });
}
// Home is the default launch. Lazy resume restores the saved camera only after
// Game becomes visible and the Canvas viewport has its correct dimensions.
(async()=>{
  try{
    await loadCatalog();
    const requested=new URLSearchParams(location.search).get('puzzle');
    const explicit=catalog.find(item=>item.id===requested);
    if(explicit){await openBundled(explicit.id);return;}
    try{resumeRecord=parseResume(localStorage.getItem(RESUME_KEY));}
    catch{resumeRecord=null;}
    updateHomeCard();
  }catch(error){
    notify('首页加载失败：'+String(error?.message||error));
  }
})();
