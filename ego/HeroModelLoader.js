import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/three-gltf.mjs';
import {FBXLoader} from './vendor/loaders/FBXLoader.js';

const vec=()=>new T.Vector3();
const quat=()=>new T.Quaternion();
const position=node=>node.getWorldPosition(vec());
const rotation=node=>node.getWorldQuaternion(quat());
const direction=(a,b)=>position(b).sub(position(a)).normalize();
const path=new URL('../public/models/heroes/',import.meta.url);

function rig(){
  const group=new T.Group(),bones=[];
  function joint(name,parent,x,y,z=0){
    const bone=new T.Bone();
    bone.name=name;
    bone.position.set(x,y,z);
    parent.add(bone);
    bones.push(bone);
    return bone;
  }
  const hip=joint('root_01',group,0,.92,0);
  const chest=joint('spine1_02',hip,0,.17);
  joint('head_013',chest,0,.42);
  for(const [side,x] of [['L',1],['R',-1]]){
    const leg=joint('thigh_'+side,hip,x*.14,0);
    const knee=joint('knee_'+side,leg,0,-.43);
    joint('ankle_'+side,knee,0,-.40);
    const arm=joint('bicep_'+side,chest,x*.27,.31);
    const elbow=joint('elbow_'+side,arm,x*.06,-.31);
    joint('wrist_'+side,elbow,0,-.28,.09);
  }
  group.updateMatrixWorld(true);
  return {group,bones};
}

function bindStatic(scene){
  const {group,bones}=rig();
  const skeleton=new T.Skeleton(bones);
  const v=vec(),smooth=T.MathUtils.smoothstep;
  scene.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry.clone().applyMatrix4(o.matrixWorld);
    const pos=geo.attributes.position;
    const indices=new Uint16Array(pos.count*4),weights=new Float32Array(pos.count*4);
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);
      const side=v.x>0?3:9,k=i*4;
      const torso=smooth(v.y,.84,1.22);
      const leg=(1-smooth(v.y,.58,.94))*(1-smooth(Math.abs(v.x),.19,.40))*smooth(v.z,-.24,.05);
      const foot=1-smooth(v.y,.37,.59);
      indices[k]=0;indices[k+1]=1;indices[k+2]=side;indices[k+3]=side+1;
      weights[k]=(1-leg)*(1-torso);weights[k+1]=(1-leg)*torso;
      weights[k+2]=leg*(1-foot);weights[k+3]=leg*foot;
    }
    geo.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
    geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    const mesh=new T.SkinnedMesh(geo,o.material);
    group.add(mesh);
    mesh.bind(skeleton,new T.Matrix4());
  });
  return group;
}

function fallback(hero){
  const {group,bones}=rig();
  const dark=new T.MeshStandardMaterial({color:0x151323,roughness:.48});
  const lit=new T.MeshStandardMaterial({color:hero.color,emissive:hero.color,emissiveIntensity:.42});
  function add(index,geo,mat,x,y,z){
    const o=new T.Mesh(geo,mat);
    bones[index].add(o);o.position.set(x,y,z);
    return o;
  }
  add(0,new T.BoxGeometry(.37,.19,.23),dark,0,0,0);
  add(1,new T.CylinderGeometry(.25,.15,.53,6),dark,0,.08,0);
  add(1,new T.OctahedronGeometry(.13),lit,0,.16,.17);
  add(2,new T.IcosahedronGeometry(.18,1),dark,0,.12,0);
  add(2,new T.BoxGeometry(.3,.045,.12),lit,0,.14,.12);
  add(1,new T.CylinderGeometry(.21,.49,1.03,8,1,true,1.75,2.78),lit,0,-.18,-.07).material.side=T.DoubleSide;
  for(const i of [3,9]){
    for(const n of [i,i+1,i+3,i+4])add(n,new T.CylinderGeometry(.088,.064,n<i+2?.43:.31,6),dark,0,n<i+2?-.21:-.15,0);
    add(i+2,new T.BoxGeometry(.17,.16,.29),lit,0,0,.04);
    add(i+3,new T.OctahedronGeometry(.15),lit,0,0,0);
    add(i+5,new T.SphereGeometry(.09,8,6),lit,0,0,0);
  }
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=80;
  const c=canvas.getContext('2d');
  c.fillStyle='#070910cc';c.fillRect(0,0,512,80);
  c.fillStyle=hero.color;c.font='bold 46px monospace';c.textAlign='center';
  c.fillText(hero.name.toUpperCase(),256,57);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const tag=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  tag.position.y=2.02;tag.scale.set(1.13,.18,1);group.add(tag);
  return group;
}

function normalize(scene,id){
  scene.updateMatrixWorld(true);
  const box=new T.Box3(),nodes=[];
  scene.traverse(o=>{
    if(o.isBone)nodes.push(o);
    if(!o.isMesh)return;
    if(id==='earthshaker'&&o.name==='Object_10'||id==='antimage'&&['Object_12','Object_14'].includes(o.name))return;
    box.expandByObject(o,true);
  });
  const height=box.max.y-box.min.y;
  if(!Number.isFinite(height)||height<=0)throw new Error('Empty hero model');
  const center=box.getCenter(vec());
  const hip=nodes.find(o=>/^root_|^mixamorigHips$/i.test(o.name));
  if(hip)center.copy(position(hip));
  center.y=box.min.y;
  const group=new T.Group();
  scene.position.sub(center);
  group.add(scene);
  group.scale.setScalar(1.8/height);
  group.updateMatrixWorld(true);
  for(const bone of nodes){
    if(/^(lf|rt)_blade/.test(bone.name))bone.position.set(0,0,0);
    if(/^totem_/.test(bone.name)){
      const target=vec().set(0,1.26,-.54);
      bone.position.copy(bone.parent.worldToLocal(target));
      bone.quaternion.premultiply(rotation(bone.parent).invert().multiply(quat().setFromAxisAngle(vec().set(0,0,1),1.25)).multiply(rotation(bone.parent)));
    }
  }
  group.updateMatrixWorld(true);
  return hip?group:bindStatic(group);
}

function retarget(group,rest){
  const nodes=[];
  group.traverse(o=>{if(o.isBone)nodes.push(o);});
  const find=re=>nodes.find(b=>re.test(b.name));
  const links=[];
  const root=find(/^root_|^mixamorigHips$/i);
  function link(bone,name,child,end){
    if(!bone)return;
    const src=rest.getObjectByName('mixamorig'+name);
    const offset=rotation(bone);
    if(child&&end){
      const axis=direction(bone,child);
      const target=direction(src,rest.getObjectByName('mixamorig'+end));
      offset.premultiply(quat().setFromUnitVectors(axis,target));
    }
    links.push({bone,name:src.name,offset:rotation(src).invert().multiply(offset)});
  }
  const feet=[];
  if(root.name==='mixamorigHips'){
    for(const bone of nodes){
      if(!bone.children.length||!rest.getObjectByName(bone.name))continue;
      link(bone,bone.name.slice(9));
      if(bone.name.endsWith('Foot'))feet.push({foot:bone,y:position(bone).y});
    }
  }else{
    link(root,'Hips');
    link(find(/^spine(1_|_0_)/i),'Spine');
    link(find(/^spine(2_|_1_)/i),'Spine1');
    link(find(/^spine(3_|_3_)/i),'Spine2');
    link(find(/^head(_1_|_0\d)/i),'Head');
    for(const side of ['L','R']){
      const prefix=side==='L'?'Left':'Right';
      const get=part=>find(new RegExp('^'+part+'_'+side+'(?:_|$)','i'));
      link(get('thigh'),prefix+'UpLeg',get('knee'),prefix+'Leg');
      link(get('knee'),prefix+'Leg',get('ankle'),prefix+'Foot');
      link(get('ankle'),prefix+'Foot');
      link(get('bicep'),prefix+'Arm',get('elbow'),prefix+'ForeArm');
      link(get('elbow'),prefix+'ForeArm',get('wrist'),prefix+'Hand');
      const foot=get('ankle');
      if(foot)feet.push({foot,y:position(foot).y});
    }
  }
  const base=position(root),srcHip=position(rest.getObjectByName('mixamorigHips'));
  const q=quat(),v=vec(),inv=new T.Matrix4();
  return (actor,p)=>{
    const driver=actor.model;
    if(links[0].actor!==actor)for(const l of links){
      l.actor=actor;l.source=driver.getObjectByName(l.name);
    }
    group.position.y=0;
    actor.pose.updateMatrixWorld(true);
    inv.copy(actor.pose.matrixWorld).invert();
    const dy=v.setFromMatrixPosition(links[0].source.matrixWorld).applyMatrix4(inv).y-srcHip.y;
    group.position.y=dy*base.y/srcHip.y;
    group.updateMatrixWorld(true);
    for(const {bone,source,offset} of links){
      bone.quaternion.copy(bone.parent.getWorldQuaternion(q)).invert().multiply(source.getWorldQuaternion(q)).multiply(offset);
    }
    const state=actor.animation.current.getClip().name;
    if(feet.length&&state!=='bicycle'&&state!=='tackle'){
      let floor=Infinity;
      for(const {foot,y} of feet)floor=Math.min(floor,foot.getWorldPosition(v).applyMatrix4(inv).y-y);
      group.position.y-=floor+actor.pose.position.y;
      if(p?.aerial||p?.effect?.kind==='rainbow')group.position.y+=actor.pose.position.y;
    }
  };
}

export class HeroModelLoader {
  constructor(rest,paint){
    this.rest=rest;
    this.paint=paint;
    this.proxies=new Map();
    this.cache=new Map();
    this.active=null;
  }
  prepare(group){
    group.updateMatrixWorld(true);
    group.traverse(o=>{
      if(!o.isMesh)return;
      if(o.material.isMeshPhongMaterial)o.material=new T.MeshStandardMaterial({color:o.material.color,map:o.material.map,normalMap:o.material.normalMap});
      o.castShadow=o.receiveShadow=true;
      o.frustumCulled=false;
      for(const material of [o.material].flat())this.paint(material);
    });
    return {group,update:retarget(group,this.rest)};
  }
  load(hero){
    if(!/^[a-z0-9_-]+$/.test(hero.id))return Promise.resolve(null);
    if(!this.cache.has(hero.id)){
      const url=new URL(hero.id+'.glb',path);
      const build=scene=>this.prepare(normalize(scene,hero.id));
      const task=new GLTFLoader().loadAsync(url.href).then(g=>build(g.scene))
        .catch(()=>new FBXLoader().loadAsync(new URL(hero.id+'.fbx',path).href).then(build))
        .catch(()=>null);
      this.cache.set(hero.id,task);
    }
    return this.cache.get(hero.id);
  }
  select(actor,hero){
    this.active?.group.removeFromParent();
    if(this.actor)this.actor.model.visible=true;
    this.actor=actor;
    this.active=null;
    const token=Symbol();
    this.token=token;
    if(!hero)return;
    actor.model.visible=false;
    const show=(model,status)=>{
      this.active?.group.removeFromParent();
      this.active=model;
      actor.pose.add(model.group);
      actor.root.userData.heroStatus=status;
    };
    if(!this.proxies.has(hero.id))this.proxies.set(hero.id,this.prepare(fallback(hero)));
    show(this.proxies.get(hero.id),'loading');
    this.load(hero).then(model=>{
      if(token!==this.token)return;
      if(model)show(model,'ready');
      else actor.root.userData.heroStatus='fallback';
    });
  }
  update(actor,p){
    if(actor===this.actor)this.active?.update(actor,p);
  }
}
