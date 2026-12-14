import assert from 'node:assert/strict';
import {setupMouseLook} from '../ego/MouseLook.js';
const doc=new EventTarget();
let requests=0,notice=0,pauses=0,charge=false,x=0;
const pitch={requestPointerLock(){requests++;},contains:()=>true};
const mouse=setupMouseLook(doc,pitch,{playing:()=>true,pause:()=>pauses++,
  move:dx=>x+=dx,notify:()=>notice++,charging:()=>charge,cancel:()=>charge=false});
function emit(type,buttons=0){
  doc.dispatchEvent(Object.assign(new Event(type),{buttons,movementX:5,movementY:0,pointerType:'mouse'}));
}
mouse.request();
emit('pointerlockerror');
assert.equal(notice,1);
mouse.request();
assert.equal(requests,2);
doc.pointerLockElement=pitch;
emit('pointerlockchange');
for(let i=0;i<100;i++){emit('pointermove');emit('mousemove');}
mouse.flush();assert.equal(x,500);
mouse.begin();charge=true;
emit('pointermove',1);emit('mousemove',1);
mouse.flush();assert.equal(x,505);
emit('mousemove');
assert.equal(charge,false);
mouse.flush();assert.equal(x,510);
// Alternate missing mousemove and missing pointermove for 30 frames each.
for(let i=0;i<60;i++){
  emit(i<30?'pointermove':'mousemove');
  mouse.flush();
  assert.equal(x,515+i*5);
}
mouse.flush();
assert.equal(x,810);
doc.pointerLockElement=null;
emit('pointerlockchange');
assert.equal(pauses,1);
console.log('Mouse OK');
