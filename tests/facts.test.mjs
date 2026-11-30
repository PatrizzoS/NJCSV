import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildFacts} from '../public/facts.js';
import {formatChange,pctChange,yearEarlier} from '../public/format.js';
const read=name=>readFile(new URL(`../public/data/${name}.json`,import.meta.url)).then(JSON.parse);
const [programs,counties,census,censusState,models]=await Promise.all(['programs','counties','census','census-state','models'].map(read));
const files={programs,counties,census,censusState,models};
const facts=buildFacts(files);
const IDS=programs.programs.map(p=>p.id);

test('pinned values from the June 2026 data',()=>{
 assert.equal(facts.asOf,'2026-06');
 assert.deepEqual(facts.program('snap').peak,{date:'2021-12',value:468377});
 assert.deepEqual(facts.program('tanf').peak,{date:'2011-12',value:41428});
 assert.deepEqual(facts.program('snap').recentLow,{date:'2020-03',value:335017});
 assert.equal(formatChange(facts.program('childSupport').yoyPct),'\u22120.2%');
});

test('program shape, nouns and prior',()=>{
 const nouns={snap:'households',tanf:'families',ga:'cases',tanfEA:'families',gaEA:'cases',childSupport:'dollars'};
 for(const id of IDS){
  const f=facts.program(id);
  assert.equal(f.noun,nouns[id]);
  assert.equal(f.id,id);
  assert.equal(f.prior.date,yearEarlier(f.latest.date),id);
 }
 assert.equal(facts.program('childSupport').frequency,'quarterly');
 assert.equal(facts.program('childSupport').latest.date,'2026-06');
});

test('exact headline strings',()=>{
 assert.equal(facts.headline.bigPicture,'SNAP is up 74% since December 2008. WFNJ/TANF is down 79% from its December 2011 peak.');
 assert.equal(facts.headline.snap,'SNAP households peaked at 468,377 in December 2021. In June 2026 there were 402,893, 14% fewer.');
 assert.equal(facts.headline.cash,'Every cash and emergency program is at least 60% below its peak.');
});

test('indexed starts at 100',()=>{
 for(const id of IDS){
  const f=facts.program(id);
  assert.equal(f.indexed[0].value,100,id);
  assert.equal(f.indexed.length,programs.programs.find(p=>p.id===id).observations.length);
 }
});

test('facts recompute after truncation',()=>{
 const cut=structuredClone(programs);
 for(const p of cut.programs)if(p.frequency==='monthly')p.observations=p.observations.slice(0,-12);
 const t=buildFacts({...files,programs:cut});
 assert.equal(t.asOf,'2025-06');
 const snap=cut.programs.find(p=>p.id==='snap').observations;
 const latest=snap.at(-1);
 assert.equal(latest.date,'2025-06');
 assert.ok(t.headline.snap.includes(latest.value.toLocaleString('en-US')));
 assert.ok(t.headline.snap.includes('June 2025'));
 for(const p of cut.programs){
  const obs=p.observations,now=obs.at(-1);
  const before=obs.find(o=>o.date===yearEarlier(now.date));
  const expected=before?pctChange(now.value,before.value):null;
  assert.equal(t.program(p.id).yoyPct,expected,p.id);
 }
});

test('headline variants: latest at peak, mixed cash',()=>{
 const up=structuredClone(programs);
 const snap=up.programs.find(p=>p.id==='snap').observations;
 snap.at(-1).value=999999;
 const tanf=up.programs.find(p=>p.id==='tanf').observations;
 tanf.at(-1).value=999999;
 const ga=up.programs.find(p=>p.id==='ga').observations;
 ga.at(-1).value=999999;
 const f=buildFacts({...files,programs:up});
 assert.equal(f.headline.snap,'SNAP households are at their highest on record: 999,999 in June 2026.');
 assert.match(f.headline.bigPicture,/WFNJ\/TANF is at its highest on record\.$/);
 assert.equal(f.headline.cash,'2 of 4 cash and emergency programs are below their peaks.');
});

test('peak ties go to the earliest date; zero prior gives null yoy',()=>{
 const d=structuredClone(programs);
 const obs=d.programs.find(p=>p.id==='ga').observations;
 const max=Math.max(...obs.map(o=>o.value));
 obs.at(-1).value=max; // tie with the existing peak
 obs.find(o=>o.date===yearEarlier(obs.at(-1).date)).value=0;
 const f=buildFacts({...files,programs:d}).program('ga');
 assert.notEqual(f.peak.date,obs.at(-1).date);
 assert.equal(f.yoyPct,null);
});

// ---- Task 3: county, forecast and factText ----
import {factText,FORECAST_BAND_LABEL} from '../public/facts.js';
import {formatValue,monthShort,monthLabel,changeWords} from '../public/format.js';
const cprog=id=>counties.programs.find(p=>p.id===id);
const csnap=(id,date)=>cprog(id).snapshots.find(s=>s.date===date);
const hh=name=>name==='total'?censusState.households:census.counties.find(c=>c.county===name).households;

test('county aggregates',()=>{
 const s=facts.county('snap','2026-06');
 assert.equal(s.down,21);assert.equal(s.up,0);assert.equal(s.compared,21);
 assert.equal(s.largestFall.county,'Essex');
 assert.equal(formatChange(s.largestFall.changePct),'−11.7%');
 assert.equal(s.unitNoun,'households');
 assert.equal(facts.headline.counties('snap','2026-06'),'21 of 21 counties had fewer households than a year earlier, and 0 had more. The largest drop was in Essex (−11.7%).');
 const g=facts.county('ga','2026-06');
 assert.equal(g.down,13);assert.equal(g.up,8);
 assert.equal(facts.county('childSupport','2026-06').unitNoun,'cases with orders');
});

test('county values and per100 computed from raw JSON',()=>{
 const snap=csnap('snap','2026-06'),prev=csnap('snap','2025-06');
 const c=facts.county('snap','2026-06');
 assert.equal(c.priorDate,'2025-06');
 for(const r of c.rows){
  const v=snap.values.find(x=>x.county===r.county).value,p=prev.values.find(x=>x.county===r.county).value;
  assert.equal(r.value,v);assert.equal(r.prior,p);
  assert.equal(r.changePct,p>0?100*(v-p)/p:null);
  assert.equal(r.per100,100*v/hh(r.county));
  assert.equal(factText(facts,`county.snap.2026-06.${r.county}.value`),v.toLocaleString('en-US'));
  assert.equal(factText(facts,`county.snap.2026-06.${r.county}.per100`),(100*v/hh(r.county)).toFixed(1));
 }
 assert.equal(c.total.value,snap.total);
 assert.equal(c.total.per100,100*snap.total/censusState.households);
 assert.equal(factText(facts,'county.snap.2026-06.total.value'),snap.total.toLocaleString('en-US'));
 assert.equal(factText(facts,'county.snap.2026-06.total.per100'),(100*snap.total/censusState.households).toFixed(1));
 assert.equal(factText(facts,'county.snap.2026-06.total.change'),formatChange(pctChange(snap.total,prev.total)));
 assert.equal(factText(facts,'county.snap.2026-06.Cape May.value'),snap.values.find(x=>x.county==='Cape May').value.toLocaleString('en-US'));
 assert.equal(facts.county('tanfEA','2026-06').rows[0].per100,null);
 assert.equal(factText(facts,'county.tanfEA.2026-06.Atlantic.per100'),'n/a');
 const cs=facts.county('childSupport','2026-06').rows[0];
 assert.equal(factText(facts,`county.childSupport.2026-06.${cs.county}.value`),cs.value.toLocaleString('en-US'));
 assert.ok(!factText(facts,`county.childSupport.2026-06.${cs.county}.value`).includes('$'));
});

test('county null value gives n/a',()=>{
 const d=structuredClone(counties);
 const s=d.programs.find(p=>p.id==='snap').snapshots.find(x=>x.date==='2026-06');
 s.values[0].value=null;
 const f=buildFacts({...files,counties:d});
 assert.equal(f.county('snap','2026-06').rows[0].changePct,null);
 assert.equal(factText(f,`county.snap.2026-06.${s.values[0].county}.value`),'n/a');
 assert.equal(factText(f,`county.snap.2026-06.${s.values[0].county}.per100`),'n/a');
});

test('county zero prior is n/a',()=>{
 const r=facts.county('ga','2022-12').rows.find(x=>x.county==='Atlantic');
 assert.equal(r.changePct,null);
 assert.equal(factText(facts,'county.ga.2022-12.Atlantic.change'),'n/a');
});

test('countyDates',()=>{
 const d=facts.countyDates('snap');
 assert.equal(d[0],'2011-03');assert.equal(d.at(-1),'2026-06');
 const all=cprog('snap').snapshots.map(s=>s.date);
 assert.deepEqual(d,all.filter(x=>all.includes(yearEarlier(x))));
});

test('headline.counties with no movement is one sentence',()=>{
 const d=structuredClone(counties);
 const p=d.programs.find(x=>x.id==='snap');
 const a=p.snapshots.find(x=>x.date==='2026-06'),b=p.snapshots.find(x=>x.date==='2025-06');
 a.values=b.values.map(v=>({...v}));
 const f=buildFacts({...files,counties:d});
 assert.equal(f.headline.counties('snap','2026-06'),'0 of 21 counties had fewer households than a year earlier, and 0 had more.');
});

test('forecast facts',()=>{
 const f=facts.forecast('snap'),m=models.models.snap;
 assert.deepEqual(f.points.at(-1),{date:'2026-12',value:397955,lower:387031,upper:409772});
 assert.deepEqual(f.mae,{1:3577,3:5159,6:7967});
 assert.deepEqual(f.points,m.forecast);
 assert.equal(f.overallMae,m.backtest.mae);assert.equal(f.baselineMae,m.backtest.baselineMae);
 assert.equal(f.improvementPct,m.backtest.improvementPct);assert.equal(f.originCount,m.backtest.originCount);
 assert.equal(f.firstOrigin,m.backtest.firstOrigin);assert.equal(f.lastOrigin,m.backtest.lastOrigin);
 assert.equal(facts.headline.forecast('snap'),'The model projects 397,955 households in December 2026, down 1% from June 2026.');
 assert.equal(FORECAST_BAND_LABEL,'Shaded: range from past forecast errors (10th–90th percentile, widened where needed to include the forecast)');
 for(const k of ['value','lower','upper'])assert.equal(factText(facts,`forecast.snap.2026-12.${k}`),m.forecast.at(-1)[k].toLocaleString('en-US'));
 assert.equal(factText(facts,'forecast.snap.mae.3'),'average miss 5,159');
 for(const id of ['snap','tanf','ga','tanfEA','gaEA'])for(const h of [1,3,6])
  assert.equal(factText(facts,`forecast.${id}.mae.${h}`),`average miss ${models.models[id].backtest.metrics.find(m=>m.horizon===h).mae.toLocaleString('en-US')}`);
 assert.equal(factText(facts,'headline.forecast.snap'),facts.headline.forecast('snap'));
});

test('factText ids',()=>{
 assert.equal(factText(facts,'program.snap.yoy'),'−7.5% from a year earlier');
 assert.equal(factText(facts,'asOf'),monthLabel(facts.asOf));
 for(const k of ['bigPicture','snap','cash'])assert.equal(factText(facts,`headline.${k}`),facts.headline[k]);
 assert.equal(factText(facts,'headline.counties.snap.2026-06'),facts.headline.counties('snap','2026-06'));
 for(const p of programs.programs){
  const o=p.observations,l=o.at(-1),pk=o.reduce((b,x)=>x.value>b.value?x:b);
  assert.equal(factText(facts,`program.${p.id}.latest`),formatValue(l.value,p.unit));
  assert.equal(factText(facts,`program.${p.id}.latestDate`),monthShort(l.date));
  assert.equal(factText(facts,`program.${p.id}.peak`),`Peak: ${formatValue(pk.value,p.unit)} in ${monthShort(pk.date)}`);
  assert.equal(factText(facts,`program.${p.id}.first`),formatValue(o[0].value,p.unit));
  assert.equal(factText(facts,`program.${p.id}.firstDate`),monthShort(o[0].date));
  assert.equal(factText(facts,`obs.${p.id}.${l.date}`),formatValue(l.value,p.unit));
  assert.equal(factText(facts,`obs.${p.id}.1900-01`),'n/a');
 }
 assert.throws(()=>factText(facts,'nope'));
 assert.throws(()=>factText(facts,'program.snap.bogus'));
});

test('yoy null reads n/a from a year earlier',()=>{
 const d=structuredClone(programs);
 const obs=d.programs.find(p=>p.id==='ga').observations;
 obs.find(o=>o.date===yearEarlier(obs.at(-1).date)).value=0;
 assert.equal(factText(buildFacts({...files,programs:d}),'program.ga.yoy'),'n/a from a year earlier');
});

test('truncation: peak, prior, latest and bigPicture recomputed independently',()=>{
 const cut=structuredClone(programs);
 for(const p of cut.programs)if(p.frequency==='monthly')p.observations=p.observations.slice(0,-12);
 const t=buildFacts({...files,programs:cut});
 for(const p of cut.programs){
  const o=p.observations,l=o.at(-1);
  let pk=o[0];for(const x of o)if(x.value>pk.value)pk=x;
  const f=t.program(p.id);
  assert.deepEqual(f.latest,{date:l.date,value:l.value},p.id);
  assert.deepEqual(f.peak,{date:pk.date,value:pk.value},p.id);
  const pr=o.find(x=>x.date===yearEarlier(l.date));
  assert.deepEqual(f.prior,pr?{date:pr.date,value:pr.value}:null,p.id);
 }
 const so=cut.programs.find(p=>p.id==='snap').observations,to=cut.programs.find(p=>p.id==='tanf').observations;
 const tpk=to.reduce((b,x)=>x.value>b.value?x:b);
 const tail=to.at(-1).value===tpk.value?'WFNJ/TANF is at its highest on record.':`WFNJ/TANF is ${changeWords(100*(to.at(-1).value-tpk.value)/tpk.value)} from its ${monthLabel(tpk.date)} peak.`;
 assert.equal(t.headline.bigPicture,`SNAP is ${changeWords(100*(so.at(-1).value-so[0].value)/so[0].value)} since ${monthLabel(so[0].date)}. ${tail}`);
});

// ---- Task 5: deks, unit labels, index, point labels and hardening ----
test('dek.bigPicture is built from asOf and the first dates',()=>{
 const s=programs.programs.find(p=>p.id==='snap').observations,t=programs.programs.find(p=>p.id==='tanf').observations;
 const first=[s[0].date,t[0].date].sort()[0];
 const asOf=programs.programs.filter(p=>p.frequency==='monthly').map(p=>p.observations.at(-1).date).sort().at(-1);
 assert.equal(factText(facts,'dek.bigPicture'),`Monthly SNAP and WFNJ/TANF counts from the NJ Division of Family Development, ${monthLabel(first)} to ${monthLabel(asOf)}. Each line is indexed to 100 at its first month.`);
 assert.equal(factText(facts,'dek.bigPicture'),'Monthly SNAP and WFNJ/TANF counts from the NJ Division of Family Development, December 2008 to June 2026. Each line is indexed to 100 at its first month.');
 const cut=structuredClone(programs);
 for(const p of cut.programs)if(p.frequency==='monthly')p.observations=p.observations.slice(0,-12);
 assert.match(factText(buildFacts({...files,programs:cut}),'dek.bigPicture'),/December 2008 to June 2025\./);
});

test('dek.snap states the latest count and the change from a year earlier',()=>{
 const o=programs.programs.find(p=>p.id==='snap').observations,l=o.at(-1),pr=o.find(x=>x.date===yearEarlier(l.date));
 assert.equal(factText(facts,'dek.snap'),`In ${monthLabel(l.date)}, ${l.value.toLocaleString('en-US')} households received SNAP, ${changeWords(pctChange(l.value,pr.value))} from ${pr.value.toLocaleString('en-US')} in ${monthLabel(pr.date)}.`);
 const d=structuredClone(programs);
 const so=d.programs.find(p=>p.id==='snap').observations;
 so.find(x=>x.date===yearEarlier(so.at(-1).date)).value=0;
 assert.equal(factText(buildFacts({...files,programs:d}),'dek.snap'),`In ${monthLabel(l.date)}, ${l.value.toLocaleString('en-US')} households received SNAP. There is no usable count from a year earlier to compare.`);
});

test('unit labels; Child Support says nominal dollars',()=>{
 for(const p of programs.programs)assert.equal(factText(facts,`program.${p.id}.unitLabel`),p.unit==='Nominal USD'?'nominal dollars':p.unit.toLowerCase());
 assert.equal(factText(facts,'program.childSupport.unitLabel'),'nominal dollars');
 assert.equal(factText(facts,'program.snap.unitLabel'),'households');
});

test('index and recentLow ids computed from raw JSON',()=>{
 for(const id of ['snap','tanf']){
  const o=programs.programs.find(p=>p.id===id).observations;
  for(const x of [o[0],o[100],o.at(-1)])assert.equal(factText(facts,`index.${id}.${x.date}`),(100*x.value/o[0].value).toFixed(1));
  assert.equal(factText(facts,`index.${id}.1900-01`),'n/a');
  const recent=o.filter(x=>x.date>='2015-01');
  let lo=recent[0];for(const x of recent)if(x.value<lo.value)lo=x;
  assert.equal(factText(facts,`program.${id}.recentLow`),`Low since 2015: ${formatValue(lo.value)} in ${monthShort(lo.date)}`);
 }
 assert.equal(factText(facts,'index.snap.2008-12'),'100.0');
 assert.equal(factText(facts,'program.snap.recentLow'),'Low since 2015: 335,017 in Mar 2020');
});

test('forecast mae ignores inherited keys',()=>{
 assert.throws(()=>factText(facts,'forecast.snap.mae.toString'));
 assert.throws(()=>factText(facts,'forecast.snap.mae.constructor'));
 assert.throws(()=>factText(facts,'forecast.snap.mae.2'));
});

test('county total change is null when either total is not a number',()=>{
 for(const which of ['2026-06','2025-06']){
  const d=structuredClone(counties);
  d.programs.find(p=>p.id==='snap').snapshots.find(x=>x.date===which).total=null;
  const c=buildFacts({...files,counties:d}).county('snap','2026-06');
  assert.equal(c.total.changePct,null,which);
  assert.equal(factText(buildFacts({...files,counties:d}),'county.snap.2026-06.total.change'),'n/a');
 }
});

// ---- Task 5 fix: index table caption and index base come from facts ----
import {INDEX_BASE} from '../public/facts.js';
test('dek.bigPictureTable and INDEX_BASE',()=>{
 assert.equal(INDEX_BASE,100);
 for(const id of ['snap','tanf'])assert.equal(facts.program(id).indexed[0].value,INDEX_BASE);
 const s=programs.programs.find(p=>p.id==='snap').observations,t=programs.programs.find(p=>p.id==='tanf').observations;
 const first=[s[0].date,t[0].date].sort()[0];
 assert.equal(factText(facts,'dek.bigPictureTable'),`SNAP households and WFNJ/TANF families by month, ${monthLabel(first)} to ${monthLabel(facts.asOf)}, with each line’s index (its first month = ${INDEX_BASE}).`);
 assert.equal(factText(facts,'dek.bigPictureTable'),'SNAP households and WFNJ/TANF families by month, December 2008 to June 2026, with each line’s index (its first month = 100).');
 assert.throws(()=>factText(facts,'dek.toString'));
});

// ---- Task 6 fix: month label fact ----
test('month.<YYYY-MM> is monthShort; malformed ids throw',()=>{
 assert.equal(factText(facts,'month.2026-05'),'May 2026');
 assert.equal(factText(facts,'month.2026-05'),monthShort('2026-05'));
 assert.throws(()=>factText(facts,'month.2026-13'));
 assert.throws(()=>factText(facts,'month.foo'));
});

test('forecast backtest summary',()=>{
 assert.equal(factText(facts,'forecast.snap.backtest'),'Tested from 18 starting points, Jul 2024–Dec 2025: average miss 5,846, against 14,906 for a same-month-last-year guess (61% smaller).');
 for(const id of ['snap','tanf','ga','tanfEA','gaEA'])assert.doesNotMatch(factText(facts,`forecast.${id}.backtest`),/NaN|undefined|Infinity/);
 assert.equal(factText(facts,'forecast.bandLabel'),FORECAST_BAND_LABEL);
});

test('sources facts: quality notes, methods, report library',()=>{
 assert.equal(factText(facts,'quality.programs.0'),'cps_mar15.pdf: child missing.');
 assert.equal(factText(facts,'quality.programs.1'),'cps_dec20.pdf, p. 10: Dec 2019 — GA published total differs from components.');
 assert.equal(factText(facts,'quality.counties.1'),'cps_dec21.pdf: General Assistance, Dec 2021 — county values sum to 12,758; the statewide total is 13,895.');
 assert.equal(facts.quality.programs.length,programs.qualityNotes.length);
 assert.equal(facts.quality.counties.length,counties.qualityNotes.length);
 assert.throws(()=>factText(facts,'quality.programs.99'));
 assert.throws(()=>factText(facts,'quality.programs.length'));
 assert.match(factText(facts,'methods.origin'),/^Counts come from the NJ Division of Family Development’s Current Program Statistics reports: 66 reports dated March 2010 to June 2026, retrieved October 3, 2026\./);
 assert.equal(factText(facts,'methods.models'),'The forecast is a ridge autoregression fitted to each monthly program’s last 84 months (July 2019 to June 2026). It was tested by refitting from 18 earlier starting points; its error band and typical misses come from those tests. It is a statistical estimate, not a statement of what must happen.');
 assert.match(factText(facts,'methods.limits'),/not unique people/);
 for(const id of ['methods.origin','methods.models','methods.limits'])assert.doesNotMatch(factText(facts,id),/NaN|undefined|Infinity/);
 assert.deepEqual(facts.reportYears.map(g=>g.year),[...new Set(programs.sources.map(s=>s.reportDate.slice(0,4)))].sort().reverse());
 assert.equal(facts.reportYears.reduce((n,g)=>n+g.reports.length,0),programs.sources.length);
 assert.equal(factText(facts,'report.CPS_June2026.pdf'),'CPS_June2026.pdf (June 2026)');
 assert.equal(factText(facts,'county.childSupport.unit'),'Cases with orders');
 assert.equal(factText(facts,'reportYear.2026'),'2026');
 assert.throws(()=>factText(facts,'reportYear.1999'));
 assert.equal(factText(facts,'county.snap.unit'),'Households');
});

test('methods.models drops figures when programs were trained differently',()=>{
 const m=structuredClone(models);m.models.ga.trainingWindow=60;
 const f=buildFacts({...files,models:m});
 assert.doesNotMatch(factText(f,'methods.models'),/84/);
});

test('backtest wording follows the sign of the improvement',()=>{
 for(const id of ['snap','tanf','ga','tanfEA','gaEA']){
  const t=factText(facts,`forecast.${id}.backtest`),imp=models.models[id].backtest.improvementPct;
  assert.doesNotMatch(t,/\((-|−)/,id);
  const r=Math.round(imp);
  const tail=r>0?`(${r}% smaller).`:r<0?`(${-r}% larger; the simple guess did better).`:'(about the same).';
  assert.ok(t.endsWith(tail),`${id}: ${t}`);
 }
 assert.match(factText(facts,'forecast.tanfEA.backtest'),/average miss 109, against 98 for a same-month-last-year guess \(11% larger; the simple guess did better\)\.$/);
});

test('forecast method paragraph is a fact',()=>{
 assert.match(factText(facts,'methods.forecastHow'),/^The model learns from each program’s recent monthly counts/);
});
