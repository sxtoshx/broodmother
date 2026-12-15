const rigClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class CameraRig {
  constructor(T,camera,field){
    this.T=T;this.camera=camera;this.field=field;this.anchor=new T.Vector3();this.look=new T.Vector3();this.eye=new T.Vector3();this.smoothedLook=new T.Vector3();
    this.reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
    this.ready=false;this.speedBlend=0;this.impulse=0;this.phase=0;
  }
  snap(){this.ready=false;this.speedBlend=this.impulse=0;}
  hit(power){this.impulse=Math.max(this.impulse,rigClamp(power,0,.19));}
  frame(g,dt,{mode,yaw,pitch}){
    const p=g.players[0],cam=this.camera,T=this.T,k=this.ready?1-Math.exp(-dt*(mode==='playing'?38:13)):1;
    const fast=mode==='playing'&&!p.intercept?rigClamp((Math.hypot(p.vx,p.vz)-7.3)/4.3,0,1):0;
    this.speedBlend+=(fast-this.speedBlend)*(1-Math.exp(-dt*8));
    const base=cam.aspect<1?68:59;
    const nf=cam.fov+(base+this.speedBlend*5+(mode==='playing'&&!p.down?(g.burst||0)*22:0)-cam.fov)*(1-Math.exp(-dt*8));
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
      const distance=6.4+near+this.speedBlend*.24;
      this.eye.set(this.anchor.x-fx*distance+rx*jitter,4.05+pitch*.45+Math.cos(this.phase*.84)*this.impulse*.38,this.anchor.z-fz*distance+rz*jitter);
      this.look.set(this.anchor.x+fx*11,2.02+pitch*9,this.anchor.z+fz*11);
      const outside=Math.max(Math.abs(this.eye.x)-this.field.x,Math.abs(this.eye.z)-this.field.z);
      const blend=rigClamp((outside+1.6)/5,0,1);
      const lift=blend*blend*(3-2*blend);
      this.eye.x+=fx*lift*(distance-3.85);
      this.eye.z+=fz*lift*(distance-3.85);
      this.eye.y+=lift*1.65;
      this.look.x-=fx*lift*8.6;
      this.look.z-=fz*lift*8.6;
      this.look.y-=lift*(1.55+pitch*6);
      cam.position.copy(this.eye);cam.lookAt(this.look);
    }
    this.ready=true;
    return {motionX:0,motionY:0};
  }
}
