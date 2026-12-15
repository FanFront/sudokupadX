// The nine boss rewards are fixed items on this edition of the overworld.
// No other digit is available here. In particular the legend icon is not
// a boss, and the secret passage reward lies outside a Sudoku sector.
const rewards=[
  [1309,3],[1764,1],[1126,8],[1009,2],[1335,9],
  [1879,5],[1142,4],[666,7],[478,6]
];

export function mapReward(puzzle,progress){
  if(progress.entryId!=='digits-of-despair'||puzzle.rows!==40||puzzle.cols!==50||
    !puzzle.hintConstraints?.some(r=>r.type==='map_grid'))return null;
  for(const [cell,digit] of rewards){
    if(progress.visible?.[cell]!==true||progress.cells[cell]?.value!=null||
      puzzle.cells[cell]?.given!=null)continue;
    return {status:'step',level:1,step:{method:'map_reward',cell,level:1,
      before:[],remaining:[digit],removed:[],sources:[],placement:true,adventure:true,
      reason:'首领格已揭开，大地图默认视为已通关。这里使用首领奖励数字，填入后可继续探索。'}};
  }
  return null;
}
