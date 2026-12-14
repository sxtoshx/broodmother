import * as R from '../ego/vendor/rapier.mjs';
import * as T from '../ego/vendor/three.module.min.js';
import {GLTFLoader,cloneSkeleton} from '../ego/vendor/three-gltf.mjs';
import {AnimatedPlayer} from '../ego/PlayerController.js?v=2026121405';
import {initializeBallPhysics,createBallPhysics} from '../ego/BallPhysics.js?v=2026121405';
import {FIELD,createMatch,step,beginShot,endShot,disposeMatch,drain} from '../ego/core.mjs?v=2026121405';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
await initializeBallPhysics(R,FIELD);
const dt=1/120;

const tick=(g,n,input)=>{for(let i=0;i<n;i++)step(g,dt,input);};
const sprint={x:1,z:0,sprint:true};
{
  const g=createMatch(true);
  tick(g,1,sprint);
  assert.ok(g.stamina<92&&g.effort>0);
  beginShot(g);
  assert.equal(g.chargeEffort,true);
  endShot(g,{x:0,z:-1});
  for(let i=0;i<600&&!g.isExhausted;i++)step(g,dt,sprint);
  assert.equal(g.stamina,0);
  assert.equal(g.burst,0);
  tick(g,119,sprint);
  assert.ok(g.isExhausted&&g.players[0].isExhausted);
  assert.ok(Math.abs(g.players[0].vx-7.12*.65)<.002);
  tick(g,1,sprint);
  assert.equal(g.stamina,25);
  assert.equal(g.isExhausted,false);
  tick(g,1,sprint);
  assert.equal(g.burst,0);
  assert.ok(g.stamina>24);
  assert.deepEqual(drain(g).map(e=>e.type).filter(t=>['exhausted','recovered'].includes(t)),['exhausted','recovered']);
  disposeMatch(g);
}
for(const [height,kind] of [[.32,'SlideTackle'],[1.4,'VolleyKick'],[1.95,'Dive']]){
  for(const receive of [true,false]){
    const g=createMatch(true),p=g.players[0];
    Object.assign(g.ball,{x:-.6,z:4,y:height,vz:3});
    if(receive)step(g,dt,{x:0,z:0,stance:true});
    else{beginShot(g);endShot(g,{x:0,z:-1});}
    if(receive||height===.32){
      assert.equal(p.intercept?.kind,kind);
      assert.ok(Math.hypot(p.vx,p.vz)<=9.001);
    }else{
      assert.equal(g.airInput.button,'shot');
      assert.equal(g.volleyBufferTimer,.8);
    }
    tick(g,44);
    if(receive)assert.equal(g.ball.owner,p);
    else assert.ok(g.shots===1&&g.ball.vz<0);
    disposeMatch(g);
  }
}
for(const [dx,vx] of [[2.81,-3],[2.5,35]]){
  const g=createMatch(true);
  Object.assign(g.ball,{x:-3+dx,z:4,y:1.2,vx});
  beginShot(g);
  assert.equal(g.stamina,100);
  assert.ok(!g.players[0].intercept);
  disposeMatch(g);
}
for(const axis of ['x','y','z']){
  const w=createBallPhysics(FIELD),b={x:11,y:5,z:0,vx:0,vy:0,vz:0,spin:.3};
  b['v'+axis]=120;
  let c;
  for(let i=0;i<40&&!c;i++)c=w.advance(b,dt);
  assert.equal(c,'board');
  assert.ok(b['v'+axis]<-90&&b['v'+axis]>-100);
  assert.ok(Math.abs(w.angularVelocity().y+.495)<.01&&b.spin>.24);
  if(axis==='x'){
    const vz=b.vz;
    w.advance(b,dt);
    assert.ok(b.vz<vz);
  }
  w.dispose();
}
{
  const w=createBallPhysics(FIELD);
  const b={x:0,y:1,z:26.8,vx:0,vy:0,vz:50};
  assert.equal(w.advance(b,dt),'redGoal');
  w.dispose();
}
for(const file of ['player','broodkeeper']){
  const buf=readFileSync(new URL('../ego/assets/'+file+'.glb',import.meta.url));
  const model=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
  const avatar=new AnimatedPlayer(T,model,cloneSkeleton,new T.Group(),{spider:file==='broodkeeper'});
  const p={active:true,x:0,z:0,fx:0,fz:-1,vx:0,vz:0};
  const frame=()=>avatar.update(p,0,1/60);
  for(const [vx,vz,name] of [[0,0,'Idle'],[0,-6,'Jog'],[0,-11,'Sprint'],[-5,0,'StrafeLeft'],[5,0,'StrafeRight']]){
    Object.assign(p,{vx,vz});
    frame();
    assert.equal(avatar.animation.current.getClip().name,name);
  }
  p.isExhausted=true;
  frame();
  assert.equal(avatar.animation.current.getClip().name,'ExhaustedWalk');
  for(const name of ['SlideTackle','Dive','VolleyKick']){
    avatar.trigger(name,.4);
    frame();
    assert.equal(avatar.animation.current.getClip().name,name);
    for(let i=0;i<28;i++)frame();
    if(name!=='SlideTackle')assert.ok(avatar.pose.scale.y<1);
  }
  avatar.dispose();
}
{
  const g=createMatch();
  for(let i=0;i<1800;i++){
    step(g,dt,{x:Math.sin(i/120),z:-.5,sprint:i%480<360});
    for(const obj of [g.ball,...g.players])assert.ok(Number.isFinite(obj.x+obj.z+obj.vx+obj.vz));
    drain(g);
  }
  disposeMatch(g);
}
{
  const g=createMatch(true),p=g.players[0];
  const right={x:1,z:0};
  tick(g,6,right);
  assert.ok(p.vx>7.12*.6);
  tick(g,6,{x:-1,z:0});
  assert.ok(p.vx<0);
  beginShot(g);
  tick(g,10,right);
  assert.ok(p.vx>0);
  disposeMatch(g);
}
console.log('EGO Arena OK');
