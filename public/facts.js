import {monthLabel,monthShort,yearEarlier,formatValue,formatChange,changeWords,pctChange} from './format.js';

// Chapter 1 index: each series' first observation equals INDEX_BASE.
export const INDEX_BASE=100;
export const FORECAST_BAND_LABEL='Shaded: range from past forecast errors (10th–90th percentile, widened where needed to include the forecast)';
const COUNTY_NOUNS={snap:'households',tanf:'families',ga:'cases',tanfEA:'families',gaEA:'cases',childSupport:'cases with orders'};
const PER100=new Set(['snap','tanf','ga']);
const unknown=what=>{throw new Error(`Unknown ${what}`);};

const NOUNS={snap:'households',tanf:'families',ga:'cases',tanfEA:'families',gaEA:'cases',childSupport:'dollars'};
const CASH=['tanf','ga','tanfEA','gaEA'];
const RECENT_FROM='2015-01';
const point=o=>({date:o.date,value:o.value});

const extreme=(obs,better)=>obs.reduce((best,o)=>best===null||better(o.value,best.value)?o:best,null);

function programFacts(p){
 const obs=p.observations;
 const first=point(obs[0]),latest=point(obs.at(-1));
 const priorObs=obs.find(o=>o.date===yearEarlier(latest.date));
 const prior=priorObs?point(priorObs):null;
 // strict comparison keeps the earliest date on ties
 const peak=point(extreme(obs,(a,b)=>a>b));
 const recentLow=point(extreme(obs.filter(o=>o.date>=RECENT_FROM),(a,b)=>a<b));
 return {
  id:p.id,name:p.name,unit:p.unit,noun:NOUNS[p.id],frequency:p.frequency,
  first,latest,prior,peak,recentLow,
  yoyPct:prior?pctChange(latest.value,prior.value):null,
  fromPeakPct:pctChange(latest.value,peak.value),
  fromFirstPct:pctChange(latest.value,first.value),
  indexed:obs.map(o=>({date:o.date,value:INDEX_BASE*o.value/first.value}))
 };
}

export function buildFacts({programs,counties,census,censusState,models}){
 const byId=new Map(programs.programs.map(p=>[p.id,programFacts(p)]));
 const program=id=>{
  const f=byId.get(id);
  if(!f)throw new Error(`Unknown program: ${id}`);
  return f;
 };
 // asOf is the latest date across monthly programs; quarterly Child Support lags and must not set it
 const asOf=programs.programs.filter(p=>p.frequency==='monthly').map(p=>p.observations.at(-1).date).sort().at(-1);

 const snap=program('snap'),tanf=program('tanf');
 const tanfAtPeak=tanf.latest.value===tanf.peak.value;
 const snapAtPeak=snap.latest.value===snap.peak.value;
 const cashPcts=CASH.map(id=>program(id).fromPeakPct);
 const below=cashPcts.filter(x=>x<0).length;
 const k=Math.floor(Math.min(...cashPcts.map(Math.abs))/10)*10;

 const headline={
  bigPicture:`SNAP is ${changeWords(snap.fromFirstPct)} since ${monthLabel(snap.first.date)}. `+(tanfAtPeak
   ?'WFNJ/TANF is at its highest on record.'
   :`WFNJ/TANF is ${changeWords(tanf.fromPeakPct)} from its ${monthLabel(tanf.peak.date)} peak.`),
  snap:snapAtPeak
   ?`SNAP households are at their highest on record: ${formatValue(snap.latest.value,snap.unit)} in ${monthLabel(snap.latest.date)}.`
   :`SNAP households peaked at ${formatValue(snap.peak.value,snap.unit)} in ${monthLabel(snap.peak.date)}. In ${monthLabel(snap.latest.date)} there were ${formatValue(snap.latest.value,snap.unit)}, ${Math.round(Math.abs(snap.fromPeakPct))}% fewer.`,
  cash:below===CASH.length
   ?`Every cash and emergency program is at least ${k}% below its peak.`
   :`${below} of 4 cash and emergency programs are below their peaks.`
 };

 const countyProgram=id=>counties.programs.find(p=>p.id===id)||unknown(`county program: ${id}`);
 const snapshot=(id,date)=>countyProgram(id).snapshots.find(s=>s.date===date);
 const countyDates=id=>{
  const dates=new Set(countyProgram(id).snapshots.map(s=>s.date));
  return [...dates].filter(d=>dates.has(yearEarlier(d))).sort();
 };
 const householdsOf=name=>name===null?censusState.households:census.counties.find(c=>c.county===name)?.households;
 const per100=(id,value,name)=>{
  const h=householdsOf(name);
  return PER100.has(id)&&typeof value==='number'&&h>0?100*value/h:null;
 };
 const county=(id,date)=>{
  const cur=snapshot(id,date)||unknown(`county snapshot: ${id} ${date}`);
  const priorDate=yearEarlier(date);
  const prev=snapshot(id,priorDate)||unknown(`county snapshot: ${id} ${priorDate}`);
  const rows=cur.values.map(({county:name,value})=>{
   const pv=prev.values.find(v=>v.county===name);
   const prior=pv&&typeof pv.value==='number'?pv.value:null;
   const hasValue=typeof value==='number';
   return {county:name,value:hasValue?value:null,prior,
    changePct:hasValue&&prior>0?pctChange(value,prior):null,
    per100:per100(id,hasValue?value:null,name)};
  });
  const moved=rows.filter(r=>r.changePct!==null);
  const falls=moved.filter(r=>r.changePct<0),rises=moved.filter(r=>r.changePct>0);
  const pick=(list,better)=>list.reduce((b,r)=>b===null||better(r.changePct,b.changePct)?r:b,null);
  return {date,priorDate,unitNoun:COUNTY_NOUNS[id],rows,
   down:falls.length,up:rises.length,compared:moved.length,
   largestFall:pick(falls,(a,b)=>a<b),largestRise:pick(rises,(a,b)=>a>b),
   total:{value:cur.total,prior:prev.total,changePct:typeof cur.total==='number'&&typeof prev.total==='number'?pctChange(cur.total,prev.total):null,per100:per100(id,cur.total,null)}};
 };
 // Colour scale for the county map: the largest absolute change over every county and snapshot, rounded up to a multiple of 5.
 const countyScaleMax=id=>{
  let m=0;
  for(const d of countyDates(id))for(const r of county(id,d).rows)if(r.changePct!==null)m=Math.max(m,Math.abs(r.changePct));
  return Math.max(5,Math.ceil(m/5)*5);
 };
 const countyNote=counties.zeroValueNote;
 const model=id=>models.models[id]||unknown(`forecast program: ${id}`);
 const forecast=id=>{
  const m=model(id),b=m.backtest;
  const mae={};
  for(const h of [1,3,6])mae[h]=b.metrics.find(x=>x.horizon===h).mae;
  return {latest:program(id).latest,points:m.forecast.map(({date,value,lower,upper})=>({date,value,lower,upper})),mae,
   overallMae:b.mae,baselineMae:b.baselineMae,improvementPct:b.improvementPct,
   originCount:b.originCount,firstOrigin:b.firstOrigin,lastOrigin:b.lastOrigin};
 };
 headline.counties=(id,date)=>{
  const c=county(id,date);
  const first=`${c.down} of ${c.compared} counties had fewer ${c.unitNoun} than a year earlier, and ${c.up} had more.`;
  if(c.down>0)return `${first} The largest drop was in ${c.largestFall.county} (${formatChange(c.largestFall.changePct)}).`;
  if(c.up>0)return `${first} The largest rise was in ${c.largestRise.county} (${formatChange(c.largestRise.changePct)}).`;
  return first;
 };
 headline.forecast=id=>{
  const f=forecast(id),last=f.points.at(-1),p=program(id);
  return `The model projects ${formatValue(last.value,p.unit)} ${p.noun} in ${monthLabel(last.date)}, ${changeWords(pctChange(last.value,f.latest.value))} from ${monthLabel(f.latest.date)}.`;
 };
 const observation=(id,date)=>programs.programs.find(p=>p.id===id)?.observations.find(o=>o.date===date)?.value??null;
 const firstOfBoth=[snap.first.date,tanf.first.date].sort()[0];
 const dek={
  bigPicture:`Monthly SNAP and WFNJ/TANF counts from the NJ Division of Family Development, ${monthLabel(firstOfBoth)} to ${monthLabel(asOf)}. Each line is indexed to ${INDEX_BASE} at its first month.`,
  bigPictureTable:`SNAP households and WFNJ/TANF families by month, ${monthLabel(firstOfBoth)} to ${monthLabel(asOf)}, with each line’s index (its first month = ${INDEX_BASE}).`,
  snap:`In ${monthLabel(snap.latest.date)}, ${formatValue(snap.latest.value,snap.unit)} households received SNAP`+(snap.yoyPct===null
   ?'. There is no usable count from a year earlier to compare.'
   :`, ${changeWords(snap.yoyPct)} from ${formatValue(snap.prior.value,snap.unit)} in ${monthLabel(snap.prior.date)}.`)
 };
 // Sources chapter: quality notes as published, methods summary, report library grouped by year.
 const quality={programs:programs.qualityNotes,counties:counties.qualityNotes};
 const countyName=id=>countyProgram(id).name;
 const countyUnit=id=>countyProgram(id).unit;
 const reportDates=programs.sources.map(x=>x.reportDate).sort();
 const ms=Object.values(models.models);
 const same=k=>ms.every(m=>m[k]===ms[0][k]);
 const m0=ms[0];
 const methods={
  origin:`Counts come from the NJ Division of Family Development’s Current Program Statistics reports: ${programs.sources.length} reports dated ${monthLabel(reportDates[0])} to ${monthLabel(reportDates.at(-1))}, retrieved ${dayLabel(programs.retrievedAt)}. Statewide series start in ${monthLabel(programs.coverageStart)}. Every table links each value, or for county tables the whole snapshot, to the report page and table it was read from.`,
  models:(same('trainingWindow')&&same('trainingStart')&&same('trainingEnd')
   ?`The forecast is a ridge autoregression fitted to each monthly program’s last ${m0.trainingWindow} months (${monthLabel(m0.trainingStart)} to ${monthLabel(m0.trainingEnd)}).`
   :'The forecast is a ridge autoregression fitted to each monthly program’s recent months.')
   +(ms.every(m=>m.backtest.originCount===m0.backtest.originCount)
   ?` It was tested by refitting from ${m0.backtest.originCount} earlier starting points;`
   :' It was tested by refitting from earlier starting points;')
   +' its error band and typical misses come from those tests. It is a statistical estimate, not a statement of what must happen.',
  forecastHow:'The model learns from each program’s recent monthly counts, the count a year earlier and the time of year, then projects the coming months. To test it, it was rerun from earlier starting points and its forecasts were compared with the counts published later. The shaded band comes from those past misses, not from a formula.',
  limits:`Counts are administrative units (households, families or cases), not unique people. County figures are ${counties.frequency.charAt(0).toLowerCase()+counties.frequency.slice(1)} Child Support amounts are nominal dollars, not adjusted for inflation. This is an independent visualization, not an official State of New Jersey website.`
 };
 const reportYears=[...new Set(reportDates.map(d=>d.slice(0,4)))].sort().reverse()
  .map(year=>({year,reports:programs.sources.filter(x=>x.reportDate.startsWith(year)).sort((a,b)=>b.reportDate.localeCompare(a.reportDate))}));
 const report=id=>programs.sources.find(x=>x.id===id)||unknown(`report: ${id}`);
 return {asOf,program,headline,dek,observation,countyDates,county,countyScaleMax,countyNote,forecast,quality,countyName,countyUnit,methods,reportYears,report};
}

const num=v=>typeof v==='number'?formatValue(v):'n/a';
// Model miss against the same-month-last-year guess: a negative improvement means the guess did better.
const improvementWords=pct=>{const r=Math.round(pct);return r>0?`${r}% smaller`:r<0?`${-r}% larger; the simple guess did better`:'about the same';};
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
function dayLabel(iso){const [y,m,d]=iso.split('-').map(Number);return `${MONTHS[m-1]} ${d}, ${y}`;}
const index=(list,k)=>/^(0|[1-9][0-9]*)$/.test(k)&&Number(k)<list.length?list[Number(k)]:null;

export function factText(facts,id){
 const bad=()=>{throw new Error(`Unknown fact id: ${id}`);};
 const p=id.split('.');
 const [a,b]=p;
 if(id==='asOf')return monthLabel(facts.asOf);
 if(a==='headline'){
  if(p.length===2&&['bigPicture','snap','cash'].includes(b))return facts.headline[b];
  if(b==='counties'&&p.length===4)return facts.headline.counties(p[2],p[3]);
  if(b==='forecast'&&p.length===3)return facts.headline.forecast(p[2]);
  return bad();
 }
 if(a==='month'&&p.length===2&&/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(b))return monthShort(b);
 if(a==='dek'&&p.length===2&&Object.hasOwn(facts.dek,b))return facts.dek[b];
 if(a==='index'&&p.length===3){
  const f=facts.program(b);
  const v=facts.observation(b,p[2]);
  return v===null?'n/a':(INDEX_BASE*v/f.first.value).toFixed(1);
 }
 if(a==='obs'&&p.length===3){
  const f=facts.program(b);
  const v=facts.observation(b,p[2]);
  return v===null?'n/a':formatValue(v,f.unit);
 }
 if(a==='program'&&p.length===3){
  const f=facts.program(b);
  switch(p[2]){
   case 'latest':return formatValue(f.latest.value,f.unit);
   case 'latestDate':return monthShort(f.latest.date);
   case 'first':return formatValue(f.first.value,f.unit);
   case 'firstDate':return monthShort(f.first.date);
   case 'yoy':return `${formatChange(f.yoyPct)} from a year earlier`;
   case 'peak':return `Peak: ${formatValue(f.peak.value,f.unit)} in ${monthShort(f.peak.date)}`;
   case 'recentLow':return `Low since ${RECENT_FROM.slice(0,4)}: ${formatValue(f.recentLow.value,f.unit)} in ${monthShort(f.recentLow.date)}`;
   case 'unitLabel':return f.unit==='Nominal USD'?'nominal dollars':f.unit.toLowerCase();
  }
  return bad();
 }
 if(a==='county'&&p.length===2&&b==='note')return facts.countyNote;
 if(a==='county'&&p.length===3&&p[2]==='unit')return facts.countyUnit(b);
 if(a==='quality'&&p.length===3&&b==='programs'){
  const q=index(facts.quality.programs,p[2]);
  if(!q)return bad();
  return typeof q[1]==='number'?`${q[0]}, p. ${q[1]}: ${monthShort(q[2])} — ${q[3]}.`:`${q[0]}: ${q[1]}.`;
 }
 if(a==='quality'&&p.length===3&&b==='counties'){
  const q=index(facts.quality.counties,p[2]);
  if(!q)return bad();
  return `${q.source}: ${facts.countyName(q.program)}, ${monthShort(q.date)} — county values sum to ${formatValue(q.countySum)}; the statewide total is ${formatValue(q.statewide)}.`;
 }
 if(a==='methods'&&p.length===2&&Object.hasOwn(facts.methods,b))return facts.methods[b];
 if(a==='reportYear'&&p.length===2){const g=facts.reportYears.find(x=>x.year===b);return g?g.year:bad();}
 if(a==='report'&&p.length>=2){const r=facts.report(p.slice(1).join('.'));return `${r.id} (${monthLabel(r.reportDate)})`;}
 if(a==='county'&&p.length===3&&p[2]==='scaleMax')return `±${facts.countyScaleMax(b)}%`;
 if(a==='county'&&p.length>=5){
  const c=facts.county(b,p[2]);
  const name=p.slice(3,-1).join('.'),field=p.at(-1);
  const r=name==='total'?c.total:c.rows.find(x=>x.county===name);
  if(!r)return bad();
  if(field==='value')return num(r.value);
  if(field==='per100')return typeof r.per100==='number'?r.per100.toFixed(1):'n/a';
  if(field==='change')return formatChange(r.changePct);
  return bad();
 }
 if(id==='forecast.bandLabel')return FORECAST_BAND_LABEL;
 if(a==='forecast'&&p.length===3&&p[2]==='backtest'){
  const f=facts.forecast(b);
  return `Tested from ${f.originCount} starting points, ${monthShort(f.firstOrigin)}–${monthShort(f.lastOrigin)}: average miss ${formatValue(f.overallMae)}, against ${formatValue(f.baselineMae)} for a same-month-last-year guess (${improvementWords(f.improvementPct)}).`;
 }
 if(a==='forecast'&&p.length===4){
  const f=facts.forecast(b);
  if(p[2]==='mae'){
   if(!Object.hasOwn(f.mae,p[3]))return bad();
   return `average miss ${formatValue(f.mae[p[3]])}`;
  }
  const pt=f.points.find(x=>x.date===p[2]);
  if(pt&&['value','lower','upper'].includes(p[3]))return formatValue(pt[p[3]]);
  return bad();
 }
 return bad();
}
