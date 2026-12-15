import assert from 'node:assert/strict';
import * as R from '../ego/vendor/rapier.mjs';
import {initializeBallPhysics,PHYSICS_STEP} from '../ego/BallPhysics.js?v=2026121604';
import {FIELD,createMatch,disposeMatch,endShot,pass,tackle,step,drain} from '../ego/core.mjs';
import {heroes,positions} from '../ego/Draft.mjs';

await initializeBallPhysics(R,FIELD);
const aim={x:0,z:-1};
for(const hero of heroes)for(const [positionId] of positions){
  const g=createMatch(false,{heroId:hero.id,positionId});
  assert.equal(g.heroId,hero.id);
  assert.equal(g.positionId,positionId);
  assert.equal(g.players[0].keeper,positionId==='goalkeeper');
  assert.equal(g.players.filter(p=>p.team===0&&p.keeper).length,1);
  for(let i=0;i<60;i++)step(g,PHYSICS_STEP);
  assert.ok(g.players.every(p=>Number.isFinite(p.x+p.z)));
  disposeMatch(g);
}
function measure(positionId,action){
  const g=createMatch(false,{heroId:'antimage',positionId});
  const p=g.players[0],b=g.ball;
  Object.assign(b,{owner:p,x:p.x,z:p.z-.9});
  try{
    if(action==='shot'){
      g.charge=.6;
      g.charging=true;
      assert.ok(endShot(g,aim));
      return Math.hypot(b.vx,b.vy,b.vz);
    }
    if(action==='pass'){
      assert.ok(pass(g,aim));
      return -b.vz;
    }
    if(action==='tackle'){
      Object.assign(b,{owner:null,z:p.z-2.06});
      return tackle(g,aim);
    }
    Object.assign(b,{owner:null,x:p.x+1.12,z:p.z-.5,vz:19});
    step(g,PHYSICS_STEP);
    return drain(g).some(e=>e.type==='save');
  }finally{disposeMatch(g);}
}
assert.ok(Math.abs(measure('striker','shot')/measure(null,'shot')-1.10)<1e-5);
assert.ok(Math.abs(measure('midfielder','pass')/measure(null,'pass')-1.08)<1e-5);
assert.equal(measure('defender','tackle'),true);
assert.equal(measure(null,'tackle'),false);
assert.equal(measure('goalkeeper','save'),true);
