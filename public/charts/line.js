import {setFact} from '../set-fact.js';

// Reusable line chart. Plots the values it is given with straight segments (no smoothing).
// series: [{id, label, values:[{date:'YYYY-MM', value}], color:'--token'|css colour, width, endFact?, endLabel?:false, dash?:'6 5'}]
// zero: false lets the y-axis start near the data (short zoomed views such as the forecast); default includes 0.
// band: {values:[{date, lower, upper}], color} shaded range drawn under the lines (e.g. a forecast error band)
// annotations: entries from annotations.js (dashed rule + linked label at the date)
// points: [{date, value, fact, position:'above'|'below'}] extra labelled points; text via setFact
// Returns {redraw(), highlight(id|null)}.
const NS='http://www.w3.org/2000/svg';
const DURATION=1800;
const token=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const colour=c=>typeof c==='string'&&c.startsWith('--')?token(c):c;
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(parent,name,attrs={}){
 const n=document.createElementNS(NS,name);
 for(const [k,v] of Object.entries(attrs))if(v!==undefined&&v!==null)n.setAttribute(k,v);
 parent.append(n);
 return n;
}

// Length along a straight-segment polyline up to a given x, for x-synchronised drawing.
function lengthAt(pts,cum,x){
 if(x<=pts[0][0])return 0;
 for(let i=1;i<pts.length;i++){
  if(x<=pts[i][0]){
   const [x0,y0]=pts[i-1],[x1,y1]=pts[i];
   const f=x1===x0?1:(x-x0)/(x1-x0);
   return cum[i-1]+f*Math.hypot(x1-x0,y1-y0);
  }
 }
 return cum.at(-1);
}

// Annotations whose date lies inside the plotted series' date range; others are skipped, never drawn off-plot.
export function annotationsInRange(annotations,series){
 const dates=series.flatMap(s=>s.values.map(v=>v.date)).sort();
 if(!dates.length)return [];
 const lo=dates[0],hi=dates.at(-1);
 return annotations.filter(a=>a.date>=lo&&a.date<=hi);
}

export function lineChart(container,{series,annotations=[],points=[],band=null,yFormat,yLabel='',baseline=0,zero=true,ariaLabel,animate=false,facts}){
 const d3=window.d3;
 const parse=d3.utcParse('%Y-%m');
 const fmt=yFormat||d3.format(',');
 const data=series.map(s=>({...s,parsed:s.values.map(v=>({date:parse(v.date),value:v.value}))}));
 const bandParsed=band?band.values.map(v=>({date:parse(v.date),lower:v.lower,upper:v.upper})):[];
 let active=null;
 let pending=animate&&!reducedMotion();
 let running=null;

 const fig=document.createElement('div');
 fig.className='line-chart';
 container.append(fig);

 function applyHighlight(svg){
  for(const g of svg.querySelectorAll('[data-series]')){
   const dim=active!==null&&g.dataset.series!==active;
   g.classList.toggle('is-dim',dim);
  }
 }

 function draw(){
  if(running){window.d3.select(running).interrupt('draw');running=null;}
  fig.replaceChildren();
  const W=Math.max(280,fig.clientWidth||container.clientWidth||800);
  const narrow=W<600;
  const H=narrow?Math.max(280,Math.round(W*0.9)):Math.min(460,Math.round(W*0.42));
  const ink=token('--ink'),muted=token('--muted'),hair=token('--hairline'),paper=token('--paper');
  const ROW=36;
  const m={top:annotationsInRange(annotations,series).length?ROW*2+(yLabel?30:16):(yLabel?36:24),right:16,bottom:32,left:0};

  const svg=el(fig,'svg',{width:W,height:H,viewBox:`0 0 ${W} ${H}`,role:'group','aria-label':ariaLabel,class:'line-chart-svg'});
  const root=el(svg,'g');

  // End labels first so the right margin fits the longest one.
  const ends=el(root,'g',{class:'end-labels'});
  const endNodes=data.filter(s=>s.endLabel!==false).map(s=>{
   const g=el(ends,'g',{'data-series':s.id,class:'series-end'});
   const t=el(g,'text',{fill:ink,'font-size':narrow?13:14,'font-weight':600});
   if(s.endFact)setFact(t,facts,s.endFact);else t.textContent=s.label;
   return {s,g,t};
  });
  m.right=Math.ceil(Math.max(0,...endNodes.map(n=>n.t.getComputedTextLength())))+16;

  const all=[...data.flatMap(s=>s.parsed),...bandParsed.flatMap(b=>[{date:b.date,value:b.lower},{date:b.date,value:b.upper}])];
  const lo=d3.min(all,d=>d.value);
  const y=d3.scaleLinear().domain([zero?Math.min(0,baseline,lo):lo,d3.max(all,d=>d.value)]).nice(narrow?4:5);
  const ticks=y.ticks(narrow?4:5);

  // Recessive grid; tick labels sit in the left margin, sized to the widest one.
  const grid=el(root,'g',{class:'grid','aria-hidden':'true'});
  root.insertBefore(grid,ends);
  const tickLabels=ticks.map(t=>{const lab=el(grid,'text',{x:-8,fill:muted,'font-size':13,'text-anchor':'end'});lab.textContent=fmt(t);return lab;});
  m.left=Math.ceil(Math.max(0,...tickLabels.map(l=>l.getComputedTextLength())))+8;
  const iw=W-m.left-m.right,ih=H-m.top-m.bottom;
  root.setAttribute('transform',`translate(${m.left},${m.top})`);
  y.range([ih,0]);
  const x=d3.scaleUtc().domain(d3.extent(all,d=>d.date)).range([0,iw]);
  ticks.forEach((t,i)=>{
   el(grid,'line',{x1:0,x2:iw,y1:y(t),y2:y(t),stroke:t===baseline?ink:hair,'stroke-width':1,'shape-rendering':'crispEdges'});
   tickLabels[i].setAttribute('y',y(t)+4);
  });
  if(yLabel){const u=el(grid,'text',{x:-m.left,y:y(ticks.at(-1))-14,fill:muted,'font-size':13});u.textContent=yLabel;}
  const xt=el(grid,'g');
  const spanYears=(x.domain()[1]-x.domain()[0])/(365.25*864e5);
  const years=x.ticks(d3.utcYear.every(spanYears<6?1:narrow?4:2));
  for(const d of years){
   el(xt,'line',{x1:x(d),x2:x(d),y1:ih,y2:ih+5,stroke:muted});
   const lab=el(xt,'text',{x:x(d),y:ih+22,fill:muted,'font-size':13,'text-anchor':'middle'});
   lab.textContent=d3.utcFormat('%Y')(d);
  }

  // Annotations: dashed rule at the date, label in the top margin linking to its source.
  const reveal=[];
  const ann=el(root,'g',{class:'annotations'});
  root.insertBefore(ann,ends);
  // Labels alternate between two rows; each rule starts below the lowest label it would cross.
  const placedAnn=annotationsInRange(annotations,series).map((a,i)=>{
   const ax=x(parse(a.date));
   const ly=-m.top+14+(i%2)*ROW;
   const g=el(ann,'g',{class:'ann'});
   const cut=a.label.indexOf(': ');
   const rule=el(g,'line',{x1:ax,x2:ax,y2:ih,stroke:muted,'stroke-dasharray':'4 4','stroke-width':1,'aria-hidden':'true'});
   const link=el(g,'a',{href:a.source.url,target:'_blank',rel:'noopener',class:'ann-label'});
   el(link,'title').textContent=a.source.text;
   const [head,rest]=cut>0?[a.label.slice(0,cut),a.label.slice(cut+2)]:[a.label,''];
   const t=el(link,'text',{y:ly,fill:ink,'font-size':13});
   const t1=el(t,'tspan',{x:0,'font-weight':600});t1.textContent=head;
   if(rest){const t2=el(t,'tspan',{x:0,dy:16,fill:muted});t2.textContent=rest;}
   const w=Math.max(...[...t.querySelectorAll('tspan')].map(s=>s.getComputedTextLength()));
   const tx=ax+6+w<=iw?ax+6:Math.max(-m.left,ax-6-w);
   for(const s of t.querySelectorAll('tspan'))s.setAttribute('x',tx);
   reveal.push({x:ax,node:g});
   return {ax,rule,left:tx,right:tx+w,bottom:ly+(rest?16:0)};
  });
  for(const p of placedAnn){
   const crossed=placedAnn.filter(q=>q===p||(p.ax>=q.left-4&&p.ax<=q.right+4));
   p.rule.setAttribute('y1',Math.max(...crossed.map(q=>q.bottom))+8);
  }

  // Band under the lines, straight segments between the given bounds.
  if(bandParsed.length){
   const area=d3.area().x(d=>x(d.date)).y0(d=>y(d.lower)).y1(d=>y(d.upper)).curve(d3.curveLinear);
   const bg=el(root,'g',{class:'band','aria-hidden':'true'});
   root.insertBefore(bg,ends);
   el(bg,'path',{d:area(bandParsed),fill:colour(band.color||'--blue'),'fill-opacity':0.18,stroke:'none'});
   reveal.push({x:x(bandParsed[0].date),node:bg});
  }

  // Lines.
  const lines=el(root,'g',{class:'lines','aria-hidden':'true'});
  root.insertBefore(lines,ends);
  const line=d3.line().x(d=>x(d.date)).y(d=>y(d.value)).curve(d3.curveLinear);
  const paths=data.map(s=>{
   const g=el(lines,'g',{'data-series':s.id,class:'series'});
   const p=el(g,'path',{d:line(s.parsed),fill:'none',stroke:colour(s.color),'stroke-width':s.width||2,'stroke-linejoin':'round','stroke-linecap':s.dash?'butt':'round','stroke-dasharray':s.dash});
   // Dashed lines keep their dash pattern: they appear whole when the front reaches them instead of being drawn on.
   if(s.dash){reveal.push({x:x(s.parsed[0].date),node:g});return null;}
   const pts=s.parsed.map(d=>[x(d.date),y(d.value)]);
   const cum=[0];
   for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
   return {p,pts,cum};
  }).filter(Boolean);

  // End labels at the last point, nudged apart vertically if they collide.
  const placed=endNodes.map(n=>{const last=n.s.parsed.at(-1);return {...n,x:x(last.date),y:y(last.value)};}).sort((a,b)=>a.y-b.y);
  for(let i=1;i<placed.length;i++)if(placed[i].y-placed[i-1].y<18)placed[i].y=placed[i-1].y+18;
  for(const n of placed){
   n.t.setAttribute('x',n.x+8);n.t.setAttribute('y',n.y+5);
   reveal.push({x:n.x,node:n.g});
  }

  // Labelled points (peak, low): text through setFact, with a paper halo over rules and lines.
  const pg=el(root,'g',{class:'points'});
  for(const pt of points){
   const px=x(parse(pt.date)),py=y(pt.value);
   const g=el(pg,'g',{class:'point'});
   el(g,'circle',{cx:px,cy:py,r:4.5,fill:paper,stroke:ink,'stroke-width':2,'aria-hidden':'true'});
   const below=pt.position==='below';
   const t=el(g,'text',{x:px,y:below?py+22:py-12,fill:ink,'font-size':13,'font-weight':600,'text-anchor':'middle',stroke:paper,'stroke-width':4,'paint-order':'stroke','stroke-linejoin':'round'});
   setFact(t,facts,pt.fact);
   const w=t.getComputedTextLength();
   if(px-w/2<0){t.setAttribute('text-anchor','start');t.setAttribute('x',Math.max(0,px-8));}
   else if(px+w/2>iw+m.right){t.setAttribute('text-anchor','end');t.setAttribute('x',px+8);}
   reveal.push({x:px,node:g});
  }

  applyHighlight(svg);

  if(!pending)return;
  pending=false;
  for(const r of reveal)r.node.classList.add('is-hidden');
  for(const {p,cum} of paths){const L=cum.at(-1)+2;p.style.strokeDasharray=`${L} ${L}`;p.style.strokeDashoffset=L;}
  const finish=()=>{
   for(const {p} of paths){p.style.strokeDasharray='';p.style.strokeDashoffset='';}
   for(const r of reveal)r.node.classList.remove('is-hidden');
   running=null;
  };
  running=svg;
  d3.select(svg).transition('draw').duration(DURATION).ease(d3.easeCubicInOut)
   .tween('draw',()=>k=>{
    const front=k*iw;
    for(const {p,pts,cum} of paths){const L=cum.at(-1)+2;p.style.strokeDashoffset=L-lengthAt(pts,cum,front);}
    for(const r of reveal)if(r.x<=front+0.5)r.node.classList.remove('is-hidden');
   })
   .on('end',finish)
   .on('interrupt',finish);
 }

 draw();
 return {
  redraw(){pending=false;draw();},
  highlight(id){active=id||null;const svg=fig.querySelector('svg');if(svg)applyHighlight(svg);}
 };
}
