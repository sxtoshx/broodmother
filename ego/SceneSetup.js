import {abilityVisuals} from './AbilityVisuals.js?v=2026121604';
import {HeroModelLoader} from './HeroModelLoader.js?v=2026121602';
import {heroes} from './Draft.mjs?v=2026121604';
import {loadFootballer} from './Footballer.mjs?v=2026121502';
import {forceField} from './EnergyField.mjs?v=2026121501';
import {turfDetail} from './TurfDetail.js?v=2026121501';
import {stadiumLights} from './StadiumLights.js?v=2026121501';
import {pitchEffects} from './PitchEffects.js?v=2026121501';
import * as T from './vendor/three.module.min.js';
import {FIELD,shotPreview} from './core.mjs?v=2026121604';
import {createSupporters} from './spectacle.mjs?v=2026121306';
import {GLTFLoader,cloneSkeleton} from './vendor/three-gltf.mjs';
import {AnimatedPlayer} from './PlayerController.js?v=2026121502';
import {CameraRig} from './CameraRig.js?v=2026121501';
import {shotHitAmount} from './ShotSystem.js?v=2026121604';
const modelFiles={
  stadium:new URL('./assets/stadium.glb',import.meta.url).href,
  keeper:new URL('./assets/broodkeeper.glb',import.meta.url).href
};
async function loadModels(){
  const loader=new GLTFLoader();
  const values=await Promise.all([loadFootballer().then(player=>['player',player]),...Object.entries(modelFiles).map(async([name,path])=>[name,await loader.loadAsync(path)])]);
  return Object.fromEntries(values);
}
import {buildArenaMaterials} from './pbr.mjs?v=2026121501';
import {createPostFX} from './postfx.mjs?v=2026121501';
const X=FIELD.x,Z=FIELD.z,G=FIELD.goal,H=FIELD.bar;
const basic=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1});
const blend=(a,b,t)=>a+(b-a)*t;
function msh(p,g,m,x=0,y=0,z=0){const o=new T.Mesh(g,m);p.add(o);o.position.set(x,y,z);return o;}
function line(p,pts,color,alpha=1){const g=new T.BufferGeometry().setFromPoints(pts.map(v=>new T.Vector3(...v)));const o=new T.Line(g,new T.LineBasicMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}));p.add(o);return o;}
function ring(parent,r,y,color,opacity=1){
  const group=new T.Group();parent.add(group);const pts=[];
  for(let i=0;i<=64;i++){const a=i/64*Math.PI*2;pts.push([Math.cos(a)*r,y,Math.sin(a)*r]);}
  line(group,pts,color,opacity);return group;
}
function fieldLine(p,x1,z1,x2,z2,w,m){
  const length=Math.hypot(x1-x2,z1-z2);
  const pts=[];
  const nx=(z2-z1)/length*w*.5,nz=-(x2-x1)/length*w*.5;
  pts.push(x1+nx,.029,z1+nz,x2+nx,.029,z2+nz,x2-nx,.029,z2-nz,x1-nx,.029,z1-nz);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex([0,2,1,0,3,2]);
  msh(p,geo,m);
}
function rect(p,x,z,m,w=.05){
  fieldLine(p,-x,-z,x,-z,w,m);fieldLine(p,-x,z,x,z,w,m);fieldLine(p,-x,-z,-x,z,w,m);fieldLine(p,x,-z,x,z,w,m);
}
function canvasTex(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function board(parent,x,y,z,w,h,label,sub,color,angle=0){
  const map=canvasTex(512,128,c=>{
    c.fillStyle='#10152e';c.fillRect(0,0,512,128);
    c.strokeStyle=color;c.lineWidth=4;c.strokeRect(4,4,504,120);
    c.fillStyle=color;for(let i=0;i<5;i++){c.beginPath();c.moveTo(i*25,128);c.lineTo(i*25+96,0);c.lineTo(i*25+111,0);c.lineTo(i*25+15,128);c.fill();}
    c.fillStyle='#eef2fe';c.font='italic 900 46px sans-serif';c.fillText(label,150,61,350);
    c.fillStyle=color;c.font='700 18px monospace';c.fillText(sub,155,96);
  });
  const a=msh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,color:new T.Color(1.36,1.36,1.36)}),x,y,z);a.rotation.y=angle;
}
function arenaGeometry(scene,look,template){
  const architecture=template.scene;
  architecture.name='Stadium GLB';
  architecture.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  scene.add(architecture);
  const pitch=new T.Group();scene.add(pitch);
  const ink=look.neon(0xbafff7,1.65);ink.side=T.DoubleSide;
  const goalFrame=look.paint(0xe4f0f3,true);
  const plane=new T.PlaneGeometry(2*X+.32,2*Z+4.7);
  plane.setAttribute('uv1',plane.getAttribute('uv').clone());
  const floor=msh(pitch,plane,look.floor,0,.001,0);
  floor.rotation.x=-Math.PI*.5;floor.receiveShadow=true;
  rect(pitch,X-.75,Z-1.0,ink,.085);
  fieldLine(pitch,-X+.75,0,X-.75,0,.085,ink);msh(pitch,new T.RingGeometry(4.96,5.04,128),ink,0,.029,0).rotation.x=-Math.PI/2;
  const dot=msh(pitch,new T.CircleGeometry(.11,22),ink,0,.026,0);dot.rotation.x=-Math.PI*.5;
  const goalRod=(a,b,width=.067)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
    const rod=msh(pitch,new T.CylinderGeometry(width,width,dir.length(),12),goalFrame);
    rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());rod.position.copy(start).lerp(end,.5);rod.castShadow=rod.receiveShadow=true;
  };
  for(let s of [-1,1]){
    const end=s*(Z-.99);
    msh(pitch,new T.BoxGeometry(36,4,.32),look.paint(0x263452),0,1.9,s*(Z+5.25));
    msh(pitch,new T.BoxGeometry(35,.065,.09),look.neon(s<0?0xff659b:0x57b9ff,2.4),0,1.3,s*(Z+5.04));
    for(const [w,d] of [[8.9,6.6],[5.7,2.1]]){
      const start=end-s*d;fieldLine(pitch,-w,start,w,start,.08,ink);
      fieldLine(pitch,-w,start,-w,end,.08,ink);fieldLine(pitch,w,start,w,end,.08,ink);
    }
    for(const x of [-G,G]){
      goalRod([x,.02,s*Z],[x,H,s*Z]);
      goalRod([x,.025,s*(Z+2.25)],[x,H,s*(Z+2.25)],.042);
      goalRod([x,H,s*Z],[x,H,s*(Z+2.25)],.036);
    }
    goalRod([-G,H,s*Z],[G,H,s*Z]);
    for(let i=0;i<=15;i++){const x=-G+2*G*i/15;line(pitch,[[x,H,s*Z],[x,H,s*(Z+2.25)],[x,.04,s*(Z+2.25)]],0xc6deff,.48);}
    for(let i=0;i<=7;i++){const y=H*i/7;line(pitch,[[-G,y,s*Z],[-G,y,s*(Z+2.25)],[G,y,s*(Z+2.25)],[G,y,s*Z]],0xa8c6ff,.51);}
    board(pitch,0,H+1.6,s*(Z+4.66),12.8,2,s===-1?'BROODMOTHER':'EGO / ARENA',s===-1?'01  //  ВРАТАРЬ':'ПОДПОЛЬНАЯ ЛИГА',s===-1?'#fa70af':'#8ed0ff',s===-1?0:Math.PI);
    for(let i=-1;i<=1;i++)board(pitch,s*(X+.46),1.92,i*16,7,1.15,'STRIKER 07','NO OFFSIDE  /  NO MERCY','#d6ff57',s===1?-Math.PI/2:Math.PI/2);
  }
}
function football(scene,look){
  const map=canvasTex(256,128,c=>{c.fillStyle='#eaf4fd';c.fillRect(0,0,256,128);for(let r=0;r<4;r++)for(let i=0;i<7;i++){
    const x=i*43+(r%2?0:20),y=r*37; c.beginPath();for(let j=0;j<5;j++){const a=(j/5-.25)*Math.PI*2;c.lineTo(x+Math.cos(a)*11,y+Math.sin(a)*11);}c.closePath();c.fillStyle=(i+r)%3?'#18233d':'#557ffc';c.fill();
  }});
  const ball=msh(scene,new T.SphereGeometry(FIELD.ball,24,16),look.ball(map));
  ball.castShadow=ball.receiveShadow=true;
  const shadow=msh(scene,new T.PlaneGeometry(.96,.82),look.contact(.86),0,.015,0);shadow.rotation.x=-Math.PI/2;
  const marker=ring(scene,.55,.033,0xe8fe82,.85);
  return {ball,shadow,marker};
}
export async function createView(where){
  const models=await loadModels();
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  let cinema=!matchMedia('(pointer:coarse)').matches;
  const canShadow=renderer.capabilities.maxTextureSize>1024;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,cinema?1.15:1));

  renderer.shadowMap.enabled=cinema&&canShadow;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(59,1,.1,180);
  where.appendChild(renderer.domElement);
  const lookMat=buildArenaMaterials(T,renderer,X,Z),post=createPostFX(T,renderer,scene,camera);
  cinema=cinema&&post.available;renderer.shadowMap.enabled=cinema&&canShadow;
  const lights=stadiumLights(scene,canShadow);
  try{lookMat.environment(scene);}catch(error){console.warn('IBL unavailable; using the static light maps.',error);}
  arenaGeometry(scene,lookMat,models.stadium);
  const grass=turfDetail(scene,X,Z);
  const avatars=Array.from({length:6},(_,i)=>new AnimatedPlayer(T,i===5?models.keeper:models.player,cloneSkeleton,scene,{i,spider:i===5}));
  const spells=abilityVisuals(scene);
  const fieldFX=forceField(scene,FIELD);
  const teams=[new T.Color(0x00f0ff),new T.Color(0xff3b5c)];
  const aura={value:0},ballTint={value:teams[0]};
  function rim(material,tint,flash={value:0}){
    if(!material.isMeshStandardMaterial)return;
    material.onBeforeCompile=shader=>{
      shader.uniforms.teamTint=tint;
      shader.uniforms.flash=flash;
      shader.fragmentShader='uniform vec3 teamTint; uniform float flash;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edgeLight=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.45);
        float key=dot(normal,normalize(mat3(viewMatrix)*vec3(-.5,1.,.44)));
        outgoingLight*=.52+.46*smoothstep(.04,.11,key)+.18*smoothstep(.68,.75,key);
        outgoingLight+=teamTint*(edgeLight*(1.85+flash*4.)+.39*flash);
        #include <opaque_fragment>
      `);
    };
  }
  avatars.forEach((avatar,i)=>avatar.model.traverse(o=>{
    if(o.isMesh)for(const m of [o.material].flat())rim(m,{value:teams[i<3?0:1]},i===0?aura:undefined);
  }));
  const heroModels=new HeroModelLoader(models.player.scene,m=>rim(m,{value:teams[0]},aura));
  let showcase=null;
  function preview(canvas,hero){
    if(!canvas){
      if(showcase?.canvas){showcase.canvas=null;heroModels.select(null,null);}
      return;
    }
    if(!showcase){
      const stage=new T.Scene(),lens=new T.PerspectiveCamera(34,1,.05,30);
      stage.background=new T.Color(0x101216);
      const actor=new AnimatedPlayer(T,models.player,cloneSkeleton,stage);
      const accent=basic(0xffffff);
      msh(stage,new T.CylinderGeometry(.87,.95,.13,64),lookMat.paint(0x343b40),0,-.07);
      msh(stage,new T.CylinderGeometry(.89,.89,.025,64),accent,0,-.035);
      msh(stage,new T.RingGeometry(.77,.782,72),accent,0,1.02,-.52);
      const key=new T.DirectionalLight(0xfffaff,2.7);
      key.position.set(1,3,4);
      const back=new T.DirectionalLight(0xffffff,3.8);
      back.position.set(-2,1,-2);
      stage.add(key,back,new T.HemisphereLight(0xebf4ff,0xa0abb8,1.65));
      lens.position.set(0,1.44,4.2);lens.lookAt(0,.88,0);
      showcase={stage,lens,actor,accent,back};
    }
    const {actor,accent,back}=showcase;
    showcase.canvas=canvas;
    heroModels.select(actor,hero);
    accent.color.set(hero.color).multiplyScalar(2);
    back.color.set(hero.color);
  }
  function drawPreview(dt){
    const {stage,lens,actor,canvas}=showcase;
    const source=renderer.domElement,aspect=source.width/source.height;
    if(lens.aspect!==aspect){
      lens.aspect=aspect;
      lens.zoom=Math.min(1,aspect*.75);
      lens.updateProjectionMatrix();
    }
    const angle=Math.sin(performance.now()*.00072)*.55;
    actor.update({active:true,x:0,z:0,vx:0,vz:0,fx:Math.sin(angle),fz:Math.cos(angle)},0,dt);
    heroModels.update(actor);
    canvas.dataset.heroStatus=actor.root.userData.heroStatus;
    renderer.render(stage,lens);
    const w=Math.min(source.width,source.height*4/3),h=w*.75;
    canvas.getContext('2d').drawImage(source,(source.width-w)/2,(source.height-h)/2,w,h,0,0,canvas.width,canvas.height);
  }
  const contacts=avatars.map((avatar,i)=>{
    const v=msh(avatar.root,new T.PlaneGeometry(i===5?3.5:1.9,i===5?2.45:1.3),lookMat.contact(i===5?.73:.82),0,.014,0);
    v.rotation.x=-Math.PI/2;return v;
  });
  const orb=football(scene,lookMat),supporters=createSupporters(T,scene),rig=new CameraRig(T,camera,FIELD);
  rim(orb.ball.material,ballTint);
  let impact=0,board=false;
  const marker=new T.Group();
  scene.add(marker);
  for(const [width,opacity] of [[.028,1],[.09,.29],[.15,.12]]){
    const material=basic(0xffffff,opacity);
    material.toneMapped=false;
    marker.add(new T.Mesh(new T.RingGeometry(.54-width,.54+width,4),material));
  }
  const dots=Array.from({length:12},(_,i)=>msh(scene,new T.SphereGeometry(.055+i*.005,6,5),basic(0xd9ff4f,1-i*.035)));
  const moveFX=Array.from({length:20},(_,i)=>msh(scene,new T.BoxGeometry(.045,.044,.18+i*.012),basic(0xffffff,.75)));
  const moveRing=new T.Mesh(new T.RingGeometry(.87,1.02,36),new T.MeshBasicMaterial({color:0xc881ff,transparent:true,opacity:.65,side:T.DoubleSide,depthWrite:false}));
  moveRing.rotation.x=-Math.PI*.5;scene.add(moveRing);
  const passFlash=msh(scene,new T.BoxGeometry(.094,.035,1),basic(0x66ccff,.8));
  const passTip=msh(scene,new T.ConeGeometry(.145,.41,3),basic(0x96edff,.85));passTip.rotation.x=Math.PI/2;
  let crowdDelay=0;
  const effects=pitchEffects(scene);
  let lastClock=0,lastG=null,previewBeat=0,previewPoints=[];
  const resize=()=>{const w=where.clientWidth,h=where.clientHeight;camera.aspect=w/Math.max(1,h);camera.fov=w<h?68:59;camera.updateProjectionMatrix();renderer.setSize(w,h,false);post.resize();};
  resize();new ResizeObserver(resize).observe(where);
  function render(g,dt,{yaw=0,pitch=0,mode='menu',chargingAim=null,cheer=0}={}){
    if(showcase?.canvas)return drawPreview(dt);
    const p=g.players[0],b=g.ball,t=g.clock;
    const reset=lastG!==g;
    if(reset){
      delete where.dataset.heroStatus;
      heroModels.select(avatars[0],heroes.find(h=>h.id===g.heroId));
      impact=0;board=false;rig.snap();lastG=g;effects.reset();lights.refresh();lastClock=t;previewBeat=0;previewPoints=[];}
    rig.frame(g,dt,{mode,yaw,pitch});
    aura.value=mode==='playing'&&!p.down?(g.burst||0)/.34:0;
    ballTint.value=teams[(b.owner||b.last)?.team??0];
    fieldFX(g,dt,mode==='playing',reset,board);
    board=false;
    const zoom=1+.052*impact;
    if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix();}
    crowdDelay+=dt;
    if(crowdDelay>=1/25){supporters.update(performance.now()*.001,cheer);crowdDelay=0;}
    previewBeat+=dt;
    if(!chargingAim)previewPoints=[];
    else if(previewBeat>=1/16||!previewPoints.length){previewBeat=0;previewPoints=shotPreview(g,chargingAim);}
    dots.forEach((v,i)=>{const a=previewPoints[i];v.visible=!!a;if(a){v.position.set(a.x,a.y,a.z);v.material.color.setHex(Math.hypot(chargingAim.curve,chargingAim.vertical??0)>.12?0xff94be:0xe6ff80);}});
    for(const a of g.players){
      avatars[a.i].update(a,t,mode==='playing'||mode==='menu'?dt:0,a.human&&(g.sprinting||g.burst>0));
      if(a.human&&g.heroId){
        heroModels.update(avatars[0],a);
        where.dataset.heroStatus=avatars[0].root.userData.heroStatus;
      }
      contacts[a.i].material.opacity=(a.i===5?.73:.96)/(1+(a.y||0));
    }
    const e=p.effect, boosting=g.burst>0&&!p.down, active=e&&['rainbow','roulette','fake','slide'].includes(e.kind);
    const color=e?.kind==='rainbow'?0xffdf55:e?.kind==='roulette'?0x82eafc:e?.kind==='fake'?0xff91d9:e?.kind==='slide'?0xb3d6ff:0xd9ff4f;
    const fx=e?.x??p.fx,fz=e?.z??p.fz,fade=active?e.left/e.duration:boosting?g.burst/.34:0;
    moveRing.visible=!!active;moveRing.position.set(p.x,.056,p.z);moveRing.scale.setScalar(1+(1-fade)*1.8);
    moveRing.material.color.setHex(color);moveRing.material.opacity=Math.min(.76,fade);
    moveFX.forEach((v,i)=>{
      v.visible=(active||boosting)&&i/25<fade+.37;
      if(!v.visible)return;
      const length=(i%7)*.34+.1, side=Math.sin(i*8.46+t*10)*(.33+(1-fade)*.63);
      v.position.set(p.x-fx*length-fz*side,.10+(i%4)*.085,p.z-fz*length+fx*side);
      v.rotation.y=Math.atan2(fx,fz);v.material.color.setHex(color);v.material.opacity=fade*(.37+(i%4)*.12);
    });
    const armed=g.airInput?.button==='shot'||p.aerial?.input.button==='shot'&&!p.aerial.released;
    marker.visible=(g.canVolley||!!(armed&&p.aerial))&&mode==='playing';
    if(marker.visible){
      for(const mesh of marker.children)mesh.material.color.setHex(armed?0xc8ff00:0xffffff);
      marker.position.set(b.x,b.y,b.z);
      marker.quaternion.copy(camera.quaternion);
      marker.scale.setScalar(1+.055*Math.sin(t*12));
    }
    orb.ball.position.set(b.x,b.y,b.z);orb.shadow.position.set(b.x,.017,b.z);orb.shadow.scale.setScalar(1+Math.min(1.7,(b.y-.32)*.45));orb.shadow.material.opacity=Math.max(.18,.85-(b.y-.32)*.24);orb.marker.position.set(b.x,0,b.z);
    const diff=Math.max(0,Math.min(.04,t-lastClock));
    if(b.ballSpin&&!b.owner&&b.y>FIELD.ball+.01){
      orb.ball.rotation.x+=b.ballSpin.x*diff;
      orb.ball.rotation.y+=b.ballSpin.y*diff;
      orb.ball.rotation.z+=b.ballSpin.z*diff;
    }else{
      orb.ball.rotation.x+=b.vz*diff/Math.max(.35,b.y);
      orb.ball.rotation.z-=b.vx*diff/Math.max(.35,b.y);
    }
    lastClock=t;
    orb.marker.scale.setScalar(1+Math.sin(t*6)*.1);
    spells(g);
    effects.update(g,camera,diff);
    grass.visible=cinema;
    lights.update(cinema);
    post.render(scene,camera,{enabled:cinema,impact,burst:aura.value});
    impact=Math.max(0,impact-dt*4.8);
  }
  where.dataset.rendererRevision=T.REVISION; where.dataset.shadowFilter='pcf-soft';
  where.dataset.quality=cinema?'cinema':'light';
  function groundTarget(){
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(0,0),camera);
    return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())??ray.ray.at(45,new T.Vector3());
  }
  return {render,preview,groundTarget,setKit(color){return avatars[0].setTeamTint(color);},snap(){rig.snap();},action(e){
    if(e.type==='ultimate'&&e.name==='Mana Void'){impact=1;rig.hit(.17);}
    if(e.type==='board')board=true;
    if(e.type==='goal'||e.power>=.73||e.type==='special')impact=1;
    if(e.type==='aerial'){
      avatars[e.who].trigger(e.kind,e.duration);
    }else if(e.type==='airHit'&&e.who===0){
      rig.hit(.12);
    }else if(e.type==='intercept'){
      avatars[e.who].trigger(e.kind,e.duration+.26);
    }else if(['shot','curl','special','effortShot','volley','botShot','pass','botPass','clear','lift'].includes(e.type)){
      const avatar=avatars[e.who];
      if(!['Dive','SlideTackle','VolleyKick','BicycleKick'].includes(avatar?.animation.forced?.name))
        avatar?.trigger(e.type==='volley'?'VolleyKick':'kick',e.type==='pass'?.27:.40);
      if(e.who===0)rig.hit(shotHitAmount(e.type,e.power));
    }else if(['slide','lunge','steal','botTackle'].includes(e.type))avatars[e.who??0]?.trigger('tackle',.35);
  },
    get cinematic(){return cinema;},get supportsCinematic(){return post.available;},
    setCinematic(enabled){
      cinema=!!enabled&&post.available;where.dataset.quality=cinema?'cinema':'light';
      renderer.shadowMap.enabled=cinema&&canShadow;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,cinema?1.15:1));
      lights.refresh();resize();return cinema;
    }
  };
}
