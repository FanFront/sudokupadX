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
function move(solution,cell,d,label,steps,summary){
  if(solution[cell]!==1<<(d-1))return;
  const conclusion=steps.at(-1).text;
  return {method:'map_throne',cell,guidePrompt:'先看「'+label+'」。',level:4,adventure:true,placement:true,before:[],removed:[],
    sources:[...new Set(steps.flatMap(s=>s.cells))].filter(i=>i!==cell),remaining:[d],
    reason:summary||steps.map(s=>s.text).join(''),walks:[{region:[cell],label,steps,conclusion}]};
}

export function whisperDigit(read,solution){
  if(read(689)==null)return move(solution,689,6,'下中宫的 6',[
    step([538,589,640,591,493],'从 R7C4 的 2～4 出发，耳语高低交替。跳过宫外的 R7C8，五格依次是低、高、低、高、低，末端 R6C9 不超过 4。'),
    step([493,487,488,490],'R6C9 的书本只能填 3 或 4，说明第六行的 9 在第 3 或 4 列。箭头圆头 R6C6 至多是 8。'),
    step([590,640,690,490],'竖箭三格都不能填 6，否则至少要 6＋1＋2＝9。'),
    step([640,635,589,591],'R9C6 的书本不能指向空白的第 1 列，至少是 2。耳语两侧都至少是 7，也不能填 6。'),
    step([640,639,641,643,544,691],'书本 R9C6 至多是 4，本行的 6 只能在前四列。排除 R9C5、R9C7、R9C9。因 R7C10 留空，红线让 R10C7 等于 R9C9，也排除。'),
    step([689],'下中宫只剩 R10C5 能填 6。')
  ],'找下中宫的 6。竖箭三格放不下 6，耳语两端至少是 7，书本和右下红线又排除了右下角及第九行。只剩 R10C5。');
  if(read(637)==null)return move(solution,637,6,'左下红线',[
    step([536,637,689],'R7C2 在宫外，红线这一对只剩 R10C5。中心 R9C3 与它相等，填 6。')
  ]);
  if(read(640)==null)return move(solution,640,3,'书本指向',[
    step([637,640],'第九行的 6 在第 3 列。第 6 列的书本 R9C6 填 3。')
  ]);
  if(read(490)==null)return move(solution,490,8,'竖箭凑和',[
    step([493,487,488,490],'R6C9 的书本在耳语低位，只能指向第 3 或 4 列，所以圆头不是 9。'),
    step([689,439,490],'短箭让圆头等于 R5C5。第五列已有 6，所以圆头也不是 6。'),
    step([590,640,690,490],'三格中已有 3。另两格最小是 1、2，合计才 6。要增大只能把 2 换成至少 4，合计至少 8。因此 R6C6 填 8。')
  ]);
  if(read(439)==null)return move(solution,439,8,'短箭同数',[
    step([490,439],'左上短箭只有一格，R5C5 等于圆头 R6C6，填 8。')
  ]);
  if(read(589)==null)return move(solution,589,9,'耳语跨五',[
    step([538,589,640],'R8C5 在耳语高位，与 R9C6 的 3 至少差 5，只能是 8 或 9。'),
    step([439,589],'第五列已有 8，R8C5 填 9。')
  ]);
  if(read(591)==null)return move(solution,591,8,'耳语另一侧',[
    step([640,591,589],'R8C7 也要与 3 相差至少 5。同行已有 9，所以 R8C7 填 8。')
  ]);
  if(read(493)==null)return move(solution,493,3,'耳语末端',[
    step([591,542,493],'R7C8 在宫外。R6C9 与 8 至少差 5，至多是 3。书本又不能指向空白的前两列，所以填 3。')
  ]);
  if(read(487)==null)return move(solution,487,9,'第六行的 9',[
    step([493,487],'第 9 列的书本填了 3，第六行的 9 就在第 3 列，R6C3 填 9。')
  ]);
  if(read(488)==null)return move(solution,488,6,'左中宫的 6',[
    step([637,689,437,439,487,489,537,539],'第 3、5 列已有 6。左中宫的 6 只能在第 4 列。'),
    step([438,487,538,488],'R5C4 和 R7C4 与 9 在耳语线上相邻，都不超过 4。只剩 R6C4 能填 6。')
  ]);
}

// This exclusion is independent of the top-right offset. Keep it
// available when entering the guide halfway through a saved game.
const noFour=[
  step([586,637,688],'若 R8C2 是 4，左下红线凑 6，R10C4 就是 2。'),
  step([490,640,590,690,586],'竖箭另外两格合计 5，不能再用 3，只能是 1 和 4。第八行已有 4，所以 R8C6 是 1，R10C6 是 4。'),
  step([586,590,593,594,493],'第八行已有 1 和 4，黑点只能配 3 和 6。第九列已有 3，所以 R8C10 是 3。'),
  step([594,692,643,544,691,690,689,591,589],'右下红线给出 R10C7＝R9C9＝3＋R10C8。它大于 3，同行排除 4、6，同宫排除 8、9，只剩 5 或 7。'),
];
const lockTwo=step([590,640,690,390,440,491,492,490,240,290,340],'竖箭三格是 1、3、4。温度计上两格至少是 3 和 4，圆头是 8。第六列的 2 只能在上中宫。');

export function cornerDigit(read,solution){
  if(read(539)==null)return move(solution,539,1,'左下红线的两对数',[
    step([539,538,487,490,588,488],'R7C5 小于 R7C4，后者与 9 相差至少 5。所以 R7C5 只可能是 1、2、3。若填 2，斜箭另一格 R8C4 就是 6，与 R6C4 重复。'),
    step([539,538,588,586,688,637],'若填 3，R7C4 必为 4，R8C4 为 5。左下红线两端同宫，凑 6 不能用 5，只剩 2 和 4。第四列已有 4，所以 R8C2 填 4、R10C4 填 2。'),
    ...noFour.slice(1),
    step([691,594,692,688,690,539],'减去 3，R10C8 需要 2 或 4，第十行却已用完这两个数。因此排除 3，R7C5 填 1。')
  ],'R7C5 小于 4。填 2 会让第四列重复 6，填 3 会逼出 R8C2＝4，使右下红线无数可填。只剩 1。');
  if(read(588)==null)return move(solution,588,7,'斜箭补数',[
    step([490,539,588],'斜箭两格合计 8，减去 R7C5 的 1，R8C4 填 7。')
  ]);
  if(read(337)==null)return move(solution,337,3,'左上红线的中心',[
    step([337,436,289,439,539,589,689],'R5C2 在宫外，所以 R3C3＝R2C5。第五列已有 8、1、9、6，两格只剩 2、3、4、5、7。'),
    step([487,438,538,488,337,289],'左中宫第四列是 6 和两个与 9 相邻的耳语低位。5 和 7 都得放在第 3 或 5 列。两列各用同一个红线数字，因此这个数字不能是 5 或 7。'),
    lockTwo,
    step([240,290,340,288,289,337],'上中宫的 2 被锁在第六列，R2C4 和 R2C5 都不能填 2。红线中心还剩 3、4。'),
    step([439,489,493,539,589,639,640,689,288],'第五列已填的格子没有 3，R6C5 和 R9C5 又都同行见 3。第五列的 3 只能在上中宫，排除 R2C4 的 3。'),
    step([337,288,386,387,637],'若中心是 4，R2C4 不能是 2、3，只能是 1。R4C2 就是 3，黑点迫使 R4C3 填 6，与 R9C3 重复。所以 R3C3 填 3。')
  ],'红线让 R3C3 和 R2C5 相等。左中宫要放 5、7，上中宫锁住 2、3。若中心是 4，黑点会让第三列重复 6。因此填 3。');
  if(read(289)==null)return move(solution,289,3,'红线单端',[
    step([337,436,289],'R5C2 在宫外，R2C5 等于中心 R3C3，填 3。')
  ]);
  if(read(288)==null)return move(solution,288,1,'把 3 拆成两份',[
    lockTwo,step([288,337,386],'R2C4 与 R4C2 合计 3。上中宫的 2 在第六列，R2C4 填 1。')
  ]);
  if(read(386)==null)return move(solution,386,2,'红线补数',[
    step([337,288,386],'R3C3 的 3 减去 R2C4 的 1，R4C2 填 2。')
  ]);
  if(read(586)==null)return move(solution,586,1,'回看左下红线',[
    step([637,586,688,386,288],'两端同宫，凑 6 只能用 1、5 或 2、4。第二列已有 2，第四列已有 1，R8C2 只能是 1 或 4。'),
    ...noFour,step([691,594,692,688,690,586],'减去 3，R10C8 需要 2 或 4，第十行却已用完这两个数。因此排除 4，R8C2 填 1。')
  ],'R8C2 只剩 1 或 4。填 4 会让右下红线无数可填。因此 R8C2 填 1。');
  if(read(688)==null)return move(solution,688,5,'左下红线补数',[
    step([637,586,688],'左下中心是 6，减去 R8C2 的 1，R10C4 填 5。')
  ]);
  if(read(590)==null)return move(solution,590,4,'竖箭的两端',[
    step([490,640,590,690,586],'竖箭扣除 3 后还差 5。不能重复 3，只能用 1 和 4。第八行已有 1，R8C6 填 4。')
  ]);
  if(read(690)==null)return move(solution,690,1,'竖箭补数',[
    step([490,590,640,690],'8 减去 4 和 3，R10C6 填 1。')
  ]);
  if(read(594)==null)return move(solution,594,3,'右下黑点',[
    step([586,590,593,594,493],'第八行已有 1、4，黑点只剩 3 和 6。第九列已有 3，R8C10 填 3。')
  ]);
  if(read(691)==null)return move(solution,691,7,'右下红线的和',[
    step([544,691,643,594,692],'R7C10 在宫外，故 R10C7＝R9C9＝3＋R10C8。'),
    step([690,688,689,589,591,691,692],'和大于 3，同行排除 5、6，同宫排除 8、9。若为 4，R10C8 就与同行的 1 重复。R10C7 填 7。')
  ]);
  if(read(692)==null)return move(solution,692,4,'右下红线补数',[
    step([691,643,594,692],'右下中心等于 R10C7 的 7，减去 R8C10 的 3，R10C8 填 4。')
  ]);
  if(read(387)==null)return move(solution,387,1,'第三列的 1',[
    step([539,586,287,337,387,288],'左中宫和左下宫已有 1，第三列的 1 要在左上宫。第二行已有 1，R3C3 是 3，R4C3 填 1。')
  ]);
}

export const rightTurn={
  label:'右上红线与第八列',
  evidence:'观察右上红线在第二行的两端。先看空掉两端会怎样，再看只空一端。',
  summary:'若右上宫从第 9 列开始，右中宫会出现两个相同的数。若从第 8 列开始，耳语要求 R4C8 不超过 4，但 1～4 都被排除。只能从第 7 列开始。',
  steps:[
    step([291,292,343,394,444],'若从第 9 列开始，R2C7、R2C8 都空。两条红线会让 R4C10、R5C10 都等于 R3C9，同列重复。'),
    step([292,394,386,387,493],'若从第 8 列开始，R2C8 有数。R4C10 同行见 1、2，同宫见 3，所以至少是 4。'),
    step([292,394,343,392],'红线中心 R3C9＝R2C8＋R4C10，至少是 5。耳语要求 R4C8 与它至少差 5，R4C8 只能在 1～4 中。'),
    step([392,387,386,692],'第四行已有 1、2，第八列已有 4。R4C8 只剩 3。'),
    step([242,292,342,493,594,392],'但第 9、10 列都已有 3，右上宫的 3 只能放在第 8 列。R4C8 不能再填 3，因此也排除这个起点。'),
    step([241,242,243],'上中宫止于第 6 列。排除第 8、9 列后，右上宫只能从 R1C7 开始。')
  ]
};

// Use the visible red line and the three record heights, independent
// of the order in which the player filled the surrounding cells.
export function lookoutDigit(read,solution){
  const has=(...cells)=>cells.every(i=>read(i)!=null);
  if(read(593)==null&&has(594,493))return move(solution,593,6,'黑点的两倍',[
    step([594,593],'黑点一端是 3，另一端只能是它的两倍，R8C9 填 6。')
  ]);
  if(read(643)==null&&has(691))return move(solution,643,7,'红线的单端',[
    step([544,691,643],'R7C10 在宫外。右下红线只剩 R10C7，中心 R9C9 也填 7。')
  ]);
  if(!has(386,387,493,288,289))return;
  const base=step([394,387,386,493],'R4C10 同行已有 1、2，同宫已有 3，所以至少是 4。');
  if(read(292)==null&&has(692,592))return move(solution,292,2,'红线留给第二行多少',[
    base,
    step([343,394,292],'两端合计最多 9，留给 R2C8 的最多是 5。'),
    step([292,288,289,692,592],'同行排除 1、3，同列排除 4、5，R2C8 填 2。')
  ]);
  if(read(492)==null&&has(292,592,692,487,488,490,493))return move(solution,492,1,'温度计的起点',[
    step([487,488,490,493,492],'第六行已有 9、6、8、3。温度计起点还要留出三个更大的数，所以至多是 6，只剩 1、2、4、5。'),
    step([292,692,592,492],'第八列已有 2、4、5，R6C8 填 1。')
  ]);
  if(!has(292,593,643,439,487,490,594,644))return;
  if(read(394)==null)return move(solution,394,6,'从上看第十列',[
    base,
    step([292,394,343,593,643],'红线中心是 R4C10 加 2，至少是 6。第九列已有 6、7，中心只剩 8 或 9，故 R4C10 是 6 或 7。'),
    step([194,394,444,494,594,644,694],'从上看必须三次刷新高度。第一格后面还要有两个依次增大的数。'),
    step([394,444,439,494,490,594,644,694],'若第一格是 7，后面必须依次看到 8 和 9。第五、六行已有 8，再往下是 3 和 1，只剩最后一格，不够放两个数。'),
    step([394],'所以第一格 R4C10 填 6。')
  ],'红线把 R4C10 限在 6、7。若从 7 开始，后面必须先看到 8 再看到 9，但 8 最早也只能放在最后。故填 6。');
  if(read(343)==null)return move(solution,343,8,'红线两端相加',[
    step([292,394,343],'R2C8 和 R4C10 分别是 2 和 6，红线中心 R3C9 填 8。')
  ]);
  if(read(694)==null)return move(solution,694,9,'视线的最高点',[
    step([194,394,444,494,439,490],'从 6 开始还要看见两次新高。第五、六行都有 8，所以这两格中只能先看到 7，若先看到 9 就没有第三次了。'),
    step([594,644,694,591],'后面是 3、1 和最后一格。最后一格要超过 7，同宫已有 8，R10C10 填 9。')
  ]);
  if(read(494)==null)return move(solution,494,7,'视线的中间高度',[
    step([194,394,444,494,594,644,694,439,490],'从 6 到最后的 9 之间还得看见一个新高。第五、六行已有 8，只能是 7。'),
    step([343,291,444,288,494],'若 R5C10 是 7，红线另一端 R2C7 就是 1，与 R2C4 重复。所以 R6C10 填 7。')
  ]);
  if(read(392)==null)return move(solution,392,3,'耳语的低位',[
    step([343,392,387,386],'与 8 相差至少 5，只能填 1、2 或 3。第四行已有 1、2，R4C8 填 3。')
  ]);
  if(read(441)==null)return move(solution,441,9,'耳语的高位',[
    step([392,441,439],'与 3 相差至少 5，只能填 8 或 9。第五行已有 8，R5C7 填 9。')
  ]);
  if(read(444)==null&&has(291))return move(solution,444,2,'红线补数',[
    step([343,291,444],'红线中心 8 减去 R2C7 的 6，R5C10 填 2。')
  ]);
  if(read(336)==null&&has(340))return move(solution,336,6,'书本指向',[
    step([340,336],'第六列的书本填了 2，所以这一行的 6 在第二列，R3C2 填 6。')
  ]);
  if(read(286)==null&&has(287,290,291,293))return move(solution,286,8,'从左看第二行',[
    step([285,286,287,288,289,290,291,292,293],'第二行只剩 7 和 8。若先看见 8，之后只有 9 更高，无法看到三格。因此先 7 后 8，R2C2 填 8。')
  ]);
}
