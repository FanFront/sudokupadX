// All coordinates are on the 50-column map. The deductions below use
// only the five common boxes and the three visible lookout clues.
// In particular neither top offset affects the two book indices in R6.
const step=(cells,text)=>({kind:'deduction',cells,text});
const lowTurn=[
  step([546,539,538,537],'第七行从右看，三格都要看见。所以 R7C5 ＜ R7C4 ＜ R7C3，中间的 R7C4 至少是 2。'),
  step([487,485,486,438,538],'R6C3 的书本只能指向第 3 列或更右，所以至少是 3。两侧都要与它相差至少 5。若书本填 3 或 4，两侧都至少是 8；若填 6～9，两侧都不超过 4。'),
  step([438,538,537],'若两格是 8 和 9，同宫的 R7C3 就不可能比 R7C4 更大。所以 R7C4 只能是 2～4。')
];

export const lowerTurn={
  label:'看耳语线的转折',
  summary:'第七行的视线和同宫耳语把 R7C4 限在 2～4。竖箭上的 R9C6 至多是 6。两格最多差 4，耳语不能直接相连，所以中间的 R8C5 必须有数。',
  evidence:'先看第七行的三个数。中间那格既要比左边小，又在耳语线上。',
  steps:[...lowTurn,
    step([490,540,590,640,690,740],'竖箭有三个不同的正数，合计最多 9。即使另外两格只用 1 和 2，R9C6 也至多是 6。'),
    step([538,589,640],'若跳过 R8C5，耳语会让 R7C4 和 R9C6 直接相邻，差至少 5。一个是 2～4，另一个是 1～6，最多只差 4。'),
    step([539,589,640,689,691],'所以 R8C5 必须有数。上面是左中宫，下面还要盖住 R10C5 和 R10C7，下中宫正好占第 8～10 行、第 5～7 列。')
  ]
};

export const upperTurn={
  label:'用三个 8 定上排',
  summary:'第 5、6、7 列都已有 8，上中宫必须往左占到第 4 列。左上宫就只能占第 1～3 列。',
  evidence:'看第 5、6、7 列已经填好的三个 8。上中宫还能往右移吗？',
  steps:[
    step([490,591,439],'R6C6、R8C7 和 R5C5 都是 8。第 5、6、7 列都不能再放 8。'),
    step([239,240,241,238],'上中宫要盖住 R2C5 和 R3C6。若占第 5～7 列，整宫就放不下 8。因此它要向左移，占第 4～6 列。'),
    step([288,386,387,285],'左上宫要盖住第四行黑点，又不能与上中宫在第 4 列重叠。它只能占第 1～3 列、第 2～4 行。')
  ]
};

// Work on one house or relation at a time. The normal solver checks the
// conclusion against the current board before any move is offered.
export function whisperDigit(read,solution){
  function move(cell,d,label,steps,summary){
    if(solution[cell]!==1<<(d-1))return;
    const conclusion=steps.at(-1).text;
    return {method:'map_throne',cell,guidePrompt:'先看「'+label+'」。',level:4,adventure:true,placement:true,before:[],removed:[],
      sources:[...new Set(steps.flatMap(s=>s.cells))].filter(i=>i!==cell),remaining:[d],
      reason:summary||steps.map(s=>s.text).join(''),walks:[{region:[cell],label,steps,conclusion}]};
  }
  if(read(689)==null)return move(689,6,'下中宫的 6',[
    step([538,589,640,591,493],'从 R7C4 的 2～4 出发，耳语高低交替。跳过宫外的 R7C8，五格依次是低、高、低、高、低，末端 R6C9 不超过 4。'),
    step([493,487,488,490],'R6C9 的书本只能填 3 或 4，说明第六行的 9 在第 3 或 4 列。箭头圆头 R6C6 至多是 8。'),
    step([590,640,690,490],'竖箭三格都不能填 6，否则至少要 6＋1＋2＝9。'),
    step([640,635,589,591],'R9C6 的书本不能指向空白的第 1 列，至少是 2。耳语两侧都至少是 7，也不能填 6。'),
    step([640,639,641,643,544,691],'书本 R9C6 至多是 4，本行的 6 只能在前四列。排除 R9C5、R9C7、R9C9。因 R7C10 留空，红线让 R10C7 等于 R9C9，也排除。'),
    step([689],'下中宫只剩 R10C5 能填 6。')
  ],'找下中宫的 6。竖箭三格放不下 6，耳语两端至少是 7，书本和右下红线又排除了右下角及第九行。只剩 R10C5。');
  if(read(637)==null)return move(637,6,'左下红线',[
    step([536,637,689],'R7C2 在宫外，红线这一对只剩 R10C5。中心 R9C3 与它相等，填 6。')
  ]);
  if(read(640)==null)return move(640,3,'书本指向',[
    step([637,640],'第九行的 6 在第 3 列。第 6 列的书本 R9C6 填 3。')
  ]);
  if(read(490)==null)return move(490,8,'竖箭凑和',[
    step([493,487,488,490],'R6C9 的书本在耳语低位，只能指向第 3 或 4 列，所以圆头不是 9。'),
    step([689,439,490],'短箭让圆头等于 R5C5。第五列已有 6，所以圆头也不是 6。'),
    step([590,640,690,490],'三格中已有 3。另两格最小是 1、2，合计才 6。要增大只能把 2 换成至少 4，合计至少 8。因此 R6C6 填 8。')
  ]);
  if(read(439)==null)return move(439,8,'短箭同数',[
    step([490,439],'左上短箭只有一格，R5C5 等于圆头 R6C6，填 8。')
  ]);
  if(read(589)==null)return move(589,9,'耳语跨五',[
    step([538,589,640],'R8C5 在耳语高位，与 R9C6 的 3 至少差 5，只能是 8 或 9。'),
    step([439,589],'第五列已有 8，R8C5 填 9。')
  ]);
  if(read(591)==null)return move(591,8,'耳语另一侧',[
    step([640,591,589],'R8C7 也要与 3 相差至少 5。同行已有 9，所以 R8C7 填 8。')
  ]);
  if(read(493)==null)return move(493,3,'耳语末端',[
    step([591,542,493],'R7C8 在宫外。R6C9 与 8 至少差 5，至多是 3。书本又不能指向空白的前两列，所以填 3。')
  ]);
  if(read(487)==null)return move(487,9,'第六行的 9',[
    step([493,487],'第 9 列的书本填了 3，第六行的 9 就在第 3 列，R6C3 填 9。')
  ]);
  if(read(488)==null)return move(488,6,'左中宫的 6',[
    step([637,689,437,439,487,489,537,539],'第 3、5 列已有 6。左中宫的 6 只能在第 4 列。'),
    step([438,487,538,488],'R5C4 和 R7C4 与 9 在耳语线上相邻，都不超过 4。只剩 R6C4 能填 6。')
  ]);
}
