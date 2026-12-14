import {ARENA} from './ArenaPhysics.js?v=1';

export const LOB=Object.freeze({apex:3.6,flickHeight:2.2,flickSpeed:3.2,drag:.105});
const lift=(height,y)=>Math.sqrt(2*ARENA.gravity*Math.max(0,height-y));
export function rainbowFlick(ball,intent,aim){
  const n=Math.hypot(intent.x,intent.z);
  const dir=n>.1?{x:intent.x/n,z:intent.z/n}:aim;
  return {dir,speed:LOB.flickSpeed,lift:lift(LOB.flickHeight,ball.y)};
}
export function lobPass(g,aim){
  const p=g.players[0],b=g.ball;
  let receiver=null,best=.55;
  for(const a of g.players){
    if(!a.active||a===p||a.team!==p.team||a.keeper||a.down>0)continue;
    const x=a.x-b.x,z=a.z-b.z;
    const score=(aim.x*x+aim.z*z)/(Math.hypot(x,z)||1);
    if(score>best){best=score;receiver=a;}
  }
  const vy=lift(LOB.apex,b.y);
  const t=(vy+Math.sqrt(2*ARENA.gravity*(LOB.apex-1.7)))/ARENA.gravity;
  const x=receiver?receiver.x+receiver.vx*t*.55-b.x:aim.x*16;
  const z=receiver?receiver.z+receiver.vz*t*.55-b.z:aim.z*16;
  const d=Math.hypot(x,z)||1;
  return {dir:{x:x/d,z:z/d},lift:vy,speed:Math.min(28,d*LOB.drag/(1-Math.exp(-LOB.drag*t)))};
}
