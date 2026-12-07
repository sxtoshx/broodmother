(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var root = document.documentElement;
  var reduce = { matches: false }; // эффекты работают и при выключенных анимациях в системе
  var FIRST_MS = 7000, MIN_GAP_MS = 22000, MAX_GAP_MS = 50000;
  var MARGIN = 90, MAP = 256;
  var svg = null, n = {}, playing = false, nextAt = 0;

  function paintMap(paint) {
    var c = document.createElement('canvas');
    c.width = c.height = MAP;
    var g = c.getContext('2d'), img = g.createImageData(MAP, MAP);
    for (var y = 0; y < MAP; y++) {
      for (var x = 0; x < MAP; x++) {
        var px = paint(((x + 0.5) / MAP) * 2 - 1, ((y + 0.5) / MAP) * 2 - 1), i = (y * MAP + x) * 4;
        img.data[i] = px[0]; img.data[i + 1] = px[1]; img.data[i + 2] = px[2]; img.data[i + 3] = px[3];
      }
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  var RINGS = 4.5;
  function rippleHeight(d) { return d >= 1 ? 0 : Math.sin(d * RINGS * 2 * Math.PI) * d * d * Math.sin(Math.PI * d); }
  function rippleSlope(d) { var e = 0.004; return (rippleHeight(d + e) - rippleHeight(d - e)) / (2 * e); }

  function buildMaps() {
    var peak = 0;
    for (var s = 0; s < 1; s += 0.002) peak = Math.max(peak, Math.abs(rippleSlope(s)));
    var light = [-0.45, -0.55, 0.7], half = norm([light[0], light[1], light[2] + 1]);
    var disp = paintMap(function (x, y) {
      var d = Math.hypot(x, y), k = d > 0 ? rippleSlope(d) / peak / d : 0;
      return [128 + 127 * k * x, 128 + 127 * k * y, 128, 255];
    });
    var shine = paintMap(function (x, y) {
      var d = Math.hypot(x, y);
      if (d >= 1 || d === 0) return [0, 0, 0, 0];
      var k = (rippleSlope(d) / peak) * 1.6, nv = norm([-k * x / d, -k * y / d, 1]);
      var spec = Math.pow(Math.max(0, dot(nv, half)), 60), shade = Math.max(0, -dot(nv, norm(light)) + 0.1);
      if (spec > 0.04) return [255, 255, 255, Math.min(255, spec * 330)];
      return [8, 4, 20, Math.min(255, shade * 220)];
    });
    var tunnel = paintMap(function (x, y) {
      var d = Math.min(1.42, Math.hypot(x, y)), k = (0.35 + 0.65 * d) / 1.42;
      return [128 + 127 * x * k, 128 + 127 * y * k, 128, 255];
    });
    return { disp: disp, shine: shine, tunnel: tunnel };
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function filter(id) {
    var f = el('filter', { id: id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, svg);
    n[id + 'Bg'] = el('feFlood', { 'flood-color': '#120a24', result: 'bg' }, f);
    el('feComposite', { in: 'SourceGraphic', in2: 'bg', operator: 'over', result: 'src' }, f);
    return f;
  }

  function build() {
    if (svg) return;
    var maps = buildMaps();
    svg = el('svg', { width: '0', height: '0', 'aria-hidden': 'true', style: 'position:absolute;width:0;height:0;overflow:hidden' });

    n.drop = filter('bmDrop');
    el('feFlood', { 'flood-color': 'rgb(128,128,128)', result: 'flat' }, n.drop);
    n.dropDisp = el('feImage', { href: maps.disp, preserveAspectRatio: 'none', result: 'ring' }, n.drop);
    el('feComposite', { in: 'ring', in2: 'flat', operator: 'over', result: 'map' }, n.drop);
    n.dropScale = el('feDisplacementMap', { in: 'src', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', scale: '0', result: 'moved' }, n.drop);
    n.dropShine = el('feImage', { href: maps.shine, preserveAspectRatio: 'none', result: 'shineRaw' }, n.drop);
    var fade = el('feComponentTransfer', { in: 'shineRaw', result: 'shine' }, n.drop);
    n.dropFade = el('feFuncA', { type: 'linear', slope: '0', intercept: '0' }, fade);
    el('feComposite', { in: 'shine', in2: 'moved', operator: 'over' }, n.drop);

    n.warp = filter('bmWarp');
    n.warpMap = el('feImage', { href: maps.tunnel, preserveAspectRatio: 'none', result: 'map' }, n.warp);
    n.warpScales = ['1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'].map(function (m, i) {
      el('feColorMatrix', { in: 'src', type: 'matrix', values: m, result: 'c' + i }, n.warp);
      return el('feDisplacementMap', { in: 'c' + i, in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', scale: '0', result: 'd' + i }, n.warp);
    });
    el('feBlend', { in: 'd0', in2: 'd1', mode: 'screen', result: 'rg' }, n.warp);
    el('feBlend', { in: 'rg', in2: 'd2', mode: 'screen' }, n.warp);

    document.body.appendChild(svg);
  }

  function region(f) {
    var r = { x: scrollX - MARGIN, y: scrollY - MARGIN, w: innerWidth + MARGIN * 2, h: innerHeight + MARGIN * 2 };
    f.setAttribute('x', r.x); f.setAttribute('y', r.y); f.setAttribute('width', r.w); f.setAttribute('height', r.h);
    return r;
  }
  function place(img, cx, cy, size) {
    img.setAttribute('x', cx - size / 2); img.setAttribute('y', cy - size / 2);
    img.setAttribute('width', size); img.setAttribute('height', size);
  }

  function run(id, ms, frame) {
    return new Promise(function (done) {
      playing = true;
      n[id + 'Bg'].setAttribute('flood-color', getComputedStyle(document.body).backgroundColor);
      root.style.filter = 'url(#' + id + ')';
      var t0 = performance.now();
      requestAnimationFrame(function step(now) {
        var t = Math.min(1, (now - t0) / ms);
        frame(t);
        if (t < 1) return requestAnimationFrame(step);
        root.style.filter = '';
        playing = false;
        done();
      });
    });
  }

  function fall(x, y) {
    var d = document.createElement('i');
    d.className = 'bm-drop';
    d.style.left = x - 7 + 'px';
    d.style.top = y - 20 + 'px';
    document.body.appendChild(d);
    return d.animate(
      [{ transform: 'translateY(' + -(y + 40) + 'px) scaleY(1.3)', opacity: 0.9 }, { transform: 'translateY(0) scaleY(1)', opacity: 1 }],
      { duration: 380, easing: 'cubic-bezier(0.55, 0, 1, 0.45)' }
    ).finished.then(function () { d.remove(); });
  }

  function drop(vx, vy) {
    if (playing) return Promise.resolve();
    build();
    var x = vx === undefined ? innerWidth * (0.2 + Math.random() * 0.6) : vx;
    var y = vy === undefined ? innerHeight * (0.25 + Math.random() * 0.5) : vy;
    var far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 2.3;
    return fall(x, y).then(function () {
      return run('bmDrop', 2600, function (t) {
        var e = 1 - Math.pow(1 - t, 3), size = 60 + e * far, cx = scrollX + x, cy = scrollY + y;
        region(n.drop);
        place(n.dropDisp, cx, cy, size);
        place(n.dropShine, cx, cy, size);
        n.dropScale.setAttribute('scale', (70 * Math.pow(1 - t, 1.4) * Math.min(1, t * 12)).toFixed(2));
        n.dropFade.setAttribute('slope', (Math.pow(1 - t, 1.2) * Math.min(1, t * 10)).toFixed(3));
      });
    });
  }

  function warp() {
    if (playing) return Promise.resolve();
    build();
    var amp = Math.min(innerWidth, innerHeight) * 0.42;
    return run('bmWarp', 2100, function (t) {
      var r = region(n.warp);
      n.warpMap.setAttribute('x', r.x); n.warpMap.setAttribute('y', r.y);
      n.warpMap.setAttribute('width', r.w); n.warpMap.setAttribute('height', r.h);
      var s = amp * Math.sin(t * Math.PI * 2 * 1.5) * Math.pow(1 - t, 1.3) * Math.min(1, t * 8);
      n.warpScales[0].setAttribute('scale', s.toFixed(2));
      n.warpScales[1].setAttribute('scale', (s * 0.93).toFixed(2));
      n.warpScales[2].setAttribute('scale', (s * 0.86).toFixed(2));
    });
  }

  function allowed() {
    return document.body.classList.contains('adhd') && !root.classList.contains('serious') &&
      !document.body.classList.contains('gta') && !document.hidden && !reduce.matches;
  }
  setInterval(function () {
    var now = Date.now();
    if (!allowed()) { nextAt = now + FIRST_MS; return; }
    if (playing || now < nextAt) return;
    nextAt = now + MIN_GAP_MS + Math.random() * (MAX_GAP_MS - MIN_GAP_MS);
    (Math.random() < 0.5 ? drop : warp)();
  }, 1000);

  var css = document.createElement('style');
  css.textContent = '.bm-drop{position:fixed;z-index:2147483646;width:14px;height:20px;pointer-events:none;border-radius:50% 50% 50% 50%/62% 62% 38% 38%;background:radial-gradient(circle at 35% 30%,#fff 0 18%,rgba(190,230,255,.85) 30%,rgba(90,150,220,.55) 70%,rgba(60,110,200,.35));box-shadow:0 0 8px rgba(160,210,255,.8)}';
  document.head.appendChild(css);

  window.BMWarp = { drop: drop, warp: warp };
})();
