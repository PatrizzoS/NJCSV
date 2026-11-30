import {setFact} from '../set-fact.js';
import {factText} from '../facts.js';
import {monthShort} from '../format.js';

// Small-multiple rows with one synced crosshair. Each row plots its own observations on its own y scale;
// the x scale (months) is shared so the rule lines up across rows.
// programs: [{...facts.program(id), observations:[{date,value}]}]; facts: for setFact.
// Returns {redraw(), setMonth(date|null)}.
const NS='http://www.w3.org/2000/svg';
const H=64,PAD_Y=8;
const token=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Pure helpers (no DOM) for the month axis.
export const monthNumber=date=>{const [y,m]=date.split('-').map(Number);return y*12+(m-1);};
export function monthDomain(programs){
 return [...new Set(programs.flatMap(p=>p.observations.map(o=>o.date)))].sort();
}
// Nearest date in a sorted domain to a (possibly fractional) month number; ties go to the earlier month.
export function nearestMonth(domain,n){
 if(!domain.length)return null;
 let best=domain[0],bd=Math.abs(monthNumber(best)-n);
 for(const d of domain){const k=Math.abs(monthNumber(d)-n);if(k<bd){best=d;bd=k;}}
 return best;
}
// Next month for a key press. current may be null (nothing selected): Left starts one month before the last.
export function stepMonth(domain,current,key){
 if(!domain.length)return null;
 const last=domain.length-1;
 if(key==='Home')return domain[0];
 if(key==='End')return domain[last];
 if(key!=='ArrowLeft'&&key!=='ArrowRight')return current;
 if(current===null)return key==='ArrowLeft'?domain[Math.max(0,last-1)]:domain[last];
 const i=domain.indexOf(current);
 return domain[Math.min(last,Math.max(0,i+(key==='ArrowLeft'?-1:1)))];
}

function el(parent,name,attrs={}){
 const n=document.createElementNS(NS,name);
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
 parent.append(n);
 return n;
}
const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

export function rowsChart(container,{programs,facts,ariaLabel}){
 const d3=window.d3;
 const parse=d3.utcParse('%Y-%m');
 const domain=monthDomain(programs);
 let month=null;

 const group=make('div','rows-chart',container);
 group.tabIndex=0;
 group.setAttribute('role','group');
 group.setAttribute('aria-label',ariaLabel||'Programs by month. Use the left and right arrow keys to move between months.');
 const live=make('p','rows-live',container);
 live.setAttribute('aria-live','polite');

 const rows=programs.map(p=>{
  const row=make('div','rows-row',group);
  const head=make('div','rows-head',row);
  make('span','rows-name',head).textContent=p.name;
  setFact(make('span','rows-unit',head),facts,`program.${p.id}.unitLabel`);
  const holder=make('div','rows-plot',row);
  const out=make('div','rows-out',row);
  const value=make('span','rows-value',out);
  const meta=make('span','rows-meta',out);
  const when=make('span','rows-when',meta);
  const yoy=make('span','rows-yoy',meta);
  setFact(yoy,facts,`program.${p.id}.yoy`);
  return {p,holder,value,when,yoy,svg:null,rule:null,dot:null,x:null,y:null,by:new Map(p.observations.map(o=>[o.date,o.value]))};
 });

 function paintReadouts(){
  for(const r of rows){
   if(month===null){
    setFact(r.value,facts,`program.${r.p.id}.latest`);
    setFact(r.when,facts,`program.${r.p.id}.latestDate`);
    r.yoy.hidden=false;
   }else{
    setFact(r.value,facts,`obs.${r.p.id}.${month}`);
    r.when.textContent=monthShort(month);
    delete r.when.dataset.fact;
    r.yoy.hidden=true;
   }
  }
  live.textContent=month===null
   ?'Showing the latest value for each program.'
   :`${monthShort(month)}. ${rows.map(r=>`${r.p.name}: ${factText(facts,`obs.${r.p.id}.${month}`)}`).join('. ')}.`;
 }

 function paintRules(){
  for(const r of rows){
   if(!r.svg)continue;
   const show=month!==null;
   r.rule.style.display=show?'':'none';
   const v=show?r.by.get(month):undefined;
   r.dot.style.display=show&&v!==undefined?'':'none';
   if(show){
    const px=r.x(parse(month));
    r.rule.setAttribute('x1',px);r.rule.setAttribute('x2',px);
    if(v!==undefined){r.dot.setAttribute('cx',px);r.dot.setAttribute('cy',r.y(v));}
   }
  }
 }

 function setMonth(m){
  const next=m!==null&&domain.includes(m)?m:null;
  if(next===month)return;
  month=next;
  paintReadouts();
  paintRules();
 }

 // Redraws the plots only; the selected month, readouts and listeners are kept.
 function draw(){
  const ink=token('--ink'),hair=token('--hairline'),paper=token('--paper'),blue=token('--blue');
  const all=domain.map(parse);
  for(const r of rows){
   r.holder.replaceChildren();
   const W=Math.max(120,r.holder.clientWidth);
   const svg=el(r.holder,'svg',{width:W,height:H,viewBox:`0 0 ${W} ${H}`,'aria-hidden':'true',class:'rows-svg'});
   const x=d3.scaleUtc().domain([all[0],all.at(-1)]).range([4,W-4]);
   const vals=r.p.observations;
   const y=d3.scaleLinear().domain([0,d3.max(vals,o=>o.value)]).range([H-PAD_Y,PAD_Y]);
   el(svg,'line',{x1:0,x2:W,y1:H-PAD_Y,y2:H-PAD_Y,stroke:hair,'shape-rendering':'crispEdges'});
   const line=d3.line().x(o=>x(parse(o.date))).y(o=>y(o.value)).curve(d3.curveLinear);
   el(svg,'path',{d:line(vals),fill:'none',stroke:blue,'stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'});
   const last=vals.at(-1);
   el(svg,'circle',{cx:x(parse(last.date)),cy:y(last.value),r:3,fill:blue});
   r.rule=el(svg,'line',{y1:0,y2:H,stroke:ink,'stroke-width':1.5,'shape-rendering':'crispEdges'});
   r.dot=el(svg,'circle',{r:4.5,fill:paper,stroke:ink,'stroke-width':2});
   r.svg=svg;r.x=x;r.y=y;
  }
  paintRules();
 }

 const monthAt=(r,e)=>{
  const box=r.svg.getBoundingClientRect();
  const px=(e.clientX-box.left)*(box.width?r.svg.width.baseVal.value/box.width:1);
  const d=r.x.invert(px);
  return nearestMonth(domain,d.getUTCFullYear()*12+d.getUTCMonth()+(d.getUTCDate()-1)/30);
 };
 for(const r of rows){
  r.holder.addEventListener('pointermove',e=>{if(r.svg)setMonth(monthAt(r,e));});
  r.holder.addEventListener('pointerdown',e=>{if(r.svg)setMonth(monthAt(r,e));});
 }
 group.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setMonth(null);});
 group.addEventListener('keydown',e=>{
  if(e.key==='Escape'){setMonth(null);return;}
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  setMonth(stepMonth(domain,month,e.key));
 });

 paintReadouts();
 draw();
 return {redraw:draw,setMonth};
}
