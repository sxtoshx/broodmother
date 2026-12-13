import test from 'node:test';
import assert from 'node:assert/strict';
import {newCabinMotion,advanceCabinMotion} from '../js/gta-cabin-motion.mjs';

const car = (pitch=0, lean=0, chassisPitch=0, chassisRoll=0) => ({
  suspensionPitch:pitch, lean, mesh:{rotation:{x:chassisPitch,z:chassisRoll}}
});
const run = (state, input, seconds, fps=60) => {
  for (let i=0;i<Math.round(seconds*fps);i++) advanceCabinMotion(state,input,0,1/fps);
  return state;
};

test('stable while parked; new vehicle state is neutral', () => {
  assert.deepEqual(run(newCabinMotion(),car(),1).x,0);
  assert.deepEqual(newCabinMotion(),run(newCabinMotion(),car(),0));
});
test('driver moves backwards under acceleration and forwards under braking', () => {
  assert.ok(run(newCabinMotion(),car(-.04),.35).z > .04);
  assert.ok(run(newCabinMotion(),car(.04),.35).z < -.04);
});
test('tilt and ornament follow the car, not just steering input', () => {
  const right=run(newCabinMotion(),car(0,.07,0,.07),.45);
  const left=run(newCabinMotion(),car(0,-.07,0,-.07),.45);
  assert.ok(right.x > .04 && right.roll < 0 && right.charmZ < 0);
  assert.ok(left.x < -.04 && left.roll > 0 && left.charmZ > 0);
  assert.ok(Math.abs(run(right,car(),1).roll)<.001);
});
test('impact is bounded and does not leave a persistent offset', () => {
  const m=newCabinMotion();
  advanceCabinMotion(m,car(),70,1/60);
  run(m,car(),.12);
  assert.ok(m.z<-.01 && m.z>-.12);
  run(m,car(),1.1);
  assert.ok(Math.abs(m.z)<.001 && m.hit===0);
});
test('camera lag under constant load agrees at 30 and 60 fps', () => {
  const input=car(-.03,.05,-.03,.08);
  const a=run(newCabinMotion(),input,.6,30),b=run(newCabinMotion(),input,.6,60);
  for(const key of ['x','y','z','pitch','roll','bodyPitch','bodyRoll','charmX','charmZ']) assert.ok(Math.abs(a[key]-b[key])<.002);
});
