import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BASIN_RADIUS,swimAccess,basinPosition,swimmerPosition,swimStroke,swimExit} from '../js/gta-fountain-swim.mjs';
test('the interaction is confined to the fountain',()=>{
  const b={x:11,z:9};
  assert(swimAccess(b,11,14));
  assert(!swimAccess(b,11,15));
  assert(!swimAccess(null,11,9));
});
test('swim is clamped to the basin and exits beyond the rim',()=>{
  const b={x:1,z:2};
  assert.deepEqual(basinPosition(b,2,2),{x:2,z:2});
  const p=basinPosition(b,10,20);
  assert(Math.abs(Math.hypot(p.x-b.x,p.z-b.z)-BASIN_RADIUS)<1e-8);
  const exit=swimExit(b,6,2,(x,z)=>Math.abs(z-2)<1);
  assert(Math.abs(Math.hypot(exit.x-b.x,exit.z-b.z)-5)<1e-8);
  assert.equal(swimExit(b,6,2,()=>true),null);
});

test('swim strokes alternate and both ends of a swimmer stay inside the bowl',()=>{
  const b={x:1,z:2},a=1.4;
  const q=swimmerPosition(b,9,13,a);
  for(const z of [-1.8,.42])assert(Math.hypot(q.x+Math.sin(a)*z-b.x,q.z+Math.cos(a)*z-b.z)<=BASIN_RADIUS+1e-8);
  assert(Math.abs(swimStroke(.17,true,0).reach+swimStroke(.17,true,1).reach-1)<1e-8);
});
