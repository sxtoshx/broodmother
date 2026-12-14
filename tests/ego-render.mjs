import assert from 'node:assert/strict';
import * as T from '../ego/vendor/three.module.min.js';
import {pitchEffects} from '../ego/PitchEffects.js';
import {stadiumLights} from '../ego/StadiumLights.js';
import {turfDetail} from '../ego/TurfDetail.js';
import {createPostFX} from '../ego/postfx.mjs';

// Canvas calls are immaterial for the scene graph and buffer checks.
globalThis.document={createElement:()=>({getContext:()=>({
  fillRect(){},createRadialGradient:()=>({addColorStop(){}})
})})};
const scene=new T.Scene(),camera=new T.PerspectiveCamera();
camera.position.set(1,4,8);
const lighting=stadiumLights(scene,true);
const spots=scene.children.filter(o=>o.isSpotLight);
assert.equal(spots.length,4);
for(const light of spots){
  assert.ok(light.castShadow);
  assert.equal(light.shadow.mapSize.x,2048);
  assert.equal(light.shadow.bias,-.0005);
  light.shadow.needsUpdate=false;
}
lighting.update(true);
assert.equal(spots.filter(l=>l.shadow.needsUpdate).length,1);
assert.equal(scene.fog.density,.008);
const grass=turfDetail(scene,17,27);
assert.equal(grass.geometry.instanceCount,32000);
const field=new T.Scene(),fx=pitchEffects(field);
const g={players:[{x:0,z:0,fx:0,fz:-1,vx:0,vz:-11}],ball:{x:0,y:.6,z:0,vx:0,vy:0,vz:-32,power:1},burst:.25};
for(let i=0;i<20;i++){g.ball.z-=32/60;fx.update(g,camera,1/60);}
const ribbon=field.children.find(o=>o.isMesh);
assert.ok(ribbon.visible&&ribbon.geometry.drawRange.count>=60);
assert.ok(ribbon.geometry.attributes.position.array.every(Number.isFinite));
assert.ok(field.children.some(s=>s.isSprite&&s.visible));
g.ball.vz=g.players[0].vz=0;
for(let i=0;i<40;i++)fx.update(g,camera,1/60);
assert.ok(field.children.every(o=>!o.visible));
const renderer={extensions:{has:()=>false}};
assert.equal(createPostFX(T,renderer,field,camera).available,false);
assert.equal(renderer.toneMappingExposure,1.25);
console.log('Stadium lights, turf, trail, dust and fallback OK');
