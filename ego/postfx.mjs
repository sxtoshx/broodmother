import {ShaderPass} from './vendor/postprocessing/ShaderPass.js';
import {SMAAPass} from './vendor/postprocessing/SMAAPass.js';
import {EffectComposer} from './vendor/postprocessing/EffectComposer.js';
import {RenderPass} from './vendor/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './vendor/postprocessing/UnrealBloomPass.js';
import {OutputPass} from './vendor/postprocessing/OutputPass.js';

export function createPostFX(T,renderer,scene,camera){
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.25;
  const available=renderer.extensions.has('EXT_color_buffer_float');
  const size=new T.Vector2();
  let composer,bloom,lightTarget;
  const pulse=new ShaderPass({
    uniforms:{tDiffuse:{value:null},impact:{value:0},burst:{value:0},light:{value:false}},
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D tDiffuse;
      uniform float impact,burst;
      uniform bool light;
      varying vec2 vUv;
      void main(){
        vec2 p=vUv-.5;
        vec2 shift=p*dot(p,p)*.042*impact;
        vec3 c=texture2D(tDiffuse,vUv).rgb;
        if(impact>0.){
          c.r=texture2D(tDiffuse,vUv+shift).r;
          c.b=texture2D(tDiffuse,vUv-shift).b;
        }
        float a=atan(p.y,p.x)*39.;
        float seed=fract(sin(floor(a)*43.7)*8745.);
        float ray=1.-smoothstep(.0,.085,abs(fract(a)-.5));
        float r=max(abs(p.x),abs(p.y));
        float lines=ray*smoothstep(.27+.17*seed,.51,r)*burst*(.45+.55*sin(30.*r+burst*23.+seed));
        gl_FragColor=vec4(c+vec3(.39,.91,1.)*lines,1.);
        if(light){
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }`
  });
  pulse.renderToScreen=true;
  function resize(){
    renderer.getDrawingBufferSize(size);
    lightTarget?.setSize(size.x,size.y);
    if(!composer)return;
    composer.setSize(size.width,size.height);
  }
  function render(scene,camera,{enabled,burst,impact}){
    const light=!available||!enabled;
    pulse.uniforms.light.value=light;
    pulse.uniforms.impact.value=impact;
    pulse.uniforms.burst.value=burst;
    if(light){
      if(!impact&&!burst){renderer.render(scene,camera);return;}
      lightTarget??=new T.WebGLRenderTarget(size.x,size.y);
      renderer.setRenderTarget(lightTarget);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      pulse.render(renderer,null,lightTarget);
      return;
    }
    if(!composer){
      renderer.getDrawingBufferSize(size);
      const target=new T.WebGLRenderTarget(size.x,size.y,{
        type:T.HalfFloatType
      });
      composer=new EffectComposer(renderer,target);
      composer.setPixelRatio(1);
      composer.addPass(new RenderPass(scene,camera));
      // Keep isolated non-finite HDR texels out of all five bloom mip levels.
      composer.addPass(new ShaderPass({
        uniforms:{tDiffuse:{value:null}},
        vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`
          uniform sampler2D tDiffuse;
          varying vec2 vUv;
          void main(){
            vec3 c=texture2D(tDiffuse,vUv).rgb;
            if(any(isnan(c))||any(isinf(c)))c=vec3(.02,.03,.06);
            gl_FragColor=vec4(clamp(c,0.,12.),1.);
          }`
      }));
      bloom=new UnrealBloomPass(size,.32,.42,1.05);
      composer.addPass(bloom);
      composer.addPass(new SMAAPass());
      composer.addPass(new OutputPass());
      resize();
    }
    composer.renderToScreen=!impact&&!burst;
    composer.render();
    if(!composer.renderToScreen)pulse.render(renderer,null,composer.readBuffer);
  }
  function dispose(){
    pulse.dispose();lightTarget?.dispose();
    if(!composer)return;
    for(const pass of composer.passes)pass.dispose();
    composer.dispose();
  }
  return {available,render,resize,dispose};
}
