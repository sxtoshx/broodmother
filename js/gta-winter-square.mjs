import * as T from './three.min.js';

export function findWinterSquare(market, ground, blocked, onRoad) {
  let best = null, cost = Infinity;
  for (let dz=-90;dz<=90;dz+=5) for (let dx=-90;dx<=90;dx+=5) {
    const d = Math.hypot(dx,dz), x = market.x+dx, z = market.z+dz;
    if (d<29 || d>93 || d>=cost || blocked(x,z,17) || onRoad(x,z,16)) continue;
    const y = ground(x,z);
    if (y<.7 || [[-13,0],[13,0],[0,-13],[0,13],[-9,-9],[9,9]].some(([i,j])=>Math.abs(ground(x+i,z+j)-y)>1.05)) continue;
    best = { x,z,y,name:'Сточные воды',icon:'snow' }; cost = d;
  }
  return best;
}

export function winterSquare(place, ground, makeLabel) {
  const root = new T.Group(); root.name = 'winter-square';
  const geometry = { box:new T.BoxGeometry(1,1,1), disk:new T.CylinderGeometry(1,1,1,16), bead:new T.IcosahedronGeometry(1,0) };
  const make = color => new T.MeshLambertMaterial({color,flatShading:true});
  const stone=make('#74727a'), edge=make('#9c9591'), crack=make('#39373b'), snow=make('#d9e8ef'), wood=make('#573528'), pipe=make('#7c5039');
  const tones=['#ffd064','#ff6854','#81e9df','#feb7dc'], glow=tones.map(color=>new T.MeshBasicMaterial({color}));
  const parts = (kind,mat,x,y,z,sx,sy,sz,parent=root) => {
    const m=new T.Mesh(geometry[kind],mat); m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;
  };
  const tree = new T.Group(), fountain = new T.Group();
  tree.name='winter-tree'; fountain.name='sewage-fountain'; root.add(tree,fountain);
  const a=place.x-5.8, b=place.x+6.6;
  tree.position.set(a,ground(a,place.z-1),place.z-1);
  fountain.position.set(b,ground(b,place.z+1),place.z+1);
  parts('disk',stone,0,.24,0,4,.48,4,tree);
  parts('disk',edge,0,.51,0,3.8,.14,3.8,tree);
  parts('disk',wood,0,1.4,0,.58,2,.58,tree);
  const tiers=[[4.45,3.4,6.1],[3.75,5.55,5.55],[3.05,7.77,5.15],[2.25,9.95,4.7],[1.45,12.05,4.2]];
  const pine=['#286145','#347654','#28775a','#3a8b61','#398965'];
  tiers.forEach(([r,base,h],i)=>{
    const g=new T.CylinderGeometry(.13,r,h,8,1,false);
    const cone=new T.Mesh(g,make(pine[i]));cone.position.y=base+h/2-2.25;cone.rotation.y=i*.42;tree.add(cone);
    for(let k=0;k<8;k++){
      const th=(k+.5)*Math.PI/4+cone.rotation.y, rr=r*.79;
      const tuft=parts('bead',snow,Math.sin(th)*rr,base-1.97+((k*3)%5)*.05,Math.cos(th)*rr,.58,.12,.43,tree);tuft.rotation.y=th;
    }
  });
  const bulbs=glow.map(m=>new T.InstancedMesh(geometry.bead,m,40)), decor=new T.Object3D();
  const openLoop=[];
  for(let n=0;n<160;n++){
    const u=n/159, y=2.14+u*12.18, th=u*Math.PI*13, r=4.32*(1-u)+.28, x=Math.sin(th)*r,z=Math.cos(th)*r;
    openLoop.push(new T.Vector3(x,y,z));
    decor.position.set(x,y,z); decor.scale.setScalar(n%13===0?.175:.098);decor.updateMatrix();bulbs[n%4].setMatrixAt(n>>2,decor.matrix);
  }
  for(const m of bulbs){m.computeBoundingSphere();tree.add(m);}
  tree.add(new T.Line(new T.BufferGeometry().setFromPoints(openLoop),new T.LineBasicMaterial({color:'#b8a365'})));
  const star=new T.Shape();
  for(let i=0;i<10;i++){
    const th=Math.PI/2+i*Math.PI/5,r=i%2?.54:1.28,x=Math.cos(th)*r,y=Math.sin(th)*r;
    if(i===0)star.moveTo(x,y);else star.lineTo(x,y);
  }
  star.closePath();
  const topper=new T.Mesh(new T.ExtrudeGeometry(star,{depth:.20,bevelEnabled:false}),glow[0]);
  topper.position.y=15.3;tree.add(topper);
  for(let i=0;i<10;i++){
    const theta=i*Math.PI/5, r=3+((i*3)%4)*.24, x=Math.cos(theta)*r,z=Math.sin(theta)*r,w=.48+(i%3)*.17,h=.35+(i%4)*.12;
    const gift=new T.Group();gift.position.set(x,.59,z);gift.rotation.y=i*.72;tree.add(gift);
    parts('box',make(tones[i%4]),0,h/2,0,w,h,w*.85,gift);
    parts('box',glow[0],0,h*.51,0,w*.16,h*1.04,w*.9,gift);
  }
  const mud = new T.MeshLambertMaterial({color:'#54351e',flatShading:true}), muck=new T.MeshLambertMaterial({color:'#7a4b22',flatShading:true});
  parts('disk',crack,0,.19,0,4.2,.38,4.2,fountain);
  parts('disk',mud,0,.47,0,3.88,.18,3.88,fountain);
  for(let i=0;i<18;i++){
    const th=i*Math.PI/9,x=Math.sin(th)*3.95,z=Math.cos(th)*3.95;
    if([3,4,5].includes(i)){
      for(let k=0;k<2;k++){
        const chip=parts('box',k?crack:stone,x*(1+.12*k),.13+.14*k,z*(1+.12*k),.68,.22,.52,fountain);chip.rotation.set(.28*k,th+.37,-.45);
      }
    }else{
      const block=parts('box',i%3?stone:edge,x,.65,z,1.42,.51,.51,fountain);block.rotation.y=th;
    }
  }
  const broken=parts('disk',pipe,-.43,1.03,.22,.36,1.63,.36,fountain);broken.rotation.z=-.42;
  parts('disk',crack,-.14,1.78,.22,.22,.13,.22,fountain).rotation.z=-.42;
  for(let i=0;i<11;i++){
    const th=i*2.39,r=.55+(i%5)*.58;
    const mound=parts('bead',i%3?mud:muck,Math.cos(th)*r,.63,Math.sin(th)*r,.23+(i%4)*.09,.22+(i%3)*.1,.26+(i%4)*.1,fountain);mound.rotation.y=th;
  }
  const drops=new T.InstancedMesh(geometry.bead,muck,42);
  drops.frustumCulled=false; fountain.add(drops);
  const front=makeLabel('СТОЧНЫЕ ВОДЫ',6.9,1.35,'#31242a','#ffe2a1');
  const sign = new T.Group();sign.position.set(5.2,0,1.8);sign.rotation.y=-.63;fountain.add(sign);
  front.position.set(0,1.47,.10);sign.add(front);
  parts('box',wood,-2.5,.73,0,.14,1.46,.14,sign);
  parts('box',wood,2.5,.73,0,.14,1.46,.14,sign);
  const garland=new T.Group();garland.name='square-garlands';root.add(garland);
  for(const sign of [-1,1]){
    const x0=place.x-10, x1=place.x+12,z=place.z+sign*7.8,y=(ground(x0,z)+ground(x1,z))/2;
    parts('box',wood,x0,y+2.25,z,.15,4.5,.15,garland);
    parts('box',wood,x1,y+2.25,z,.15,4.5,.15,garland);
    const points=[];
    for(let i=0;i<=22;i++){
      const f=i/22,x=x0+f*(x1-x0),h=y+4.4-.92*Math.sin(f*Math.PI);
      points.push(new T.Vector3(x,h,z)); parts('bead',glow[i%4],x,h-.10,z,.09,.13,.09,garland);
    }
    garland.add(new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:'#473742'})));
  }
  const basin = {x:fountain.position.x,z:fountain.position.z,y:fountain.position.y+.565};
  const rippleGeo=new T.RingGeometry(.96,1,30).rotateX(-Math.PI/2);
  const ripples=Array.from({length:3},()=>{
    const r=new T.Mesh(rippleGeo,new T.MeshBasicMaterial({color:'#ad8865',transparent:true,opacity:.24,depthWrite:false}));
    r.visible=false;fountain.add(r);return r;
  });
  function update(time, near, swimmer) {
    for(let i=0;i<ripples.length;i++){
      const r=ripples[i];r.visible=near&&!!swimmer;
      if(r.visible){
        const t=(time*1.1 + i/3)%1;
        r.position.set(swimmer.x-basin.x,.583,swimmer.z-basin.z);
        r.scale.setScalar(.32+t*.94);r.material.opacity=.30*(1-t);
      }
    }
    drops.visible=near;
    if(!near)return;
    for(let i=0;i<42;i++){
      const th=i*2.399, t=(time*(.54+i%7*.025)+i*.173)%1, r=(1.15+(i%6)*.40)*t;
      decor.position.set(-.13+Math.cos(th)*r,1.75+5.25*t-6.04*t*t,.22+Math.sin(th)*r);
      decor.scale.set(.045+i%4*.019,.07+(1-t)*.12,.045+i%4*.019);decor.rotation.set(0,th,t*.76);
      decor.updateMatrix();drops.setMatrixAt(i,decor.matrix);
    }
    drops.instanceMatrix.needsUpdate=true;
    topper.rotation.y=time*.48;
  }
  update(0,true);
  return {root,update,tree,fountain,basin};
}
