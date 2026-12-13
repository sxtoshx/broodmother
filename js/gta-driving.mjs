export const HANDLING = Object.freeze({
  step: 1 / 120, wheelbase: 3.1, steerLow: .56, steerHigh: .125,
  steerRate: 10, centerRate: 13, yawRate: 15, yawLimit: 2.05,
  acceleration: 20, reverseAcceleration: 14, brake: 34, coast: .48,
  rolling: .65, handBrake: .8, reverseLimit: .35, stop: .14,
  grip: 13, slideGrip: 2.05, releaseRate: 5.2, pullRate: 14,
  slopeForce: 7, leanLimit: .085, pitchLimit: .045, visualRate: 9
});

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const approach = (actual, target, rate, dt) => target + (actual - target) * Math.exp(-rate * dt);

export function resetHandling(car) {
  car.steer = 0;
  car.lean = 0;
  car.suspensionPitch = 0;
  car.turnRate = 0;
  car.handSlip = 0;
}

export function advanceHandling(car, gas, wheel, hand, dt, top, grip, slope) {
  const H = HANDLING;
  let sn = Math.sin(car.heading), cs = Math.cos(car.heading);
  const oldLong = car.vel.x * sn + car.vel.z * cs;
  const oldSide = car.vel.x * cs - car.vel.z * sn;
  const wasDriving = Math.abs(oldLong) > H.stop;
  const surface = clamp(grip / 9, .3, 1.15);
  const opposing = gas * oldLong < 0 && wasDriving;
  let forward = oldLong;
  if (opposing) forward -= Math.sign(oldLong) * Math.min(Math.abs(oldLong), H.brake * Math.abs(gas) * (.7 + .3 * surface) * dt);
  else if (gas) forward = (gas * oldLong < 0 ? 0 : oldLong) + (gas > 0 ? H.acceleration : H.reverseAcceleration) * gas * dt;
  else forward = Math.sign(oldLong) * Math.max(0, Math.abs(oldLong) * Math.exp(-H.coast * dt) - H.rolling * dt);

  car.handSlip = approach(car.handSlip, Number(hand), hand ? H.pullRate : H.releaseRate, dt);
  forward *= Math.exp(-H.handBrake * car.handSlip * dt);
  if (!opposing && (gas || Math.abs(forward) > 1)) forward -= H.slopeForce * slope * dt;
  if (!gas && Math.abs(forward) < H.stop) forward = 0;
  forward = clamp(forward, -H.reverseLimit * top, top);

  car.steer = approach(car.steer, wheel, wheel ? H.steerRate : H.centerRate, dt);
  const u = clamp(Math.abs(forward) / Math.max(1, top), 0, 1);
  const maxAngle = H.steerHigh + (H.steerLow - H.steerHigh) * (1 - u) ** 2.4;
  const turn = forward / H.wheelbase * Math.tan(car.steer * maxAngle);
  const yaw = clamp(turn * (1 + .26 * car.handSlip), -H.yawLimit, H.yawLimit);
  car.turnRate = approach(car.turnRate, yaw, H.yawRate, dt);
  if (Math.abs(forward) < H.stop && Math.abs(oldSide) < .15) car.turnRate = 0;

  const oldX = sn * forward + cs * oldSide, oldZ = cs * forward - sn * oldSide;
  car.heading += car.turnRate * dt;
  sn = Math.sin(car.heading); cs = Math.cos(car.heading);
  const side = oldX * cs - oldZ * sn;
  const onTires = H.grip * surface * (car.spec.grip ? 1.3 : 1);
  const lateral = side * Math.exp(-(onTires + (H.slideGrip * Math.sqrt(surface) - onTires) * car.handSlip) * dt);
  const long = clamp(oldX * sn + oldZ * cs, -H.reverseLimit * top, top);
  car.vel.set(sn * long + cs * lateral, 0, cs * long - sn * lateral);
  car.speed = long;
  car.lean = approach(car.lean, clamp((lateral - side) / dt * .008, -H.leanLimit, H.leanLimit), H.visualRate, dt);
  car.suspensionPitch = approach(car.suspensionPitch, clamp((oldLong - forward) / dt * .0019, -H.pitchLimit, H.pitchLimit), H.visualRate, dt);
}
