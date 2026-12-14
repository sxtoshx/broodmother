/** Procedural, offline surface maps and static light bake for the underground pitch. */
export function buildArenaMaterials(T,renderer,extentX,extentZ){
  const clip=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const hash=(x,y)=>{let n=Math.imul(x+7461,374761393)+Math.imul(y+843,668265263)|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
  const wave=(x,y)=>.5+.25*Math.sin(x*6.283)+.25*Math.cos(y*6.283);
  const texture=(w,h,fn,{srgb=false,repeat=[1,1],uv=0}={})=>{
    const bytes=new Uint8Array(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const c=fn(x,y,x/w,y/h),i=(y*w+x)*4;
      bytes[i]=255*clip(c[0]);bytes[i+1]=255*clip(c[1]);bytes[i+2]=255*clip(c[2]);bytes[i+3]=255*clip(c[3]??1);
    }
    const t=new T.DataTexture(bytes,w,h,T.RGBAFormat,T.UnsignedByteType);
    if(srgb)t.colorSpace=T.SRGBColorSpace;
    if(repeat[0]!==1||repeat[1]!==1){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat);}
    t.channel=uv;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
    t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;
    return t;
  };
  const nmap=(level,size,repeat,amplitude)=>texture(size,size,(x,y)=>{
    const v=(xx,yy)=>level((xx+size)%size,(yy+size)%size);
    const sx=(v(x+1,y)-v(x-1,y))*amplitude,sy=(v(x,y+1)-v(x,y-1))*amplitude,n=Math.hypot(sx,sy,1);
    return [.5-sx/(2*n),.5+sy/(2*n),.5+.5/n];
  },{repeat});
  const fieldAlbedo=texture(768,1024,(x,y,u,v)=>{
    const stripe=Math.floor(v*12)%2;
    const grain=(hash(x,y)-.5)*.064+(hash(x>>1,y>>2)-.5)*.055;
    const worn=.032*wave(u*4,v*6)+.025*wave(u*11,v*9);
    return [.107+stripe*.035+grain+worn,.378+stripe*.073+grain+worn,.194+stripe*.039+grain+worn*.6];
  },{srgb:true});
  const turfLevel=(x,y)=>.52*hash(x,y>>1)+.26*hash(x>>1,y>>3)+.18*hash(x>>2,y>>2);
  const turfNormal=nmap(turfLevel,256,[9,15],1.05);
  const edgeAO=(u,v)=>{
    const ex=Math.min(u,1-u),ez=Math.min(v,1-v);
    const stripes=.055*Math.pow(Math.sin(v*Math.PI*10)**2,7);
    return .99-.34*Math.exp(-ex*24)-.30*Math.exp(-ez*31)-stripes*Math.exp(-ex*8);
  };
  // R = baked occlusion, G = roughness, B = non-metallic turf.
  const turfOrm=texture(256,512,(x,y,u,v)=>{
    const cut=Math.floor(v*12)%2;
    return [edgeAO(u,v),.908+.043*cut+.048*hash(x,y),.05];
  });
  const turfAo=turfOrm.clone();turfAo.channel=1;turfAo.needsUpdate=true;
  const st=[[-.88,-.75,.24,.47,.94],[-.89,.44,.28,.55,.95],[.81,-.40,.9,.20,.48],[.89,.78,.85,.25,.49],[.06,-.95,.38,.35,.77],[.18,.92,.78,.20,.55]];
  const bankPatches=[];
  for(const side of [-1,1])for(let row=0;row<3;row++)for(let seg=-2;seg<=2;seg++){
    const x=side*(extentX+.22+row*.16),y=.78+row*1.35,z=seg*8.6;
    const c=side===-1?[.14,.42,.90]:[.86,.19,.41];
    const hit=1.6/(1+.012*(z+(side===-1?-5:10))**2);
    bankPatches.push({x,y,z,nx:-side,c,flux:hit*(1.55+row*.33)});
  }
  // A static diffuse-irradiance bake: broad filtered light patches and one
  // color-bleeding bounce from the painted banks into the playing surface.
  const bakedLight=texture(256,512,(x,y,u,v)=>{
    const px=u*2-1,pz=v*2-1;
    const gi=[.105,.143,.188];
    for(const [lx,lz,r,g,b] of st){
      const sq=((px-lx)*1.12)**2+((pz-lz)*1.42)**2;
      const weight=.52/(1+sq*5.1)**1.8;
      gi[0]+=r*weight;gi[1]+=g*weight;gi[2]+=b*weight;
    }
    // One diffuse bounce off fixed stadium patches using the projected
    // Lambertian form factor. Store the result rather than lighting each pixel per frame.
    for(const wall of bankPatches){
      const dx=px*extentX-wall.x,dz=pz*(extentZ+2.35)-wall.z;
      const d2=dx*dx+dz*dz+wall.y*wall.y+.28,d=Math.sqrt(d2);
      const incidence=Math.max(0,dx*wall.nx/d),outgoing=wall.y/d;
      const f=wall.flux*incidence*outgoing/d2;
      for(let j=0;j<3;j++)gi[j]+=f*wall.c[j];
    }
    const settle=.54+edgeAO(u,v)*.46;
    return gi.map(vv=>vv*settle);
  },{uv:1});
  const floor=new T.MeshStandardMaterial({map:fieldAlbedo,normalMap:turfNormal,normalScale:new T.Vector2(.29,.36),roughness:.85,roughnessMap:turfOrm,metalness:.05,aoMap:turfAo,aoMapIntensity:.91,lightMap:bakedLight,lightMapIntensity:.68,envMapIntensity:.24});
  const metalLevel=(x,y)=>.44*hash(x,y>>2)+.27*Math.sin(y*.47)+.15*hash(x>>1,y>>4);
  const metalNormal=nmap(metalLevel,128,[1,1],.54);
  const metalAlbedo=texture(128,128,(x,y)=>{const a=.70+hash(x,y>>2)*.19+hash(x>>2,y)*.09;return [a*.97,a*.98,a];},{srgb:true});
  const metalOrm=texture(128,128,(x,y,u,v)=>{
    const h=hash(x,y),seam=Math.min(u,1-u,v,1-v)<.026?.62:.98;
    return [seam,.39+h*.27,.49+h*.33];
  });
  const metalAo=metalOrm.clone();metalAo.channel=1;metalAo.needsUpdate=true;
  const paint=(color,bright=false)=>new T.MeshStandardMaterial({color,map:metalAlbedo,normalMap:metalNormal,normalScale:new T.Vector2(.47,.36),roughness:bright?.78:1,roughnessMap:metalOrm,metalness:bright?.76:.43,metalnessMap:metalOrm,aoMap:metalAo,aoMapIntensity:.66,envMapIntensity:bright?1.18:.77});
  const fabricLevel=(x,y)=>.40*hash(x,y)+.31*Math.sin(x*Math.PI/2)*Math.cos(y*Math.PI/3);
  const fabricNormal=nmap(fabricLevel,96,[2,2],.54);
  const fabricAlbedo=texture(96,96,(x,y)=>{const d=.76+.13*hash(x,y)+.04*Math.sin(x*.72)+.045*Math.sin(y*1.35);return [d,d,d];},{srgb:true,repeat:[2,2]});
  const fabricOrm=texture(96,96,(x,y)=>[.93,.77+.15*hash(x,y),.01],{repeat:[2,2]});
  const fabric=color=>new T.MeshStandardMaterial({color,map:fabricAlbedo,normalMap:fabricNormal,normalScale:new T.Vector2(.33,.33),roughness:1,roughnessMap:fabricOrm,metalness:1,metalnessMap:fabricOrm,envMapIntensity:.35});
  const ball=(map)=>new T.MeshStandardMaterial({map,normalMap:fabricNormal,normalScale:new T.Vector2(.19,.19),roughness:.66,roughnessMap:fabricOrm,metalness:1,metalnessMap:fabricOrm,envMapIntensity:.63,emissiveMap:map,emissive:0xc2ecff,emissiveIntensity:.39});
  const blob=texture(64,64,(x,y,u,v)=>[1,1,1,.95*Math.pow(Math.max(0,1-Math.hypot(u-.5,v-.5)*2),1.6)]);
  const contact=(scale=.62)=>new T.MeshBasicMaterial({map:blob,color:0x090d20,transparent:true,opacity:scale,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});
  const neon=(color,intensity=2.1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity)});
  function environment(scene){
    if(!renderer.extensions.has('EXT_color_buffer_float'))return false;
    const pmrem=new T.PMREMGenerator(renderer);
    try{
      // Capture the twilight dome and lamp panels before adding players and turf.
      const env=pmrem.fromScene(scene,.035,.1,160,{size:128});
      scene.environment=env.texture;scene.environmentIntensity=.68;
      return true;
    }finally{pmrem.dispose();}
  }
  return {floor,paint,fabric,ball,contact,neon,environment,extentX,extentZ};
}
