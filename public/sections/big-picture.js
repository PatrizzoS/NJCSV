import {setFact} from '../set-fact.js';
import {onFirstVisible} from '../motion.js';
import {factText,INDEX_BASE} from '../facts.js';
import {lineChart} from '../charts/line.js';
import {numbersTable,sourceCell} from '../numbers.js';
import {ANNOTATIONS} from '../annotations.js';

const STRIP=['snap','tanf','ga','tanfEA','gaEA','childSupport'];
const LINES=[{id:'snap',label:'SNAP',color:'--blue',width:2.5},{id:'tanf',label:'WFNJ/TANF',color:'--ink',width:2}];
const TOGGLE=[{id:null,label:'Both'},{id:'snap',label:'SNAP'},{id:'tanf',label:'WFNJ/TANF'}];
let chart=null;

const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

// Direction colour follows the change as displayed: a value that rounds to 0.0% is muted.
function direction(pct){
 if(typeof pct!=='number'||!Number.isFinite(pct)||Number(Math.abs(pct).toFixed(1))===0)return 'flat';
 return pct<0?'down':'up';
}

function figureStrip(root,facts){
 const ul=make('ul','figure-strip',root);
 for(const id of STRIP){
  const p=facts.program(id);
  const li=make('li','',ul);
  make('span','fs-name',li).textContent=p.name;
  setFact(make('span','value',li),facts,`program.${id}.latest`);
  const meta=make('span','fs-meta',li);
  setFact(make('span','',meta),facts,`program.${id}.unitLabel`);
  meta.append(', ');
  setFact(make('span','',meta),facts,`program.${id}.latestDate`);
  setFact(make('span',`fs-yoy ${direction(p.yoyPct)}`,li),facts,`program.${id}.yoy`);
 }
}

function toggle(root){
 const group=make('div','toggle',root);
 group.setAttribute('role','group');
 group.setAttribute('aria-label','Highlight a line');
 const buttons=TOGGLE.map(t=>{
  const b=make('button','pill',group);
  b.type='button';b.textContent=t.label;
  b.setAttribute('aria-pressed',String(t.id===null));
  b.addEventListener('click',()=>{
   for(const [i,o] of buttons.entries())o.setAttribute('aria-pressed',String(TOGGLE[i].id===t.id));
   chart&&chart.highlight(t.id);
  });
  return b;
 });
}

export function render(root,facts,data){
 const {programs:{programs,sources}}=data;
 setFact(root.querySelector('h1,h2'),facts,'headline.bigPicture');
 setFact(make('p','dek',root),facts,'dek.bigPicture');
 toggle(root);

 const ids=LINES.map(l=>l.id);
 const annotations=ANNOTATIONS.filter(a=>a.programs.some(p=>ids.includes(p)));
 const box=make('div','chart',root);
 chart=lineChart(box,{
  series:LINES.map(l=>({...l,values:facts.program(l.id).indexed})),
  annotations,
  baseline:INDEX_BASE,
  yFormat:d=>String(d),
  ariaLabel:`Line chart of SNAP and WFNJ/TANF. ${factText(facts,'dek.bigPicture')} ${factText(facts,'headline.bigPicture')}`,
  facts
 });
 const drawn=chart;
 drawn.prime();
 onFirstVisible(box,()=>drawn.play());

 figureStrip(root,facts);

 const snap=programs.find(p=>p.id==='snap'),tanf=programs.find(p=>p.id==='tanf');
 const tanfBy=new Map(tanf.observations.map(o=>[o.date,o]));
 const dates=[...new Set([...snap.observations,...tanf.observations].map(o=>o.date))].sort();
 const snapBy=new Map(snap.observations.map(o=>[o.date,o]));
 const src=o=>o?sourceCell(sources,o):'';
 numbersTable(root,{
  caption:{fact:'dek.bigPictureTable'},
  columns:['Month','SNAP households','SNAP index','SNAP source','WFNJ/TANF families','WFNJ/TANF index','WFNJ/TANF source'],
  rows:dates.map(d=>[{fact:`month.${d}`},{fact:`obs.snap.${d}`},{fact:`index.snap.${d}`},src(snapBy.get(d)),{fact:`obs.tanf.${d}`},{fact:`index.tanf.${d}`},src(tanfBy.get(d))]),
  notes:annotations,
  facts
 });
}

export function redraw(){chart&&chart.redraw();}
