import {range,bit,digits,single,at,name,artifacts,placement} from './lineage-common.js';

// Enumerate 4x4 Sudoku patterns, choosing the four symbols in the first row.
// Prune by the player's domains. Covered rooms never enter this routine.
function secretHint(p,data,id,accept,clue,includeFilled=false){
  const cells=p.sectors[id].cells;
  if(cells.length!==16||!cells.every(data.lit)||!includeFilled&&!cells.some(i=>data.targets.has(i)))return;
  const allowed=cells.map(i=>data.board[i]),support=range(16).map(()=>0);
  const row=[0,0,0,0],col=row.slice(),box=row.slice(),values=[];
  let count=0;
  function visit(k){
    if(k===16){
      if(!accept(values))return;
      count++;
      values.forEach((v,j)=>support[j]|=bit(v));
      return;
    }
    const r=k>>2,c=k%4,b=2*(r>>1)+(c>>1);
    const options=allowed[k]&(r?row[0]:1023)&~(row[r]|col[c]|box[b]);
    for(const v of digits[options]){
      const m=bit(v);
      row[r]|=m;col[c]|=m;box[b]|=m;values[k]=v;
      visit(k+1);
      row[r]^=m;col[c]^=m;box[b]^=m;
    }
  }
  visit(0);
  for(const [k,i] of cells.entries())if(data.targets.has(i)&&single(support[k]))
    return placement(i,digits[support[k]][0],clue+'每行、列和小宫都要用同一组四个数字。符合条件的 '+count+' 种排法在 '+name(i)+' 上一致。',cells.filter(j=>j!==i));
}
function assemblyLine(v){
  const line=[v[8],v[5],v[6],v[10],v[9],v[13]];
  return v[11]!==3&&v[5]+v[13]===v[10]&&
    line.slice(1,-1).every(x=>x>Math.min(v[8],v[13])&&x<Math.max(v[8],v[13]))&&
    line.slice(1).every((x,k)=>Math.abs(x-line[k])>=5);
}

function jarHint(p,data){
  const {board,lit,targets}=data;
  const jars=artifacts(p,lit);
  if(jars.length!==45||![100,150,200,205,305,1405,1777,285,384,1592].every(lit)||![80,82,83,84].every(id=>p.sectors[id].cells.every(lit)))return;
  const groups=[82,83,84].map(id=>p.sectors[id].cells);
  const tracked=[...groups.flat(),1777,285,384,1592];
  if(!tracked.some(i=>targets.has(i)))return;
  // Each numbered jar d occurs exactly d times. After accounting for
  // the three rooms only the office and the library rectangle remain.
  const left=range(10);
  for(const i of jars)if(!tracked.includes(i)){
    if(!single(board[i]))return;
    left[digits[board[i]][0]]--;
  }
  // Both library jars occupy opposite corners of the same two-digit rectangle.
  if(board[285]!==board[384]||digits[board[285]].length>2)return;
  const options=groups.map((cells,k)=>{
    const cases=[];
    const checks=data.pairs.filter(({a,b})=>a!==b&&cells.includes(a)&&cells.includes(b))
      .map(({a,b,test})=>[cells.indexOf(a),cells.indexOf(b),test]);
    secretHint(p,data,k+82,v=>{
      if(!checks.every(([a,b,test])=>test(v[a],v[b])))return false;
      if(k===2&&!assemblyLine(v))return false;
      const used=range(10).map(()=>0);
      for(const [j,i] of cells.entries())if(jars.includes(i)&&++used[v[j]]>left[v[j]])return false;
      cases.push({v:v.slice(),used});return false;
    },'',true);
    return cases;
  });
  const support=tracked.map(()=>0);
  let count=0;
  function visit(k,path){
    if(k===3){
      for(const d of digits[board[1777]])for(const e of digits[board[285]&board[384]]){
        if(left.some((n,j)=>n!==Number(d===j)+2*Number(e===j)))continue;
        for(const f of digits[board[1592]])if(f<path[16+4]){
          count++;
          [...path,d,e,e,f].forEach((n,i)=>support[i]|=bit(n));
        }
      }
      return;
    }
    for(const {v,used} of options[k]){
      if(used.some((n,j)=>n>left[j]))continue;
      used.forEach((n,j)=>left[j]-=n);
      visit(k+1,path.concat(v));
      used.forEach((n,j)=>left[j]+=n);
    }
  }
  visit(0,[]);
  for(const [k,i] of tracked.entries())if(targets.has(i)&&single(support[k]))
    return placement(i,digits[support[k]][0],'已找到全部 45 只陶罐。最高戒备区每种数占四只，图书馆两只同号。按每个数字应出现的次数，逐项扣除已知陶罐，再对照三间密室的倍比、宝库与拼装线，剩下 '+count+' 种组合，都要求此格相同。',jars.filter(j=>i!==j));
}
export function secrets(p,g,data){
  const {lit,read}=data;
  // Visible inscriptions and cross-boundary cages.
  if(lit(107)&&read(1210)==='X'&&lit(2200))for(const i of [2201,2202])if(lit(i)&&read(i)==null)
    return placement(i,i===2201?6:8,'沿用已通关的首领线索。冰库首领的结算纸条写着「甜甜圈 68」，商店按左小右大记下两种食材。',[2200],'lineage_reward');
  for(let i=1200;i<=1209;i++)if(lit(i)&&g.cells[i].value==null){
    const glyph=p.underlays.find(a=>at(a.center)===i&&/^[a-z0-9]$/i.test(a.text??''))?.text;
    if(glyph)return placement(i,glyph.toUpperCase(),'密室已完成。照抄这一格新出现的符号 '+glyph+'，补齐隐藏密码。',[]);
  }
  if(lit(1452)&&lit(1553)&&read(1872)==1&&read(1922)==2&&g.cells[1921].value==null&&
    p.cages.some(c=>!c.hidden&&c.value===3&&c.cells.some(a=>at(a)===1872)&&c.cells.some(a=>at(a)===1922))){
    const step=placement(1921,0,'办公室左侧的 3 笼已有 1 和 2。村民说隔壁有一间 4×4 密室，允许填 0。笼线跨过左墙，剩余格只能是 3−1−2＝0。',[1872,1922]);
    step.step.fogEntry=!lit(1921);return step;
  }
  const words=p.sectors[88].cells;
  const matched=jarHint(p,data);if(matched)return matched;
  if(lit(1456)&&lit(1452)&&lit(305)&&lit(250)&&lit(255)&&lit(1943)&&read(2146)==6&&read(2398)==0&&read(1898)==3&&read(2249)==4&&read(1844)==2&&
    p.sectors[77].cells.every(i=>read(i)!=null)&&read(948)==null&&g.cells[948].value==null){
    const step=placement(948,3,'收容区第 3 行的蓝色闪烁格向上找数值 3。同列实验室的 3 是翻倍格，数值为 6。村民说王室寝宫旁有一间只能远程进入的密室。沿第 49 列向上，紧贴寝宫北墙的密室下沿在第 19 行。',[2398,1898,1844,1456]);
    step.step.fogEntry=!lit(948);return step;
  }
  if(lit(107)&&p.sectors[87].cells.length===16&&p.sectors[87].cells.every(lit)&&[2001,2002].every(i=>read(i)!=null)){
    const paths=[1017,1019,1120,1070].map(i=>range(9).map(k=>read(i+(k+1)*(i<1020?-50:1))));
    if(paths.flat().every(x=>x!=null)){
      const between=(k,a,b)=>{
        const row=paths[k].map(Number);
        const x=row.indexOf(a),y=row.indexOf(b);
        return row.slice(Math.min(x,y)+1,Math.max(x,y)).reduce((s,d)=>s+d+(k>=2?1:0),0);
      };
      const pizza=between(3,+read(2001),+read(2002)),recipes=[];
      for(let a=1;a<=8;a++)for(let b=a+1;b<=9;b++){
        if([1851,1901,1951,2001,2051,2101].some(i=>read(i)==a&&read(i+1)==b))continue;
        const values=[0,1,2].map(k=>between(k,a,b));
        if(values.every(d=>d<=9))recipes.push({a,b,values});
      }
      const viable=new Set();
      const step=secretHint(p,data,87,v=>{
        if(v[7]!==pizza)return false;
        let ok=false;
        for(const r of recipes)if([0,2,11].every((k,j)=>v[k]===r.values[j])){viable.add(r);ok=true;}
        return ok;
      },'披萨用已买到的食材，两者之间按厨房数值合计 '+pizza+'。冰淇淋的三处夹心必须共用一对食材，不能重复已有食谱。');
      if(step)return step;
      if(p.sectors[87].cells.every(i=>read(i)!=null))for(const r of recipes)if([1017,1019,1120].every((i,j)=>read(i)==r.values[j]))viable.add(r);
      if(viable.size===1){
        const [{a,b}]=viable;
        for(const i of [2151,2152])if(lit(i)&&read(i)==null)
          return placement(i,i===2151?a:b,'对照冷冻室三个冰淇淋的夹心和，只有 '+a+' 和 '+b+' 同时匹配。商店按左小右大记录。',[1017,1019,1120]);
      }
    }
  }
  if(lit(1553)){
    const step=secretHint(p,data,85,v=>v[4]+v[8]+v[9]===13&&v[1]+v[2]+v[5]===11&&v[10]+v[11]+v[14]===19,
      '会议室的 11、13、19 三个笼都只有三格，各自恰好缺少四种数字中的一种。用共同总和减去各笼之和，就得到各自缺的数。');
    if(step)return step;
  }
  if(lit(305)&&lit(200)&&lit(150)&&lit(100)){
    const step=secretHint(p,data,84,assemblyLine,'拼装线的两端夹住所有中间值，相邻差至少 5，两个方框的和等于星号。');
    if(step)return step;
  }
  if(words.length===16&&words.every(lit)){
    if(lit(205)&&read(596)&&read(546)==null){
      const d=range(10).find(k=>read(33+k)===read(596));
      const options=range(10).filter(k=>(k===2*d||2*k===d)&&read(33+k));
      if(options.length===1)return placement(546,read(33+options[0]),"下方 I 在密码表中代表 6。倍比桥另一端只能是 3，查表得 O。",[596,39,36]);
    }
    for(const [start,dir,word,why] of [[444,1,'TOES','末端指脚趾'],[494,1,'HINT','解谜时想要的是提示'],[594,1,'SKIN','表面可指皮肤'],[445,50,'OINK','猪圈传来猪叫声'],[447,50,'STUN','使人震惊'],[444,50,'THIS','指代这条线索本身']]){
      const cells=range(4).map(k=>start+dir*k);
      if(cells.some((i,k)=>read(i)!=null&&read(i)!==word[k]))continue;
      for(const [k,i] of cells.entries())if(read(i)==null)
        return placement(i,word[k],(dir===1?'横向':'纵向')+'从 '+name(start)+' 开始，'+why+'，填 '+word+'。',cells.filter(j=>i!==j));
    }
  }
  if(lit(305)&&read(2117)==1&&read(2174)==3&&read(2275)==4){
    const step=secretHint(p,data,86,v=>v[0]!==1&&v[4]===1&&v[1]!==1&&
      v[6]!==3&&v[5]===3&&v[7]!==3&&v[2]!==3&&v[10]!==3&&
      v[14]!==4&&[v[10],v[6],v[2]].some((d,k)=>d===4&&
        v[15]!==4&&v[13]!==4&&(k<1||v[12]!==4)),
      '左上闪烁格往下找 1，必须比左边两格更近。第二行向左找 3，要比右边三格更近。底行向上找 4，要比右边四格更近，其他方向不能并列。');
    if(step)return step;
  }
  if(lit(255)){
    const step=secretHint(p,data,94,v=>{
      for(const [h,t] of [[0,4],[5,1],[9,13],[10,14],[11,15]]){
        const dest=p.sectors[94].cells[h]-v[h];
        if(!v[h])return false;
        if(v[h]<=h%4){if(v[h-v[h]]!==v[t])return false;}
        else if(read(dest)!=null&&Number(read(dest))!==v[t])return false;
      }
      return true;
    },'五支箭头都向左。按箭尖数字数格，落点必须重复箭尾，不能停在同一行的另一格，走零步也会使箭尖与箭尾重复。');
    if(step)return step;
  }
  if(lit(157)){
    const step=secretHint(p,data,80,v=>
      [2,3,5,7].includes(v[5])&&v[14]%2===1&&[3,6,11].filter(j=>v[j]>v[7]).length===1&&
      [6,9,11,14].every(j=>Math.abs(v[10]-v[j])!==1)&&[8,12,13].some(j=>v[9]===2*v[j])&&
      [8,13].some(j=>v[j]===v[12]+5)&&[7,8,10].every(j=>v[1]!==v[j]),
      '石像鬼说第 2 行第 2 格是质数，底行第三格是奇数，左下角比邻格小 5。再核对马步、两倍关系和相邻格的大小与连续性。');
    if(step)return step;
  }
}
