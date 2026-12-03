import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import LZString from 'lz-string';
import {isVisible,canSelectCell,getSectors,getLinkedPuzzles,drawFog,drawSectorBorders,drawEmbeddedSudokuGrids,focusInitialFog,puzzlePoint,drawDecorations,drawPuzzleLines,drawArrows,drawCages,dragCellIndices} from '../src/adventure-ui.js';

test('fog limits visibility, not selection of covered cells',()=>{
  assert.equal(isVisible({visible:[true,false]},0),true);
  assert.equal(isVisible({visible:[true,false]},1),false);
  assert.equal(isVisible({cells:[]},0),true);
  assert.equal(isVisible({visible:[true]},-1),false);
  const puzzle={cells:[{},{}]};
  assert.equal(canSelectCell(puzzle,1),true);
  assert.equal(canSelectCell(puzzle,-1),false);
  assert.equal(canSelectCell(puzzle,2),false);
});

test('drag crosses every cell, including fast diagonal moves, without panning',()=>{
  const puzzle={rows:4,cols:5,cells:Array(20).fill(null)};
  const camera={x:10,y:20,scale:1};
  const start={x:36,y:46},end={x:36+52*3,y:46};
  assert.deepEqual(dragCellIndices(start,end,camera,puzzle),[0,1,2,3]);
  assert.deepEqual(
    dragCellIndices(start,{x:36+52*3,y:46+52*3},camera,puzzle),
    [0,6,12,18]
  );
  assert.deepEqual(dragCellIndices({x:-100,y:-100},start,camera,puzzle),[0]);
  const zoomed={x:100,y:80,scale:2};
  assert.deepEqual(dragCellIndices({x:152,y:132},{x:256,y:132},zoomed,puzzle),[0,1]);
});

test('select smallest overlapping sector and keep its rules separate',()=>{
  const puzzle={sectors:[
    {title:'Region',width:9,height:9,cells:[10,11]},
    {title:'Boss Room',width:1,height:1,cells:[11]},
    {title:'Other',width:1,height:1,cells:[35]}
  ]};
  assert.deepEqual(getSectors(puzzle,11).map(x=>x.title),['Boss Room','Region']);
  assert.deepEqual(getSectors(puzzle,1),[]);
});

test('only imported puzzle ids referenced by rules become links',()=>{
  const catalog=[
    {id:'boss-a',url:'https://sudokupad.app/abc',kind:'boss',group:'a',title:'Boss',file:'puzzles/boss-a.scl'},
    {id:'boss-b',url:'https://sudokupad.app/xyz',kind:'boss',group:'b',title:'Hidden',file:'puzzles/boss-b.scl'}
  ];
  const rules='[Play](https://sudokupad.app/abc) and [Again](https://sudokupad.app/abc).';
  assert.deepEqual(getLinkedPuzzles(rules,catalog,'a').map(x=>x.id),['boss-a']);
  assert.deepEqual(getLinkedPuzzles('No links yet',catalog,'a'),[]);
});

test('hidden constraint cages never draw; labeled single-cell clues retain their label-only rendering',()=>{
  const calls=[];
  const ctx={
    save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},
    setLineDash(){},stroke(){calls.push('stroke')},
    fillText(text){calls.push(['text',text,this.fillStyle]);}
  };
  const clip={left:0,top:0,right:400,bottom:400};
  drawCages(ctx,{cages:[
    {hidden:true,cells:[[0,0],[0,1],[0,2]],value:45},
    {hidden:true,cells:[[1,0]],value:12},
    {cells:[[2,1]],value:'🪙',fontC:'#123456'},
    {cells:[[3,0],[3,1]],value:10}
  ]},clip);
  assert.equal(calls.filter(x=>x==='stroke').length,1);
  assert.deepEqual(calls.filter(x=>Array.isArray(x)),[
    ['text','🪙','#123456'],['text','10','#5a4c74']
  ]);
});


test('Prism Break renders all nine authored single-cell lantern wall clues',()=>{
  const scl=readFileSync(new URL('../public/puzzles/boss-84lyno986x.scl',import.meta.url),'utf8').trim();
  assert.ok(scl.startsWith('scl'));
  const puzzle=JSON.parse(LZString.decompressFromBase64(scl.slice(3)));
  const expected=[[0,0],[0,8],[2,6],[3,2],[3,8],[6,8],[7,0],[7,4],[7,5]];
  assert.deepEqual(puzzle.cages.map(cage=>cage.cells[0]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),expected);
  assert.ok(puzzle.cages.every(cage=>cage.cells.length===1));
  const strokes=[],labels=[];
  let path=[],dash=[];
  const ctx={
    save(){},restore(){},beginPath(){path=[];},
    moveTo(x,y){path.push(['move',x,y]);},
    lineTo(x,y){path.push(['line',x,y]);},
    setLineDash(values){dash=values.slice();},
    stroke(){strokes.push({path:path.slice(),dash:dash.slice()});},
    fillText(text){labels.push(text);}
  };
  drawCages(ctx,puzzle,{left:0,top:0,right:9*52,bottom:9*52});
  assert.equal(strokes.length,9);
  assert.deepEqual(labels,[],'unlabelled walls must not acquire a synthetic sum');
  for(let i=0;i<strokes.length;i++){
    const [r,c]=puzzle.cages[i].cells[0],x=c*52,y=r*52;
    assert.deepEqual(strokes[i].dash,[4,3]);
    assert.deepEqual(strokes[i].path,[
      ['move',x+3,y+3],['line',x+49,y+3],
      ['move',x+3,y+49],['line',x+49,y+49],
      ['move',x+3,y+3],['line',x+3,y+49],
      ['move',x+49,y+3],['line',x+49,y+49]
    ]);
  }
});

test('overlapping killer cages use distinct inset borders and colors without changing isolated cages',()=>{
  const strokes=[], labels=[];
  let commands=[];
  const ctx={
    save(){},restore(){},beginPath(){commands=[];},
    moveTo(x,y){commands.push(['move',x,y]);},
    lineTo(x,y){commands.push(['line',x,y]);},
    setLineDash(){},
    stroke(){strokes.push({color:this.strokeStyle,path:commands.slice()});},
    fillText(text,x,y){labels.push([text,x,y,this.fillStyle]);}
  };
  drawCages(ctx,{cages:[
    {hidden:true,cells:[[0,1],[1,1]],value:99},
    {cells:[[0,0],[0,1]],value:10,outlineC:'#111111'},
    {cells:[[0,1],[1,1]],value:11,outlineC:'#111111'},
    {cells:[[3,0],[3,1]],value:12,outlineC:'#314159'}
  ]},{left:0,top:0,right:500,bottom:500});

  assert.equal(strokes.length,3,'hidden cages do not allocate outline slots');
  assert.notEqual(strokes[0].color,strokes[1].color,'shared cells receive distinct colors');
  assert.equal(strokes[2].color,'#314159','unrelated authored border colors are retained');
  assert.ok(strokes[0].path.some(p=>p[0]==='move'&&p[1]===55&&p[2]===3),
    'first cage keeps an inset of 3 for the shared top edge');
  assert.ok(strokes[1].path.some(p=>p[0]==='move'&&p[1]===57&&p[2]===5),
    'second cage moves the shared top edge two pixels inward');
  assert.ok(strokes[2].path.some(p=>p[0]==='move'&&p[1]===3&&p[2]===159),
    'isolated cage keeps the legacy 3px inset');
  assert.notEqual(labels[0][3],labels[1][3],'overlapping sums match their dashed outline colors');
  assert.deepEqual(labels[2],['12',6,161,'#5a4c74']);
});

test('overlap slots only conflict for cages that actually share cells',()=>{
  const colors=[];
  const ctx={
    save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},setLineDash(){},
    stroke(){colors.push(this.strokeStyle);}
  };
  drawCages(ctx,{cages:[
    {cells:[[0,0],[0,1]]},
    {cells:[[0,1],[0,2]]},
    {cells:[[0,2],[0,3]]},
    // An unlabelled single-cell clue shares a cell with the first two cages.
    {cells:[[0,1]],value:null}
  ]},{left:0,top:0,right:500,bottom:500});
  assert.equal(colors.length,4);
  assert.notEqual(colors[0],colors[1]);
  assert.notEqual(colors[1],colors[2]);
  assert.equal(colors[0],colors[2],'non-neighboring cages may reuse a color/slot');
  assert.notEqual(colors[3],colors[0],'single-cell outline must not cover first cage');
  assert.notEqual(colors[3],colors[1],'single-cell outline must not cover second cage');
});

test('killer sum is anchored to an actual top-left cage cell, not its empty bounding corner',()=>{
  const labels=[];
  const ctx={
    save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},
    setLineDash(){},stroke(){},
    fillText(text,x,y){labels.push([text,x,y]);}
  };
  const clip={left:0,top:0,right:1000,bottom:1000};
  drawCages(ctx,{cages:[
    // L: bounding top-left is [0,0], but no cage cell lives there.
    {cells:[[1,0],[1,1],[0,1]],value:12},
    // Irregular top row has two cells; choose its leftmost one even if
    // the input arrays are unsorted and lower rows have smaller columns.
    {cells:[[4,2],[2,5],[3,4],[2,3]],value:18},
    // Keep the same position for standard rectangular and single-cell cages.
    {cells:[[6,6],[5,5],[5,6],[6,5]],value:22},
    {cells:[[8,7]],value:9},
    {hidden:true,cells:[[9,9],[9,10]],value:30}
  ]},clip);
  assert.deepEqual(labels,[
    ['12',58,5], // r0c1: top-left actual cage cell
    ['18',162,109], // r2c3, not bbox [2,2]
    ['22',266,265], // r5c5
    ['9',370,421] // r8c7
  ]);
});

test('fog is painted only over the covered cells',()=>{
  const fills=[];
  const context={save(){},restore(){},fillRect(...args){fills.push(args)},set fillStyle(x){this.color=x}};
  drawFog(context,{rows:2,cols:2},{visible:[true,false,false,true]},
    {left:0,top:0,right:104,bottom:104});
  assert.equal(fills.length,2);
  assert.deepEqual(fills.map(x=>x.slice(0,2)),[[52,0],[0,52]]);
});

test('scene borders frame multi-cell sectors but skip single-cell markers',()=>{
  const strokes=[];
  const ctx={save(){},restore(){},strokeRect(...args){strokes.push([...args,this.lineWidth,this.strokeStyle]);}};
  const clip={left:0,top:0,right:520,bottom:520};
  drawSectorBorders(ctx,[
    {left:1,top:2,width:4,height:4},
    {left:1,top:2,width:4,height:4}, // Duplicated rule metadata.
    {left:6,top:1,width:3,height:1}, // Narrow passage boundary.
    {left:0,top:0,width:1,height:1}, // One-cell rule marker.
    {left:30,top:30,width:9,height:9} // Outside the viewport.
  ],clip);
  assert.equal(strokes.length,2);
  assert.deepEqual(strokes[0],[53.6,105.6,204.8,204.8,3.2,'#354e62']);
  assert.deepEqual(strokes[1],[313.1,53.1,153.8,49.8,2.2,'#354e62']);
});

test('initial camera focuses a dense visible area instead of whole map',()=>{
  const visible=Array(40*40).fill(false);
  for(let r=18;r<=20;r++)for(let c=16;c<=18;c++)visible[r*40+c]=true;
  visible[0]=true;
  const puzzle={rows:40,cols:40,cells:Array(1600)};
  const camera=focusInitialFog(puzzle,{visible},{width:400,height:600});
  assert.ok(camera.scale>.1);
  assert.ok(camera.x<0&&camera.y<0);
});

test('SudokuMaker art coordinates are row then column, just like fog and cages',()=>{
  assert.deepEqual(puzzlePoint([1,4]),[208,52]);
  assert.deepEqual(puzzlePoint([0.5,1.5]),[78,26]);
  assert.deepEqual(puzzlePoint([4,2]),[104,208]);
  assert.equal(puzzlePoint([Infinity,0]),null);
});

test('source line layers preserve coordinates, widths and overlay ordering',()=>{
  const paths=[];
  const ctx={
    save(){},restore(){},beginPath(){},setLineDash(){},
    moveTo(...xy){paths.push(['move',...xy]);},
    lineTo(...xy){paths.push(['line',...xy]);},
    stroke(){paths.push(['stroke',this.lineWidth,this.strokeStyle]);}
  };
  const clip={left:0,top:0,right:800,bottom:800};
  const lines=[
    {wayPoints:[[1,2],[3,4]],thickness:6.4,color:'#123456'},
    {target:'overlay',wayPoints:[[2,1],[2,3]],thickness:3.2},
    {target:'cell-grids',wayPoints:[[0,0],[0,3]],thickness:7.68,color:'#000000'}
  ];
  drawPuzzleLines(ctx,lines,clip);
  assert.deepEqual(paths.slice(0,3),[
    ['move',104,52],['line',208,156],['stroke',5.2,'#123456']
  ]);
  assert.equal(paths.length,3);
  drawPuzzleLines(ctx,lines,clip,'overlay');
  assert.deepEqual(paths.slice(3,5),[['move',52,104],['line',156,104]]);
  // Original scene walls have their own layer, not the normal clue layer:
  // they are rendered once, above the fog and independent of fine grid.
  drawPuzzleLines(ctx,lines,clip,'grid');
  assert.deepEqual(paths.slice(6,9),[
    ['move',0,0],['line',156,0],['stroke',6.24,'#000000']
  ]);
  assert.equal(paths.length,9);
});

test('arrow geometry follows SudokuPad row/column placement',()=>{
  const points=[];
  const ctx={
    save(){},restore(){},beginPath(){},closePath(){},stroke(){},fill(){},
    moveTo(...xy){points.push(['move',...xy]);},
    lineTo(...xy){points.push(['line',...xy]);}
  };
  drawArrows(ctx,{arrows:[{wayPoints:[[1,2],[1,3]],thickness:3.2}]},
    {left:0,top:0,right:500,bottom:500});
  assert.deepEqual(points.slice(0,2),[['move',104,52],['line',156,52]]);
});


test('off-grid diagonal sum arrows stay visible in all four board margins',()=>{
  const strokes=[];
  let path=[];
  const ctx={
    save(){},restore(){},beginPath(){path=[];},closePath(){},fill(){},
    moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},
    stroke(){strokes.push(path.slice());}
  };
  const arrows=[
    // Real Ascent ("登峰") coordinates: its left-side arrow is entirely at x < 0.
    {wayPoints:[[3.266,-0.266],[3.068,-0.068]]},
    {wayPoints:[[-0.266,3.266],[-0.068,3.068]]},
    {wayPoints:[[9.266,3.266],[9.068,3.068]]},
    {wayPoints:[[3.266,9.266],[3.068,9.068]]}
  ];
  const margin=24,side=9*52;
  drawArrows(ctx,{arrows},{left:-margin,top:-margin,right:side+margin,bottom:side+margin});
  assert.equal(strokes.length,4,'all off-grid arrow shafts should be painted');
  assert.ok(strokes[0][0][0]<0&&strokes[0][1][0]<0,'left arrow remains outside the first column');
  assert.ok(strokes[1][0][1]<0&&strokes[1][1][1]<0,'top arrow remains outside the first row');
  assert.ok(strokes[2][0][1]>side,'bottom arrow stays outside the final row');
  assert.ok(strokes[3][0][0]>side,'right arrow stays outside the final column');

  // Artwork is still culled against the actual canvas viewport, not rendered unconditionally.
  strokes.length=0;
  drawArrows(ctx,{arrows},{left:0,top:0,right:side,bottom:side});
  assert.equal(strokes.length,0,'off-screen arrows should still be culled');
});

test('underlay rectangles and numeric, long and colored text retain source geometry',()=>{
  const events=[];
  const ctx={
    save(){},restore(){},beginPath(){},fill(){},stroke(){},
    rect(...args){events.push(['rect',...args]);},
    roundRect(...args){events.push(['rounded',...args]);},
    fillText(...args){events.push(['text',...args,this.fillStyle]);},
    strokeText(...args){events.push(['outline',...args]);},
    translate(){},rotate(){}
  };
  const clip={left:0,top:0,right:2000,bottom:2000};
  drawDecorations(ctx,[
    {center:[0.5,1.5],width:1,height:1,backgroundColor:'#a0a0a0'},
    {center:[2.5,7.5],width:0,height:1,text:'A long map label',color:'#c0ffee',fontSize:15},
    {center:[9.88,17.915],width:0.1,height:0.1,text:4,color:'#ff2222'}
  ],clip);
  assert.deepEqual(events.find(e=>e[0]==='rect'),['rect',52,0,52,52]);
  const label=events.find(e=>e[0]==='text'&&e[1]==='A long map label');
  assert.equal(label[2],390);
  assert.equal(label[3],130);
  assert.equal(label[4],'#c0ffee'); // No artificial maxWidth for zero-width labels.
  const number=events.find(e=>e[0]==='text'&&e[1]==='4');
  assert.ok(number);
  assert.ok(Math.abs(number[2]-931.58)<.01);
  assert.ok(Math.abs(number[3]-513.76)<.01);
  assert.equal(number[5],'#ff2222');
});

function embeddedEdgeTrace(sectors) {
  const drawn=[];
  const ctx={
    save(){},restore(){},beginPath(){this.path=[];},
    moveTo(x,y){this.from=[x,y];},
    lineTo(x,y){this.path.push([this.from[0],this.from[1],x,y]);},
    stroke(){for(const p of this.path)drawn.push([...p,this.lineWidth]);}
  };
  drawEmbeddedSudokuGrids(ctx,sectors,{left:0,top:0,right:2600,bottom:2600});
  return drawn;
}
const edgeAt=(edges,x1,y1,x2,y2,width)=>edges.filter(edge=>
  edge[0]===x1*52&&edge[1]===y1*52&&
  edge[2]===x2*52&&edge[3]===y2*52&&edge[4]===width
);

test('6x6 and 9x9 adventure Sudoku grids have independent cell, box and outer edges',()=>{
  const edges=embeddedEdgeTrace([
    {left:0,top:0,width:6,height:6,rules:'数独——3×2 宫'},
    {left:10,top:0,width:9,height:9,rules:'Sudoku: 3x3 boxes'},
    {left:22,top:0,width:9,height:9,rules:'不规则数独：每个不规则区域不能重复'},
    {left:0,top:10,width:6,height:6,rules:'6×6 Quattroquadri 数独，四个 3×3 宫'},
    {left:32,top:0,width:9,height:9,rules:'Story metadata only'}
  ]);
  assert.equal(edgeAt(edges,3,0,3,1,2.6).length,1,'6x6: vertical 3-column box boundary');
  assert.equal(edgeAt(edges,0,2,1,2,2.6).length,1,'6x6: horizontal 2-row box boundary');
  assert.equal(edgeAt(edges,0,0,1,0,3.2).length,1,'6x6: outer boundary');
  assert.equal(edgeAt(edges,1,1,2,1,.65).length,1,'6x6: fine cells');
  assert.equal(edgeAt(edges,13,0,13,1,2.6).length,1,'9x9: vertical 3-column box boundary');
  assert.equal(edgeAt(edges,10,3,11,3,2.6).length,1,'9x9: horizontal 3-row box boundary');
  assert.equal(edgeAt(edges,22,3,23,3,.65).length,1,
    'irregular board must not invent classic 3x3 box boundaries');
  assert.equal(edgeAt(edges,0,13,1,13,2.6).length,1,
    'Quattroquadri uses four 3x3 houses, not 3x2');
  assert.ok(!edges.some(edge=>edge[0]>=32*52&&edge[0]<41*52),
    'non-Sudoku story metadata must not acquire a false board frame');
});

test('overlapping adventure boards deduplicate shared edges using strongest boundary',()=>{
  const edges=embeddedEdgeTrace([
    {left:0,top:0,width:6,height:6,rules:'数独——3×2 宫'},
    {left:3,top:0,width:9,height:9,rules:'Sudoku: 3x3 boxes'},
    {left:3,top:0,width:9,height:9,rules:'Sudoku: duplicate metadata'}
  ]);
  assert.equal(edgeAt(edges,3,0,3,1,3.2).length,1,
    '9x9 outer wall outranks the overlapping 6x6 box separator');
  assert.equal(edgeAt(edges,3,0,3,1,2.6).length,0);
});

test('adventure grid outlines are actually invoked beneath fog in the board renderer',()=>{
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  const call='drawEmbeddedSudokuGrids(ctx,puzzle.sectors,clip);';
  assert.match(main,/^  drawEmbeddedSudokuGrids\(ctx,puzzle\.sectors,clip\);$/m,
    'the call must be executable JavaScript, not trapped in a // comment');
  assert.ok(main.indexOf(call)<main.indexOf('  drawFog(ctx,puzzle,progress,clip);'),
    'unrevealed board lines must be concealed by fog');
  assert.match(main,/if\(showGridLines && regionMap\.some\(v=>v>=0\)\)/,
    'ordinary imported region outlines must still obey the grid toggle');
});

test('bulb and diagonal stem share fractional source coordinates on old WebViews',()=>{
  const events=[];
  const ctx={
    save(){},restore(){},beginPath(){},fill(){},
    arc(...args){events.push(['arc',...args]);},
    moveTo(...args){events.push(['move',...args]);},
    lineTo(...args){events.push(['line',...args]);},
    stroke(){events.push(['stroke',this.lineCap,this.lineJoin]);}
  };
  const clip={left:0,top:0,right:500,bottom:500};
  drawDecorations(ctx,[{center:[0.5,2.5],width:0.5,height:0.5,
    rounded:true,backgroundColor:'#888888'}],clip);
  drawPuzzleLines(ctx,[{wayPoints:[[0.5,2.5],[1.5,1.5]],thickness:12,
    rounded:false,color:'#888888'}],clip);
  assert.deepEqual(events,[
    ['arc',130,26,13,0,Math.PI*2],
    ['move',130,26],['line',78,78],['stroke','butt','miter']
  ]);
  drawPuzzleLines(ctx,[{wayPoints:[[0.5,2.5],[1.5,1.5]],rounded:false,
    'stroke-linecap':'round','stroke-linejoin':'bevel'}],clip);
  assert.deepEqual(events.at(-1),['stroke','round','bevel']);
});
