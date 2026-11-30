import test from 'node:test';
import assert from 'node:assert/strict';
import {annotationsInRange} from '../public/charts/line.js';
import {ANNOTATIONS} from '../public/annotations.js';

const months=(from,to)=>{const out=[];let [y,m]=from.split('-').map(Number);for(;;){const d=`${y}-${String(m).padStart(2,'0')}`;out.push({date:d,value:1});if(d===to)return out;m++;if(m>12){m=1;y++;}}};

test('annotations inside the plotted range are kept',()=>{
 const kept=annotationsInRange(ANNOTATIONS,[{values:months('2008-12','2026-06')}]);
 assert.deepEqual(kept.map(a=>a.id),ANNOTATIONS.map(a=>a.id));
});

test('annotations outside the plotted range are skipped',()=>{
 assert.deepEqual(annotationsInRange(ANNOTATIONS,[{values:months('2015-01','2026-06')}]).map(a=>a.date),['2020-03']);
 assert.deepEqual(annotationsInRange(ANNOTATIONS,[{values:months('2008-12','2019-12')}]).map(a=>a.date),['2013-07']);
 assert.deepEqual(annotationsInRange(ANNOTATIONS,[{values:months('2021-01','2026-06')}]),[]);
 assert.deepEqual(annotationsInRange(ANNOTATIONS,[]),[]);
});

test('range bounds are inclusive and span all series',()=>{
 const a=[{date:'2013-07'},{date:'2020-03'}];
 assert.equal(annotationsInRange(a,[{values:months('2013-07','2013-08')}]).length,1);
 assert.equal(annotationsInRange(a,[{values:months('2012-01','2013-07')}]).length,1);
 assert.equal(annotationsInRange(a,[{values:months('2012-01','2013-01')},{values:months('2019-01','2020-03')}]).length,2);
});
