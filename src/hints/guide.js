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
  lineage_reward:'这处挑战已揭示。按支线已通关处理，领取奖励后继续探索。',
  map_reward:'已揭开的首领格默认已通关，查看奖励数字后即可继续探索。',
  map_eye:'顺着箭头看相邻分区。前面的高数字会遮住哪些格？',
  map_book:'先看书本在本区的列号，再把格内数字当作列号，在同一行找对应格。',
  map_coins:'数一数已经找到的同号硬币，哪些数字已经达到数量上限？',
  missile:'把箭尖算作第 1 格，沿箭头向前走。斜撞一面墙就反弹，正撞或撞角就停下。圆圈的数能走这么远吗？',
  hot_arrow:'墙格和两个箭杆格都要加 1。把两边共有的 1 抵消后，看看墙格比两个箭杆数字的和大多少。',
  hot_sandwich:'先找 1 和 9 可以落在哪里。中间每多一格，除了格内数字，还要多算 1。',
  recipe_sum:'暂时不指定配料数字，先找出两端都留有空位、总和又符合线索的连续区间。',
  snake:'从头尾和必经格出发，检查哪些走法会造成分叉、自接触或同组可用数字不足。',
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
  locked_candidate:'检查某个数字的所有落点是否都在两个区域的交集内。',
  kropki:'白点两端相差一，黑点两端的比为 1∶2。逐一检查另一端是否能配对。',
  aic:'从一个候选成立出发，交替沿弱链接与强链接推导，检查能否推出矛盾。'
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
  const title=stage===1?'先看哪里':TECHNIQUES[method]||data.title.split(' · ')[0];
  const description=stage===1?'先观察'+area+'附近的空格和线索。':
    stage===2?area+'。'+(data.guidePrompt||prompts[method]||'试着用这项技巧缩小这一带的候选范围。'):
    hall?'重点看 '+throneCell(data.target)+'。'+(sources.length?'结合绿色标出的依据格，检查哪些数字仍然可行。':'检查这个格子的候选数。'):
    method==='map_reward'?'首领格位于 '+(data.location?.label||cellName(data.target,cols))+'。查看奖励后，用提示+填入。':
    '重点看 '+(data.location?.label||cellName(data.target,cols))+'。'+(sources.length?
      '结合绿色依据格 '+sources.slice(0,6).map(i=>cellName(i,cols)).join('、')+
      (sources.length>6?' 等':'')+'，判断哪些候选仍然可行。':'结合题面限制，检查这个格子的候选数。');
  return {title,description,candidates:'',sources,target:stage===3?data.target:-1,
    affectedCells:[],removed:[],proof:null,concealed:true};
}
