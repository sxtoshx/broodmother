import * as T from './vendor/three.module.min.js';

function twilight(scene){
  scene.fog=new T.FogExp2(0x111827,.008);
  const sky=new T.Mesh(new T.SphereGeometry(130,48,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{zenith:{value:new T.Color(0x0d1526)},horizon:{value:new T.Color(0x2a1b3d)}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:`
      uniform vec3 zenith,horizon;
      varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        float h=max(0.,d.y);
        float sun=pow(max(0.,dot(d,normalize(vec3(-.32,.10,-1.)))),5.);
        vec3 c=mix(horizon,zenith,smoothstep(.04,.65,h));
        c+=vec3(.08,.022,.205)*exp(-9.*abs(h-.15));
        c+=vec3(1.05,.32,.052)*exp(-16.*abs(h-.135))*(.20+.8*sun);
        vec2 uv=d.xz/(h+.12)*vec2(2.6,4.7);
        float cloud=noise(uv)*.56+noise(uv*2.15)*.27+noise(uv*5.)*.12+noise(uv*11.)*.05;
        float veil=smoothstep(.48,.82,cloud)*smoothstep(.0,.13,h)*(1.-smoothstep(.32,.68,h));
        c=mix(c,c*.48+vec3(.05,.024,.07),veil);
        c+=vec3(.27,.071,.036)*sun*veil;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;sky.renderOrder=-100;
  scene.add(sky);
}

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
  twilight(scene);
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
    const light=new T.SpotLight(sx===sz?0xffead5:0xc2e2ff,1320,80,.72,.69,2);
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
            gl_FragColor=vec4(.47,.68,1.,density*.29);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      }));
    cone.position.lerpVectors(pos,target,.5);
    cone.quaternion.setFromUnitVectors(axis,along.normalize());scene.add(cone);
  }
  scene.add(new T.HemisphereLight(0xfff2ee,0x8ca3d3,.87));
  const key=new T.DirectionalLight(0xffeddf,.85);
  key.position.set(-9,18,8);scene.add(key);
  const rim=new T.DirectionalLight(0x89caff,1.26);
  rim.position.set(6,7,-14);scene.add(rim);
  let frame=0;
  // Refresh one moving shadow per frame after the first complete map set.
  return {update(enabled){
    if(enabled&&canShadow)spots[frame++%spots.length].shadow.needsUpdate=true;
  },refresh(){for(const light of spots)light.shadow.needsUpdate=true;}};
}
