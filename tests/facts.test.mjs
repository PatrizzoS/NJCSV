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
