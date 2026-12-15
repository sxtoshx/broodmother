import * as T from './vendor/three.module.min.js';

function floodBank(){
  const c=document.createElement('canvas');c.width=512;c.height=192;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#192940';ctx.fillRect(0,0,c.width,c.height);
  ctx.shadowColor='#88caff';ctx.shadowBlur=14;
  for(let i=0;i<10;i++)for(let j=0;j<4;j++){
    ctx.fillStyle=(i+j)%3?'#e7f7ff':'#abd3ff';
    ctx.fillRect(9+i*50,8+j*46,41,37);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,color:new T.Color(3.1,3.8,4.7)});
}

export function stadiumLights(scene,canShadow){
  scene.background=new T.Color(0x060913);
  scene.fog=new T.FogExp2(0x060913,.006);
  const metal=new T.MeshStandardMaterial({color:0x465577,roughness:.48,metalness:.65});
  const lamps=floodBank(),spots=[];
  const pole=new T.CylinderGeometry(.13,.25,18,8);
  const fixture=new T.BoxGeometry(5.2,2.1,.42);
  const panel=new T.PlaneGeometry(5,1.9);
  const axis=new T.Vector3(0,1,0);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const pos=new T.Vector3(sx*19,18,sz*30);
    const target=new T.Vector3(sx*3,0,sz*7);
    const mast=new T.Mesh(pole,metal);
    mast.position.set(pos.x+sx*.4,9,pos.z+sz*.6);scene.add(mast);
    const box=new T.Mesh(fixture,metal);
    box.position.copy(pos);box.lookAt(target);scene.add(box);
    const face=new T.Mesh(panel,lamps);face.position.z=.22;box.add(face);
    const light=new T.SpotLight(sx===sz?0xe3faff:0xb6d6ff,1320,80,.72,.69,2);
    light.position.copy(pos);light.target.position.copy(target);
    light.castShadow=canShadow;
    light.shadow.mapSize.set(2048,2048);
    light.shadow.bias=-.0005;light.shadow.normalBias=.026;
    light.shadow.camera.near=3;light.shadow.camera.far=70;
    light.shadow.autoUpdate=false;light.shadow.needsUpdate=true;
    scene.add(light,light.target);spots.push(light);
    const along=pos.clone().sub(target);
    const cone=new T.Mesh(new T.CylinderGeometry(1.65,7.5,along.length(),40,1,true),
      new T.ShaderMaterial({
        transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
        vertexShader:`
          varying float height; varying vec3 ray,faceNormal;
          void main(){
            vec4 p=modelViewMatrix*vec4(position,1.);
            height=uv.y;faceNormal=normalMatrix*normal;ray=-p.xyz;
            gl_Position=projectionMatrix*p;
          }`,
        fragmentShader:`
          varying float height; varying vec3 ray,faceNormal;
          void main(){
            float edge=abs(dot(normalize(faceNormal),normalize(ray)));
            float density=pow(max(height,0.),1.65)*smoothstep(.0,.32,edge);
            gl_FragColor=vec4(.47,.68,1.,density*.084);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      }));
    cone.position.lerpVectors(pos,target,.5);
    cone.quaternion.setFromUnitVectors(axis,along.normalize());scene.add(cone);
  }
  scene.add(new T.HemisphereLight(0xcceaff,0x5774ac,.68));
  const key=new T.DirectionalLight(0xf3ffff,1.14);
  key.position.set(-9,18,8);scene.add(key);
  const rim=new T.DirectionalLight(0x89caff,1.26);
  rim.position.set(6,7,-14);scene.add(rim);
  let frame=0;
  // Refresh one moving shadow per frame after the first complete map set.
  return {update(enabled){
    if(enabled&&canShadow)spots[frame++%spots.length].shadow.needsUpdate=true;
  },refresh(){for(const light of spots)light.shadow.needsUpdate=true;}};
}
