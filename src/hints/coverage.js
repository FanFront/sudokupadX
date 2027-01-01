// Source-of-truth coverage ledger for the four original adventure games.
// A numeric Sudoku deduction can remain valid when another constraint is
// missing, but it must NOT be advertised as complete variant-aware solving.
// Entries are keyed to the bundled catalog, not translated display titles.
const CERTIFIED=[
  'boss-boss-stalking-the-freezer',
  'boss-boss-through-the-ringer',
  'boss-boss-a-nights-tale',
  'boss-boss-saving-grace',
  'boss-boss-bone-constrictor',
  'boss-boss-hot-cuisine',
  'super-linked-dxr2zdfldv',
  'super-linked-7asln8p2u1',
  'super-linked-hf8r43jwsj',
  'boss-boss-the-witching-hour',
  'boss-boss-fantasy-footwork',
  'boss-boss-in10sity',
  'boss-boss-big-little-lines',
  'boss-boss-clones-quad',
  'boss-84lyno986x','boss-mtrhhm8g95',
  'boss-vmp8mhugbr','boss-ofvhfxebg3','super-linked-u6cj0y3fzy',
  'boss-qs2zx7uynr','boss-xu2ai5oymi',
  'boss-6cn54q09sv','boss-frudzw3n73','boss-ny34cxleh8',
  'super-linked-hfyjv8jqr5',
  'super-linked-1hh6q5xl6l','super-linked-qfnpbofkiq',
  'super-linked-70qpd43i45','super-linked-f4c9vuptqj',
  'super-linked-gnp7aga2sx','super-linked-swxudk82v1',
  'super-linked-kt6bb0wm0k','super-linked-lzer9x4edb',
  'super-linked-jo12qmyc5v','super-linked-80kqa7jo0h',
  'super-linked-y4o6cjk9ao','super-linked-vaz2rx345r'
];
const GAPS={
  'digits-of-despair':['跨维通道数填方、王座厅特殊区域','部分颠倒线索、巡游线与红线','地图外含 0 的算术及剧情机关'],
  'lineage-of-logic':['全地图交互与剧情相关的动态解谜状态'],
  'prologue-empty-house':['序章多阶段教学地图与动态迷雾相关的完整提示推理约束'],
  'super-sudokoid-1':['全地图关联线索、动态状态和特殊区域的完整一致性'],
  'super-sudokoid-2':['全地图关联线索、动态状态和特殊区域的完整一致性'],
  'super-sudokoid-3':['全地图关联线索、动态状态、自定义机关和特殊区域的完整一致性'],
  'super-linked-gki2tzedpo':['异次元重叠区域、动态迷雾及自定义机关规则'],
  'super-linked-diei7e0olm':['积木拼接入侵终端及无斜向自触规则'],
  'super-linked-48uyoozlg4':['积木拼接入侵终端及格纹方块隔离规则'],
  'super-linked-m387mc084g':['积木拼接入侵终端及绿块相邻差值规则'],
  'super-linked-15h9cvbywc':['积木拼接入侵终端及方块箭头求和规则'],
  'super-linked-ttgfny2as2':['积木拼接入侵终端及隐藏蓝块数字规则'],
  'super-linked-oaee5n4coc':['跨图解锁的未知反应堆规则'],
  'super-linked-1fq2gbvu63':['下方相邻格须存在更大数字约束'],
  'super-linked-mbqjci2spq':['怪物弱点双倍伤害八邻域求和规则'],
  'super-linked-09aox4zvl5':['墙地分区、应急灯照明及最短逃生路径规则'],
  'super-linked-5knl5s3z47':['分离九宫与奇长拉链滑球槽连接布局'],
  'super-linked-xvo9bzx94l':['未知类型的区域和/低语/温度计 DNA 线'],
  'super-linked-3b40g6nmkf':['五连方重叠拼宫、双星战与隐藏运输线'],
  'super-linked-47ciblb1ub':['外部激光炮指示重复距离规则'],
  'super-linked-nn2y5pgny0':['质数序号格按宫求和为互异质数'],
  'super-linked-zh63crq9ja':['反 XV 及冰块滑行避坑路径规则'],
  'super-linked-hlimex1v1y':['隐藏低语闭合回路及宫内分段计数'],
  'super-linked-0377lhc11j':['六面立方体折叠跨面互补及非连续反王步'],
  'super-linked-5ggs59x9a8':['三纪元移位、跨时空路径与反弹连续数线'],
  'super-linked-yid2mll0q4':['每行/列/宫腐化归零格及触手/不等号约束'],
  'super-linked-n4c0dem40c':['多层母脑变形及盘面动态结构'],
  'super-linked-64c4lkb5ss':['奇偶双蛇','蛇邻域计数'],
  'super-linked-bpij5pdi3x':['未知屏障线机制'],
  'super-linked-dz1iu0r3tl':['九宫照片旋转复位','关联规则的动态匹配'],
  'super-linked-gidcd5jrz7':['未知屏障线机制']
};
export const ADVENTURE_HINT_COVERAGE=Object.freeze(Object.fromEntries([
  ...CERTIFIED.map(id=>[id,Object.freeze({status:'certified',unmodelled:[]})]),
  ...Object.entries(GAPS).map(([id,unmodelled])=>
    [id,Object.freeze({status:'partial',unmodelled:Object.freeze(unmodelled)})])
]));
export function adventureHintCoverage(id){
  return typeof id==='string'?ADVENTURE_HINT_COVERAGE[id]||null:null;
}
