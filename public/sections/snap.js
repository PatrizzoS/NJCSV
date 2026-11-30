import {setFact} from '../set-fact.js';
import {onFirstVisible} from '../motion.js';
import {factText} from '../facts.js';
import {lineChart} from '../charts/line.js';
import {numbersTable,sourceCell} from '../numbers.js';
import {ANNOTATIONS} from '../annotations.js';

let chart=null;

const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

export function render(root,facts,data){
 const {programs:{programs,sources}}=data;
 const obs=programs.find(p=>p.id==='snap').observations;
 const f=facts.program('snap');
 setFact(root.querySelector('h2'),facts,'headline.snap');
 setFact(make('p','dek',root),facts,'dek.snap');

 const annotations=ANNOTATIONS.filter(a=>a.programs.includes('snap'));
 const box=make('div','chart',root);
 chart=lineChart(box,{
  series:[{id:'snap',label:'SNAP households',values:obs.map(o=>({date:o.date,value:o.value})),color:'--blue',width:2.5,endFact:`obs.snap.${f.latest.date}`}],
  points:[
   {date:f.peak.date,value:f.peak.value,fact:'program.snap.peak',position:'above'},
   {date:f.recentLow.date,value:f.recentLow.value,fact:'program.snap.recentLow',position:'below'}
  ],
  annotations,
  yLabel:'households',
  ariaLabel:`Line chart of SNAP households by month. ${factText(facts,'headline.snap')}`,
  facts
 });
 const drawn=chart;
 drawn.prime();
 onFirstVisible(box,()=>drawn.play());

 numbersTable(root,{
  caption:'SNAP households by month, as published by the NJ Division of Family Development',
  columns:['Month','Households','Source'],
  rows:obs.map(o=>[{fact:`month.${o.date}`},{fact:`obs.snap.${o.date}`},sourceCell(sources,o)]),
  notes:annotations,
  facts
 });
}

export function redraw(){chart&&chart.redraw();}
