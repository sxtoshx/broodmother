import * as THREE from './vendor/three.module.min.js';

const clamp=THREE.MathUtils.clamp;
const zero={x:0,y:0,z:0};
export const MAGNUS_STRENGTH=.20;

// The right vector generates backspin. Negative world Y bends a shot to the right.
export function spinVector(x,z,offset){
  const n=Math.hypot(x,z)||1;
  const back=clamp(offset.y??0,-1,1)*.52;
  return new THREE.Vector3(-z*back/n,-clamp(offset.x??0,-1,1)*1.65,x*back/n);
}
function trajectory(cameraDir,charge,spinOffset,shotTypeMultiplier){
  charge=clamp(charge,0,1);
  const speed=THREE.MathUtils.lerp(16,38,charge)*shotTypeMultiplier;
  const finalDir=new THREE.Vector3(cameraDir.x,cameraDir.y??0,cameraDir.z);
  if(!finalDir.lengthSq())finalDir.z=-1;
  finalDir.normalize();
  const ballSpin=spinVector(finalDir.x,finalDir.z,spinOffset);
  return {speed,finalDir,ballSpin};
}
export function applyBallKick(ballBody,cameraDir,charge,spinOffset,shotTypeMultiplier=1){
  const {speed,finalDir,ballSpin}=trajectory(cameraDir,charge,spinOffset,shotTypeMultiplier);
  ballBody.resetForces(true);
  ballBody.resetTorques(true);
  ballBody.setLinvel(zero,true);
  ballBody.setAngvel(zero,true);
  const mass=ballBody.mass();
  ballBody.applyImpulse(finalDir.multiplyScalar(speed*mass),true);
  ballBody.setAngvel(ballSpin,true);
  return ballSpin;
}
export function shotVelocity(g,aim,power,multiplier=1,air=false){
  const n=Math.hypot(aim.x,aim.z)||1;
  const x=aim.x/n,z=aim.z/n;
  const spinOffset={x:clamp(aim.curve??0,-1,1),y:clamp(aim.vertical??0,-1,1)};
  const pitch=clamp(.055+clamp(aim.lift??0,-1,1)*.225+spinOffset.y*.09+power*.03,air?-.28:0,.38);
  const cameraDir={x,y:Math.tan(pitch),z};
  const {speed,finalDir,ballSpin}=trajectory(cameraDir,power,spinOffset,multiplier);
  return {x,z,cameraDir,spinOffset,multiplier,ballSpin,power,
    speed:speed*Math.hypot(finalDir.x,finalDir.z),lift:speed*finalDir.y,
    spin:spinOffset.x,spinY:spinOffset.y,effort:g.chargeEffort,flow:g.flow>0};
}
export function shotHitAmount(kind,power=0){
  if(kind==='special'||kind==='effortShot')return .17;
  if(kind==='volley')return .084+Math.max(0,power-.55)*.17;
  return power>.64?.039+power*.080:0;
}
