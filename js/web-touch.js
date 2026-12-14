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

  function startle(now, strand) {
    if (now < nextJump) return;
    pulls = pulls.filter(t => now - t < 2900);
    pulls.push(now);
    if (pulls.length < 3) return;
    pulls = [];
    nextJump = now + 18000;
    const rect = brood.getBoundingClientRect();
    const aim = Math.atan2(strand.startY + strand.ty - rect.top - rect.height / 2,
      strand.startX + strand.tx - rect.left - rect.width / 2);
    const reach = Math.min(115, rect.width * .42);
    const x = Math.cos(aim) * reach, y = Math.sin(aim) * reach;
    const lean = Math.cos(aim) * 7;
    const duration = 2100;
    attack = [brood.animate([
      {opacity:0, transform:'translateY(-12%) scale(.56)', easing:'ease-out'},
      {opacity:.72, transform:'rotate(3deg) scale(.8)', offset:.17},
      {opacity:.86, transform:'translateY(6%) rotate(-2deg) scale(.86,.64)', offset:.32, easing:'cubic-bezier(.15,.76,.22,1)'},
      {opacity:1, transform:`translate(${x}px,${y-32}px) rotate(${lean}deg) scale(1.64)`, offset:.46, easing:'ease-in'},
      {opacity:.95, transform:`translate(${x*.89}px,${y+9}px) scale(1.31,1.04)`, offset:.58, easing:'ease-out'},
      {opacity:.92, transform:`translate(${x*.77}px,${y}px) scale(1.26)`, offset:.68},
      {opacity:.8, transform:`translate(${x*.67}px,${y*.85}px) rotate(-2deg) scale(1.19)`, offset:.78, easing:'ease-in'},
      {opacity:0, transform:'translateY(-9%) scale(.60)'}
    ], {duration})];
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

  function release(count) {
    if (held && count) startle(performance.now(), held);
    held = null;
  }

  function restore(s) {
    s.path.setAttribute('d', s.original);
    s.path.classList.remove('web-pulled');
    moving.delete(s);
  }

  function releaseWeb() {
    cancelAnimationFrame(frame);
    frame = 0;
    held = null;
    pulls = [];
    moving.forEach(restore);
  }

  function reset() {
    releaseWeb();
    attack.forEach(animation => animation.cancel());
    attack = [];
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
      if (s === held) {
        s.dx = tx;
        s.dy = ty;
      } else {
        const damping = Math.exp(-8 * dt);
        s.vx = (s.vx - s.dx * 420 * dt) * damping;
        s.vy = (s.vy - s.dy * 420 * dt) * damping;
        s.dx += s.vx * dt;
        s.dy += s.vy * dt;
      }
      const atRest = Math.hypot(s.dx-tx, s.dy-ty) < .35 && Math.hypot(s.vx,s.vy) < 3;
      if (atRest && s !== held) { restore(s); return; }
      settling ||= !atRest;
      const anchor = s.points[s.index];
      const last = s.points.length - 1;
      const d = s.points.map((p,i) => {
        let weight = Math.max(0, 1 - Math.hypot(p.x-anchor.x,p.y-anchor.y) / 160);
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
      const limit = Math.min(135, Math.max(86, innerWidth * .09));
      const fraction = Math.min(1, limit / (distance || 1));
      held.tx = dx * fraction;
      held.ty = dy * fraction;
      if (distance > limit) {
        held.dx = held.tx;
        held.dy = held.ty;
        held.vx = 220 * dx / distance;
        held.vy = 220 * dy / distance;
        release(true);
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
  document.addEventListener('pointerleave', () => { release(false); wake(); });
  document.addEventListener('visibilitychange', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('view:open', reset);
  window.addEventListener('pagehide', reset);
})();
