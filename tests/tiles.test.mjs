import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mix,luminance,contrast,tileFill,MIN_CONTRAST} from '../public/charts/tiles.js';
import {buildFacts,factText} from '../public/facts.js';
import {pctChange,yearEarlier} from '../public/format.js';
import {COUNTY_TILES} from '../public/county-layout.js';

const LIGHT={mid:'#e4e6e9',blue:'#1f4e8c',orange:'#b4520a',ink:'#14161a',paper:'#ffffff'};
const DARK={mid:'#2a2e35',blue:'#8fb3e8',orange:'#f0a868',ink:'#eceef1',paper:'#111317'};

test('contrast helpers match known values',()=>{
 assert.equal(contrast('#000000','#ffffff').toFixed(2),'21.00');
 assert.equal(luminance('#ffffff'),1);
 assert.equal(mix('#000000','#ffffff',0.5),'#808080');
 assert.equal(mix('#102030','#ffffff',0),'#102030');
});
test('scale endpoints and direction',()=>{
 for(const pal of [LIGHT,DARK]){
  assert.equal(tileFill(0,20,pal).fill,pal.mid);
  assert.equal(tileFill(-20,20,pal).fill,pal.blue);
  assert.equal(tileFill(20,20,pal).fill,pal.orange);
  assert.equal(tileFill(-99,20,pal).fill,pal.blue,'clamped');
  assert.equal(tileFill(99,20,pal).fill,pal.orange,'clamped');
  assert.equal(tileFill(-2,20,pal).fill,mix(pal.mid,pal.blue,0.1));
 }
});
test('every tile label keeps 4.5:1 against its fill in both themes',()=>{
 for(const pal of [LIGHT,DARK])for(const sign of [-1,1])for(let i=0;i<=1000;i++){
  const {fill,text,ratio}=tileFill(sign*i/50,20,pal);
  assert.ok([pal.ink,pal.paper].includes(text));
  assert.ok(contrast(fill,text)>=MIN_CONTRAST,`${fill} ${text}`);
  assert.equal(ratio,contrast(fill,text));
 }
});

const read=n=>readFile(new URL(`../public/data/${n}.json`,import.meta.url)).then(JSON.parse);
const [programs,counties,census,censusState,models]=await Promise.all(['programs','counties','census','census-state','models'].map(read));
const facts=buildFacts({programs,counties,census,censusState,models});

test('scaleMax is the max |changePct| over all counties and dates, rounded up to 5, computed from the JSON',()=>{
 for(const id of ['snap','tanf','ga']){
  const p=counties.programs.find(x=>x.id===id);
  const dates=new Set(p.snapshots.map(s=>s.date));
  let m=0;
  for(const s of p.snapshots){
   if(!dates.has(yearEarlier(s.date)))continue;
   const prev=p.snapshots.find(x=>x.date===yearEarlier(s.date));
   for(const v of s.values){
    const pv=prev.values.find(x=>x.county===v.county)?.value;
    if(typeof v.value==='number'&&typeof pv==='number'&&pv>0)m=Math.max(m,Math.abs(pctChange(v.value,pv)));
   }
  }
  const want=Math.max(5,Math.ceil(m/5)*5);
  assert.equal(facts.countyScaleMax(id),want,id);
  assert.equal(factText(facts,`county.${id}.scaleMax`),`\u00b1${want}%`);
  assert.equal(want%5,0);assert.ok(want>=m);
 }
});
test('zero value note fact is the JSON text',()=>{
 assert.equal(factText(facts,'county.note'),counties.zeroValueNote);
});
test('21 tiles on a 4 x 7 grid with no overlap',()=>{
 assert.equal(COUNTY_TILES.length,21);
 assert.equal(new Set(COUNTY_TILES.map(t=>`${t.row},${t.col}`)).size,21);
});
