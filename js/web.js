(function () {
  'use strict';
  var root = document.documentElement;
  var hero = document.querySelector('.hero');
  var stack = hero && hero.querySelector('main');
  var menu = document.getElementById('menu');
  if (root.classList.contains('serious') || !stack || !menu || !window.ResizeObserver) {
    root.classList.remove('web-pending');
    return;
  }

  var NS = 'http://www.w3.org/2000/svg';
  function syncHomeVisibility() {
    root.classList.toggle('home-visible', !document.hidden);
  }
  syncHomeVisibility();
  document.addEventListener('visibilitychange', syncHomeVisibility);
  var GAP = 6, MIN_SCORE = 4, MIN_PORTRAIT = 72;
  var portrait = stack.querySelector('.portrait');
  var greeting = stack.querySelector('.winter-greeting');
  var layer = document.createElementNS(NS, 'svg');
  layer.setAttribute('class', 'web-layer');
  layer.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(layer, hero);
  var inset = document.createElement('i');
  inset.className = 'web-inset';
  document.body.appendChild(inset);

  var range = function (n) { return Array.apply(null, Array(n)).map(function (_, i) { return i; }); };
  var byNumber = function (a, b) { return a - b; };
  var grow = function (b, d) { return { x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d }; };
  var gap = function (a, b) { return Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h)); };
  var shown = function (el) { return !!el && el.getClientRects().length > 0; };

  function rect(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  function untransformed(el) {
    var p = el.offsetParent;
    if (!p) return rect(el);
    var r = p.getBoundingClientRect();
    return { x: r.left + p.clientLeft + el.offsetLeft, y: r.top + p.clientTop + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
  }

  function nodes() {
    var list = [].filter.call(menu.querySelectorAll('.menu-btn'), shown);
    var lead = list.filter(function (n) { return n.classList.contains('menu-games'); });
    return lead.concat(list.filter(function (n) { return lead.indexOf(n) < 0; }));
  }
  function chrome() {
    return ['.ticker', '#fxToggle', '#odinBtn', '.bm-player', '.home-controls', 'footer'].map(function (s) { return document.querySelector(s); }).filter(shown);
  }

  function edge(c, deg, b) {
    var t = deg * Math.PI / 180, dx = Math.sin(t), dy = -Math.cos(t);
    var k = Math.min(dx > 1e-9 ? (b.x1 - c.x) / dx : dx < -1e-9 ? (b.x0 - c.x) / dx : Infinity, dy > 1e-9 ? (b.y1 - c.y) / dy : dy < -1e-9 ? (b.y0 - c.y) / dy : Infinity);
    return { x: c.x + dx * k, y: c.y + dy * k };
  }
  function minGap(boxes, obstacles, b) {
    var m = Infinity;
    boxes.forEach(function (a, i) {
      m = Math.min(m, a.x - b.x0, b.x1 - (a.x + a.w), a.y - b.y0, b.y1 - (a.y + a.h));
      obstacles.forEach(function (o) { m = Math.min(m, gap(a, o)); });
      for (var j = i + 1; j < boxes.length; j++) m = Math.min(m, gap(a, boxes[j]));
    });
    return m;
  }

  var normal = function (d) { return ((d % 360) + 360) % 360; };
  function spread(count, mid, span) {
    return range(count).map(function (j) { return count === 1 ? mid : mid - span + (2 * span * j) / (count - 1); });
  }
  function ringSets(n) {
    return [0, 180 / n].map(function (off) { return range(n).map(function (i) { return off + (i * 360) / n; }); });
  }
  function otherSets(n) {
    var more = Math.ceil(n / 2), less = n - more, out = [];
    [14, 20, 32, 45, 58].forEach(function (span) {
      out.push(spread(more, 90, span).concat(spread(less, 270, span)).map(normal).sort(byNumber));
    });
    if (less) [[more, less], [less, more]].forEach(function (split) {
      [28, 42, 56].forEach(function (up) {
        [14, 22, 32].forEach(function (down) {
          out.push(spread(split[0], 0, up).concat(spread(split[1], 180, down)).map(normal).sort(byNumber));
        });
      });
    });
    return out;
  }

  function place(set, sizes, c, obstacles, b) {
    var placed = [], fractions = [];
    set.forEach(function (deg, i) {
      var w = sizes[i][0], h = sizes[i][1], e = edge(c, deg, b);
      var at = function (f) { return { x: c.x + (e.x - c.x) * f - w / 2, y: c.y + (e.y - c.y) * f - h / 2, w: w, h: h }; };
      var mirror = -1;
      for (var j = 0; j < i; j++) if (Math.abs((((set[j] + deg) % 360) + 360) % 360) < 0.01) mirror = j;
      var f = mirror >= 0 ? fractions[mirror] : null;
      if (f === null) {
        var best = null;
        for (var t = 0.3; t <= 0.97; t += 0.025) {
          var s = minGap([at(t)], obstacles.concat(placed), b);
          if (!best || s > best.s + 0.5 || (Math.abs(s - best.s) <= 0.5 && Math.abs(t - 0.72) < Math.abs(best.f - 0.72))) best = { f: t, s: s };
        }
        f = best.f;
      }
      fractions.push(f);
      placed.push(at(f));
    });
    return { score: minGap(placed, obstacles, b), boxes: placed };
  }

  function band(boxes, H, x0, x1) {
    var top = 0, bottom = H;
    boxes.forEach(function (b) {
      if (b.x >= x1 || b.x + b.w <= x0) return;
      if (b.y + b.h / 2 < H / 2) top = Math.max(top, b.y + b.h);
      else bottom = Math.min(bottom, b.y);
    });
    return { top: top, bottom: bottom };
  }

  function setStack(P, withGreeting, lane, H) {
    root.style.setProperty('--portrait', P + 'px');
    hero.style.paddingTop = lane.top + 'px';
    hero.style.paddingBottom = H - lane.bottom + 'px';
    if (greeting) greeting.classList.toggle('web-off', !withGreeting);
  }
  function stackBoxes() {
    return [].filter.call(stack.children, shown).map(function (el) { return untransformed(el); });
  }

  function attempts(lane, W) {
    var top = Math.floor(Math.min(300, W * 0.62, (lane.bottom - lane.top) * 0.5) / 8) * 8, out = [];
    (greeting ? [true, false] : [false]).forEach(function (withGreeting) {
      for (var P = top; P >= (withGreeting ? 128 : MIN_PORTRAIT); P -= 8) out.push({ P: P, greet: withGreeting });
    });
    return out;
  }

  var lastDrawing = "";
  function draw(c, boxes, W, H) {
    var screen = { x0: 0, x1: W, y0: 0, y1: H }, n = boxes.length;
    var sorted = boxes.map(function (b) { return normal(Math.atan2(b.x + b.w / 2 - c.x, c.y - b.y - b.h / 2) * 180 / Math.PI); }).sort(byNumber);
    var mids = sorted.map(function (d, i) { return i + 1 < n ? (d + sorted[i + 1]) / 2 : ((d + sorted[0] + 360) / 2) % 360; });
    var corners = [[0, 0], [W, 0], [W, H], [0, H]].map(function (p) { return (Math.atan2(p[0] - c.x, c.y - p[1]) * 180 / Math.PI + 360) % 360; });
    var angles = sorted.concat(mids, corners).map(function (d) { return Math.round(d * 10) / 10; })
      .filter(function (d, i, all) { return all.indexOf(d) === i; }).sort(byNumber);
    var ends = angles.map(function (d) { return edge(c, d, screen); });
    var px = function (v) { return v.toFixed(1); };
    var threads = ends.map(function (e, i) { return '<path class="web-spoke" pathLength="1" style="--weave-delay:' + (i % 7 * 18) + 'ms" d="M' + px(c.x) + ' ' + px(c.y) + 'L' + px(e.x) + ' ' + px(e.y) + '"/>'; }).join('');
    var rings = [0.18, 0.34, 0.52, 0.72, 0.94].map(function (f, i) {
      var pts = ends.map(function (e) { return { x: c.x + (e.x - c.x) * f, y: c.y + (e.y - c.y) * f }; });
      var d = 'M' + px(pts[0].x) + ' ' + px(pts[0].y);
      pts.forEach(function (p, i) {
        var q = pts[(i + 1) % pts.length], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        d += 'Q' + px(mx + (c.x - mx) * 0.1) + ' ' + px(my + (c.y - my) * 0.1) + ' ' + px(q.x) + ' ' + px(q.y);
      });
      return '<path pathLength="1" style="--weave-delay:' + (105 + i * 75) + 'ms" d="' + d + '"/>';
    }).join('');
    layer.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var markup = threads + rings;
    if (markup !== lastDrawing) { layer.innerHTML = markup; lastDrawing = markup; layer.dispatchEvent(new Event('weave')); }
    window.bmWeb = { x: c.x, y: c.y, paths: mids.concat(corners).map(function (d) { return edge(c, d, screen); }) };
  }

  function teardown(list) {
    root.classList.remove('web');
    root.style.removeProperty('--portrait');
    hero.style.paddingTop = hero.style.paddingBottom = '';
    if (greeting) greeting.classList.remove('web-off');
    list.forEach(function (n) { n.style.left = n.style.top = ''; n.classList.remove('flip'); });
    window.bmWeb = null;
    return false;
  }

  // Place the larger donation card into free space after laying out the ring.
  function donationBox(button, obstacles, bounds, W, H) {
    var cx = W * .175, cy = H * .445;
    var widths = [button.offsetWidth];
    if (W >= 900 && H >= 560) {
      widths = [];
      for (var width = Math.round(Math.min(480, W * .26)); width > button.offsetWidth; width -= 40) widths.push(width);
      widths.push(button.offsetWidth);
    }
    for (var i = 0; i < widths.length; i++) {
      var w = widths[i], h = w === button.offsetWidth ? button.offsetHeight : Math.round(w * .36);
      var xs = [cx - w / 2, bounds.x0 + GAP, bounds.x1 - w - GAP];
      var ys = [cy - h / 2, bounds.y0 + GAP, bounds.y1 - GAP - h];
      obstacles.forEach(function (b) {
        xs.push(b.x - GAP - w, b.x + b.w + GAP);
        ys.push(b.y - GAP - h, b.y + b.h + GAP);
      });
      var best, distance = Infinity;
      xs.forEach(function (x) { ys.forEach(function (y) {
        var box = {x:x, y:y, w:w, h:h};
        var d = Math.hypot(x + w / 2 - cx, y + h / 2 - cy);
        if ((w === button.offsetWidth || x + w <= W / 2) && d < distance && minGap([box], obstacles, bounds) >= MIN_SCORE) {
          best = box;
          distance = d;
        }
      }); });
      if (best) return best;
    }
    return null;
  }

  function layout() {
    root.classList.add('web');
    var W = innerWidth, H = innerHeight;
    var list = nodes();
    var donate = document.getElementById('donateBtn');
    list = list.filter(function (node) { return node !== donate; });
    donate.style.width = donate.style.height = '';
    if (!list.length) return teardown(list);
    list.forEach(function (n, i) { n.style.setProperty('--i', i); n.classList.remove('flip'); });
    var sizes = list.map(function (n) { return [n.offsetWidth, n.offsetHeight]; });
    var bars = chrome().map(function (el) { return grow(rect(el), GAP); });
    var wide = band(bars, H, W * 0.2, W * 0.8);
    var safe = inset.getBoundingClientRect();
    var bounds = { x0: 6, x1: W - 6, y0: 6 + safe.top, y1: H - 6 - safe.height };
    var rings = ringSets(list.length), others = otherSets(list.length);
    var tries = attempts(wide, W);
    for (var k = 0; k < tries.length; k++) {
      setStack(tries[k].P, tries[k].greet, wide, H);
      var column = stackBoxes();
      var lane = band(bars, H, Math.min.apply(null, column.map(function (b) { return b.x; })), Math.max.apply(null, column.map(function (b) { return b.x + b.w; })));
      setStack(tries[k].P, tries[k].greet, lane, H);
      var own = stackBoxes();
      var top = Math.min.apply(null, own.map(function (b) { return b.y; }));
      var bottom = Math.max.apply(null, own.map(function (b) { return b.y + b.h; }));
      if (top < lane.top || bottom > lane.bottom) continue;
      var p = untransformed(portrait), c = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
      var mid = { x: W / 2, y: (top + bottom) / 2 };
      var obstacles = bars.concat(own.map(function (b) { return grow(b, GAP); }));
      var best = null;
      for (var s = 0; s < rings.length + others.length && !(best && best.score >= MIN_SCORE && s >= rings.length); s++) {
        var r = place(s < rings.length ? rings[s] : others[s - rings.length], sizes, mid, obstacles, bounds);
        if (!best || r.score > best.score + 0.5) best = r;
      }
      if (best.score < MIN_SCORE && W >= 600 && H <= 400) {
        // On short landscape screens the side lanes have room for more rows
        // than radial placement can fit above and below the portrait.
        var columns = sizes.map(function (size, i) {
          var left = i % 2 === 0;
          var x = left ? bounds.x0 + GAP : bounds.x1 - size[0] - GAP;
          var space = band(bars, H, x, x + size[0]);
          var rows = left ? Math.ceil(sizes.length / 2) : Math.floor(sizes.length / 2);
          var y0 = Math.max(bounds.y0, space.top) + GAP;
          var y1 = Math.min(bounds.y1, space.bottom) - GAP;
          return { x:x, y:y0 + (y1 - y0) * (Math.floor(i / 2) + .5) / rows - size[1] / 2, w:size[0], h:size[1] };
        });
        best = { boxes:columns, score:minGap(columns, obstacles, bounds) };
      }
      if (best.score < MIN_SCORE) continue;
      var card = donationBox(donate, obstacles.concat(best.boxes), bounds, W, H);
      if (!card) continue;
      donate.style.width = card.w + 'px';
      donate.style.height = card.h + 'px';
      donate.style.setProperty('--i', list.length);
      list.push(donate);
      best.boxes.push(card);
      best.boxes.forEach(function (b, i) {
        list[i].style.left = Math.round(b.x) + 'px';
        list[i].style.top = Math.round(b.y) + 'px';
        list[i].classList.toggle('flip', b.x + b.w / 2 < c.x - 4);
      });
      placeBrood(best.boxes.concat(obstacles), bounds, W, H);
      draw(c, best.boxes, W, H);
      return true;
    }
    return teardown(list);
  }

  function placeBrood(occupied, bounds, W, H) {
    var width = Math.min(380, Math.max(130, W * .24)), best, score = -Infinity;
    for (var scale = 1; scale >= .55; scale -= .15) {
      var w = width * scale, h = w * 424 / 656;
      for (var row = 1; row < 14; row++) {
        for (var col = 1; col < 16; col++) {
          var box = {x:W * col / 16 - w / 2, y:H * row / 14 - h / 2, w:w, h:h};
          var space = minGap([box], occupied, bounds);
          if (space > score) { best = box; score = space; }
        }
      }
      if (score >= 0) break;
    }
    root.style.setProperty('--brood-x', Math.round(best.x) + 'px');
    root.style.setProperty('--brood-y', Math.round(best.y) + 'px');
    root.style.setProperty('--brood-width', Math.round(best.w) + 'px');
  }

  var frame = 0, failedAt = '', first = true, stale = false;
  function run(fromResize) {
    frame = 0;
    if (root.classList.contains('sheet-open')) { stale = true; return; }
    var size = innerWidth + 'x' + innerHeight;
    if (!fromResize && failedAt === size) return;
    var was = root.classList.contains('web'), x = scrollX, y = scrollY;
    var ok = layout();
    if (!ok && !was) scrollTo({ left: x, top: y, behavior: 'instant' });
    failedAt = ok ? '' : size;
    root.classList.remove('web-pending');
    if (ok && !was) scrollTo({ left: 0, top: 0, behavior: 'instant' });
    if (first && ok) {
      root.classList.add('web-in');
      setTimeout(function () { root.classList.remove('web-in'); }, 1600);
    }
    first = false;
    if (ok !== was) dispatchEvent(new Event('bm:web'));
  }
  var resized = false;
  function schedule(fromResize) {
    resized = resized || fromResize === true;
    if (frame) return;
    frame = requestAnimationFrame(function () { var r = resized; resized = false; run(r); });
  }

  var watch = new ResizeObserver(function () { schedule(false); });
  [].forEach.call(menu.querySelectorAll('.menu-btn'), function (n) { watch.observe(n); });
  chrome().forEach(function (el) { watch.observe(el); });
  new MutationObserver(function () {
    var player = document.querySelector('.bm-player');
    if (player && !player.dataset.webWatched) { player.dataset.webWatched = '1'; watch.observe(player); schedule(true); }
  }).observe(document.body, { childList: true });
  new MutationObserver(function () {
    if (stale && !root.classList.contains('sheet-open')) { stale = false; schedule(true); }
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', function () { schedule(true); });
  if (document.fonts) document.fonts.ready.then(function () { schedule(true); });
  run(true);
})();
