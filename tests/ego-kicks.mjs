import assert from 'node:assert/strict';
import * as R from '../ego/vendor/rapier.mjs';
import {initializeBallPhysics,PHYSICS_STEP as dt,createBallPhysics} from '../ego/BallPhysics.js?v=2026121604';
import {createMatch,disposeMatch,step,beginShot,endShot,FIELD,drain} from '../ego/core.mjs?v=2026121604';
import {applyBallKick,shotVelocity} from '../ego/ShotSystem.js?v=2026121604';

await initializeBallPhysics(R,FIELD);
const aim={x:0,z:-1},speed=b=>Math.hypot(b.vx,b.vy,b.vz);
const close=(a,b,tol=.0002)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
const tick=(g,n,input)=>{for(let i=0;i<n;i++)step(g,dt,input);};
assert.equal(dt,1/60);
{
  const w=new R.World({x:0,y:-12,z:0});
  const body=w.createRigidBody(R.RigidBodyDesc.dynamic());
  w.createCollider(R.ColliderDesc.ball(.32).setMass(.43),body);
  for(const power of [0,.5,1]){
    body.setLinvel({x:22,y:-40,z:18},true);
    body.setAngvel({x:30,y:20,z:10},true);
    applyBallKick(body,aim,power,{x:0,y:0},1.25);
    close(body.linvel().z,-(16+22*power)*1.25);
    close(body.linvel().x,0);close(body.linvel().y,0);close(body.angvel().y,0);
  }
  w.free();
}
function flight(curve,vertical){
  const sim=createBallPhysics(FIELD),b={x:0,y:3,z:0,spin:curve,spinY:vertical};
  sim.kick(b,shotVelocity({},{...aim,curve,vertical},.6,1,true));
  const result={...b};
  for(let i=0;i<20;i++)sim.advance(b,dt);
  sim.dispose();
  return {...result,dx:b.x,finalY:b.y};
}
const left=flight(-1,0),right=flight(1,0),flat=flight(0,0);
assert.ok(left.dx<-.5&&right.dx>.5);
close(right.dx,-left.dx);
assert.ok(flight(0,-1).finalY<flat.finalY&&flight(0,1).finalY>flat.finalY);
{
  const g=createMatch(true),p=g.players[0],b=g.ball;
  b.owner=p;
  beginShot(g,false,aim);
  tick(g,42);
  endShot(g,{...aim,curve:1});
  close(speed(b),38);
  assert.ok(b.ballSpin.y<0);
  disposeMatch(g);
}
for(const held of [false,true]){
  const g=createMatch(true),b=g.ball,p=g.players[0];
  Object.assign(b,{x:p.x+2.2,z:p.z+.3,y:2.55,vy:-2,vx:-1,vz:1});
  beginShot(g,false,aim);
  tick(g,5);
  assert.equal(p.aerial.kind,'BicycleKick');
  if(!held)endShot(g,{...aim,curve:-.7,vertical:.35});
  tick(g,7);
  assert.equal(g.shots,0);
  assert.equal(b.last,null);
  assert.ok(b.vy<0);
  step(g,dt,{x:0,z:0,spinOffset:{x:.8,y:-.5}});
  assert.equal(g.shots,1);
  close(speed(b),(16+22*(held?13:5)*dt*1.66)*1.25);
  close(b.spin,held?.8:-.7);
  close(b.spinY,held?-.5:.35);
  close(Math.hypot(b.x-p.x,b.z-p.z),.8);
  assert.equal(g.hitstop,.04);
  endShot(g,aim);tick(g,20);
  assert.equal(g.shots,1);
  disposeMatch(g);
}
{
  const g=createMatch(true),p=g.players[0],b=g.ball;
  Object.assign(b,{x:p.x+10,z:p.z,y:2.4,vy:4.7,vx:-9});
  beginShot(g,false,aim);
  assert.equal(g.volleyBufferTimer,.8);
  tick(g,1);
  assert.ok(g.canVolley&&g.airInput);
  for(let i=0;i<62&&!g.shots;i++)step(g,dt,{x:0,z:0,spinOffset:{x:.6,y:0}});
  assert.equal(g.shots,1);
  close(b.power,1);close(b.spin,.6);
  assert.equal(drain(g).filter(e=>e.type==='airHit').length,1);
  disposeMatch(g);
}
// The indicator must light before a high incoming ball enters the cylinder.
{
  const g=createMatch(true),p=g.players[0],b=g.ball;
  Object.assign(b,{x:p.x+9,z:p.z,y:5,vy:1,vx:-6});
  tick(g,1);
  assert.ok(b.y>3.8&&g.canVolley);
  disposeMatch(g);
}
for(const sprint of [false,true]){
  const g=createMatch(true),p=g.players[0],b=g.ball;
  Object.assign(b,{x:p.x+5.9,z:p.z,y:2});
  step(g,dt,{x:0,z:-1,sprint});
  assert.equal(g.canVolley,sprint);
  disposeMatch(g);
}
console.log('60 Hz kick tests OK');
