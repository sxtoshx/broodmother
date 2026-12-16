import * as T from './three.min.js';

import {createSpider} from './spider.mjs?v=2026121602';

const vertex=`
varying vec2 tex;
void main(){
  tex=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const fragment=`
uniform sampler2D plate, smoke;
uniform float time,surge,haze,wave;
uniform vec2 impulse,viewport;
varying vec2 tex;
void main(){
  vec2 shock=(gl_FragCoord.xy-impulse*viewport)/viewport.y;
  float pulse=wave<1.?exp(-abs(length(shock)-wave*1.6)*36.)*(1.-wave):0.;
  vec3 color=texture2D(plate,tex-shock*pulse*.047).rgb;
  vec2 drift=vec2(time*.013,-time*.009);
  vec2 cloud=tex*vec2(1.7,1.3);
  float n=texture2D(smoke,cloud+drift).r;
  float mist=texture2D(smoke,cloud*1.72-drift+vec2(n*.28)).r;
  float veil=smoothstep(.22,.85,mist*n+.24*n)*smoothstep(.15,.83,1.-tex.y);
  float shadow=1.-.49*exp(-dot((tex-vec2(.73,.39))*vec2(5.,3.),(tex-vec2(.73,.39))*vec2(5.,3.)));
  color*=shadow*(.8+.06*sin(.67*time)+.18*surge);
  color+=vec3(.34,.088,.038)*veil*haze+vec3(.85,.31,.06)*pulse;
  vec2 hollow=(tex-vec2(.737,.358))*vec2(6.6,6.1);
  float cover=1.-smoothstep(.39,1.19,length(hollow)+.25*(mist-.45));
  color=mix(color,vec3(.067,.017,.016),.93*cover);
  gl_FragColor=vec4(color,1.);
}`;

function noiseMap() {
  const size=256, data=new Uint8Array(size*size);
  for(let cells=4;cells<=128;cells*=2){
    const grid=Float32Array.from({length:cells*cells},()=>Math.random());
    const sample=(x,y)=>grid[x%cells+y%cells*cells];
    for(let i=0;i<data.length;i++){
      const u=i%size*cells/size,v=Math.floor(i/size)*cells/size;
      const x=Math.floor(u), y=Math.floor(v);
      const tx=T.MathUtils.smoothstep(u-x,0,1),ty=T.MathUtils.smoothstep(v-y,0,1);
      const row=j=>T.MathUtils.lerp(sample(x,j),sample(x+1,j),tx);
      data[i]+=T.MathUtils.lerp(row(y),row(y+1),ty)*128*4/cells;
    }
  }
  const texture=new T.DataTexture(data,size,size,T.RedFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

function sparks(state){
  const cloud=new T.BufferGeometry();
  const data=Float32Array.from({length:1800*3},()=>Math.random());
  cloud.setAttribute('position',new T.BufferAttribute(data,3));
  const points=new T.Points(cloud,new T.ShaderMaterial({
    uniforms:state,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
    uniform float time, fury, surge, pixel;
    varying float heat;
    void main(){
      float seed=position.x*256.;
      float phase=fract(position.y+time*(.023+.038*position.z));
      float z=position.z*position.z;
      vec3 p=vec3(position.x*1120.-560.,phase*635.-317.,z*515.);
      p.x+=sin(time*.61+seed+phase*6.)*(14.+z*28.)+surge*35.;
      p.y+=cos(time*1.1+seed)*7.+surge*42.;
      heat=smoothstep(0.,.16,phase)*(1.-smoothstep(.73,1.,phase))*(.51+.36*sin(seed+time*2.7)+fury*.3);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(pixel*(2.5+z*z*9.+fury*4.),1.,26.);
    }`,
    fragmentShader:`
    varying float heat;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float f=dot(p,p);
      float s=dot(p*vec2(1.5,.9),p*vec2(1.5,.9));
      gl_FragColor=vec4(vec3(1.,.26,.045)+vec3(0.,.49,.31)*exp(-s*36.),heat*(exp(-s*29.)+.24*exp(-f*10.)));
    }`
  }));
  points.frustumCulled=false;
  return points;
}

export async function lightDen(canvas,awaken){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'});
  if(!gl)return;
  const loader=new T.TextureLoader();
  const [plate,hide]=await Promise.all(['empty-moon','bloodmoon'].map(name=>
    loader.loadAsync(new URL('../img/'+name+'.webp',import.meta.url).href)));
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:false});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,1,1800);
  camera.position.z=980;
  const state={plate:{value:plate},smoke:{value:noiseMap()},time:{value:0},pixel:{value:1},
    surge:{value:0},fury:{value:0},gaze:{value:new T.Vector2()},haze:{value:1},
    wake:{value:0},wave:{value:1},impulse:{value:new T.Vector2()},viewport:{value:new T.Vector2()}};
  const surface=new T.Mesh(new T.PlaneGeometry(980,552),new T.ShaderMaterial({uniforms:state,vertexShader:vertex,fragmentShader:fragment}));
  const ash=sparks(state);
  const spider=createSpider(state,hide);
  ash.renderOrder=1;
  scene.add(surface,spider.mesh,ash);
  const profile=[
    [640000,130,.65],[1150000,330,.85],[2100000,690,1],[3800000,1150,1.18]
  ];
  const coarse=matchMedia('(pointer:coarse)').matches;
  const ceiling=coarse?2:3;
  let tier=navigator.hardwareConcurrency<=4?1:ceiling,frame,last=0,age=0,frames=0;
  let lost=false,force=0,press=0,time=0;
  const root=document.documentElement;
  const target=new T.Vector2(),cursor=state.gaze.value;
  function fit(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const [budget,,mist]=profile[tier];
    const density=Math.min(devicePixelRatio,Math.sqrt(budget/(w*h)));
    const scale=Math.max(w/980,h/552)*1.045;
    const x=(980*scale-w)*.74;
    const mobile=canvas.clientHeight<innerHeight-5;
    camera.setViewOffset(980*scale,552*scale,mobile?980*scale-w:x,(552*scale-h)*.49,w,h);
    renderer.setSize(Math.round(w*density),Math.round(h*density),false);
    state.viewport.value.set(canvas.width,canvas.height);
    state.pixel.value=Math.max(.85,scale*density);
    state.haze.value=mist;
    canvas.dataset.quality=['lite','medium','high','ultra'][tier];
  }
  function tick(now){
    const dt=last?Math.min(.15,(now-last)/1000):.016;
    last=now;
    const fast=document.body.classList.contains('adhd');
    const bass=fast?window.BMusic?.siteLevels()?.[0]||0:0;
    force*=Math.exp(-dt*3.8);
    const surge=state.surge.value=T.MathUtils.damp(state.surge.value,force+press*.44+bass*.55,13,dt);
    state.time.value=time+=dt*(fast?1.8:1);
    state.wake.value=awaken()?Math.min(1,time/1.26):1;
    state.wave.value=fast?Math.min(1,state.wave.value+dt*1.4):1;
    state.fury.value=fast?1:0;
    cursor.lerp(target,1-Math.exp(-dt*5.4));
    camera.position.set(cursor.x*31+Math.sin(time*.32)*4,cursor.y*-19,980-surge*14);
    camera.lookAt(0,0,0);
    ash.geometry.setDrawRange(0,profile[tier][1]*(fast?1.55:1)|0);
    spider.animate(time,cursor,surge,fast);
    renderer.render(scene,camera);
    if(!canvas.classList.contains('lit'))canvas.classList.add('lit');
    age+=dt;
    frames++;
    if(age>2.5){
      const fps=frames/age,prev=tier;
      if(fps<42&&tier>0)tier--;
      else if(fps>58&&tier<ceiling)tier++;
      if(tier!==prev)fit();
      frames=age=0;
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    const visible=!lost&&!document.hidden&&!root.matches('.section-open,.serious,.fx-muted')&&!document.querySelector('dialog[open]');
    if(!visible){
      cancelAnimationFrame(frame);
      frame=last=press=force=0;
    }else if(!frame){
      fit();
      frame=requestAnimationFrame(tick);
    }
  }
  addEventListener('pointermove',e=>target.set(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1),{passive:true});
  addEventListener('pointerdown',e=>{
    if(!frame||!document.body.classList.contains('adhd'))return;
    state.impulse.value.set(e.clientX/canvas.clientWidth,1-e.clientY/canvas.clientHeight);
    state.wave.value=0;
    force=1.2;
  },{passive:true});
  document.addEventListener('pointerleave',()=>target.set(0,0));
  addEventListener('bm:silk',e=>{
    press=e.detail.pull||0;
    force=Math.max(force,e.detail.impact||0);
  });
  document.addEventListener('visibilitychange',sync);
  addEventListener('pageshow',sync);
  addEventListener('bm:scene',sync);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;canvas.classList.remove('lit');sync()});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;sync()});
  new ResizeObserver(fit).observe(canvas);
  new MutationObserver(sync).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  sync();
}
