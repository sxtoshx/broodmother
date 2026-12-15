import * as T from './vendor/three.module.min.js';

// One instanced draw. A repeating patch snaps to world coordinates, so blades
// stay planted when the camera travels and only recycle outside the fade radius.
export function turfDetail(scene,extentX,extentZ){
  const count=32000,geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -.5,0,0,.5,0,0,.24,1,0
  ],3));
  const seeds=new Float32Array(count*4);
  let seed=3819;
  for(let i=0;i<seeds.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    seeds[i]=seed/4294967296;
  }
  geometry.setAttribute('blade',new T.InstancedBufferAttribute(seeds,4));
  geometry.instanceCount=count;
  const material=new T.ShaderMaterial({
    uniforms:{edges:{value:new T.Vector2(extentX,extentZ)}},
    side:T.DoubleSide,
    vertexShader:`
      attribute vec4 blade;
      uniform vec2 edges;
      varying vec3 grass;
      void main(){
        vec2 center=cameraPosition.xz;
        vec2 delta=mod(blade.xy*24.-center+12.,24.)-12.;
        vec2 root=center+delta;
        float visibility=1.-smoothstep(6.,11.8,length(delta));
        if(any(greaterThan(abs(root),edges)))visibility=0.;
        float stripe=mod(floor((.5-root.y/(edges.y*2.+4.7))*12.),2.);
        float height=position.y*(.026+.036*blade.z)*visibility;
        vec2 dir=vec2(cos(blade.w*6.283),sin(blade.w*6.283));
        vec2 p=root+dir*position.x*.026*visibility;
        p.y+=(stripe-.5)*height*.85;
        grass=mix(vec3(.007,.062,.025),vec3(.023,.35,.175),blade.z)*(.61+stripe*.54+position.y*.25);
        gl_Position=projectionMatrix*viewMatrix*vec4(p.x,height+.002,p.y,1.);
      }`,
    fragmentShader:`
      varying vec3 grass;
      void main(){
        gl_FragColor=vec4(grass,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const patch=new T.Mesh(geometry,material);
  patch.frustumCulled=false;scene.add(patch);
  return patch;
}
