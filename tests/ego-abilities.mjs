import assert from 'node:assert/strict';
import * as R from '../ego/vendor/rapier.mjs';
import {createMatch,disposeMatch,castAbility,FIELD,step,endShot} from '../ego/core.mjs';
import {initializeBallPhysics,PHYSICS_STEP as dt} from '../ego/BallPhysics.js?v=2026121604';
import {abilities} from '../ego/HeroAbilitySystem.js';
await initializeBallPhysics(R,FIELD);
const aim={x:0,z:-1};
function setup(heroId){
  const g=createMatch(true,{heroId});
  const p=g.players[0],b=g.ball;
  Object.assign(p,{x:0,z:0});
  Object.assign(b,{x:0,z:-3});
  const tick=n=>{for(let i=0;i<n;i++)step(g,dt,{x:0,z:0,facing:aim});};
  const cast=i=>{
    assert.ok(castAbility(g,i,aim,aim,{x:0,z:-3}));
    assert.equal(g.cooldowns[i],g.clock+abilities[heroId][i][1]);
    assert.ok(!castAbility(g,i,aim));
  };
  return {g,p,b,tick,cast};
}
{
  const {g,b,tick,cast}=setup('invoker');
  cast(0);let max=0;
  for(let i=0;i<60;i++){tick(1);max=Math.max(max,b.y);}
  assert.ok(Math.abs(max-2.6)<.04,String(max));
  assert.ok(b.ballSpin.y>10);
  disposeMatch(g);
}
{
  const {g,b,tick,cast}=setup('invoker');
  cast(1);tick(35);assert.equal(b.vz,0);tick(1);assert.ok(b.vz< -37);
  disposeMatch(g);
}
{
  const {g,p,b,tick,cast}=setup('antimage');
  p.z=-25;cast(0);assert.equal(p.z,-FIELD.z+.38);p.z=0;
  b.z=-1.7;b.vz=20;cast(1);tick(1);assert.ok(Math.abs(b.vz+26)<.3);
  tick(1);assert.ok(b.vz> -27);
  disposeMatch(g);
}
{
  const {g,p,b,tick,cast}=setup('pudge');
  b.z=-11.9;cast(0);tick(65);assert.equal(b.owner,p);
  disposeMatch(g);
}
{
  const {g,b,tick,cast}=setup('pudge');
  b.z=-2;b.vx=5;cast(1);tick(12);assert.ok(b.vx<3);tick(168);assert.ok(!g.effects.Rot);
  disposeMatch(g);
}
{
  const {g,b,tick,cast}=setup('earthshaker');
  b.z=-1.5;b.vz=-22;cast(0);tick(5);assert.ok(b.vz>10,String(b.vz));
  tick(175);assert.ok(!g.effects.Fissure);
  Object.assign(b,{owner:null,x:0,y:.32,z:-1.6,vz:-22});tick(6);assert.ok(b.z< -3);
  disposeMatch(g);
}
{
  const {g,b,cast}=setup('earthshaker');
  b.z=-1.8;cast(1);g.charge=1;g.charging=true;
  assert.ok(endShot(g,aim));assert.ok(b.vz< -56);
  assert.ok(!g.effects['Enchant Totem']);disposeMatch(g);
}
{
  const {g,p,b,tick,cast}=setup('earthshaker');
  p.keeper=true;
  Object.assign(b,{x:0,z:-4,y:1.7,vy:2});
  cast(1);
  g.airInput={button:'shot',camera:aim,aim,charge:1};
  g.volleyBufferTimer=.8;
  tick(1);
  assert.ok(p.aerial?.enchanted);
  assert.ok(!g.effects['Enchant Totem']);
  disposeMatch(g);
}
{
  const {g,b,tick,cast}=setup('earthshaker');
  b.z=-6;cast(0);cast(1);
  Object.assign(b,{z:-26.9,vz:-25});
  tick(1);
  assert.equal(g.score[0],1);
  assert.deepEqual(g.effects,{});
  assert.ok(!castAbility(g,0,aim));
  tick(720);
  assert.ok(castAbility(g,0,aim));
  disposeMatch(g);
}
