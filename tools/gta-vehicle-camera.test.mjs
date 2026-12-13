import test from 'node:test';
import assert from 'node:assert/strict';
import {newVehicleCamera,mouseVehicleCamera,updateVehicleCamera,avoidVehicleWall} from '../js/gta-vehicle-camera.mjs';

test('chase crosses the angle seam by the short route and eases back behind the car', () => {
  const view=newVehicleCamera(3.12,10);
  updateVehicleCamera(view,-3.12,13,1/60,false);
  assert.ok(Math.abs(view.follow+3.12)<.06);
  for(let i=0;i<80;i++)updateVehicleCamera(view,-3.12,13,1/60,false);
  assert.ok(Math.abs(view.follow+3.12)<.005 && view.distance>12.98);
});
test('driver look is local and bounded, third-person can orbit right around', () => {
  const view=newVehicleCamera(0,10);
  mouseVehicleCamera(view,3,2,true);
  assert.deepEqual([view.yaw,view.pitch],[-1.47,.7]);
  const worldLook=heading=>heading+view.yaw;
  assert.ok(Math.abs(worldLook(1.3)-worldLook(.1)-1.2)<1e-8);
  mouseVehicleCamera(view,1,1,false);
  assert.ok(view.yaw < -2);
});
test('manual look is not erased by steering and recenters after release signal', () => {
  const view=newVehicleCamera(0,10);
  mouseVehicleCamera(view,-.75,.3,false);
  updateVehicleCamera(view,.6,10,.05,false);
  assert.deepEqual([view.yaw,view.pitch],[.75,.3]);
  for(let i=0;i<60;i++)updateVehicleCamera(view,.6,10,1/60,true);
  assert.ok(Math.abs(view.yaw)<.02 && Math.abs(view.pitch)<.02);
});
test('wall avoidance pulls in immediately and recovers without snapping out', () => {
  const view=newVehicleCamera(0,10);
  assert.equal(avoidVehicleWall(view,.35,1/60),.35);
  const resumed=avoidVehicleWall(view,1,1/60);
  assert.ok(resumed > .35 && resumed < .45);
});
