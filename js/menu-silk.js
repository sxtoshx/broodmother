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

  window.menuSilk = function (run,origin,bar) {
    const {button,panel,width,height,duration} = run;
    const rect = origin.rect;
    const x = rect.left+rect.width/2, y = rect.top+rect.height/2;
    const cx = width/2, cy = height/2;
    const dx = x-cx, dy = y-cy;
    const layer = ornament(button);
    const seal = layer.querySelector('.silk-seal');
    const shade = document.createElement('div');
    shade.className = 'silk-shadow';
    shade.setAttribute('aria-hidden','true');
    document.body.append(shade);

    function track(node,frames,options) {
      run.animations.push(node.animate(frames,{duration,fill:'both',...options}));
    }

    const aperture = [
      {offset:0, x,y, w:0, h:0, easing:'cubic-bezier(.2,.65,.3,1)'},
      {offset:.15, x:x-dx*.13, y:y-dy*.13, w:Math.min(190,width*.28), h:7, easing:'cubic-bezier(.38,.08,.56,.8)'},
      {offset:.34, x:cx+dx*.22, y:cy+dy*.22, w:width*.46, h:Math.min(height*.21,width*.24), easing:'cubic-bezier(.26,.48,.18,1)'},
      {offset:.78, x:cx, y:cy, w:width*.91, h:height*.81},
      {offset:1, x:cx, y:cy, w:width*.91, h:height*.81}
    ];
    track(panel,aperture.map(({offset,x,y,w,h,easing}) => ({offset,easing,clipPath:lens(x,y,w,h)})));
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
      {transform:'scale(.24)', opacity:0, easing:out},
      {transform:'scale(.69)', opacity:1, offset:.15, easing:sweep},
      {transform:'scale(1)',opacity:1,offset:.41,easing:out},
      {transform:'scale(1.34)',opacity:0,offset:.6},
      {transform:'scale(1.34)',opacity:0}
    ]);
    track(seal.querySelector('i'),[{transform:'rotate(-75deg)'},{transform:'rotate(45deg)',offset:.58},{transform:'rotate(45deg)'}],{easing:out});
    track(seal.querySelector('b'),[{transform:'scaleX(0)'},{transform:'scaleX(1)',offset:.24},{transform:'scaleX(0)',offset:.56},{transform:'scaleX(0)'}]);

    if (document.body.classList.contains('adhd')) {
      for (let i=0; i<18; i++) {
        const spark = document.createElement('span');
        spark.className = 'silk-ember';
        seal.append(spark);
        const angle = `rotate(${i*20}deg)`;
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
        panel.querySelectorAll('.games .menu-btn').forEach((card,i) => {
          const order = Math.abs(i-2);
          const delay = width>1090 ? order*.055 : i*.04;
          arrive(card,`perspective(900px) translateY(36px) rotateX(-9deg) rotateY(${(2-i)*6}deg) scale(.93)`,.38+delay,.84+delay);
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
})();
