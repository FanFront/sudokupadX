const range=n=>Array.from({length:n},(_,i)=>i);
const rows=range(11).map(r=>range(11).map(c=>235+50*r+c));
const cols=range(11).map(c=>rows.map(r=>r[c]));
const eyes=[rows[1],cols[9],rows[6].slice().reverse()];
const books=[340,640,493,487];
const sums=[[490,439],[490,539,588],[490,540,590,640,690,740],
  [337,288,386],[337,289,436],[343,292,394],[343,291,444],
  [637,586,688],[637,536,689],[643,594,692],[643,544,691]];
const dots=[[386,387],[593,594]];
// Guided layout for this edition. These are box origins, not givens.
// A deduction below is conditional on accepting this arrangement.
const boxes=[285,238,241,437,390,393,586,589,592].map(top=>
  range(9).map(j=>top+Math.floor(j/3)*50+j%3));
const cells=boxes.flat(),inBox=i=>cells.includes(i);
const houses=[...boxes,...rows,...cols].map(a=>a.filter(inBox)).filter(a=>a.length);
const digits=range(512).map(m=>range(9).map(j=>j+1).filter(d=>m&(1<<(d-1))));
const bit=d=>1<<(d-1);
const links=[];
function pair(a,b,test){
  links.push([a,b,range(10).map(d=>digits[511].reduce((m,e)=>test(d,e)?m|bit(e):m,0))]);
}
for(const [a,b] of dots)pair(a,b,(x,y)=>x===2*y||y===2*x);
for(const [j,line] of [[492,491,440,390],[389,438,487,538,589,640,591,542,493],
  [441,392,343,294]].entries()){
  const path=line.filter(inBox);
  for(let k=1;k<path.length;k++)pair(path[k-1],path[k],j?(x,y)=>Math.abs(x-y)>=5:(x,y)=>x<y);
}
const initial=new Uint16Array(750);
for(const i of cells)initial[i]=511;
for(const i of books){
  const n=i%50-34;
  for(let x=1;x<=9;x++){
    const j=i+x-n;
    if(!inBox(j))initial[i]&=~bit(x);
    else if(i!==j)pair(i,j,(a,b)=>(a===x)===(b===n));
  }
}
const totals=sums.map(a=>a.filter(inBox));
function propagate(m){
  let changed=true;
  while(changed){
    changed=false;
    function narrow(i,v){
      if(m[i]!==v){changed=true;m[i]=v;}
      return v!==0;
    }
    for(const house of houses){
      let fixed=0,seen=0,multi=0;
      for(const i of house){
        const v=m[i];
        if(!(v&(v-1))){
          if(!v||fixed&v)return false;
          fixed|=v;
        }
        multi|=seen&v;seen|=v;
      }
      if(house.length===9&&seen!==511)return false;
      for(const i of house){
        const v=m[i];
        if(!(v&(v-1)))continue;
        const only=house.length===9?v&~multi:0;
        if(only&(only-1)||!narrow(i,only||v&~fixed))return false;
      }
    }
    for(const [a,b,table] of links){
      let x=0,y=0;
      for(const d of digits[m[a]]){
        const support=table[d]&m[b];
        if(support){x|=bit(d);y|=support;}
      }
      if(!narrow(a,x)||!narrow(b,y))return false;
    }
    for(const [h,a,b,c] of totals){
      if(c){
        let u=0,v=0,w=0,z=0;
        for(const d of digits[m[a]])for(const e of digits[m[b]]){
          if(d===e)continue;
          const other=(m[h]>>(d+e))&m[c]&~(bit(d)|bit(e));
          if(other){u|=other<<(d+e);v|=bit(d);w|=bit(e);z|=other;}
        }
        if(!narrow(h,u)||!narrow(a,v)||!narrow(b,w)||!narrow(c,z))return false;
        continue;
      }
      if(!b){
        const v=m[h]&m[a];
        if(!narrow(h,v)||!narrow(a,v))return false;
        continue;
      }
      let u=0,v=0,w=0;
      for(const d of digits[m[a]]){
        const other=(m[h]>>d)&m[b];
        if(other){u|=other<<d;v|=bit(d);w|=other;}
      }
      if(!narrow(h,u)||!narrow(a,v)||!narrow(b,w))return false;
    }
    for(const ray of eyes){
      let max=0,count=0;
      for(const i of ray){
        if(!m[i])continue;
        if(digits[m[i]].length!==1)break;
        const d=digits[m[i]][0];
        if(d>max){max=d;count++;}
        if(count>3||count<3&&max===9)return false;
      }
      if(ray.every(i=>digits[m[i]].length<=1)&&count!==3)return false;
    }
  }
  return true;
}
function solve(board){
  let nodes=0;
  const solutions=[];
  function visit(m){
    if(++nodes>100000||!propagate(m))return;
    let best,size=10;
    for(const i of cells){
      const n=digits[m[i]].length;
      if(n>1&&n<size){size=n;best=i;}
    }
    if(!best){solutions.push(m);return;}
    for(const d of digits[m[best]]){
      const copy=m.slice();copy[best]=bit(d);visit(copy);
      if(solutions.length>1)return;
    }
  }
  visit(board);
  return nodes<=100000&&solutions.length===1?solutions[0]:null;
}

export function throneHint(p,g){
  const read=i=>p.cells[i].given??g.cells[i].value;
  if(!g.visible[351]||!rows.flat().every(i=>g.visible[i]&&(inBox(i)||read(i)==null))||
    ![194,284,546].every(i=>g.visible[i]&&Number(read(i))===3))return;
  const open=cells.filter(i=>read(i)==null);
  if(!open.length)return;
  const board=initial.slice();
  for(const i of cells)if(read(i)!=null){
    if(!/^[1-9]$/.test(read(i)))return;
    board[i]&=bit(Number(read(i)));
  }
  const result=solve(board);
  if(!result)return;
  const cell=open.find(i=>digits[board[i]].length===1)??open[0];
  const origins=boxes.map(([i])=>'R'+(Math.floor(i/50)-3)+'C'+(i%50-34));
  return {method:'map_throne',cell,level:4,adventure:true,placement:true,before:[],removed:[],
    sources:[194,284,546],remaining:digits[result[cell]],
    reason:'采用王座厅分宫指引。以厅内左上为 R1C1，九宫起点为 '+origins.join('、')+
      '，其余格留空。先跳过空格配对红线、计算箭头和，再检查黑点、耳语、温度计及书本指向。排除行列重复及三条视线看不到恰好 3 个数的排法，这套分宫只有一种填法。'};
}
