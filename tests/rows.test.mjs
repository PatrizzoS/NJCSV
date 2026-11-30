import test from 'node:test';
import assert from 'node:assert/strict';
import {monthDomain,nearestMonth,stepMonth,monthNumber} from '../public/charts/rows.js';

const dom=['2026-03','2026-04','2026-05','2026-06'];
test('month domain is the sorted union of program dates',()=>{
 const d=monthDomain([{observations:[{date:'2020-02'},{date:'2020-01'}]},{observations:[{date:'2020-03'},{date:'2020-01'}]}]);
 assert.deepEqual(d,['2020-01','2020-02','2020-03']);
});
test('nearest month picks the closest date, earlier on ties',()=>{
 assert.equal(nearestMonth(dom,monthNumber('2026-04')+0.4),'2026-04');
 assert.equal(nearestMonth(dom,monthNumber('2026-04')+0.6),'2026-05');
 assert.equal(nearestMonth(dom,monthNumber('2026-04')+0.5),'2026-04');
 assert.equal(nearestMonth(dom,0),'2026-03');
 assert.equal(nearestMonth([],5),null);
});
test('stepMonth moves, clamps, and starts from the last month',()=>{
 assert.equal(stepMonth(dom,null,'ArrowLeft'),'2026-05');
 assert.equal(stepMonth(dom,null,'ArrowRight'),'2026-06');
 assert.equal(stepMonth(dom,'2026-06','ArrowRight'),'2026-06');
 assert.equal(stepMonth(dom,'2026-03','ArrowLeft'),'2026-03');
 assert.equal(stepMonth(dom,'2026-04','ArrowRight'),'2026-05');
 assert.equal(stepMonth(dom,'2026-05','Home'),'2026-03');
 assert.equal(stepMonth(dom,'2026-05','End'),'2026-06');
});
