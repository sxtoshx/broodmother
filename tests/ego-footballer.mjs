import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../ego/vendor/three.module.min.js';
import {cloneSkeleton} from '../ego/vendor/three-gltf.mjs';
import {AnimatedPlayer} from '../ego/PlayerController.js';
import {loadFootballer} from '../ego/Footballer.mjs';

globalThis.ProgressEvent=Event;
globalThis.window=globalThis;
globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
globalThis.fetch=async request=>new Response(await readFile(new URL(request.url)));
const template=await loadFootballer();
const box=new T.Box3().setFromObject(template.scene,true);
assert.ok(Math.abs(box.min.y)<.00001);
assert.ok(Math.abs(box.max.y-1.8)<.00001);
const world=new T.Group();
const avatar=new AnimatedPlayer(T,template,cloneSkeleton,world);
const other=new AnimatedPlayer(T,template,cloneSkeleton,world,{i:3});
const controller=avatar.animation;
assert.equal(controller.actions.size,6);
assert.notEqual(controller.mixer,other.animation.mixer);
assert.notEqual(controller.spine,other.animation.spine);
assert.equal(avatar.setTeamTint(0x00f0ff),1);
avatar.model.traverse(o=>{if(o.isMesh)assert.ok(o.castShadow&&o.receiveShadow);});
const p={active:true,human:true,x:0,z:0,fx:0,fz:1,vx:0,vz:0};
function frames(n,sprint=false){
  for(let i=0;i<n;i++)avatar.update(p,0,1/60,sprint);
  world.updateMatrixWorld(true);
  return controller.current.getClip().name;
}
assert.equal(frames(15),'idle');
assert.ok(Math.abs(new T.Box3().setFromObject(controller.shoes,true).min.y)<.01);
p.vz=.49;
assert.equal(frames(1),'idle');
p.vz=3;
assert.equal(frames(12),'run');
const rate=controller.current.timeScale;
p.vz=6;
assert.equal(frames(12),'run');
assert.equal(controller.current.timeScale,rate*2);
assert.equal(frames(12,true),'sprint');
assert.equal(controller.current.getEffectiveWeight(),1);
for(const name of ['kick','tackle']){
  avatar.trigger(name,.4);
  assert.equal(frames(12),name);
  assert.equal(controller.current.loop,T.LoopOnce);
  assert.equal(frames(16),'run');
}
p.aerial={kind:'BicycleKick',elapsed:.3,duration:.3};
p.y=.38;
avatar.trigger('BicycleKick',.62);
assert.equal(frames(10),'bicycle');
assert.equal(controller.current.loop,T.LoopOnce);
assert.equal(controller.current.time,.8);
p.aerial=null;
p.vz=p.y=0;
assert.equal(frames(45),'idle');
avatar.dispose();
other.dispose();
