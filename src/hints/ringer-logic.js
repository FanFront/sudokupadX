// Clue projections for Through the Ringer. These consume the player's
// established digits in order. The full solver independently checks each edit.
const name=i=>'R'+(1+Math.floor(i/9))+'C'+(1+i%9);
const page=(cells,text,...traces)=>({kind:'deduction',cells,text,traces});
const deductions=[];
function add(cell,digit,label,guidePrompt,...steps){
  deductions.push({cell,digit,label,guidePrompt,steps});
}
const upper=[32,23,14],lower=[48,57,66,75];
add(14,6,'两对等值格','沿中央宫两支竖直抓钩找落点，再检查第 4 列。',
  page([32,14,31,48,75,49],'两支抓钩分别走 2 格和 3 格。上面一对 R2C6＝R4C5，下面一对 R9C4＝R6C5。',upper,lower),
  page([14,31,3,12,21,30,39,48],'上面这对的数字不能再出现在上中宫或中央宫的第 4 列。中央宫已有 1、2、3，所以它至少为 4。'),
  page([75,49,31,66,57],'R9C4 等于 R6C5，与同宫的 R4C5 不同。R8C4 是 2，也不行。',lower),
  page([14,31,57],'因此第 4 列只有 R7C4 能放上面这对的数字，即 6。',upper));
add(31,6,'抓钩回填','沿 R4C6 向上走到落点。',page([31,32,14],'R4C6 向上两格落在 R2C6，尾格与落点同为 6。',upper));
add(23,4,'跨宫定位','下面那对数字在上中宫还能放在哪一列？',
  page([49,75,57,30,48,66],'R6C5 与 R9C4 相等。第 4 列已有 1、2、3、6，所以这对数字至少为 4，且不是 6。',lower),
  page([75,49,5,14,23],'第 4、5 列已各有一个，上中宫只能放在第 6 列。R1C6 的抓钩最多走三格，R2C6 是 6。'),
  page([23,32,12],'只剩 R3C6。上中宫的模仿格是 R2C4，黑点让 R3C6 只能取 1 或 4。所找的数至少为 4，排除 1。',[23,32]));
add(49,4,'等值传递','把上中宫刚定位的数字传回下方抓钩。',
  page([23,49,75],'R6C5 和 R9C4 的共同数字在上中宫只能放在 R3C6，那里已经填了 4。',lower));
add(75,4,'向下抓钩','从 R6C4 往下数三格。',page([75,48,49],'向下三格的落点与尾格 R6C5 同为 4。',lower));

const top=[6,7,8],right=[35,44,53];
add(7,3,'连续黑点','R1C6 向右的落点会在黑点串的哪一端？',
  page([5,32,14,6,8],'R1C6 最多走三格，同列已有 2，只能走 1 或 3 格。无论落在哪一端，都得读作尾格 R2C6 的 6。',top),
  page([6,7,8],'与 6 成倍的只能是 3，与 3 成倍的只能是 6。两端都读 6，同一行不能填两个 6，所以其中一端是模仿格。',top),
  page([7,6,8],'这一行只有一个模仿格，中央的 R1C8 读自身数字 3。',top));
add(5,1,'短抓钩','对照第一行和第 6 列，排除不可能的距离。',
  page([5,7,32],'向右最多走三格。同行有 3，同列有 2，只能走一格。',[5,6]));
const down=[12,21,30,39,48,57,66,75];
add(68,7,'共用抓钩距离','R2C4 读的是哪一格？比较这两支抓钩能走的距离。',
  page([12,68,5,32,23,14],'R2C4 读取中心对称格 R8C6。第 6 列的模仿格已在 R6C6，R8C6 读自身。两支抓钩最多走 7 格，同列已用 1、2、4、6，只剩 3、5、7。',[12,68]),
  page([12,57,11,14],'走 5 格会让 R2C3 等于 R7C4 的 6，与 R2C6 重复。第 2 行的模仿格已在 R2C4。',down.slice(0,6)),
  page([30,29,39,50,51,41],'R4C4 向左一格，R4C3 要读作 R5C4。若 R4C3 是模仿格，它会读 R6C7。可 R6C6 读 R4C4 的 1，向右一格又让 R6C7 等于 R5C6，造成第 5 行重复。',[30,29],[50,51]),
  page([12,39,11,29],'所以 R4C3 直接等于 R5C4。走 3 格会使 R2C3 也等于 R5C4，第 3 列就重了。',down.slice(0,4)),
  page([68,12,75],'两支抓钩共用的距离只能是 7。',down));
add(11,4,'模仿格抓钩','沿 R2C4 的实际距离向下走。',
  page([11,12,68,75],'R2C4 读取 R8C6 的 7，向下落在 R9C4，尾格 R2C3 与它同为 4。',down));
add(69,1,'辨别尾格','若尾格是模仿格，它读到的数字与落点一致吗？',
  page([68,5,69,11],'R8C6 向上七格落在 R1C6，尾格应读 1。若 R8C7 是模仿格会读到 R2C3 的 4，因此它直接填 1。',[68,59,50,41,32,23,14,5]));
add(64,4,'辨别落点','比较左侧落点的对称格与第 2 行已有数字。',
  page([66,64,75,16,11],'R8C4 向左两格，落点要读 4。若 R8C2 是模仿格，R2C8 必须填 4，会与 R2C3 重复。',[66,65,64]));
add(6,4,'黑点串定位','先定位第一行的 4，再比较两串黑点的限制。',
  page([11,23,6,7,8],'左上宫和上中宫都有 4。第一行的 4 只能在右上宫，R1C8 是 3，所以在黑点串的一端。',top),
  page([6,8,7],'两端都读 6。实际填 4 的一端必定是模仿格。',top),
  page([8,35,44,53],'若 R1C9 填 4，第 9 列的模仿格就用完了。下面三个黑点格读自身且互异，连续翻倍只能是 1、2、4 或 2、4、8，正反均含 4。',right),
  page([6,8,35,44,53],'第 9 列不能再放一个 4。因此 R1C7 是模仿格，R1C9 读自身。',top));
add(8,6,'黑点串回填','看哪一个端点仍读自身。',page([6,7,8],'R1C7 已是模仿格，R1C9 直接填中间格 3 的两倍。',top));
add(74,6,'中心对称读数','找到 R1C7 真正读取的格子。',page([74,6,7],'R1C7 虽然填 4，却要读作 6，因此中心对称格 R9C3 填 6。',[6,74]));
add(42,6,'第 7 列定位','先排除第 7 列上下两宫，再看中央宫向右的抓钩。',
  page([8,57,74,69,31],'右上宫已有 6。第 7、9 行已有 6，R8C7 是 1，第 4 行也有 6。第 7 列只剩 R5C7 和 R6C7。'),
  page([42,50,30,41,31,51],'模仿格 R6C6 读 R4C4 的 1，向右一格让 R6C7 等于 R5C6。中央宫已有 6，故 R6C7 不能填 6。',[50,51]));
add(43,1,'定位右侧模仿格','从 R5C8 向上找一个能读作 6 的落点。',
  page([42,6,43,7,16,25,34],'第 7 列模仿格在 R1C7，尾格 R5C7 直接读 6。上方右上宫已有 R1C9 的 6 和 R1C7 这个模仿格，三个落点都不能读 6。',[43,34,25,16,7]),
  page([43,34,31],'只剩 R4C8。第 4 行已有 6，所以它是模仿格。R5C8 只能读自身，向上走一格。',[43,34]));
add(46,6,'中心对称读数','看 R4C8 的对称格。',page([46,34,42],'模仿格 R4C8 要读作尾格 R5C7 的 6，因此 R6C2 填 6。',[34,46]));
add(18,6,'左上宫定位','排除左上宫中已有 6 的行列。',page([18,8,14,46,74],'第 1、2 行和第 2、3 列已有 6，左上宫只剩 R3C1。'));
add(70,6,'右下宫定位','排除右下宫中已有 6 的行列。',page([70,57,74,42,8],'第 7、9 行和第 7、9 列已有 6，右下宫只剩 R8C8。'));
add(27,4,'左侧模仿格','左中宫的模仿格只能在第 5 行。先看抓钩箭头，再看尾格。',
  page([34,50,36,37,38],'第 4、6 行的模仿格已在别处。左中宫的模仿格只能在 R5C1、R5C2、R5C3。'),
  page([37,43,28,38],'若 R5C2 是模仿格，它读 R5C8 的 1。落点 R4C2 和尾格 R5C3 同宫，两个普通格不能相等。',[37,28]),
  page([38,42,28,19,10,1,61],'若 R5C3 是模仿格，它读 R5C7 的 6。但第 2 列的 6 已在 R6C2。上方仅 R3C2 可能是模仿格，且它读 R7C8，第 7 行已有 6。',[37,28,19,10,1]),
  page([36,6,27,11,64,49],'所以 R5C1 是模仿格，不能与模仿格 R1C7 同填 4。左中宫排除第 2、3 列和第 6 行，4 只剩 R4C1。'));
add(35,8,'竖向黑点串','检查右中宫的模仿格位置，再列出互异的三连倍数。',
  page([34,35,44,53],'右中宫的模仿格在 R4C8。三格都读自身，连续翻倍只能是 1、2、4 或 2、4、8，也可以反向。',right),
  page([35,30,32,27],'第 4 行已有 1、2、4，最上端只剩 8。',right));
add(44,4,'黑点减半','从第 9 列上端沿黑点往下看。',page([44,35,34],'右中宫的模仿格在 R4C8。8 的两倍超过 9，黑点另一端只能是 4。',[35,44]));
add(53,2,'黑点减半','排除第 9 列已经用过的数字。',page([53,44,35,34],'与 4 成倍的是 2 或 8，同列已有 8。',right));
add(61,4,'右下宫定位','看右下宫哪一行、哪一列还缺 4。',page([61,64,75,6,44],'第 8、9 行和第 7、9 列已有 4，右下宫只剩 R7C8。'));
add(37,3,'左侧抓钩距离','九个模仿格也要用齐 1～9。找出其中填 6 的格子。',
  page([8,14,18,31,42,46,57,70,74],'第 1、2、4、5、6 行的模仿格都已定位，均未填 6。R3C1 的列已有模仿格 R5C1，R7C4 和 R8C8 的列也已有模仿格。'),
  page([74,36,19,6,12],'因此填 6 的模仿格是 R9C3。左上宫只能在第 3 行，第 1、3 列又已占用，故 R3C2 是模仿格。'),
  page([37,28,38,19,61,64],'R5C2 读自身。走一格会让同宫两格相等，走两格会读到 R7C8 的 4，与 R5C9 重复，同列已有 4，不能走四格。',[37,28,19,10]));
add(33,3,'第 4 行定位','用第 2、8 列和左中宫里的 3 交叉排除。',page([33,37,7,35],'左中宫已有 3，第 8 列也有 3。第 4 行余下的空格只有 R4C7 能填 3。'));

add(36,2,'交叉排除','R5C1 同时属于左中宫和模仿格组。看第 4 行还缺什么。',
  page([28,29,34,36],'第 4 行只缺 5、7、9。R5C1 与 R4C2、R4C3 同宫，又和 R4C8 都是模仿格，所以这三个数都不能填。'),
  page([45,47,50,35,36],'第 6 行的 8 只能在 R6C1、R6C3 或 R6C6。前两格与 R5C1 同宫，后一格与它同为模仿格。因此也不能填 8。'),
  page([36,27,37,42,43],'同行和同宫排除 1、3、4、6，加上刚排除的 5、7、8、9，只剩 2。'));
add(50,8,'跨组锁定','右中宫的三个空格与 R6C6 有哪些共同限制？',
  page([34,51,52,50],'右中宫只缺 5、7、9。R6C6 能看到同为模仿格的 R4C8，也能看到同一行的 R6C7、R6C8。'),
  page([50,48,49,30,31,32],'排除 5、7、9 后，中央宫只剩 8 可填。注意这是格内数字，抓钩仍读 R4C4 的 1。'));
add(38,8,'第 5 行定位','第 5 行的 8 能否进入中央宫？',page([38,50,36,37],'中央宫和右中宫已有 8，左中宫在第 5 行只剩 R5C3。'));
add(10,8,'向上抓钩','从 R5C2 往上走三格。',page([10,37,38,12],'落点 R2C2 与尾格 R5C3 都读自身，数字相同。',[37,28,19,10]));

// A single local contradiction resolves the last two copycats. Keep
// the trial separate from the real placements and show each dependency.
const layout=[
  page([58,67,62,71,74],'左下宫的模仿格在 R9C3。第 4、6、7、8 列都已占用。下面两宫的模仿格只能分占第 7、8 行与第 5、9 列。'),
  {kind:'assume',cells:[67,62,58,49],text:'假设 R8C5、R7C9 是模仿格。R7C5 读自身，与 4 成倍，同宫已有 2，只能填 8。'},
  page([19,12,6,34,36,50,62,67,74],'九个模仿格中必须有一个填 1。上中宫、中央宫、右下宫已有 1，第 8 行也有 1。其余已填，只有 R3C2 能填 1。'),
  page([63,65,67,71,58,35,38],'第 8 行的 8 被第 3 列、下中宫和第 9 列排除，只能在 R8C1。'),
  page([0,1,63,10,36,7,27,18],'R1C1 的向下抓钩最多走八格，行列宫排除后只剩 5 或 7。走七格会让 R1C2 等于 R8C1 的 8，与 R2C2 重复。',[0,9,18,27,36,45,54,63]),
  page([0,1,45,47,43,5],'故走五格，R6C1 等于 R1C2，不能是 1。左中宫的 1 只能在 R6C3。',[0,9,18,27,36,45]),
  page([28,29,45,34],'左中宫的 R4C2、R4C3、R6C1 和第 4 行的 R4C2、R4C3、R4C8 都用齐 5、7、9。两组共用两格，所以 R4C8＝R6C1。'),
  page([59,77,67,41,37,12,62],'第 6 列的 3 只能在 R7C6 或 R9C6，故同宫 R8C5 不能填 3。模仿格中 R2C4 同列已有 3，R4C8 也不是 3，所以 R7C9 必为 3。'),
  page([12,34,67,29,39],'模仿格 R2C4、R4C8、R8C5 分配 5、7、9。R4C3＝R5C4，与 R2C4 同列的 R5C4 不能取 R2C4 的数。又因 R4C3 与 R4C8 同行，它只能等于 R8C5。',[30,29]),
  page([67,68,39,41,59,62],'R8C5 同行已有 7，因此它与 R5C4 同为 5 或同为 9。第 6 列还缺 3、5、9，R5C6 和 R7C6 所在行都已有 3。'),
  {kind:'conflict',cells:[41,59,39,67],text:'R5C6 和 R7C6 只能取 5、9。前者与 R5C4 同行，后者与 R8C5 同宫，排除了相同的数，导致第 6 列重复。'}
];
add(71,3,'最后两个模仿格','下方只剩两种模仿格排法。检查哪一种会让第 6 列重复。',
  layout[0],page([41,59,67,39],'若选 R8C5、R7C9，R5C4 与 R8C5 会相等，导致第 6 列两格争用同一个数。切换到「排除另一组」逐步核对。'),
  page([58,71,12,19,34,36,50,74,59,77],'所以模仿格在 R7C5、R8C9。第 6 列的 3 只能在下中宫，排除 R7C5。R2C4、R3C2、R4C8 所在列都已有 3，因此模仿格中的 3 只能在 R8C9。'));
deductions.at(-1).checks=[{region:[67,62],label:'排除另一组',steps:layout,conclusion:'排除 R8C5 和 R7C9，另两格才是模仿格。'}];
add(22,2,'模仿格黑点','检查 R7C5 读取的格子，再找第 4 列的 8。',
  page([58,22,49],'R7C5 是模仿格，读取 R3C5。黑点另一端为 4，所以 R3C5 只能填 2 或 8。',[58,22]),
  page([3,12,21,39,50,22],'第 4 列的 8 不能在中央宫，下面三格也已填满。因此 8 被锁在上中宫第 4 列，R3C5 不能再填 8。'));

add(20,3,'第 3 行定位','先检查第 3 行哪些列或宫已经出现了 3。',
  page([20,37,48,22,7,18],'右上宫已有 3，第 2、4 列也有 3。第 3 行余下位置中只有 R3C3 能放 3。'));
add(13,3,'上中宫定位','看上中宫的 3 还能在哪一行。',
  page([13,7,20,48],'第 1、3 行和第 4 列已有 3，上中宫只剩 R2C5。'));
add(2,2,'左上宫定位','观察左上宫中 2 的落点。',page([0,36,44,1],'R1C1 向下抓钩的落点只能在第 1 列。第 1 列的 2 是模仿格 R5C1，若落在这里要读 R5C9 的 4。因此尾格 R1C2 不能读 2。',[0,9,18,27,36]),
  page([2,36,22,0,1,6],'第一行的模仿格在 R1C7，R1C2 读自身。第 1 列和上中宫已有 2，第一行的 2 只能在 R1C3。'));
add(3,8,'第 4 列锁定','先看第 4 列的 8，再看第一行。',
  page([3,12,21,50,75,57,66],'中央宫已有 8，第 4 列下三格已填。第 4 列的 8 必须在上中宫。'),
  page([3,10,35,5],'第一行的 8 也必须在上中宫，因为左上宫已有 8，右上宫第一行已满。两个限制交在 R1C4。'));
add(41,5,'抓钩等值排除','若中央宫的 9 在第 6 列，第 4 行和第 1 行的 9 会在哪里？',
  page([41,5,14,23,32,50,68],'第 6 列缺 3、5、9。第 5 行已有 3，所以只需比较 5 和 9。'),
  page([41,50,51,34,39,29],'若 R5C6 填 9，R6C6 向右一格使 R6C7 也填 9，排除 R4C8。R5C4 不能再填 9，和它相等的 R4C3 也不行。',[50,51],[30,29]),
  page([28,29,34,39,12,21],'于是第 4 行的 9 在 R4C2。第 4 列的 9 被锁在上中宫，因为 R5C4 不行，其余下方位置都已填。'),
  page([0,1,4,28],'第一行的 9 不能在上中宫，R1C1 的抓钩又最多走八格。只剩 R1C2，与 R4C2 冲突，排除 9。'));
add(51,5,'等值传递','回看中央宫右下角的模仿格。',page([51,50,30,41],'R6C6 读取 R4C4 的 1，向右一格，落点等于尾格 R5C6。',[50,51]));
add(28,5,'第 4 行定位','用刚填的两个 5 限制第 4 行。',
  page([28,29,39,41,51,34],'R6C7 排除同宫的 R4C8。R5C4 与 R4C3 相等，也不能取同行 R5C6 的 5。第 4 行的 5 只剩一个位置。',[30,29]));
add(0,5,'行列锁定','追踪第 4 列的 5，检查第一行还剩哪个位置。',
  page([0,1,28,3,12,21,41],'中央宫已有 5，第 4 列的 5 必须在上中宫。第一行不能再把 5 放在上中宫，第 2 列已有 5，只剩 R1C1。'));
add(47,1,'左中宫定位','沿左上角的抓钩找到 R6C1 的等值格。',
  page([47,45,0,1,5],'R1C1 向下五格，R6C1 与 R1C2 相等，不能取第一行已有的 1。左中宫的 1 只剩 R6C3。',[0,9,18,27,36,45]));
add(58,1,'模仿格与宫内排除','先锁定第 6 列的 9，再检查下中宫的 1。',
  page([58,59,77,67,76,50,71],'第 6 列的 9 只在下中宫。R7C5 是模仿格，不能再用模仿格已有的 2、3、4、6、8，下中宫已有 7，所以只剩 1 或 5。'),
  page([58,67,76,71,50],'若 R7C5 填 5，R8C5 不能取 9 或 5，本行已有 1、2、3、4、6、7，只剩 8。下中宫的 1 只能在 R9C5。'),
  page([19,58,54,55,47,69],'模仿格还缺 1，只剩 R3C2 能填。第 7 行的 1 不能在第 2、3 列、下中宫或右下宫，只剩 R7C1。'),
  page([72,54,13,71,37,7],'第 1 列的 3 不能在第 2、7、8 行，只剩 R9C1。'),
  page([54,63,72,67,10,38],'此时第 1 列的 8 只能在左下宫，却被 R7C1 的 1、R9C1 的 3 和 R8C5 的 8 全部堵住。因此排除 5。'));

export function ringerHint(start,board,focus){
  const move=deductions.find(o=>start[o.cell]===511)??finish(start,focus);
  if(!move||focus>=0&&focus!==move.cell)return;
  const {cell,digit,label,guidePrompt,steps}=move;
  if(board[cell]!==1<<(digit-1))return;
  const conclusion=name(cell)+' 填 '+digit+'。';
  return {status:'step',level:4,step:{method:'lineage_boss',level:4,placement:true,adventure:true,
    cell,guidePrompt,sources:[...new Set(steps.flatMap(e=>e.cells))].filter(i=>i!==cell),
    before:[],removed:[],remaining:[digit],reason:(steps.length>1?'共 '+steps.length+' 步，可展开「看推导」。':'')+steps.at(-1).text+conclusion,
    walks:[{region:[cell],label,steps,conclusion},...(move.checks||[])]}};
}

// Once the nine copycats are proved, scan actual placements, not the
// completed board. Each lock cites the remaining positions and their peers.
const copies=[6,12,19,34,36,50,58,71,74];
const nine=Array.from({length:9},(_,i)=>i);
const all=Array.from({length:81},(_,i)=>i);
const houses=[...nine.map(r=>nine.map(c=>9*r+c)),...nine.map(c=>nine.map(r=>9*r+c)),
  ...nine.map(b=>nine.map(i=>27*Math.floor(b/3)+3*(b%3)+9*Math.floor(i/3)+i%3)),copies];
const title=k=>k===27?'九个模仿格':'第 '+(k%9+1)+[' 行',' 列',' 宫'][Math.floor(k/9)];
const peers=all.map(i=>new Set(houses.filter(h=>h.includes(i)).flat().filter(j=>j!==i)));
const bit=d=>1<<(d-1);
const ds=mask=>nine.map(i=>i+1).filter(d=>mask&bit(d));
function finish(start,focus){
  const m=start.slice(),events=all.map(()=>[]);
  for(const i of all)if(start[i]===511){
    const used=[...peers[i]].filter(j=>start[j]!==511);
    for(const j of used)m[i]&=~start[j];
    events[i].push(page([i,...used],name(i)+' 排除同行、同列、同宫及同组模仿格已有的数字，剩 '+ds(m[i]).join('、')+'。'));
  }
  const wanted=i=>start[i]===511&&(focus<0||focus===i);
  const make=(cell,digit,label,steps)=>({cell,digit,label,steps,
    guidePrompt:'检查高亮区域的候选位置，别漏掉九个模仿格也要用齐 1～9。'});
  for(const [a,b,trace] of [[1,45,[0,9,18,27,36,45]],[29,39,[30,29]]]){
    for(const [i,j] of [[a,b],[b,a]])if(wanted(i)&&start[j]!==511)
      return make(i,ds(start[j])[0],'抓钩传递',[page([i,j,trace[0]],name(trace[0])+' 的抓钩让落点和尾格相等，'+name(j)+' 已填 '+ds(start[j])[0]+'。',trace)]);
  }
  const deps=indices=>[...new Set(indices.flatMap(i=>events[i]))];
  for(;;){
    const choices=[];
    for(const i of all)if(wanted(i)&&ds(m[i]).length===1)
      choices.push(make(i,ds(m[i])[0],'唯一候选',events[i]));
    const locks=[];
    for(const [k,h] of houses.entries())for(let d=1;d<=9;d++){
      const positions=h.filter(i=>m[i]&bit(d));
      if(!positions.length||positions.some(i=>start[i]!==511))continue;
      const blocked=h.filter(i=>start[i]===511&&!(m[i]&bit(d)));
      const sources=new Set(),indirect=[];
      for(const j of blocked){
        const witness=[...peers[j]].find(x=>start[x]===bit(d));
        if(witness!=null)sources.add(witness);
        else indirect.push(j);
      }
      const why=sources.size?[...sources].map(name).join('、')+' 已填 '+d+'，排除同组位置。':'';
      const i=positions[0];
      if(positions.length===1&&wanted(i)){
        choices.push(make(i,d,'唯一位置',[...deps(indirect),page([i,...h.filter(j=>j!==i),...sources],
          why+title(k)+'只有 '+name(i)+' 能填 '+d+'。')]));
      }else if(positions.length>=2&&positions.length<=3){
        for(const j of peers[i])if((m[j]&bit(d))&&positions.every(x=>peers[x].has(j)))
          locks.push({j,d,steps:[...deps(indirect),page([j,...positions,...sources],
            why+title(k)+'的 '+d+' 只在 '+positions.map(name).join('、')+'。'+name(j)+' 与这些格都不能重复，排除 '+d+'。')]});
      }
    }
    if(choices.length)return choices.sort((a,b)=>a.steps.length-b.steps.length)[0];
    if(!locks.length)return;
    for(const {j,d,steps} of locks)if(m[j]&bit(d)){
      m[j]&=~bit(d);
      events[j]=[...new Set([...events[j],...steps])];
    }
  }
}
