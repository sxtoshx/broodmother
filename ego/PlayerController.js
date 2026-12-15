import {AnimationController} from './AnimationController.js?v=2026121405';
const motionLimit=(n,a,b)=>Math.max(a,Math.min(b,n));
/** Arcade acceleration/deceleration (SI coordinates); a stationary input does not snap velocity to zero. */
export function movePlayer(p,dir,speed,dt,field){
  const k=1-Math.exp(-dt*(p.human ? 22 : 8));
  p.vx+=(dir.x*speed-p.vx)*k;
  p.vz+=(dir.z*speed-p.vz)*k;
  p.x=motionLimit(p.x+p.vx*dt,-field.x+.52,field.x-.52);
  p.z=motionLimit(p.z+p.vz*dt,-field.z+.38,field.z-.38);
  if(Math.abs(dir.x)+Math.abs(dir.z)>.001){p.fx=dir.x;p.fz=dir.z;}
}
const namesFor=i=>[0x60baff,0x467be7,0xf5c951,0xf0486f,0xe64267,0xd95173][i]??0x60baff;
export class AnimatedPlayer {
  constructor(T,template,cloneSkeleton,world,{i=0,spider=false}={}){
    this.teamPaint=[];this.T=T;this.i=i;this.spider=spider;this.root=new T.Group();this.heading=0;this.forced=null;
    this.pose=new T.Group();this.root.add(this.pose);world.add(this.root);
    if(!template?.scene)throw new Error('Animated player missing');
    this.model=cloneSkeleton(template.scene);this.pose.add(this.model);
    this.model.traverse(o=>{
      if(!o.isMesh)return;
      o.castShadow=true;o.receiveShadow=true;
      if(spider)return;
      const paint=m=>{
        const c=m.clone();
        if(c.color && /Ch02_Cloth|jersey|shirt|sockstripe|trimteam/i.test(m.name||'')){c.color.setHex(namesFor(i));this.teamPaint.push(c);}
        return c;
      };
      o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material);
    });
    const Controller=template.Controller??AnimationController;
    this.animation=new Controller(T,this.model,template.animations);
  }
  setTeamTint(color){for(const material of this.teamPaint)material.color.setHex(color);return this.teamPaint.length;}
  trigger(name,duration=.4){this.animation.trigger(name,duration);}
  update(p,time,dt,sprint=false){
    this.root.visible=!!p.active;if(!p.active)return;
    this.root.position.set(p.x,0,p.z);
    const moving=!this.spider&&!this.animation.forced&&!p.aerial&&!p.intercept&&Math.hypot(p.vx,p.vz)>=.5;
    const faced=moving?Math.atan2(p.vx,p.vz):Math.atan2(p.fx,p.fz),delta=faced-this.heading;
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*(p.intercept||p.aerial?34:p.human?29:18)));
    this.heading+=turn;
    this.root.rotation.y=this.heading;
    this.animation.update(p,this.pose,dt,dt?turn/dt:0,sprint);
  }
  dispose(){this.animation.dispose();this.root.removeFromParent();}
}
