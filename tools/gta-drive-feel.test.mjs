import test from 'node:test';
import assert from 'node:assert/strict';
import {drivingCues,tyreSurface,tyreTracks} from '../js/gta-drive-feel.mjs';

test('speed cue appears only above city speeds and saturates',()=>{
  assert.equal(drivingCues(20,32,1,false,0).speed,0);
  assert.ok(drivingCues(29,32,1,false,0).speed>.5);
  assert.equal(drivingCues(65,65,1,false,0).speed,1);
});
test('only moving handbrake makes skid; side slip intensifies it',()=>{
  assert.equal(drivingCues(0,32,1,true,2).skid,0);
  assert.equal(drivingCues(28,32,-1,false,6).skid,0);
  assert.ok(drivingCues(16,32,0,true,5).skid>drivingCues(16,32,0,true,0).skid);
});
test('engine strain needs speed near the cap and sustained gas',()=>{
  assert.equal(drivingCues(12,32,1,false,0).strain,0);
  assert.equal(drivingCues(32,32,0,false,0).strain,0);
  assert.equal(drivingCues(32,32,-1,false,0).load,0);
  assert.equal(drivingCues(32,32,1,false,0).strain,1);
  assert.equal(drivingCues(32,46,1,false,0).strain,0);
});
test('paired tracks stick to slope, do not connect across cars, recycle and expire',()=>{
  const t=tyreTracks((x,z)=>1+z*.01);
  const c={heading:0,pos:{x:0,z:0}};
  t.mark(c,.8,0);
  c.pos.z=.9;t.mark(c,.8,.2);t.update(.2);
  assert.equal(t.mesh.geometry.drawRange.count,12);
  const a=t.mesh.geometry.attributes.position.array;
  assert.ok(a[0]>0 && a[18]<0);
  assert.ok(Math.abs(a[1]-(1.115+a[2]*.01))<.00001);
  assert.equal(t.mesh.visible,true);
  t.mark({...c},.8,.3);
  assert.equal(t.mesh.geometry.drawRange.count,12);
  t.mark(c,.8,.6);
  for(let i=0;i<200;i++){c.pos.z+=.48;t.mark(c,.8,.8+i*.1);}
  assert.equal(t.mesh.geometry.drawRange.count,160*12);
  t.update(44);
  assert.equal(t.mesh.visible,false);
  t.clear(); assert.equal(t.mesh.geometry.drawRange.count,0);
});

test('winter surface uses rear wheel contact, including the edge of the road',()=>{
  const car={heading:0,pos:{x:0,z:0}};
  const road=(x,z,pad)=>Math.abs(x)<=4+pad;
  assert.equal(tyreSurface(car,true,road),'asphalt');
  car.pos.x=5;
  assert.equal(tyreSurface(car,true,road),'asphalt');
  car.pos.x=5.5;
  assert.equal(tyreSurface(car,true,road),'snow');
  assert.equal(tyreSurface(car,false,road),'asphalt');
});

test('winter ruts remain visible longer and stop at a season change',()=>{
  const t=tyreTracks(()=>1), c={heading:0,pos:{x:0,z:0}};
  t.setWinter(true);t.mark(c,.25,0);
  c.pos.z=1.1;t.mark(c,.25,.1);t.update(27);
  assert(t.mesh.visible);
  assert.equal(t.mesh.geometry.drawRange.count,12);
  t.update(53);assert(!t.mesh.visible);
  t.setWinter(false);assert.equal(t.mesh.geometry.drawRange.count,0);
});
