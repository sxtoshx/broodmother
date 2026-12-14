// Pointer Lock can fail asynchronously, including on the first click after Esc.
export function setupMouseLook(doc,pitch,{playing,move,pause,notify,charging,cancel}){
  let pending=false,locked=false,mouseShot=false;
  const captured=()=>doc.pointerLockElement===pitch;
  function failed(){
    if(!pending||captured())return;
    pending=false;
    if(playing())notify('КЛИК ПО ПОЛЮ · ЗАХВАТИТЬ МЫШЬ',2);
  }
  function request(){
    if(!playing()||pending||captured()||!pitch.requestPointerLock)return;
    pending=true;
    try{pitch.requestPointerLock()?.catch(failed);}catch{failed();}
  }
  doc.addEventListener('pointerlockerror',failed);
  doc.addEventListener('pointerlockchange',()=>{
    pending=false;
    const wasLocked=locked;
    locked=captured();
    if(locked&&!playing())doc.exitPointerLock();
    if(!locked&&wasLocked&&playing())pause();
  });
  // A browser can deliver both streams for one motion, or only one of them.
  // Consume one stream per frame, never sum the two copies.
  let px=0,py=0,mx=0,my=0,hasPointer=false;
  function clear(){px=py=mx=my=0;hasPointer=false;}
  function flush(){
    const dx=hasPointer?px:mx,dy=hasPointer?py:my;
    clear();
    if(playing()&&(dx||dy))move(dx,dy);
  }
  function collect(e){
    if(!playing()||e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)return;
    if(mouseShot&&!(e.buttons&1)){
      mouseShot=false;clear();
      if(charging())cancel();
    }
    if(!captured()&&!mouseShot&&!pitch.contains(e.target))return;
    const dx=e.movementX||0,dy=e.movementY||0;
    if(!dx&&!dy)return;
    if(e.type==='pointermove'){px+=dx;py+=dy;hasPointer=true;}
    else{mx+=dx;my+=dy;}
  }
  doc.addEventListener('mousemove',collect,{capture:true,passive:true});
  doc.addEventListener('pointermove',collect,{capture:true,passive:true});
  return {request,flush,
    begin(){flush();mouseShot=true;request();},
    release(){flush();mouseShot=false;},
    reset(){clear();mouseShot=false;pending=false;if(captured())doc.exitPointerLock();}};
}
