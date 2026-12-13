import * as T from './three.min.js';

const unit = v => Math.min(1,Math.max(0,v));
const smooth = v => { v=unit(v); return v*v*(3-2*v); };

export function drivingCues(speed, top, gas, hand, slip) {
  const v=Math.abs(speed), lane=smooth((v-20)/15);
  const load=gas*speed<-.4 ? 0 : Math.abs(gas);
  return {
    speed:lane,
    skid:hand ? smooth((v-4)/8)*(.44+.56*smooth(slip/4)) : 0,
    load,
    strain:smooth((v / Math.max(top,1) - .78)/.22) * smooth((load - .65)/.35)
  };
}

export function tyreTracks(heightAt) {
  const slots=160, ttl=20, width=.11;
  const pos=new Float32Array(slots*36), rgba=new Float32Array(slots*48), ages=new Float32Array(slots).fill(-999), strengths=new Float32Array(slots);
  rgba.fill(1);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color',new T.BufferAttribute(rgba,4).setUsage(T.DynamicDrawUsage));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:'#201923',vertexColors:true,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  mesh.frustumCulled=false;
  mesh.name='tyre-tracks';
  mesh.visible=false;
  let cursor=0,count=0,previous=null,vehicle=null;
  function drop() { previous=null; vehicle=null; }
  function mark(car, skid, now) {
    if (skid<.14) {drop();return;}
    const sn=Math.sin(car.heading),cs=Math.cos(car.heading);
    const x=car.pos.x-sn*1.16,z=car.pos.z-cs*1.16;
    const points=[x+.67*cs,z-.67*sn,x-.67*cs,z+.67*sn];
    if (vehicle!==car || !previous) {previous=points;vehicle=car;return;}
    const moved=Math.max(Math.hypot(points[0]-previous[0],points[1]-previous[1]),Math.hypot(points[2]-previous[2],points[3]-previous[3]));
    if (moved<.34)return;
    if (moved>3.1 || heightAt(x,z)<-.35) {previous=points;return;}
    let to=cursor*36;
    const set=(vx,vz)=>{pos[to++]=vx;pos[to++]=heightAt(vx,vz)+.115;pos[to++]=vz;};
    for(let i=0;i<4;i+=2){
      const ax=previous[i],az=previous[i+1],bx=points[i],bz=points[i+1],h=Math.hypot(bx-ax,bz-az)||1;
      const dx=(bz-az)*width/h,dz=(ax-bx)*width/h;
      set(ax+dx,az+dz);set(ax-dx,az-dz);set(bx+dx,bz+dz);
      set(ax-dx,az-dz);set(bx-dx,bz-dz);set(bx+dx,bz+dz);
    }
    ages[cursor]=now;strengths[cursor]=.48+skid*.46;cursor=(cursor+1)%slots;
    count=Math.min(count+1,slots); previous=points;
    geometry.setDrawRange(0,count*12);
    geometry.attributes.position.needsUpdate=true;
  }
  function update(now) {
    if (!count) {mesh.visible=false;return;}
    let visible=false;
    for(let i=0;i<count;i++){
      const remaining=ttl-(now-ages[i]), alpha=unit(remaining/5)*strengths[i];
      for(let j=3;j<48;j+=4)rgba[i*48+j]=alpha;
      if(alpha>0)visible=true;
    }
    mesh.visible=visible;
    if(visible)geometry.attributes.color.needsUpdate=true;
  }
  function clear(){drop();count=cursor=0;mesh.visible=false;geometry.setDrawRange(0,0);}
  return {mesh,mark,update,drop,clear};
}
