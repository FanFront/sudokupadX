// Readable Chinese explanations reference the actual witness cells returned by Rust.
import {local as throneCell} from './throne-layout.js';
import {hintImpact} from './priority.js';
import {normalizeCandidateProof} from './proof-view.js';
export const TECHNIQUES=Object.freeze({
  lineage_logic:'城堡分区推理',lineage_reward:'领取支线奖励',
  lineage_boss:'首领联合推理',chaos_joint:'线索联合推理',chaos_lock:'必含数字锁定',chaos_shape:'宫形与数字匹配',
  cave:'洞穴照明',map_search:'分区联合推理',map_portal:'通道分区',map_mini:'隐藏小盘',map_recipe:'食物配方',
  map_secret:'城堡外的线索',map_title:'标题谜题',map_throne:'王座厅推理',
  factory_chain:'工厂禁马推理',map_whispers:'耳语线联合推理',
  map_arrows:'箭头联合推理',map_reward:'领取首领奖励',map_eye:'眼睛视线',map_book:'书本索引',map_coins:'硬币计数',
  missile:'导弹反弹连续线',hot_arrow:'高温攀墙',hot_sandwich:'高温三明治',recipe_sum:'食谱区间和',
  star_count:'星格计数',blink:'闪现最近目标',peer_elimination:'已知数排除',hidden_single:'隐性唯一数',
  snake:'蛇线路径',shared_ten:'分摊十和线',numbered_room:'房间编号',naked_single:'显性唯一数',
  naked_subset:'显性数组',hidden_subset:'隐性数组',
  constraint_locked_digit:'变体强制数字与区块排除',
  pencil_subset:'中心手记数组（条件提示）',
  locked_candidate:'区块排除',
  x_wing:'X-Wing',swordfish:'Swordfish',jellyfish:'Jellyfish',
  xy_wing:'XY-Wing',xyz_wing:'XYZ-Wing',skyscraper:'Skyscraper',
  xy_chain:'XY-Chain',x_chain:'X-Chain',aic:'AIC 交替推理链',
  medusa_wrap:'3D Medusa · 同色矛盾',
  medusa_trap:'3D Medusa · 双色陷阱',
  two_string_kite:'Two-String Kite',
  w_wing:'W-Wing',simple_coloring:'Simple Colouring',
  linked_group:'黑白点与区域联合推理',killer_sum:'杀手笼求和',kropki:'黑白点',
  thermo:'温度计',renban:'连续数线',whisper:'低语线',
  arrow:'箭头求和',xv:'XV 和',entropic:'熵线',reverse_thermo:'逆温度计',
  modular:'模三线',between:'夹心线',region_sum:'区域等和线',
  palindrome:'回文线',parity_line:'奇偶交替线',zipline:'拉链线',
  prime_sum:'相邻质数和线',anti_king:'反王',anti_knight:'反马',
  anti_xv:'反 XV',lava:'岩浆格',reverse_whisper:'反低语线',
  shadow_lower:'暗格较小',greater_neighbors:'大于邻格',
  anti_knight_anchors:'敌人格反马',
  anti_kropki_black:'反黑点（负约束）',
  anti_whisper_anchors:'灰格相邻差值限制',
  magic_square:'三阶魔方阵',crystal_cage:'晶体笼等和',
  odd:'奇数标记',even:'偶数标记',inequality:'不等号',
  clone:'克隆区域',indexing_rows:'列索引',little_killer:'小杀手对角线',
  x_sums:'X-Sums',sandwich:'三明治求和',skyscraper:'摩天楼可见数',
  ambiguous_thermo:'缺失圆头的温度计',
  variant_contradiction:'变体联合反证',search_contradiction:'穷举反证'
});
const ruleText={
  peer_elimination:'同行、同列或同宫中已有的确定数字，不能再次出现在目标格。',
  hidden_single:'在这条行、列或宫中，剩余候选位置使目标数字只能落在目标格。',
  naked_subset:'这些来源格的候选数合起来恰好占满相同数量的格，其他同一区域的格不能再使用这些数。',
  constraint_locked_digit:'变体求和的所有可行组合都包含指定数字；其可能位置被限制在同一行、列或宫内，因此可从其他格排除该数字。',
  hidden_subset:'这些数字在同一行、列或宫里只能出现在来源格中，因此这些格的其他候选数可删去。',
  locked_candidate:'某数字在一个行、列或宫中的位置都被限制在交集内，因此可从交集所在的另一单位其余位置排除。',
  x_wing:'两行或两列把某个数字限制在相同两列或两行，形成矩形，覆盖单位的其他位置可排除该数字。',
  swordfish:'三条基础行或列把某数字限制在三条覆盖列或行，覆盖单位其余位置可排除该数字。',
  jellyfish:'四条基础行或列把某数字限制在四条覆盖列或行，覆盖单位其余位置可排除该数字。',
  xy_wing:'双候选枢纽格与两个翼格构成强迫二选一，两个翼共同看到的目标格不能包含共同尾数。',
  xyz_wing:'三候选枢纽格与两个双候选翼格形成三择结构，同时看见三格的目标格不能包含共同数字。',
  skyscraper:'同一数字在两条行或列中各有两个位置，形成摩天楼强链。两端都可见的目标格可排除它。',
  xy_chain:'双候选格之间的强弱链接形成交替链，链首链尾共同可见的目标格可排除指定数字。',
  x_chain:'同一候选数字通过强、弱链接交替推理，两端至少一处为真，故两端共同可见的候选可删去。',
  aic:'跨格和格内候选组成交替强弱链接，两端的真假关系迫使目标候选不成立。',
  medusa_wrap:'不同候选通过强链接交替染色；同一色的候选互相排斥，因此该颜色全部不成立。',
  medusa_trap:'不同候选通过强链接交替染色；目标候选同时受到两色的排斥，因此必定为假。',
  two_string_kite:'行强链接和列强链接在同宫相接，两个远端至少一处包含该数字，因此它们共同可见的格可排除该数字。',
  w_wing:'两格拥有相同的双候选数，一条同数字强链接连接它们各自的关联格，因此两翼至少一个含有另一候选数。',
  simple_coloring:'同一数字的强链接可交替着色；同色格冲突或目标同时看到两色，可以证明相应候选应排除。',
  killer_sum:'依据笼内数字之和及互不重复要求，排除不能参与合法组合的候选数。',
  kropki:'白点两端相差 1，黑点两端为两倍关系；目标候选数无法与另一端形成合法配对。',
  thermo:'温度计从圆头到末端严格递增，超出可能顺序的数字不可填入。',
  renban:'连续数线必须使用一组互不重复的连续整数，其他候选数不符合条件。',
  whisper:'相邻线格数字差至少为 5，因此无法与相邻格配对的候选数可排除。',
  arrow:'箭头圆圈数字等于箭杆上数字之和，排除不能组成合法总和的候选数。',
  xv:'相连两格之和必须为 5（V）或 10（X），排除无法配对的候选数。',
  entropic:'每组三连格必须分别取自三个数字区间（1–3、4–6、7–9），不符合分组的候选数可排除。',
  modular:'每组三连格对 3 的余数必须各不相同，排除不可能的余数类别。',
  between:'线中间的数字必须严格介于两端数字之间，因此可排除超出两端范围的候选数。',
  region_sum:'线在各宫内的区段数字总和必须相等，无法满足等和的候选数可排除。',
  search_contradiction:'假设目标格填入要排除的数字，搜索所有可能的后续分支，均无法满足完整题目。此步骤属于有穷搜索反证，不是前四级纯逻辑技巧。'
};
export function cellName(index,size){
  return 'R'+(Math.floor(index/size)+1)+'C'+(index%size+1);
}
export function describeHint(response,size,cells=[]){
  if(response?.status!=='step'||!response.step){
    const status={
      complete:'当前盘面已经解完，没有下一步。',
      domain_conflict:'已验证的候选与当前盘面矛盾，请撤销或检查已填数字。',
      notes_conflict:'当前手记与题面规则形成矛盾（例如某格无候选、同一区域重复唯一候选或某数字没有位置）。请检查候选数后再按手记执行。',
      stalled:'当前设定等级没有找到可继续的逻辑步骤；可提高提示等级或自行推理。',
      filled:'当前盘面已填满，请使用检查功能核对结果。',
      focus_unproved:'现有约束无法证明选中格的唯一数字。可以继续推理或换一个空格。',
      variant_conflict:'已填数字与已核验的约束无法同时成立，请检查盘面或撤销最近的填写。',
      search_limit:'第五级反证已达到计算上限，尚未证明结论，盘面未改动。',
      not_unique:'根据当前棋盘和已知规则无法证明唯一解，因此不会猜一个数字。',
      notes_current:'已标记的候选数没有新排除项，且暂时找不到确定填数。玩家手记仅用于避免重复提示，可能需要补充其他格的候选。',
      region_stalled:'所选局部范围内暂时没有可直接确定的数字或候选排除。可以切换范围、选择其他区域或提高技巧等级。',
      fog_stalled:'当前已揭开的格子与可验证规则中暂时找不到新的无猜测步骤。请检查相邻已解锁区域和关联首领谜题；不能利用迷雾下的提示数字或未解锁规则偷看答案。',
      unsupported:'当前大型地图缺乏可证实的数独行列宫或不重复约束，暂时不能安全生成提示。',
      conflict:'当前可见棋盘在某个行、列、宫或不重复组中出现相同的大数字，不能在矛盾的盘面上继续证明下一步。请先检查已填数字。'
    };
    return {title:'暂无可验证步骤',description:status[response?.status]||'无法计算下一步。',
      candidates:'',sources:[],target:-1,level:response?.level??0};
  }
  const {step,level}=response;
  const before=(step.before||[]).join('、');
  const remaining=(step.remaining||[]).join('、');
  const entry=cells?.[step.cell]||{};
  // These are display-only notes; Rust has already independently proved the
  // step from the puzzle and large digits, not from handwritten candidates.
  const marks=(Array.isArray(entry.center)&&entry.center.length
    ?entry.center:entry.corner)||[];
  const noted=[...new Set(marks.map(Number).filter(d=>
    Number.isInteger(d)&&d>=1&&d<=size))].sort((a,b)=>a-b);
  const annotated=noted.length>0;
  const effectiveRemoved=annotated
    ?step.removed.filter(d=>noted.includes(d)):step.removed||[];
  const removed=effectiveRemoved.join('、');
  const impact=hintImpact(step,noted);
  const notedAfter=noted.filter(d=>!effectiveRemoved.includes(d));

  const cellCount=cells?.length||size*size;
  const sourceCells=[...new Set((step.sources||[]).filter(i=>
    Number.isInteger(i)&&i>=0&&i<cellCount&&i!==step.cell))];
  const affectedCells=[...new Set((step.affectedCells||[]).filter(i=>
    Number.isInteger(i)&&i>=0&&i<cellCount))];
  const also=affectedCells.filter(i=>i!==step.cell);
  const entropicGroups=(step.ruleSize||size)===6?'1–2、3–4、5–6':'1–3、4–6、7–9';
  const rationale=step.reason||(
    step.method==='entropic'
      ?'每组三连格必须分别取自三个数字区间（'+entropicGroups+'），不符合分组的候选数可排除。'
      :ruleText[step.method]||'遵循已知数独规则。');
  const conditional=step.assumptionBased===true;
  const placement=!step.forceElimination&&
    (step.placement===true||
      !conditional&&step.remaining?.length===1&&step.before?.length>1);
  const action=step.method==='search_contradiction'
    ?'经反证，可排除 '+removed
    :placement?(conditional?'按手记填入 ':'确定填入 ')+remaining:'排除候选数 '+removed;
  const notesSummary=step.method==='map_reward'?'首领奖励 · '+remaining:annotated
    ?'已标候选：'+noted.join('、')+' ｜ 本步可删：'+
      (removed||'无')+' ｜ 手记剩余：'+(notedAfter.join('、')||'无')+
      (notedAfter.length===1 && !placement
        ?'（仅表示手记只剩一个，尚未证明唯一）':'')+
      (notedAfter.length===0 && !placement
        ?'（请检查是否漏标了可能数字）':'')
    :step.adventure&&placement&&!removed?'填入 '+remaining
    :step.adventure
      ?'本步可排除：'+(step.removed||[]).join('、')+
        (placement?' ｜ 可确定：'+remaining:'')
      :'求解器此步候选：'+before+' ｜ 排除：'+
        (step.removed||[]).join('、')+' ｜ 余下：'+remaining;
  return {
    title:(conditional?'待验证 · ':'')+
      (step.method==='pencil_subset'
        ?'中心手记'+(step.subsetSize===2?'数对':
          step.subsetSize===3?'三数组':step.subsetSize+' 数组')
        :TECHNIQUES[step.method]||step.label||step.method)+' · 技巧等级 '+level+' · 建议 '+impact.label,
    ...(step.guidePrompt?{guidePrompt:step.guidePrompt}:{}),
    description:step.method==='map_throne'&&step.guidePrompt&&!conditional?
      throneCell(step.cell)+'。'+rationale:
      step.method==='lineage_boss'&&step.guidePrompt&&!conditional?rationale:(conditional?'【基于玩家手记的条件推理，不是已证明的排除】 ':'')+
      cellName(step.cell,size)+'：'+rationale+
      ' 由此'+action+'。'+(sourceCells.length&&!step.method.startsWith('chaos_')?
        ' 参考格：'+sourceCells.slice(0,12).map(i=>cellName(i,size)).join('、')+
        (sourceCells.length>12?' 等':'')+'。':'')+
      (also.length?' 同一证明还可以从 '+also.slice(0,18).map(i=>
        cellName(i,size)).join('、')+
        (also.length>18?' 等':'')+' 排除相同数字。':''),
    candidates:notesSummary,
    target:step.cell,sources:sourceCells,
    affectedCells,removed:effectiveRemoved,
    placement:placement&&step.method!=='search_contradiction',
    assumptionBased:conditional,level,suggestionRank:impact.rank,
    proof:normalizeCandidateProof(step.proof,size)
  };
}
