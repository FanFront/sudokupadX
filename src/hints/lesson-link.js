// Maps verified solver hint steps to the matching built-in lesson (1-25)
// or Sudopedia technique catalog entry (26+) so players can read the guide
// or jump straight into a certified practice drill.
import {SUDOPEDIA_TECHNIQUES,SUDOPEDIA_BY_ID} from '../sudopedia-catalog.js';
import {lessonPracticeMode} from '../lesson-puzzles.js';

const BASE_TITLES=Object.freeze({
  1:'同行、同列、同宫排除',
  2:'唯一候选与隐性唯一',
  3:'显性数对',
  4:'显性三数组与四数组',
  5:'隐性数组',
  6:'区块锁定',
  7:'X-Wing',
  8:'Swordfish',
  9:'Jellyfish',
  10:'XY-Wing',
  11:'XYZ-Wing',
  12:'Skyscraper',
  13:'Killer Sudoku',
  15:'温度计',
  16:'黑白点',
  17:'连续线',
  18:'耳语线',
  19:'箭头和 V/X 标记',
  20:'区域和线',
  21:'熵线',
  22:'模三线',
  24:'夹心线'
});

const SUDOPEDIA_ALIAS=Object.freeze({
  simple_coloring:'color_trap',
  medusa_wrap:'medusa_trap',
  medusa_3d:'medusa_trap'
});

const SUDOPEDIA_BY_METHOD=new Map();
for(const item of SUDOPEDIA_TECHNIQUES){
  if(item.method&&!SUDOPEDIA_BY_METHOD.has(item.method)){
    SUDOPEDIA_BY_METHOD.set(item.method,item.id);
  }
}

export function resolveHintLessonId(step){
  if(!step||typeof step.method!=='string')return null;
  const method=step.method;
  // Exclude adventure-specific, assumption-based, and contradiction/search hints.
  if(step.assumptionBased||method.startsWith('map_')||method.startsWith('lineage_')||
     method.startsWith('chaos_')||method==='search_contradiction'||
     method==='variant_contradiction'||method==='pencil_subset')return null;
  // Variant skyscraper (skyline visibility count) is NOT the classic Skyscraper lesson.
  if(method==='skyscraper'&&step.adventure&&step.level<=2)return null;

  switch(method){
    case 'peer_elimination':return 1;
    case 'naked_single':
    case 'hidden_single':return 2;
    case 'naked_subset':return step.subsetSize===2?3:4;
    case 'hidden_subset':return 5;
    case 'locked_candidate':return 6;
    case 'x_wing':return 7;
    case 'swordfish':return 8;
    case 'jellyfish':return 9;
    case 'xy_wing':return 10;
    case 'xyz_wing':return 11;
    case 'skyscraper':return 12;
    case 'killer_sum':return 13;
    case 'thermo':return 15;
    case 'kropki':return 16;
    case 'renban':return 17;
    case 'whisper':return 18;
    case 'arrow':
    case 'xv':return 19;
    case 'region_sum':return 20;
    case 'entropic':return 21;
    case 'modular':return 22;
    case 'between':return 24;
    default:break;
  }
  const key=SUDOPEDIA_ALIAS[method]||method;
  return SUDOPEDIA_BY_METHOD.get(key)??null;
}

export function resolveHintLesson(step){
  const lessonId=resolveHintLessonId(step);
  if(lessonId==null)return null;
  const title=BASE_TITLES[lessonId]||SUDOPEDIA_BY_ID.get(lessonId)?.title||('第 '+lessonId+' 课');
  const practiceMode=lessonPracticeMode(lessonId);
  return {
    lessonId,
    title,
    practiceMode,
    canPractice:practiceMode==='targeted'||practiceMode==='generated'
  };
}
