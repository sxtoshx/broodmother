const motionLimit=(n,a,b)=>Math.max(a,Math.min(b,n));
/** Arcade acceleration/deceleration (SI coordinates); a stationary input does not snap velocity to zero. */
export function movePlayer(p,dir,speed,dt,field){
  const k=1-Math.exp(-dt*(p.human?9.5:8));
  p.vx+=(dir.x*speed-p.vx)*k;
  p.vz+=(dir.z*speed-p.vz)*k;
  p.x=motionLimit(p.x+p.vx*dt,-field.x+.52,field.x-.52);
  p.z=motionLimit(p.z+p.vz*dt,-field.z+.38,field.z-.38);
  if(Math.abs(dir.x)+Math.abs(dir.z)>.001){p.fx=dir.x;p.fz=dir.z;}
}
const clipAliases={idle:['idle','stand'],run:['run','running','walk'],sprint:['sprint','run','running'],kick:['kick','shoot','strike'],tackle:['tackle','slide'],feint:['feint','dribble','dodge'],fall:['fall','down','knockdown']};
const namesFor=i=>[0x60baff,0x467be7,0xf5c951,0xf0486f,0xe64267,0xd95173][i]??0x60baff;
/** GLTF model wrapper: decoded template in, independent scene/mixer instance out. */
export class AnimatedPlayer {
  constructor(T,template,cloneSkeleton,world,{i=0,spider=false}={}){
    this.teamPaint=[];this.T=T;this.i=i;this.spider=spider;this.root=new T.Group();this.heading=0;this.forced=null;
    this.pose=new T.Group();this.root.add(this.pose);world.add(this.root);
    if(!template?.scene)throw new Error('Animated player GLB missing');
    this.model=cloneSkeleton(template.scene);this.pose.add(this.model);
    this.model.traverse(o=>{
      if(!o.isMesh)return;
      o.castShadow=true;o.receiveShadow=true;
      if(spider)return;
      const paint=m=>{
        const c=m.clone();
        if(c.color && /jersey|shirt|sockstripe|trimteam/i.test(m.name||'')){c.color.setHex(namesFor(i));this.teamPaint.push(c);}
        return c;
      };
      o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material);
    });
    this.mixer=new T.AnimationMixer(this.model);
    this.clips=new Map();const list=template.animations??[];
    for(const [name,aliases] of Object.entries(clipAliases)){
      const clip=aliases.map(a=>list.find(c=>c.name.toLowerCase()===a)).find(Boolean)
        ??aliases.map(a=>list.find(c=>c.name.toLowerCase().includes(a))).find(Boolean);
      if(clip)this.clips.set(name,clip);
    }
    const idle=list[0];if(!this.clips.has('idle')&&idle)this.clips.set('idle',idle);
    this.active=null;this.activeClip=null;this.play('idle');
  }
  setTeamTint(color){for(const material of this.teamPaint)material.color.setHex(color);return this.teamPaint.length;}
  play(name){
    const T=this.T,isAction=['kick','tackle','feint','fall'].includes(name);
    const clip=this.clips.get(name)??((name==='sprint')?this.clips.get('run'):null)??this.clips.get('idle');
    if(!clip||name===this.active)return;
    const action=this.mixer.clipAction(clip),before=this.action;
    if(before===action){if(!isAction){this.active=name;return;}}
    else if(before)before.fadeOut(.13);
    action.enabled=true;action.clampWhenFinished=isAction;
    action.setLoop(isAction?T.LoopOnce:T.LoopRepeat,isAction?1:Infinity).reset().setEffectiveWeight(1).setEffectiveTimeScale(1).fadeIn(.115).play();
    this.action=action;this.active=name;this.activeClip=clip;
  }
  trigger(name,duration=.40){this.forced={name,left:duration};if(name===this.active)this.active=null;this.play(name);}
  update(p,time,dt){
    this.root.visible=!!p.active;if(!p.active)return;
    this.root.position.set(p.x,0,p.z);
    const faced=Math.atan2(p.fx,p.fz),delta=faced-this.heading;
    this.heading+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*18));
    this.root.rotation.y=this.heading;
    const e=p.effect, progress=e?1-e.left/e.duration:0,v=Math.hypot(p.vx,p.vz);
    if(this.forced){this.forced.left-=dt;if(this.forced.left<=0)this.forced=null;}
    const name=p.down>0?'fall':e?.kind==='slide'?'tackle':e&&['roulette','fake','rainbow'].includes(e.kind)?'feint':this.forced?.name??(v>8.85?'sprint':v>.52?'run':'idle');
    this.play(name);
    if((name==='run'||name==='sprint')&&this.action)this.action.setEffectiveTimeScale(motionLimit(v/(name==='run'?6.6:10),.57,1.42));
    const fall=p.down>0&&!this.clips.has('fall'),slide=e?.kind==='slide'&&!this.clips.has('tackle'),roulette=e?.kind==='roulette',flick=e?.kind==='rainbow';
    // Root displacement is controlled by match physics. Mixers only animate the pose.
    this.pose.position.y=fall?.31:slide?.20:flick?Math.sin(progress*Math.PI)*.52:0;
    this.pose.rotation.x=fall?Math.min(1,p.down*5)*1.44:slide?1.14:0;
    this.pose.rotation.y=roulette?progress*Math.PI*2*e.side:0;
    this.pose.rotation.z=e?.kind==='fake'?Math.sin(progress*Math.PI)*e.side*.31:0;
    this.mixer.update(dt);
  }
  dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.model);this.root.removeFromParent();}
}
