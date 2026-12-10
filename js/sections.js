(function () {
  'use strict';
  var root = document.documentElement;
  var bar = document.querySelector('.sheet-bar');
  var back = document.getElementById('sheetBack');
  var title = document.getElementById('sheetTitle');
  var marker = document.createComment('sheet-bar');
  bar.before(marker);
  var active = null;
  var sections = [].slice.call(document.querySelectorAll('#menu .menu-btn[data-view]')).map(function (button) {
    var id = button.dataset.view;
    return { button: button, id: id, hash: '#' + id.replace(/View$/, ''), panel: document.getElementById(id) };
  });
  function web() { return root.classList.contains('web'); }
  var portal = null, mist = null, backPending = 0;
  var silk = "cubic-bezier(.22,.64,.32,1)";
  var ns = 'http://www.w3.org/2000/svg';
  var home = [].slice.call(document.querySelectorAll('.hero,#menu,footer'));
  var backdrop = document.getElementById('bgBeast');
  function effects() {
    return !root.matches('.fx-muted,.serious') && typeof bar.animate === 'function';
  }
  function stopPortal(finish, keepMist) {
    if (!keepMist && mist) { mist.remove(); mist = null; }
    if (!portal) return;
    var run = portal;
    portal = null;
    clearTimeout(run.timer);
    run.animations.forEach(function (anim) { anim.cancel(); });
    run.svg.remove();
    run.panel.classList.remove('bm-portal-panel');
    run.panel.style.removeProperty('--bm-section-bg');
    run.panel.inert = run.wasInert;
    root.classList.remove('bm-portal-stage');
    run.inert.forEach(function (entry) { entry[0].inert = entry[1]; });
    if (finish && run.done) run.done();
  }
  function clamp(n, low, high) { return Math.min(high, Math.max(low, n)); }
  function rememberSpot(section, event) {
    var rect = section.button.getBoundingClientRect();
    section.spot = event.detail && rect.width && rect.height ? {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1)
    } : { x: .5, y: .5 };
  }
  function geometry(section) {
    var rect = section.button.getBoundingClientRect(), pos = section.spot || { x: .5, y: .5 };
    var w = innerWidth, h = innerHeight;
    var x = clamp(rect.left + rect.width * pos.x, 0, w);
    var y = clamp(rect.top + rect.height * pos.y, 0, h);
    var radius = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) * 1.24 + 20;
    return { x: x, y: y, radius: radius, w: w, h: h };
  }
  function point(g, a, r) {
    return (g.x + Math.cos(a) * r).toFixed(1) + ' ' + (g.y + Math.sin(a) * r).toFixed(1);
  }
  function ragged(g, radius) {
    var points = [];
    for (var i = 0; i < 16; i++) {
      var angle = i * Math.PI / 8;
      points.push(point(g, angle, radius * (i % 2 ? .82 : 1)).replace(' ', 'px ') + 'px');
    }
    return 'polygon(' + points.join(',') + ')';
  }
  function drawPortal(g, closing, duration, startScale) {
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'bm-portal-web' + (closing ? ' bm-portal-close' : ''));
    svg.setAttribute('aria-hidden', 'true');
    svg.style.setProperty('--bm-portal-ms', duration + 'ms');
    svg.style.setProperty('--bm-start-scale', startScale || 1);
    svg.setAttribute('viewBox', '0 0 ' + g.w + ' ' + g.h);
    var group = document.createElementNS(ns, 'g');
    group.style.transformOrigin = g.x + 'px ' + g.y + 'px';
    var rays = '', rings = '';
    for (var i = 0; i < 8; i++) {
      rays += 'M' + g.x + ' ' + g.y + 'L' + point(g, i * Math.PI / 4, g.radius);
    }
    [.16, .32, .53, .78].forEach(function (fraction) {
      var r = g.radius * fraction;
      rings += 'M' + point(g, 0, r);
      for (var i = 0; i < 8; i++) {
        rings += 'Q' + point(g, (i + .5) * Math.PI / 4, r * .79) + ' ' + point(g, (i + 1) * Math.PI / 4, r);
      }
    });
    function shape(tag, attrs) {
      var el = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
      group.appendChild(el);
    }
    shape('path', { d: rays });
    shape('path', { d: 'M' + point(g, 0, g.radius * .16) + ' Q' +
      point(g, .45, g.radius * .125) + ' ' + point(g, Math.PI / 4, g.radius * .16), class: 'bm-silk-edge' });
    shape('path', { d: rings, class: 'bm-silk-rings' });
    shape('circle', { cx: g.x, cy: g.y, r: 26, class: 'bm-silk-halo' });
    shape('circle', { cx: g.x, cy: g.y, r: 7, class: 'bm-silk-anchor' });
    svg.appendChild(group);
    document.body.appendChild(svg);
    return svg;
  }
  function openMist(g) {
    var haze = mist = document.createElement('i');
    haze.className = 'bm-portal-mist';
    haze.setAttribute('aria-hidden', 'true');
    haze.style.setProperty('--bm-mist-x', g.x + 'px');
    haze.style.setProperty('--bm-mist-y', g.y + 'px');
    document.body.appendChild(haze);
    var remove = function () { haze.remove(); if (mist === haze) mist = null; };
    haze.addEventListener('animationend', remove, { once: true });
    setTimeout(remove, 550);
  }
  function startPortal(section, g, closing, done, from) {
    var panel = section.panel, fixed = web();
    var duration = fixed ? (closing ? 245 : 365) : (closing ? 165 : 235);
    var run = portal = {
      panel: panel, wasInert: panel.inert, inert: [], done: done,
      animations: [], svg: drawPortal(g, closing, duration, from && from.scale)
    };
    if (fixed) {
      // Главная видна сквозь паутину, но не должна принимать фокус.
      home.forEach(function (node) { run.inert.push([node, node.inert]); node.inert = true; });
      root.classList.add('bm-portal-stage');
      if (backdrop) panel.style.setProperty('--bm-section-bg', getComputedStyle(backdrop).backgroundImage);
      panel.classList.add('bm-portal-panel');
      var small = ragged(g, 14), big = ragged(g, g.radius);
      var frames = closing
        ? [{ clipPath: from && from.clip !== 'none' ? from.clip : big }, { clipPath: small }]
        : [{ clipPath: small, opacity: .8 }, { clipPath: big, opacity: 1 }];
      run.animations.push(panel.animate(frames, {
        duration: duration, easing: silk, fill: 'both'
      }));
    } else {
      var resting = { opacity: 1, transform: 'translateY(0)' };
      var lifted = { opacity: .52, transform: 'translateY(7px)' };
      run.animations.push(panel.animate(closing ? [from ? {opacity: from.opacity, transform: from.transform} : resting, lifted] : [lifted, resting], {
        duration: duration, easing: silk, fill: 'both'
      }));
    }
    run.animations.push(bar.animate(closing
      ? [{ opacity: from ? from.bar : 1 }, { opacity: .12 }]
      : [{ opacity: .35 }, { opacity: 1 }], {
      duration: duration, fill: 'both', easing: silk
    }));
    if (!closing) openMist(g);
    if (closing) panel.inert = true;
    function finish() { if (portal === run) stopPortal(true, true); }
    run.animations[0].addEventListener('finish', finish, { once: true });
    run.timer = setTimeout(finish, duration + 80);
  }
  addEventListener('bm:fx-change', function () { if (!effects()) stopPortal(true); });
  addEventListener('resize', function () { stopPortal(true); });

  function placeBar() {
    root.classList.toggle('section-open', !!active);
    root.classList.toggle('sheet-open', !!active && web());
    if (active && !web()) active.panel.before(bar);
    else marker.after(bar);
  }
  function focusBack() {
    back.focus({ preventScroll: true });
    if (!web()) bar.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function applySection(next) {
    var previous = active;
    if (previous) {
      previous.panel.hidden = true;
      previous.button.setAttribute('aria-expanded', 'false');
      if (previous.id === 'heroesView') {
        [].forEach.call(previous.panel.querySelectorAll('video'), function (video) { video.pause(); });
      }
    }
    active = next;
    if (active) {
      var label = active.button.querySelector('.node-name') || active.button.querySelector('b');
      title.textContent = label.textContent;
      active.panel.hidden = false;
      active.button.setAttribute('aria-expanded', 'true');
    }
    placeBar();
    if (!active) {
      if (previous && !previous.button.hidden) previous.button.focus();
      return;
    }
    active.panel.scrollTop = 0;
    var video = active.panel.querySelector('.hero-panel.active video');
    if (video) video.play().catch(function () {});
    dispatchEvent(new CustomEvent('view:open', { detail: active.id }));
    focusBack();
  }
  function show(next, openFromNode) {
    if (next === active) {
      // Вперёд во время обратного перехода: этот раздел должен остаться открыт.
      if (portal && portal.done) stopPortal(false);
      return false;
    }
    var from = null;
    if (!next && portal) {
      var live = getComputedStyle(portal.panel);
      from = {clip: live.clipPath, opacity: live.opacity, transform: live.transform,
        bar: getComputedStyle(bar).opacity, scale: getComputedStyle(portal.svg.firstElementChild).scale};
    }
    stopPortal(false);
    if (!next && active && effects()) {
      var previous = active;
      var prior = previous.origin;
      var origin = prior && prior.w === innerWidth && prior.h === innerHeight ? prior : geometry(previous);
      startPortal(previous, origin, true, function () { applySection(null); }, from);
      return true;
    }
    var origin = next && openFromNode && effects() ? geometry(next) : null;
    applySection(next);
    if (origin) { next.origin = origin; startPortal(next, origin, false); }
    return !!origin;
  }
  function sync() {
    clearTimeout(backPending); backPending = 0;
    var hash = location.hash;
    var next = sections.find(function (section) { return section.hash === hash; });
    if (next || !hash) show(next && !next.button.hidden ? next : null, !!(next && next.spot));
    else if (!active || !Array.prototype.some.call(active.panel.querySelectorAll('[id]'), function (el) {
      return '#' + el.id === hash;
    })) show(null);
  }
  function close(event) {
    if (!active || backPending || (portal && portal.done)) return;
    if (event && effects()) event.bmSectionMotion = true;
    if (history.state && history.state.bmSection) {
      backPending = setTimeout(function () { backPending = 0; }, 500);
      history.back();
    }
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      show(null);
    }
  }
  sections.forEach(function (section) {
    section.button.addEventListener('click', function (event) {
      if (section.button.hidden) return;
      if (active === section) return close(event);
      if (location.hash !== section.hash) {
        if (active) history.replaceState(history.state, '', section.hash);
        else history.pushState({ bmSection: true }, '', section.hash);
      }
      rememberSpot(section, event);
      if (show(section, true)) event.bmSectionMotion = true;
    });
  });
  back.addEventListener('click', close);
  addEventListener('hashchange', sync);
  addEventListener('bm:section-available', sync);
  addEventListener('bm:web', function () {
    stopPortal(true);
    var focused = document.activeElement === back;
    placeBar();
    if (active && focused) focusBack();
  });
  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !active || document.body.classList.contains('gta') ||
        document.querySelector('.lightbox:not([hidden]),.login-wrap:not([hidden])')) return;
    close();
  }, true);
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[href^="#"]');
    if (!link || !active || !web()) return;
    var target = document.getElementById(link.getAttribute('href').slice(1));
    if (!target || !active.panel.contains(target)) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  sync();
})();
