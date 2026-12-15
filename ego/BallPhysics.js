import * as THREE from './vendor/three.module.min.js';
import {applyBallKick,spinVector,MAGNUS_STRENGTH} from './ShotSystem.js?v=2026121604';
import {ARENA,buildArena} from './ArenaPhysics.js?v=1';
/** A small, autonomous Rapier world for the free football and static arena. */
let engine=null, initializing=null, defaultField=null;
export const PHYSICS_STEP=1/60;
const rate=PHYSICS_STEP, gravity=ARENA.gravity, post=.075;

export async function initializeBallPhysics(RAPIER, field) {
  const pkg=RAPIER?.World?RAPIER:RAPIER?.default;
  if(!pkg?.World||typeof pkg.init!=='function')throw new Error('Rapier 3D is required by BallPhysics');
  defaultField=field??defaultField;
  if(engine===pkg)return engine;
  if(!initializing)initializing=pkg.init().then(()=>{engine=pkg;return engine;}).finally(()=>{initializing=null;});
  return initializing;
}
export function ballPhysicsReady(){return engine!==null;}

export function createBallPhysics(field=defaultField){
  if(!engine||!field)throw new Error('Await initializeBallPhysics() before creating a ball world');
  const R=engine, {x:edgeX,z:edgeZ,goal,bar,ball:radius}=field;
  const world=new R.World({x:0,y:-gravity,z:0});
  world.timestep=rate;
  world.maxCcdSubsteps=4;
  world.numSolverIterations=6;
  const ball=world.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(0,radius,0).setCcdEnabled(true).setCanSleep(false)
    .setLinearDamping(0).setAngularDamping(.025));
  const combine=R.CoefficientCombineRule.Max;
  const coll=world.createCollider(R.ColliderDesc.ball(radius)
    .setMass(ARENA.mass).setFriction(.34).setRestitution(0).setRestitutionCombineRule(combine)
    .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),ball);
  const eventQueue=new R.EventQueue(true), types=new Map();
  buildArena(R,world,field,types);
  let state=null, disposed=false;
  const mirrored={x:NaN,y:NaN,z:NaN,vx:NaN,vy:NaN,vz:NaN};
  const magnusForce=new THREE.Vector3();
  function kick(b,k){
    ball.setTranslation({x:b.x,y:b.y,z:b.z},true);
    b.ballSpin=applyBallKick(ball,k.cameraDir,k.power,k.spinOffset,k.multiplier);
    const v=ball.linvel();
    b.vx=v.x;b.vy=v.y;b.vz=v.z;
    state=b;
    for(const key of Object.keys(mirrored))mirrored[key]=b[key];
  }
  function advance(b,dt=rate){
    if(disposed)throw new Error('BallPhysics already disposed');
    if(!Number.isFinite(dt)||dt<=0)return null;
    const px=b.x,py=b.y,pz=b.z, v0x=b.vx,v0y=b.vy,v0z=b.vz;
    const moved=b!==state||px!==mirrored.x||py!==mirrored.y||pz!==mirrored.z;
    const velocity=v0x!==mirrored.vx||v0y!==mirrored.vy||v0z!==mirrored.vz;
    if(moved)ball.setTranslation({x:px,y:Math.max(radius-.001,py),z:pz},true);
    if(moved||velocity){
      ball.setLinvel({x:v0x,y:v0y,z:v0z},true);
      // A set-piece, first preview sample, ball capture or kick starts a new spin state.
      ball.setAngvel(b.ballSpin??spinVector(v0x,v0z,{x:b.spin,y:b.spinY}),true);
    }
    state=b;
    const grounded=py<=radius+.009&&Math.abs(v0y)<.22;
    const speed=Math.hypot(v0x,v0z),spin=b.spin??0,spinY=b.spinY??0;
    const drag=grounded&&speed<.13?0:Math.exp(-dt*(grounded?.49:.105));
    ball.setLinvel({x:v0x*drag,y:v0y,z:v0z*drag},true);
    // Rapier retains user forces between steps. Remove last tick's contribution.
    ball.resetForces(true);
    const angvel=ball.angvel(),linvel=ball.linvel();
    magnusForce.crossVectors(angvel,linvel).multiplyScalar(MAGNUS_STRENGTH);
    // Suppress artificial lift from rolling contact with the turf.
    if(grounded)magnusForce.set(0,0,0);
    ball.addForce(magnusForce,true);
    world.timestep=dt;
    world.step(eventQueue);
    const p=ball.translation(), v=ball.linvel();
    const rank={ground:1,board:2,woodwork:3};
    let impact=null;
    eventQueue.drainCollisionEvents((a,c,started)=>{
      if(!started||a!==coll.handle&&c!==coll.handle)return;
      const type=types.get(a===coll.handle?c:a);
      if(type==='ground'&&v0y>=-1.6)return;
      if(type&&(rank[type]>(rank[impact]??0)))impact=type;
    });
    // With CCD, Rapier can resolve a thin contact one frame before the event
    // queue announces it. Classify just-resolved reversals near visible walls.
    if(!impact&&v0y<-1.65&&v.y>0&&p.y<radius+.12)impact='ground';
    if(!impact&&(v0x*v.x<-.5&&Math.abs(p.x)>edgeX-radius-.30||
       v0z*v.z<-.5&&Math.abs(p.z)>edgeZ-radius-.23)){
      const nearPost=Math.abs(Math.abs(p.x)-goal)<radius+.18&&p.y<bar+.16;
      const nearBar=Math.abs(p.y-bar)<radius+.18&&Math.abs(p.x)<goal+.13;
      impact=Math.abs(p.z)>=edgeZ-radius-.24&&(nearPost||nearBar)?'woodwork':'board';
    }
    b.spin=spin*Math.exp(-dt*(grounded?1.32:.48));
    b.spinY=spinY*Math.exp(-dt*(grounded?1.7:.72));
    if(impact==='woodwork')b.spin*=.64;
    else if(impact==='ground'){b.spin*=.72;b.spinY*=.56;}
    if(grounded&&Math.hypot(v.x,v.z)<.13&&Math.abs(v.y)<.22){
      b.spin=0;b.spinY=0;
    }
    // Do not feed contact-generated rolling speeds back into the flight model.
    if(grounded||impact==='ground'||impact==='woodwork'){
      ball.setAngvel(spinVector(v.x,v.z,{x:b.spin,y:b.spinY}),true);
    }
    b.ballSpin=ball.angvel();
    b.x=p.x;b.y=p.y;b.z=p.z;b.vx=v.x;b.vy=v.y;b.vz=v.z;
    mirrored.x=b.x;mirrored.y=b.y;mirrored.z=b.z;
    mirrored.vx=b.vx;mirrored.vy=b.vy;mirrored.vz=b.vz;

    if(impact!=='woodwork'&&p.z!==pz){
      for(const sign of [-1,1]){
        const line=sign*edgeZ;
        if(pz*sign>=edgeZ||p.z*sign<edgeZ)continue;
        const t=(line-pz)/(p.z-pz);
        const crossX=px+(p.x-px)*t,crossY=py+(p.y-py)*t;
        if(Math.abs(crossX)<=goal-radius-post&&crossY<=bar-radius-post)
          return sign<0?'blueGoal':'redGoal';
      }
    }
    return impact;
  }
  function dispose(){
    if(disposed)return;disposed=true;eventQueue.free();world.free();
  }
  let wall,current;
  const hook=new R.Ball(.36),identity={x:0,y:0,z:0,w:1};
  function hookTouches(a,b){
    return hook.intersectsShape({x:a.x,y:.56,z:a.z},identity,coll.shape,{x:b.x,y:b.y,z:b.z},identity);
  }
  function barrier(a){
    if(a===current)return;
    if(wall){types.delete(wall.handle);world.removeCollider(wall,true);wall=null;}
    current=a;
    if(!a)return;
    wall=world.createCollider(R.ColliderDesc.cuboid(2.5,1.1,.2)
      .setTranslation(a.x,1.1,a.z).setRotation({x:0,y:Math.sin(a.yaw/2),z:0,w:Math.cos(a.yaw/2)})
      .setRestitution(.91).setFriction(.05));
    types.set(wall.handle,'board');
  }
  return {advance,kick,dispose,barrier,hookTouches,angularVelocity:()=>ball.angvel()};
}
