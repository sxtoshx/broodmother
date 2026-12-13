const cap = (v, min, max) => Math.min(max, Math.max(min, v));
const ease = (v, target, rate, dt) => target + (v - target) * Math.exp(-rate * dt);
const wrap = n => Math.atan2(Math.sin(n), Math.cos(n));

export const DRIVER_SEAT = Object.freeze({x:.36, y:1.5, z:.12});

export function newVehicleCamera(heading, distance) {
  return {follow:heading, yaw:0, pitch:0, distance, clearance:1};
}

export function mouseVehicleCamera(view, dx, dy, first) {
  view.yaw = first ? cap(view.yaw - dx,-1.47,1.47) : wrap(view.yaw - dx);
  view.pitch = first ? cap(view.pitch + dy,-.68,.7) : cap(view.pitch + dy,-.45,1.05);
}

export function updateVehicleCamera(view, heading, distance, dt, recenter) {
  const lag = cap(wrap(view.follow - heading),-.57,.57);
  view.follow = heading + ease(lag,0,5.5,dt);
  view.distance = ease(view.distance,distance,5,dt);
  if (recenter) {
    view.yaw = ease(view.yaw,0,4.2,dt);
    view.pitch = ease(view.pitch,0,3.8,dt);
  }
  return view;
}

export function avoidVehicleWall(view, target, dt) {
  view.clearance = target < view.clearance ? target : ease(view.clearance,target,8,dt);
  return view.clearance;
}
