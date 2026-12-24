//! Offline, locally seeded Sudoku authoring shared by Android (native Rust)
//! and the browser (the same core compiled to WebAssembly).
//!
//! A level is the *lowest implemented deduction tier* that completes the
//! printed puzzle. Level 5 is explicitly NOT a human-style proof: it means
//! level 4 stalls but a separately bounded exhaustive solver finds one answer.
//! The author's solution is never used in deductions or uniqueness checks.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashSet};
mod advanced;
mod als_advanced;
mod core_adapted;

type Mask = u16;
fn bit(d: u8) -> Mask { 1u16 << (d - 1) }
fn full(n: usize) -> Mask { (1u16 << n) - 1 }
fn values(mask: Mask, n: usize) -> Vec<u8> {
    (1..=n as u8).filter(|d| mask & bit(*d) != 0).collect()
}
fn count(mask: Mask) -> u32 { mask.count_ones() }
fn sole(mask: Mask) -> u8 { mask.trailing_zeros() as u8 + 1 }
fn boxes(n: usize) -> (usize,usize) {
    match n { 4 => (2,2),6 => (2,3),9 => (3,3),_ => unreachable!() }
}
fn box_id(n: usize, i: usize) -> usize {
    let (h,w) = boxes(n);
    (i / n / h) * (n / w) + (i % n / w)
}
fn linked(n: usize, a: usize, b: usize) -> bool {
    a / n == b / n || a % n == b % n || box_id(n,a) == box_id(n,b)
}
fn units(n: usize) -> Vec<Vec<usize>> {
    let (h,w) = boxes(n);
    let mut output = Vec::new();
    for r in 0..n { output.push((0..n).map(|c|r*n+c).collect()); }
    for c in 0..n { output.push((0..n).map(|r|r*n+c).collect()); }
    for r in (0..n).step_by(h) { for c in (0..n).step_by(w) {
        output.push((0..h).flat_map(|dr|(0..w).map(move |dc|(r+dr)*n+c+dc)).collect());
    }}
    output
}
fn combinations(items: &[usize], k: usize) -> Vec<Vec<usize>> {
    if k==0 {return vec![vec![]];}
    if k>items.len() {return vec![];}
    let mut result=Vec::new();
    for (i,&first) in items.iter().enumerate() {
        for mut tail in combinations(&items[i+1..],k-1) {
            tail.insert(0,first);
            result.push(tail);
        }
    }
    result
}

#[derive(Clone,Debug,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Rule {
    #[serde(rename="type")]
    pub kind: String,
    pub cells: Vec<usize>,
    #[serde(skip_serializing_if="Option::is_none")]
    pub sum: Option<u16>,
    #[serde(skip_serializing_if="Option::is_none")]
    pub dot: Option<String>,
}
impl Rule {
    fn new(kind: &str,cells: Vec<usize>) -> Self {
        Self {kind:kind.to_owned(),cells,sum:None,dot:None}
    }
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct ProofNode {
    pub cell: usize,
    pub digit: u8,
    #[serde(skip_serializing_if="Option::is_none")]
    pub colour: Option<u8>,
    #[serde(skip_serializing_if="Option::is_none")]
    pub role: Option<String>,
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct ProofLink {
    pub from: usize,
    pub to: usize,
    pub strong: bool,
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct ProofBand {
    pub axis: String,
    pub index: usize,
    pub role: String,
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct ProofGroup {
    pub label: String,
    pub cells: Vec<usize>,
    pub digits: Vec<u8>,
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct StepProof {
    pub kind: String,
    pub nodes: Vec<ProofNode>,
    pub edges: Vec<ProofLink>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub bands: Vec<ProofBand>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub groups: Vec<ProofGroup>,
    /// Domains at the exact moment of the deduction. These are solver-
    /// proven candidates, NOT unverified player pencil marks.
    #[serde(skip_serializing_if="Option::is_none")]
    pub candidates: Option<Vec<Vec<u8>>>,
}
impl StepProof {
    fn chain(nodes: Vec<ProofNode>) -> Self {
        let edges=(1..nodes.len()).map(|i|ProofLink{
            from:i-1,to:i,strong:i%2==1
        }).collect();
        Self{kind:"chain".into(),nodes,edges,bands:vec![],groups:vec![],candidates:None}
    }
    fn fish(nodes: Vec<ProofNode>, bands: Vec<ProofBand>) -> Self {
        Self{kind:"fish".into(),nodes,edges:vec![],bands,groups:vec![],candidates:None}
    }
    fn wing(nodes: Vec<ProofNode>, edges: Vec<ProofLink>) -> Self {
        Self{kind:"wing".into(),nodes,edges,bands:vec![],groups:vec![],candidates:None}
    }
    fn als(nodes: Vec<ProofNode>, edges: Vec<ProofLink>, groups: Vec<ProofGroup>) -> Self {
        Self{kind:"als".into(),nodes,edges,bands:vec![],groups,candidates:None}
    }
    fn colouring_cells(n:usize,digit:u8,component:&[(usize,u8)],
        graph:&[BTreeSet<usize>])->Self {
        let nodes=component.iter().map(|&(cell,colour)|ProofNode{
            cell,digit,colour:Some(colour),role:None
        }).collect::<Vec<_>>();
        let mut edges=Vec::new();
        let indices:std::collections::HashMap<usize,usize>=component.iter()
            .enumerate().map(|(i,&(cell,_))|(cell,i)).collect();
        for (&cell,&from) in &indices {
            for neighbour in &graph[cell] {
                if let Some(&to)=indices.get(neighbour) {
                    if from<to {edges.push(ProofLink{from,to,strong:true});}
                }
            }
        }
        edges.sort_by_key(|e|(e.from,e.to));
        let _=n;
        Self{kind:"colour".into(),nodes,edges,bands:vec![],groups:vec![],candidates:None}
    }
    fn colouring(n:usize,component:&[(usize,u8)],graph:&[BTreeSet<usize>])->Self{
        let nodes:Vec<ProofNode>=component.iter().map(|&(node,colour)|ProofNode{
            cell:node/n,digit:(node%n+1) as u8,colour:Some(colour),role:None
        }).collect();
        let indices:std::collections::HashMap<usize,usize>=component.iter()
            .enumerate().map(|(i,&(node,_))|(node,i)).collect();
        let mut edges=Vec::new();
        for (&node,&from) in &indices {
            for other in &graph[node] {
                if let Some(&to)=indices.get(other) {
                    if from<to {edges.push(ProofLink{from,to,strong:true});}
                }
            }
        }
        edges.sort_by_key(|e|(e.from,e.to));
        Self{kind:"colour".into(),nodes,edges,bands:vec![],groups:vec![],candidates:None}
    }
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct Step {
    pub method: String,
    pub cell: usize,
    pub removed: Vec<u8>,
    pub remaining: Vec<u8>,
    pub before: Vec<u8>,
    pub sources: Vec<usize>,
    #[serde(skip_serializing_if="Option::is_none")]
    pub proof: Option<StepProof>,
    #[serde(default,skip_serializing_if="Vec::is_empty")]
    pub affected_cells: Vec<usize>,
    #[serde(default,skip_serializing_if="BTreeMap::is_empty")]
    pub proof_domains: BTreeMap<usize,Vec<u8>>,
}
#[derive(Clone,Debug)]
struct Proof {
    solved: bool,
    values: Vec<u8>,
    masks: Vec<Mask>,
    methods: BTreeMap<String,usize>,
    trace: Vec<Step>,
}
fn level_of(method: &str) -> u8 {
    match method {
        "naked_subset"|"hidden_subset"|"locked_candidate"|"constraint_locked_digit" => 2,
        "x_wing"|"finned_x_wing"|"swordfish"|"xy_wing"|"skyscraper"|
        "two_string_kite" => 3,
        "jellyfish"|"xyz_wing"|"xy_chain"|"x_chain"|
        "w_wing"|"simple_coloring"|
        "aic"|"medusa_wrap"|"medusa_trap"|"franken_fish"|
        "mutant_fish"|"empty_rectangle"|"wxyz_wing"|"sue_de_coq"|
        "als_xy_wing"|"als_xy_chain"|"death_blossom" => 4,
        _ => 1,
    }
}
fn allowed_focus(method: &str) -> bool {
    matches!(method,
        "peer_elimination"|"hidden_single"|"killer_sum"|"kropki"|
        "thermo"|"renban"|"whisper"|"arrow"|"xv"|"entropic"|
        "modular"|"between"|"region_sum"|"parity"|"inequality"|
        "clone"|"thermo_unknown"|"little_killer"|
        "anti_knight_anchors"|"anti_whisper_anchors"|
        "naked_subset"|"hidden_subset"|"locked_candidate"|"constraint_locked_digit"|
        "x_wing"|"finned_x_wing"|"swordfish"|"xy_wing"|"skyscraper"|
        "two_string_kite"|"w_wing"|"simple_coloring"|"x_chain"|
        "jellyfish"|"xyz_wing"|"xy_chain"|
        "aic"|"medusa_wrap"|"medusa_trap"|"franken_fish"|
        "mutant_fish"|"empty_rectangle"|"wxyz_wing"|"sue_de_coq"|
        "als_xy_wing"|"als_xy_chain"|"death_blossom")
}

struct Solver {
    n: usize,
    masks: Vec<Mask>,
    rules: Vec<Rule>,
    units: Vec<Vec<usize>>,
    tier: u8,
    disabled: Option<String>,
    steps: Vec<Step>,
    methods: BTreeMap<String,usize>,
    trace: bool,
    reason: Vec<usize>,
}
impl Solver {
    fn new(n:usize,givens:&[u8],rules:&[Rule],tier:u8,trace:bool,
           disabled:Option<&str>) -> Result<Self,String> {
        if !matches!(n,4|6|9)||!(1..=4).contains(&tier)||givens.len()!=n*n {
            return Err("数独尺寸、技巧等级或题面不合法".into());
        }
        let mut masks=vec![full(n);n*n];
        for (i,&d) in givens.iter().enumerate(){
            if d>n as u8 {return Err("提示数字超出范围".into());}
            if d!=0 {masks[i]=bit(d);}
        }
        Ok(Self{n,masks,rules:rules.to_vec(),units:units(n),tier,
            disabled:disabled.map(str::to_owned),steps:vec![],
            methods:BTreeMap::new(),trace,reason:vec![]})
    }
    fn from_masks(n:usize,masks:Vec<Mask>,rules:&[Rule],tier:u8)
        -> Result<Self,String> {
        if masks.len()!=n*n||masks.iter().any(|&m|m==0||m&!full(n)!=0) {
            return Err("候选数字无效".into());
        }
        let mut self_=Self::new(n,&vec![0;n*n],rules,tier,false,None)?;
        self_.masks=masks;
        Ok(self_)
    }
    fn reduce(&mut self,i:usize,allowed:Mask,method:&str)->Result<bool,String>{
        if self.disabled.as_deref()==Some(method)||level_of(method)>self.tier {
            return Ok(false);
        }
        let before=self.masks[i];let after=before&allowed;
        if after==0 {return Err("候选数字无解".into());}
        if before==after {return Ok(false);}
        self.masks[i]=after;
        *self.methods.entry(method.to_owned()).or_default()+=1;
        if self.trace {
            self.steps.push(Step{method:method.to_owned(),cell:i,
                removed:values(before&!after,self.n),
                remaining:values(after,self.n),
                before:values(before,self.n),sources:self.reason.clone(),
                proof:None,affected_cells:vec![],proof_domains:BTreeMap::new()});
        }
        Ok(true)
    }
    fn reduce_with_proof(&mut self,i:usize,allowed:Mask,method:&str,
        proof:StepProof)->Result<bool,String> {
        let snapshot=if self.trace {
            Some(self.masks.iter().map(|&mask|values(mask,self.n)).collect())
        }else{None};
        let changed=self.reduce(i,allowed,method)?;
        if changed && self.trace {
            let mut proof=proof;
            proof.candidates=snapshot;
            if let Some(step)=self.steps.last_mut() {step.proof=Some(proof);}
        }
        Ok(changed)
    }
    fn binary(&mut self,a:usize,b:usize,kind:&str,
              relation:impl Fn(u8,u8)->bool)->Result<bool,String>{
        let mut left=0;let mut right=0;
        for x in values(self.masks[a],self.n) {
            for y in values(self.masks[b],self.n) {
                if relation(x,y) {left|=bit(x);right|=bit(y);}
            }
        }
        let x=self.reduce(a,left,kind)?;
        Ok(self.reduce(b,right,kind)?||x)
    }
    // Check either possible orientation of a missing-bulb thermometer.
    // Prefix/suffix feasibility is exact for monotone lines and never guesses.
    fn monotone_support(&self,cells:&[usize],ascending:bool)->Vec<Mask>{
        let len=cells.len();
        let mut forward=vec![vec![false;self.n+1];len];
        let mut backward=vec![vec![false;self.n+1];len];
        for d in values(self.masks[cells[0]],self.n){forward[0][d as usize]=true;}
        for k in 1..len{
            for d in values(self.masks[cells[k]],self.n){
                forward[k][d as usize]=(1..=self.n).any(|p|
                    forward[k-1][p] && (if ascending {p<d as usize}else{p>d as usize}));
            }
        }
        for d in values(self.masks[*cells.last().unwrap()],self.n){
            backward[len-1][d as usize]=true;
        }
        for k in (0..len-1).rev(){
            for d in values(self.masks[cells[k]],self.n){
                backward[k][d as usize]=(1..=self.n).any(|next|
                    backward[k+1][next] &&
                    (if ascending {(d as usize)<next}else{d as usize>next}));
            }
        }
        (0..len).map(|k|
            (1..=self.n as u8).filter(|&d|
                forward[k][d as usize]&&backward[k][d as usize])
                .fold(0,|mask,d|mask|bit(d))
        ).collect()
    }
    // Prefix/suffix sum DP handles full-length diagonal clues in polynomial
    // time. Relaxing non-repetition here is safe: it can only retain extras.
    fn sum_support(&self,cells:&[usize],target:u16)->Vec<Mask>{
        let len=cells.len();let limit=target as usize;
        if limit==0||limit>self.n*len{return vec![0;len];}
        let mut before=vec![vec![false;limit+1];len+1];
        let mut after=vec![vec![false;limit+1];len+1];
        before[0][0]=true;after[len][0]=true;
        for k in 0..len{
            for sum in 0..=limit{
                if !before[k][sum]{continue;}
                for d in values(self.masks[cells[k]],self.n){
                    let next=sum+d as usize;
                    if next<=limit{before[k+1][next]=true;}
                }
            }
        }
        for k in (0..len).rev(){
            for sum in 0..=limit{
                if !after[k+1][sum]{continue;}
                for d in values(self.masks[cells[k]],self.n){
                    let next=sum+d as usize;
                    if next<=limit{after[k][next]=true;}
                }
            }
        }
        (0..len).map(|k|{
            let mut mask=0;
            for d in values(self.masks[cells[k]],self.n){
                let digit=d as usize;
                if digit<=limit&&(0..=limit-digit).any(|sum|
                    before[k][sum]&&after[k+1][limit-sum-digit]){
                    mask|=bit(d);
                }
            }
            mask
        }).collect()
    }
    fn rule(&mut self,rule:&Rule)->Result<bool,String>{
        let cells=&rule.cells;
        if cells.is_empty()||cells.iter().any(|&i|i>=self.n*self.n)||
            (cells.len()<2&&!matches!(rule.kind.as_str(),
                "parity"|"anti_knight_anchors"|"anti_whisper_anchors")){
            return Err("变体坐标错误".into());
        }
        match rule.kind.as_str() {
            "parity"=>{
                if cells.len()!=1{return Err("奇偶标记只关联一个格".into());}
                let odd=match rule.dot.as_deref(){
                    Some("odd")=>true,Some("even")=>false,
                    _=>return Err("奇偶标记缺少类型".into())
                };
                let allowed=(1..=self.n as u8).filter(|d|(*d%2==1)==odd)
                    .fold(0,|m,d|m|bit(d));
                self.reduce(cells[0],allowed,"parity")
            },
            "inequality"|"clone"=>{
                if cells.len()!=2{return Err("比较规则需要两个格".into());}
                if rule.kind=="inequality"{
                    self.binary(cells[0],cells[1],"inequality",|a,b|a<b)
                }else{
                    if linked(self.n,cells[0],cells[1]){
                        return Err("同值克隆不能占据同一行列宫".into());
                    }
                    self.binary(cells[0],cells[1],"clone",|a,b|a==b)
                }
            },
            "anti_knight_anchors"|"anti_whisper_anchors"=>{
                if cells.len()!=1{return Err("局部锚点只关联一个格".into());}
                let anchor=cells[0];let mut changed=false;
                let neighborhood=if rule.kind=="anti_knight_anchors"{
                    knight_neighbors(self.n,anchor)
                }else{neighbors(self.n,anchor)};
                for other in neighborhood{
                    changed|=if rule.kind=="anti_knight_anchors"{
                        self.binary(anchor,other,"anti_knight_anchors",|a,b|a!=b)?
                    }else{
                        self.binary(anchor,other,"anti_whisper_anchors",
                            |a,b|a.abs_diff(b)<5)?
                    };
                }
                Ok(changed)
            },
            "thermo_unknown"=>{
                if cells.len()<3||cells.len()>5{
                    return Err("无圆头温度计长度必须为 3–5".into());
                }
                let asc=self.monotone_support(cells,true);
                let desc=self.monotone_support(cells,false);
                let mut changed=false;
                for (k,&cell) in cells.iter().enumerate(){
                    changed|=self.reduce(cell,asc[k]|desc[k],"thermo_unknown")?;
                }
                Ok(changed)
            },
            "little_killer"=>{
                if cells.len()<2||cells.len()>self.n||rule.sum.unwrap_or(0)==0{
                    return Err("小杀手斜线求和无效".into());
                }
                let first=(cells[1]/self.n).checked_sub(cells[0]/self.n);
                let col_up=cells[1]%self.n>cells[0]%self.n;
                if first!=Some(1)||cells.windows(2).any(|p|
                    p[1]/self.n!=p[0]/self.n+1 ||
                    (p[0]%self.n).abs_diff(p[1]%self.n)!=1 ||
                    (p[1]%self.n>p[0]%self.n)!=col_up){
                    return Err("小杀手必须沿同一条斜线向下延伸".into());
                }
                let supported=self.sum_support(cells,rule.sum.unwrap());
                let mut changed=false;
                for (k,&cell) in cells.iter().enumerate(){
                    changed|=self.reduce(cell,supported[k],"little_killer")?;
                }
                Ok(changed)
            },
            "kropki" => {
                match rule.dot.as_deref(){
                    Some("white")=>self.binary(cells[0],cells[1],"kropki",
                        |a,b|a.abs_diff(b)==1),
                    Some("black")=>self.binary(cells[0],cells[1],"kropki",
                        |a,b|a.max(b)==2*a.min(b)),
                    _=>Err("黑白点类型错误".into())
                }
            },
            "xv"=>self.binary(cells[0],cells[1],"xv",
                |a,b|a as u16+b as u16==rule.sum.unwrap_or(0)),
            "thermo"|"whisper" => {
                let mut changed=false;
                for pair in cells.windows(2) {
                    let delta=if rule.kind=="thermo" {
                        self.binary(pair[0],pair[1],"thermo",|a,b|a<b)?
                    }else{
                        self.binary(pair[0],pair[1],"whisper",|a,b|a.abs_diff(b)>=5)?
                    };
                    changed|=delta;
                }
                Ok(changed)
            },
            "entropic"|"modular" => {
                if self.n%3!=0 {return Err("该规则不支持此尺寸".into());}
                let orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
                let mut support=vec![0u16;cells.len()];
                for order in orders {
                    let cls=|d:u8| -> usize {
                        if rule.kind=="entropic" {
                            (d as usize-1)/(self.n/3)
                        }else{(d as usize-1)%3}
                    };
                    if cells.iter().enumerate().all(|(k,&i)|
                        values(self.masks[i],self.n).iter()
                            .any(|&d|cls(d)==order[k%3]))
                    {
                        for (k,&i) in cells.iter().enumerate() {
                            for d in values(self.masks[i],self.n) {
                                if cls(d)==order[k%3]{support[k]|=bit(d);}
                            }
                        }
                    }
                }
                let mut changed=false;
                for (i,&cell) in cells.iter().enumerate(){
                    changed|=self.reduce(cell,support[i],&rule.kind)?;
                }
                Ok(changed)
            },
            "killer"|"renban"|"arrow"|"between"|"region_sum" => {
                if cells.len()>5{return Err("变体路径过长".into());}
                let mut supports=vec![0u16;cells.len()];
                let mut chosen=Vec::new();
                let mut remaining=40000usize;
                let mut mandatory=full(self.n);
                let mut valid_tuples=0usize;
                self.enumerate(rule,0,&mut chosen,&mut supports,&mut mandatory,&mut valid_tuples,&mut remaining)?;
                let mut changed=false;
                let method=if rule.kind=="killer" {"killer_sum"}else{&rule.kind};
                for (k,&cell) in cells.iter().enumerate(){
                    changed|=self.reduce(cell,supports[k],method)?;
                }
                if self.tier>=2 && valid_tuples>0 && mandatory!=0
                    && matches!(rule.kind.as_str(),"killer"|"renban"|"arrow")
                {
                    let group=if rule.kind=="arrow" {&cells[1..]}else{cells};
                    for d in values(mandatory,self.n) {
                        let holders:Vec<usize>=group.iter().copied()
                            .filter(|&c|self.masks[c]&bit(d)!=0).collect();
                        if holders.len()<2 || holders.iter().any(|&c|self.masks[c]==bit(d)) {
                            continue;
                        }
                        for house in self.units.clone() {
                            if !holders.iter().all(|c|house.contains(c)) {continue;}
                            for &target in &house {
                                if !group.contains(&target) && (self.masks[target]&bit(d))!=0 {
                                    self.reason=cells.to_vec();
                                    changed|=self.reduce(target,!bit(d),"constraint_locked_digit")?;
                                }
                            }
                        }
                    }
                }
                Ok(changed)
            },
            _=>Err(format!("当前生成器暂不支持 {}",rule.kind))
        }
    }
    fn enumerate(&self,rule:&Rule,depth:usize,chosen:&mut Vec<u8>,
        supports:&mut [Mask],mandatory:&mut Mask,valid_tuples:&mut usize,
        budget:&mut usize)->Result<(),String>{
        if *budget==0 {return Err("约束搜索超过安全限额".into());}
        *budget-=1;
        if depth==rule.cells.len(){
            let valid=match rule.kind.as_str(){
                "killer"=>chosen.iter().map(|&d|d as u16).sum::<u16>()==
                    rule.sum.unwrap_or(0) &&
                    chosen.iter().copied().collect::<HashSet<_>>().len()==chosen.len(),
                "renban"=>chosen.iter().copied().collect::<HashSet<_>>().len()==chosen.len()
                    && chosen.iter().max().unwrap()-chosen.iter().min().unwrap()
                        ==chosen.len() as u8-1,
                "arrow"=>chosen[0] as u16==
                    chosen[1..].iter().map(|&d|d as u16).sum::<u16>(),
                "between"=>{
                    let low=chosen[0].min(*chosen.last().unwrap());
                    let high=chosen[0].max(*chosen.last().unwrap());
                    chosen[1..chosen.len()-1].iter().all(|&d|low<d&&d<high)
                },
                "region_sum"=>{
                    let mut sums=Vec::new();
                    let mut previous=box_id(self.n,rule.cells[0]);let mut sum=0u16;
                    for (k,&cell) in rule.cells.iter().enumerate(){
                        let b=box_id(self.n,cell);
                        if b!=previous{sums.push(sum);sum=0;previous=b;}
                        sum+=chosen[k] as u16;
                    }
                    sums.push(sum);
                    sums.len()>1 && sums.iter().all(|&x|x==sums[0])
                },
                _=>false
            };
            if valid {
                *valid_tuples+=1;
                let mut tuple_mask=0u16;
                let start=if rule.kind=="arrow" {1}else{0};
                for (i,&d) in chosen.iter().enumerate(){
                    supports[i]|=bit(d);
                    if i>=start {tuple_mask|=bit(d);}
                }
                *mandatory&=tuple_mask;
            }
            return Ok(());
        }
        let cell=rule.cells[depth];
        for d in values(self.masks[cell],self.n){
            if rule.kind=="killer"||rule.kind=="renban"{
                if chosen.contains(&d){continue;}
            }
            if rule.kind=="killer" &&
                chosen.iter().map(|&x|x as u16).sum::<u16>()+d as u16
                    >rule.sum.unwrap_or(0) {continue;}
            if rule.kind=="arrow"&&depth>0 &&
                chosen[1..].iter().map(|&x|x as u16).sum::<u16>()
                    +d as u16>self.n as u16 {continue;}
            if chosen.iter().enumerate().any(|(k,&old)|
                old==d&&linked(self.n,cell,rule.cells[k])) {continue;}
            chosen.push(d);
            self.enumerate(rule,depth+1,chosen,supports,mandatory,valid_tuples,budget)?;
            chosen.pop();
        }
        Ok(())
    }
    fn peer_eliminate_pass(&mut self)->Result<bool,String>{
        let snapshot=self.masks.clone();
        let mut changed=false;
        for house in self.units.clone(){
            let mut seen=0;
            for &i in &house {
                if count(snapshot[i])==1{
                    if seen&snapshot[i]!=0{return Err("数独某行列宫出现重复数字".into());}
                    seen|=snapshot[i];
                }
            }
            for &i in &house{
                if count(snapshot[i])>1 && (self.masks[i]&seen)!=0 {
                    self.reason=house.iter().copied().filter(|&other|
                        count(snapshot[other])==1 &&
                        snapshot[other]&self.masks[i]!=0).collect();
                    changed|=self.reduce(i,!seen,"peer_elimination")?;
                }
            }
        }
        Ok(changed)
    }
    fn hidden_single_pass(&mut self)->Result<bool,String>{
        let snapshot=self.masks.clone();
        for house in &self.units {
            let mut seen=0;
            for &i in house {
                if count(snapshot[i])==1{
                    if seen&snapshot[i]!=0{return Err("数独某行列宫出现重复数字".into());}
                    seen|=snapshot[i];
                }
            }
        }
        let n=self.n;
        let mut claimed:Vec<Option<u8>>=vec![None;n*n];
        let mut found:Vec<(usize,u8,Vec<usize>)>=Vec::new();
        // Scan boxes first, then rows, then columns so box hidden singles
        // are reported with their box as the witness house.
        let order=(2*n..self.units.len()).chain(0..n).chain(n..2*n);
        for u_idx in order {
            let house=&self.units[u_idx];
            for d in 1..=n as u8{
                let mut hit_count=0usize;
                let mut only_cell=0usize;
                for &i in house {
                    if snapshot[i]&bit(d)!=0 {
                        hit_count+=1;
                        only_cell=i;
                    }
                }
                if hit_count==0{return Err("某个数字没有候选位置".into());}
                if hit_count==1 && count(snapshot[only_cell])>1 {
                    if let Some(prev)=claimed[only_cell] {
                        if prev!=d {return Err("候选数字无解".into());}
                    } else {
                        claimed[only_cell]=Some(d);
                        found.push((only_cell,d,house.clone()));
                    }
                }
            }
        }
        found.sort_by_key(|(c,_,_)|*c);
        let mut changed=false;
        for (cell,d,house) in found {
            self.reason=house;
            changed|=self.reduce(cell,bit(d),"hidden_single")?;
        }
        Ok(changed)
    }
    fn houses(&mut self)->Result<bool,String>{
        let a=self.peer_eliminate_pass()?;
        let b=self.hidden_single_pass()?;
        Ok(a||b)
    }
    fn subsets(&mut self)->Result<bool,String>{
        let mut changed=false;
        for house in self.units.clone(){
            let unsolved:Vec<_>=house.iter().copied()
                .filter(|&i|count(self.masks[i])>1).collect();
            if unsolved.len()>=3 {
                // All 9×9 naked/hidden N-subsets, not only pairs and triples.
                // N=8 is meaningful as the dual of a hidden single; on 4×4
                // and 6×6 boards the maximum follows their actual domain.
                for size in 2..unsolved.len() {
                    for selected in combinations(&unsolved,size){
                        let union=selected.iter().fold(0,|a,&i|a|self.masks[i]);
                        if count(union)!=size as u32 {continue;}
                        for &cell in &unsolved {
                            if !selected.contains(&cell) && (self.masks[cell]&union)!=0 {
                                self.reason=selected.clone();
                                changed|=self.reduce(cell,!union,"naked_subset")?;
                            }
                        }
                    }
                }
                let solved_digits=house.iter().copied()
                    .filter(|&i|count(self.masks[i])==1)
                    .fold(0u16,|a,i|a|self.masks[i]);
                let unplaced:Vec<usize>=(1..=self.n)
                    .filter(|&d|solved_digits&bit(d as u8)==0).collect();
                for size in 2..unsolved.len().min(unplaced.len()) {
                    for chosen in combinations(&unplaced,size){
                        let union=chosen.iter().fold(0,|a,&d|a|bit(d as u8));
                        let locations:Vec<_>=unsolved.iter().copied()
                            .filter(|&i|self.masks[i]&union!=0).collect();
                        if locations.len()!=size||chosen.iter().any(|&d|
                            locations.iter().filter(|&&i|self.masks[i]&bit(d as u8)!=0).count()<2)
                            {continue;}
                        for &cell in &locations{
                            if (self.masks[cell]&!union)!=0 {
                                self.reason=locations.clone();
                                changed|=self.reduce(cell,union,"hidden_subset")?;
                            }
                        }
                    }
                }
            }
        }
        for a in 0..self.units.len(){
            for b in (a+1)..self.units.len(){
                let common:Vec<usize>=self.units[a].iter().copied()
                    .filter(|i|self.units[b].contains(i)).collect();
                if common.len()<2||common.len()>=self.n {continue;}
                for (source,dest) in [(a,b),(b,a)]{
                    for digit in 1..=self.n as u8{
                        if self.units[source].iter().any(|&i|self.masks[i]==bit(digit)) {continue;}
                        let positions:Vec<_>=self.units[source].iter().copied()
                            .filter(|&i|self.masks[i]&bit(digit)!=0).collect();
                        if positions.len()<2||
                           !positions.iter().all(|p|common.contains(p)){continue;}
                        for cell in self.units[dest].clone(){
                            if !common.contains(&cell) && (self.masks[cell]&bit(digit))!=0 {
                                self.reason=positions.clone();
                                changed|=self.reduce(cell,!bit(digit),"locked_candidate")?;
                            }
                        }
                    }
                }
            }
        }
        Ok(changed)
    }
    fn fish(&mut self,max_size:usize)->Result<bool,String>{
        let n=self.n;
        let mut changed=false;
        for axis in 0..2 {for digit in 1..=n as u8{
            let locations:Vec<Vec<usize>>=(0..n).map(|line|
                (0..n).filter(|&col|{
                    let cell=if axis==0{line*n+col}else{col*n+line};
                    self.masks[cell]&bit(digit)!=0
                }).collect()
            ).collect();
            for size in 2..=max_size.min(n-1){
                let possible:Vec<usize>=(0..n)
                    .filter(|&i|locations[i].len()>=2&&locations[i].len()<=size)
                    .collect();
                let method=match size {2=>"x_wing",3=>"swordfish",_=>"jellyfish"};
                for base in combinations(&possible,size){
                    let covers:BTreeSet<usize>=base.iter()
                        .flat_map(|&i|locations[i].iter().copied()).collect();
                    if covers.len()!=size{continue;}
                    for line in 0..n{
                        if base.contains(&line){continue;}
                        for &cover in &covers{
                            let cell=if axis==0{line*n+cover}else{cover*n+line};
                            let body:Vec<usize>=base.iter().flat_map(|&i|
                                locations[i].iter().map(move |&col|
                                    if axis==0{i*n+col}else{col*n+i})).collect();
                            let base_axis=if axis==0{"row"}else{"col"};
                            let cover_axis=if axis==0{"col"}else{"row"};
                            let mut bands:Vec<ProofBand>=base.iter().map(|&idx|ProofBand{
                                axis:base_axis.into(),index:idx,role:"base".into()
                            }).collect();
                            bands.extend(covers.iter().map(|&idx|ProofBand{
                                axis:cover_axis.into(),index:idx,role:"cover".into()
                            }));
                            let nodes:Vec<ProofNode>=body.iter().map(|&bc|ProofNode{
                                cell:bc,digit,colour:None,role:None
                            }).collect();
                            let proof=StepProof::fish(nodes,bands);
                            self.reason=body;
                            changed|=self.reduce_with_proof(cell,!bit(digit),method,proof)?;
                        }
                    }
                }
            }
        }}
        Ok(changed)
    }
    fn finned_x_wing(&mut self)->Result<bool,String>{
        let n=self.n;
        let mut changed=false;
        for axis in 0..2 {for digit in 1..=n as u8{
            let locations:Vec<Vec<usize>>=(0..n).map(|line|
                (0..n).filter(|&col|{
                    let cell=if axis==0{line*n+col}else{col*n+line};
                    self.masks[cell]&bit(digit)!=0
                }).collect()
            ).collect();
            for a in 0..n {
                if locations[a].len()!=2 {continue;}
                let (c1,c2)=(locations[a][0],locations[a][1]);
                for b in 0..n {
                    if b==a || locations[b].len()<3 || locations[b].len()>4 {continue;}
                    let mut in_cover=Vec::new();
                    let mut fins=Vec::new();
                    for &c in &locations[b] {
                        let cell=if axis==0{b*n+c}else{c*n+b};
                        if c==c1 || c==c2 {in_cover.push(cell);}else{fins.push(cell);}
                    }
                    if in_cover.is_empty() || fins.is_empty() {continue;}
                    let fin_box=box_id(n,fins[0]);
                    if fins.iter().any(|&f|box_id(n,f)!=fin_box) {continue;}
                    let body:Vec<usize>=[
                        if axis==0{a*n+c1}else{c1*n+a},
                        if axis==0{a*n+c2}else{c2*n+a},
                    ].into_iter().chain(in_cover.iter().copied()).chain(fins.iter().copied()).collect();
                    let base_axis=if axis==0{"row"}else{"col"};
                    let cover_axis=if axis==0{"col"}else{"row"};
                    let bands=vec![
                        ProofBand{axis:base_axis.into(),index:a,role:"base".into()},
                        ProofBand{axis:base_axis.into(),index:b,role:"base".into()},
                        ProofBand{axis:cover_axis.into(),index:c1,role:"cover".into()},
                        ProofBand{axis:cover_axis.into(),index:c2,role:"cover".into()},
                    ];
                    let nodes:Vec<ProofNode>=body.iter().map(|&bc|ProofNode{
                        cell:bc,digit,colour:None,role:None
                    }).collect();
                    let proof=StepProof::fish(nodes,bands);
                    for &cover in &[c1,c2] {
                        for line in 0..n {
                            if line==a || line==b {continue;}
                            let target=if axis==0{line*n+cover}else{cover*n+line};
                            if box_id(n,target)!=fin_box {continue;}
                            if self.masks[target]&bit(digit)==0 {continue;}
                            self.reason=body.clone();
                            changed|=self.reduce_with_proof(target,!bit(digit),"finned_x_wing",proof.clone())?;
                        }
                    }
                }
            }
        }}
        Ok(changed)
    }
    fn xy_wing(&mut self)->Result<bool,String>{
        let n=self.n;
        let mut changed=false;
        let bivalues:Vec<usize>=(0..n*n).filter(|&i|count(self.masks[i])==2).collect();
        for &pivot in &bivalues{
            let adjacent:Vec<_>=bivalues.iter().copied()
                .filter(|&j|linked(n,pivot,j)).collect();
            for &a in &adjacent{
                let common=self.masks[pivot]&self.masks[a];
                if count(common)!=1{continue;}
                let other=self.masks[pivot]&!common;
                let z=self.masks[a]&!common;
                for &b in &adjacent{
                    if b==a||self.masks[b]!=(other|z) {continue;}
                    let z_digit=sole(z);
                    let p_c=sole(common);
                    let p_o=sole(other);
                    let proof=StepProof::wing(
                        vec![
                            ProofNode{cell:pivot,digit:p_c,colour:None,role:Some("pivot".into())},
                            ProofNode{cell:pivot,digit:p_o,colour:None,role:Some("pivot".into())},
                            ProofNode{cell:a,digit:z_digit,colour:None,role:Some("pincer".into())},
                            ProofNode{cell:b,digit:z_digit,colour:None,role:Some("pincer".into())},
                        ],
                        vec![
                            ProofLink{from:0,to:2,strong:false},
                            ProofLink{from:1,to:3,strong:false},
                        ],
                    );
                    for cell in 0..n*n{
                        if cell!=pivot&&cell!=a&&cell!=b &&
                           linked(n,cell,a)&&linked(n,cell,b){
                            self.reason=vec![pivot,a,b];
                            changed|=self.reduce_with_proof(cell,!z,"xy_wing",proof.clone())?;
                        }
                    }
                }
            }
        }
        Ok(changed)
    }
    fn skyscraper(&mut self)->Result<bool,String>{
        let n=self.n;
        let mut changed=false;
        for axis in 0..2 {for digit in 1..=n as u8 {
            let links:Vec<Vec<usize>>=(0..n).map(|line|
                (0..n).filter(|&col|{
                    let cell=if axis==0{line*n+col}else{col*n+line};
                    self.masks[cell]&bit(digit)!=0
                }).collect()).collect();
            for a in 0..n{
                if links[a].len()!=2{continue;}
                for b in a+1..n{
                    if links[b].len()!=2{continue;}
                    let shared:Vec<_>=links[a].iter().copied()
                        .filter(|c|links[b].contains(c)).collect();
                    if shared.len()!=1{continue;}
                    let ca=*links[a].iter().find(|&&c|c!=shared[0]).unwrap();
                    let cb=*links[b].iter().find(|&&c|c!=shared[0]).unwrap();
                    let roof_a=if axis==0{a*n+ca}else{ca*n+a};
                    let roof_b=if axis==0{b*n+cb}else{cb*n+b};
                    for cell in 0..n*n{
                        if cell!=roof_a&&cell!=roof_b&&
                            linked(n,cell,roof_a)&&linked(n,cell,roof_b){
                            self.reason=vec![roof_a,roof_b,
                                if axis==0{a*n+shared[0]}else{shared[0]*n+a},
                                if axis==0{b*n+shared[0]}else{shared[0]*n+b}];
                            changed|=self.reduce(cell,!bit(digit),"skyscraper")?;
                        }
                    }
                }
            }
        }}
        Ok(changed)
    }
    fn xyz_wing(&mut self)->Result<bool,String>{
        let n=self.n;
        let mut changed=false;
        let two:Vec<usize>=(0..n*n).filter(|&i|count(self.masks[i])==2).collect();
        for pivot in 0..n*n{
            if count(self.masks[pivot])!=3{continue;}
            let wings:Vec<usize>=two.iter().copied()
                .filter(|&i|linked(n,pivot,i)&&self.masks[i]&!self.masks[pivot]==0)
                .collect();
            for x in 0..wings.len(){for y in x+1..wings.len(){
                let a=wings[x];let b=wings[y];
                let shared=self.masks[a]&self.masks[b];
                if count(shared)!=1||(self.masks[a]|self.masks[b])!=self.masks[pivot]
                    {continue;}
                let z_digit=sole(shared);
                let proof=StepProof::wing(
                    vec![
                        ProofNode{cell:pivot,digit:z_digit,colour:None,role:Some("pivot".into())},
                        ProofNode{cell:a,digit:z_digit,colour:None,role:Some("pincer".into())},
                        ProofNode{cell:b,digit:z_digit,colour:None,role:Some("pincer".into())},
                    ],
                    vec![
                        ProofLink{from:0,to:1,strong:false},
                        ProofLink{from:0,to:2,strong:false},
                    ],
                );
                for cell in 0..n*n{
                    if cell!=pivot&&cell!=a&&cell!=b&&
                        linked(n,cell,pivot)&&linked(n,cell,a)&&linked(n,cell,b){
                        self.reason=vec![pivot,a,b];
                        changed|=self.reduce_with_proof(cell,!shared,"xyz_wing",proof.clone())?;
                    }
                }
            }}
        }
        Ok(changed)
    }
    fn xy_chains(&mut self)->Result<bool,String>{
        let n=self.n;
        // Paths of bivalue strong links alternating across weak peer links.
        // A path starting with candidate d and ending with candidate d
        // excludes d from cells seeing both ends.
        let snapshot=self.masks.clone();
        let mut eliminations=Vec::new();
        fn dfs(n:usize,masks:&[Mask],path:&mut Vec<usize>,link:u8,target:u8,
               out:&mut Vec<(usize,Mask,Vec<usize>)>,max_depth:usize) {
            if path.len()>=max_depth{return;}
            let current=*path.last().unwrap();
            for next in 0..n*n{
                if path.contains(&next)||count(masks[next])!=2||
                    !linked(n,current,next)||masks[next]&bit(link)==0 {continue;}
                let next_link=sole(masks[next]&!bit(link));
                if next_link==target&&path.len()>=2{
                    let start=path[0];
                    for cell in 0..n*n{
                        if cell!=start&&cell!=next&&
                            linked(n,cell,start)&&linked(n,cell,next){
                            let mut witness=path.clone();
                            witness.push(next);
                            out.push((cell,bit(target),witness));
                        }
                    }
                }else{
                    path.push(next);
                    dfs(n,masks,path,next_link,target,out,max_depth);
                    path.pop();
                }
            }
        }
        for i in 0..n*n{
            if count(snapshot[i])!=2{continue;}
            for target in values(snapshot[i],n){
                let link=sole(snapshot[i]&!bit(target));
                dfs(n,&snapshot,&mut vec![i],link,target,&mut eliminations,6);
            }
        }
        for (cell,mask,witness) in eliminations{
            self.reason=witness.clone();
            let mut incoming=values(mask,n)[0];
            let mut nodes=Vec::new();
            for &node in &witness {
                let outgoing=sole(snapshot[node]&!bit(incoming));
                nodes.push(ProofNode{cell:node,digit:incoming,colour:None,role:None});
                nodes.push(ProofNode{cell:node,digit:outgoing,colour:None,role:None});
                incoming=outgoing;
            }
            let certificate=StepProof::chain(nodes);
            if self.reduce_with_proof(cell,!mask,"xy_chain",certificate)?{
                // Rebuild the candidate graph after each deduction. A second
                // witness from the original snapshot may no longer exist.
                return Ok(true);
            }
        }
        Ok(false)
    }
    fn run(mut self)->Result<Proof,String>{
        for iteration in 0..150 {
            let mut changed=self.houses()?;
            for rule in self.rules.clone(){
                self.reason=rule.cells.clone();
                changed|=self.rule(&rule)?;
            }
            if self.tier>=2{changed|=self.subsets()?;}
            if !changed && self.tier>=3{
                changed|=self.fish(3)?;
                if !changed{changed|=self.finned_x_wing()?;}
                if !changed{changed|=self.xy_wing()?;}
                if !changed{changed|=self.skyscraper()?;}
                if !changed{changed|=self.two_string_kite()?;}
            }
            if !changed && self.tier>=4{
                changed|=self.fish(4)?;
                if !changed{changed|=self.xyz_wing()?;}
                if !changed{changed|=self.xy_chains()?;}
                if !changed{changed|=self.w_wing()?;}
                if !changed{changed|=self.simple_coloring()?;}
                if !changed{changed|=self.x_chain()?;}
                if !changed{changed|=self.advanced_patterns()?;}
                if !changed{changed|=self.als_advanced()?;}
            }
            if !changed{break;}
            if iteration==149{return Err("无猜测求解步数超出安全限制".into());}
        }
        let solved=self.masks.iter().all(|&mask|count(mask)==1);
        Ok(Proof{
            solved,values:if solved{self.masks.iter().map(|&x|sole(x)).collect()}
                else{vec![]},
            masks:self.masks,methods:self.methods,trace:self.steps
        })
    }
}
fn solve(n:usize,givens:&[u8],rules:&[Rule],tier:u8,
         trace:bool,disabled:Option<&str>)->Result<Proof,String>{
    Solver::new(n,givens,rules,tier,trace,disabled)?.run()
}
/// One verified deduction from the exact same Rust candidate engine used
/// by the generator. Player pencil marks are annotations, not solver axioms.
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct HintResponse {
    pub status: String,
    pub step: Option<Step>,
    pub level: u8,
}

fn validate_hint_rule(n:usize,rule:&Rule)->bool {
    let single=matches!(rule.kind.as_str(),
        "parity"|"anti_knight_anchors"|"anti_whisper_anchors");
    let valid_kind=matches!(rule.kind.as_str(),
        "killer"|"kropki"|"thermo"|"renban"|"whisper"|
        "arrow"|"xv"|"entropic"|"modular"|"between"|"region_sum"|
        "parity"|"inequality"|"clone"|"thermo_unknown"|"little_killer"|
        "anti_knight_anchors"|"anti_whisper_anchors");
    if !valid_kind {return false;}
    let len_ok=if single {rule.cells.len()==1}else{rule.cells.len()>=2};
    len_ok && rule.cells.iter().all(|&i|i<n*n)
}

fn is_batchable_method(method:&str)->bool {
    matches!(method,
        "locked_candidate"|"naked_subset"|"hidden_subset"|"constraint_locked_digit"|
        "x_wing"|"finned_x_wing"|"swordfish"|"jellyfish"|"franken_fish"|"mutant_fish"|
        "xy_wing"|"xyz_wing"|"w_wing"|"wxyz_wing"|
        "skyscraper"|"two_string_kite"|"empty_rectangle"|"sue_de_coq"|
        "simple_coloring"|"medusa_wrap"|"medusa_trap"|
        "x_chain"|"xy_chain"|"aic"|
        "als_xy_wing"|"als_xy_chain"|"death_blossom")
}

/// Merge consecutive non-placement eliminations sharing the exact same
/// (method, sources, removed) proof into one batched step with proof_domains.
fn batch_trace_steps(trace:&[Step])->Vec<Step> {
    let mut result:Vec<Step>=Vec::with_capacity(trace.len());
    let mut i=0;
    while i<trace.len() {
        let first=&trace[i];
        let placement=first.remaining.len()==1 && first.before.len()>1;
        if placement || !is_batchable_method(&first.method) {
            result.push(first.clone());
            i+=1;
            continue;
        }
        let mut cells=vec![first.cell];
        let mut domains=BTreeMap::new();
        domains.insert(first.cell,first.before.clone());
        let mut j=i+1;
        while j<trace.len() {
            let next=&trace[j];
            let next_placement=next.remaining.len()==1 && next.before.len()>1;
            if next_placement
                || next.method!=first.method
                || next.sources!=first.sources
                || next.removed!=first.removed
                || cells.contains(&next.cell)
            {
                break;
            }
            cells.push(next.cell);
            domains.insert(next.cell,next.before.clone());
            j+=1;
        }
        let mut merged=first.clone();
        if cells.len()>=2 {
            merged.affected_cells=cells;
            merged.proof_domains=domains;
        }
        result.push(merged);
        i=j;
    }
    result
}

fn step_targets(step:&Step)->Vec<usize> {
    if step.affected_cells.is_empty() {
        vec![step.cell]
    } else {
        step.affected_cells.clone()
    }
}

/// Filter a candidate step to the requested scope cells, picking the first
/// actionable in-scope cell as primary target.
fn scope_step(step:&Step,scope:&[usize],notes:&[Vec<u8>])->Option<Step> {
    let in_scope:Vec<usize>=step_targets(step).into_iter()
        .filter(|c|scope.contains(c)).collect();
    if in_scope.is_empty() {return None;}
    let mut out=step.clone();
    let preferred=in_scope.iter().copied().find(|&c|
        notes.get(c).is_some_and(|m|!m.is_empty() &&
            step.removed.iter().any(|d|m.contains(d)))
    ).unwrap_or(in_scope[0]);
    if preferred!=out.cell {
        if let Some(before)=out.proof_domains.get(&preferred).cloned() {
            let remaining:Vec<u8>=before.iter().copied()
                .filter(|d|!out.removed.contains(d)).collect();
            out.before=before;
            out.remaining=remaining;
        }
        out.cell=preferred;
    }
    if out.affected_cells.is_empty() {
        out.proof_domains.retain(|k,_|k==&out.cell);
    } else if in_scope.len()==1 {
        out.affected_cells.clear();
        out.proof_domains.retain(|k,_|k==&out.cell);
    } else {
        out.affected_cells=in_scope.clone();
        out.proof_domains.retain(|k,_|in_scope.contains(k));
    }
    Some(out)
}

fn step_actionable_metrics(step:&Step,notes:&[Vec<u8>])->(bool,usize) {
    let targets=step_targets(step);
    let mut any_marked=false;
    let mut marked_count=0usize;
    let mut theoretical_count=0usize;
    for cell in targets {
        let marked=notes.get(cell).filter(|m|!m.is_empty());
        if let Some(marks)=marked {
            let hits=step.removed.iter().filter(|d|marks.contains(d)).count();
            if hits>0 {
                any_marked=true;
                marked_count+=hits;
            }
        } else {
            theoretical_count+=step.removed.len();
        }
    }
    if any_marked {
        (true,marked_count)
    } else {
        (false,theoretical_count)
    }
}

pub fn next_hint(n:usize,grid:&[u8],rules:&[Rule],tier:u8)
    -> Result<HintResponse,String> {
    next_hint_with_notes(n,grid,rules,tier,&[])
}

/// Use center (or fallback corner) notes to avoid re-teaching eliminations
/// already recorded on the board. Notes are NEVER passed into the deduction
/// solver as assumed facts: incomplete notes must not create false proofs.
pub fn next_hint_with_notes(n:usize,grid:&[u8],rules:&[Rule],tier:u8,
    notes:&[Vec<u8>]) -> Result<HintResponse,String> {
    next_hint_with_focus(n,grid,rules,tier,notes,None)
}

/// Select a named chain/colour deduction from the SAME native Rust solver
/// trace used by the standard hint, generator and lesson engine. No outside
/// sudoku-core, SudokuCoach board, or simulated proof is involved.
pub fn next_hint_with_focus(n:usize,grid:&[u8],rules:&[Rule],tier:u8,
    notes:&[Vec<u8>],focus:Option<&str>) -> Result<HintResponse,String> {
    next_hint_mode(n,grid,rules,tier,notes,focus,false,None)
}

/// Hint+ only: nonempty notes are candidate domains, never generator axioms.
pub fn next_hint_trusting_notes(n:usize,grid:&[u8],rules:&[Rule],tier:u8,
    notes:&[Vec<u8>],focus:Option<&str>) -> Result<HintResponse,String> {
    next_hint_mode(n,grid,rules,tier,notes,focus,true,None)
}

/// Unified entry point supporting optional region scope filtering directly
/// inside the native Rust solver without falling back to the JS engine.
pub fn next_hint_scoped(n:usize,grid:&[u8],rules:&[Rule],tier:u8,
    notes:&[Vec<u8>],focus:Option<&str>,trust_notes:bool,scope:Option<&[usize]>)
    -> Result<HintResponse,String> {
    next_hint_mode(n,grid,rules,tier,notes,focus,trust_notes,scope)
}

fn matches_focus(key:&str,method:&str)->bool {
    match method {
        "chain"=>matches!(key,"x_chain"|"xy_chain"|"aic"),
        "colour"=>matches!(key,"simple_coloring"|"medusa_wrap"|"medusa_trap"),
        _=>key==method,
    }
}

fn pick_best_wave_step(raw_steps:&[Step],grid:&[u8],notes:&[Vec<u8>],
    focus:Option<&str>,scope:Option<&[usize]>,trust_notes:bool) -> Option<(bool,Step)> {
    if raw_steps.is_empty() {return None;}
    let mut options=batch_trace_steps(raw_steps);
    if let Some(method)=focus {
        options.retain(|step|matches_focus(&step.method,method) && step.proof.is_some());
    }
    if let Some(scope_cells)=scope {
        options=options.iter()
            .filter_map(|step|scope_step(step,scope_cells,notes))
            .collect();
    }
    let mut best:Option<((u8,u8,u8,usize,usize),&Step)>=None;
    for (index,step) in options.iter().enumerate() {
        if grid[step.cell]!=0 {continue;}
        let (any_marked,count)=step_actionable_metrics(step,notes);
        let placement=step.remaining.len()==1 && step.method!="search_contradiction"
            && (trust_notes || step.before.len()>1);
        if !placement && count==0 {continue;}
        let category=if placement {3}else if count>=2 {2}else {1};
        let actionable=placement || any_marked;
        let eff_count=if placement {1}else {count};
        let rank=(actionable as u8,category,5-level_of(&step.method),eff_count,usize::MAX-index);
        if best.as_ref().is_none_or(|(prior,_)|rank>*prior) {
            best=Some((rank,step));
        }
    }
    best.map(|((act,_,_,_,_),step)|(act!=0,step.clone()))
}

fn has_wave_placement(raw_steps:&[Step],trust_notes:bool)->bool {
    raw_steps.iter().any(|s|
        s.remaining.len()==1 && s.method!="search_contradiction"
            && (trust_notes || s.before.len()>1))
}

#[allow(clippy::too_many_arguments)]
fn inspect_wave(raw:&[Step],grid:&[u8],notes:&[Vec<u8>],focus:Option<&str>,
    scope:Option<&[usize]>,trust_notes:bool,
    any_trace_steps:&mut bool,actionable_pick:&mut Option<Step>,
    fallback_pick:&mut Option<Step>,solver_trace:&mut bool) {
    if !raw.is_empty() {*any_trace_steps=true;}
    if actionable_pick.is_none() {
        if let Some((is_actionable,step))=pick_best_wave_step(raw,grid,notes,focus,scope,trust_notes) {
            if is_actionable {
                *actionable_pick=Some(step);
                *solver_trace=false;
            } else if fallback_pick.is_none() {
                *fallback_pick=Some(step);
            }
        }
    }
    if actionable_pick.is_none() && focus.is_none() && has_wave_placement(raw,trust_notes) {
        *solver_trace=false;
    }
}

#[allow(clippy::too_many_arguments)]
fn solve_hint_waves(solver:&mut Solver,grid:&[u8],notes:&[Vec<u8>],
    focus:Option<&str>,scope:Option<&[usize]>,trust_notes:bool,
    wave0_prefix:Vec<Step>) -> Result<(Option<Step>,Option<Step>,bool,bool),String> {
    let any_notes=notes.iter().any(|m|!m.is_empty());
    let mut actionable_pick:Option<Step>=None;
    let mut fallback_pick:Option<Step>=None;
    let mut any_trace_steps=false;

    for iteration in 0..150 {
        let mut changed;
        if iteration==0 {
            let p_changed=solver.peer_eliminate_pass()?;
            let raw_peer=std::mem::take(&mut solver.steps);
            let h_changed=solver.hidden_single_pass()?;
            let hs_steps=std::mem::take(&mut solver.steps);
            changed=p_changed||h_changed;
            if solver.trace || !raw_peer.is_empty() || !hs_steps.is_empty() || !wave0_prefix.is_empty() {
                let mut wave0=wave0_prefix.clone();
                if !trust_notes && focus.is_none() {
                    if !raw_peer.is_empty() {any_trace_steps=true;}
                } else {
                    wave0.extend(raw_peer);
                }
                wave0.extend(hs_steps);
                inspect_wave(&wave0,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
        } else {
            let p_changed=solver.peer_eliminate_pass()?;
            let h_changed=solver.hidden_single_pass()?;
            changed=p_changed||h_changed;
            let raw=std::mem::take(&mut solver.steps);
            inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
        }

        for rule in solver.rules.clone() {
            solver.reason=rule.cells.clone();
            changed|=solver.rule(&rule)?;
        }
        let rule_steps=std::mem::take(&mut solver.steps);
        inspect_wave(&rule_steps,grid,notes,focus,scope,trust_notes,
            &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);

        if solver.tier>=2 {
            changed|=solver.subsets()?;
            let sub_steps=std::mem::take(&mut solver.steps);
            inspect_wave(&sub_steps,grid,notes,focus,scope,trust_notes,
                &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
        }

        if !changed && solver.tier>=3 {
            let c=solver.fish(3)?; changed|=c;
            let raw=std::mem::take(&mut solver.steps);
            inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            if !changed {
                let c=solver.finned_x_wing()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.xy_wing()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.skyscraper()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.two_string_kite()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
        }

        if !changed && solver.tier>=4 {
            let c=solver.fish(4)?; changed|=c;
            let raw=std::mem::take(&mut solver.steps);
            inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            if !changed {
                let c=solver.xyz_wing()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.xy_chains()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.w_wing()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.simple_coloring()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.x_chain()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.advanced_patterns()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
            if !changed {
                let c=solver.als_advanced()?; changed|=c;
                let raw=std::mem::take(&mut solver.steps);
                inspect_wave(&raw,grid,notes,focus,scope,trust_notes,
                    &mut any_trace_steps,&mut actionable_pick,&mut fallback_pick,&mut solver.trace);
            }
        }

        if iteration==0 && actionable_pick.is_none() && fallback_pick.is_some()
            && !any_notes && focus.is_none() {
            solver.trace=false;
        }
        if !changed {break;}
        if iteration==149 {return Err("无猜测求解步数超出安全限制".into());}
    }
    let solved=solver.masks.iter().all(|&mask|count(mask)==1);
    Ok((actionable_pick,fallback_pick,any_trace_steps,solved))
}

fn next_hint_mode(n:usize,grid:&[u8],rules:&[Rule],tier:u8,
    notes:&[Vec<u8>],focus:Option<&str>,trust_notes:bool,scope:Option<&[usize]>)
    -> Result<HintResponse,String> {
    if let Some(method)=focus {
        if !matches!(method,"chain"|"colour"|"x_chain"|"xy_chain"|
            "aic"|"simple_coloring"|"medusa_wrap"|"medusa_trap") {
            return Err("未知的链与染色技巧".into());
        }
        if tier<4 {return Err("链与染色需要最高技巧等级 4".into());}
    }
    if !matches!(n,4|6|9) || !(1..=5).contains(&tier) || grid.len()!=n*n {
        return Err("仅支持 4×4 / 6×6 / 9×9 与提示等级 1–5".into());
    }
    if (!notes.is_empty() && notes.len()!=n*n) ||
       notes.iter().flatten().any(|&digit|digit==0||digit>n as u8) {
        return Err("玩家候选标记格式错误".into());
    }
    if rules.len()>256 || rules.iter().any(|rule|!validate_hint_rule(n,rule)) {
        return Err("存在无法安全解释的变体规则".into());
    }
    let active_scope=scope.filter(|s|!s.is_empty());
    if trust_notes && notes.iter().any(|m|!m.is_empty()) {
        return trusted_domain_hint(n,grid,rules,tier,notes,focus,active_scope);
    }
    let mut solver=Solver::new(n,grid,rules,tier.min(4),true,None)?;
    if solver.masks.iter().all(|&mask|count(mask)==1) {
        return Ok(HintResponse{status:"complete".into(),step:None,level:0});
    }
    // Aggregate the exclusions from ALL visible fixed peers of each cell.
    // These are independently proven by row/column/box uniqueness, and give
    // the player one meaningful batch instead of a stream of single removals.
    // Do not derive these groups from incomplete handwritten notes.
    let mut wave0_prefix=Vec::<Step>::new();
    if focus.is_none() {
        let houses=units(n);
        for cell in 0..n*n {
            if grid[cell]!=0 {continue;}
            let mut removed=Vec::<u8>::new();
            let mut sources=Vec::<usize>::new();
            for house in houses.iter().filter(|h|h.contains(&cell)) {
                for &source in house {
                    let digit=grid[source];
                    if source!=cell && digit!=0 {
                        if !removed.contains(&digit) {removed.push(digit);}
                        if !sources.contains(&source) {sources.push(source);}
                    }
                }
            }
            if removed.is_empty() || removed.len()>=n {continue;}
            removed.sort_unstable();
            wave0_prefix.push(Step{method:"peer_elimination".into(),cell,
                remaining:(1..=n as u8).filter(|d|!removed.contains(d)).collect(),
                before:(1..=n as u8).collect(),removed,sources,proof:None,
                affected_cells:vec![],proof_domains:BTreeMap::new()});
        }
    }
    let (actionable,fallback,any_trace,solved)=
        solve_hint_waves(&mut solver,grid,notes,focus,active_scope,false,wave0_prefix)?;
    if let Some(step)=actionable.or(fallback) {
        return Ok(HintResponse{
            status:"step".into(),level:level_of(&step.method),step:Some(step)
        });
    }
    if active_scope.is_some() {
        return Ok(HintResponse{
            status:"region_stalled".into(),step:None,level:tier.min(4)});
    }
    if focus.is_some() {
        return Ok(HintResponse{
            status:"stalled".into(),step:None,level:4});
    }
    // The solver may still have deductions, but all candidate removals are
    // already absent from every annotated cell. Never recycle a stale hint or
    // pretend these notes are validated premises for deeper techniques.
    if any_trace && (tier<5 || solved){
        return Ok(HintResponse{
            status:"notes_current".into(),step:None,level:tier.min(4)});
    }
    // If tier 4 genuinely stalled and all of its already-recorded
    // eliminations are redundant, an explicitly requested tier 5 may still
    // try a bounded search proof for one of the remaining handwritten digits.
    if tier<5 {
        return Ok(HintResponse{status:"stalled".into(),step:None,level:tier});
    }
    let proof_masks=solver.masks;
    // Tier 5 is a deliberately separate, bounded proof by contradiction,
    // NOT a fabricated human-technique deduction. We only remove a tested
    // candidate after exhaustively proving that its branch has no solution.
    let (solutions,answer)=match exact_count(n,grid,rules,20_000) {
        Ok(result)=>result,
        Err(_)=>return Ok(HintResponse{
            status:"search_limit".into(),step:None,level:5}),
    };
    if solutions!=1 {
        return Ok(HintResponse{status:"not_unique".into(),step:None,level:5});
    }
    let mut choices:Vec<usize>=(0..n*n)
        .filter(|&i|count(proof_masks[i])>1 &&
            active_scope.is_none_or(|s|s.contains(&i)))
        .collect();
    choices.sort_by_key(|&i|(
        notes.get(i).is_none_or(|marked|marked.is_empty()),
        count(proof_masks[i])
    ));
    for &cell in choices.iter().take(4) {
        let candidates=values(proof_masks[cell],n);
        let prioritized=notes.get(cell).filter(|marked|!marked.is_empty());
        for candidate in candidates {
            if candidate==answer[cell] ||
                prioritized.is_some_and(|marked|!marked.contains(&candidate)) {
                continue;
            }
            let mut hypothetical=grid.to_vec();
            hypothetical[cell]=candidate;
            if let Ok((0,_))=exact_count(n,&hypothetical,rules,20_000) {
                let after=proof_masks[cell]&!bit(candidate);
                return Ok(HintResponse{status:"step".into(),level:5,
                    step:Some(Step{method:"search_contradiction".into(),cell,
                        removed:vec![candidate],remaining:values(after,n),
                        before:values(proof_masks[cell],n),sources:vec![cell],
                        proof:None,affected_cells:vec![],proof_domains:BTreeMap::new()})});
            }
        }
    }
    Ok(HintResponse{status:"search_limit".into(),step:None,level:5})
}

// All native tactics operate on the same seeded masks, including variants,
// fish, wings, chains, colouring and ALS. Never use exact search on assumptions.
fn trusted_domain_hint(n:usize,grid:&[u8],rules:&[Rule],tier:u8,
    notes:&[Vec<u8>],focus:Option<&str>,scope:Option<&[usize]>) -> Result<HintResponse,String> {
    let mut solver=Solver::new(n,grid,rules,tier.min(4),true,None)?;
    for (i,marks) in notes.iter().enumerate(){
        if grid[i]==0 && !marks.is_empty(){
            solver.masks[i]=marks.iter().fold(0,|mask,&d|mask|bit(d));
        }
    }
    let mut wave0_prefix=Vec::<Step>::new();
    if focus.is_none(){
        for (i,marks) in notes.iter().enumerate(){
            if grid[i]==0 && marks.len()==1 {
                let d=marks[0];
                wave0_prefix.push(Step{method:"naked_single".into(),cell:i,
                    before:vec![d],remaining:vec![d],removed:vec![],sources:vec![i],
                    proof:None,affected_cells:vec![],proof_domains:BTreeMap::new()});
            }
        }
    }
    let (actionable,fallback,_,_)=match solve_hint_waves(
        &mut solver,grid,notes,focus,scope,true,wave0_prefix
    ){
        Ok(res)=>res,
        Err(_)=>return Ok(HintResponse{status:"notes_conflict".into(),step:None,level:0}),
    };
    if let Some(step)=actionable.or(fallback) {
        return Ok(HintResponse{status:"step".into(),level:level_of(&step.method),step:Some(step)});
    }
    if scope.is_some() {
        return Ok(HintResponse{status:"region_stalled".into(),step:None,level:tier.min(4)});
    }
    Ok(HintResponse{status:"notes_current".into(),step:None,level:tier.min(4)})
}

/// Exact solution counting is separate from the deduction-only proof.
fn exact_count(n:usize,givens:&[u8],rules:&[Rule],node_limit:usize)
    -> Result<(usize,Vec<u8>),String>{
    let start=Solver::new(n,givens,rules,1,false,None)?.masks;
    let mut nodes=0usize;let mut answer=vec![];
    fn branch(n:usize,masks:Vec<Mask>,rules:&[Rule],nodes:&mut usize,
              max_nodes:usize,answer:&mut Vec<u8>)->Result<usize,String>{
        *nodes+=1;
        if *nodes>max_nodes {return Err("精确验证搜索超出本机计算上限".into());}
        let proof=match Solver::from_masks(n,masks,rules,1)?.run(){
            Ok(value)=>value,
            Err(_)=>return Ok(0)
        };
        if proof.solved{
            if answer.is_empty(){*answer=proof.values;}
            return Ok(1);
        }
        let index=(0..n*n).filter(|&i|count(proof.masks[i])>1)
            .min_by_key(|&i|count(proof.masks[i])).unwrap();
        let mut total=0;
        for d in values(proof.masks[index],n){
            let mut next=proof.masks.clone();next[index]=bit(d);
            total+=branch(n,next,rules,nodes,max_nodes,answer)?;
            if total>=2{return Ok(2);}
        }
        Ok(total)
    }
    let solutions=branch(n,start,rules,&mut nodes,node_limit,&mut answer)?;
    Ok((solutions,answer))
}

#[derive(Clone,Debug,Deserialize)]
#[serde(rename_all="camelCase")]
pub struct CreateRequest {
    pub id: String,
    pub size: usize,
    pub tier: u8,
    #[serde(default)]
    pub variants: Vec<String>,
    #[serde(default)]
    pub focus: Option<String>,
    #[serde(default)]
    pub density: Option<String>,
    #[serde(default)]
    pub seed: Option<u64>,
    #[serde(default)]
    pub attempts: Option<usize>,
    /// Training only: requiring a real trace step is sufficient; it need not
    /// be the unique method that can finish the entire puzzle.
    #[serde(default)]
    pub practice: bool,
}
#[derive(Clone,Debug,Serialize)]
#[serde(rename_all="camelCase")]
pub struct CreateResponse {
    pub puzzle: Value,
    pub details: Value,
}

const SUPPORTED: &[&str] = &[
    "killer","kropki","thermo","renban","whisper","arrow","xv",
    "entropic","modular","between","region_sum",
    "parity","inequality","clone","thermo_unknown","little_killer",
    "anti_knight_anchors","anti_whisper_anchors"
];
fn supports(n:usize,kind:&str)->bool{
    if !SUPPORTED.contains(&kind){return false;}
    if n==4 {matches!(kind,"killer"|"kropki"|"thermo"|"renban"|"arrow"|"xv"|
        "parity"|"inequality"|"clone"|"thermo_unknown")}
    else if n==6 {kind!="whisper"&&kind!="anti_whisper_anchors"}
    else {true}
}
fn zh_name(kind:&str)->&'static str {
    match kind{
        "killer"=>"杀手笼","kropki"=>"黑白点","thermo"=>"温度计",
        "renban"=>"连续线","whisper"=>"耳语线","arrow"=>"箭头",
        "xv"=>"V/X 标记","entropic"=>"熵线","modular"=>"模三线",
        "between"=>"夹心线","region_sum"=>"区域和线",
        "parity"=>"奇偶标记","inequality"=>"不等号",
        "clone"=>"克隆同值格","thermo_unknown"=>"无圆头温度计",
        "little_killer"=>"小杀手斜线和",
        "anti_knight_anchors"=>"反马步锚点",
        "anti_whisper_anchors"=>"反耳语锚点",_=>"普通数独"
    }
}
fn zh_rule(kind:&str)->&'static str{
    match kind{
        "killer"=>"每个虚线笼的数字之和等于角标，笼内不能有重复数字。",
        "kropki"=>"白点两侧数字相差 1，黑点两侧数字之比为 1:2；没标点的地方不受额外限制。",
        "thermo"=>"温度计上的数字从圆头到末端严格递增。",
        "renban"=>"蓝色连续线上数字不重复且形成连续整数集合，顺序可以任意。",
        "whisper"=>"耳语线相邻数字之差至少为 5。",
        "arrow"=>"橙色箭头的直线上数字之和等于圆头的数字。",
        "xv"=>"V 标记两格和为 5，X 标记两格和为 10。",
        "entropic"=>"任意连续三格分别属于三个等宽数字区间。",
        "modular"=>"任意连续三格除以 3 后的余数各不相同。",
        "between"=>"夹心线上内部数字必须严格介于两端圆圈数字之间。",
        "region_sum"=>"一条区域和线按宫界分段，各段数字之和相同。",
        "parity"=>"紫色圆形标记格为奇数、蓝色方形标记格为偶数；未标记的格不受限制。",
        "inequality"=>"相邻两格之间的不等号尖端指向较小数字。",
        "clone"=>"每一对同色底纹的克隆格数字相同；不同颜色的克隆对互不关联。",
        "thermo_unknown"=>"无圆头温度计沿整条线从一端到另一端严格递增，方向未知，但不能中途反向。",
        "little_killer"=>"斜线上的所有数字之和等于起点处的小号角标；同一斜线上允许重复（标准数独规则仍生效）。",
        "anti_knight_anchors"=>"棋马标记格与相距一个马步的每个格数字均不相同；普通格不额外受限。",
        "anti_whisper_anchors"=>"灰色锚点与其上下左右相邻格的数字差必须小于 5。",
        _=>""
    }
}
struct Rng(u64);
impl Rng {
    fn new(seed:u64)->Self{Self(if seed==0{0x6a09e667f3bcc909}else{seed})}
    fn next(&mut self)->u64{
        // Deterministic xorshift64*: stable on native and wasm32 targets.
        let mut x=self.0;
        x^=x>>12;x^=x<<25;x^=x>>27;self.0=x;
        x.wrapping_mul(0x2545f4914f6cdd1d)
    }
    fn range(&mut self,upper:usize)->usize {
        if upper<=1 {0}else{(self.next() as usize)%upper}
    }
    fn shuffle<T>(&mut self,data:&mut [T]){
        for i in (1..data.len()).rev(){let j=self.range(i+1);data.swap(i,j);}
    }
}
fn make_solution(n:usize,rng:&mut Rng)->Vec<u8>{
    let (h,w)=boxes(n);
    let mut band:Vec<usize>=(0..n/h).collect();rng.shuffle(&mut band);
    let mut stack:Vec<usize>=(0..n/w).collect();rng.shuffle(&mut stack);
    let mut rows=Vec::new();
    for group in band {
        let mut inner:Vec<usize>=(group*h..group*h+h).collect();
        rng.shuffle(&mut inner);rows.extend(inner);
    }
    let mut cols=Vec::new();
    for group in stack{
        let mut inner:Vec<usize>=(group*w..group*w+w).collect();
        rng.shuffle(&mut inner);cols.extend(inner);
    }
    let mut digits:Vec<u8>=(1..=n as u8).collect();rng.shuffle(&mut digits);
    let mut grid=Vec::with_capacity(n*n);
    for r in rows {
        for &c in &cols {grid.push(digits[(r*w+r/h+c)%n]);}
    }
    grid
}
fn neighbors(n:usize,i:usize)->Vec<usize>{
    let mut out=Vec::new();let r=i/n;let c=i%n;
    if r>0 {out.push(i-n);}
    if r+1<n {out.push(i+n);}
    if c>0 {out.push(i-1);}
    if c+1<n {out.push(i+1);}
    out
}
fn knight_neighbors(n:usize,i:usize)->Vec<usize>{
    let r=i/n;let c=i%n;let mut out=Vec::new();
    for (dr,dc) in [(1,2),(2,1),(1,-2),(2,-1),
                    (-1,2),(-2,1),(-1,-2),(-2,-1)] {
        let nr=r as isize+dr;let nc=c as isize+dc;
        if nr>=0&&nc>=0&&(nr as usize)<n&&(nc as usize)<n{
            out.push(nr as usize*n+nc as usize);
        }
    }
    out
}
fn path_valid(n:usize,solution:&[u8],rule:&Rule)->bool{
    let ds:Vec<u8>=rule.cells.iter().map(|&i|solution[i]).collect();
    let len=ds.len();
    match rule.kind.as_str(){
        "thermo"=>ds.windows(2).all(|p|p[0]<p[1]),
        "thermo_unknown"=>ds.windows(2).all(|p|p[0]<p[1]) ||
            ds.windows(2).all(|p|p[0]>p[1]),
        "whisper"=>ds.windows(2).all(|p|p[0].abs_diff(p[1])>=5),
        "renban"=>ds.iter().copied().collect::<HashSet<_>>().len()==len &&
            *ds.iter().max().unwrap()-*ds.iter().min().unwrap()==len as u8-1,
        "arrow"=>ds[0] as u16==ds[1..].iter().map(|&d|d as u16).sum::<u16>(),
        "between"=>{
            let lo=ds[0].min(ds[len-1]);let hi=ds[0].max(ds[len-1]);
            ds[1..len-1].iter().all(|&d|lo<d&&d<hi)
        },
        "entropic"|"modular"=>{
            ds.windows(3).all(|window|{
                let classes:BTreeSet<usize>=window.iter().map(|&d|
                    if rule.kind=="entropic"{(d as usize-1)/(n/3)}
                    else{(d as usize-1)%3}).collect();
                classes.len()==3
            })
        },
        "region_sum"=>{
            let mut sums=Vec::new();let mut b=box_id(n,rule.cells[0]);let mut sum=0u16;
            for (&cell,&digit) in rule.cells.iter().zip(ds.iter()){
                let next=box_id(n,cell);
                if next!=b {sums.push(sum);sum=0;b=next;}
                sum+=digit as u16;
            }
            sums.push(sum);sums.len()>1&&sums.iter().all(|&s|s==sums[0])
        },
        _=>false
    }
}
fn candidates(n:usize,solution:&[u8],kind:&str,rng:&mut Rng)->Vec<Rule>{
    let mut found=Vec::new();let mut seen=HashSet::new();
    if kind=="parity"{
        for i in 0..n*n{
            let mut mark=Rule::new(kind,vec![i]);
            mark.dot=Some((if solution[i]%2==0{"even"}else{"odd"}).to_string());
            found.push(mark);
        }
    }else if kind=="anti_knight_anchors"||kind=="anti_whisper_anchors"{
        for i in 0..n*n{
            let neighbors=if kind=="anti_knight_anchors"{
                knight_neighbors(n,i)
            }else{neighbors(n,i)};
            if !neighbors.is_empty()&&neighbors.iter().all(|&other|
                if kind=="anti_knight_anchors"{solution[i]!=solution[other]}
                else{solution[i].abs_diff(solution[other])<5}){
                found.push(Rule::new(kind,vec![i]));
            }
        }
    }else if kind=="clone"{
        for a in 0..n*n{
            for b in a+1..n*n{
                if !linked(n,a,b)&&solution[a]==solution[b]{
                    found.push(Rule::new(kind,vec![a,b]));
                }
            }
        }
    }else if kind=="little_killer"{
        // Only true border-entering straight diagonals, not arbitrary
        // zigzags or sums derived from nonvisible cells.
        for r in 0..n{
            for c in 0..n{
                for dc in [-1isize,1]{
                    if !(r==0||(dc==1&&c==0)||(dc==-1&&c==n-1)){continue;}
                    let mut cells=Vec::new();let mut row=r;let mut col=c as isize;
                    while row<n&&col>=0&&(col as usize)<n{
                        cells.push(row*n+col as usize);row+=1;col+=dc;
                    }
                    if cells.len()<3{continue;}
                    let mut rule=Rule::new(kind,cells);
                    rule.sum=Some(rule.cells.iter().map(|&i|solution[i] as u16).sum());
                    found.push(rule);
                }
            }
        }
    }else if kind=="killer"||kind=="kropki"||kind=="xv"||kind=="inequality"{
        for a in 0..n*n{
            for b in neighbors(n,a) {
                if b<=a {continue;}
                let x=solution[a];let y=solution[b];
                if kind=="inequality" {
                    if x!=y {
                        found.push(Rule::new(kind,if x<y {vec![a,b]}else{vec![b,a]}));
                    }
                }else if kind=="kropki" {
                    if x.abs_diff(y)==1{
                        let mut r=Rule::new(kind,vec![a,b]);
                        r.dot=Some("white".into());found.push(r);
                    }
                    if x.max(y)==2*x.min(y){
                        let mut r=Rule::new(kind,vec![a,b]);
                        r.dot=Some("black".into());found.push(r);
                    }
                }else if kind=="xv" {
                    if x as u16+y as u16==5||x as u16+y as u16==10 {
                        let mut r=Rule::new(kind,vec![a,b]);r.sum=Some(x as u16+y as u16);
                        found.push(r);
                    }
                }else if x!=y {
                    let mut r=Rule::new(kind,vec![a,b]);r.sum=Some(x as u16+y as u16);
                    found.push(r);
                    for c in neighbors(n,b){
                        if c==a||solution[c]==x||solution[c]==y{continue;}
                        let mut r=Rule::new(kind,vec![a,b,c]);
                        r.sum=Some(x as u16+y as u16+solution[c] as u16);
                        found.push(r);
                    }
                }
            }
        }
    }else{
        let length=if kind=="arrow"{3}else if kind=="between"||kind=="region_sum"{4}
            else{3+rng.range(2)};
        // Random guided walks; a valid visible relationship is required.
        for _ in 0..4500 {
            let mut path=vec![rng.range(n*n)];
            while path.len()<length{
                let mut next=neighbors(n,*path.last().unwrap());
                next.retain(|cell|!path.contains(cell));
                if next.is_empty(){break;}
                path.push(next[rng.range(next.len())]);
            }
            if path.len()!=length{continue;}
            let clue=Rule::new(kind,path);
            if !path_valid(n,solution,&clue){continue;}
            let forward=clue.cells.iter().map(|x|x.to_string())
                .collect::<Vec<_>>().join(",");
            if !seen.insert(forward){continue;}
            found.push(clue);
        }
    }
    rng.shuffle(&mut found);
    found
}
fn create_rules(n:usize,solution:&[u8],selected:&[String],
                density:&str,rng:&mut Rng)->Vec<Rule>{
    if selected.is_empty(){return vec![];}
    let target=match density{
        "light"=>(n*n+12)/12,
        "heavy"=>(n*n+3)/4,
        _=>(n*n+5)/7
    };
    let per=(target/selected.len()).max(1);
    let mut out=Vec::new();
    let mut occupied=HashSet::new();
    let mut used_edges=HashSet::new();
    let mut clone_cells=HashSet::new();
    for kind in selected{
        let options=candidates(n,solution,kind,rng);
        let mut added=0;
        for rule in options{
            if added >= (if kind=="clone"{per.min(8)}else{per}) {break;}
            if kind=="killer"&&rule.cells.iter().any(|c|occupied.contains(c)){continue;}
            if kind=="clone"&&rule.cells.iter().any(|c|clone_cells.contains(c)){continue;}
            let edges:Vec<_>=rule.cells.windows(2).map(|p|
                (p[0].min(p[1]),p[0].max(p[1]))).collect();
            if edges.iter().any(|edge|used_edges.contains(&(kind.clone(),*edge))){
                continue;
            }
            if kind=="killer"{occupied.extend(rule.cells.iter().copied());}
            if kind=="clone"{clone_cells.extend(rule.cells.iter().copied());}
            for edge in edges{used_edges.insert((kind.clone(),edge));}
            added+=1;out.push(rule);
        }
    }
    out
}
fn givens_grid(n:usize,solution:&[u8],rules:&[Rule],tier:u8,
               rng:&mut Rng)->Vec<u8>{
    let mut givens=solution.to_vec();
    let mut cells:Vec<usize>=(0..n*n).collect();rng.shuffle(&mut cells);
    // Every accepted deletion must still be certified against the exact
    // solution. Try several clues at once while the board is dense, then
    // fall back to individual deletions whenever a batch is too ambitious.
    // This avoids restarting the solver n*n times for trivially easy early
    // removals; it never accepts an unverified puzzle.
    let acceptable = |grid:&[u8]| -> bool {
        if tier==5 {
            exact_count(n,grid,rules,8000)
                .map(|(count,answer)|count==1&&answer==solution)
                .unwrap_or(false)
        } else {
            solve(n,grid,rules,tier,false,None)
                .map(|p|p.solved&&p.values==solution).unwrap_or(false)
        }
    };
    let mut cursor=0;
    while cursor<cells.len(){
        let width=if cursor<n*n/2 {4} else {1};
        let end=(cursor+width).min(cells.len());
        let group=&cells[cursor..end];
        let saved:Vec<u8>=group.iter().map(|&i|givens[i]).collect();
        for &i in group{givens[i]=0;}
        if acceptable(&givens) {
            cursor=end;
            continue;
        }
        for (&i,&digit) in group.iter().zip(saved.iter()){givens[i]=digit;}
        for &i in group{
            let digit=givens[i];givens[i]=0;
            if !acceptable(&givens){givens[i]=digit;}
        }
        cursor=end;
    }
    givens
}
fn certify(n:usize,givens:&[u8],solution:&[u8],rules:&[Rule],
           tier:u8,focus:Option<&str>,practice:bool) -> Option<Proof>{
    let full=solve(n,givens,rules,tier.min(4),true,None).ok()?;
    if tier<5{
        if !full.solved||full.values!=solution{return None;}
        if tier>1 && solve(n,givens,rules,tier-1,false,None).ok()?.solved{return None;}
        if tier>1 && !full.trace.iter().any(|step|level_of(&step.method)==tier){
            return None;
        }
        if let Some(method)=focus{
            if !full.methods.contains_key(method){return None;}
            if !practice{
                let without=solve(n,givens,rules,tier,false,Some(method)).ok()?;
                if without.solved{return None;}
            }
        }
    }else if full.solved {
        // Level 5 is search-required relative to this level-4 curriculum.
        return None;
    }
    let (counted,answer)=exact_count(n,givens,rules,20000).ok()?;
    if counted!=1||answer!=solution {return None;}
    if !rules.is_empty() {
        let (without,_)=exact_count(n,givens,&[],20000).ok()?;
        if without!=2{return None;} // Rules must actually disambiguate.
    }
    Some(full)
}
fn point(n:usize,cell:usize)->Value{json!([cell/n,cell%n])}
fn centers(n:usize,cells:&[usize])->Vec<Value>{
    cells.iter().map(|&i|json!([(i/n) as f64+0.5,(i%n) as f64+0.5]))
        .collect()
}
fn render(n:usize,rules:&[Rule])->(Vec<Value>,Vec<Value>,Vec<Value>,Vec<Value>,Vec<Value>){
    let mut cages=Vec::new();
    let mut lines=Vec::new();
    let mut overlays=Vec::new();
    let mut underlays=Vec::new();
    let mut arrows=Vec::new();
    let clone_colors=["#ffdbbb","#c3e9f2","#ebc5f5","#ceeac0",
        "#f6d0df","#e4dfac","#c5d2ff","#ffd3b2"];
    let mut clone_number=0usize;
    for rule in rules{
        let cells=&rule.cells;
        let path=centers(n,cells);
        match rule.kind.as_str(){
            "parity"=>{
                let odd=rule.dot.as_deref()==Some("odd");
                underlays.push(json!({"center":path[0],"width":0.76,
                    "height":0.76,"rounded":odd,
                    "backgroundColor":if odd{"#e9d7f3"}else{"#d4e8f7"},
                    "borderColor":if odd{"#925eab"}else{"#4c80a8"},
                    "borderSize":1.8}));
            },
            "inequality"=>{
                let (a,b)=(cells[0],cells[1]);
                let mid=[((a/n+b/n) as f64)/2.0+0.5,
                    ((a%n+b%n) as f64)/2.0+0.5];
                let mark=if a/n==b/n{
                    if a%n<b%n{"<"}else{">"}
                }else if a/n<b/n{"∧"}else{"∨"};
                overlays.push(json!({"center":mid,"width":0.35,
                    "height":0.35,"backgroundColor":"#fffaf2",
                    "text":mark,"textColor":"#875438","fontSize":18}));
            },
            "clone"=>{
                let color=clone_colors[clone_number%clone_colors.len()];
                clone_number+=1;
                for center in &path{
                    underlays.push(json!({"center":center,"width":0.90,
                        "height":0.90,"rounded":true,
                        "backgroundColor":color,"borderColor":"#6b677c",
                        "borderSize":1.8}));
                }
            },
            "anti_knight_anchors"|"anti_whisper_anchors"=>{
                let knight=rule.kind=="anti_knight_anchors";
                underlays.push(json!({"center":path[0],"width":0.89,
                    "height":0.89,"rounded":true,
                    "backgroundColor":if knight{"#f8dbbe"}else{"#dddddd"},
                    "borderColor":if knight{"#c77b31"}else{"#777777"},
                    "borderSize":1.7}));
                let row=(cells[0]/n) as f64;let col=(cells[0]%n) as f64;
                overlays.push(json!({"center":[row+0.15,col+0.17],
                    "width":0.27,"height":0.27,
                    "text":if knight{"♘"}else{"W"},
                    "textColor":if knight{"#9b531d"}else{"#555555"},
                    "fontSize":11}));
            },
            "little_killer"=>{
                lines.push(json!({"wayPoints":path,"target":"underlay",
                    "thickness":5,"color":"#ba7d44"}));
                let row=(cells[0]/n) as f64;let col=(cells[0]%n) as f64;
                overlays.push(json!({"center":[row+0.16,col+0.20],
                    "width":0.35,"height":0.30,
                    "rounded":true,"backgroundColor":"#fff4dc",
                    "borderColor":"#b58b4d","borderSize":0.8,
                    "text":rule.sum.unwrap_or(0).to_string(),
                    "textColor":"#68401d","fontSize":12}));
            },
            "thermo_unknown"=>{
                lines.push(json!({"wayPoints":path,"target":"underlay",
                    "thickness":13,"color":"#c293bf"}));
            },
            "killer"=>cages.push(json!({"cells":cells.iter().map(|&i|point(n,i))
                .collect::<Vec<_>>(),"value":rule.sum.unwrap_or(0).to_string(),
                "unique":true,"outlineC":"#3e668b","fontC":"#234e73"})),
            "kropki"|"xv"=>{
                let (a,b)=(cells[0],cells[1]);
                let mid=[((a/n+b/n) as f64)/2.0+0.5,
                    ((a%n+b%n) as f64)/2.0+0.5];
                if rule.kind=="kropki"{
                    overlays.push(json!({"center":mid,"width":0.22,"height":0.22,
                        "rounded":true,"backgroundColor":
                            if rule.dot.as_deref()==Some("white"){"#ffffff"}
                            else{"#28262d"},
                        "borderColor":"#28262d","borderSize":1.3}));
                }else{
                    overlays.push(json!({"center":mid,"width":0.35,"height":0.35,
                        "rounded":true,"backgroundColor":"#fff9db",
                        "borderColor":"#ae8c35","borderSize":1.2,
                        "text":if rule.sum==Some(5){"V"}else{"X"},
                        "textColor":"#614e18","fontSize":18}));
                }
            },
            "arrow"=>{
                arrows.push(json!({"wayPoints":path,"color":"#d29754",
                    "thickness":4,"headLength":0.18}));
                underlays.push(json!({"center":path[0],"width":0.75,"height":0.75,
                    "rounded":true,"backgroundColor":"#fff6e4",
                    "borderColor":"#d29754","borderSize":2}));
            },
            _=>{
                let (color,thickness)=match rule.kind.as_str(){
                    "thermo"=>("#b89acb",20),"renban"=>("#85a8d8",16),
                    "whisper"=>("#7abe9a",12),"region_sum"=>("#3b619c",10),
                    "entropic"=>("#d8a752",10),"modular"=>("#45a8ab",10),
                    "between"=>("#a783d6",8),_=>continue
                };
                lines.push(json!({"wayPoints":path,"target":"underlay",
                    "thickness":thickness,"color":color}));
                if rule.kind=="thermo"{
                    underlays.push(json!({"center":path[0],"width":0.65,
                        "height":0.65,"rounded":true,
                        "backgroundColor":color,"borderColor":"#7c5b9a","borderSize":1}));
                }
                if rule.kind=="between"{
                    for end in [path.first().unwrap(),path.last().unwrap()] {
                        underlays.push(json!({"center":end,"width":0.72,
                            "height":0.72,"rounded":true,"backgroundColor":"#f8f3ff",
                            "borderColor":color,"borderSize":2}));
                    }
                }
            }
        }
    }
    (cages,lines,underlays,overlays,arrows)
}

fn render_puzzle(request:&CreateRequest,seed:u64,givens:&[u8],
                 solution:&[u8],rules:&[Rule],proof:&Proof,attempt:usize)
                 -> CreateResponse{
    let n=request.size;
    let (h,w)=boxes(n);
    let regions:Vec<Value>=(0..n).step_by(h).flat_map(|r|
        (0..n).step_by(w).map(move |c|
            json!((0..h).flat_map(|dr|(0..w).map(move |dc|
                [r+dr,c+dc])).collect::<Vec<_>>())
        )).collect();
    let cells:Vec<Value>=(0..n).map(|r|json!(
        (0..n).map(|c|if givens[r*n+c]==0 {json!({})}
            else{json!({"value":givens[r*n+c].to_string()})}
        ).collect::<Vec<_>>())).collect();
    let (cages,lines,underlays,overlays,arrows)=render(n,rules);
    let mut description=format!("标准数独：每行、每列和每个 {}×{} 宫都恰好包含 1–{}。\n",h,w,n);
    for kind in &request.variants{
        description.push_str(&format!("{}：{}\n",zh_name(kind),zh_rule(kind)));
    }
    if request.tier==5{
        description.push_str("技巧等级 5：客户端前四级逻辑技巧无法完成此题，唯一解由精确搜索确认。可能需要尝试、穷举或更高阶逻辑。");
    }else if request.tier==1{
        description.push_str("技巧等级 1：基础排除、隐性唯一数和变体局部逻辑即可完成，无需猜测。");
    }else{
        description.push_str(&format!("技巧等级 {}：已证明前一级技巧无法完成，当前技巧可以无猜测完成。",request.tier));
    }
    let title=format!("本机创作 · {}×{} · 级别 {} · {}",n,n,request.tier,
        if request.variants.is_empty(){"经典数独".into()}
        else{request.variants.iter().map(|k|zh_name(k)).collect::<Vec<_>>().join(" + ")});
    let solution_text=solution.iter().map(|digit|digit.to_string())
        .collect::<String>();
    let given_count=givens.iter().filter(|&&d|d!=0).count();
    let methods=proof.methods.clone();
    let logic=json!({"minimumTier":request.tier,
        "requiresGuessing":if request.tier==5{Value::Null}else{json!(false)},
        "mayNeedSearch":request.tier==5,
        "clientCurriculum":true,"searchCertified":true,
        "techniques":methods,"focusTechnique":request.focus});
    let puzzle=json!({
        "id":request.id,"cells":cells,"regions":regions,"cages":cages,
        "lines":lines,"overlays":overlays,"underlays":underlays,"arrows":arrows,
        "metadata":{
            "title":title,"author":"SudokuPadX 本机生成器","rules":description,
            "solution":solution_text,"msgcorrect":"完成！这是你在本机生成的唯一解谜题。",
            "variantFamily":"personal-created",
            "variantTypes":request.variants,
            "generatorSeed":seed,"generatorAttempt":attempt,
            "solverRules":rules,
            "logicProfile":logic
        }
    });
    let native_lesson_step=request.focus.as_deref().filter(|method|
        matches!(*method,"x_chain"|"xy_chain"|"aic"|
            "simple_coloring"|"medusa_wrap"|"medusa_trap"))
        .and_then(|method|proof.trace.iter().find(|step|
            step.method==method && step.proof.as_ref()
                .and_then(|p|p.candidates.as_ref()).is_some()))
        .cloned();
    CreateResponse{
        puzzle,
        details:json!({"id":request.id,"title":title,"size":n,"tier":request.tier,
            "trainingStep":native_lesson_step,
            "givens":given_count,"marks":rules.len(),
            "variants":request.variants,"focus":request.focus,
            "seed":seed,"attempt":attempt,"searchRequired":request.tier==5,
            "techniques":proof.methods,"steps":proof.trace.len()})
    }
}

/// Generate on the current device. The UI must call it on a background Rust
/// thread (Android) or a dedicated Worker (browser WASM).
pub fn generate_puzzle(request: CreateRequest)->Result<CreateResponse,String>{
    if !matches!(request.size,4|6|9)||!(1..=5).contains(&request.tier){
        return Err("仅支持 4×4 / 6×6 / 9×9 与技巧等级 1–5".into());
    }
    if request.id.is_empty()||request.id.len()>120||
        !request.id.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'){
        return Err("生成谜题编号无效".into());
    }
    if request.variants.len()>SUPPORTED.len() ||
       request.variants.iter().collect::<HashSet<_>>().len()!=request.variants.len() ||
       request.variants.iter().any(|k|!supports(request.size,k)){
        return Err("含有重复或当前尺寸不支持的变体规则".into());
    }
    let density=request.density.as_deref().unwrap_or("medium");
    if !matches!(density,"light"|"medium"|"heavy"){
        return Err("标记密度需为 light / medium / heavy".into());
    }
    if let Some(method)=request.focus.as_deref(){
        if !allowed_focus(method)||level_of(method)>request.tier||
            request.tier==5{
            return Err("选择的重点技巧不属于当前等级".into());
        }
    }
    if request.practice && (!request.variants.is_empty() ||
        !request.focus.as_deref().is_some_and(|method|
            matches!(method,"x_chain"|"xy_chain"|"aic"|
                "simple_coloring"|"medusa_wrap"|"medusa_trap"))){
        return Err("专项练习仅支持原生链与染色证明，不得添加其他变体规则".into());
    }
    let attempts=request.attempts.unwrap_or(24);
    if attempts==0||attempts>80{return Err("尝试次数需在 1–80 之间".into());}
    let seed=request.seed.unwrap_or(20261104);
    let mut rng=Rng::new(seed);
    for attempt in 1..=attempts {
        let solution=make_solution(request.size,&mut rng);
        let rules=create_rules(request.size,&solution,&request.variants,density,&mut rng);
        if rules.iter().map(|r|r.kind.as_str()).collect::<HashSet<_>>().len()
            !=request.variants.len() {continue;}
        let givens=givens_grid(request.size,&solution,&rules,request.tier,&mut rng);
        if let Some(proof)=certify(request.size,&givens,&solution,&rules,
                                  request.tier,request.focus.as_deref(),
                                  request.practice){
            return Ok(render_puzzle(&request,seed,&givens,&solution,&rules,&proof,attempt));
        }
    }
    Err(format!("{} 次尝试均未生成严格满足等级 {} 的唯一解题目。可增加尝试次数、调整规则数量/密度或换一个随机种子；不会伪造技巧等级。",attempts,request.tier))
}

#[cfg(test)]
mod tests{
    use super::*;

    fn canonical_small_solution(n:usize)->Vec<u8>{
        let (h,w)=boxes(n);
        (0..n*n).map(|i|((i/n*w+i/n/h+i%n)%n+1) as u8).collect()
    }

    #[test]
    fn focused_hint_rejects_unknown_methods_and_low_tiers() {
        let grid=vec![0u8;81];
        assert!(next_hint_with_focus(9,&grid,&[],4,&[],Some("guess")).is_err());
        assert!(next_hint_with_focus(9,&grid,&[],3,&[],Some("x_chain")).is_err());
        let answer=next_hint_with_focus(9,&grid,&[],4,&[],Some("colour")).unwrap();
        assert_eq!(answer.status,"stalled");
        assert!(answer.step.is_none());
    }

    #[test]
    fn smaller_fish_eliminates_only_false_candidates(){
        for n in [4,6]{
            let solution=canonical_small_solution(n);
            let mut masks:Vec<Mask>=solution.iter().copied().map(bit).collect();
            let digit=1u8;
            // Two base rows contain only two candidate columns for digit 1.
            let first=(0..n).find(|&col|solution[col]==digit).unwrap();
            let second=(0..n).find(|&col|solution[n+col]==digit).unwrap();
            assert_ne!(first,second);
            for row in [0,1] {
                for col in [first,second]{
                    masks[row*n+col]|=bit(digit);
                }
            }
            let target=2*n+first;
            assert_ne!(solution[target],digit);
            masks[target]|=bit(digit);
            let mut solver=Solver::from_masks(n,masks,&[],4).unwrap();
            assert!(solver.fish(2).unwrap(),"X-Wing did not run on {n}x{n}");
            assert_eq!(solver.masks[target]&bit(digit),0);
            for (cell,&answer) in solution.iter().enumerate(){
                assert_ne!(solver.masks[cell]&bit(answer),0,
                    "X-Wing removed true digit from {n}x{n} cell {cell}");
            }
        }
    }

    #[test]
    fn wing_patterns_and_advanced_hints_operate_on_small_boards(){
        for n in [4,6]{
            let solution=canonical_small_solution(n);
            assert_eq!(&solution[0..4],&[1,2,3,4]);
            // The four cells of row one form a small valid pattern:
            // XY pivot {1,3}, wings {1,2}, {2,3}, target {2,4}.
            let mut masks:Vec<Mask>=solution.iter().copied().map(bit).collect();
            masks[0]=bit(1)|bit(3);
            masks[1]=bit(1)|bit(2);
            masks[2]=bit(2)|bit(3);
            masks[3]=bit(2)|bit(4);
            let mut solver=Solver::from_masks(n,masks,&[],4).unwrap();
            assert!(solver.xy_wing().unwrap(),"XY-Wing missing on {n}x{n}");
            assert_eq!(solver.masks[3],bit(4));
            for (i,&answer) in solution.iter().enumerate(){
                assert_ne!(solver.masks[i]&bit(answer),0);
            }

            // XYZ pivot {1,2,3}; wings {1,2} and {1,3};
            // all three are peers of the target containing false 1.
            let mut masks:Vec<Mask>=solution.iter().copied().map(bit).collect();
            masks[0]=bit(1)|bit(2)|bit(3);
            masks[1]=bit(1)|bit(2);
            masks[2]=bit(1)|bit(3);
            masks[3]=bit(1)|bit(4);
            let mut solver=Solver::from_masks(n,masks,&[],4).unwrap();
            assert!(solver.xyz_wing().unwrap(),"XYZ-Wing missing on {n}x{n}");
            assert_eq!(solver.masks[3],bit(4));

            // No hard-coded 81-cell indexing or errors in the remaining
            // size-independent advanced detectors.
            let empty=vec![0u8;n*n];
            assert!(solve(n,&empty,&[],4,false,None).is_ok());
            assert!(next_hint(n,&empty,&[],4).is_ok());
        }
    }

    #[test]
    fn small_board_skyscraper_and_xy_chains_remove_only_false_digits(){
        for n in [4,6]{
            let solution=canonical_small_solution(n);
            // A three-cell bivalue chain in row one: {1,2} — {2,3}
            // — {3,1}. The fourth cell sees both ends, so 1 is excluded.
            let mut masks:Vec<Mask>=solution.iter().copied().map(bit).collect();
            masks[0]=bit(1)|bit(2);
            masks[1]=bit(2)|bit(3);
            masks[2]=bit(3)|bit(1);
            masks[3]=bit(4)|bit(1);
            let mut chain=Solver::from_masks(n,masks,&[],4).unwrap();
            assert!(chain.xy_chains().unwrap(),"XY-Chain skipped {n}x{n}");
            assert_eq!(chain.masks[3]&bit(1),0);
            for (cell,&answer) in solution.iter().enumerate(){
                assert_ne!(chain.masks[cell]&bit(answer),0);
            }

            // Find two parallel strong links with one common column and
            // separate roofs, plus a target seeing both roofs. Construct
            // candidates that retain a full valid solution as a witness.
            let mut witness=None;
            for d in 1..=n as u8{
                for a in 0..n{
                    let ca=(0..n).find(|&c|solution[a*n+c]==d).unwrap();
                    for b in a+1..n{
                        let cb=(0..n).find(|&c|solution[b*n+c]==d).unwrap();
                        for common in 0..n{
                            if common==ca||common==cb{continue;}
                            let p=a*n+ca;let q=b*n+cb;
                            for target in 0..n*n{
                                if target/n==a||target/n==b||solution[target]==d{
                                    continue;
                                }
                                if linked(n,target,p)&&linked(n,target,q){
                                    witness=Some((d,a,b,ca,cb,common,target));
                                    break;
                                }
                            }
                            if witness.is_some(){break;}
                        }
                        if witness.is_some(){break;}
                    }
                    if witness.is_some(){break;}
                }
                if witness.is_some(){break;}
            }
            let (digit,a,b,ca,cb,common,target)=
                witness.expect("small grid must permit skyscraper geometry");
            let mut masks:Vec<Mask>=solution.iter().copied().map(bit).collect();
            masks[a*n+common]|=bit(digit);
            masks[b*n+common]|=bit(digit);
            // Roof cells contain the real digit, and the target does not.
            assert_eq!(solution[a*n+ca],digit);
            assert_eq!(solution[b*n+cb],digit);
            masks[target]|=bit(digit);
            let mut sky=Solver::from_masks(n,masks,&[],4).unwrap();
            assert!(sky.skyscraper().unwrap(),"Skyscraper skipped {n}x{n}");
            assert_eq!(sky.masks[target]&bit(digit),0);
            for (cell,&answer) in solution.iter().enumerate(){
                assert_ne!(sky.masks[cell]&bit(answer),0);
            }
        }
    }

    #[test]
    fn solved_grids_are_real_sudokus(){
        for n in [4,6,9]{
            let mut rng=Rng::new(4321);
            for _ in 0..8{
                let sol=make_solution(n,&mut rng);
                assert_eq!(sol.len(),n*n);
                for unit in units(n){
                    assert_eq!(unit.iter().map(|&i|sol[i])
                        .collect::<BTreeSet<_>>().len(),n);
                }
            }
        }
    }
    #[test]
    fn authored_rules_are_consistent_with_the_solution(){
        let mut rng=Rng::new(82371);
        let sol=make_solution(9,&mut rng);
        for kind in SUPPORTED {
            let rules=create_rules(9,&sol,&[kind.to_string()],"medium",&mut rng);
            assert!(!rules.is_empty(),"Missing authored family: {kind}");
            assert!(solve(9,&sol,&rules,1,false,None).unwrap().solved,
                "Invalid printed {kind} rules");
        }
    }
    #[test]
    fn exact_counter_detects_unconstrained_ambiguity(){
        let givens=vec![0;16];
        assert_eq!(exact_count(4,&givens,&[],500).unwrap().0,2);
    }
    #[test]
    fn generate_classic_four_by_four_and_load_with_existing_core(){
        let request=CreateRequest{
            id:"personal-demo-1".into(),size:4,tier:1,variants:vec![],
            focus:None,density:Some("light".into()),seed:Some(9932),
            attempts:Some(3),practice:false,
        };
        let output=generate_puzzle(request).unwrap();
        assert_eq!(output.details["tier"],1);
        let raw=serde_json::to_string(&output.puzzle).unwrap();
        let loaded=crate::load(&raw).unwrap();
        assert_eq!(loaded.rows,4);
        assert_eq!(loaded.cols,4);
        assert_eq!(loaded.key,"personal-demo-1");
        assert!(loaded.hint_rules.as_ref().is_some_and(Vec::is_empty));
        let mut session=crate::Session::new(loaded);
        let (n,initial_grid,_,_)=session.hint_input().unwrap();
        let first_blank=initial_grid.iter().position(|&digit|digit==0).unwrap();
        session.apply(first_blank,"center","2").unwrap();
        let (n,grid,rules,notes)=session.hint_input().unwrap();
        assert_eq!(notes.len(),n*n);
        assert_eq!(notes[first_blank],vec![2],
            "The live hint snapshot must carry the player's center notes");
        assert_eq!(grid[first_blank],0,
            "Writing center notes must never become a solver given");
        let response=next_hint_with_notes(n,&grid,&rules,1,&notes).unwrap();
        assert_eq!(response.status,"step");
        let step=response.step.unwrap();
        assert_eq!(level_of(&step.method),1);
        assert!(step.cell<n*n && !step.removed.is_empty());
        let answer=output.puzzle["metadata"]["solution"].as_str().unwrap();
        let digit=answer.as_bytes()[step.cell]-b'0';
        assert!(!step.removed.contains(&digit),
            "Hint must not eliminate the known correct digit");
        assert!(step.sources.iter().all(|&cell|cell<n*n));
    }
    #[test]
    fn hint_never_repeats_elimination_missing_from_center_notes(){
        let n=9;
        let mut grid=vec![0;n*n];
        grid[1]=1;
        let mut notes=vec![Vec::new();n*n];
        notes[0]=vec![2,7];
        let hint=next_hint_with_notes(n,&grid,&[],1,&notes).unwrap();
        let step=hint.step.unwrap();
        assert_ne!(step.cell,0,
            "Removing 1 from R1C1 is redundant once its notes say 2 and 7");
        assert_eq!(hint.level,1);
    }
    #[test]
    fn hint_prioritizes_provable_elimination_of_a_marked_candidate(){
        let n=9;
        let mut grid=vec![0;n*n];
        grid[1]=2;
        let mut notes=vec![Vec::new();n*n];
        notes[0]=vec![2,7];
        let hint=next_hint_with_notes(n,&grid,&[],1,&notes).unwrap();
        let step=hint.step.unwrap();
        assert_eq!(step.cell,0);
        assert_eq!(step.removed,vec![2]);
        assert!(step.remaining.contains(&7));
    }
    #[test]
    fn general_naked_and_hidden_quadruples_are_real_tier_two_deductions(){
        let mut masks=vec![full(9);81];
        masks[0]=bit(1)|bit(2);
        masks[1]=bit(1)|bit(3);
        masks[2]=bit(2)|bit(4);
        masks[3]=bit(3)|bit(4);
        masks[4]=bit(1)|bit(2)|bit(3)|bit(4)|bit(5);
        let mut solver=Solver::from_masks(9,masks,&[],2).unwrap();
        assert!(solver.subsets().unwrap());
        assert_eq!(solver.masks[4],bit(5),
            "Four cells restricted to 1,2,3,4 reserve all four digits");

        let mut other=vec![full(9);81];
        let allowed=bit(1)|bit(2)|bit(3)|bit(4);
        for cell in 0..4 {other[cell]=allowed|bit(6);}
        let outside=bit(5)|bit(6)|bit(7)|bit(8)|bit(9);
        for cell in 4..9 {other[cell]=outside;}
        let mut hidden=Solver::from_masks(9,other,&[],2).unwrap();
        assert!(hidden.subsets().unwrap());
        for cell in 0..4 {
            assert_eq!(hidden.masks[cell]&!allowed,0,
                "Four digits restricted to four cells remove outside digits");
        }
    }

    #[test]
    fn incomplete_handwritten_candidates_cannot_force_a_false_single(){
        let n=9;
        let grid=vec![0;n*n];
        let mut notes=vec![Vec::new();n*n];
        notes[0]=vec![7]; // A one-digit note is not a confirmed placement.
        let hint=next_hint_with_notes(n,&grid,&[],1,&notes).unwrap();
        assert_eq!(hint.status,"stalled");
        assert!(hint.step.is_none());
    }
    #[test]
    fn trusted_notes_are_domains_only_for_hint_plus(){
        for n in [4,6,9] {
            let grid=vec![0;n*n];
            let mut notes=vec![Vec::new();n*n];
            notes[0]=vec![2];
            assert_ne!(next_hint_with_notes(n,&grid,&[],1,&notes).unwrap().status,"step");
            let result=next_hint_trusting_notes(n,&grid,&[],1,&notes,None).unwrap();
            assert_eq!(result.status,"step");
            let step=result.step.unwrap();
            assert_eq!(step.cell,0);
            assert_eq!(step.remaining,vec![2]);
            notes[1]=vec![2];
            assert_eq!(next_hint_trusting_notes(n,&grid,&[],1,&notes,None).unwrap().status,"notes_conflict");
        }
    }
    #[test]
    fn trusted_notes_enable_native_fish_on_an_empty_board(){
        let n=9;
        let grid=vec![0;n*n];
        let mut notes=vec![Vec::new();n*n];
        for row in [0,3]{
            for col in 1..8{
                notes[row*n+col]=(2..=9).collect();
            }
        }
        let target=n;
        notes[target]=vec![1,4];
        assert_ne!(next_hint_with_notes(n,&grid,&[],3,&notes).unwrap().status,"step");
        let result=next_hint_trusting_notes(n,&grid,&[],3,&notes,None).unwrap();
        assert_eq!(result.status,"step");
        let step=result.step.unwrap();
        assert_eq!(step.cell,target);
        assert_eq!(step.remaining,vec![4]);
    }
    #[test]
    fn hint_prioritizes_a_determined_digit_above_batch_eliminations(){
        let mut grid=vec![0u8;16];
        grid[0]=1;grid[1]=2;grid[2]=3;
        let result=next_hint(4,&grid,&[],2).unwrap();
        assert_eq!(result.status,"step");
        let step=result.step.unwrap();
        assert_eq!(step.cell,3,"the fourth cell in the row is forced to 4");
        assert_eq!(step.remaining,vec![4]);
        assert!(step.before.len()>1);
    }
    #[test]
    fn hint_batches_multiple_visible_peer_exclusions(){
        let mut grid=vec![0u8;16];
        grid[0]=1;grid[1]=2;
        let result=next_hint(4,&grid,&[],1).unwrap();
        assert_eq!(result.status,"step");
        let step=result.step.unwrap();
        assert_eq!(step.method,"peer_elimination");
        assert!(step.removed.contains(&1));
        assert!(step.removed.contains(&2));
        assert!(step.removed.len()>=2);
        assert!(step.remaining.len()>1,"do not invent a unique placement");
    }
    #[test]
    fn correctly_annotated_eliminations_are_not_replayed(){
        let n=4;
        let mut grid=vec![0;n*n];
        grid[1]=1;
        let mut notes=vec![vec![2,3,4];n*n];
        notes[1].clear();
        let hint=next_hint_with_notes(n,&grid,&[],1,&notes).unwrap();
        assert_eq!(hint.status,"notes_current");
        assert!(hint.step.is_none());
    }
    #[test]
    fn level_five_is_a_real_unique_hard_classic_not_a_mocked_label(){
        // A known 23-given very hard classical Sudoku: the printed rules
        // and givens alone feed both the deduction solver and exact counter.
        let rows=[
            "1....7.9.",".3..2...8","..96..5..","..53..9..",
            ".1..8...2","6....4...","3......1.",".4......7",
            "..7...3.."
        ];
        let givens:Vec<u8>=rows.join("").chars().map(|c|
            c.to_digit(10).unwrap_or(0) as u8).collect();
        let (solutions,answer)=exact_count(9,&givens,&[],20000).unwrap();
        assert_eq!(solutions,1);
        assert!(!solve(9,&givens,&[],4,false,None).unwrap().solved,
            "Level 4 must genuinely stall before claiming level 5");
        assert!(certify(9,&givens,&answer,&[],5,None,false).is_some());
        assert!(certify(9,&answer,&answer,&[],5,None,false).is_none(),
            "Full grid cannot be mislabeled level 5");
    }
    #[test]
    fn recent_variant_geometry_and_rendering_is_real(){
        let kinds=["parity","inequality","clone","thermo_unknown",
            "little_killer","anti_knight_anchors","anti_whisper_anchors"];
        let mut rng=Rng::new(20261105);
        for kind in kinds {
            let mut available=None;
            // Some local anchors are rare with a particular digit permutation.
            for _ in 0..6 {
                let solution=make_solution(9,&mut rng);
                let rules=create_rules(9,&solution,&[kind.to_owned()],"light",&mut rng);
                if !rules.is_empty(){available=Some((solution,rules));break;}
            }
            let (solution,rules)=available.expect("Expected a real rule geometry");
            assert!(solve(9,&solution,&rules,1,false,None).unwrap().solved,
                "Rules for {kind} must agree with their independent solution");
            let (cages,lines,underlays,overlays,arrows)=render(9,&rules);
            assert!(cages.len()+lines.len()+underlays.len()+overlays.len()+
                arrows.len()>0,"Rules for {kind} must be visible");
            assert!(rules.iter().all(|r|r.kind==kind));
            // Exercise the real SCL serialization and Rust game-loader path,
            // not only this module's private rule objects.
            let request=CreateRequest{
                id:format!("integration-{}",kind.replace('_',"-")),
                size:9,tier:1,variants:vec![kind.to_owned()],
                focus:None,density:Some("light".into()),
                seed:Some(20261105),attempts:Some(1),practice:false
            };
            let proof=solve(9,&solution,&rules,1,true,None).unwrap();
            let output=render_puzzle(&request,20261105,&solution,
                &solution,&rules,&proof,1);
            let loaded=crate::load(&output.puzzle.to_string()).unwrap();
            assert_eq!(loaded.hint_rules.as_ref().unwrap().len(),rules.len());
            let (size,grid,restored,_) =
                crate::Session::new(loaded).hint_input().unwrap();
            assert_eq!(size,9);
            assert_eq!(grid,solution);
            assert_eq!(restored.len(),rules.len());
        }
    }
    #[test]
    fn small_board_creator_accepts_and_exports_recent_variants(){
        // Full generation, independent uniqueness and re-import; catches
        // "selectable but never creatable" variants on a fast 4×4 board.
        for (offset,kind) in ["parity","inequality","clone",
            "thermo_unknown"].iter().enumerate(){
            let request=CreateRequest{
                id:format!("small-variant-{}",kind.replace('_',"-")),
                size:4,tier:1,variants:vec![kind.to_string()],
                focus:None,density:Some("heavy".into()),
                seed:Some(3000+offset as u64),attempts:Some(80),practice:false
            };
            let output=generate_puzzle(request)
                .unwrap_or_else(|err|panic!("Cannot generate {kind}: {err}"));
            assert_eq!(output.details["tier"],1);
            assert_eq!(output.puzzle["metadata"]["variantTypes"][0],*kind);
            let loaded=crate::load(&output.puzzle.to_string()).unwrap();
            assert!(loaded.hint_rules.as_ref().is_some_and(|rules|!rules.is_empty()));
        }
    }
    #[test]
    fn new_variants_reject_contradictory_givens(){
        let mut rng=Rng::new(67132);
        let solved=make_solution(9,&mut rng);
        let mut parity=Rule::new("parity",vec![0]);
        parity.dot=Some((if solved[0]%2==0{"odd"}else{"even"}).into());
        assert!(solve(9,&solved,&[parity],1,false,None).is_err());

        let (a,b)=(0,1);
        let wrong=Rule::new("inequality",
            if solved[a]<solved[b]{vec![b,a]}else{vec![a,b]});
        assert!(solve(9,&solved,&[wrong],1,false,None).is_err());

        let different=(0..81).find(|&i|
            !linked(9,i,0)&&solved[i]!=solved[0]).unwrap();
        let false_clone=Rule::new("clone",vec![0,different]);
        assert!(solve(9,&solved,&[false_clone],1,false,None).is_err());

        let diagonal=vec![0,10,20,30,40,50,60,70,80];
        let mut bad_sum=Rule::new("little_killer",diagonal.clone());
        bad_sum.sum=Some(diagonal.iter().map(|&i|solved[i] as u16).sum::<u16>()+1);
        assert!(solve(9,&solved,&[bad_sum],1,false,None).is_err());
    }
    #[test]
    fn missing_bulb_thermometer_is_one_consistent_direction(){
        let all=vec![0;81];
        let solver=Solver::new(9,&all,&[],1,false,None).unwrap();
        let asc=solver.monotone_support(&[0,1,2],true);
        let desc=solver.monotone_support(&[0,1,2],false);
        assert_eq!((asc[1]|desc[1])&(bit(1)|bit(9)),0);
        assert_eq!(asc[0]&bit(9),0);
        assert_eq!(desc[0]&bit(1),0);
        let supported=solver.sum_support(&[0,1,2],6);
        assert_eq!(supported[0]&!((1u16<<4)-1),0);
        assert_ne!(supported[0]&bit(4),0);
    }
    #[test]
    fn reject_unsupported_and_false_technique_labels(){
        let request=CreateRequest{
            id:"personal-invalid".into(),size:4,tier:5,variants:vec![],
            focus:None,density:None,seed:Some(2),attempts:Some(2),practice:false
        };
        assert!(generate_puzzle(request).is_err());
        assert!(!allowed_focus("invented_method"));
    }
    #[test]
    fn all_new_generator_variants_pass_hint_whitelist(){
        let mut rng=Rng::new(777);
        let solved=make_solution(9,&mut rng);
        let mut parity=Rule::new("parity",vec![0]);
        parity.dot=Some((if solved[0]%2==1{"odd"}else{"even"}).into());
        let ineq=Rule::new("inequality",if solved[0]<solved[1]{vec![0,1]}else{vec![1,0]});
        let other=(0..81).find(|&i|!linked(9,i,0)&&solved[i]==solved[0]).unwrap();
        let clone=Rule::new("clone",vec![0,other]);
        let thermo_line=vec![0,1,2];
        let mut t_sorted=thermo_line.clone();
        if solved[0]>solved[2]{t_sorted.reverse();}
        let thermo_unknown=Rule::new("thermo_unknown",t_sorted);
        let diagonal=vec![0,10,20,30];
        let mut lk=Rule::new("little_killer",diagonal.clone());
        lk.sum=Some(diagonal.iter().map(|&i|solved[i] as u16).sum());
        let ak=Rule::new("anti_knight_anchors",vec![0]);
        let aw=Rule::new("anti_whisper_anchors",vec![0]);
        let empty=vec![0u8;81];
        for rule in [parity,ineq,clone,thermo_unknown,lk,ak,aw]{
            let kind=rule.kind.clone();
            let grid=if kind=="thermo_unknown"{vec![0u8;81]}else{empty.clone()};
            let res=next_hint_with_notes(9,&grid,&[rule],1,&[]);
            assert!(res.is_ok(),"hint rejected {kind}: {:?}",res);
        }
    }
    #[test]
    fn batch_trace_steps_merges_same_proof_eliminations(){
        let base=vec![
            Step{method:"locked_candidate".into(),cell:3,removed:vec![5],remaining:vec![1,2,3],before:vec![1,2,3,5],sources:vec![0,1],proof:None,affected_cells:vec![],proof_domains:BTreeMap::new()},
            Step{method:"locked_candidate".into(),cell:4,removed:vec![5],remaining:vec![2,3,4],before:vec![2,3,4,5],sources:vec![0,1],proof:None,affected_cells:vec![],proof_domains:BTreeMap::new()},
            Step{method:"locked_candidate".into(),cell:5,removed:vec![5],remaining:vec![6],before:vec![5,6],sources:vec![0,1],proof:None,affected_cells:vec![],proof_domains:BTreeMap::new()},
        ];
        let merged=batch_trace_steps(&base);
        assert_eq!(merged.len(),2);
        assert_eq!(merged[0].affected_cells,vec![3,4]);
        assert_eq!(merged[0].proof_domains.get(&3).unwrap(),&vec![1,2,3,5]);
        assert_eq!(merged[0].proof_domains.get(&4).unwrap(),&vec![2,3,4,5]);
        assert!(merged[1].affected_cells.is_empty());
    }
    #[test]
    fn next_hint_scoped_stays_inside_scope_or_returns_region_stalled(){
        let mut grid=vec![0u8;81];
        grid[0]=7; // Affects box 1 / row 1 / col 1, does NOT affect box 9 (rows 6..8, cols 6..8).
        let box9:Vec<usize>=(6..9).flat_map(|r|(6..9).map(move|c|r*9+c)).collect();
        let stalled=next_hint_scoped(9,&grid,&[],2,&[],None,false,Some(&box9)).unwrap();
        assert_eq!(stalled.status,"region_stalled");
        let box1:Vec<usize>=(0..3).flat_map(|r|(0..3).map(move|c|r*9+c)).collect();
        let hit=next_hint_scoped(9,&grid,&[],2,&[],None,false,Some(&box1)).unwrap();
        assert_eq!(hit.status,"step");
        assert!(box1.contains(&hit.step.unwrap().cell));
    }
    #[test]
    fn structured_proofs_for_fish_wing_and_als(){
        // X-Wing on digit 5 in rows 0, 3 at cols 0, 4; eliminates 5 from row 6 col 0 (cell 54).
        let mut masks=vec![full(9)&!bit(5);81];
        for i in [0,4,27,31,54]{masks[i]|=bit(5);}
        let mut fish_solver=Solver::from_masks(9,masks,&[],3).unwrap();
        fish_solver.trace=true;
        assert!(fish_solver.fish(2).unwrap());
        let fish_proof=fish_solver.steps[0].proof.as_ref().expect("fish proof missing");
        assert_eq!(fish_proof.kind,"fish");
        assert_eq!(fish_proof.bands.len(),4);
        assert_eq!(fish_proof.nodes.len(),4);

        // XY-Wing: pivot 0={1,2}, pincer 4={1,3}, pincer 27={2,3}; eliminates 3 from cell 31.
        let mut wmasks=vec![full(9);81];
        wmasks[0]=bit(1)|bit(2);
        wmasks[4]=bit(1)|bit(3);
        wmasks[27]=bit(2)|bit(3);
        wmasks[31]=bit(3)|bit(4)|bit(5);
        let mut wing_solver=Solver::from_masks(9,wmasks,&[],3).unwrap();
        wing_solver.trace=true;
        assert!(wing_solver.xy_wing().unwrap());
        let wing_proof=wing_solver.steps[0].proof.as_ref().expect("wing proof missing");
        assert_eq!(wing_proof.kind,"wing");
        assert!(wing_proof.nodes.iter().any(|n|n.role.as_deref()==Some("pivot")));
        assert!(wing_proof.nodes.iter().any(|n|n.role.as_deref()==Some("pincer")));
        assert!(!wing_proof.edges.is_empty());

        // StepProof::als serialization omits empty bands and keeps groups/nodes/edges.
        let als_proof=StepProof::als(
            vec![
                ProofNode{cell:0,digit:1,colour:None,role:Some("rcc".into())},
                ProofNode{cell:9,digit:1,colour:None,role:Some("rcc".into())},
            ],
            vec![ProofLink{from:0,to:1,strong:false}],
            vec![
                ProofGroup{label:"ALS A".into(),cells:vec![0],digits:vec![1,2]},
                ProofGroup{label:"ALS B".into(),cells:vec![9],digits:vec![1,3]},
            ],
        );
        let json=serde_json::to_value(&als_proof).unwrap();
        assert_eq!(json["kind"],"als");
        assert!(json.get("bands").is_none());
        assert_eq!(json["groups"].as_array().unwrap().len(),2);
        assert_eq!(json["nodes"][0]["role"],"rcc");

        // Ensure chain/colour proofs omit empty bands/groups/role.
        let chain_json=serde_json::to_value(StepProof::chain(vec![
            ProofNode{cell:0,digit:1,colour:None,role:None},
            ProofNode{cell:1,digit:1,colour:None,role:None},
        ])).unwrap();
        assert!(chain_json.get("bands").is_none());
        assert!(chain_json.get("groups").is_none());
        assert!(chain_json["nodes"][0].get("role").is_none());
    }

    #[test]
    fn killer_and_renban_mandatory_digits_lock_shared_houses(){
        // 4-cell killer cage summing to 12 in row 0 ({1,2,3,6} or {1,2,4,5}):
        // union is {1..6} (not a naked subset), yet 1 and 2 are mandatory in row 0.
        let grid=vec![0u8;81];
        let killer=Rule{kind:"killer".into(),cells:vec![0,1,2,3],sum:Some(12),dot:None};
        let mut solver=Solver::new(9,&grid,&[killer.clone()],2,true,None).unwrap();
        assert!(solver.rule(&killer).unwrap());
        assert_eq!(solver.masks[4]&bit(1),0,"1 must be locked out of rest of row 0");
        assert_eq!(solver.masks[4]&bit(2),0,"2 must be locked out of rest of row 0");
        assert_ne!(solver.masks[4]&bit(3),0,"3 is optional so must remain in row 0");
        assert!(solver.steps.iter().any(|s|s.method=="constraint_locked_digit"&&s.cell==4));

        // 4-cell renban in box 0 (cells 0,1,2,9) restricted to {2..7}:
        // valid sets are {2,3,4,5}, {3,4,5,6}, {4,5,6,7} -> 4 and 5 are mandatory in box 0.
        let mut rmasks=vec![full(9);81];
        let rmask=bit(2)|bit(3)|bit(4)|bit(5)|bit(6)|bit(7);
        for c in [0,1,2,9] {rmasks[c]=rmask;}
        let renban=Rule{kind:"renban".into(),cells:vec![0,1,2,9],sum:None,dot:None};
        let mut rsolver=Solver::from_masks(9,rmasks,&[renban.clone()],2).unwrap();
        rsolver.trace=true;
        assert!(rsolver.rule(&renban).unwrap());
        assert_eq!(rsolver.masks[10]&bit(4),0,"4 must be locked out of rest of box 0");
        assert_eq!(rsolver.masks[10]&bit(5),0,"5 must be locked out of rest of box 0");
        assert_ne!(rsolver.masks[10]&bit(3),0,"3 is optional so must remain in box 0");
    }

    #[test]
    fn trusted_domain_hint_falls_back_to_unmarked_eliminations_on_partial_notes(){
        // Player annotates only cells 0 & 1 with a naked pair {1,2}, leaving cell 2 unmarked.
        let grid=vec![0u8;81];
        let mut notes=vec![Vec::new();81];
        notes[0]=vec![1,2];
        notes[1]=vec![1,2];
        let result=next_hint_trusting_notes(9,&grid,&[],2,&notes,None).unwrap();
        assert_eq!(result.status,"step");
        let step=result.step.expect("should fall back to unmarked cell elimination");
        assert_eq!(step.method,"naked_subset");
        assert!(step.removed.contains(&1)||step.removed.contains(&2));
    }

    #[test]
    fn finned_x_wing_proves_elimination_with_fish_proof(){
        // Row 0 has digit 5 only in cols 0 and 3; Row 3 has digit 5 in cols 0, 3, and fin col 4 (Box 4).
        // Cell (4, 3) = index 39 is in Box 4 and col 3 -> must eliminate 5 with a fish proof.
        let mut masks=vec![full(9);81];
        for c in 0..9 {
            if c!=0 && c!=3 {masks[c]&=!bit(5);}
            if c!=0 && c!=3 && c!=4 {masks[3*9+c]&=!bit(5);}
        }
        let mut solver=Solver::from_masks(9,masks,&[],3).unwrap();
        solver.trace=true;
        assert!(solver.finned_x_wing().unwrap());
        assert_eq!(solver.masks[39]&bit(5),0,"Finned X-Wing must eliminate 5 at R5C4");
        assert_eq!(solver.masks[48]&bit(5),0,"Finned X-Wing must eliminate 5 at R6C4");
        assert_ne!(solver.masks[66]&bit(5),0,"Cell outside fin box must retain 5");
        let step=solver.steps.iter().find(|s|s.method=="finned_x_wing"&&s.cell==39)
            .expect("finned_x_wing step expected");
        assert_eq!(step.proof.as_ref().map(|p|p.kind.as_str()),Some("fish"));
    }

    #[test]
    fn screenshot_board_finds_direct_box3_hidden_single_3_not_teleported_r7c8(){
        let rows=[
            ".69.75.2.",
            "3...6....",
            ".7.283...",
            "947851263",
            "236.4.185",
            "158632...",
            "..3.267..",
            "79..18.4.",
            "6...9.8.."
        ];
        let grid:Vec<u8>=rows.join("").chars().map(|c|
            c.to_digit(10).unwrap_or(0) as u8).collect();
        let mut notes=vec![Vec::new();81];
        let map=[
            (0,"48"),(3,"14"),(6,"34"),(8,"148"),
            (10,"28"),(11,"1245"),(12,"149"),(14,"49"),(15,"45"),(16,"1579"),(17,"78"),
            (18,"45"),(20,"145"),(24,"469"),(25,"159"),(26,"169"),
            (39,"79"),(41,"79"),
            (51,"49"),(52,"79"),(53,"479"),
            (54,"458"),(55,"18"),(57,"45"),(61,"159"),(62,"19"),
            (65,"25"),(66,"35"),(69,"356"),(71,"26"),
            (73,"12"),(74,"45"),(75,"457"),(77,"47"),(79,"35"),(80,"12")
        ];
        for (i,ds) in map {
            notes[i]=ds.bytes().map(|b|b-b'0').collect();
        }
        let box3=vec![6,7,8,15,16,17,24,25,26];
        for res in [
            next_hint_trusting_notes(9,&grid,&[],4,&notes,None).unwrap(),
            next_hint_with_notes(9,&grid,&[],4,&notes).unwrap(),
        ] {
            assert_eq!(res.status,"step");
            assert_eq!(res.level,1);
            let step=res.step.unwrap();
            assert_eq!(step.method,"hidden_single");
            assert_eq!(step.cell,6,"must report R1C7=3 directly, not teleported R7C8=5");
            assert_eq!(step.remaining,vec![3]);
            assert_eq!(step.sources,box3);
        }
    }

    #[test]
    fn hidden_subset_never_includes_placed_cells_or_hidden_singles(){
        // Row 0: cell 7 is already placed 2; cell 6 is {3,4} (sole 3 in Row 0);
        // cells 0..=5, 8 have {1,4,5,6,7,8,9}. Neither hidden_subset nor naked_subset
        // may group placed cell 7 with cell 6.
        let mut masks=vec![full(9);81];
        for c in [0,1,2,3,4,5,8] {
            masks[c]=full(9)&!(bit(2)|bit(3));
        }
        masks[6]=bit(3)|bit(4);
        masks[7]=bit(2);
        let mut solver=Solver::from_masks(9,masks,&[],2).unwrap();
        solver.trace=true;
        solver.subsets().unwrap();
        assert!(!solver.steps.iter().any(|s|s.method=="hidden_subset"),
            "hidden_subset must never swallow a placed cell or hidden single: {:?}",solver.steps);
    }

    #[test]
    fn hint_never_teleports_past_direct_level1_placement_for_larger_future_count(){
        let mut grid=vec![0u8;81];
        // Row 0 has 1..=6 in cols 1..=6, Box 2 has 7 at R2C8 (cell 16), col 0 has 8 at R2C1 (cell 9).
        // Cell 0 (R1C1) is a direct Wave-0 hidden single 7 (before/notes=[7,9], count=1).
        grid[1]=1;grid[2]=2;grid[3]=3;grid[4]=4;grid[5]=5;grid[6]=6;
        grid[9]=8;grid[16]=7;
        // Cell 18 (R3C1) has 3 candidates [7,8,9] so after R1C1=7 & R2C1=8 it would reduce by 2.
        let mut notes=vec![Vec::new();81];
        notes[0]=vec![7,9];
        notes[18]=vec![7,8,9];
        let res=next_hint_with_notes(9,&grid,&[],4,&notes).unwrap();
        assert_eq!(res.status,"step");
        assert_eq!(res.level,1);
        let step=res.step.unwrap();
        assert_eq!(step.method,"hidden_single");
        assert_eq!(step.cell,0);
        assert_eq!(step.remaining,vec![7]);
    }

    #[test]
    fn hint_input_for_mode_trust_ignores_snyder_corner_marks(){
        let req=CreateRequest{
            id:"corner-test".into(),size:4,tier:1,variants:vec![],
            focus:None,density:None,seed:Some(42),attempts:Some(20),practice:false
        };
        let created=generate_puzzle(req).unwrap();
        let raw=serde_json::to_string(&created.puzzle).unwrap();
        let loaded=crate::load(&raw).unwrap();
        let mut session=crate::Session::new(loaded);
        let blanks:Vec<usize>=(0..16).filter(|&i|session.puzzle.cells[i].given.is_none()).collect();
        let c0=blanks[0];
        let c1=blanks[1];
        session.apply(c0,"corner","2").unwrap();
        session.apply(c1,"center","3").unwrap();
        session.apply(c1,"center","4").unwrap();
        let (_,_,_,trust_notes)=session.hint_input_for_mode(true).unwrap();
        assert!(trust_notes[c0].is_empty(),"trust_notes must ignore corner-only Snyder marks");
        assert_eq!(trust_notes[c1],vec![3,4]);
        let (_,_,_,normal_notes)=session.hint_input_for_mode(false).unwrap();
        assert_eq!(normal_notes[c0],vec![2]);
        assert_eq!(normal_notes[c1],vec![3,4]);
    }
}
