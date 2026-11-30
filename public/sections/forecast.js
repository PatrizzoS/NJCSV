import {setFact} from '../set-fact.js';
import {onFirstVisible} from '../motion.js';
import {factText} from '../facts.js';
import {lineChart} from '../charts/line.js';
import {numbersTable} from '../numbers.js';

// Chapter 5: the model's six-month forecast with its own error band, for one monthly program at a time.
const PROGRAMS=['snap','tanf','ga','tanfEA','gaEA'];
const RECENT=18;
const HORIZONS=[1,3,6];

let state=null;

const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

function drawProgram(facts,data){
 const {pid,h2,chartBox,maeBox,howBox,tableBox}=state;
 const f=facts.forecast(pid),p=facts.program(pid);
 const obs=data.programs.programs.find(x=>x.id===pid).observations.slice(-RECENT);
 const last=obs.at(-1);
 setFact(h2,facts,`headline.forecast.${pid}`);

 // Observed months solid; the forecast line and band start at the last observation so they join it.
 const opts={
  series:[
   {id:'observed',label:p.name,values:obs.map(o=>({date:o.date,value:o.value})),color:'--ink',width:2.5,endLabel:false},
   {id:'forecast',label:p.name,values:[{date:last.date,value:last.value},...f.points.map(x=>({date:x.date,value:x.value}))],color:'--blue',width:2.5,dash:'6 5',endFact:`forecast.${pid}.${f.points.at(-1).date}.value`}
  ],
  band:{values:[{date:last.date,lower:last.value,upper:last.value},...f.points.map(x=>({date:x.date,lower:x.lower,upper:x.upper}))],color:'--blue'},
  points:[{date:last.date,value:last.value,fact:`obs.${pid}.${last.date}`,position:'above'}],
  yLabel:factText(facts,`program.${pid}.unitLabel`),
  zero:false,
  ariaLabel:`Line chart of ${p.name}: the last ${obs.length} observed months, then the forecast with its error band. ${factText(facts,`headline.forecast.${pid}`)}`,
  facts
 };
 // First draw waits for the chart to scroll into view; program switches morph the observed line.
 if(state.chart)state.chart.update(opts);
 else{const c=state.chart=lineChart(chartBox,opts);c.prime();onFirstVisible(chartBox,()=>c.play());}

 maeBox.replaceChildren();
 const table=make('table','mae-table',maeBox);
 const cap=make('caption','',table);cap.textContent='Typical miss in past tests';
 const head=table.createTHead().insertRow();
 for(const c of ['Months ahead','Typical miss']){const th=make('th','',head);th.scope='col';th.textContent=c;}
 const body=table.createTBody();
 for(const h of HORIZONS){
  const tr=body.insertRow();
  const th=make('th','',tr);th.scope='row';th.textContent=String(h);
  setFact(make('td','',tr),facts,`forecast.${pid}.mae.${h}`);
 }

 setFact(howBox,facts,`forecast.${pid}.backtest`);

 tableBox.replaceChildren();
 numbersTable(tableBox,{
  caption:`${p.name}: observed months and the forecast with its error band`,
  columns:['Month','Observed','Forecast','Low end of band','High end of band'],
  rows:[
   ...obs.map(o=>[{fact:`month.${o.date}`},{fact:`obs.${pid}.${o.date}`},'','','']),
   ...f.points.map(x=>[{fact:`month.${x.date}`},'',{fact:`forecast.${pid}.${x.date}.value`},{fact:`forecast.${pid}.${x.date}.lower`},{fact:`forecast.${pid}.${x.date}.upper`}])
  ],
  facts
 });
}

export function render(root,facts,data){
 const pid=state?.pid||'snap';
 root.querySelectorAll(':scope > :not(h2)').forEach(n=>n.remove());
 const h2=root.querySelector('h2');

 const controls=make('div','county-controls',root);
 const pick=make('label','county-pick',controls);
 pick.append('Program ');
 const select=make('select','county-select',pick);
 for(const id of PROGRAMS){const o=make('option','',select);o.value=id;o.textContent=facts.program(id).name;}
 select.value=pid;

 const chartBox=make('div','chart',root);
 const key=make('div','forecast-key',root);
 const solid=make('span','key-item',key);make('span','key-swatch key-solid',solid);solid.append('Observed');
 const dashed=make('span','key-item',key);make('span','key-swatch key-dash',dashed);dashed.append('Forecast');
 const shade=make('span','key-item',key);make('span','key-swatch key-band',shade);setFact(make('span','',shade),facts,'forecast.bandLabel');

 const maeBox=make('div','mae',root);
 const how=make('details','how',root);
 make('summary','',how).textContent='How the forecast works';
 make('p','',how).textContent='The model learns from each program’s recent monthly counts, the count a year earlier and the time of year, then projects the coming months. To test it, it was rerun from earlier starting points and its forecasts were compared with the counts published later. The shaded band comes from those past misses, not from a formula.';
 const howBox=make('p','',how);
 const tableBox=make('div','',root);

 state={pid,h2,chartBox,maeBox,howBox,tableBox,chart:null};
 drawProgram(facts,data);
 select.addEventListener('change',()=>{state.pid=select.value;drawProgram(facts,data);});
}

export function redraw(){state&&state.chart&&state.chart.redraw();}
