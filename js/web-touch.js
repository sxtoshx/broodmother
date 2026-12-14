(function () {
  'use strict';
  const root = document.documentElement;
  const web = document.querySelector('.web-layer');
  if (!web || root.classList.contains('serious')) return;

  const brood = document.createElement('div');
  brood.className = 'brood-visitor';
  brood.setAttribute('aria-hidden', 'true');
  for (const part of ['left', 'right', 'body']) {
    const piece = document.createElement('span');
    piece.className = 'brood-' + part;
    brood.append(piece);
  }
  web.before(brood);

  let strands, held, frame, lastFrame, voice;
  let attack = [];
  let nextTearAt = 0;
  const tearChance = .05, tearCooldown = 60000;
  const moving = new Set();
  const mendAfter = 2500, mendDuration = 1100;
  const available = () => !document.hidden && root.matches('.web:not(.web-in,.section-open,.serious,.fx-muted)');

  function geometry() {
    return Array.from(web.querySelectorAll('path'), path => {
      const length = path.getTotalLength();
      const count = Math.max(2, Math.ceil(length / 16));
      const points = Array.from({length:count + 1}, (_, i) => path.getPointAtLength(i * length / count));
      return {path, original:path.getAttribute('d'), points, closed:!path.classList.contains('web-spoke')};
    });
  }

  function startle(strand) {
    const origin = new DOMPoint(strand.startX + strand.dx, strand.startY + strand.dy).matrixTransform(web.getScreenCTM());
    brood.style.left = (origin.x - brood.offsetWidth / 2) + 'px';
    brood.style.top = (origin.y - brood.offsetHeight / 2) + 'px';
    brood.style.transformOrigin = 'center';
    const aim = Math.atan2(strand.ty, strand.tx);
    const reach = Math.min(115, brood.offsetWidth * .42);
    const x = Math.cos(aim) * reach, y = Math.sin(aim) * reach;
    const lean = Math.cos(aim) * 7;
    const duration = 2100;
    attack = [brood.animate([
      {opacity:0, transform:'scale(.16)', easing:'ease-out'},
      {opacity:.72, transform:'rotate(3deg) scale(.8)', offset:.17},
      {opacity:.86, transform:'translateY(6%) rotate(-2deg) scale(.86,.64)', offset:.32, easing:'cubic-bezier(.15,.76,.22,1)'},
      {opacity:1, transform:`translate(${x}px,${y-32}px) rotate(${lean}deg) scale(1.64)`, offset:.46, easing:'ease-in'},
      {opacity:.95, transform:`translate(${x*.89}px,${y+9}px) scale(1.31,1.04)`, offset:.58, easing:'ease-out'},
      {opacity:.92, transform:`translate(${x*.77}px,${y}px) scale(1.26)`, offset:.68},
      {opacity:.8, transform:`translate(${x*.67}px,${y*.85}px) rotate(-2deg) scale(1.19)`, offset:.78, easing:'ease-in'},
      {opacity:0, transform:'translateY(-9%) scale(.60)'}
    ], {duration})];
    attack[0].addEventListener('finish', clearOrigin, {once:true});
    for (const [i, sign] of [[0,1],[1,-1]]) {
      attack.push(brood.children[i].animate([
        {transform:'rotate(0deg)'}, {transform:`rotate(${-6*sign}deg)`,offset:.18},
        {transform:`rotate(${8*sign}deg)`,offset:.32},
        {transform:`rotate(${-13*sign}deg)`,offset:.45+i*.025},
        {transform:`rotate(${6*sign}deg)`,offset:.6+i*.025},
        {transform:`rotate(${-3*sign}deg)`,offset:.73}, {transform:'rotate(0deg)'}
      ], {duration,easing:'ease-in-out'}));
    }
    if (!voice) voice = new Audio('sfx/g/brood.mp3');
    voice.volume = .10;
    voice.currentTime = 0;
    voice.play().catch(() => {});
  }

  function clearOrigin() {
    brood.style.removeProperty('left');
    brood.style.removeProperty('top');
    brood.style.removeProperty('transform-origin');
  }

  function tear(s) {
    const now = performance.now();
    const a = s.points[s.index-1], b = s.points[s.index+1];
    const length = Math.hypot(b.x-a.x,b.y-a.y) || 1;
    const tips = [-1,1].map(() => {
      const tip = document.createElementNS(web.namespaceURI,'circle');
      tip.setAttribute('r','2.3');
      tip.setAttribute('fill','#cbe9fc');
      web.append(tip);
      return tip;
    });
    s.tear = {time:now, x:(b.x-a.x)/length, y:(b.y-a.y)/length, tips, summon:true};
    nextTearAt = now + tearCooldown;
    s.path.classList.add('web-torn');
  }

  function restore(s) {
    s.path.setAttribute('d', s.original);
    s.path.classList.remove('web-pulled','web-torn');
    if (s.tear) {
      s.tear.tips.forEach(tip => tip.remove());
      s.path.style.removeProperty('stroke-opacity');
      s.path.style.removeProperty('stroke-width');
    }
    s.tear = null;
    moving.delete(s);
  }

  function releaseWeb() {
    cancelAnimationFrame(frame);
    frame = 0;
    held = null;
    moving.forEach(restore);
  }

  function reset() {
    releaseWeb();
    attack.forEach(animation => animation.cancel());
    attack = [];
    clearOrigin();
    if (voice) voice.pause();
  }

  function render(now) {
    frame = 0;
    if (!available()) { reset(); return; }
    const dt = Math.min(32, now - lastFrame) / 1000;
    lastFrame = now;
    let settling = false;
    moving.forEach(s => {
      const tx = s === held ? s.tx : 0, ty = s === held ? s.ty : 0;
      const split = s.tear;
      const age = split ? now - split.time : 0;
      if (s === held) {
        s.dx = tx;
        s.dy = ty;
      } else if (!split || age > 310) {
        const damping = Math.exp(-8 * dt);
        s.vx = (s.vx - s.dx * 420 * dt) * damping;
        s.vy = (s.vy - s.dy * 420 * dt) * damping;
        s.dx += s.vx * dt;
        s.dy += s.vy * dt;
      }
      const atRest = Math.hypot(s.dx-tx, s.dy-ty) < .35 && Math.hypot(s.vx,s.vy) < 3;
      if (atRest && s !== held && (!split || age >= mendAfter + mendDuration)) { restore(s); return; }
      settling ||= !atRest || !!split;
      if (split && split.summon && age >= 280) {
        split.summon = false;
        startle(s);
      }
      const progress = Math.max(0, Math.min(1, (age - mendAfter) / mendDuration));
      const open = 1 - progress * progress * (3 - 2 * progress);
      const gap = split ? 22 * Math.min(1,Math.max(0,age/95)) * open : 0;
      const anchor = s.points[s.index];
      if (split) {
        split.tips.forEach((tip, i) => {
          const offset = (i ? gap : -gap);
          tip.setAttribute('cx', anchor.x + s.dx + split.x * offset);
          tip.setAttribute('cy', anchor.y + s.dy + split.y * offset);
          tip.setAttribute('opacity', .88 * open);
        });
        if (progress > 0) {
          const opacity = s.closed ? .14 : .22;
          s.path.style.strokeOpacity = opacity + (.89 - opacity) * open;
          s.path.style.strokeWidth = 1 + .75 * open;
        }
      }
      const last = s.points.length - 1;
      const d = s.points.map((p,i) => {
        let weight = Math.max(0, 1 - Math.hypot(p.x-anchor.x,p.y-anchor.y) / 160);
        weight *= weight * (3 - 2 * weight);
        if (!s.closed && (i === 0 || i === last)) weight = 0;
        const x = p.x + s.dx * weight, y = p.y + s.dy * weight;
        if (split && i === s.index) {
          return 'L' + (x-gap*split.x).toFixed(1) + ' ' + (y-gap*split.y).toFixed(1)
            + 'M' + (x+gap*split.x).toFixed(1) + ' ' + (y+gap*split.y).toFixed(1);
        }
        const along = gap * Math.sign(i-s.index) * Math.max(0,1-Math.abs(i-s.index)/4);
        const ox = split ? along * split.x : 0, oy = split ? along * split.y : 0;
        return (i ? 'L' : 'M') + (x+ox).toFixed(1) + ' ' + (y+oy).toFixed(1);
      }).join('');
      s.path.setAttribute('d', d + (s.closed && !split ? 'Z' : ''));
    });
    if (settling) frame = requestAnimationFrame(render);
  }

  function wake() {
    if (frame || !moving.size) return;
    lastFrame = performance.now() - 10;
    frame = requestAnimationFrame(render);
  }

  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || !available()) return;
    if (e.target.closest('button,a,input,dialog,.menu-btn')) { held=null; wake(); return; }
    const bounds = web.getBoundingClientRect();
    const x = (e.clientX - bounds.left) * web.viewBox.baseVal.width / bounds.width;
    const y = (e.clientY - bounds.top) * web.viewBox.baseVal.height / bounds.height;
    if (held) {
      const dx = x - held.startX, dy = y - held.startY;
      const distance = Math.hypot(dx,dy);
      const limit = Math.min(135, Math.max(86, innerWidth * .09));
      const fraction = Math.min(1, limit / (distance || 1));
      held.tx = dx * fraction;
      held.ty = dy * fraction;
      if (distance > limit) {
        held.dx = held.tx;
        held.dy = held.ty;
        if (performance.now() >= nextTearAt && Math.random() < tearChance) {
          held.vx = 220 * dx / distance;
          held.vy = 220 * dy / distance;
          tear(held);
        }
        held = null;
        wake();
        return;
      }
    }
    if (!held) {
      strands ||= geometry();
      let nearest, index, range = 20 * 20;
      for (const s of strands) {
        if (moving.has(s)) continue;
        for (let i=1;i<s.points.length-1;i++) {
          const p=s.points[i], distance=(p.x-x)**2+(p.y-y)**2;
          if (distance < range) { range=distance; nearest=s; index=i; }
        }
      }
      if (nearest) {
        const point = nearest.points[index];
        held = Object.assign(nearest,{index,startX:point.x,startY:point.y,tx:x-point.x,ty:y-point.y,dx:0,dy:0,vx:0,vy:0});
        moving.add(held);
        held.path.classList.add('web-pulled');
      }
    }
    wake();
  }, {passive:true});
  web.addEventListener('weave', () => { releaseWeb(); strands=null; });
  document.addEventListener('pointerleave', () => { held=null; wake(); });
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('view:open', reset);
  window.addEventListener('pagehide', reset);
})();
