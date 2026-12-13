const rigClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class CameraRig {
  constructor(T,camera,field){
    this.T=T;this.camera=camera;this.field=field;this.anchor=new T.Vector3();this.look=new T.Vector3();this.eye=new T.Vector3();this.smoothedLook=new T.Vector3();
    this.reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
    this.ready=false;this.prevYaw=0;this.prevPitch=0;this.prevMode='';this.blurX=0;this.blurY=0;this.impulse=0;this.phase=0;
  }
  snap(){this.ready=false;this.blurX=this.blurY=this.impulse=0;}
  hit(power){this.impulse=Math.max(this.impulse,rigClamp(power,0,.19));}
  frame(g,dt,{mode,yaw,pitch}){
    const p=g.players[0],cam=this.camera,T=this.T,k=this.ready?1-Math.exp(-dt*13):1;
    const fast=mode==='playing'?rigClamp((Math.hypot(p.vx,p.vz)-7.3)/4.3,0,1):0;
    const base=cam.aspect<1?68:59;
    const nf=cam.fov+(base+fast*8.6-cam.fov)*(1-Math.exp(-dt*8));
    if(Math.abs(nf-cam.fov)>.025){cam.fov=nf;cam.updateProjectionMatrix();}
    this.phase+=dt*41;this.impulse*=Math.exp(-dt*18);
    if(mode==='menu'){
      const drift=this.reducedMotion.matches?0:Math.sin(performance.now()*.0003)*.65;
      this.eye.set(p.x+2.65+drift,2.4,p.z-5.8);
      this.look.set(p.x+(cam.aspect<1?.18:1.04),1.18,p.z-.14);
      cam.position.lerp(this.eye,k);this.smoothedLook.lerp(this.look,k);cam.lookAt(this.smoothedLook);
    }else{
      const fx=Math.sin(yaw),fz=-Math.cos(yaw),near=Math.min(1,cam.aspect)*.9;
      this.anchor.x+=(p.x-this.anchor.x)*k;this.anchor.z+=(p.z-this.anchor.z)*k;
      const rx=-fz,rz=fx;
      const jitter=mode==='playing'?Math.sin(this.phase)*this.impulse:0;
      const distance=6.4+near+fast*.70;
      this.eye.set(this.anchor.x-fx*distance+rx*jitter,4.05+pitch*.45+Math.cos(this.phase*.84)*this.impulse*.38,this.anchor.z-fz*distance+rz*jitter);
      this.look.set(this.anchor.x+fx*11,2.02+pitch*9,this.anchor.z+fz*11);
      cam.position.copy(this.eye);cam.lookAt(this.look);
    }
    const moving=mode==='playing'&&this.prevMode===mode;
    this.blurX+=(rigClamp(moving?(yaw-this.prevYaw)*.2:0,-.012,.012)-this.blurX)*.37;
    this.blurY+=(rigClamp(moving?(this.prevPitch-pitch)*.16:0,-.008,.008)-this.blurY)*.37;
    this.prevYaw=yaw;this.prevPitch=pitch;this.prevMode=mode;this.ready=true;
    return {motionX:this.blurX,motionY:this.blurY};
  }
}
