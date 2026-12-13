import * as T from './three.min.js';

export function sessionJobs(clock=globalThis) {
  const active=new Set();
  function add(register,clear,fn,once) {
    let stop=()=>{};
    const id=register.call(clock,()=>{
      if(!active.has(stop))return;
      if(once)active.delete(stop);
      fn();
    });
    stop=()=>{if(active.delete(stop))clear.call(clock,id);};
    active.add(stop);
    return stop;
  }
  return {
    after:(fn,delay)=>add(f=>clock.setTimeout(f,delay),clock.clearTimeout,fn,true),
    interval:(fn,delay)=>add(f=>clock.setInterval(f,delay),clock.clearInterval,fn,false),
    frame:fn=>add(clock.requestAnimationFrame,clock.cancelAnimationFrame,fn,true),
    clear(){for(const stop of active)stop();},
    get size(){return active.size;}
  };
}

export function routeRibbon(height, maxLength=420, spacing=2.5) {
  const limit=Math.floor(maxLength/spacing)+1;
  const pos=new Float32Array(limit*6), uv=new Float32Array(limit*4), idx=new Uint16Array((limit-1)*6);
  for(let i=1;i<limit;i++)idx.set([2*i-2,2*i,2*i-1,2*i-1,2*i,2*i+1],6*(i-1));
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('uv',new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage));
  g.setIndex(new T.BufferAttribute(idx,1));
  g.setDrawRange(0,0);
  function update(xs,zs,path,firstX,firstZ) {
    let ax=firstX,az=firstZ,walked=0,next=0,k=0;
    for(let i=0;i<path.length && walked<maxLength && k<limit;i++){
      const bx=xs[path[i]],bz=zs[path[i]];
      if(ax===undefined){ax=bx;az=bz;continue;}
      const len=Math.hypot(bx-ax,bz-az);
      if(len<.01)continue;
      const dx=(bx-ax)/len,dz=(bz-az)/len,stop=Math.min(walked+len,maxLength);
      for(;next<=stop&&k<limit;next+=spacing,k++){
        const d=next-walked,x=ax+d*dx,z=az+d*dz,y=height(x,z)+.2,o=k*6,u=k*4;
        pos[o]=x-dz*.9;pos[o+1]=y;pos[o+2]=z+dx*.9;
        pos[o+3]=x+dz*.9;pos[o+4]=y;pos[o+5]=z-dx*.9;
        uv[u]=uv[u+2]=next/3;uv[u+1]=0;uv[u+3]=1;
      }
      walked+=len;ax=bx;az=bz;
    }
    const p=g.attributes.position,q=g.attributes.uv;
    p.clearUpdateRanges();q.clearUpdateRanges();
    if(k>0){p.addUpdateRange(0,k*6);q.addUpdateRange(0,k*4);p.needsUpdate=q.needsUpdate=true;}
    g.setDrawRange(0,Math.max(0,k-1)*6);
  }
  return {geometry:g,update,clear:()=>g.setDrawRange(0,0)};
}
