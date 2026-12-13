/** Linear HDR arena compositor. Motion inputs are display-UV displacement per frame. */
export function createPostFX(T, renderer) {
  // Three leaves non-XR render targets linear and un-tonemapped. Set the mapping
  // once so the final shader and direct (reduced/no half-float) path agree.
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.98;
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    return {available:false,resize(){},render(scene,camera){renderer.render(scene,camera);},dispose(){}};
  }
  const opts={type:T.HalfFloatType,format:T.RGBAFormat,colorSpace:T.LinearSRGBColorSpace,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false};
  const source=new T.WebGLRenderTarget(1,1,{...opts,depthBuffer:true});
  source.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  source.depthTexture.minFilter=T.NearestFilter;source.depthTexture.magFilter=T.NearestFilter;
  const bloomA=new T.WebGLRenderTarget(1,1,{...opts,depthBuffer:false});
  const bloomB=new T.WebGLRenderTarget(1,1,{...opts,depthBuffer:false});
  const ambient=new T.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const quadScene=new T.Scene(),quadCamera=new T.Camera();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const vertex=`
varying vec2 vUv;
void main(){
  vUv=position.xy*.5+.5;
  gl_Position=vec4(position.xy,0.,1.);
}`;
  function shader(uniforms,fragmentShader,toneMapped=false){
    return new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader,depthTest:false,depthWrite:false,toneMapped});
  }
  const extract=shader({
    src:{value:source.texture},
    texel:{value:new T.Vector2()}
  },`
uniform sampler2D src;
uniform vec2 texel;
varying vec2 vUv;
vec3 softHighlight(vec3 c){
  float peak=max(c.r,max(c.g,c.b));
  const float threshold=1.04, knee=.42;
  float shoulder=clamp(peak-threshold+knee,0.,2.*knee);
  shoulder=shoulder*shoulder/(4.*knee+.00001);
  return c*(max(peak-threshold,shoulder)/max(peak,.00001));
}
void main(){
  vec2 d=texel*.85;
  vec3 c=softHighlight(texture2D(src,vUv+vec2(-d.x,-d.y)).rgb)
        +softHighlight(texture2D(src,vUv+vec2(d.x,-d.y)).rgb)
        +softHighlight(texture2D(src,vUv+vec2(-d.x,d.y)).rgb)
        +softHighlight(texture2D(src,vUv+d).rgb);
  gl_FragColor=vec4(c*.25,1.);
}`);
  const blur=shader({src:{value:bloomA.texture},stepUv:{value:new T.Vector2()}},`
uniform sampler2D src;
uniform vec2 stepUv;
varying vec2 vUv;
void main(){
  // Seven bilinear samples approximate a Gaussian at much lower resolution.
  vec3 c=texture2D(src,vUv).rgb*.19648255;
  c+=(texture2D(src,vUv+1.4117647*stepUv).rgb+texture2D(src,vUv-1.4117647*stepUv).rgb)*.29690696;
  c+=(texture2D(src,vUv+3.2941176*stepUv).rgb+texture2D(src,vUv-3.2941176*stepUv).rgb)*.0944704;
  c+=(texture2D(src,vUv+5.1764706*stepUv).rgb+texture2D(src,vUv-5.1764706*stepUv).rgb)*.01038136;
  gl_FragColor=vec4(c,1.);
}`);
  const occlude=shader({
    depth:{value:source.depthTexture},
    inverseProjection:{value:new T.Matrix4()},
    projectionScale:{value:new T.Vector2()}
  },`
uniform sampler2D depth;
uniform mat4 inverseProjection;
uniform vec2 projectionScale;
varying vec2 vUv;
// Depth target is OpenGL device depth; projection inverse reconstructs view space.
vec3 viewPosition(vec2 uv,float z){
  vec4 p=inverseProjection*vec4(uv*2.-1.,z*2.-1.,1.);
  return p.xyz/p.w;
}
float sampleAO(vec2 offset,vec3 p,vec3 n,float radius){
  vec2 uv=clamp(vUv+offset,vec2(.001),vec2(.999));
  float d=texture2D(depth,uv).r;
  vec3 delta=viewPosition(uv,d)-p;
  float separation=length(delta);
  float horizon=max(dot(delta,n)/max(separation,.0001)-.13,0.);
  return horizon*(1.-smoothstep(radius*.20,radius,separation))*
         smoothstep(.027,.095,separation)*step(d,.999995);
}
void main(){
  float d=texture2D(depth,vUv).r;
  vec3 p=viewPosition(vUv,d);
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 v=cross(dx,dy);
  float reliable=(1.-smoothstep(.20,.70,max(length(dx),length(dy))))*
    (1.-smoothstep(25.,57.,-p.z))*step(d,.999995);
  vec3 n=normalize(v+vec3(0.,0.,.0000001));
  if(n.z<0.) n=-n;
  const float radius=.77;
  vec2 r=projectionScale*radius*.5/max(-p.z,.48);
  float a=sampleAO(vec2(.38,.09)*r,p,n,radius)
        +sampleAO(vec2(.20,.55)*r,p,n,radius)
        +sampleAO(vec2(-.21,.38)*r,p,n,radius)
        +sampleAO(vec2(-.62,.16)*r,p,n,radius)
        +sampleAO(vec2(-.36,-.23)*r,p,n,radius)
        +sampleAO(vec2(-.13,-.58)*r,p,n,radius)
        +sampleAO(vec2(.22,-.37)*r,p,n,radius)
        +sampleAO(vec2(.66,-.16)*r,p,n,radius);
  gl_FragColor=vec4(clamp(a*.19,0.,.48)*reliable,0.,0.,1.);
}`);
  const finish=shader({src:{value:source.texture},glow:{value:bloomA.texture},ao:{value:ambient.texture},motion:{value:new T.Vector2()},bloomGain:{value:.36}},`
uniform sampler2D src;
uniform sampler2D glow;
uniform sampler2D ao;
uniform vec2 motion;
uniform float bloomGain;
varying vec2 vUv;
void main(){
  vec3 c=texture2D(src,vUv).rgb;
  vec3 halo=texture2D(glow,vUv).rgb;
  if(dot(motion,motion)>.00000055){
    c=c*.57+texture2D(src,vUv-motion*.28).rgb*.21
           +texture2D(src,vUv-motion*.60).rgb*.14
           +texture2D(src,vUv-motion).rgb*.08;
    halo=halo*.73+texture2D(glow,vUv-motion*.45).rgb*.27;
  }
  float contact=texture2D(ao,vUv).r;
  gl_FragColor=vec4(c*(1.-contact*.43)+halo*bloomGain,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,true);
  const quad=new T.Mesh(geometry,extract);
  quad.frustumCulled=false;quadScene.add(quad);
  const size=new T.Vector2();
  function resize(){
    renderer.getDrawingBufferSize(size);
    const w=Math.max(1,size.x|0),h=Math.max(1,size.y|0);
    source.setSize(w,h);
    const scale=Math.min(1/3,672/Math.max(w,h));
    const bx=Math.max(1,Math.round(w*scale)),by=Math.max(1,Math.round(h*scale));
    bloomA.setSize(bx,by);bloomB.setSize(bx,by);
    ambient.setSize(bx,by);
    extract.uniforms.texel.value.set(1/w,1/h);
  }
  function draw(material,target){
    quad.material=material;renderer.setRenderTarget(target);renderer.render(quadScene,quadCamera);
  }
  function render(scene,camera,{motionX=0,motionY=0,enabled=true}={}){
    if (!enabled) {renderer.render(scene,camera);return;}
    const target=renderer.getRenderTarget();
    renderer.setRenderTarget(source);renderer.render(scene,camera);
    occlude.uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
    const p=camera.projectionMatrix.elements;occlude.uniforms.projectionScale.value.set(p[0],p[5]);
    draw(occlude,ambient);
    draw(extract,bloomA);
    blur.uniforms.src.value=bloomA.texture;
    blur.uniforms.stepUv.value.set(1.16/bloomA.width,0);draw(blur,bloomB);
    blur.uniforms.src.value=bloomB.texture;
    blur.uniforms.stepUv.value.set(0,1.16/bloomA.height);draw(blur,bloomA);
    const m=finish.uniforms.motion.value;
    m.set(Number.isFinite(motionX)?motionX:0,Number.isFinite(motionY)?motionY:0);
    m.clampLength(0,.018);
    draw(finish,target);
  }
  function dispose() {
    geometry.dispose();source.dispose();bloomA.dispose();bloomB.dispose();ambient.dispose();
    extract.dispose();blur.dispose();occlude.dispose();finish.dispose();
  }
  resize();
  return {available:true,resize,render,dispose};
}
