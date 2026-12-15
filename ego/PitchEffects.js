import * as T from './vendor/three.module.min.js';

export function pitchEffects(scene){
  // A camera-facing tapered ribbon. Reuse positions, colour and index buffers.
  const count=22,points=Array.from({length:count},()=>new T.Vector3());
  const geometry=new T.BufferGeometry(),indices=[];
  const pos=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(count*8),4);
  for(let i=0;i<count-1;i++){
    const j=i*2;
    indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  geometry.setIndex(indices);geometry.setAttribute('position',pos);geometry.setAttribute('color',colors);
  const ribbon=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
  }));
  ribbon.frustumCulled=false;ribbon.material.forceSinglePass=true;scene.add(ribbon);
  const eye=new T.Vector3(),side=new T.Vector3(),head=new T.Vector3();
  const map=document.createElement('canvas');map.width=map.height=64;
  const ctx=map.getContext('2d'),fade=ctx.createRadialGradient(32,32,1,32,32,32);
  fade.addColorStop(0,'#fff');fade.addColorStop(.4,'#ffffff60');fade.addColorStop(1,'#ffffff00');
  ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);
  const dustMap=new T.CanvasTexture(map);
  const dust=Array.from({length:24},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:dustMap,transparent:true,depthWrite:false,color:0xc3ca84}));
    sprite.visible=false;scene.add(sprite);
    return {sprite,life:0,v:new T.Vector3()};
  });
  let size=0,emit=0,cursor=0,sample=0;
  function reset(){
    size=0;emit=sample=0;ribbon.visible=false;
    for(const d of dust){d.life=0;d.sprite.visible=false;}
  }
  function update(g,camera,dt){
    const b=g.ball,p=g.players[0];
    head.set(b.x,b.y,b.z);
    const speed=Math.hypot(b.vx,b.vy,b.vz);
    const active=!b.owner&&!g.freeze&&speed>(b.power>0?8:20);
    if(b.owner||g.freeze||size&&head.distanceToSquared(points[0])>12)size=0;
    sample+=dt;
    if(sample>=1/60){
      sample%=1/60;
      if(active){
        if(!size||points[0].distanceToSquared(head)>.001){
          points.unshift(points.pop().copy(head));size=Math.min(count,size+1);
        }
      }else size=Math.max(0,size-1);
    }
    ribbon.visible=size>1;
    if(ribbon.visible){
      const cool=Math.min(1,b.power*2),hot=Math.max(0,Math.min(1,(b.power-.65)/.31));
      const red=2.3*(1-cool)+3.6*hot,green=2.2-2.03*hot,blue=2.7*(1-hot)+.03;
      for(let i=0;i<size;i++){
        const point=points[i],f=1-i/(size-1);
        eye.subVectors(camera.position,point);
        side.subVectors(points[Math.max(0,i-1)],points[Math.min(size-1,i+1)])
          .cross(eye).normalize().multiplyScalar((.29+.22*b.power)*Math.sqrt(f));
        for(let j=0;j<2;j++){
          const s=j?1:-1;
          pos.setXYZ(2*i+j,point.x+s*side.x,point.y+s*side.y,point.z+s*side.z);
          colors.setXYZW(2*i+j,red,green,blue,.83*f*(j?1:.64));
        }
      }
      pos.needsUpdate=colors.needsUpdate=true;geometry.setDrawRange(0,6*(size-1));
    }
    if(!p.down&&!p.aerial&&!g.freeze&&Math.hypot(p.vx,p.vz)>8.4){
      emit+=dt*(g.burst>0?52:24);
      while(emit>=1){
        emit--;
        const d=dust[cursor++%dust.length],foot=cursor%2?.17:-.17;
        d.sprite.position.set(p.x-.22*p.fx+foot*p.fz,.07,p.z-.22*p.fz-foot*p.fx);
        d.v.set(-p.vx*.12+Math.random()-.5,.32+Math.random()*.42,-p.vz*.12+Math.random()-.5);
        d.life=.39;d.sprite.visible=true;
      }
    }
    for(const d of dust){
      if(!d.sprite.visible)continue;
      d.life-=dt;
      if(d.life<=0){d.sprite.visible=false;continue;}
      const t=1-d.life/.39;
      d.sprite.position.addScaledVector(d.v,dt);
      d.sprite.scale.set(.28+t*.86,.16+t*.49,1);
      d.sprite.material.opacity=.52*(1-t)**2;
    }
  }
  return {reset,update};
}
