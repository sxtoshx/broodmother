import * as T from './vendor/three.module.min.js';

const vertexShader=`
  varying vec3 world;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    world=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;
const output=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
function surface(parent,geometry,uniforms,fragment){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,vertexShader,
    fragmentShader:'varying vec3 world;\n'+fragment+output+'}'
  });
  const mesh=new T.Mesh(geometry,material);
  parent.add(mesh);
  return mesh;
}
export function forceField(scene,field){
  const {x:X,z:Z,goal,bar}=field;
  const dome=surface(scene,new T.SphereGeometry(1,80,40,0,Math.PI*2,0,Math.PI/2),{},`
    void main(){
      vec2 tile=world.xz*.32;
      vec2 d=abs(fract(tile+.5)-.5)/max(fwidth(tile),vec2(.0001));
      float edge=min(d.x,d.y);
      float grid=.24*exp(-edge*edge*2.)+.035*exp(-edge*.52);
      gl_FragColor=vec4(.08,.58,1.,grid+.012);
  `);
  dome.scale.set(39,23,48);
  dome.material.side=T.BackSide;
  const walls=[];
  for(const axis of ['x','z'])for(const sign of [-1,1]){
    const end=axis==='z',limit=field[axis],span=end?X:Z;
    const pulses=Array.from({length:6},()=>new T.Vector4(0,0,2,0));
    const wall=surface(scene,new T.PlaneGeometry(span*2,9),{
      pulses:{value:pulses},mouth:{value:new T.Vector2(end?goal:-1,bar)},
      across:{value:new T.Vector2(end?1:0,end?0:1)}
    },`
      uniform vec4 pulses[6];
      uniform vec2 across,mouth;
      void main(){
        vec2 p=vec2(dot(world.xz,across),world.y);
        vec2 cell=p*1.52;
        vec2 period=vec2(1.,1.73205);
        vec2 a=mod(cell,period)-period*.5,b=mod(cell+period*.5,period)-period*.5;
        vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
        float d=.5-max(q.x,dot(q,vec2(.5,.866025)));
        float aa=max(.012,fwidth(cell.x)+fwidth(cell.y));
        float wire=(1.-smoothstep(.0,aa,d))*min(1.,.064/aa);
        if(abs(p.x)<mouth.x&&p.y<mouth.y)discard;
        float wave=0.;
        for(int i=0;i<6;i++){
          vec4 hit=pulses[i];
          if(hit.z<1.){
            float r=distance(p,hit.xy);
            float band=abs(r-hit.z*7.);
            wave+=hit.w*(1.-hit.z)*(exp(-band*4.)+.36*exp(-r*.93));
          }
        }
        float rail=exp(-abs(p.y-.11)*20.)+.42*exp(-abs(p.y-8.94)*24.);
        vec3 tint=mix(vec3(.015,.84,1.),vec3(1.,.044,.17),smoothstep(-2.,2.,-world.z));
        float energy=.055*wire+wave*(.31+wire*3.)+rail;
        gl_FragColor=vec4(tint*2.4+vec3(.3*wave),min(1.,energy));
    `);
    wall.position.y=4.5;
    wall.position[axis]=sign*limit;
    wall.rotation.y=end?(sign>0?Math.PI:0):-sign*Math.PI/2;
    const previous=new Map();
    let cursor=0;
    walls.push((g,dt,reset,board)=>{
      if(reset)previous.clear();
      for(const h of pulses)h.z=reset?2:h.z+dt;
      for(const obj of [g.ball,...g.players]){
        if(obj.active===false)continue;
        const ball=obj===g.ball,u=end?obj.x:obj.z,y=(obj.y||0)+(ball?0:.88);
        const gap=limit-sign*obj[axis];
        if(gap>=2||gap<0||end&&Math.abs(u)<goal&&y<bar){previous.delete(obj);continue;}
        const last=previous.get(obj);
        const impact=ball&&board&&gap<1||gap<.55&&last?.gap>=.55;
        if(!last||impact||g.clock-last.time>.68){
          pulses[cursor++%6].set(u,y,0,impact?2.1:1.15-gap*.29);
          previous.set(obj,{time:g.clock,gap});
        }else last.gap=gap;
      }
    });
  }
  const heading=new T.Vector2();
  const indicator=surface(scene,new T.PlaneGeometry(3.2,3.2),{
    origin:{value:new T.Vector2()},heading:{value:heading},charge:{value:1}
  },`
    uniform vec2 origin,heading;
    uniform float charge;
    void main(){
      vec2 p=world.xz-origin;
      float r=length(p),aa=max(.008,fwidth(r));
      float angle=fract(atan(p.x,-p.y)/6.2831853+1.);
      float zone=(1.-smoothstep(.009,.009+aa,abs(r-1.19)))*step(.28,fract(angle*32.));
      float gauge=1.-smoothstep(.032,.032+aa,abs(r-.78));
      vec2 dir=vec2(abs(dot(p,vec2(heading.y,-heading.x))),dot(p,heading));
      float arrow=1.-smoothstep(.035,.035+aa,abs(dir.y+dir.x*.84-1.39));
      arrow*=1.-smoothstep(.18,.21,dir.x);
      vec3 color=mix(vec3(1.,.11,.03),vec3(.01,1.,1.),smoothstep(.15,.31,charge));
      gl_FragColor=vec4(color*gauge*(.13+1.6*step(angle,charge))+vec3(.05,.81,1.)*zone*.58+vec3(2.)*arrow,1.);
  `);
  indicator.rotation.x=-Math.PI/2;
  return (g,dt,playing,reset,board)=>{
    for(const update of walls)update(g,dt,reset,board);
    const p=g.players[0],moving=Math.hypot(p.vx,p.vz)>.25;
    indicator.visible=playing;
    indicator.position.set(p.x,.065,p.z);
    const uniforms=indicator.material.uniforms;
    uniforms.origin.value.set(p.x,p.z);
    uniforms.charge.value=g.stamina/100;
    heading.set(moving?p.vx:p.fx,moving?p.vz:p.fz).normalize();
  };
}
