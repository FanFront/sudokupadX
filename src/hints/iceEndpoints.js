// Corner proof for Stalking the Freezer. No generated paths or digits.
export const ice='.1..3.2.11.2...131.1.1.12.1.1....111.....3..1.2.111121.1.1....121...1.......111..'.split('').map(x=>+x||0);
const box=i=>Math.floor(i/27)*3+Math.floor(i%9/3);
const dry=ice.flatMap((v,i)=>v?[]:[i]);
const minSum=n=>n*(n+1)/2;
const loss=path=>path.reduce((sum,i)=>sum+ice[i],0);
const page=(cells,text,traces)=>({kind:'deduction',cells,text,traces});

export function endpointProof(){
  const corner=dry.filter(i=>box(i)===8);
  const exits=[];
  for(const i of corner)for(const d of [-9,-1]){
    const path=[i];
    let j=i;
    do{
      j+=d;
      if(j<0||d===-1&&j%9===8)break;
      path.push(j);
    }while(ice[j]);
    if(j>=0&&!ice[j]&&box(j)!==8&&path.at(-1)===j)exits.push(path);
  }
  // Two ends of each segment use boundary crossings or path endpoints.
  // At most one endpoint can be in this box. The only traversable ice
  // here is R9C7 (once horizontally), worth at least zero.
  const limit=Math.floor((exits.length+1)/2);
  const low=Math.ceil(minSum(corner.length)/limit);
  const elbow=[11,10,19];
  const high=9+8+7-loss(elbow);
  const hooks=[[20,11,2,1,0,9,18],[20,19,18,9,0,1,2]];
  const tails=[[61,70,71,80,79,78],[69,70,71,80,79,78]];
  const minimum=paths=>Math.min(...paths.map(p=>minSum(p.length)-loss(p)));
  const shortMax=9+8;
  if(low<=9||minimum(hooks)<=high||minimum(tails)<=shortMax||minSum(corner.length)<=high||corner.length!==7)return;
  const ninth=corner.filter(i=>i%9===8),sixth=dry.filter(i=>Math.floor(i/9)===5);
  const second=dry.filter(i=>i%9===1);
  const forced=second.filter(i=>box(i)!==box(0)&&!sixth.every(j=>box(j)===box(i)));
  if(forced.length!==1)return;
  const ends=ninth.filter(i=>Math.floor(i/9)!==Math.floor(forced[0]/9));
  if(ends.length!==1)return;
  const checks=[
    {label:'段和的上下限',region:corner,steps:[
      page(corner,'右下宫有七个非冰格，至少合计 28。R7C9 无法直穿，R9C7 即使经过，扣 1 后也不小于零。'),
      page(corner,'数高亮的跨宫通道，向上两条、向左三条。每条最多用一次。两端是路径点，同宫最多有一个端点。',exits),
      page(corner,'每段有两头，最多用五条通道和一个端点，所以至多三段。28÷3 超过 9，段和至少是 10。'),
      page(elbow,'R2C2 向上、向左会滑出棋盘。向右或向下只经过一格冰就出宫。两边都走也至多 9＋8＋7－2－1＝21。',[elbow])
    ],conclusion:'每段至少 10，至多 21。单独一格不能成段。'},
    {label:'左上角怎样接线',region:[0],steps:[
      page([20,2,18],'R3C3 向右、向下都立即出宫。单格凑不到 10，所以至少要向上或向左连一次。',[[20,11,2],[20,19,18]]),
      page([0,2,18],'R1C1 只有两条边。两边都接，就把 R1C3 和 R3C1 串在一起。',[[2,1,0,9,18]]),
      ...hooks.map(p=>page(p,'再接上 R3C3，七格互异，至少 28。扣掉冰柱后仍有 28－'+loss(p)+'＝'+(28-loss(p))+'，超过 21。',[p]))
    ],conclusion:'R1C1 只能接一条边，是端点。'},
    {label:'右下角怎样接线',region:corner,steps:[
      page([70,71,80,79],'若两端都在宫外，R8C9 和 R9C9 各要接两条边，只能沿高亮走。',[[70,71,80,79]]),
      page([70,71,80,79,78],'R9C8 不能回接 R8C8，否则四格闭环。因此它必须向左穿过 R9C7。',[[70,71,80,79,78]]),
      ...tails.map(p=>page(p,'R8C8 再接 '+(p[0]===61?'上方':'左侧')+'。这六格至少 21－1＝20。剩下两格另成段最多 17，全接上又至少 28，超过上限 21。',[p]))
    ],conclusion:'两种接法都不能让路径穿过右下宫，必须留一个端点在宫内。'}
  ];
  return {pair:[0,ends[0]],checks,steps:[
    page(corner,'右下宫七个非冰格至少合计 28，至多分三段。R2C2 所在段最多 21。段和范围是 10～21，可展开「段和的上下限」。'),
    page([20,0,2,18],'R3C3 不能单独成段，必须接向上方或左侧。R1C1 再接两边就会串成七格，扣冰柱后至少 24，所以 R1C1 是端点。'),
    page(corner,'右下宫若没有端点，绕角的六格至少 20，余下两格最多 17，合成一段又超过 21。展开「右下角怎样接线」可核对。'),
    page(ninth,'第 9 列只有 R8C9 和 R9C9 是非冰格。它们占用右下宫唯一的路径点名额，端点就在这两格中。'),
    page([0,...second],'第 2 列有三个非冰格。左上宫已有端点 R1C1，排除 R2C2。'),
    page([0,...sixth,37],'第 6 行的非冰格都在左中宫，第 1 列已有 R1C1。R6C3 占了左中宫的名额，排除 R5C2。'),
    page([...second,80,71],'第 2 列只剩 R9C2。第 9 行已有路径点，不能再选 R9C9，另一端只能在 R8C9。起终方向还没确定。')
  ]};
}
