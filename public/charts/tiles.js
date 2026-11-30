import {setFact} from '../set-fact.js';
import {COUNTY_TILES} from '../county-layout.js';

// County tile map: 7 rows x 4 columns, coloured by change from a year earlier on a diverging scale.
// tileMap(container, {facts, programId, date}) -> {redraw(), set({programId, date}), el}

// Pure colour helpers (no DOM) so they can be tested in Node.
const hex=h=>{const n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255];};
const toHex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
export const mix=(a,b,t)=>{const x=hex(a),y=hex(b);return toHex(x.map((v,i)=>v+(y[i]-v)*t));};
export const luminance=h=>{
 const [r,g,b]=hex(h).map(v=>{const s=v/255;return s<=0.03928?s/12.92:((s+0.055)/1.055)**2.4;});
 return 0.2126*r+0.7152*g+0.0722*b;
};
export const contrast=(a,b)=>{
 const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);
 return (hi+0.05)/(lo+0.05);
};
export const MIN_CONTRAST=4.5;
// Fill and label colour for a change. palette: {mid, blue, orange, ink, paper} as #rrggbb.
// The label is whichever of ink and paper contrasts more; if neither reaches 4.5:1 the fill is pushed
// toward its saturated end until one does (only a thin band of mid-luminance fills is ever affected).
export function tileFill(changePct,max,palette){
 const end=changePct<0?palette.blue:palette.orange;
 let t=Math.min(1,Math.abs(changePct)/max);
 for(;;){
  const fill=mix(palette.mid,end,t);
  const text=contrast(fill,palette.ink)>=contrast(fill,palette.paper)?palette.ink:palette.paper;
  const ratio=contrast(fill,text);
  if(ratio>=MIN_CONTRAST||t>=1)return {fill,text,ratio};
  t=Math.min(1,t+0.01);
 }
}

const token=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const readPalette=()=>({mid:token('--hairline'),blue:token('--blue'),orange:token('--orange'),ink:token('--ink'),paper:token('--paper')});
const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

export function tileMap(container,{facts,programId,date}){
 let pid=programId,when=date;
 const wrap=make('div','tile-map',container);
 const grid=make('div','tile-grid',wrap);
 grid.setAttribute('role','group');
 grid.setAttribute('aria-label','Change from a year earlier, by county');
 const tiles=new Map();
 for(const {county,col,row} of COUNTY_TILES){
  const tile=make('div','tile',grid);
  tile.style.gridColumn=String(col+1);
  tile.style.gridRow=String(row+1);
  make('span','tile-name',tile).textContent=county;
  tiles.set(county,{tile,change:make('span','tile-change',tile)});
 }
 const legend=make('div','tile-legend',wrap);
 const barRow=make('div','legend-row',legend);
 make('span','legend-end',barRow).textContent='Decrease';
 const bar=make('span','legend-bar',barRow);
 make('span','legend-end',barRow).textContent='Increase';
 const naRow=make('div','legend-na',legend);
 make('span','legend-hatch',naRow);
 make('span','',naRow).textContent='No comparison available';
 const scaleLine=make('p','legend-scale',legend);
 scaleLine.append('Colour reaches full strength at ');
 const scaleFact=make('span','',scaleLine);
 scaleLine.append(' from a year earlier.');

 function redraw(){
  const palette=readPalette();
  const max=facts.countyScaleMax(pid);
  const c=facts.county(pid,when);
  for(const r of c.rows){
   const t=tiles.get(r.county);
   if(!t)continue;
   setFact(t.change,facts,`county.${pid}.${when}.${r.county}.change`);
   if(r.changePct===null){
    t.tile.classList.add('is-na');
    t.tile.style.background='';
    t.tile.style.color=palette.ink;
   }else{
    t.tile.classList.remove('is-na');
    const {fill,text}=tileFill(r.changePct,max,palette);
    t.tile.style.background=fill;
    t.tile.style.color=text;
   }
  }
  setFact(scaleFact,facts,`county.${pid}.scaleMax`);
  bar.style.background=`linear-gradient(to right,${palette.blue},${palette.mid},${palette.orange})`;
 }
 redraw();
 return {el:wrap,grid,redraw,set({programId:p=pid,date:d=when}={}){pid=p;when=d;redraw();}};
}
