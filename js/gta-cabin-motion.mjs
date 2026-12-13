const cap = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

export function newCabinMotion() {
  return {x:0, y:0, z:0, pitch:0, roll:0, bodyPitch:0, bodyRoll:0, charmX:0, charmZ:0, hit:0, hitAge:0};
}

export function advanceCabinMotion(m, car, impact, dt) {
  if (dt <= 0) return m;
  dt = Math.min(dt,.05);
  const suspension = car.suspensionPitch || 0, lean = car.lean || 0;
  if (impact > 5) { m.hit = Math.max(m.hit,cap((impact - 5) / 22,0,1)); m.hitAge = 0; }
  m.hitAge += dt;
  const jolt = m.hit * Math.exp(-12 * m.hitAge) * Math.sin(24 * m.hitAge);
  if (m.hitAge > .6) m.hit = 0;
  m.bodyPitch = damp(m.bodyPitch,cap(-(car.mesh.rotation.x || 0),-.20,.20),12,dt);
  m.bodyRoll = damp(m.bodyRoll,cap(-(car.mesh.rotation.z || 0),-.16,.16),12,dt);
  m.x = damp(m.x,cap(lean * .9,-.08,.08),10,dt);
  m.y = damp(m.y,-Math.abs(lean) * .14 - jolt * .018,15,dt);
  m.z = damp(m.z,cap(-suspension * 1.65,-.08,.08) - jolt * .12,15,dt);
  m.pitch = damp(m.pitch,-m.bodyPitch * .42 + jolt * .085,13,dt);
  m.roll = damp(m.roll,m.bodyRoll * .38,13,dt);
  m.charmX = damp(m.charmX,cap(suspension * 4 - m.bodyPitch * .35 + jolt * .40,-.36,.36),7,dt);
  m.charmZ = damp(m.charmZ,cap(m.bodyRoll * 1.7,-.31,.31),7,dt);
  return m;
}
