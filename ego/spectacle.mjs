export function createSupporters(T, scene) {
  const stands=new T.Group();scene.add(stands);
  const box=new T.BoxGeometry(1,1,1);
  const crowd=[];
  let randomSeed=947303;
  const rnd=()=>((randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0)/4294967296);
  function person(x,y,z,yaw,section) {
    const opts=[0x4768a1,0xb184d9,0x719ff2,0xe361a0,0xa5bcdf,0xe7d59b,0x40559c,0x9fe5ee];
    const skins=[0xeeb494,0x8a5a51,0xc98271,0xf1c5a5,0xa67162];
    crowd.push({x,y,z,yaw,section,phase:rnd()*6.28, speed:2.1+rnd()*2, scale:.72+rnd()*.35, top:opts[(rnd()*opts.length)|0], skin:skins[(rnd()*skins.length)|0]});
  }
  // Existing long side terraces. Fill the places above each riser, plus
  // new end stands in the camera's normal attacking sightline.
  for(const s of [-1,1]){
    for(let row=0; row<6; row++)for(let j=0;j<35;j++){
      if(j%8===7||rnd()<.06)continue;
      person(s*(19+row*1.14),.71+row*.80,-28.0+j*1.63+(rnd()-.5)*.51,-s*Math.PI/2,s);
    }
    for(let row=0; row<4; row++){
      const h=3.65+row*.79,d=34.1+row*1.13;

      for(let j=0;j<29;j++){
        if(j%7===6||rnd()<.08)continue;
        person(-17.05+j*1.21+(rnd()-.5)*.36,h+.035,s*d,s===-1?0:Math.PI,s*(row+2));
      }
    }
  }
  const fanBasic = new T.MeshBasicMaterial({color:0xffffff});
  const trunk=new T.InstancedMesh(box,fanBasic,crowd.length);
  const head=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),fanBasic,crowd.length);
  const arm=new T.InstancedMesh(box,fanBasic,crowd.length*2);
  for(const m of [trunk,head,arm]){m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;stands.add(m);}
  const dummy=new T.Object3D(),q=new T.Quaternion(),uq=new T.Quaternion();
  const axis=new T.Vector3(0,1,0),color=new T.Color();
  for(let i=0;i<crowd.length;i++){
    const p=crowd[i];
    trunk.setColorAt(i,color.setHex(p.top)); head.setColorAt(i,color.setHex(p.skin));
    arm.setColorAt(i*2,color.setHex(p.top).multiplyScalar(1.18));arm.setColorAt(i*2+1,color.setHex(p.top).multiplyScalar(1.18));
  }
  function limb(o,i,p,x,y,z,sx,sy,sz,raise=0){
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),k=p.scale;
    dummy.position.set(p.x+k*(x*c+z*s),p.y+k*y,p.z+k*(-x*s+z*c));
    dummy.scale.set(sx*k,sy*k,sz*k);
    dummy.rotation.set(0,0,raise);
    q.setFromAxisAngle(axis,p.yaw);uq.copy(dummy.quaternion);dummy.quaternion.multiplyQuaternions(q,uq);
    dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);
  }
  const flags=[];
  const poleM=new T.MeshBasicMaterial({color:0xe9ece7});
  function flag(x,y,z,yaw,words,palette,w=4.2,h=1.38){
    const c=document.createElement('canvas');c.width=512;c.height=176;
    const g=c.getContext('2d');g.fillStyle=palette[0];g.fillRect(0,0,512,176);
    g.strokeStyle=palette[1];g.lineWidth=8;g.strokeRect(5,5,502,166);
    for(let i=0;i<8;i++){
      const x=i*76-36;g.fillStyle=palette[1];
      g.beginPath();g.moveTo(x,176);g.lineTo(x+14,176);g.lineTo(x+83,0);g.lineTo(x+70,0);g.fill();
    }
    g.fillStyle=palette[0];g.fillRect(24,46,464,84);
    g.strokeStyle=palette[1];g.lineWidth=3;g.strokeRect(25,47,462,82);
    g.font='900 62px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffffff';g.fillText(words,256,89,421);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const geometry=new T.PlaneGeometry(w,h,12,4), material=new T.MeshBasicMaterial({map,side:T.DoubleSide});
    const banner=new T.Mesh(geometry,material), rt=new T.Group();
    stands.add(rt);rt.position.set(x,y,z);rt.rotation.y=yaw;rt.add(banner);
    const pole=new T.Mesh(new T.CylinderGeometry(.026,.032,h+1.02,5),poleM);
    pole.position.set(-w/2,-.44,-.018);rt.add(pole);
    const hPos=geometry.attributes.position;
    flags.push({rt,banner,hPos,phase:rnd()*6.28,w,baseY:y});
  }
  const blue=['#354381','#819ef9'],pink=['#632845','#d9558c'], lime=['#303838','#8caf3f'];
  for(const s of [-1,1]){
    flag(-9.65,8.52,s*34.7,s===-1?0:Math.PI,s===-1?'ДОБРЯНКА':'ВПЕРЁД',blue,6.6,1.72);
    flag(9.65,8.52,s*34.7,s===-1?0:Math.PI,s===-1?'ВПЕРЁД':'ДОБРЯНКА',pink,6.6,1.72);
    flag(s*21.35,4.27,-12.1,-s*Math.PI/2,'ДОБРЯНКА',pink,5.25);
    flag(s*21.35,4.26,5.4,-s*Math.PI/2,'ВПЕРЁД',blue,5.25);
    flag(s*24.0,6.45,22.0,-s*Math.PI/2,'ДОБРЯНКА',lime,4.7);
  }
  let last=-Infinity,previousCheer=-1;
  function update(time,cheer=0){
    const energy=Math.min(1,Math.max(0,cheer));
    for(const f of flags){
      for(let i=0;i<f.hPos.count;i++){
        const x=f.hPos.getX(i), y=f.hPos.getY(i), progress=(x+f.w/2)/f.w;
        f.hPos.setZ(i,Math.sin(x*3.35-time*5.7+y*.8+f.phase)*progress*(.13+.14*energy));
      }
      f.hPos.needsUpdate=true;
      f.rt.rotation.z=Math.sin(time*2.6+f.phase)*(.04+.09*energy);
      f.rt.position.y=f.baseY+Math.sin(time*3.2+f.phase)*(.055+.10*energy);
    }
    if(Math.abs(time-last)<1/26&&Math.abs(energy-previousCheer)<.15)return;
    last=time; previousCheer=energy;
    for(let i=0;i<crowd.length;i++){
      const p=crowd[i];
      const excited=(i%7===0? .65 : .16)+.53*energy;
      const phase=time*p.speed+p.phase;
      const jump=Math.max(0,Math.sin(phase*1.44))*(.045+excited*.18);
      const wave=(.31+excited)*(.51+.49*Math.sin(phase));
      limb(trunk,i,p,0,.35+jump,0,.27,.43,.19);
      limb(head,i,p,0,.66+jump,0,.137,.137,.137);
      for(const s of [-1,1]) {
        const lift=.31+wave*(s<0?.84:1);
        limb(arm,i*2+(s>0?1:0),p,s*(.19+Math.sin(lift)*.055),.39+jump+wave*.23,0,.082,.30,.087,s*(.15+lift*1.57));
      }
    }
    for(const m of [trunk,head,arm])m.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {update};
}
