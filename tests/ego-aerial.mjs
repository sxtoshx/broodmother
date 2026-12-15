import * as R from '../ego/vendor/rapier.mjs';

import {initializeBallPhysics,createBallPhysics} from '../ego/BallPhysics.js?v=2026121604';
import {FIELD,createMatch,pass,feint,step,beginShot,endShot,disposeMatch,drain} from '../ego/core.mjs?v=2026121604';
import assert from 'node:assert/strict';
await initializeBallPhysics(R,FIELD);
const dt=1/120;

import {actionKind} from '../ego/AerialActionController.js';
import {range} from '../ego/VolleyDetector.js';
const aim={x:0,z:-1};
function setup(x,y,z,vy=0){
  const g=createMatch(true),p=g.players[0];
  Object.assign(g.ball,{x:p.x+x,y,z:p.z+z,vy});
  return g;
}
function tick(g,n,input){
  for(let i=0;i<n;i++)step(g,dt,input);
}
function shoot(g){
  beginShot(g,false,aim);
  endShot(g,aim);
}
assert.equal(actionKind(1.9,'pass',0),'VolleyKick');
assert.equal(actionKind(1.91,'pass',0),'Header');
assert.equal(actionKind(1.3,'shot',0),'BicycleKick');
assert.equal(actionKind(2.6,'shot',-1),'BicycleKick');
assert.equal(actionKind(1.29,'shot',1),'SideVolley');
for(const [x,y,z,vy,kind] of [
  [0,2.6,-2.5,1,'Header'],[2,2.1,1,1,'BicycleKick'],
  [0,1.1,-2.3,1,'SideVolley'],[0,2.1,-2.4,1,'VolleyKick']
]){
  const g=setup(x,y,z,vy);
  if(kind==='Header')pass(g,{...aim,lift:-.5});else shoot(g);
  step(g,dt);
  const p=g.players[0];
  assert.equal(p.aerial.kind,kind);
  assert.equal(p.aerial.duration,26/120);
  assert.equal(p.vy,0);
  assert.ok(p.y>0);
  tick(g,25);
  const d=Math.hypot(g.ball.x-p.x,g.ball.z-p.z);
  assert.ok(Math.abs(d-.8)<.001);
  assert.equal(g.ball.last,p);
  if(kind==='Header')assert.equal(g.shots,1);
  assert.equal(g.hitstop,kind==='Header'?0:.04);
  assert.ok(g.ball.vz<0);
  if(kind==='Header')assert.ok(g.ball.vy<0);
  tick(g,1);
  assert.equal(g.canVolley,false);
  tick(g,89);
  assert.equal(p.y,0);
  assert.equal(p.aerial,null);
  assert.equal(g.shots+g.passes,1);
  disposeMatch(g);
}
{
  const g=setup(5.7,2,0);
  tick(g,1);
  assert.equal(g.canVolley,false);
  g.effort=.5;tick(g,1);
  assert.equal(range(g,g.players[0]),6);
  assert.equal(g.canVolley,true);
  disposeMatch(g);
}
{
  const g=setup(11,2,0);
  shoot(g);tick(g,96);
  assert.equal(g.volleyBufferTimer,0);
  assert.equal(g.airInput,null);
  assert.equal(g.shots,0);
  disposeMatch(g);
}
{
  const g=setup(9,1.7,0,3.8);
  g.ball.vx=-12;g.ball.spin=.15;
  shoot(g);tick(g,1);
  assert.ok(g.canVolley);
  assert.ok(g.airInput);
  tick(g,88);
  assert.equal(g.shots,1);
  disposeMatch(g);
}
for(const closer of [true,false]){
  const g=setup(2.4,2.35,0,1),p=g.players[0],bot=g.players[3];
  Object.assign(bot,{active:true,x:g.ball.x+(closer?1.9:2.9),z:p.z});
  shoot(g);tick(g,1);
  assert.equal(g.contest.group.length,2);
  tick(g,25);
  assert.equal(g.ball.last,closer?bot:p);
  assert.equal(drain(g).filter(e=>e.type==='airHit').length,1);
  disposeMatch(g);
}
for(const combo of [false,true]){
  const g=setup(0,FIELD.ball,-.9),p=g.players[0];
  g.ball.owner=p;
  feint(g,'rainbow',aim,aim);
  if(combo)shoot(g);
  let peak=0;
  for(let i=0;i<80;i++){
    step(g,dt,{...aim,sprint:combo});
    peak=Math.max(peak,g.ball.y);
  }
  if(combo)assert.ok(drain(g).some(e=>e.type==='airHit'&&e.kind==='BicycleKick'));
  else assert.ok(Math.abs(peak-2.2)<.01);
  disposeMatch(g);
}
{
  const g=setup(0,FIELD.ball,-.9);
  g.ball.owner=g.players[0];
  assert.ok(pass(g,aim,aim,true));
  assert.ok(g.ball.vy>8&&g.ball.vz<0);
  tick(g,80);
  assert.ok(g.ball.y>3.5);
  disposeMatch(g);
}
console.log('Aerial OK');
