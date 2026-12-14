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
  let composer,bloom;
  function resize(){
    if(!composer)return;
    renderer.getDrawingBufferSize(size);
    composer.setSize(size.width,size.height);
  }
  function render(scene,camera,{enabled}){
    if(!available||!enabled){renderer.render(scene,camera);return;}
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
      bloom=new UnrealBloomPass(size,.45,.6,.85);
      composer.addPass(bloom);
      composer.addPass(new SMAAPass());
      composer.addPass(new OutputPass());
      resize();
    }
    composer.render();
  }
  function dispose(){
    if(!composer)return;
    for(const pass of composer.passes)pass.dispose();
    composer.dispose();
  }
  return {available,render,resize,dispose};
}
