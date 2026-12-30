import * as T from './three.min.js';
import {buildGameGate} from './game-gates.mjs?v=2026123101';

const pi=Math.PI,tau=2*pi;
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const out=t=>1-(1-t)**3;
const metalVertex=`
varying vec3 N,P;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vec3 n=normal;
  #ifdef USE_INSTANCING
    p=modelViewMatrix*instanceMatrix*vec4(position,1.);
    n=mat3(instanceMatrix)*normal;
  #endif
  P=p.xyz;
  N=normalize(normalMatrix*n);
  gl_Position=projectionMatrix*p;
}`;
const metalFragment=`
varying vec3 N,P;
uniform vec3 dye;
uniform float time;
void main(){
  vec3 n=normalize(N);
  vec3 v=normalize(-P);
  vec3 r=reflect(-v,n);
  float a=atan(r.y,r.x)+time*1.6;
  float key=pow(max(0.,dot(r,normalize(vec3(.48,-.37,.78)))),14.);
  float seam=sin(4.*a+sin(7.*r.z))*.5+.5;
  float gleam=pow(seam,10.)*.64+key*.77;
  float light=(.3+.68*abs(n.y)+.16*seam);
  vec3 color=dye*light*(.34+.67*seam)+vec3(1.,.79,.49)*gleam;
  color+=vec3(.37,.13,.025)*pow(1.-abs(dot(v,n)),4.);
  gl_FragColor=vec4(color,1.);
}`;

function paint(w,h,draw){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');
  c.translate(w/2,h/2);
  draw(c);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}
function circle(c,r,color,width=1){
  c.beginPath();c.arc(0,0,r,0,tau);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function gild(c,size){
  const gradient=c.createLinearGradient(-size,-size,size,size);
  ['#7b411d','#e9a048','#fff3bd','#a06026','#ffd98c','#85411b'].forEach((v,i)=>gradient.addColorStop(i/5,v));
  return gradient;
}
function scriptRing(c,r,number){
  const gold=gild(c,r);
  c.save();
  for(let i=0;i<number;i++){
    c.rotate(tau/number);
    c.save();c.translate(0,-r);
    c.beginPath();
    if(i%4===0){
      c.moveTo(-9,0);c.lineTo(0,-21);c.lineTo(9,0);c.lineTo(0,21);c.closePath();
      c.moveTo(-3,0);c.lineTo(3,0);
    }else{
      c.moveTo(0,-11);c.lineTo(0,11);
      c.moveTo(-8,-11);c.lineTo(8,i%2?7:-1);
      if(i%3)c.lineTo(8,-11);
      else{c.moveTo(8,-3);c.lineTo(-8,10)}
      if(i%5===1){c.moveTo(-8,0);c.lineTo(-8,12)}
    }
    c.strokeStyle=gold;c.lineWidth=2.3;c.stroke();c.restore();
  }
  c.restore();
}
function enamel(c,kind,path){
  const wax=kind==='voteView',music=kind==='broodtifyView',hero=kind==='heroesView';
  const base=c.createRadialGradient(-60,-120,0,0,0,498);
  base.addColorStop(0,wax?'#c23913':hero?'#3e5a56':music?'#352124':'#95351a');
  base.addColorStop(.64,wax?'#710e09':hero?'#06141c':'#170907');
  base.addColorStop(1,'#080404');
  c.fillStyle=base;c.fillRect(-512,-512,1024,1024);
  const gold=gild(c,325);
  for(let i=0;i<136;i++){
    c.rotate(tau/136);
    c.fillStyle=i%4?'#dd96364d':gold;
    c.fillRect(-1,-481,2,i%4?19:31);
  }
  if(music)for(let i=65;i<448;i+=6)circle(c,i,'#fff1c440',2);
  for(const r of [356,366,435,443,482,499])circle(c,r,gold,r===356?6:2);
  scriptRing(c,400,64);
  c.fillStyle=gold;
  c.shadowBlur=40;c.shadowColor='#ff530f';
  c.scale(1.02,1.02);c.translate(-256,-256);c.fill(path);
}
function dial(c){
  c.fillStyle='#190b06';c.fillRect(-512,-512,1024,1024);
  scriptRing(c,458,64);
  for(let j=0;j<240;j++){
    c.rotate(tau/240);
    c.fillStyle=j%5?'#b56b31':'#ffdfa0';
    c.fillRect(-1,-499,2,j%5?7:13);
  }
  for(const r of [416,426,483,502])circle(c,r,'#e6a658',2);
}
function eye(c){
  const gold=gild(c,322);
  c.fillStyle='#100808';c.fillRect(-320,-512,640,1024);
  for(let i=0;i<30;i++){
    c.save();c.rotate(i*tau/30);
    c.strokeStyle='#743e1c';c.lineWidth=1.5;
    c.beginPath();c.ellipse(0,0,105,429,0,0,tau);c.stroke();c.restore();
  }
  for(const side of [-1,1]){
    c.save();c.scale(1,side);
    c.beginPath();c.moveTo(0,265);c.lineTo(-194,434);c.lineTo(194,434);c.closePath();
    c.strokeStyle=gold;c.lineWidth=3;c.stroke();
    c.fillStyle=gold;c.beginPath();c.moveTo(0,293);c.lineTo(12,381);c.lineTo(0,421);c.lineTo(-12,381);c.closePath();c.fill();
    c.restore();
  }
  for(const margin of [9,20,36]){
    c.strokeStyle=gold;c.lineWidth=margin===20?4:1.6;
    c.strokeRect(-320+margin,-512+margin,640-2*margin,1024-2*margin);
  }
  circle(c,262,gold,5);circle(c,213,gold,4);
  c.save();c.scale(.65,.65);scriptRing(c,365,36);c.restore();
  const fire=c.createRadialGradient(0,0,8,0,0,207);
  fire.addColorStop(0,'#fff9b9');fire.addColorStop(.34,'#ffc450');
  fire.addColorStop(.56,'#b53507');fire.addColorStop(1,'#140707');
  c.fillStyle=fire;c.beginPath();c.arc(0,0,208,0,tau);c.fill();
  for(let i=0;i<234;i++){
    c.rotate(tau/234);
    c.strokeStyle=i%3?'#3f11027a':'#ffe0769e';c.lineWidth=i%4===0?2:1;
    c.beginPath();c.moveTo(0,23);c.lineTo(3,144+Math.sin(i*9)*42);c.stroke();
  }
  c.beginPath();c.moveTo(-211,0);c.quadraticCurveTo(0,-260,211,0);
  c.quadraticCurveTo(0,260,-211,0);c.closePath();c.strokeStyle=gold;c.lineWidth=7;c.stroke();
  c.shadowBlur=15;c.shadowColor='#fff4c2';
  c.beginPath();c.moveTo(0,-120);c.quadraticCurveTo(-63,0,0,120);c.quadraticCurveTo(63,0,0,-120);
  c.fillStyle='#100402';c.fill();
}

function faceTexture(canvas,box){
  const w=640,h=Math.round(w*box.height/box.width);
  return paint(w,h,c=>{
    if(canvas?.naturalWidth){
      const size=Math.max(w/canvas.naturalWidth,h/canvas.naturalHeight);
      const dw=canvas.naturalWidth*size,dh=canvas.naturalHeight*size;
      c.drawImage(canvas,-dw/2,-h/2+(h-dh)*.15,dw,dh);
    }
    const gold=gild(c,w*.5);
    c.strokeStyle=gold;c.lineWidth=5;c.strokeRect(10-w/2,10-h/2,w-20,h-20);
    c.lineWidth=1.8;c.strokeRect(23-w/2,23-h/2,w-46,h-46);
  });
}

function halfSurface(width,height,side,round,back){
  const geo=round?new T.CircleGeometry(width/2,60,side===1?-pi/2:pi/2,pi):new T.PlaneGeometry(width/2,height);
  const pos=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+(round?0:side*width/4);
    pos.setX(i,x-side*width/2);
    uv.setX(i,.5+(back?-x:x)/width);
  }
  return geo;
}

function rayField(clock){
  const geo=new T.BufferGeometry();
  const stars=Float32Array.from({length:1850*3},()=>Math.random());
  geo.setAttribute('position',new T.BufferAttribute(stars,3));
  const streaks=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{progress:clock},
    vertexShader:`
      uniform float progress;
      varying float heat;
      void main(){
        float a=position.x*6.283+progress*(.52+position.y);
        float r=.45+position.y*position.y*6.;
        float z=position.z*13.-10.;
        vec4 p=modelViewMatrix*vec4(r*cos(a),r*sin(a),z,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((18.+8.*sin(a*97.))/max(.24,-p.z),1.,21.);
        heat=.65+.35*sin(a*22.+position.z*99.);
      }`,
    fragmentShader:`
      varying float heat;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float f=clamp(1.-length(d)*2.,0.,1.);
        gl_FragColor=vec4(vec3(1.,.36+.5*f,.09+.48*f),f*f*heat);
      }`
  }));
  streaks.frustumCulled=false;
  return streaks;
}

export async function makeGate(){
  const glCanvas=document.createElement('canvas');
  const gl=glCanvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)return;
  const response=await fetch('img/menu-symbols.svg');
  if(!response.ok)return;
  const icons=new DOMParser().parseFromString(await response.text(),'image/svg+xml');
  const renderer=new T.WebGLRenderer({canvas:glCanvas,context:gl,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  renderer.setSize(32,32,false);
  const camera=new T.PerspectiveCamera(49,1,.04,48);
  const scene=new T.Scene(),group=new T.Group(),clock={value:0};
  scene.add(group);
  const metal=(r,g,b)=>new T.ShaderMaterial({
    vertexShader:metalVertex,fragmentShader:metalFragment,side:T.DoubleSide,
    uniforms:{time:clock,dye:{value:new T.Vector3(r,g,b)}}
  });
  const gold=metal(.99,.52,.15),bronze=metal(.51,.21,.048);
  const flat=(map,side=T.FrontSide)=>new T.MeshBasicMaterial({map,side});
  const engraved=flat(paint(1024,1024,dial),T.DoubleSide);
  const jewel=new T.MeshBasicMaterial({color:0xff9f29});
  const line=new T.MeshBasicMaterial({color:0xffda8c});
  const mesh=(where,geometry,material,z=0)=>{
    const item=new T.Mesh(geometry,material);
    item.position.z=z;
    where.add(item);
    return item;
  };
  function studs(ring,radius,n,shape,finish){
    const inst=new T.InstancedMesh(shape,finish,n);
    const m=new T.Matrix4();
    for(let i=0;i<n;i++){
      const a=i/n*tau;
      m.makeRotationZ(a).setPosition(-Math.sin(a)*radius,Math.cos(a)*radius,.04);
      inst.setMatrixAt(i,m);
    }
    ring.add(inst);
  }
  function hoop(radius,z,index){
    const ring=new T.Group();
    group.add(ring);
    ring.position.z=ring.userData.z=z;
    ring.userData.radius=radius;
    ring.scale.setScalar(radius);
    mesh(ring,new T.TorusGeometry(1,.044,8,128),gold);
    mesh(ring,new T.TorusGeometry(.96,.025,8,128),bronze,-.03);
    mesh(ring,new T.TorusGeometry(1.03,.004,4,128),line,.014);
    if(index%2===0){
      mesh(ring,new T.RingGeometry(.795,.98,128),engraved,.01);
      mesh(ring,new T.TorusGeometry(.8,.019,8,128),gold);
      studs(ring,1.04,12,new T.OctahedronGeometry(.052).scale(.77,2.4,.74),gold);
    }else{
      studs(ring,.94,48,new T.OctahedronGeometry(.053).scale(.62,2.32,.82),bronze);
    }
    studs(ring,1,16,new T.OctahedronGeometry(.021),jewel);
    return ring;
  }
  const rings=[[1.66,-.83],[1.49,-.41],[1.36,-.18],[1.28,-2.14],[1.48,-3.45],[1.7,-5.1],[1.91,-7.2]]
    .map(([r,z],i)=>hoop(r,z,i));
  const rays=rayField(clock);
  group.add(rays);
  const drum=new T.Group();
  group.add(drum);
  const cogs=new T.Group();
  group.add(cogs);
  for(let i=0;i<8;i++){
    const blade=new T.Group();
    const profile=new T.Shape();
    profile.moveTo(0,-.56);profile.lineTo(.18,.36);profile.lineTo(-.08,.68);
    profile.lineTo(-1.32,.86);profile.lineTo(-1.32,-.28);profile.closePath();
    const foil=mesh(blade,new T.ExtrudeGeometry(profile,{depth:.02,bevelSegments:1,bevelThickness:.012,bevelSize:.014}),i%2?gold:bronze);
    foil.rotation.x=.1;
    cogs.add(blade);
  }
  const plumes=new T.Group();
  group.add(plumes);
  const feather=new T.Shape();
  feather.moveTo(0,0);
  feather.quadraticCurveTo(.75,.11,1.92,.58);
  feather.lineTo(1.59,.18);
  feather.quadraticCurveTo(.96,-.06,.08,-.2);
  feather.closePath();
  const vane=new T.ExtrudeGeometry(feather,{depth:.07,bevelSegments:1,bevelThickness:.028,bevelSize:.034,curveSegments:8});
  for(const sign of [-1,1]){
    const wing=new T.Group();
    plumes.add(wing);
    wing.scale.x=sign;
    for(let i=0;i<6;i++){
      const plate=mesh(wing,vane,i%2?bronze:gold,-.055*i);
      plate.scale.setScalar(1-.069*i);
      plate.position.y=.36-i*.108;
    }
  }
  const spectrum=new T.InstancedMesh(new T.BoxGeometry(.044,1,.08).translate(0,.5,0),gold,108);
  const meter=new T.Object3D();
  spectrum.frustumCulled=false;
  group.add(spectrum);
  const back=flat(paint(640,1024,eye),T.BackSide);
  const seals=new Map();
  function seal(id,icon){
    if(!seals.has(id)){
      const path=icons.getElementById(icon)?.querySelector('path') || icons.getElementById('angular-spider').querySelector('path');
      const symbol=new Path2D(path.getAttribute('d'));
      seals.set(id,flat(paint(1024,1024,c=>enamel(c,id,symbol)),T.DoubleSide));
    }
    return seals.get(id);
  }
  const faces=[],backs=[],cardBacks=[];
  function door(oracle,width,height,finish){
    const leaf=new T.Group();
    for(const side of [-1,1]){
      const hinge=new T.Group();
      leaf.add(hinge);
      hinge.position.x=side*width/2;
      const front=mesh(hinge,halfSurface(width,height,side,!oracle,false),finish,.056);
      const rear=mesh(hinge,halfSurface(width,height,side,!oracle,true),oracle?back:finish,-.056);
      (oracle?cardBacks:backs).push(rear);
      const block=oracle?new T.BoxGeometry(width/2,height,.11):
        new T.CylinderGeometry(width/2,width/2,.11,56,1,false,side===1?0:pi,pi).rotateX(pi/2);
      block.translate(-side*width*(oracle? .25:.5),0,0);
      mesh(hinge,block,gold);
      mesh(hinge,new T.BoxGeometry(.012,height*.999,.118),gold).position.x=-side*width*.5;
      if(oracle)for(const edge of [-1,1]){
        mesh(hinge,new T.BoxGeometry(width*.5,.027,.129),gold).position.set(-side*width*.25,edge*height/2,0);
      }
      faces.push(front);
    }
    drum.add(leaf);
    return leaf;
  }
  const coin=door(false,1.95,1.95,seal('gamesView','crossed-swords'));
  const tarot=door(true,1.38,2.28,back);
  const auras=paint(256,256,c=>{
    const heat=c.createRadialGradient(0,0,0,0,0,128);
    heat.addColorStop(0,'#fff5b9');heat.addColorStop(.14,'#ffb02cbd');
    heat.addColorStop(.44,'#ff521538');heat.addColorStop(1,'#fd280000');
    c.fillStyle=heat;c.fillRect(-128,-128,256,256);
  });
  const flare=new T.Sprite(new T.SpriteMaterial({map:auras,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  group.add(flare);

  for(let i=0;i<8;i++){
    const star=flare.clone();
    star.scale.set(.36,.36,1);
    rings[2].add(star);
    star.position.set(Math.cos(i*pi/4)*1.01,Math.sin(i*pi/4)*1.01,.082);
  }
  const plane=new T.Group();
  group.add(plane);
  for(let i=0;i<2;i++){
    const arc=mesh(plane,new T.TorusGeometry(1.14,.014,6,104),line);
    arc.scale.y=.35;
    arc.rotation.z=i*pi;
  }
  const games=new Map();
  let currentTexture;
  function start(kind,icon,box,source){
    const w=innerWidth,h=innerHeight,short=Math.min(w,h);
    const card=!!source,iris=kind==='photosView',wax=kind==='voteView';
    const vinyl=kind==='broodtifyView',helm=kind==='heroesView';
    const special=card&&kind!=='oracle';
    if(special&&!games.has(kind)){
      const game=buildGameGate(kind,{mesh,metal,gold,paint,flat,circle});
      games.set(kind,game);
      group.add(game.root);
    }
    const game=games.get(kind);
    for(const entry of games.values())entry.root.visible=entry===game;
    const ratio=Math.min(1.7,devicePixelRatio,Math.sqrt(1760000/(w*h)));
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
    camera.aspect=w/h;
    camera.fov=2*Math.atan(.455*h/short)*180/pi;
    camera.updateProjectionMatrix();
    coin.visible=!card;
    tarot.visible=card;
    cogs.visible=iris;
    plane.visible=kind==='oracle';
    plumes.visible=helm;
    spectrum.visible=vinyl;
    if(card){
      currentTexture?.map.dispose();
      currentTexture?.dispose();
      currentTexture=flat(faceTexture(source,box));
      for(const rear of cardBacks)rear.material=game?.back||back;
    }
    for(const tile of faces)tile.material=card?currentTexture:seal(kind,icon);
    if(!card)for(const rear of backs)rear.material=faces[0].material;
    const object=card?tarot:coin;
    const distance=4.62;
    const units=.91*distance/short;
    const x=(box.left+box.width/2-w/2)*units;
    const y=-(box.top+box.height/2-h/2)*units;
    const scaleX=card?units*box.width/1.38:.12;
    const scaleY=card?units*box.height/2.28:.12;
    return t=>{
      const u=out(Math.min(1,t/(card? .41:.39)));
      const flight=kind==='roshan'?0:smooth(card? .556:.478,1.09,t);
      const open=smooth(card? .495:.425,card? .685:.626,t);
      const spin=smooth(.015,card? .418:.304,t);
      const end=1-flight;
      clock.value=t;
      const lean=Math.sin(pi*spin);
      camera.position.set(.56*Math.sin(flight*tau)*end,.31*Math.sin(flight*3*pi)*end,distance-flight*12.95);
      camera.rotation.set(0,0,.09*lean+Math.sin(flight*tau)*.18);
      group.position.set(x*(1-u),y*(1-u)+.28*lean,0);
      drum.scale.set(T.MathUtils.lerp(scaleX,1,u),T.MathUtils.lerp(scaleY,1,u),1);
      drum.position.z=.21*lean;
      drum.rotation.set(-.42*lean,card?-pi*spin:pi*2*(spin-1),lean*(card? .28:-.24)+(vinyl?spin*tau:0));
      drum.visible=flight<.42;
      object.children.forEach((hinge,i)=>{
        const sign=i===0?-1:1;
        hinge.rotation.y=sign*open*(wax?2.45:1.84)*(card?-1:1);
        hinge.rotation.z=sign*open*(wax?1.12:helm? .56:.13);
        hinge.position.z=open*open*(wax?1.6:card?-.8:.6);
        hinge.position.x=sign*((card? .69:.975)+open*(wax?1.63:1.1));
      });
      const dial=smooth(card? .04:0,card? .42:.35,t);
      rings.forEach((ring,i)=>{
        const depth=i<3?1:smooth(.33,.56,t);
        const scale=ring.userData.radius;
        ring.scale.setScalar(scale*(.012+.988*dial)*depth);
        const sign=i%2?1:-1;
        const angle=(1-dial)*sign;
        ring.position.z=ring.userData.z-(1-dial)*(card?3.1:sign*3.1)-(card&&i<3? .54:0);
        ring.visible=(!special||kind==='roshan'||(kind==='dvizh'&&i===0))&&depth>0&&camera.position.z>ring.position.z-.65;
        ring.rotation.set(angle*(2.4+i*.44)+Math.sin(i+t*6)*.19,angle*(i+1)*1.14+Math.cos(i+t*5)*.24,
          i+sign*(t*(vinyl?6.65:2.1)+angle*1.4));
      });
      cogs.rotation.z=spin*pi*.6+open*1.34;
      cogs.scale.setScalar(.06+dial*.94);
      cogs.children.forEach((blade,i)=>{
        const angle=i*pi/4;
        const radius=1.28+1.5*open;
        blade.position.set(Math.cos(angle)*radius,Math.sin(angle)*radius,-.2);
        blade.rotation.z=angle+open*.95;
      });
      if(helm){
        const spread=smooth(.075,.388,t);
        plumes.scale.setScalar(dial);
        plumes.children.forEach((wing,i)=>{
          const sign=i===0?-1:1;
          wing.position.set(sign*(1.1+open*2.08),.09+.78*open,-.77+open*.9);
          wing.rotation.y=sign*(1.5*(1-spread)-1.2*open);
          wing.children.forEach((plate,j)=>{
            plate.rotation.z=-1.24+(1.42-.163*j)*spread+.64*open;
            plate.rotation.x=.33-.07*j;
          });
        });
      }
      if(vinyl){
        spectrum.position.z=-.42;
        spectrum.rotation.set(.26*lean,-.28*lean,t*1.95);
        spectrum.scale.setScalar(dial*(1+open*.39));
        for(let i=0;i<spectrum.count;i++){
          const a=tau*i/spectrum.count;
          const beat=.5+.5*Math.sin(a*7-t*24)*Math.cos(3*a+t*40);
          meter.position.set(-Math.sin(a)*1.76,Math.cos(a)*1.76,0);
          meter.rotation.z=a;
          meter.scale.y=.035+.69*beat*beat*(.65+.35*Math.sin(16*a+t*58));
          meter.updateMatrix();
          spectrum.setMatrixAt(i,meter.matrix);
        }
        spectrum.instanceMatrix.needsUpdate=true;
      }
      plane.rotation.set(lean*.53,lean*.47,0);
      plane.scale.setScalar(dial*(1+open*.74));
      plane.position.z=-.42;
      plane.children[0].scale.y=.22+open*.7;
      plane.children[1].scale.y=.26+open*.7;
      if(game)game.draw({t,dial,open,flight,camera,drum});
      rays.visible=t>.12;
      flare.position.set(0,0,-.85+Math.min(0,camera.position.z-1));
      const flash=Math.sin(open*pi);
      flare.scale.set(1.2+flash*6,1+flash*1.75,1);
      flare.material.opacity=(.16+flash*.87)*(kind==='gta'||kind==='ego'||kind==='strizh'? .24:1);
      renderer.render(scene,camera);
    };
  }
  camera.position.z=5;
  renderer.render(scene,camera);
  return {start,canvas:glCanvas,available:()=>!gl.isContextLost()};
}
