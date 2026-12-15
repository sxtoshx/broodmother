import * as T from './vendor/three.module.min.js';
import {FBXLoader} from './vendor/loaders/FBXLoader.js';

const names=['idle','run','sprint','kick','bicycle','tackle'];
const loops=new Set(names.slice(0,3));
const clamp=T.MathUtils.clamp;
const aliases={BicycleKick:'bicycle',SlideTackle:'tackle',Dive:'tackle',Header:'kick',SideVolley:'kick',VolleyKick:'kick'};

function inPlace(source,name,scale){
  const clip=source.animations[0];
  clip.name=name;
  const hips=clip.tracks.find(t=>t.name==='mixamorigHips.position');
  const v=hips.values,last=v.length-3;
  const dx=v[last]-v[0],dz=v[last+2]-v[2];
  const yaw=name==='sprint'?-Math.atan2(dx,dz):0;
  const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw);
  const rotation=clip.tracks.find(t=>t.name==='mixamorigHips.quaternion');
  const q=new T.Quaternion();
  for(let i=0;i<hips.times.length;i++){
    const k=i*3,phase=hips.times[i]/clip.duration;
    const x=v[k]-dx*phase,z=v[k+2]-dz*phase;
    v[k]=loops.has(name)?x*Math.cos(yaw)+z*Math.sin(yaw):0;
    v[k+2]=loops.has(name)?z*Math.cos(yaw)-x*Math.sin(yaw):0;
  }
  if(yaw)for(let k=0;k<rotation.values.length;k+=4)
    q.fromArray(rotation.values,k).premultiply(turn).normalize().toArray(rotation.values,k);
  clip.strideSpeed=Math.hypot(dx,dz)*scale/clip.duration;
  return clip;
}

export async function loadFootballer(){
  const loader=new FBXLoader();
  const load=name=>loader.loadAsync(new URL('./assets/mixamo/'+name+'.fbx',import.meta.url).href);
  const [scene,...sources]=await Promise.all(['player',...names].map(load));
  scene.scale.setScalar(.01);
  scene.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(scene,true);
  const correction=1.8/(bounds.max.y-bounds.min.y);
  scene.scale.multiplyScalar(correction);
  scene.position.y=-bounds.min.y*correction;
  scene.updateMatrixWorld(true);
  scene.animations=[];
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const m=mesh.material;
    mesh.material=new T.MeshStandardMaterial({
      name:mesh.name,map:m.map,normalMap:m.normalMap,alphaMap:m.alphaMap,
      alphaTest:m.alphaMap||/Hair|Eyelashes/.test(mesh.name)?.42:0,
      roughness:.74,side:m.side
    });
    mesh.castShadow=mesh.receiveShadow=true;
  });
  const animations=sources.map((source,i)=>inPlace(source,names[i],scene.scale.x));
  return {scene,animations,Controller:FootballMotion};
}

function soleSamples(mesh){
  const bins=new Map(),point=new T.Vector3(),position=mesh.geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i);
    const key=Math.floor(point.x/5)+','+Math.floor(point.z/4);
    if(!bins.has(key)||point.y<bins.get(key).y)bins.set(key,{i,y:point.y});
  }
  return Array.from(bins.values(),v=>v.i);
}

class FootballMotion {
  constructor(T,model,clips){
    this.mixer=new T.AnimationMixer(model);
    this.actions=new Map(clips.map(c=>[c.name,this.mixer.clipAction(c)]));
    this.spine=model.getObjectByName('mixamorigSpine');
    this.baseRotation=this.spine.quaternion.clone();
    this.shoes=model.getObjectByName('Ch02_Sneakers');
    this.samples=soleSamples(this.shoes);
    this.point=new T.Vector3();
    this.lean=0;
    this.play('idle');
  }
  play(name,duration){
    const next=this.actions.get(name);
    if(this.current===next&&!duration)return;
    const one=!loops.has(name);
    const previous=this.current;
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(duration?next.getClip().duration/duration:1);
    next.clampWhenFinished=one;
    next.setLoop(one?T.LoopOnce:T.LoopRepeat,one?1:Infinity).play();
    if(previous&&previous!==next){
      for(const action of this.actions.values())if(action!==previous&&action!==next)action.stop();
      if(['run','sprint'].includes(name)&&['run','sprint'].includes(previous.getClip().name))
        next.time=(previous.time/previous.getClip().duration+.5)%1*next.getClip().duration;
      previous.setEffectiveWeight(1).crossFadeTo(next,.15,false);
    }
    this.current=next;
  }
  trigger(name,duration){
    const clip=aliases[name]??name;
    if(!this.actions.has(clip)||loops.has(clip))return;
    if(this.forced?.name==='BicycleKick'&&clip==='kick')return;
    this.forced={name,clip,duration,left:duration};
    this.play(clip,duration);
  }
  update(p,pose,dt,turnRate,sprint){
    const speed=Math.hypot(p.vx,p.vz),effect=p.effect,air=p.aerial;
    const moving=speed<.5?'idle':sprint||speed>8.85?'sprint':'run';
    if(this.forced&&(this.forced.left-=dt)<=0)this.forced=null;
    const slide=effect?.kind==='slide',bike=air?.kind==='BicycleKick';
    const name=p.down>0||slide?'tackle':bike?'bicycle':this.forced?.clip??moving;
    this.play(name);
    const action=this.current,clip=action.getClip();
    if(name==='run'||name==='sprint')action.setEffectiveTimeScale(speed/clip.strideSpeed);
    if(bike&&name==='bicycle'){
      const hit=24/30;
      action.time=air.elapsed<air.duration?hit*air.elapsed/air.duration:
        hit+(clip.duration-hit)*Math.min(1,(air.elapsed-air.duration)/.32);
      action.setEffectiveTimeScale(0);
    }else if(slide||p.down>0){
      action.time=clip.duration*(slide?1-effect.left/effect.duration:.37);
      action.setEffectiveTimeScale(0);
    }else if(action.timeScale===0)action.setEffectiveTimeScale(1);
    this.spine.quaternion.copy(this.baseRotation);
    this.mixer.update(dt);
    this.baseRotation.copy(this.spine.quaternion);
    this.lean+=(clamp(-turnRate*speed*.003,-.31,.31)-this.lean)*(1-Math.exp(-dt*11));
    const phase=effect?1-effect.left/effect.duration:0;
    this.spine.rotateZ(this.lean+(effect?.kind==='fake'?effect.side*.3*Math.sin(phase*Math.PI):0));
    if(name==='sprint')this.spine.rotateX(.18*action.getEffectiveWeight());
    pose.rotation.y=effect?.kind==='roulette'?phase*Math.PI*2*effect.side:0;
    pose.position.y=0;
    pose.parent.updateMatrixWorld(true);
    let floor=Infinity;
    for(const i of this.samples){
      this.shoes.getVertexPosition(i,this.point).applyMatrix4(this.shoes.matrixWorld);
      floor=Math.min(floor,this.point.y);
    }
    const lift=air?p.y:effect?.kind==='rainbow'?.52*Math.sin(phase*Math.PI):0;
    pose.position.y=lift+(name==='tackle'||name==='bicycle'?Math.max(0,-floor):-floor);
  }
  dispose(){
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
