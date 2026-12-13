const unit = x => Math.max(0, Math.min(1, x));
const smooth = x => x * x * (3 - 2 * x);
const gates = [.23, .42, .61, .8, 1];
const bands = [.08, .42, .72, 1];

export function newEngineMix() {
  return { gear:0, rpm:.08, load:0, gains:[0,0,0,0,0], rates:[1,1,1,1,1] };
}

export function updateEngineMix(e, speedRatio, throttle, dt) {
  const speed = unit(speedRatio);
  const pedal = unit(throttle);
  let gear = e.gear;
  while (gear < gates.length - 1 && speed >= gates[gear]) gear++;
  while (gear > 0 && speed < gates[gear - 1] - .035) gear--;
  const base = gear ? gates[gear - 1] : 0;
  const from = gear ? .54 : .08;
  const rpm = from + (1 - from) * unit((speed - base) / (gates[gear] - base));
  const target = Math.max(.08 + .19 * pedal, rpm);
  e.gear = gear;
  e.rpm += (target - e.rpm) * (1 - Math.exp(-dt * (target < e.rpm ? 10 : 14)));
  e.load += (pedal - e.load) * (1 - Math.exp(-dt * 17));
  let band = 0;
  while (band < bands.length - 2 && e.rpm >= bands[band + 1]) band++;
  const blend = smooth(unit((e.rpm - bands[band]) / (bands[band + 1] - bands[band])));
  const power = .20 + .61 * e.load;
  const off = (1 - e.load) * .70 * smooth(unit(speed / .30));
  const gain = Math.sqrt(1 - off) * power;
  e.gains.fill(0);
  e.gains[band] = gain * Math.sqrt(1 - blend);
  e.gains[band + 1] = gain * Math.sqrt(blend);
  e.gains[4] = Math.sqrt(off) * .31;
  for (let i=0;i<4;i++) e.rates[i] = Math.max(.84,Math.min(1.16,1+(e.rpm-bands[i])*.66));
  e.rates[4] = .83+.22*e.rpm;
  return e;
}
