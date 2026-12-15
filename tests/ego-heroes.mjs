import {HeroModelLoader} from '../ego/HeroModelLoader.js';
import {heroes} from '../ego/Draft.mjs';
import {loadFootballer} from '../ego/Footballer.mjs';
import {AnimatedPlayer} from '../ego/PlayerController.js';
import {cloneSkeleton} from '../ego/vendor/three-gltf.mjs';
import * as T from '../ego/vendor/three.module.min.js';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

globalThis.self=globalThis.window=globalThis;
globalThis.ProgressEvent=Event;
globalThis.createImageBitmap=async()=>({width:1,height:1});
globalThis.document={
  createElementNS:()=>({addEventListener(){},removeEventListener(){}}),
  createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})
};
const fetchBlob=globalThis.fetch;
globalThis.fetch=async (request,options)=>{
  if(String(request.url??request).startsWith('blob:'))return fetchBlob(request,options);
  if(request.url.endsWith('fixture.fbx'))return new Response(await readFile(new URL('../ego/assets/mixamo/player.fbx',import.meta.url)));
  if(/(absent|fixture)\./.test(request.url))return new Response(null,{status:404});
  return new Response(await readFile(new URL(request.url)));
};
const template=await loadFootballer();
const world=new T.Group();
const actor=new AnimatedPlayer(T,template,cloneSkeleton,world);
const loader=new HeroModelLoader(template.scene,m=>m.userData.rim=true);
loader.select(actor,heroes[0]);
for(const hero of [...heroes.slice(1),heroes[0],{...heroes[0],id:'fixture'},{...heroes[0],id:'absent'}]){
  loader.select(actor,hero);
  const ready=loader.load(hero);
  assert.equal(ready,loader.load(hero));
  await ready;
  await loader.load(heroes[0]);
  assert.equal(actor.root.userData.heroStatus,hero.id==='absent'?'fallback':'ready');
  assert.equal(actor.model.visible,false);
  const p={active:true,human:true,x:1,z:4,fx:0,fz:-1,vx:0,vz:0};
  const instance=loader.active.group;
  assert.equal(instance.parent,actor.pose);
  const seen=new Set();
  for(const name of ['idle','run','sprint','kick','bicycle','tackle']){
    p.vz=name==='run'?-5:name==='sprint'?-10:0;
    if(['kick','bicycle','tackle'].includes(name))actor.trigger(name,.5);
    for(let i=0;i<7;i++){
      actor.update(p,0,.04);
      loader.update(actor,p);
      world.updateMatrixWorld(true);
      seen.add(actor.animation.current.getClip().name);
    }
    instance.traverse(n=>{
      assert.ok(n.matrixWorld.elements.every(Number.isFinite));
      if(n.isMesh)assert.ok(n.castShadow&&n.receiveShadow&&n.material.userData.rim);
    });
  }
  assert.equal(seen.size,6);
  actor.animation.forced=null;
}
loader.select(null,null);
assert.ok(actor.model.visible);
actor.dispose();
