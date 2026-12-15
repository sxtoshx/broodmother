import assert from 'node:assert/strict';
import * as R from '../ego/vendor/rapier.mjs';
import {createMatch,disposeMatch,activate,drain,pass,step,endShot,FIELD} from '../ego/core.mjs';
import {initializeBallPhysics,PHYSICS_STEP as dt} from '../ego/BallPhysics.js?v=2026121604';
await initializeBallPhysics(R,FIELD);
const aim={x:0,z:-1};
function setup(heroId){
  const g=createMatch(true,{heroId}),p=g.players[0],b=g.ball;
  g.players[5].active=false;
  Object.assign(p,{x:0,z:0});Object.assign(b,{x:0,z:-2});
  const tick=n=>{for(let i=0;i<n;i++)step(g,dt,{x:0,z:0});};
  const shot=()=>{g.charging=true;g.charge=1;assert.ok(endShot(g,aim));};
  const ult=()=>{g.ultimate=100;assert.ok(activate(g,aim));assert.ok(!activate(g,aim));};
  return {g,p,b,tick,shot,ult};
}
{
  const {g,p,b,tick,shot}=setup('invoker');
  tick(60);assert.equal(g.ultimate,0);
  b.z=-.8;tick(1);assert.equal(g.ultimate,10);
  pass(g,aim);assert.equal(g.ultimate,25);
  Object.assign(b,{last:g.players[3],z:-.8,vz:0});tick(1);
  assert.equal(g.ultimate,50);
  p.z=-24;b.z=-25;shot();tick(6);
  assert.equal(g.ultimate,100);
  assert.equal(drain(g).filter(e=>e.type==='ultimateReady').length,1);
  disposeMatch(g);
}
for(const save of [false,true]){
  const {g,p,b,tick,shot}=setup('invoker');
  g.players[5].active=save;
  p.z=-21;b.z=-22;b.owner=p;
  shot();tick(save?4:12);
  assert.equal(g.ultimate,save?20:60);
  disposeMatch(g);
}
{
  const {g,b,tick,ult}=setup('invoker');
  ult();tick(32);assert.equal(b.vz,0);tick(1);assert.ok(b.vz< -48);
  tick(181);assert.ok(!g.effects['Chaos Meteor']);disposeMatch(g);
}
{
  const {g,b,ult}=setup('antimage');
  b.z=-6;ult();assert.equal(b.vz,-38);disposeMatch(g);
}
{
  const {g,p,b,tick,shot,ult}=setup('pudge');
  b.z=-4;ult();tick(1);assert.equal(b.owner,p);shot();assert.ok(b.vz< -56);
  tick(4);assert.equal(b.owner,null);assert.equal(b.power,1);disposeMatch(g);
}
{
  const {g,b,ult}=setup('earthshaker');
  Object.assign(b,{vx:5,vy:2,vz:24,y:1.2});ult();
  assert.equal(Math.hypot(b.vx,b.vz),0);assert.ok(b.vy>6);disposeMatch(g);
}
