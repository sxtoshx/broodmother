/** A small, autonomous Rapier world for the free football and static arena. */
let engine=null, initializing=null, defaultField=null;
const rate=1/120, gravity=12, post=.075;
const bpClamp=(v,min,max)=>Math.max(min,Math.min(max,v));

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
    .setMass(.43).setFriction(.34).setRestitution(0).setRestitutionCombineRule(combine)
    .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),ball);
  const eventQueue=new R.EventQueue(true), types=new Map();
  function fixed(desc,type,x,y,z,friction,restitution){
    const c=world.createCollider(desc.setTranslation(x,y,z).setFriction(friction)
      .setRestitution(restitution).setRestitutionCombineRule(combine));
    types.set(c.handle,type);
  }
  function board(x,y,z,hx,hy,hz){
    fixed(R.ColliderDesc.cuboid(hx,hy,hz),'board',x,y,z,.06,.76);
  }
  fixed(R.ColliderDesc.cuboid(edgeX+7,.24,edgeZ+7),'ground',0,-.24,0,.37,.45);
  // Walls are closed above each goal and interrupted only by the actual mouth.
  // Lip height exceeds the highest legal ball flight; the play surface is enclosed.
  const tall=20,thickness=.18,top=bar+.04;
  for(const s of [-1,1]){
    board(s*(edgeX+thickness),tall/2,0,thickness,tall/2,edgeZ+1);
    const sideWidth=(edgeX+.025-goal)*.5;
    for(const xSign of [-1,1]){
      board(xSign*(goal+sideWidth),tall/2,s*(edgeZ+thickness),sideWidth,tall/2,thickness);
      fixed(R.ColliderDesc.cylinder(bar*.5,post),'woodwork',xSign*goal,bar*.5,s*edgeZ,.13,.77);
    }
    board(0,(tall+top)*.5,s*(edgeZ+thickness),goal,(tall-top)*.5,thickness);
    // Crossbar is a cylinder along X; its length joins the upright cylinders.
    const rot={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
    fixed(R.ColliderDesc.cylinder(goal,post).setRotation(rot),'woodwork',0,bar,s*edgeZ,.13,.77);
    // Containment behind the line is also geometric; gameplay resets after a goal.
    board(0,bar*.54,s*(edgeZ+2.35),goal,bar*.54,.12);
    for(const xSign of [-1,1])board(xSign*(goal+.1),bar*.54,s*(edgeZ+1.23),.10,bar*.54,1.23);
  }

  let state=null, disposed=false;
  const mirrored={x:NaN,y:NaN,z:NaN,vx:NaN,vy:NaN,vz:NaN};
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
      ball.setAngvel({x:-v0z/radius*.23,y:(b.spin??0)*25,z:v0x/radius*.23},true);
    }
    state=b;
    const grounded=py<=radius+.009&&Math.abs(v0y)<.22;
    const speed=Math.hypot(v0x,v0z),spin=b.spin??0,spinY=b.spinY??0;
    const bend=spin*(grounded?.19:1.10)*bpClamp(speed/13,0,1.22)*dt;
    const c=Math.cos(bend),s=Math.sin(bend);
    const drag=Math.exp(-dt*(grounded?.49:.105));
    let vx=(v0x*c-v0z*s)*drag,vz=(v0x*s+v0z*c)*drag;
    if(grounded&&speed<.13){vx=0;vz=0;}
    const rise=grounded?0:bpClamp(spinY*4.4*speed/20,-5.7,5.7);
    // Rotate the travel velocity through a perpendicular Magnus impulse. The
    // cosine/sine form removes the numerical energy gain of a linear Euler kick.
    const mass=ball.mass();
    if(vx!==v0x||vz!==v0z||rise!==0)
      ball.applyImpulse({x:(vx-v0x)*mass,y:rise*dt*mass,z:(vz-v0z)*mass},true);
    b.spin=spin*Math.exp(-dt*(grounded?1.32:.48));
    b.spinY=spinY*Math.exp(-dt*(grounded?1.7:.72));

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
    if(impact==='board')b.spin*=-.55;
    else if(impact==='woodwork')b.spin*=.64;
    else if(impact==='ground'){b.spin*=.72;b.spinY*=.56;}
    if(grounded&&Math.hypot(v.x,v.z)<.13&&Math.abs(v.y)<.22){
      b.spin=0;b.spinY=0;
    }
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
  return {advance,dispose};
}
