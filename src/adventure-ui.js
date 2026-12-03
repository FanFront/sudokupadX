// Local, side-effect-free adventure rendering and navigation helpers.
export const CELL_SIZE = 52;

export function isVisible(progress, index) {
  return index >= 0 && (progress?.visible?.[index] !== false);
}

// A fogged cell may still receive values and notes.
export function canSelectCell(puzzle, index) {
  return Number.isInteger(index) && index >= 0 && index < (puzzle?.cells?.length ?? 0);
}

/** List every cell crossed between two screen points, even during a fast drag.
 * Camera coordinates are in CSS pixels, not canvas backing-store pixels.
 */
export function dragCellIndices(from, to, camera, puzzle) {
  if(!puzzle || !camera || !Number.isFinite(camera.scale) || camera.scale<=0) return [];
  const distance=Math.hypot(to.x-from.x,to.y-from.y);
  const steps=Math.max(1,Math.ceil(distance/Math.max(1,CELL_SIZE*camera.scale/3)));
  const result=[];
  for(let i=0;i<=steps;i++) {
    const x=from.x+(to.x-from.x)*i/steps;
    const y=from.y+(to.y-from.y)*i/steps;
    const c=Math.floor((x-camera.x)/camera.scale/CELL_SIZE);
    const r=Math.floor((y-camera.y)/camera.scale/CELL_SIZE);
    const index=r*puzzle.cols+c;
    if(r>=0&&c>=0&&r<puzzle.rows&&c<puzzle.cols &&
       result[result.length-1]!==index)result.push(index);
  }
  return result;
}

export function getSectors(puzzle, index) {
  if (!puzzle || index < 0) return [];
  return (puzzle.sectors || []).filter(sector =>
    Array.isArray(sector.cells) && sector.cells.includes(index)
  ).sort((a,b) => a.width*a.height - b.width*b.height);
}

export function getLinkedPuzzles(rules, catalog, group) {
  if (!rules || !catalog?.length) return [];
  const results = [], seen = new Set();
  const links = rules.match(/https:\/\/sudokupad\.app\/[A-Za-z0-9_/-]+/g) || [];
  // Bundled procedural adventures use real internal IDs, not fabricated
  // sudokupad.app URLs. A selected visible sector exposes these boss links.
  const internal = rules.match(/sudokupadx:puzzle\/[a-z0-9-]+/gi) || [];
  for (const token of internal) {
    const id = token.slice('sudokupadx:puzzle/'.length);
    const entry = catalog.find(e => e.id === id && e.file);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      results.push(entry);
    }
  }
  for (const url of links) {
    const slug = url.split('/').pop().toLowerCase();
    const entry = catalog.find(e => {
      try {return new URL(e.url).pathname.split('/').pop()?.toLowerCase()===slug;}
      catch {return false;}
    });
    // A visible sector rule is the source of truth, even for cross-game links.
    if (!entry || (!entry.file && !entry.remote) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    results.push(entry);
  }
  return results;
}
// SudokuPad/SudokuMaker geometry uses [row, column], unlike Canvas [x, y].
export function puzzlePoint(pair) {
  if (!Array.isArray(pair) || pair.length < 2) return null;
  const [row,col] = pair.map(Number);
  return Number.isFinite(row) && Number.isFinite(col)
    ? [col * CELL_SIZE,row * CELL_SIZE] : null;
}
function visibleRect(clip, points) {
  if (!points.length) return false;
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  return !(Math.max(...xs)<clip.left || Math.min(...xs)>clip.right ||
           Math.max(...ys)<clip.top || Math.min(...ys)>clip.bottom);
}
export function drawArrows(ctx, puzzle, clip) {
  for (const arrow of puzzle.arrows||[]) {
    const points = (arrow.wayPoints||arrow.points||[]).map(puzzlePoint).filter(Boolean);
    if (points.length<2 || !visibleRect(clip,points)) continue;
    ctx.save();
    const thickness=Number(arrow.thickness) || 3;
    const color=arrow.color || '#8885a1';
    ctx.strokeStyle=color;ctx.fillStyle=color;
    ctx.lineWidth=Math.max(.5,Math.min(CELL_SIZE,thickness*CELL_SIZE/64));
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(...points[0]);
    for (let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.stroke();
    const end=points[points.length-1],prev=points[points.length-2];
    const angle=Math.atan2(end[1]-prev[1],end[0]-prev[0]);
    const size=Math.max(3,Math.min(CELL_SIZE,(Number(arrow.headLength)||.24)*CELL_SIZE));
    ctx.beginPath();ctx.moveTo(...end);
    ctx.lineTo(end[0]-size*Math.cos(angle-.45),end[1]-size*Math.sin(angle-.45));
    ctx.lineTo(end[0]-size*Math.cos(angle+.45),end[1]-size*Math.sin(angle+.45));
    ctx.closePath();ctx.fill();ctx.restore();
  }
}
// Distinguishable colors for killer cages that share at least one cell.
// Isolated cages keep their authored outline colors.
const OVERLAPPING_CAGE_COLORS=[
  '#3569ad','#d05a26','#228575','#9849a8','#b0476b','#99701b',
  '#387c35','#b64a45','#326c81','#7455b7','#99602d','#51839a'
];

export function drawCages(ctx, puzzle, clip) {
  const size=CELL_SIZE;
  // Resolve overlapping cages before viewport culling. Otherwise panning
  // could change the assigned offsets/colors when another cage leaves view.
  const cages=(puzzle.cages||[]).filter(cage=>
    cage?.hidden!==true && Array.isArray(cage?.cells) && cage.cells.length>0
  ).map(cage=>{
    const cells=cage.cells.map(pair=>
      Array.isArray(pair)?[Number(pair[0]),Number(pair[1])]:null
    ).filter(p=>p&&p.every(Number.isFinite));
    const sum=cage.value??cage.sum;
    const hasLabel=sum!==undefined&&sum!==null&&String(sum)!=='';
    // Unlabelled single-cell cages are authored visual clues (e.g. Akari
    // wall markers), not redundant sum labels. Keep label-only symbols
    // such as adventure coins compatible with the existing rendering.
    const hasOutline=cells.length>1||!hasLabel;
    return {cage,cells,set:new Set(cells.map(([r,c])=>r+','+c)),
      sum,hasLabel,hasOutline,slot:0,overlaps:false};
  }).filter(item=>item.cells.length);

  // A cage keeps one offset all the way around its perimeter. Assign the
  // first unused slot among cages sharing any cell, so their shared edges
  // cannot paint over each other. A chain of overlaps can reuse slots.
  const owners=new Map();
  for(const item of cages){
    if(!item.hasOutline)continue;
    const occupied=new Set();
    for(const cell of item.set){
      for(const neighbor of owners.get(cell)||[]){
        occupied.add(neighbor.slot);
        neighbor.overlaps=true;
        item.overlaps=true;
      }
    }
    while(occupied.has(item.slot))item.slot++;
    for(const cell of item.set){
      if(!owners.has(cell))owners.set(cell,[]);
      owners.get(cell).push(item);
    }
  }

  for(const {cage,cells,set,sum,hasLabel,hasOutline,slot,overlaps} of cages){
    const left=Math.min(...cells.map(c=>c[1]))*size,top=Math.min(...cells.map(c=>c[0]))*size;
    // The bounding rectangle's top-left corner may be outside an L-shaped or
    // otherwise irregular cage. Anchor its sum to the actual topmost cell,
    // breaking ties by the leftmost cell in that row (Sudoku reading order).
    const labelCell=cells.reduce((best,cell)=>
      cell[0]<best[0] || (cell[0]===best[0] && cell[1]<best[1]) ? cell : best);
    if(left>clip.right || top>clip.bottom ||
       Math.max(...cells.map(c=>c[1]))*size<clip.left ||
       Math.max(...cells.map(c=>c[0]))*size<clip.top)continue;
    ctx.save();
    if(hasOutline){
      const color=overlaps ? OVERLAPPING_CAGE_COLORS[slot%OVERLAPPING_CAGE_COLORS.length]
        : (cage.outlineC||'#6d5e8b');
      ctx.strokeStyle=color;
      ctx.lineWidth=1.4;ctx.setLineDash([4,3]);ctx.beginPath();
      // Use 2px steps between nested dashed outlines. Clamp the inset inside
      // the cell for extreme stacking without changing ordinary cage geometry.
      const inset=overlaps ? Math.min(size/2-3,3+2*slot) : 3;
      for(const [r,c] of cells){
        const x=c*size,y=r*size;
        if(!set.has((r-1)+','+c)){ctx.moveTo(x+inset,y+inset);ctx.lineTo(x+size-inset,y+inset);}
        if(!set.has((r+1)+','+c)){ctx.moveTo(x+inset,y+size-inset);ctx.lineTo(x+size-inset,y+size-inset);}
        if(!set.has(r+','+(c-1))){ctx.moveTo(x+inset,y+inset);ctx.lineTo(x+inset,y+size-inset);}
        if(!set.has(r+','+(c+1))){ctx.moveTo(x+size-inset,y+inset);ctx.lineTo(x+size-inset,y+size-inset);}
      }
      ctx.stroke();ctx.setLineDash([]);
    }
    if(hasLabel){
      ctx.textAlign='left';ctx.textBaseline='top';ctx.font='600 10px sans-serif';
      ctx.fillStyle=cage.fontC||(overlaps
        ? OVERLAPPING_CAGE_COLORS[slot%OVERLAPPING_CAGE_COLORS.length]
        : '#5a4c74');
      ctx.fillText(String(sum).slice(0,8),labelCell[1]*size+6,labelCell[0]*size+5);
    }
    ctx.restore();
  }
}
export function drawPathMarks(ctx, marks, cellSize=CELL_SIZE) {
  // SudokuMaker compact overlays may contain an SVG path string. Path2D
  // parses SVG path data but never executes JavaScript from the puzzle.
  if (typeof Path2D==='undefined') return;
  for(const mark of marks||[]){
    if(typeof mark.d2!=='string'||mark.d2.length>80_000)continue;
    try{
      const path=new Path2D(mark.d2);
      ctx.save();ctx.scale(cellSize/64,cellSize/64);
      if(mark.fill&&mark.fill!=='none'){
        ctx.fillStyle=mark.fill;ctx.fill(path);
      }
      if(mark.stroke&&mark.stroke!=='none'){
        ctx.strokeStyle=mark.stroke;
        ctx.lineWidth=Number(mark['stroke-width'])||2;
        ctx.stroke(path);
      }
      ctx.restore();
    }catch{try{ctx.restore();}catch{}}
  }
}

function textOf(mark) {
  const value=mark?.text;
  return (typeof value==='string'||typeof value==='number') ? String(value) : '';
}

/** Draw original SudokuMaker overlay/underlay geometry with its row/column coordinates. */
export function drawDecorations(ctx, marks, clip) {
  for(const mark of marks||[]) {
    if(!mark || typeof mark!=='object') continue;
    const center=puzzlePoint(mark.center);
    if(!center) continue;
    const width=Math.max(0,Number(mark.width)||0)*CELL_SIZE;
    const height=Math.max(0,Number(mark.height)||0)*CELL_SIZE;
    if(width>CELL_SIZE*200||height>CELL_SIZE*200)continue;
    const content=textOf(mark),lines=content.split('\n');
    const explicitSize=Number(mark.fontSize);
    const fontSize=Number.isFinite(explicitSize)&&explicitSize>0
      ? Math.max(2,Math.min(420,explicitSize*CELL_SIZE/64))
      : Math.max(2,Math.min(CELL_SIZE*.65,height>0?height*.8:19*CELL_SIZE/64));
    // Width is frequently zero for free-floating text. In that case SudokuPad
    // doesn't constrain the line to the width of a single cell.
    const textSpan=content ? (width||Math.min(CELL_SIZE*50,
      Math.max(CELL_SIZE*.5,Math.max(...lines.map(line=>Array.from(line).length))*fontSize))) : 0;
    const halfX=Math.max(width,textSpan)/2;
    const halfY=Math.max(height,content?lines.length*fontSize*1.2:0)/2;
    if(center[0]+halfX<clip.left||center[0]-halfX>clip.right||
       center[1]+halfY<clip.top||center[1]-halfY>clip.bottom)continue;
    const x=center[0]-width/2,y=center[1]-height/2;
    ctx.save();
    const angle=Number(mark.angle)||0;
    if(angle) {
      ctx.translate(...center);
      ctx.rotate(angle*Math.PI/180);
      ctx.translate(-center[0],-center[1]);
    }
    if(width>0&&height>0) {
      const background=mark.backgroundColor;
      const border=mark.borderColor;
      if((background&&background!=='none'&&background!=='transparent')||border) {
        ctx.beginPath();
        if(mark.rounded&&typeof ctx.roundRect==='function')
          ctx.roundRect(x,y,width,height,Math.min(width,height)/2);
        else if(mark.rounded&&width===height&&typeof ctx.arc==='function')
          // Older Android WebViews lack roundRect. A circular bulb must
          // still be centered on its source coordinate, not become a box.
          ctx.arc(center[0],center[1],width/2,0,Math.PI*2);
        else ctx.rect(x,y,width,height);
        if(typeof background==='string'&&background!=='none'&&background!=='transparent') {
          ctx.fillStyle=background;
          ctx.fill();
        }
        if(typeof border==='string'&&border!=='none'&&border!=='transparent') {
          ctx.strokeStyle=border;
          ctx.lineWidth=Math.max(.5,(Number(mark.thickness)||Number(mark.borderSize)||1)*CELL_SIZE/64);
          ctx.stroke();
        }
      }
    }
    if(content) {
      ctx.font='400 '+fontSize+'px system-ui, sans-serif';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.fillStyle=mark.textColor||mark.color||'#172534';
      const stroke=mark.stroke,strokeWidth=Number(mark['stroke-width']);
      for(let i=0;i<lines.length;i++) {
        const yy=center[1]+(i-(lines.length-1)/2)*fontSize*1.08;
        if(typeof stroke==='string'&&stroke!=='none'&&typeof ctx.strokeText==='function') {
          ctx.strokeStyle=stroke;
          ctx.lineWidth=Math.max(.5,(strokeWidth||1)*CELL_SIZE/64);
          ctx.lineJoin='round';
          if(width>0)ctx.strokeText(lines[i],center[0],yy,width);
          else ctx.strokeText(lines[i],center[0],yy);
        }
        if(width>0)ctx.fillText(lines[i],center[0],yy,width);
        else ctx.fillText(lines[i],center[0],yy);
      }
    }
    ctx.restore();
  }
}

/** Paint source lines in their intended layer, respecting [row, column]. */
export function drawPuzzleLines(ctx, lines, clip, layer='normal') {
  for(const line of lines||[]) {
    if(!line||typeof line!=='object')continue;
    const target=line.target||'';
    if(layer==='overlay'?target!=='overlay'
       :layer==='underlay'?target!=='underlay'
       :layer==='grid'?target!=='cell-grids'
       :target==='overlay'||target==='underlay'||target==='cell-grids')continue;
    const points=(line.wayPoints||line.points||[]).map(puzzlePoint).filter(Boolean);
    if(points.length<2||!visibleRect(clip,points))continue;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.strokeStyle=line.color||'#657a8d';
    ctx.lineWidth=Math.max(.5,Math.min(CELL_SIZE,(Number(line.thickness)||3)*CELL_SIZE/64));
    // A flat cap stops at the authored waypoint. The round default
    // extends by half the stroke width, which can enter the next cell.
    const cap=line['stroke-linecap'];
    const join=line['stroke-linejoin'];
    ctx.lineCap=['butt','round','square'].includes(cap)?cap:
      (line.rounded===false?'butt':'round');
    ctx.lineJoin=['bevel','round','miter'].includes(join)?join:
      (line.rounded===false?'miter':'round');
    const dash=line['stroke-dasharray'];
    if(dash&&typeof ctx.setLineDash==='function') {
      const values=String(dash).split(/[ ,]+/).map(Number).filter(n=>Number.isFinite(n)&&n>=0);
      if(values.length)ctx.setLineDash(values.map(n=>n*CELL_SIZE/64));
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * SudokuMaker adventure maps use metadata.grids for their embedded boards.
 * Their global "regions" array can be empty even when individual 6×6/9×9
 * boards have normal Sudoku boxes. Draw those boards separately from the
 * optional map-wide cell grid and the source-authored scene walls.
 *
 * Adjacent/overlapping boards contribute edges to the same map. Keep each
 * edge once, at the strongest applicable weight (outer > box > cell), rather
 * than painting duplicate lines through a shared area.
 */
export function drawEmbeddedSudokuGrids(ctx, sectors, clip) {
  const edges=new Map();
  const add=(x1,y1,x2,y2,weight)=>{
    const key=[x1,y1,x2,y2].join(',');
    const previous=edges.get(key);
    if(!previous || previous.weight<weight)
      edges.set(key,{x1,y1,x2,y2,weight});
  };
  for(const sector of sectors||[]) {
    if(!sector || !((sector.width===6&&sector.height===6) ||
                    (sector.width===9&&sector.height===9)))continue;
    const {left,top,width,height}=sector;
    if(!Number.isInteger(left)||!Number.isInteger(top)||left<0||top<0)continue;
    const rules=typeof sector.rules==='string'?sector.rules:'';
    // Narrative areas and side-puzzle markers are not automatically Sudoku.
    if(!/数独|sudoku/i.test(rules))continue;
    const x=left*CELL_SIZE,y=top*CELL_SIZE;
    if(x>clip.right||y>clip.bottom||
       x+width*CELL_SIZE<clip.left||y+height*CELL_SIZE<clip.top)continue;

    // Irregular/jigsaw boxes are defined by their authored shapes, not by a
    // guessed 3×3 partition. Still draw the board perimeter and fine cells.
    const irregular=/不规则|irregular|jigsaw/i.test(rules);
    // In this adventure 6×6 boards include both 3×2 and 2×3 houses,
    // plus a Quattroquadri board with four 3×3 houses.
    const dimensions=rules.match(/([23])\s*[×xX*]\s*([23])/);
    const boxWidth=irregular?0:width===9?3:dimensions?Number(dimensions[1]):3;
    const boxHeight=irregular?0:height===9?3:dimensions?Number(dimensions[2]):2;

    for(let r=0;r<=height;r++)for(let c=0;c<width;c++) {
      const weight=r===0||r===height?3:boxHeight&&r%boxHeight===0?2:1;
      add(left+c,top+r,left+c+1,top+r,weight);
    }
    for(let c=0;c<=width;c++)for(let r=0;r<height;r++) {
      const weight=c===0||c===width?3:boxWidth&&c%boxWidth===0?2:1;
      add(left+c,top+r,left+c,top+r+1,weight);
    }
  }
  if(!edges.size)return;
  const styles=[
    {weight:1,width:.65,color:'#bec7c9'},
    {weight:2,width:2.6,color:'#3d566b'},
    {weight:3,width:3.2,color:'#263c51'}
  ];
  ctx.save();
  for(const style of styles) {
    ctx.beginPath();
    let count=0;
    for(const edge of edges.values()) {
      if(edge.weight!==style.weight)continue;
      ctx.moveTo(edge.x1*CELL_SIZE,edge.y1*CELL_SIZE);
      ctx.lineTo(edge.x2*CELL_SIZE,edge.y2*CELL_SIZE);
      count++;
    }
    if(count) {
      ctx.strokeStyle=style.color;
      ctx.lineWidth=style.width;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Frame scene/sector rectangles independently of the fine cell-grid toggle.
 * Draw beneath the fog to avoid exposing the layout of unexplored areas.
 */
export function drawSectorBorders(ctx, sectors, clip) {
  const drawn=new Set();
  for(const sector of sectors||[]) {
    if(!sector)continue;
    const {left,top,width,height}=sector;
    if(![left,top,width,height].every(Number.isInteger) ||
       left<0||top<0||width<1||height<1||(width<3&&height<3))continue;
    const x=left*CELL_SIZE,y=top*CELL_SIZE,w=width*CELL_SIZE,h=height*CELL_SIZE;
    if(x>clip.right||y>clip.bottom||x+w<clip.left||y+h<clip.top)continue;
    const key=[left,top,width,height].join(',');
    if(drawn.has(key))continue;
    drawn.add(key);
    ctx.save();
    ctx.lineWidth=width>=3&&height>=3?3.2:2.2;
    ctx.strokeStyle='#354e62';
    ctx.strokeRect(x+ctx.lineWidth/2,y+ctx.lineWidth/2,
                   w-ctx.lineWidth,h-ctx.lineWidth);
    ctx.restore();
  }
}

export function drawFog(ctx, puzzle, progress, clip) {
  if (!Array.isArray(progress?.visible)) return;
  const n=puzzle.cols,sz=CELL_SIZE;
  const r0=Math.max(0,Math.floor(clip.top/sz)),r1=Math.min(puzzle.rows,Math.ceil(clip.bottom/sz));
  const c0=Math.max(0,Math.floor(clip.left/sz)),c1=Math.min(n,Math.ceil(clip.right/sz));
  ctx.save();ctx.fillStyle='#233444';
  for(let r=r0;r<r1;r++)for(let c=c0;c<c1;c++){
    const id=r*n+c;
    if(progress.visible[id]===false) ctx.fillRect(c*sz,r*sz,sz+.25,sz+.25);
  }
  ctx.restore();
}

export function focusInitialFog(puzzle, progress, viewport) {
  if (!puzzle||!progress?.visible) return null;
  const seen=[];
  for(let i=0;i<progress.visible.length;i++)
    if(progress.visible[i]) seen.push([i%puzzle.cols,Math.floor(i/puzzle.cols)]);
  if(!seen.length || seen.length===puzzle.cells.length)return null;
  // Choose a dense visible cluster, not the centroid of disconnected hints.
  let best=seen[0],score=-1;
  for(const p of seen) {
    let count=0;
    for(const q of seen) if(Math.abs(p[0]-q[0])<=4&&Math.abs(p[1]-q[1])<=4)count++;
    if(count>score){score=count;best=p;}
  }
  const scale=Math.min(1.65,Math.max(.7,Math.min(viewport.width,viewport.height)/(CELL_SIZE*10)));
  return {
    scale,
    x:viewport.width/2-(best[0]+.5)*CELL_SIZE*scale,
    y:viewport.height/2-(best[1]+.5)*CELL_SIZE*scale
  };
}
