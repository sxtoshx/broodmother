(function () {
  'use strict';
  const root = document.documentElement;
  const web = document.querySelector('.web-layer');
  if (!web || root.classList.contains('serious')) return;

  const brood = document.createElement('div');
  brood.className = 'brood-visitor';
  brood.setAttribute('aria-hidden', 'true');
  web.before(brood);

  let strands, held, frame, lastFrame, jump, voice;
  let nextJump = 0, pulls = [];
  const moving = new Set();
  const available = () => !document.hidden && root.matches('.web:not(.web-in,.section-open,.serious,.fx-muted)');

  function geometry() {
    return Array.from(web.querySelectorAll('path'), path => {
      const length = path.getTotalLength();
      const count = Math.max(2, Math.ceil(length / 16));
      const points = Array.from({length:count + 1}, (_, i) => path.getPointAtLength(i * length / count));
      return {path, original:path.getAttribute('d'), points, closed:!path.classList.contains('web-spoke')};
    });
  }

  function startle(now) {
    if (now < nextJump) return;
    pulls = pulls.filter(t => now - t < 2400);
    pulls.push(now);
    if (pulls.length < 4) return;
    pulls = [];
    nextJump = now + 18000;
    jump = brood.animate([
      {opacity:.05, transform:'translate(4%,-12%) scale(.56)'},
      {opacity:.56, transform:'translate(2%,4%) scale(.67,.58)', offset:.18},
      {opacity:.95, transform:'translate(-4%,-15%) rotate(-3deg) scale(1.13)', offset:.42},
      {opacity:.84, transform:'translateY(3%) scale(.98,.94)', offset:.59},
      {opacity:.76, transform:'scale(1)', offset:.74},
      {opacity:0, transform:'translate(5%,-9%) scale(.7)'}
    ], {duration:1850, easing:'ease-in-out'});
    if (!voice) voice = new Audio('sfx/g/brood.mp3');
    voice.volume = .10;
    voice.currentTime = 0;
    voice.play().catch(() => {});
  }

  function release(count) {
    if (held && count && held.stretch > 14) startle(performance.now());
    held = null;
  }

  function restore(s) {
    s.path.setAttribute('d', s.original);
    s.path.classList.remove('web-pulled');
    moving.delete(s);
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    held = null;
    pulls = [];
    moving.forEach(restore);
    if (jump) jump.cancel();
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
      const damping = Math.exp(-14 * dt);
      s.vx = (s.vx + (tx - s.dx) * 340 * dt) * damping;
      s.vy = (s.vy + (ty - s.dy) * 340 * dt) * damping;
      s.dx += s.vx * dt;
      s.dy += s.vy * dt;
      const atRest = Math.hypot(s.dx-tx, s.dy-ty) < .35 && Math.hypot(s.vx,s.vy) < 3;
      if (atRest && s !== held) { restore(s); return; }
      settling ||= !atRest;
      const anchor = s.points[s.index];
      const last = s.points.length - 1;
      const d = s.points.map((p,i) => {
        let weight = Math.max(0, 1 - Math.hypot(p.x-anchor.x,p.y-anchor.y) / 105);
        weight *= weight * (3 - 2 * weight);
        if (!s.closed && (i === 0 || i === last)) weight = 0;
        return (i ? 'L' : 'M') + (p.x + s.dx * weight).toFixed(1) + ' ' + (p.y + s.dy * weight).toFixed(1);
      }).join('');
      s.path.setAttribute('d', d + (s.closed ? 'Z' : ''));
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
    if (e.target.closest('button,a,input,dialog,.menu-btn')) { release(false); wake(); return; }
    const bounds = web.getBoundingClientRect();
    const x = (e.clientX - bounds.left) * web.viewBox.baseVal.width / bounds.width;
    const y = (e.clientY - bounds.top) * web.viewBox.baseVal.height / bounds.height;
    if (held) {
      const dx = x - held.startX, dy = y - held.startY;
      const distance = Math.hypot(dx,dy);
      held.tx = dx * .8;
      held.ty = dy * .8;
      held.stretch = Math.max(held.stretch,distance);
      if (distance > 42) {
        held.vx += 170 * dx / distance;
        held.vy += 170 * dy / distance;
        release(true);
      }
    }
    if (!held) {
      strands ||= geometry();
      let nearest, index, range = 15 * 15;
      for (const s of strands) {
        if (moving.has(s)) continue;
        for (let i=1;i<s.points.length-1;i++) {
          const p=s.points[i], distance=(p.x-x)**2+(p.y-y)**2;
          if (distance < range) { range=distance; nearest=s; index=i; }
        }
      }
      if (nearest) {
        held = Object.assign(nearest,{index,startX:x,startY:y,tx:0,ty:0,dx:0,dy:0,vx:0,vy:0,stretch:0});
        moving.add(held);
        held.path.classList.add('web-pulled');
      }
    }
    wake();
  }, {passive:true});
  web.addEventListener('weave', () => { reset(); strands=null; });
  document.addEventListener('pointerleave', () => { release(false); wake(); });
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('view:open', reset);
  window.addEventListener('pagehide', reset);
})();
