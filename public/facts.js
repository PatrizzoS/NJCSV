import {monthLabel,yearEarlier,formatValue,changeWords,pctChange} from './format.js';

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
  indexed:obs.map(o=>({date:o.date,value:100*o.value/first.value}))
 };
}

// counties, census, censusState and models are accepted now; county and forecast facts arrive in Task 3.
export function buildFacts({programs}){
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
 return {asOf,program,headline};
}
