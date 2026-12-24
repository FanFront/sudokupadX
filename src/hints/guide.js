import {local as throneCell} from './throne-layout.js';
import {TECHNIQUES,cellName} from './format.js';

export function mapLocation(rules,index){
  const grids=rules.filter(r=>r.type==='map_grid'&&r.cells.includes(index));
  if(!grids.length)return null;
  const locations=grids.map(grid=>{
    const offset=grid.cells.indexOf(index),n=grid.groups.length;
    const row=Math.floor(offset/n)+1,col=offset%n+1;
    return {area:grid.name+'第 '+row+' 行',label:grid.name+' R'+row+'C'+col};
  });
  return {area:locations.map(l=>l.area).join('与'),label:locations.map(l=>l.label).join('、')};
}

const prompts={
  lineage_boss:'先看首领特有线索，再用行列和区域排除不可能的候选。',
  chaos_joint:'把相连的线索放在一起，先看能满足所有条件的数字范围。',
  chaos_lock:'比较各组可行排列。哪些数字一定会出现？观察这些数字能影响哪些格子。',
  chaos_shape:'每种可能的宫形都要放齐九个不同数字。检查它与行列共用的格子。',
  cave:'墙上的数字只数四邻提灯。灯上的数字则数横竖照亮的格子，记得包含灯本身。',
  map_search:'从目标所在的行、列、宫开始，再看看和其他区域共用的格子能留下哪些候选。',
  map_portal:'从已知数向四周扩展。区域大小等于数字，同数区域不能共边。',
  map_recipe:'找出每一行或列中夹和正确的端点，看看哪些数字对共同出现。',
  map_mini:'先在四行、四列和四个小宫中安排 1 至 4，再检查跨出小盘的线索。',
  map_secret:'网格外允许填 0。看看哪些格子需要数字，哪些可以留空。',
  map_title:'试着把字母和线索用英语读出来。',
  map_throne:'沿已确认的宫界检查行列和宫内的数字，再看箭头、红线、耳语和视线能排除哪些候选。',
  factory_chain:'工厂里，除了同行、同列和同宫，还要排除马步位置的数字。再检查温度计和耳语线。',
  map_whispers:'先列出两条耳语线各自相差至少 5 的配对，哪些组合会让同行、同列或同宫出现重复？',
  map_arrows:'把相邻箭头的求和组合放在一起，检查数字是否重复、温度计能否递增。',
  lineage_logic:'先确认当前分区的数字范围，再结合已揭示的线索缩小候选。',
  lineage_reward:'已揭开的首领格在常规推理卡点时按已完成首领挑战处理，领取对应奖励后即可继续探索。',
  map_reward:'已揭开的首领格默认已通关，查看奖励数字后即可继续探索。',
  map_eye:'顺着箭头看相邻分区。前面的高数字会遮住哪些格？',
  map_book:'先看书本在本区的列号，再把格内数字当作列号，在同一行找对应格。',
  map_coins:'数一数已经找到的同号硬币，哪些数字已经达到数量上限？',
  missile:'把箭尖算作第 1 格，沿箭头向前走。斜撞一面墙就反弹，正撞或撞角就停下。圆圈的数能走这么远吗？',
  hot_arrow:'墙格和两个箭杆格都要加 1。把两边共有的 1 抵消后，看看墙格比两个箭杆数字的和大多少。',
  hot_sandwich:'先找 1 和 9 可以落在哪里。中间每多一格，除了格内数字，还要多算 1。',
  recipe_sum:'暂时不指定配料数字，先找出两端都留有空位、总和又符合线索的连续区间。',
  snake:'从头尾和必经格出发，检查哪些走法会造成分叉、自接触或同组可用数字不足。',
  queen_bishop_path:'先确认左下（R9C1）到右上（R1C9）的平地（4 至 7）必经格，再检查王后（9）与主教（8）的视线及唯一挡墙（1 至 3）。',
  equal_sum_path:'从火箭（R10C4）到武器（R2C8）追踪避开星格且不自接触的跨宫路径，结合各宫段数字和相等以及九星全异排除不可能的候选。',
  shared_ten:'先数清每个交叉格经过几条线，再沿线寻找恰好凑成 10 的分段。',
  numbered_room:'从线索侧开始计数，检查首格的每个候选能否指向包含线索数字的位置。',
  variant_contradiction:'尝试逐一假设其他候选成立，检查行列宫和题目约束能否同时满足。',
  linked_group:'沿相连的黑白点列出可行排列，同时检查笼和与同组不重复。比较各排列中目标格的取值。',
  hidden_single:'逐个查看缺少的数字，哪个数字在这个区域只剩一个位置？',
  naked_single:'依次划去同行、同列、同宫已经出现的数字，再数一数还剩几个。',
  killer_sum:'先列出满足笼和的组合，再用同组不重复和各格可选范围筛选。',
  little_killer:'沿箭头方向计算总和，留意哪些斜线格在同一宫内。',
  thermo:'从圆头和尖端分别推算下限和上限，别忘了每一步都要严格递增。',
  arrow:'比较箭杆各格的可行总和与圆圈可填的数字。',
  naked_subset:'找出候选数的种类刚好等于格数的一组格，想想其他格还能否使用这些数字。',
  hidden_subset:'哪几个数字在这个区域里只能共同落入相同数量的格子？',
  locked_candidate:'检查某个数字的所有落点是否都在两个区域的交集内。',
  constraint_locked_digit:'看看求和或连续线约束的每种可行组合是否都必含某个数字，且它的位置全落在同一行、列或宫内。',
  x_wing:'找找哪两行（或两列）中同一个数字只出现在相同的两列（或两行）。',
  swordfish:'看看某个数字在三行（或三列）里是否恰好只占三列（或三行）。',
  jellyfish:'观察某个数字在四行（或四列）里是否恰好只占四列（或四行）。',
  franken_fish:'结合行、列与宫寻找基础和覆盖单位，检查多余重叠外的候选。',
  mutant_fish:'把行、列、宫一并纳入比较，看看哪些交叉格被鱼形结构排除。',
  finned_x_wing:'找到二阶鱼形和同宫多出来的鳍格，找同时看见鱼体与鳍的格子。',
  finned_swordfish:'找到三阶鱼形和同宫鳍格，检查能同时看见覆盖线与所有鳍的位置。',
  finned_jellyfish:'找到四阶鱼形和同宫鳍格，检查能同时看见覆盖线与所有鳍的位置。',
  xy_wing:'寻找一个双候选枢纽格，看看它看到的两个双候选翼格能否共享一个尾数。',
  xyz_wing:'寻找一个三候选枢纽格，看看它与两个双候选翼格是否共享同一数字。',
  wxyz_wing:'找四格共占四个候选数的翼形结构，排查哪个受限数字会被共同排除。',
  w_wing:'找一对相同的双候选格，再找一条能连接它们某一候选数的强链接。',
  skyscraper:'找同一个数字在两条行（或列）里的双位置强链，看看两端共同能看见谁。',
  skyline_clue:'从外侧可见楼数出发，想想最高数字 9 和前排高楼能放在哪里。',
  two_string_kite:'分别在行与列里找同一数字的双位置强链，看它们是否在同一宫相接。',
  crane:'从同一个数字的相接双候选强链出发，检查两个自由端点的共同可见格。',
  empty_rectangle:'找某个宫内该数字形成空矩形的结构，再搭配外部强链接排查交点。',
  sue_de_coq:'观察宫与行/列的交界格，看看两侧有没有互补的双候选或三候选翼格。',
  als_xy_wing:'找两组“多一候选”的准锁定集，先定位它们的受限公共候选，再看另一公共数字。',
  als_xy_chain:'把相邻的准锁定集用受限公共候选连成一串，检查首尾共有数字的交集。',
  death_blossom:'找一个中心格，看看它的每个候选是否分别带动一个准锁定集指向同一数字。',
  unique_rectangle:'确认题目唯一解的前提下，观察四格是否接近可互换的致命矩形。',
  bug_plus_one:'几乎所有空格都只剩两个候选吗？找出唯一的多候选格避开二义性。',
  simple_coloring:'把同一数字的强链交替染成两种颜色，检查是否出现同色冲突或双色陷阱。',
  medusa_3d:'沿跨数字的强链交替染色，排查同一色矛盾或被双色同时排除的候选。',
  medusa_wrap:'沿强链交替染色，检查是否有同色候选互相看见并导致该颜色全部淘汰。',
  medusa_trap:'沿强链交替染色，找同时看见蓝、紫两色且互相排斥的目标候选。',
  x_chain:'聚焦同一个数字，沿强弱链接交替走出去，看两端共同能看见哪一格。',
  xy_chain:'从双候选格出发交替传递真假，看链首链尾能否锁定同一个尾数。',
  kropki:'白点两端相差一，黑点两端的比为 1∶2。逐一检查另一端是否能配对。',
  xv:'V 的两格之和为 5，X 的两格之和为 10，检查另一端能配哪些数字。',
  anti_xv:'相邻两格之和不能为 5 或 10，划掉会让和等于 5 或 10 的配对。',
  renban:'整条线是一组连续且不重复的数字，看看已填数限制了哪些上下界。',
  whisper:'相邻两格之差至少为 5，低数字（1–4）和高数字（6–9）需要交替出现，留意 5。',
  reverse_whisper:'相邻两格差值必须小于 5，检查两端数字是否相距过远。',
  entropic:'每连续三格都要各占低（1–3）、中（4–6）、高（7–9）区间各一个。',
  modular:'每连续三格对 3 的余数（1/4/7、2/5/8、3/6/9）必须各出现一次。',
  between:'夹心线中间的数必须严格介于两端数字之间，先看两端能否拉出足够间隔。',
  region_sum:'按宫界分段后每段之和相同，先从最短或已知最多的那一段推算总和。',
  palindrome:'从线两端对称向中间看，对应的两格必须填写相同数字。',
  parity:'圆圈只能填奇数，方块只能填偶数。',
  odd:'这一格只能填写奇数。',
  even:'这一格只能填写偶数。',
  parity_line:'相邻两格必须一奇一偶交替排列。',
  zipline:'距中心等距的一对格之和等于中心格数字，先看中心上限。',
  prime_sum:'相连两格的数字之和必须为质数（2、3、5、7、11、13、17）。',
  anti_king:'斜向相邻的两格不能重复相同数字。',
  anti_knight:'马步相距的两格不能重复相同数字。',
  anti_knight_anchors:'以棋马标记为起点，排查它马步可达的格能否重复该数字。',
  anti_whisper_anchors:'灰格锚点与正交邻格之差必须小于 5，先看大数或小数邻格。',
  anti_kropki_black:'没有黑点的正交相邻两格不能成 1∶2 比例。',
  lava:'岩浆格与正交相邻格至少相差 2，排除相邻整数。',
  shadow_lower:'比较暗格与指定邻格的大小，它必须严格更小。',
  greater_neighbors:'这一格必须比它指定的所有邻格都大。',
  magic_square:'三阶魔方阵每行、每列、主对角线之和都是 15，先留意中心格 5。',
  crystal_cage:'核对晶体笼里每一行或每一列分组的目标总和。',
  inequality:'不等号尖端指向较小数，沿着不等链推算上下界。',
  clone:'克隆区域对应位置的数字必须完全相同。',
  indexing_rows:'把该行 X 列的数字 Y 读成“第 Y 列填 X”的互换关系。',
  x_sums:'首格的数字决定了要从这一侧累加几格，看看候选长度能否凑出线索总和。',
  sandwich:'先锁定 1 和 9 的位置，再计算夹在它们之间的数字之和。',
  ambiguous_thermo:'温度计没画圆头，但整条线只能单调递增或单调递减，不能中途拐弯。',
  thermo_unknown:'温度计没画圆头，但整条线只能单调递增或单调递减，不能中途拐弯。',
  reverse_thermo:'从圆头向末端严格递减，逐格收窄上下限。',
  aic:'从一个候选成立出发，交替沿弱链接与强链接推导，检查能否推出矛盾。',
  peer_elimination:'逐一排查同行、同列、同宫里已经填入的数字，把它们从候选里划去。',
  search_contradiction:'可以展开「看推导」逐步检验反证假设和它的后续影响。'
};

// Never expose a proof, placement flag or removal chip in the first three views.
export function guideView(data,method,cols,stage){
  if(stage===4)return data;
  const row=Math.floor(data.target/cols)+1;
  const col=data.target%cols+1;
  const lo=Math.floor((col-1)/3)*3+1;
  const hall=method==='map_throne'&&cols===50;
  const area=hall?'王座厅内第 '+(row-4)+' 行':data.location?.area||'第 '+row+' 行，第 '+lo+(lo===cols?'':' 至 '+Math.min(cols,lo+2))+' 列';
  const sources=stage===3?data.sources:[];
  const promptKey=method==='skyscraper'&&data.title?.startsWith('摩天楼可见数')?'skyline_clue':method;
  const title=stage===1?'先看哪里':(promptKey==='skyline_clue'?TECHNIQUES.skyline_clue:TECHNIQUES[method])||data.title.split(' · ')[0];
  const description=stage===1?'先观察'+area+'附近的空格和线索。':
    stage===2?area+'。'+(data.guidePrompt||prompts[promptKey]||'试着用这项技巧缩小这一带的候选范围。'):
    hall?'重点看 '+throneCell(data.target)+'。'+(sources.length?'结合绿色标出的依据格，检查哪些数字仍然可行。':'检查这个格子的候选数。'):
    method==='map_reward'?'首领格位于 '+(data.location?.label||cellName(data.target,cols))+'。查看奖励后，用提示+填入。':
    '重点看 '+(data.location?.label||cellName(data.target,cols))+'。'+(sources.length?
      '结合绿色依据格 '+sources.slice(0,6).map(i=>cellName(i,cols)).join('、')+
      (sources.length>6?' 等':'')+'，判断哪些候选仍然可行。':'结合题面限制，检查这个格子的候选数。');
  return {title,description,candidates:'',sources,target:stage===3?data.target:-1,
    affectedCells:[],removed:[],proof:null,concealed:true};
}
