export const BASIN_RADIUS = 3.14;
export const SWIM_PIVOT = 1.80;
export const SWIM_SURFACE_OFFSET = .055;

export function swimStroke(seconds, moving, side) {
  const phase = seconds*(moving ? 6.05 : 3.05) + side*Math.PI;
  const reach = .5 + .5*Math.sin(phase), recovery = .5 + .5*Math.cos(phase);
  return {reach,recovery,kick:Math.sin(phase*1.98+side*Math.PI)*.23};
}

export function swimAccess(basin,x,z) {
  return !!basin && (x-basin.x)**2+(z-basin.z)**2<=5.65**2;
}
export function basinPosition(basin,x,z,radius=BASIN_RADIUS) {
  const dx=x-basin.x,dz=z-basin.z,d=Math.hypot(dx,dz),k=d>radius ? radius/d : 1;
  return {x:basin.x+dx*k,z:basin.z+dz*k};
}
export function swimmerPosition(basin,x,z,heading,radius=BASIN_RADIUS) {
  const sn=Math.sin(heading),cs=Math.cos(heading),dx=x-basin.x,dz=z-basin.z;
  const half = Math.sqrt(radius*radius-1.11*1.11);
  const side=Math.max(-half,Math.min(half,dx*cs-dz*sn));
  const span=Math.sqrt(radius*radius-side*side);
  const forward=Math.max(-span+1.80,Math.min(span-.42,dx*sn+dz*cs));
  return {x:basin.x+side*cs+forward*sn,z:basin.z-side*sn+forward*cs};
}
export function swimExit(basin,x,z,blocked,r=5.0) {
  const a=Math.atan2(z-basin.z,x-basin.x);
  for (const n of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
    const q=a+n*Math.PI/6, wx=basin.x+Math.cos(q)*r,wz=basin.z+Math.sin(q)*r;
    if(!blocked(wx,wz,.65))return {x:wx,z:wz};
  }
  return null;
}
