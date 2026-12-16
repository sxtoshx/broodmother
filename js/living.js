(() => {
  'use strict';
  const root=document.documentElement;
  if(!root.matches('.web:not(.serious,.fx-muted)'))return;
  const $=s=>document.querySelector(s);
  const bg=$('#bgPurple'),menu=$('#menu');
  const panelOpen=()=>root.classList.contains('section-open');
  const load=src=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;
    script.onload=resolve;
    script.onerror=reject;
    document.head.append(script);
  });

  let entering=false;
  function awaken(){
    if(location.hash || !bg.animate)return;
    let first=true;
    try{
      first=!sessionStorage.getItem('bmAwake');
      sessionStorage.setItem('bmAwake','1');
    }catch{}
    const shots=[],lifetime=new AbortController();
    const reveal=(el,frames,duration,delay=0)=>shots.push(el.animate(frames,{
      duration,delay,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'
    }));
    const end=()=>{
      entering=false;
      lifetime.abort();
      shots.forEach(a=>a.cancel());
    };
    for(const event of ['pointerdown','keydown','wheel','bm:scene','pagehide']){
      addEventListener(event,end,{capture:true,signal:lifetime.signal});
    }
    const k=first?1:.25;
    entering=first;
    reveal(bg,[{opacity:.13,scale:'1.14'},{opacity:1,scale:'1'}],1950*k);
    reveal($('.web-layer'),[{opacity:0,scale:'1.23'},{opacity:1,scale:'1'}],1150*k,430*k);
    reveal($('#menu h1'),[{opacity:0,translate:'0 16px',filter:'blur(8px)'},{opacity:1,translate:'0 0',filter:'blur(0px)'}],830*k,520*k);
    menu.querySelectorAll('.menu-btn:not([hidden])').forEach((el,i)=>{
      reveal(el,[{opacity:0,translate:'-24px 0'},{opacity:1,translate:'0 0'}],575*k,(780+85*i)*k);
    });
    setTimeout(end,2010*k);
  }

  let denStarted=false;
  async function den(){
    if(denStarted || panelOpen() || document.hidden)return;
    denStarted=true;
    const canvas=document.createElement('canvas');
    canvas.className='den';
    canvas.setAttribute('aria-hidden','true');
    bg.append(canvas);
    try{
      if(window.WebGL2RenderingContext && canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'})){
        const {lightDen}=await import('./den.mjs?v=2026121602');
        await lightDen(canvas,()=>entering);
      }
    }catch{canvas.remove()}
    if(!canvas.classList.contains('lit')){
      setTimeout(()=>{if(!canvas.dataset.quality)bg.classList.add('still-den')},900);
    }
  }
  awaken();
  requestAnimationFrame(()=>requestAnimationFrame(den));
  document.addEventListener('visibilitychange',den);

  const tilt=$('#gamesView .games');
  const fine=matchMedia('(hover:hover) and (pointer:fine)');
  for(const card of tilt.querySelectorAll('.menu-btn')){
    let rect;
    card.addEventListener('pointerenter',()=>{
      rect=card.getBoundingClientRect();
    });
    card.addEventListener('pointermove',e=>{
      if(!rect || !fine.matches || e.pointerType==='touch')return;
      const x=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
      const y=Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height));
      card.style.setProperty('--tilt-x',(x-.5).toFixed(3));
      card.style.setProperty('--tilt-y',(y-.5).toFixed(3));
    },{passive:true});
    card.addEventListener('pointerleave',()=>{
      rect=null;
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
    });
  }

  let engine,cycle,view,clearStory=()=>{};
  async function libraries(){
    window.bmGsap ||= window.gsap ? Promise.resolve() : load('js/gsap/gsap.min.js?v=3.15.1');
    await Promise.all([
      window.bmGsap.then(()=>load('js/gsap/ScrollTrigger.min.js?v=3.15.1')),
      load('js/vendor/lenis.min.js?v=1.3.30'),
      load('js/vendor/anime.min.js?v=3.2.2')
    ]);
    gsap.registerPlugin(ScrollTrigger);
  }
  function chapter(scroller){
    const cards=scroller.querySelectorAll('.hero-panel.active .card');
    const art=scroller.querySelector('.hero-panel.active .intro .art > :is(img,video)');
    const context=gsap.context(()=>{
      if(art)gsap.to(art,{yPercent:8,scale:1.04,ease:'none',scrollTrigger:{
        scroller,trigger:art.parentElement,start:'top 20%',end:'bottom top',scrub:.32
      }});
      for(const card of cards){
        const lines=card.querySelectorAll('li:has(.b)');
        if(!lines.length)continue;
        ScrollTrigger.create({
          trigger:card,scroller,start:'top 93%',once:true,
          onEnter:()=>{
            gsap.fromTo(lines,{opacity:.22,x:-14},{opacity:1,x:0,duration:.36,ease:'power3.out',
              stagger:{each:.045,amount:Math.min(.38,lines.length*.045)},clearProps:'opacity,transform'});
          }
        });
      }
    },scroller);
    return ()=>context.revert();
  }
  function attach(panel){
    const wrapper=panel.id==='broodtifyView'?$('#btMain'):panel;
    const smooth=new Lenis({wrapper,content:wrapper,lerp:.145,smoothWheel:true,syncTouch:false,respectReducedMotion:false,
      prevent:node=>node.matches?.('dialog,input,textarea,select,.lightbox,.login-wrap,[data-lenis-prevent]')});
    const step=time=>smooth.raf(time*1000);
    smooth.on('scroll',ScrollTrigger.update);
    gsap.ticker.add(step);
    let release=chapter(wrapper);
    function switchHero(e){
      release();
      const art=e.detail.querySelector('.art');
      if(art){
        const side=parseFloat(e.detail.style.getPropertyValue('--hero-enter'))>0?1:-1;
        anime.remove(art);
        anime({targets:art,rotateY:[side*78,0],translateZ:[-75,0],duration:495,
          easing:'easeOutCubic',complete:()=>art.style.removeProperty('transform')});
      }
      release=chapter(wrapper);
      smooth.resize();
    }
    addEventListener('bm:hero',switchHero);
    const resize=new ResizeObserver(()=>smooth.resize());
    for(const block of wrapper.children)resize.observe(block);
    const badges=panel.querySelectorAll('.gta-update,#roshanState');
    if(badges.length)anime({targets:badges,scale:[.78,1],opacity:[0,1],duration:350,
      delay:anime.stagger(54,{start:410}),easing:'easeOutBack'});
    return ()=>{
      removeEventListener('bm:hero',switchHero);
      resize.disconnect();
      release();
      gsap.ticker.remove(step);
      smooth.destroy();
      anime.remove(badges);
      for(const badge of badges){badge.style.removeProperty('opacity');badge.style.removeProperty('transform')}
    };
  }
  addEventListener('bm:scene',async e=>{
    clearStory();
    clearStory=()=>{};
    const current=cycle=Symbol();
    view=e.detail;
    if(!view){den();return}
    if(view.id==='voteView')return;
    try{
      await (engine ||= libraries());
    }catch{engine=null;return}
    if(cycle===current)clearStory=attach(view);
  });

  const vinyl=$('#btBigArt'),now=$('#btNowView');
  let last=0,speed=0,angle=0,frame;
  function spin(time){
    frame=0;
    if(document.hidden||!now.open || view?.id!=='broodtifyView'){last=0;return}
    const dt=last?Math.min(.08,(time-last)/1000):.016;
    last=time;
    const playing=window.BMusic?.current.playing;
    speed+=((playing?200:0)-speed)*(1-Math.exp(-dt*(playing?4:2.5)));
    angle=(angle+dt*speed)%360;
    vinyl.style.rotate=angle+'deg';
    const bass=playing?BMusic.siteLevels()?.[0]||0:0;
    vinyl.style.setProperty('--pulse',String(.14+bass*.55));
    if(playing||speed>.2)frame=requestAnimationFrame(spin);
    else last=0;
  }
  function startVinyl(){if(!frame&&now.open)frame=requestAnimationFrame(spin)}
  new MutationObserver(startVinyl).observe(now,{attributes:true,subtree:true,attributeFilter:['open','aria-label']});
  document.addEventListener('visibilitychange',startVinyl);
  addEventListener('pageshow',startVinyl);
})();
