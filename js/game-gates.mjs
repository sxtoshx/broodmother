import * as T from './three.min.js';

const pi=Math.PI,tau=2*pi;
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const palette={
  dvizh:['#ff8938','#ffe2a1','#42100a'],
  strizh:['#ff9055','#ffeabc','#371831'],
  gta:['#72eaff','#ff6fbe','#17113b'],
  ego:['#73ffed','#48b0ff','#002534'],
  roshan:['#ffce61','#ff540e','#390706']
};

function reverse(c,kind,circle){
  const [ink,hot,base]=palette[kind];
  const grad=c.createLinearGradient(-320,-512,320,512);
  for(const [p,color] of [[0,hot],[.41,ink],[.55,'#fff6dc'],[.7,ink],[1,hot]])grad.addColorStop(p,color);
  c.fillStyle='#070608';
  c.fillRect(-320,-512,640,1024);
  const light=c.createRadialGradient(0,0,15,0,0,556);
  light.addColorStop(0,base);light.addColorStop(1,'#060508');
  c.fillStyle=light;c.fillRect(-320,-512,640,1024);
  c.strokeStyle=grad;
  for(const d of [9,20,45]){
    c.lineWidth=d===20?4:1.6;
    c.strokeRect(d-320,d-512,640-d*2,1024-d*2);
  }
  for(const sign of [-1,1]){
    c.save();c.scale(1,sign);
    c.fillStyle=grad;
    for(let i=-9;i<=9;i++)c.fillRect(23*i-6,-460,12,i%3===0?19:8);
    c.lineWidth=3;
    c.beginPath();c.moveTo(-269,-329);c.lineTo(0,-421);c.lineTo(269,-329);c.stroke();
    c.restore();
  }
  c.save();
  for(let i=0;i<80;i++){
    c.rotate(tau/80);
    c.fillStyle=i%4?ink+'80':grad;
    c.fillRect(-2,-262,4,i%4?9:17);
  }
  c.restore();
  circle(c,266,grad,3);circle(c,239,grad,5);
  c.fillStyle=grad;c.strokeStyle=grad;c.lineWidth=5;
  c.textAlign='center';c.textBaseline='middle';
  if(kind==='dvizh'){
    c.fillStyle=grad;c.beginPath();c.arc(0,-40,164,0,tau);c.fill();
    c.fillStyle='#200907';
    for(let i=-8;i<=8;i++){
      const h=57+99*(.5+.5*Math.cos(i*13.97));
      c.fillRect(20*i-10,32-h,22,h+66);
      for(let j=1;j<h/14;j+=2){
        c.fillStyle=ink;c.fillRect(20*i-6,32-h+j*12,6,6);c.fillStyle='#200907';
      }
    }
    c.fillRect(-227,-16,454,129);c.fillStyle=grad;
    c.font='900 119px Arial';c.fillText('ДВИЖ',0,54,410);
    c.fillRect(-178,124,356,6);
  }else if(kind==='strizh'){
    c.shadowColor=ink;c.shadowBlur=18;
    c.beginPath();c.arc(0,-16,151,0,tau);c.fill();
    c.shadowBlur=0;
    c.fillStyle='#24101e';
    const swift=new Path2D('M0 -84 Q16 -83 22 -61 Q130 -117 225 48 Q109 -43 34 -9 L15 48 L38 115 L0 77 L-38 115 L-15 48 L-34 -9 Q-109 -43 -225 48 Q-130 -117 -22 -61 Q-16 -83 0 -84Z');
    c.lineWidth=7;c.stroke(swift);c.fill(swift);
    c.fillStyle=grad;c.font='bold 54px Georgia';c.fillText('СТРИЖ',0,334);
  }else if(kind==='gta'){
    c.save();c.rotate(-pi*.77);
    for(let i=0;i<=60;i++){
      c.fillStyle=i>46?hot:ink;
      c.fillRect(-3,-221,6,i%5?14:38);
      c.rotate(1.54*pi/60);
    }
    c.restore();
    c.lineWidth=9;c.shadowColor=hot;c.shadowBlur=22;
    c.beginPath();c.moveTo(-26,12);c.lineTo(157,-103);c.lineTo(-14,28);c.fill();
    circle(c,21,ink,8);
    c.font='bold 113px Georgia';c.fillText('VI',0,130);
  }else if(kind==='ego'){
    c.shadowColor=ink;c.shadowBlur=23;
    for(let i=0;i<5;i++){
      c.beginPath();c.moveTo(0,-99);c.lineTo(0,-217);c.stroke();c.rotate(tau/5);
    }
    c.beginPath();
    for(let i=0;i<5;i++)c.lineTo(Math.sin(i*tau/5)*103,-Math.cos(i*tau/5)*103);
    c.closePath();c.fill();
    circle(c,204,grad,5);
    c.font='900 57px Arial';c.fillText('3 × 3',0,336);
  }else{
    c.shadowBlur=20;c.shadowColor=hot;
    const crest=new Path2D('M0 -187 L162 -119 L135 46 Q116 127 0 202 Q-116 127 -135 46 L-162 -119 Z');
    c.lineWidth=12;c.stroke(crest);c.scale(.85,.85);c.lineWidth=3;c.stroke(crest);
    c.beginPath();c.moveTo(0,-135);c.lineTo(79,-6);c.lineTo(0,131);c.lineTo(-79,-6);c.closePath();c.fill();
  }
}

function avenue({root,mesh,solid,metal,paint,flat}){
  const city=new T.Group();
  root.add(city);
  const tower=new T.BoxGeometry(1,1,1);
  const concrete=solid(0x291413),lit=solid(0xff9a41);
  const windows=new T.InstancedMesh(tower,lit,1920);
  windows.frustumCulled=false;
  const item=new T.Object3D();
  let n=0;
  for(const side of [-1,1])for(let i=0;i<10;i++){
    const height=2.2+1.88*(.5+.5*Math.sin(i*12.23+side*2.7));
    const x=side*(1.9+.29*Math.sin(i*.86)),z=-1.52-1.6*i;
    const wall=mesh(city,tower,concrete);
    wall.scale.set(1.12,height,1.26);
    wall.position.set(x,height*.5-1.57,z);
    for(let j=0;j<8;j++)for(let k=0;k<6;k++){
      if(j*.41>height-.25||Math.sin(i*259+j*73+k*5+side)<-.16)continue;
      item.scale.set(.014,.15,.106);
      item.position.set(x-side*.566,j*.41-1.32,z-.51+k*.2);
      item.updateMatrix();windows.setMatrixAt(n++,item.matrix);
      item.scale.set(.088,.15,.014);
      item.position.set(x-.453+k*.181,j*.41-1.32,z+.636);
      item.updateMatrix();windows.setMatrixAt(n++,item.matrix);
    }
    const cornice=mesh(city,tower,lit);
    cornice.position.set(x,height-1.58,z);cornice.scale.set(1.15,.016,1.29);
  }
  windows.count=n;city.add(windows);
  const pavement=paint(320,768,c=>{
    c.fillStyle='#140807';c.fillRect(-160,-384,320,768);
    for(let i=0;i<800;i++){
      const x=Math.sin(87*i)*144,y=368*Math.sin(131*i);
      c.fillStyle=Math.abs(x)>110?'#e26e1a47':'#ffa83c0d';
      c.fillRect(x,y,Math.cos(i)*20,1+i%3);
    }
    c.fillStyle='#492319';
    for(let i=-364;i<384;i+=54)c.fillRect(-2,i,4,23);
  });
  const street=mesh(city,new T.PlaneGeometry(5,17),flat(pavement));
  street.rotation.x=-pi/2;street.position.set(0,-1.56,-9.25);
  const bricks=new T.InstancedMesh(tower,metal(.77,.21,.036),56);
  bricks.frustumCulled=false;root.add(bricks);
  return ({dial,flight,open,t})=>{
    city.scale.y=Math.max(.001,dial);
    city.position.z=-4*(1-open);
    city.position.y=-1.6*(1-dial);
    city.visible=dial>.05;
    city.rotation.z=.1*Math.sin(flight*tau);
    for(let i=0;i<bricks.count;i++){
      const a=i/28*tau,sign=i<28?1:-1;
      const r=1.81+.24*sign+open*open*(.94+.49*Math.cos(23*i));
      item.position.set(r*Math.cos(a),r*Math.sin(a),-1.4+(i%5)*.045+open*(1.6+Math.sin(7*i)));
      item.scale.set(.33,.31,.32);
      item.rotation.set(open*(i%5)*.8,open*2.3,a+pi/2+open*sign*3);
      item.updateMatrix();bricks.setMatrixAt(i,item.matrix);
    }
    bricks.instanceMatrix.needsUpdate=true;
    bricks.scale.setScalar(Math.max(.001,dial));
    bricks.rotation.z=1.2*(1-dial)+.32*t;
    bricks.visible=dial>.01&&flight<.47;
  };
}

function rooftops({root,mesh,solid,paint,flat}){
  const city=new T.Group(),bird=new T.Group();
  root.add(city,bird);
  const blocks=[],item=new T.Object3D();
  function box(x,y,z,w,h,d,color){
    item.position.set(x,y,z);item.scale.set(w,h,d);item.updateMatrix();
    blocks.push([item.matrix.clone(),color]);
  }
  const facade=paint(384,1024,c=>{
    c.translate(-192,-512);
    const dusk=c.createLinearGradient(0,0,0,1024);
    dusk.addColorStop(0,'#432438');dusk.addColorStop(.24,'#1c152d');dusk.addColorStop(1,'#0b0a1a');
    c.fillStyle=dusk;c.fillRect(0,0,384,1024);
    const lights=['#f29a55','#ffdc9b','#fa7450','#a76b72'];
    for(let row=0;row<22;row++)for(let col=0;col<8;col++){
      const x=col*48+11,y=row*46+12,n=col+row*39;
      c.fillStyle='#100c1e';c.fillRect(x-2,y-2,28,30);
      c.fillStyle='#735263';c.fillRect(x-4,y+27,32,2);
      if(Math.sin(n*2.35)<.24)continue;
      c.fillStyle=lights[(row+col*3)&3];
      c.shadowColor='#ff6c30aa';c.shadowBlur=10;
      c.fillRect(x,y,24,24);c.shadowBlur=0;
      c.fillStyle='#2e1628';c.fillRect(x+9,y,2,24);c.fillRect(x,y+7,24,2);
    }
  });
  const towers=new T.InstancedMesh(new T.BoxGeometry(3.8,12,2.52),flat(facade),16);
  const wallMatrix=new T.Matrix4();
  city.add(towers);
  for(let i=-16;i<=16;i++){
    const x=i*1.72,z=-22+Math.cos(i*25.6);
    const top=-.5+2.3*Math.sin(i*5.2);
    box(x,top-7,z,1.8,14,2,0x54243e);
    box(x+.4,top,z,.06,1.3,1,0x54243e);
    for(let j=0;j<20;j++){
      if(Math.sin(j*23+i*78)<-.25)continue;
      box(x-.6+j%4*.4,top-.39-Math.floor(j/4)*.64,z+1.01,.14,.22,.02,0xae5260);
    }
  }
  box(0,-8.6,-10,8,.1,27,0x190f24);
  for(const side of [-1,1]){
    box(side*1.52,-8.51,-10,.18,.04,27,0x4c263a);
    for(let i=0;i<32;i++){
      const z=2-i*.71;
      box(side*.08,-8.51,z,.025,.02,.28,0xad5962);
      if(i%3===0)box(side*1.53,-8.47,z,.096,.07,.22,0xff945d);
      if(Math.sin(i*463+side)>.4)box(side*.68,-8.48,z,.12,.034,.55,side>0?0xfd573d:0xffcd93);
    }
  }
  for(const side of [-1,1])for(let i=0;i<8;i++){
    const z=1.6-i*2.9,x=side*(4.48+.38*Math.sin(i*2.4+side));
    const top=-.95+1.5*Math.sin(1.33*i+side);
    const wall=i<4?0x110e21:0x2a172e,rim=i<4?0x483049:0x653449;
    towers.setMatrixAt(i+(side>0?8:0),wallMatrix.makeTranslation(x,top-6,z));
    box(x,top,z,3.86,.11,2.58,rim);
    box(x-side*1.93,top,z,.028,.029,2.58,0xff9967);
    box(x-side*.87,top+.25,z,.81,.45,.69,wall);
    box(x-side*.87,top+.49,z,.89,.05,.77,rim);
    if(i%2===0){
      box(x-side*1.15,top+.97,z-.8,.03,1.96,.03,wall);
      box(x-side*1.15,top+1.65,z-.8,.57,.03,.03,wall);
      box(x-side*1.15,top+1.96,z-.8,.054,.064,.054,0xff493d);
    }
    for(let j=0;j<3;j++)box(x-side*1.72,top+.15,z-1+j,.029,.27,.029,wall);
    box(x-side*1.72,top+.28,z,.03,.03,2,wall);
  }
  const skyline=new T.InstancedMesh(new T.BoxGeometry(),solid(0xffffff),blocks.length);
  const tint=new T.Color();
  blocks.forEach(([matrix,color],i)=>{
    skyline.setMatrixAt(i,matrix);skyline.setColorAt(i,tint.setHex(color));
  });
  city.add(skyline);
  const ink=solid(0x0b0917),blue=solid(0x352445),fire=solid(0xffaf63),gold=solid(0xffeda4);
  ink.side=T.DoubleSide;
  function feather(parent,material,z,draw){
    const shape=new T.Shape();
    draw(shape);
    return mesh(parent,new T.ShapeGeometry(shape),material,z);
  }
  const wings=[];
  for(const side of [-1,1]){
    const half=new T.Group(),wing=new T.Group();
    half.scale.x=side;
    bird.add(half);half.add(wing);wings.push(wing);
    wing.position.set(.058,.1,0);
    feather(wing,fire,0,s=>{
      s.moveTo(0,.12);s.bezierCurveTo(.47,.57,.94,.18,1.32,-.5);
      s.quadraticCurveTo(.56,.16,0,-.17);
    });
    feather(wing,ink,.012,s=>{
      s.moveTo(0,.1);s.bezierCurveTo(.47,.51,.94,.16,1.32,-.5);
      s.quadraticCurveTo(.68,-.06,.25,-.17);s.lineTo(0,-.29);
    });
    feather(wing,blue,.024,s=>{
      s.moveTo(0,.03);s.quadraticCurveTo(.5,.4,1.08,-.2);
      s.quadraticCurveTo(.5,.19,0,-.19);
    });
    feather(wing,gold,.036,s=>{
      s.moveTo(.4,.26);s.quadraticCurveTo(.89,.22,1.32,-.5);
      s.quadraticCurveTo(.88,.16,.4,.26);
    });
    for(let i=0;i<4;i++)feather(wing,blue,.018,s=>{
      s.moveTo(.06,.08);s.quadraticCurveTo(.23,-.025,.48+i*.16,-.18-i*.055);
      s.quadraticCurveTo(.21,-.055,.06,-.04);
    });
    feather(half,ink,0,s=>{
      s.moveTo(0,-.06);s.lineTo(.09,-.22);s.lineTo(.22,-.76);s.lineTo(0,-.51);
    });
  }
  const body=mesh(bird,new T.SphereGeometry(1,16,12),ink,.04);
  body.scale.set(.136,.391,.12);
  const head=mesh(bird,body.geometry,ink,.092);
  head.scale.set(.104,.126,.104);head.position.y=.285;
  const crown=mesh(bird,body.geometry,fire,.078);
  crown.scale.set(.111,.129,.105);crown.position.y=.295;
  const mantle=mesh(bird,body.geometry,blue,.129);
  mantle.scale.set(.103,.227,.041);mantle.position.y=-.014;
  return ({t,dial,open,camera})=>{
    const flight=smooth(.49,1,t),bank=Math.sin(tau*flight),lift=Math.sin(pi*flight);
    city.visible=dial>.01;
    city.position.y=-6*(1-dial);
    camera.position.set(-.32*bank,1.6*open-1.16*lift,4.62-16*flight);
    camera.rotation.set(-.11*open+.12*lift,0,-.095*bank);
    bird.visible=open>.01;
    const dive=smooth(.41,.84,flight),distance=5.8-2.69*lift;
    const x=-.38*bank*(1-dive)+.17*distance*.91*dive;
    const y=-.13*lift+.16*distance*.91*dive/Math.min(1,camera.aspect);
    bird.position.set(x,y,-distance).applyQuaternion(camera.quaternion).add(camera.position);
    bird.scale.setScalar((.32+.68*open)*(1-.91*smooth(.28,.92,flight)));
    bird.rotation.set(-.88+.27*bank,-.38*bank,.45*bank);
    for(const wing of wings){
      wing.rotation.z=-1.24*(1-open);
      wing.rotation.y=.72*Math.sin((flight-.23)*tau*1.75)*(1-flight);
    }
  };
}

function highway({root,solid,paint}){
  const track=new T.Group();
  root.add(track);
  const box=new T.BoxGeometry(1,1,1),ice=solid(0x9befff),rose=solid(0xff498d);
  const rows=new Map(),item=new T.Object3D();
  function line(x,y,z,w,h,d,m,tilt=0){
    if(!rows.has(m))rows.set(m,[]);
    item.position.set(x,y,z);item.scale.set(w,h,d);item.rotation.z=tilt;
    item.updateMatrix();rows.get(m).push(item.matrix.clone());
  }
  const light=paint(128,128,c=>{
    const glow=c.createRadialGradient(0,0,0,0,0,64);
    glow.addColorStop(0,'#fff');glow.addColorStop(.15,'#ffffff8a');glow.addColorStop(1,'#ffffff00');
    c.fillStyle=glow;c.fillRect(-64,-64,128,128);
  });
  const lamps=[ice,rose].map(m=>new T.SpriteMaterial({map:light,color:m.color,blending:T.AdditiveBlending,depthWrite:false}));
  line(0,-1.34,-12,9,.05,22,solid(0x100e23));
  for(let i=0;i<18;i++){
    const z=-1.8-1.19*i;
    line(0,-1.308,z,.045,.02,.56,ice);
    for(const sign of [-1,1]){
      const color=sign===1?rose:ice;
      line(sign*1.52,-.1,z,.026,2.77,.035,color,sign*.25);
      line(sign*.81,1.24,z,.77,.026,.034,color);
      const lamp=new T.Sprite(lamps[sign===1?1:0]);
      lamp.scale.set(.86,.43,1);lamp.position.set(sign*.59,1.235,z+.02);
      track.add(lamp);
      line(sign*1.66,-1.25,z,.08,.04,.57,color);
    }
  }
  for(const sign of [-1,1]){
    const color=sign===1?rose:ice;
    for(const y of [-1.278,-.78,.44])line(sign*(1.495-y*.255),y,-12,.034,.027,22,color);
    for(let i=0;i<8;i++){
      line(sign*(1.65+i*.23),-1.29,-12,.022,.03,22,color);
    }
  }
  for(const [material,matrices] of rows){
    const bars=new T.InstancedMesh(box,material,matrices.length);
    matrices.forEach((m,i)=>bars.setMatrixAt(i,m));
    track.add(bars);
  }
  return ({dial,open,flight,camera})=>{
    track.visible=dial>.02;
    track.scale.setScalar(dial*(1+.2*open));
    track.position.z=-(1-dial)*6+open*2.5;
    track.rotation.z=-.52*(1-dial)+.13*Math.sin(flight*tau);
    camera.position.y-=.53*flight;
    camera.rotation.z-=.18*Math.sin(flight*tau);
  };
}

function arena({root,mesh,solid,metal}){
  const ball=new T.Group();
  root.add(ball);
  const skin=solid(0x051528),seam=solid(0x35fbff);
  const white=metal(.73,.97,1),navy=metal(.018,.15,.22);
  mesh(ball,new T.SphereGeometry(.953,36,24),skin);
  const shape=new T.IcosahedronGeometry(1,0),pos=shape.attributes.position;
  const centers=new Map(),edges=[];
  const point=i=>new T.Vector3().fromBufferAttribute(pos,i);
  function patch(vertices,mid,material){
    const p=[];
    const inset=vertices.map(v=>v.clone().lerp(mid,.05).normalize());
    for(const [i,v] of inset.entries()){
      const w=inset[(i+1)%inset.length];
      p.push(...mid.toArray(),...v.toArray(),...w.toArray());
      edges.push(...v.toArray(),...w.toArray());
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.computeVertexNormals();
    mesh(ball,geo,material);
  }
  for(let i=0;i<pos.count;i+=3){
    const face=[point(i),point(i+1),point(i+2)];
    const mid=face[0].clone().add(face[1]).add(face[2]).normalize();
    const hex=[];
    for(const [k,v] of face.entries()){
      const key=v.toArray().join(',');
      if(!centers.has(key))centers.set(key,{v,rim:[]});
      const w=face[(k+1)%3],a=v.clone().lerp(w,1/3).normalize();
      centers.get(key).rim.push(a);
      hex.push(a,v.clone().lerp(w,2/3).normalize());
    }
    patch(hex,mid,white);
  }
  shape.dispose();
  for(const {v,rim} of centers.values()){
    const x=rim[0].clone().projectOnPlane(v),y=v.clone().cross(x);
    const angle=p=>Math.atan2(y.dot(p),x.dot(p));
    rim.sort((a,b)=>angle(a)-angle(b));
    patch(rim,v,navy);
  }
  const lines=new T.BufferGeometry();
  lines.setAttribute('position',new T.Float32BufferAttribute(edges,3));
  ball.add(new T.LineSegments(lines,new T.LineBasicMaterial({color:0x9ffffe})));
  const hoops=Array.from({length:9},(_,i)=>mesh(root,new T.TorusGeometry(1+i*.054,i%3===0?.025:.009,6,6),i%3?seam:navy));
  return ({dial,flight,t,open,camera})=>{
    hoops.forEach((hoop,i)=>{
      hoop.position.z=-.9-i*.93;
      hoop.rotation.set((1-dial)*1.6,.24*Math.sin(t*7+i),i*.25+t*(i%2?1:-1)*1.5);
      hoop.scale.setScalar(dial*1.93);
    });
    const kick=smooth(.6,.915,t);
    ball.visible=open>.01&&flight<.63;
    ball.scale.setScalar(.43+.31*open);
    ball.position.set(.32*Math.sin(kick*pi),.19*Math.sin(kick*pi),-1.86+kick*3.1);
    camera.position.z+=1.75*Math.sin(flight*pi);
    ball.rotation.set(-4*kick,8*t,2.4*t);
  };
}

function treasure({root,mesh,gold,metal,solid}){
  const shield=new T.Group();
  root.add(shield);
  const red=metal(.97,.062,.015),obsidian=metal(.16,.049,.022);
  const plate=new T.Shape();
  plate.moveTo(0,.96);plate.lineTo(.79,.6);plate.lineTo(.65,-.25);
  plate.quadraticCurveTo(.59,-.57,0,-1);
  plate.quadraticCurveTo(-.59,-.57,-.65,-.25);
  plate.lineTo(-.79,.6);plate.closePath();
  const carving=new T.ExtrudeGeometry(plate,{depth:.085,bevelSegments:2,bevelThickness:.038,bevelSize:.038});
  for(const [i,m] of [gold,obsidian,gold,red,obsidian].entries()){
    mesh(shield,carving,m,.082*i).scale.setScalar(1-.087*i);
  }
  const ruby=mesh(shield,new T.OctahedronGeometry(.42),red,.57);
  ruby.scale.set(.64,1.31,.66);
  const iris=mesh(shield,new T.OctahedronGeometry(.19),solid(0xffda73),.77);
  iris.scale.set(.31,1.32,.42);
  const spikes=[];
  for(const sign of [-1,1])for(let i=0;i<4;i++){
    const blade=mesh(shield,new T.OctahedronGeometry(.57),gold,-.06*i);
    blade.scale.set(.22,1.26-.16*i,.21);
    spikes.push({blade,i,sign});
  }
  return ({t,open,camera,drum})=>{
    const appear=smooth(.51,.73,t),exit=smooth(.83,1,t);
    camera.position.set(0,0,4.62);
    camera.rotation.z=0;
    shield.visible=appear>.001;
    shield.scale.setScalar(.28+.86*appear-.73*exit);
    shield.position.z=-1.42+2.16*appear-2*exit;
    shield.rotation.set(.16*Math.sin(10*t),-1.65*(1-appear)+.24*Math.sin(t*9)+exit*1.65,0);
    for(const {blade,i,sign} of spikes){
      blade.position.set(sign*(.39+.31*appear),.52-.238*i,0);
      blade.rotation.z=-sign*(.36+appear*(.31+.29*i));
    }
    drum.visible=open<.94;
  };
}

const scenes={dvizh:avenue,strizh:rooftops,ego:arena,gta:highway,roshan:treasure};

export function buildGameGate(kind,kit){
  const root=new T.Group();
  const solid=color=>new T.MeshBasicMaterial({color});
  const map=kit.paint(640,1024,c=>reverse(c,kind,kit.circle));
  const back=kit.flat(map,T.BackSide);
  const draw=scenes[kind]({...kit,root,solid});
  return {root,back,draw};
}
