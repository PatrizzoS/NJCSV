import {setFact} from '../set-fact.js';
import {factText} from '../facts.js';
import {lineChart} from '../charts/line.js';
import {numbersTable,sourceCell,snapshotSource} from '../numbers.js';

// Explore the data: any program over a chosen range, an optional labelled 12-month average,
// the observations table and CSV downloads; plus a county table for any snapshot.
const PROGRAMS=['snap','tanf','ga','tanfEA','gaEA','childSupport'];
const RANGES=[['all','Full history',null],['10','Last 10 years',10],['5','Last 5 years',5],['2','Last 2 years',2]];
const AVG_WINDOW=12;

const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};
const addMonths=(date,n)=>{const [y,m]=date.split('-').map(Number);const t=y*12+m-1+n;return `${Math.floor(t/12)}-${String(t%12+1).padStart(2,'0')}`;};
const csvCell=v=>{const s=v===null||v===undefined?'':String(v);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;};
export const toCsv=(header,rows)=>[header,...rows].map(r=>r.map(csvCell).join(',')).join('\n')+'\n';

// Mean of the trailing 12 observations; null until 12 exist.
export function trailingMean(obs,n=AVG_WINDOW){
 let sum=0;
 return obs.map((o,i)=>{
  sum+=o.value;
  if(i>=n)sum-=obs[i-n].value;
  return {date:o.date,value:i>=n-1?sum/n:null};
 });
}

function download(link,name,text){
 if(link.href)URL.revokeObjectURL(link.href);
 link.href=URL.createObjectURL(new Blob([text],{type:'text/csv'}));
 link.download=name;
}

let program=null,countyBlock=null;

function picker(parent,label,options,value){
 const l=make('label','county-pick',parent);
 l.append(`${label} `);
 const s=make('select','county-select',l);
 for(const [v,text] of options){const o=make('option','',s);o.value=v;if(typeof text==='string')o.textContent=text;else text(o);}
 s.value=value;
 return s;
}

function renderProgram(root,facts,data){
 const prev=program;
 const st={pid:prev?.pid||'snap',range:prev?.range||'all',avg:prev?.avg||false};
 const box=make('div','explore-block',root);
 make('h3','',box).textContent='Statewide programs';
 const controls=make('div','county-controls',box);
 const pick=picker(controls,'Program',PROGRAMS.map(id=>[id,facts.program(id).name]),st.pid);
 const range=picker(controls,'Range',RANGES.map(([v,t])=>[v,t]),st.range);
 const avgLabel=make('label','check',controls);
 const avg=make('input','',avgLabel);avg.type='checkbox';avg.checked=st.avg;
 avgLabel.append(' 12-month average');
 const dl=make('a','pill',controls);dl.textContent='Download CSV';
 const chartBox=make('div','chart',box);
 const tableBox=make('div','',box);
 program={...st,chart:null};

 function draw(){
  const {programs:{programs,sources}}=data;
  const p=programs.find(x=>x.id===program.pid);
  const f=facts.program(p.id);
  const monthly=p.frequency==='monthly';
  avg.disabled=!monthly;
  // Quarterly Child Support has no 12-month average: show the box unchecked, not checked-but-disabled.
  if(!monthly){avg.checked=false;program.avg=false;}
  avgLabel.classList.toggle('is-disabled',!monthly);
  const years=RANGES.find(r=>r[0]===program.range)[2];
  const from=years?addMonths(f.latest.date,-(12*years-1)):p.observations[0].date;
  const obs=p.observations.filter(o=>o.date>=from);
  const series=[{id:'program',label:p.name,values:obs.map(o=>({date:o.date,value:o.value})),color:'--blue',width:2.5,endFact:`obs.${p.id}.${f.latest.date}`}];
  if(monthly&&program.avg){
   const mean=trailingMean(p.observations).filter(o=>o.value!==null&&o.date>=from);
   if(mean.length)series.push({id:'avg',label:'12-month average',values:mean,color:'--orange',width:2});
  }
  const usd=f.unit==='Nominal USD';
  const opts={
   series,
   yLabel:factText(facts,`program.${p.id}.unitLabel`),
   yFormat:usd?v=>v===0?'$0':`$${window.d3.format('.3~s')(v).replace('G','B')}`:undefined,
   ariaLabel:`Line chart of ${p.name}, ${factText(facts,`month.${obs[0].date}`)} to ${factText(facts,`program.${p.id}.latestDate`)}${series.length>1?', with its 12-month average':''}.`,
   facts
  };
  // Program, range and average switches morph the lines over 500 ms.
  if(program.chart)program.chart.update(opts);else program.chart=lineChart(chartBox,opts);
  tableBox.replaceChildren();
  numbersTable(tableBox,{
   caption:`${p.name} by month, as published by the NJ Division of Family Development`,
   columns:['Month',p.unit==='Nominal USD'?'Nominal dollars':p.unit,'Source'],
   rows:obs.slice().reverse().map(o=>[{fact:`month.${o.date}`},{fact:`obs.${p.id}.${o.date}`},sourceCell(sources,o)]),
   facts,open:true
  });
  download(dl,`njcsv-${p.id}.csv`,toCsv(['date','value','unit','source','page','table'],p.observations.map(o=>[o.date,o.value,p.unit,o.source,o.page,o.table])));
 }
 draw();
 pick.addEventListener('change',()=>{program.pid=pick.value;draw();});
 range.addEventListener('change',()=>{program.range=range.value;draw();});
 avg.addEventListener('change',()=>{program.avg=avg.checked;draw();});
}

function renderCounties(root,facts,data){
 const prev=countyBlock;
 const box=make('div','explore-block',root);
 make('h3','',box).textContent='Counties';
 const controls=make('div','county-controls',box);
 let pid=prev?.pid||'snap';
 const pick=picker(controls,'Program',PROGRAMS.map(id=>[id,id==='childSupport'?`${facts.countyName(id)} (cases with orders)`:facts.countyName(id)]),pid);
 const snapLabel=make('label','county-pick',controls);
 snapLabel.append('Snapshot ');
 const snap=make('select','county-select',snapLabel);
 const dl=make('a','pill',controls);dl.textContent='Download CSV';
 const tableBox=make('div','',box);
 let date=prev?.date;
 countyBlock={pid,date};

 function fillDates(){
  const dates=facts.countyDates(pid);
  if(!dates.includes(date))date=dates.at(-1);
  snap.replaceChildren();
  for(const d of dates.slice().reverse()){const o=make('option','',snap);o.value=d;setFact(o,facts,`month.${d}`);}
  snap.value=date;
 }
 function draw(){
  countyBlock.pid=pid;countyBlock.date=date;
  const c=facts.county(pid,date);
  const names=['total',...c.rows.map(r=>r.county)];
  const id=(n,field)=>`county.${pid}.${date}.${n}.${field}`;
  tableBox.replaceChildren();
  const details=numbersTable(tableBox,{
   caption:facts.countyName(pid),
   columns:['County',factText(facts,`county.${pid}.unit`),'Change from a year earlier','Per 100 households'],
   rows:names.map(n=>[n==='total'?'New Jersey total':n,{fact:id(n,'value')},{fact:id(n,'change')},{fact:id(n,'per100')}]),
   facts,open:true
  });
  details.querySelector('tbody tr').classList.add('is-total');
  const cap=details.querySelector('caption');
  cap.replaceChildren();
  cap.append(`${facts.countyName(pid)}: `);
  setFact(make('span','',cap),facts,`county.${pid}.unit`);
  cap.append(' by county, ');
  setFact(make('span','',cap),facts,`month.${date}`);
  details.querySelector('.numbers-scroll').setAttribute('aria-label',cap.textContent);
  snapshotSource(details,data,pid,date);
  download(dl,`njcsv-counties-${pid}-${date}.csv`,toCsv(['county','value','change_from_year_earlier_pct','per_100_households'],
   [['New Jersey total',c.total.value,c.total.changePct,c.total.per100],...c.rows.map(r=>[r.county,r.value,r.changePct,r.per100])]
    .map(([n,v,ch,p])=>[n,v,typeof ch==='number'?ch.toFixed(1):'',typeof p==='number'?p.toFixed(1):''])));
 }
 fillDates();draw();
 pick.addEventListener('change',()=>{pid=pick.value;fillDates();draw();});
 snap.addEventListener('change',()=>{date=snap.value;draw();});
}

export function render(root,facts,data){
 root.querySelectorAll(':scope > :not(h2)').forEach(n=>n.remove());
 renderProgram(root,facts,data);
 renderCounties(root,facts,data);
}

export function redraw(){program&&program.chart&&program.chart.redraw();}
