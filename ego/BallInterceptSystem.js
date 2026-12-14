import {PHYSICS_STEP as dt} from './BallPhysics.js?v=2026121405';
import {spend,STAMINA} from './StaminaSystem.js?v=2';

export const REACH=Object.freeze({radius:2.8,horizon:.25,deltaV:9,cooldown:.55});


// Sample the same Rapier integrator as the match, including rebounds and spin.
// Choose the earliest feasible contact instead of chasing a point behind the ball.
export function predictContact(p,ball,world){
  const b={...ball};
  for(let i=1;i<=Math.round(REACH.horizon/dt);i++){
    const hit=world.advance(b,dt);
    if(hit==='blueGoal'||hit==='redGoal')break;
    if(b.y>2.16)continue;
    const t=i*dt,dx=b.x-p.x,dz=b.z-p.z;
    const reach=b.y>.45?1.42:1.28;
    // Keep existing momentum and cap the added impulse, even when turning back.
    const rx=dx-p.vx*t,rz=dz-p.vz*t,remaining=Math.hypot(rx,rz);
    if(remaining>reach+REACH.deltaV*t)continue;
    const speed=Math.min(REACH.deltaV,Math.max(0,remaining-.88)/t);
    return {x:b.x,z:b.z,dvx:speed*rx/(remaining||1),dvz:speed*rz/(remaining||1),duration:t,
      kind:b.y>1.55?'Dive':b.y>.45?'VolleyKick':'SlideTackle'};
  }
  return null;
}
export function intercept(g,receive,world){
  const p=g.players[0],b=g.ball;
  if(g.freeze>0||g.over||g.isExhausted||p.down>0||p.effect||p.intercept||
    g.clock<(p.nextReach??0)||b.owner||(b.last===p&&b.free>0)||
    Math.hypot(b.x-p.x,b.z-p.z)>REACH.radius||
    (b.y<=.45&&Math.hypot(b.vx,b.vz)<2))return false;
  const target=predictContact(p,b,world);
  if(!target||g.stamina<=STAMINA.lunge||!spend(g,STAMINA.lunge))return false;
  p.nextReach=g.clock+REACH.cooldown;
  p.intercept={...target,receive,until:g.clock+target.duration+.035};
  // Players are kinematic. Apply the velocity change once, then coast to contact.
  p.vx+=target.dvx;p.vz+=target.dvz;
  const dx=b.x-p.x,dz=b.z-p.z,d=Math.hypot(dx,dz);
  if(d>.001){p.fx=dx/d;p.fz=dz/d;}
  g.events.push({type:'intercept',who:p.i,kind:target.kind,duration:target.duration});
  return true;
}
export function advanceIntercept(g,p,dt,field){
  const a=p.intercept;
  if(!a)return false;
  if(g.clock>a.until||p.down>0||p.effect||g.ball.owner||g.isExhausted){
    p.intercept=null;return false;
  }
  p.x=Math.max(-field.x+.52,Math.min(field.x-.52,p.x+p.vx*dt));
  p.z=Math.max(-field.z+.38,Math.min(field.z-.38,p.z+p.vz*dt));
  const dx=g.ball.x-p.x,dz=g.ball.z-p.z,d=Math.hypot(dx,dz);
  if(d>.001){p.fx=dx/d;p.fz=dz/d;}
  return true;
}
