const shotClamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function shotVelocity(g,aim,power){
  const mag=Math.hypot(aim.x,aim.z)||1,d={x:aim.x/mag,z:aim.z/mag},high=shotClamp(aim.lift??0,-1,1);
  const xSpin=shotClamp(aim.curve??0,-1,1),ySpin=shotClamp(aim.vertical??0,-1,1);
  const extra=g.chargeEffort?5.4:0, finesse=g.chargeStance?1.19:1;
  const speed=(13.1+power*20.8+extra+(g.flow>0?6.6:0)-Math.max(0,high)*1.6)*(g.chargeStance?.94:1);
  const angle=shotClamp(.055+high*.225+ySpin*.132+power*.030,-.072,.365),spinBlend=(1.34-power*.83)*finesse;
  return {x:d.x,z:d.z,speed:speed*Math.cos(angle),lift:speed*Math.sin(angle),spin:xSpin*spinBlend,spinY:ySpin*spinBlend,power,effort:extra>0,flow:g.flow>0};
}
export function shotHitAmount(kind,power=0){
  if(kind==='special'||kind==='effortShot')return .17;
  if(kind==='volley')return .084+Math.max(0,power-.55)*.17;
  return power>.64?.039+power*.080:0;
}
