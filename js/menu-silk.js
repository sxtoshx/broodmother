(function () {
  'use strict';

  const out = 'cubic-bezier(.16,1,.3,1)';
  const sweep = 'cubic-bezier(.42,0,.2,1)';
  const rim = Array.from({length:41}, (_,i) => {
    const x = i/20-1;
    return [x,1-x*x];
  });
  const eye = rim.concat(rim.slice(1,-1).reverse().map(([x,y]) => [x,-y]));

  function lens(x,y,w,h) {
    return 'polygon(' + eye.map(([u,v]) =>
      (x+u*w).toFixed(2)+'px '+(y+v*h).toFixed(2)+'px').join(',') + ')';
  }

  function ornament(button) {
    const layer = document.createElement('div');
    layer.className = 'menu-silk';
    layer.setAttribute('aria-hidden','true');
    layer.innerHTML = `
      <svg class="silk-rim" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <defs>
          <linearGradient id="silk-metal">
            <stop stop-color="#b23212"/>
            <stop offset=".26" stop-color="#f8a546"/>
            <stop offset=".5" stop-color="#fff5c3"/>
            <stop offset=".74" stop-color="#f8a546"/>
            <stop offset="1" stop-color="#b23212"/>
          </linearGradient>
          <path id="silk-lid" d="M0 500Q500 -500 1000 500Q500 1500 0 500Z"/>
        </defs>
        <g fill="none" stroke="url(#silk-metal)">
          <use href="#silk-lid" stroke="#db320e" stroke-width="24" opacity=".14"/>
          <use href="#silk-lid" stroke="#fd6416" stroke-width="8" opacity=".36"/>
          <use href="#silk-lid" stroke-width="2.5"/>
          <use href="#silk-lid" transform="translate(-18 -35) scale(1.036 1.07)" opacity=".72"/>
          <path d="M85 324 Q235 70 427 -3 M573 -3 Q765 70 915 324 M85 676 Q235 930 427 1003 M573 1003 Q765 930 915 676" opacity=".62"/>
        </g>
      </svg>
      <div class="silk-seal"><i></i><b></b></div>
      <i class="silk-jewel"></i><i class="silk-jewel"></i>`;
    const icon = button.querySelector('.sigil');
    if (icon) layer.querySelector('.silk-seal').append(icon.cloneNode(true));
    document.body.append(layer);
    return layer;
  }

  let gate;
  const root=document.documentElement;
  if(root.matches('.web:not(.serious,.fx-muted)') && window.WebGL2RenderingContext){
    requestAnimationFrame(()=>{
      import('./gate.mjs?v=2026123101').then(module=>module.makeGate()).then(value=>{gate=value}).catch(()=>{});
    });
  }

  function passage(kind,button,rect,duration,animations){
    const card=!!button.dataset.gate, treasure=kind==='roshan';
    const leave=card&&!treasure;
    let draw;
    if(gate?.available() && !gate.canvas.isConnected){
      const icon=button.querySelector('use')?.getAttribute('href')?.split('#')[1];
      try{draw=gate.start(kind||icon,icon,rect,button.querySelector('img'))}catch{}
    }
    if(!draw&&!card)return;
    const stage=document.createElement('div');
    stage.className='menu-silk depth-stage';
    stage.dataset.chapter=kind;
    if(card)stage.classList.add('card-stage');
    stage.setAttribute('aria-hidden','true');
    const shade=document.createElement('div');
    shade.className='gate-veil';
    stage.append(shade);
    document.body.append(stage);
    function track(node,frames){
      const anim=node.animate(frames,{duration,fill:'both'});
      animations.push(anim);
      return anim;
    }
    const timer=track(shade,[
      {opacity:0},{opacity:1,offset:.29},{opacity:1,offset:treasure?.8:.51},
      {opacity:leave?1:0,offset:treasure?.995:.86},{opacity:leave?1:0}
    ]);
    let frame;
    if(draw){
      stage.append(gate.canvas);
      track(gate.canvas,[
        {opacity:card?1:0},{opacity:1,offset:.12},{opacity:1,offset:treasure?.88:.83},{opacity:0}
      ]);
      function advance(){
        const t=Math.max(0,Math.min(1,(timer.currentTime||0)/duration));
        draw(t);
        if(stage.isConnected&&timer.playState!=='finished')frame=requestAnimationFrame(advance);
      }
      frame=requestAnimationFrame(advance);
    }else{
      const flip=document.createElement('div');
      flip.className='gate-flip';
      flip.dataset.mark={dvizh:'ДВИЖ',gta:'VI',ego:'3×3',strizh:'СТРИЖ',roshan:'◆'}[kind]||'';
      flip.append(button.querySelector('img').cloneNode());
      stage.append(flip);
      const x=rect.left+rect.width/2-innerWidth/2,y=rect.top+rect.height/2-innerHeight/2;
      const w=Math.min(innerWidth*.48,innerHeight*.38);
      const start='translate('+x+'px,'+y+'px) rotateY(0deg) scale('+rect.width/w+')';
      const turn='translateZ(95px) rotateY(-180deg) rotateZ(9deg)';
      const edge='translateZ(310px) rotateY(-270deg) rotateZ(0deg)';
      track(flip,kind==='strizh'?[
        {transform:start},{transform:turn,offset:.39},{transform:turn,offset:.47,easing:sweep},
        {transform:edge,offset:.63},{transform:edge,visibility:'hidden',offset:.64},{transform:edge,visibility:'hidden'}
      ]:[
        {transform:start},{transform:turn,offset:.42,easing:sweep},
        {transform:'translateZ(490px) rotateY(-280deg)',opacity:0,offset:.78},{opacity:0}
      ]);
      if(kind==='strizh'){
        track(flip.firstElementChild,[{opacity:1,offset:.19},{opacity:0,offset:.2},{opacity:0}]);
        const roofs=document.createElement('div');
        roofs.className='gate-roofs';
        stage.insertBefore(roofs,flip);
        const swift=document.createElement('i');
        swift.className='gate-swift';
        stage.insertBefore(swift,flip);
        track(roofs,[
          {opacity:0,transform:'translateZ(-650px) translateY(28%)'},
          {opacity:1,transform:'translateZ(-220px) translateY(0)',offset:.49},
          {opacity:1,transform:'translateZ(90px) translateY(14%) rotateZ(-5deg)',offset:.69},
          {opacity:0,transform:'translateZ(510px) translateY(-2%) rotateZ(2deg)',offset:.93},
          {opacity:0}
        ]);
        track(swift,[
          {opacity:0,transform:'scale(.3)'},
          {opacity:0,transform:'scale(.3)',offset:.47},
          {opacity:1,transform:'translate(-12vmin,6vmin) rotate(16deg)',offset:.64},
          {opacity:1,transform:'translate(8vmin,-6vmin) rotate(-17deg) scale(.62)',offset:.78},
          {opacity:0,transform:'translate(17vmin,-16vh) scale(.11)',offset:.92},
          {opacity:0}
        ]);
      }else for(let i=0;i<5;i++){
        const halo=document.createElement('i');
        halo.className='gate-halo';
        stage.append(halo);
        track(halo,[
          {opacity:0,transform:'translateZ(-1200px) rotateX(90deg)'},
          {opacity:1,transform:'translateZ(-'+i*224+'px) rotateX(16deg) rotateY('+i*9+'deg) rotateZ(90deg)',offset:.4},
          {opacity:0,transform:'translateZ(855px) rotateY(-17deg) rotateZ(210deg)',offset:.68+.07*i},
          {opacity:0}
        ]);
      }
    }
    if(leave){
      const star=document.createElement('div');
      star.className='gate-afterglow';
      stage.append(star);
      track(star,kind==='strizh'?[
        {opacity:0},{opacity:0,offset:.835},{opacity:1,offset:.976},{opacity:1}
      ]:[
        {opacity:0,scale:'.12'},{opacity:0,scale:'.12',offset:.7},
        {opacity:1,scale:'1',offset:.91},{opacity:1,scale:'1.38'}
      ]);
    }
    return ()=>{
      cancelAnimationFrame(frame);
      stage.remove();
      if(draw)gate.canvas.remove();
    };
  }

  function descend(run,origin,bar){
    const {button,panel,animations,duration}=run;
    const dispose=passage(panel.id,button,origin.rect,duration,animations);
    if(!dispose)return;
    const track=(node,frames)=>animations.push(node.animate(frames,{duration,fill:'both'}));
    const turn=panel.id==='heroesView'?-1:1;
    const start='perspective(1350px) translateZ(-840px) rotateY('+turn*24+'deg) rotateX(12deg)';
    track(panel,[
      {opacity:0,transform:start},{opacity:0,transform:start,offset:.49,easing:sweep},
      {opacity:1,transform:'perspective(1350px) translateZ(-132px) rotateY('+turn*4+'deg)',offset:.78,easing:out},
      {opacity:1,transform:'none'}
    ]);
    track(document.getElementById('bgPurple'),[
      {transform:'scale(1)'},{transform:'scale(1.13)',offset:.55},{transform:'scale(1.13)'}
    ]);
    if(!run.external){
      track(bar,[{opacity:0,translate:'0 -18px'},{opacity:0,translate:'0 -18px',offset:.72,easing:out},{opacity:1,translate:'0 0'}]);
      const nodes=panel.querySelectorAll('.games .menu-btn,.hero-panel.active .intro,.bt-sidebar,.bt-main,#gallery .shot,.vt-title');
      Array.from(nodes).slice(0,10).forEach((el,i)=>{
        const pitch=panel.id==='gamesView'?(i-(nodes.length-1)/2)*17:turn*13;
        const from='perspective(1000px) translate3d(0,60px,-245px) rotateY('+pitch+'deg) rotateX(-19deg)';
        track(el,[{opacity:0,transform:from},{opacity:0,transform:from,offset:.57+Math.min(i,5)*.032,easing:out},
          {opacity:1,transform:'none'}]);
      });
    }
    return dispose;
  }

  function cooldown(button){
    const label=button.querySelector('#roshanState');
    button.animate([
      {transform:'perspective(850px) rotateY(0)'},{transform:'perspective(850px) rotateY(-12deg) translateZ(-28px)',offset:.22},
      {transform:'perspective(850px) rotateY(7deg)',offset:.6},{transform:'perspective(850px) rotateY(0)'}
    ],{duration:420,easing:'ease-out'});
    label.animate([{color:'#fff6d2',textShadow:'0 0 15px #fd7637'},{color:getComputedStyle(label).color,textShadow:'none'}],{duration:740});
  }
  function crossGame(button,launch){
    if(root.matches('.serious,.fx-muted,.game-crossing'))return;
    const kind=button.dataset.gate;
    const scene=kind==='madness'?'oracle':kind;
    const duration={oracle:1480,dvizh:1300,ego:1340,gta:1420,strizh:1560,roshan:1560}[scene];
    const rect=button.getBoundingClientRect();
    const animations=[];
    const dispose=passage(scene,button,rect,duration,animations);
    const panel=document.getElementById('gamesView');
    const wasInert=panel.inert;
    panel.inert=true;
    button.classList.add('gate-source');
    root.classList.add('game-crossing');
    let closing=false,done=false,committed=false;
    const interrupts=['pagehide','bm:scene','resize','bm:fx-change','popstate','hashchange'];
    function cleanup(){
      if(done)return;
      done=true;
      dispose();
      animations.forEach(a=>a.cancel());
      panel.inert=wasInert;
      button.classList.remove('gate-source');
      root.classList.remove('game-crossing');
      if(!panel.hidden&&!document.querySelector('dialog[open]'))button.focus({preventScroll:true});
      removeEventListener('keydown',back,true);
      for(const type of interrupts)removeEventListener(type,cleanup,true);
    }
    function back(event){
      if(event.key!=='Escape'||committed)return;
      event.stopImmediatePropagation();
      if(closing)return;
      closing=true;
      animations.forEach(a=>{a.playbackRate=-1.85;a.play()});
    }
    addEventListener('keydown',back,true);
    for(const type of interrupts)addEventListener(type,cleanup,true);
    animations[0].onfinish=async ()=>{
      if(done)return;
      if(closing){cleanup();return}
      committed=true;
      if(launch){
        if(kind==='gta')document.querySelector('.card-stage')?.classList.add('gate-loading');
        try{await launch()}finally{cleanup()}
        return;
      }
      if(kind==='oracle')try{sessionStorage.setItem('bmOracleArrival',String(Date.now()))}catch{}
      if(document.readyState==='complete')location.assign(button.href);
      else{
        history.pushState(history.state,'',location.href);
        location.replace(button.href);
      }
    };
  }

  window.menuSilk = function (run,origin,bar) {
    const passageDone=descend(run,origin,bar);
    if(passageDone)return passageDone;
    const {button,panel,width,height,duration} = run;
    const rect = origin.rect;
    const x = rect.left+rect.width/2, y = rect.top+rect.height/2;
    const cx = width/2, cy = height/2;
    const dx = x-cx, dy = y-cy;
    const layer = ornament(button);
    const seal = layer.querySelector('.silk-seal');
    layer.dataset.chapter=panel.id;
    const orbit=document.createElement('span');
    orbit.className='orbit';
    seal.append(orbit);
    const shade = document.createElement('div');
    shade.className = 'silk-shadow';
    shade.setAttribute('aria-hidden','true');
    document.body.append(shade);

    function track(node,frames,options) {
      run.animations.push(node.animate(frames,{duration,fill:'both',...options}));
    }

    const round=panel.id==='broodtifyView', camera=panel.id==='photosView';
    const hero=panel.id==='heroesView',wax=panel.id==='voteView';
    if(hero||wax){
      for(const side of [-1,1]){
        const leaf=document.createElement('span');
        leaf.className=wax?'seal-fragment':'silk-veil';
        leaf.style.scale=side+' 1';
        if(wax)seal.prepend(leaf);
        else layer.prepend(leaf);
        track(leaf,[
          {opacity:0,translate:'0 0'},
          {opacity:1,translate:'0 0',offset:.27,easing:sweep},
          {opacity:0,translate:side*(wax?55:82)+(wax?'px':'vw')+' 0',offset:.73},
          {opacity:0}
        ]);
      }
    }
    if(round||camera){
      for(let i=0;i<(round?5:6);i++){
        const blade=document.createElement('span');
        blade.className=round?'vinyl-groove':'shutter-blade';
        layer.prepend(blade);
        const angle=i*60;
        track(blade,[
          {opacity:0,transform:'rotate('+angle+'deg) scale(.05)'},
          {opacity:round?.63:.93,transform:'rotate('+(angle+30)+'deg) scale('+(round?1+i*.23:1)+')',offset:.32,easing:sweep},
          {opacity:0,transform:'rotate('+(angle+126)+'deg) scale('+(round?5+i:4)+')',offset:.71},
          {opacity:0}
        ]);
      }
    }
    const sides=round?48:camera?6:0;
    const outline=(x,y,w,h,t)=>{
      if(!sides)return lens(x,y,w,h);
      const points=Array.from({length:sides},(_,i)=>{
        const angle=i*2*Math.PI/sides+(camera?t*.82:0);
        return (x+Math.cos(angle)*w*1.1)+'px '+(y+Math.sin(angle)*h*1.1)+'px';
      });
      return 'polygon('+points.join(',')+')';
    };
    const aperture = [
      {offset:0, x,y, w:0, h:0, easing:'cubic-bezier(.2,.65,.3,1)'},
      {offset:.15, x:x-dx*.13, y:y-dy*.13, w:Math.min(190,width*.28), h:7, easing:'cubic-bezier(.38,.08,.56,.8)'},
      {offset:.34, x:cx+dx*.22, y:cy+dy*.22, w:width*.46, h:Math.min(height*.21,width*.24), easing:'cubic-bezier(.26,.48,.18,1)'},
      {offset:.78, x:cx, y:cy, w:width*.91, h:height*.81},
      {offset:1, x:cx, y:cy, w:width*.91, h:height*.81}
    ];
    track(panel,aperture.map(({offset,x,y,w,h,easing}) => ({offset,easing,clipPath:outline(x,y,w,h,offset)})));
    if(sides)layer.querySelector('.silk-rim').style.visibility='hidden';
    track(orbit,[
      {transform:'rotate(-60deg) scale(.3)',opacity:0},
      {transform:'rotate(20deg) scale(1)',opacity:1,offset:.34},
      {transform:'rotate('+(round?285:110)+'deg) scale(2.4)',opacity:0,offset:.6},
      {opacity:0}
    ]);
    track(document.getElementById('bgPurple'),[
      {transform:'scale(1)'},{transform:'scale(1.16)',offset:.7},{transform:'scale(1.2)'}
    ],{easing:sweep});
    track(layer.querySelector('.silk-rim'),aperture.map(({offset,x,y,w,h,easing}) => ({
      offset,easing,transform:`translate(${x-cx}px,${y-cy}px) scale(${w/cx},${h/cy})`
    })));
    layer.querySelectorAll('.silk-jewel').forEach((gem,index) => {
      const side = index ? 1 : -1;
      track(gem,aperture.map(({offset,x,y,h,easing}) => ({
        offset,easing,transform:`translate(${x-cx}px,${y-cy+side*h}px) rotate(45deg)`
      })));
      track(gem,[{opacity:0},{opacity:0,offset:.21},{opacity:1,offset:.34},{opacity:1}]);
    });
    track(shade,[{opacity:0},{opacity:.83,offset:.5},{opacity:1}]);
    track(seal,aperture.map(({offset,x,y,easing}) => ({offset,easing,translate:`${x-cx}px ${y-cy}px`})));
    track(seal,[
      {transform:'perspective(850px) translateZ(-600px) rotateY(-245deg) scale(.24)',opacity:0,easing:out},
      {transform:'perspective(850px) translateZ(-210px) rotateY(-121deg) scale(.78)',opacity:1,offset:.15,easing:sweep},
      {transform:'perspective(850px) translateZ(52px) rotateY(0deg) scale(1)',opacity:1,offset:.41,easing:sweep},
      {transform:'perspective(850px) translateZ(650px) rotateY(24deg) scale(1.34)',opacity:0,offset:.65},
      {transform:'perspective(850px) translateZ(650px) rotateY(24deg) scale(1.34)',opacity:0}
    ]);
    track(seal.querySelector('i'),[{transform:'rotate(-75deg)'},{transform:'rotate(45deg)',offset:.58},{transform:'rotate(45deg)'}],{easing:out});
    track(seal.querySelector('b'),[{transform:'scaleX(0)'},{transform:'scaleX(1)',offset:.24},{transform:'scaleX(0)',offset:.56},{transform:'scaleX(0)'}]);

    {
      const count=document.body.classList.contains('adhd')?36:14;
      for (let i=0; i<count; i++) {
        const spark = document.createElement('span');
        spark.className = 'silk-ember';
        seal.append(spark);
        const angle = `rotate(${i*360/count}deg)`;
        track(spark,[
          {opacity:0,offset:0},
          {transform:angle+' translateY(-.46em)',opacity:0,offset:.21},
          {transform:angle+' translateY(-.7em)',opacity:1,offset:.33,easing:out},
          {transform:angle+` translateY(-${1.3+i%3*.45}em) scaleY(.1)`,opacity:0,offset:.61},
          {opacity:0}
        ]);
      }
    }

    function arrive(node,from,start,end=1) {
      if (!node) return;
      track(node,[
        {opacity:0,transform:from,offset:0},
        {opacity:0,transform:from,offset:start,easing:out},
        {opacity:1,transform:'none',offset:end},
        {opacity:1,transform:'none',offset:1}
      ]);
    }

    if (!run.external) {
      arrive(bar,'translateY(-13px)',.48,.93);
      arrive(panel.querySelector(':scope > .sec,.ph-head,.vt-title'),'translateX(-22px)',.4,.95);
      if (panel.id==='gamesView') {
        const cards = panel.querySelectorAll('.games .menu-btn');
        const center = (cards.length-1)/2;
        cards.forEach((card,i) => {
          const order = width>1090 ? Math.abs(i-center) : i;
          const delay = .15*order/Math.max(1,width>1090 ? center : cards.length-1);
          arrive(card,`perspective(900px) translateY(12px) rotateX(-9deg) rotateY(${(center-i)*6}deg) scale(.93)`,.38+delay,.84+delay);
        });
      } else if (panel.id==='heroesView') {
        const hero = panel.querySelector('.hero-panel.active');
        if (hero) {
          arrive(hero.querySelector('.hero-switch'),'translateY(-12px)',.47);
          arrive(hero.querySelector('.art'),'translateX(-24px) scale(1.13)',.34);
          arrive(hero.querySelector('.intro > :not(.art)'),'translateX(32px)',.42);
          arrive(hero.querySelector('.abil'),'translateY(24px)',.53);
        }
      } else if (panel.id==='broodtifyView') {
        arrive(panel.querySelector('.bt-sidebar'),'translateX(-22px)',.38);
        arrive(panel.querySelector('.bt-hero-cover'),'translateY(24px) scale(.94)',.36);
        arrive(panel.querySelector('.bt-hero-meta'),'translateX(32px)',.44);
        arrive(panel.querySelector('.bt-panel:not([hidden])'),'translateY(22px)',.46);
        arrive(document.getElementById('btPlayer'),'translateY(38px)',.44);
      } else if (panel.id==='photosView') {
        arrive(panel.querySelector('#gallery'),'translateY(18px) scale(1.05)',.39);
      }
    }

    origin.controls.forEach(({node,top}) => {
      const delta = top-node.getBoundingClientRect().top;
      if (delta) track(node,[{translate:`0 ${delta}px`},{translate:'0 0'}],{easing:sweep});
    });
    if ('KeyframeEffect' in window && 'pseudoElement' in KeyframeEffect.prototype) {
      track(document.body,[{opacity:0},{opacity:0,offset:.38},{opacity:1,offset:.77},{opacity:1}],{pseudoElement:'::after'});
    }
    return () => { layer.remove(); shade.remove(); };
  };
  window.menuSilk.crossGame=crossGame;
  window.menuSilk.cooldown=cooldown;
})();
