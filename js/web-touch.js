(function () {
  'use strict';
  const root = document.documentElement;
  const web = document.querySelector('.web-layer');
  if (!web || root.classList.contains('serious')) return;
  const ctx = web.getContext('2d');
  if (!ctx) return;

  const nodes = [], strands = [];
  const controls = 'button,a,input,select,textarea,dialog,[role="dialog"],.menu-btn,.bm-player,.home-controls,.hero main';
  const available = () => !document.hidden && root.matches('.web:not(.section-open,.serious,.fx-muted)');
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a,b,t) => ({x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t});
  const shift = (p,v,k) => ({x:p.x+v.x*k, y:p.y+v.y*k});
  const curve = (a,c,b,t) => mix(mix(a,c,t),mix(c,b,t),t);
  let frame, hover, grip, width, height, reach;

  function connect(a,b,bend) {
    const middle = shift(mix(a,b,.5),bend,1);
    const samples = Array.from({length:7}, (_,i) => curve(a,middle,b,i/6));
    strands.push({a,b,bend,samples,alpha:(a.alpha+b.alpha)/2});
  }

  function weaveSide(sign) {
    const rows = Math.max(5, Math.round(height / Math.min(104,reach*.68)));
    const step = (height+48)/rows;
    const phase = sign === 1 ? 0 : 2;
    let previous;
    for (let i=0; i<=rows; i++) {
      const row = [];
      const y = step*i-24;
      const slope = (height*(.45+phase*.06)-y)/height;
      const corner = Math.pow(Math.abs(i/rows*2-1),4);
      for (const [j,f] of [-.08,.125,.32,.6,.98].entries()) {
        const jitter = Math.sin(i*3.7+j*2+phase);
        const inset = reach*f*(1+jitter*.12+corner*.62);
        const x = sign === 1 ? inset : width-inset;
        const alpha = clamp(1-Math.max(0,inset)/reach);
        const p = {x, y:y+inset*slope*Math.min(1.12,height/reach*.62)+step*.12*Math.cos(i*2+j+phase),
          alpha:alpha*alpha, pearl:(i*5+j*3+phase)%7 < 2, pinned:!j || i===0 || i===rows};
        nodes.push(p);
        row.push(p);
        if (j) connect(row[j-1],p,{x:0,y:step*(.035+.05*jitter)});
        if (j && previous) connect(previous[j],p,{x:sign*step*(.29+.09*jitter),y:0});
      }
      previous = row;
    }
  }

  function layout() {
    reset();
    width = web.clientWidth;
    height = web.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio,2,Math.sqrt(4e6/(width*height)));
    web.width = Math.round(width*ratio);
    web.height = Math.round(height*ratio);
    ctx.setTransform(web.width/width,0,0,web.height/height,0,0);
    ctx.lineCap = 'round';
    nodes.length = strands.length = 0;
    reach = Math.min(340,Math.max(114,width*.22),width*.34);
    weaveSide(1);
    weaveSide(-1);
    draw(performance.now());
  }

  function nearest(e) {
    const x = e.clientX, y = e.clientY;
    if (Math.min(x,width-x)>reach || e.target.closest(controls)) return;
    let best, distance = (e.pointerType === 'touch' ? 24 : 13)**2;
    for (const s of strands) {
      if (s.alpha < .07 || s.motion?.torn) continue;
      const points = s.samples;
      for (let i=1; i<points.length; i++) {
        const a = points[i-1], b = points[i];
        const dx = b.x-a.x, dy = b.y-a.y;
        const u = clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy));
        const p = mix(a,b,u);
        const d = (x-p.x)**2+(y-p.y)**2;
        if (d < distance) {
          distance = d;
          best = {strand:s,t:(i-1+u)/(points.length-1),point:p};
        }
      }
    }
    return best;
  }

  function silk(a,c,b,alpha,heat=0) {
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.quadraticCurveTo(c.x,c.y,b.x,b.y);
    if (heat>.06) {
      ctx.strokeStyle = '#ff641e';
      ctx.lineWidth = 5;
      ctx.globalAlpha = heat*.14;
      ctx.stroke();
    }
    ctx.lineWidth = .95+heat*.9;
    ctx.strokeStyle = heat>.72 ? '#fff2bf' : heat>.12 ? '#ffcd80' : '#f1bb81';
    ctx.globalAlpha = clamp(alpha*.4+heat);
    ctx.stroke();
  }

  function bead(p,r,alpha,light=0) {
    if (light>.03) {
      const radius = 16*light+5;
      const glow = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);
      glow.addColorStop(0,'#ffb537');
      glow.addColorStop(.38,'#f64a165e');
      glow.addColorStop(1,'#ff330000');
      ctx.globalAlpha = light;
      ctx.fillStyle = glow;
      ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
    }
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = light ? '#fff4bd' : '#fac98a';
    ctx.beginPath();
    ctx.arc(p.x,p.y,r,0,2*Math.PI);
    ctx.fill();
  }
  function tension(m,now) {
    const age = m === grip ? 0 : Math.max(0,(now-m.time)/1000);
    if (age >= (m.torn ? 2 : .8)) {
      m.strand.motion = null;
      return;
    }
    m.age = age;
    m.force = Math.exp(-7*age)*Math.cos(25*age);
    const radius = Math.min(185,reach*.92);
    for (const n of nodes) {
      if (n.pinned) continue;
      const d = Math.hypot(n.x-m.point.x,n.y-m.point.y)/radius;
      if (d>=1) continue;
      const wave = Math.exp(-6*age)*Math.cos(25*Math.max(0,age-d*.13));
      const weight = (1-d)**2;
      n.pos = shift(n.pos,m.offset,.57*weight*wave);
      n.heat = Math.max(n.heat,weight*Math.abs(wave)*m.pull);
    }
  }

  function pulled(s,a,c,b) {
    const m = s.motion;
    const {t,age,offset,torn,pull,force} = m;
    const anchor = curve(a,c,b,t);
    const target = shift(m.point,offset,1);
    const progress = clamp((age-1.08)/.65);
    const gap = torn ? .68*(1-progress*progress*(3-2*progress)) : 0;
    const flash = torn ? clamp(1-Math.abs(age-1.73)/.21) : 0;
    const heat = clamp((.44+.56*pull)*Math.exp(-5*age)+(torn ? .3*(1-progress)+flash*.65 : 0));
    const stretch = torn ? Math.exp(-13*age)*Math.cos(19*age) : force;
    const split = gap*(1-Math.exp(-11*age));
    for (const end of [0,1]) {
      const start = end ? b : a;
      const u = t+(end-t)*split;
      const rest = curve(a,c,b,u);
      const tip = mix(rest,target,stretch);
      const curl = (end ? -1 : 1)*Math.sin(31*age)*Math.exp(-6*age);
      if (torn) {
        tip.y += split*9+curl*offset.x*.32;
        tip.x -= curl*offset.y*.32;
      }
      const control = mix(mix(start,c,end ? 1-u : u),mix(start,tip,.5),clamp(Math.abs(stretch)*pull*2));
      control.x += (tip.x-rest.x)*.32*(1-Math.abs(stretch));
      control.y += (tip.y-rest.y)*.32*(1-Math.abs(stretch))+split*5;
      silk(start,control,tip,s.alpha,heat);
      if (torn && gap>0) bead(tip,1.5+heat,heat+.34,heat);
    }
    if (!torn) bead(mix(anchor,target,force),1.6+pull,heat*1.6,heat);
    else if (flash) bead(anchor,2,flash,flash);
    if (torn && age<.46) {
      const k = age/.46;
      const count = document.body.classList.contains('adhd') ? 16 : 6;
      for (let i=0; i<count; i++) {
        const angle = i*2.4;
        const radius = (20+i%5*9)*(1-(1-k)**3);
        bead({x:target.x+Math.cos(angle)*radius-offset.x*k*.4,
          y:target.y+Math.sin(angle)*radius+38*k*k-offset.y*k*.4},1.6-k,1-k,(1-k)*.56);
      }
    }
  }

  function draw(now) {
    frame = 0;
    ctx.clearRect(0,0,width,height);
    for (const n of nodes) {
      n.pos = n;
      n.heat = 0;
    }
    let moving = false;
    for (const s of strands) {
      if (s.motion) tension(s.motion,now);
      if (s.motion && s.motion!==grip) moving = true;
    }
    for (const s of strands) {
      const a = s.a.pos, b = s.b.pos;
      const c = shift(mix(a,b,.5),s.bend,1);
      const heat = Math.max(s.a.heat,s.b.heat);
      if (s.motion) pulled(s,a,c,b);
      else if (hover?.strand === s) {
        silk(a,c,b,s.alpha,.38);
        bead(curve(a,c,b,hover.t),1.8,.95,.48);
      } else silk(a,c,b,s.alpha,.58*heat);
    }
    for (const n of nodes) {
      if (n.alpha>.04) bead(n.pos,n.pearl ? 1.75 : 1,n.alpha*(n.pearl ? .94 : .45)+n.heat,n.heat);
    }
    if (moving) wake();
  }

  function wake() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function highlight(hit) {
    if (!hit && !hover) return;
    hover = hit;
    root.classList.toggle('silk-near',!!hit);
    wake();
  }

  function release(torn=false) {
    if (!grip) return;
    const id = grip.id;
    grip.time = performance.now();
    grip.torn = torn;
    grip = null;
    root.classList.remove('silk-held');
    if (!torn && document.body.hasPointerCapture(id)) document.body.releasePointerCapture(id);
    wake();
  }

  function reset() {
    highlight(null);
    release();
    cancelAnimationFrame(frame);
    frame = 0;
    for (const s of strands) s.motion = null;
    if (width && height) draw(performance.now());
  }

  window.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { release(); return; }
    if (!available() || e.button!==0 || grip) return;
    const hit = nearest(e);
    highlight(null);
    if (!hit) return;
    e.preventDefault();
    document.body.setPointerCapture(e.pointerId);
    root.classList.add('silk-held');
    hit.t = Math.min(.9,Math.max(.1,hit.t));
    const {a,b,bend} = hit.strand;
    hit.point = curve(a,shift(mix(a,b,.5),bend,1),b,hit.t);
    grip = hit.strand.motion = {...hit,id:e.pointerId,x:e.clientX,y:e.clientY,
      offset:{x:0,y:0},pull:0,limit:Math.min(116,reach*.48)};
    wake();
  });

  window.addEventListener('pointermove', e => {
    if (!available()) return;
    if (!grip) {
      if (e.pointerType!=='touch' && !e.buttons) highlight(nearest(e));
      return;
    }
    if (grip.id!==e.pointerId) return;
    const dx = e.clientX-grip.x, dy = e.clientY-grip.y;
    const distance = Math.hypot(dx,dy);
    const scale = grip.limit/Math.max(distance,grip.limit);
    grip.offset = {x:dx*scale,y:dy*scale};
    grip.pull = clamp(distance/grip.limit);
    if (grip.pull>=1) release(true);
    wake();
  },{passive:true});

  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    window.addEventListener(event,e => {
      if (event==='lostpointercapture' && e.target!==document.body) return;
      if (grip?.id===e.pointerId) release();
    });
  }
  web.addEventListener('weave',layout);
  document.addEventListener('pointerleave',() => highlight(null));
  document.addEventListener('visibilitychange',reset);
  for (const event of ['blur','view:open','pagehide','bm:fx-change']) window.addEventListener(event,reset);
  layout();
})();
