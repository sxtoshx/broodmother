import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionJobs,routeRibbon} from '../js/gta-session.mjs';

function clock() {
  let seq=0, queue=new Map();
  return {queue,setTimeout(fn){queue.set(++seq,fn);return seq;},clearTimeout(i){queue.delete(i)},
    setInterval(fn){return this.setTimeout(fn)},clearInterval(i){this.clearTimeout(i)},
    requestAnimationFrame(fn){return this.setTimeout(fn)},cancelAnimationFrame(i){this.clearTimeout(i)}};
}
test('reset cancels timeouts, intervals and frames, even if a stale callback is delivered',()=>{
  const fake=clock(), jobs=sessionJobs(fake);
  let ran=0;
  jobs.after(()=>ran++,5);
  jobs.interval(()=>ran++,10);
  jobs.frame(()=>ran++);
  const old=[...fake.queue.values()];
  assert.equal(jobs.size,3);
  jobs.clear();
  assert.equal(fake.queue.size,0);
  for(const fn of old)fn();
  assert.equal(ran,0);
});
test('completed work untracks itself and cancelling is idempotent',()=>{
  const fake=clock(),jobs=sessionJobs(fake);
  let ran=0;
  const cancel=jobs.after(()=>ran++,5);
  const fn=fake.queue.get(1);
  fn();fn();cancel();cancel();
  assert.equal(ran,1);
  assert.equal(jobs.size,0);
});
test('GPS keeps the same attributes across 300 updates, clips to the window and clears',()=>{
  const route=routeRibbon(()=>0);
  const g=route.geometry,p=g.attributes.position,q=g.attributes.uv,index=g.index;
  for(let i=0;i<300;i++) route.update([0,0,500,700],[0,20,20,30],[0,1,2,3],0,-10);
  assert.equal(g.attributes.position,p);assert.equal(g.attributes.uv,q);assert.equal(g.index,index);
  assert.equal(g.drawRange.count,168*6);
  assert.ok(Math.abs(q.array[(169-1)*4]-140)<.001);
  route.update([0,0],[0,5],[0,1]);
  assert.equal(g.drawRange.count,12);
  route.clear();
  assert.equal(g.drawRange.count,0);
});
