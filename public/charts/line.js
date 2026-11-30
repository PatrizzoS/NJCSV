import {setFact} from '../set-fact.js';
import {reducedMotion} from '../motion.js';

// Reusable line chart. Plots the values it is given with straight segments (no smoothing).
// series: [{id, label, values:[{date:'YYYY-MM', value}], color:'--token'|css colour, width, endFact?, endLabel?:false, dash?:'6 5'}]
// zero: false lets the y-axis start near the data (short zoomed views such as the forecast); default includes 0.
// band: {values:[{date, lower, upper}], color} shaded range drawn under the lines (e.g. a forecast error band)
// annotations: entries from annotations.js (dashed rule + linked label at the date)
// points: [{date, value, fact, position:'above'|'below'}] extra labelled points; text via setFact
// Returns {redraw(), highlight(id|null), play(), update(options)}.
//  play(): draw the lines in from the left (no-op under reduced motion).
//  prime(): show the blank starting state until play(). finish(): jump to the final state.
//  update({series, yLabel, yFormat, ariaLabel, points, band}): redraw with new data; lines whose id
//   matches a previous series morph into place over 500 ms (both polylines resampled along x).
const NS='http://www.w3.org/2000/svg';
const DURATION=1800;
const MORPH=500;
const SAMPLES=160;
const token=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const colour=c=>typeof c==='string'&&c.startsWith('--')?token(c):c;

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

// Resample a polyline (sorted by x) to n points evenly spaced in x, for morphing between lines of different lengths.
function resample(pts,n){
 const out=[],x0=pts[0][0],x1=pts.at(-1)[0];
 let j=0;
 for(let i=0;i<n;i++){
  const x=n===1?x0:x0+(x1-x0)*i/(n-1);
  while(j<pts.length-2&&pts[j+1][0]<x)j++;
  const [ax,ay]=pts[j],[bx,by]=pts[Math.min(j+1,pts.length-1)];
  const t=bx===ax?0:Math.max(0,Math.min(1,(x-ax)/(bx-ax)));
  out.push([x,ay+(by-ay)*t]);
 }
 return out;
}
const pathOf=pts=>'M'+pts.map(p=>p[0].toFixed(2)+','+p[1].toFixed(2)).join('L');

export function lineChart(container,{series,annotations=[],points=[],band=null,yFormat,yLabel='',baseline=0,zero=true,ariaLabel,animate=false,facts}){
 const d3=window.d3;
 const parse=d3.utcParse('%Y-%m');
 let fmt=yFormat||d3.format(',');
 let data,bandParsed;
 const setData=(s,b)=>{
  data=s.map(x=>({...x,parsed:x.values.map(v=>({date:parse(v.date),value:v.value}))}));
  band=b;
  bandParsed=b?b.values.map(v=>({date:parse(v.date),lower:v.lower,upper:v.upper})):[];
 };
 setData(series,band);
 let lastPts=new Map();
 let active=null;
 let pending=animate&&!reducedMotion();
 let waiting=false;
 let running=null;

 const fig=document.createElement('div');
 fig.className='line-chart';
 container.append(fig);

 let geometry=null;
 // Dimmed series fade with a d3 transition (instant under reduced motion or on redraw).
 function applyHighlight(svg,duration=0){
  for(const g of svg.querySelectorAll('[data-series]')){
   const dim=active!==null&&g.dataset.series!==active;
   g.classList.toggle('is-dim',dim);
   const sel=d3.select(g).interrupt('dim');
   // Inline opacity only while dimmed or fading, so the draw-in's .is-hidden class still applies.
   if(!duration||reducedMotion()){g.style.opacity=dim?'0.18':'';continue;}
   sel.transition('dim').duration(duration).style('opacity',dim?0.18:1).on('end',()=>{if(!dim)g.style.opacity='';});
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
  geometry={left:m.left,top:m.top};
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
   if(s.parsed.length&&!s.dash)lastPts.set(s.id,s.parsed.map(d=>[x(d.date),y(d.value)]));
   const p=el(g,'path',{d:line(s.parsed),fill:'none',stroke:colour(s.color),'stroke-width':s.width||2,'stroke-linejoin':'round','stroke-linecap':s.dash?'butt':'round','stroke-dasharray':s.dash});
   // Dashed lines keep their dash pattern: they appear whole when the front reaches them instead of being drawn on.
   if(s.dash){reveal.push({x:x(s.parsed[0].date),node:g});return null;}
   const pts=s.parsed.map(d=>[x(d.date),y(d.value)]);
   const cum=[0];
   for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
   return {id:s.id,p,pts,cum};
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

  if(!pending&&!waiting)return;
  for(const r of reveal)r.node.classList.add('is-hidden');
  for(const {p,cum} of paths){const L=cum.at(-1)+2;p.classList.add('is-drawing');p.style.strokeDasharray=`${L} ${L}`;p.style.strokeDashoffset=L;}
  // Primed: stay at the blank starting state until play().
  if(waiting)return;
  pending=false;
  const finish=()=>{
   for(const {p} of paths){p.classList.remove('is-drawing');p.style.strokeDasharray='';p.style.strokeDashoffset='';}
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
  highlight(id){active=id||null;const svg=fig.querySelector('svg');if(svg)applyHighlight(svg,MORPH);},
  // prime(): show the blank starting state now, so a later play() does not flash the finished chart first.
  prime(){if(reducedMotion())return;waiting=true;draw();},
  // finish(): final state now, whether waiting or mid draw-in (used before printing).
  finish(){waiting=false;pending=false;draw();},
  play(){const was=waiting;waiting=false;if(reducedMotion()){if(was)draw();return;}pending=true;draw();},
  update(next){
   const before=new Map(lastPts),prevGeo=geometry;
   if('yFormat' in next)fmt=next.yFormat||d3.format(',');
   if('yLabel' in next)yLabel=next.yLabel;
   if('ariaLabel' in next)ariaLabel=next.ariaLabel;
   if('points' in next)points=next.points;
   lastPts=new Map();
   pending=false;waiting=false;
   setData(next.series??series,'band' in next?next.band:band);
   series=next.series??series;
   draw();
   if(reducedMotion())return;
   const svg=fig.querySelector('svg');
   for(const g of svg.querySelectorAll('.lines [data-series]')){
    const old=before.get(g.dataset.series),now=lastPts.get(g.dataset.series),path=g.querySelector('path');
    if(!old||!now||!path||!prevGeo)continue;
    // Old points were in the previous plot's frame; shift them into this one.
    const dx=prevGeo.left-geometry.left,dy=prevGeo.top-geometry.top;
    const a=resample(old.map(([px,py])=>[px+dx,py+dy]),SAMPLES),b=resample(now,SAMPLES);
    const final=path.getAttribute('d');
    d3.select(path).transition('morph').duration(MORPH).ease(d3.easeCubicInOut)
     .attrTween('d',()=>t=>pathOf(a.map((p,i)=>[p[0]+(b[i][0]-p[0])*t,p[1]+(b[i][1]-p[1])*t])))
     .on('end interrupt',()=>path.setAttribute('d',final));
   }
  }
 };
}
