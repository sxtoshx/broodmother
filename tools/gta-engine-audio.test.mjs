import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newEngineMix,updateEngineMix} from '../js/gta-engine-audio.mjs';
function settle(e,s,g) {for(let i=0;i<90;i++) updateEngineMix(e,s,g,1/60);return e}
test('holds the highest loaded recording at top speed without a sweep',()=>{
  const e=settle(newEngineMix(),1,1);
  assert(e.gains[3]>.80&&e.gains[2]<.001&&e.gains[4]<.001);
  const rate=e.rates[3];
  for(let i=0;i<600;i++) updateEngineMix(e,1,1,1/60);
  assert(Math.abs(e.rates[3]-rate)<1e-8);
});
test('lifting gas at the same speed brings the coast bed up',()=>{
  const e=settle(newEngineMix(),1,1);
  settle(e,1,0);
  assert(e.rpm>.99&&e.gains[3]<.12&&e.gains[4]>.25);
});
test('upshift drops revs; slight speed variations do not hunt for gears',()=>{
  const e=settle(newEngineMix(),.229,1), before=e.rpm;
  updateEngineMix(e,.231,1,.1);
  assert(e.gear===1&&e.rpm<before);
  settle(e,.214,1);
  assert(e.gear===1);
  settle(e,.18,0);
  assert.equal(e.gear,0);
});
