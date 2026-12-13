import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDLING, advanceHandling, resetHandling } from '../js/gta-driving.mjs';

export const vector = (x = 0, z = 0) => ({
  x, z, set(x, _y, z) { this.x = x; this.z = z; return this; },
  addScaledVector(v, dt) { this.x += v.x * dt; this.z += v.z * dt; return this; }
});
export function createCar(speed = 0) {
  const car = { speed, heading: 0, vel: vector(0, speed), pos: vector(), spec: {} };
  resetHandling(car);
  return car;
}
export function stepCar(car, gas, wheel, hand, dt, top = 32, grip = 9, slope = 0) {
  const n = Math.ceil(dt / HANDLING.step);
  for (let i = 0; i < n; i++) {
    advanceHandling(car, gas, wheel, hand, dt / n, top, grip, slope);
    car.pos.addScaledVector(car.vel, dt / n);
  }
}
function run(car, seconds, gas, wheel = 0, hand = false, fps = 60) {
  for (let i = 0; i < Math.round(seconds * fps); i++) stepCar(car, gas, wheel, hand, 1 / fps);
  return car;
}
const slip = car => Math.abs(car.vel.x * Math.cos(car.heading) - car.vel.z * Math.sin(car.heading));

test('opposite gear input brakes before crossing zero; reverse and forward remain capped', () => {
  for (const sign of [-1, 1]) {
    const car = createCar(sign * 8);
    let atStop = false;
    for (let i = 0; i < 80; i++) {
      stepCar(car, -sign, 0, false, 1 / 120);
      if (Math.abs(car.speed) <= HANDLING.stop) atStop = true;
      if (car.speed * sign < 0) assert.ok(atStop);
    }
    assert.ok(car.speed * sign < 0);
  }
  assert.equal(run(createCar(), 8, 1).speed, 32);
  assert.equal(run(createCar(), 8, -1).speed, -32 * .35);
});
test('steering eases in, centers and reverses the turn direction when backing up', () => {
  const fwd = run(createCar(8), .1, 0, 1), rev = run(createCar(-8), .1, 0, 1);
  assert.ok(fwd.steer > 0 && fwd.steer < .85);
  assert.ok(fwd.heading > 0 && rev.heading < 0);
  run(fwd, .4, 0);
  assert.ok(Math.abs(fwd.steer) < .02);
  assert.equal(run(createCar(), .5, 0, 1).heading, 0);
});
test('full steering has materially less curvature at high speed', () => {
  const slow = run(createCar(7), .5, 0, 1);
  const fast = run(createCar(28), .5, 0, 1);
  assert.ok(fast.turnRate / fast.speed < slow.turnRate / slow.speed * .65);
});
test('handbrake builds extra lateral slip, which can settle on release', () => {
  const normal = run(createCar(24), .65, .6, 1);
  const slide = run(createCar(24), .65, .6, 1, true);
  assert.ok(slip(slide) > slip(normal) * 1.7);
  const initial = slide.handSlip;
  stepCar(slide, 0, -1, false, 1 / 60);
  assert.ok(slide.handSlip < initial && slide.handSlip > .5);
  run(slide, .35, 0, -1);
  assert.ok(slide.turnRate < 0);
  run(slide, .95, 0);
  assert.ok(slip(slide) < .25);
});
test('30, 60 and 120 FPS produce the same path for equal-duration inputs', () => {
  const scenario = fps => {
    const car = createCar();
    for (const [t, g, w, h] of [[2, 1, 0, false], [.5, .5, 1, true], [.5, 0, -1, false], [1, -1, 0, false]]) run(car, t, g, w, h, fps);
    return car;
  };
  const expected = scenario(120);
  for (const fps of [30, 60]) {
    const actual = scenario(fps);
    assert.ok(Math.hypot(actual.pos.x - expected.pos.x, actual.pos.z - expected.pos.z) < .001);
    assert.ok(Math.abs(actual.speed - expected.speed) < .001);
  }
});
test('road slope, weather, engine cap and reset remain meaningful', () => {
  const uphill = createCar(), downhill = createCar(), snowy = createCar(20), dry = createCar(20);
  for (let i = 0; i < 60; i++) {
    stepCar(uphill, 1, 0, false, 1 / 60, 36, 9, .12);
    stepCar(downhill, 1, 0, false, 1 / 60, 36, 9, -.12);
    stepCar(snowy, .5, 1, false, 1 / 60, 32, 3.5);
    stepCar(dry, .5, 1, false, 1 / 60, 32, 9);
  }
  assert.ok(downhill.speed - uphill.speed > 1);
  assert.ok(slip(snowy) > slip(dry));
  assert.ok(downhill.suspensionPitch < 0);
  assert.ok(Math.abs(dry.lean) <= HANDLING.leanLimit);
  for (let i = 0; i < 200; i++) stepCar(downhill, 1, 0, false, 1 / 60, 36);
  assert.equal(downhill.speed, 36);
  resetHandling(dry);
  assert.deepEqual([dry.steer, dry.lean, dry.suspensionPitch, dry.turnRate, dry.handSlip], [0, 0, 0, 0, 0]);
});
