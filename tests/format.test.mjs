import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {monthLabel,monthShort,yearEarlier,formatValue,formatChange,changeWords,pctChange} from '../public/format.js';
import {ANNOTATIONS} from '../public/annotations.js';
import {COUNTY_TILES} from '../public/county-layout.js';
const read=name=>readFile(new URL(`../public/data/${name}.json`,import.meta.url)).then(JSON.parse);
const [counties,data]=await Promise.all(['counties','programs'].map(read));

test('month helpers',()=>{
 assert.equal(monthLabel('2026-06'),'June 2026');
 assert.equal(monthShort('2013-07'),'Jul 2013');
 assert.equal(yearEarlier('2026-06'),'2025-06');
});

test('formatValue',()=>{
 assert.equal(formatValue(402893,'Households'),'402,893');
 assert.equal(formatValue(266291043,'Nominal USD'),'$266.3M');
});

test('formatChange never shows NaN or Infinity',()=>{
 assert.equal(formatChange(-7.4556),'\u22127.5%');
 assert.equal(formatChange(6.284),'+6.3%');
 for(const v of [null,Infinity,NaN])assert.equal(formatChange(v),'n/a');
});

test('changeWords and pctChange',()=>{
 assert.equal(changeWords(74.4609),'up 74%');
 assert.equal(changeWords(-79.0914),'down 79%');
 assert.equal(changeWords(0.3),'unchanged');
 assert.equal(pctChange(5,0),null);
 assert.equal(pctChange(15,10),50);
});

test('county tiles match counties.json with unique positions',()=>{
 assert.equal(COUNTY_TILES.length,21);
 assert.deepEqual(COUNTY_TILES.map(t=>t.county).sort(),[...counties.counties].sort());
 assert.equal(new Set(COUNTY_TILES.map(t=>`${t.col},${t.row}`)).size,21);
});

test('annotations lie within SNAP range and reference real programs',()=>{
 const snap=data.programs.find(p=>p.id==='snap').observations;
 const first=snap[0].date,last=snap.at(-1).date;
 const ids=new Set(data.programs.map(p=>p.id));
 assert.equal(ANNOTATIONS.length,2);
 for(const a of ANNOTATIONS){
  assert.ok(a.date>=first&&a.date<=last,a.id);
  for(const p of a.programs)assert.ok(ids.has(p),p);
 }
});

test('formatChange rounds the sign: tiny values show 0.0% with no sign',()=>{
 for(const v of [0,0.04,-0.04,-0.049,0.0001])assert.equal(formatChange(v),'0.0%');
 assert.equal(formatChange(0.05),'+0.1%');
 assert.equal(formatChange(-0.05),'\u22120.1%');
});

test('changeWords returns n/a for missing or non-finite input',()=>{
 for(const v of [null,undefined,NaN,Infinity,-Infinity])assert.equal(changeWords(v),'n/a');
});
