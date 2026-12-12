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
  var portal = null, backPending = 0;
  var silk = "cubic-bezier(.22,.8,.24,1)";
  var home = [].slice.call(document.querySelectorAll('.hero,#menu,footer'));
  var backdrop = document.getElementById('bgBeast');
  var gentle = matchMedia('(prefers-reduced-motion: reduce)');
  function effects() {
    return !root.matches('.fx-muted,.serious') && typeof bar.animate === 'function';
  }
  function stopPortal(finish) {
    if (!portal) return;
    var run = portal;
    portal = null;
    run.animations.forEach(function (anim) { anim.cancel(); });
    run.panel.classList.remove('bm-portal-panel');
    run.panel.style.removeProperty('--bm-section-bg');
    run.button.classList.remove('is-unfolding');
    run.panel.inert = run.wasInert;
    root.classList.remove('bm-portal-stage', 'bm-portal-zoom');
    run.inert.forEach(function (entry) { entry[0].inert = entry[1]; });
    if (finish && run.closing) {
      applySection(null);
      if (run.zoom && web()) {
        // Hand the enlarged button back to CSS before releasing its hover.
        // A pointer still over it keeps the normal spotlight active.
        run.button.classList.add('is-landing');
        run.button.getBoundingClientRect();
        requestAnimationFrame(function () { run.button.classList.remove('is-landing'); });
      }
    }
  }

  function measureButton(button) {
    var rect = button.getBoundingClientRect();
    var style = getComputedStyle(button);
    return {
      rect: rect, transform: style.transform, radius: style.borderTopLeftRadius,
      shadow: style.boxShadow, border: style.borderTopColor,
      zoom: button.classList.contains('is-spotlit'),
      width: innerWidth, height: innerHeight
    };
  }

  // Every track has the same clock, so Escape and browser history can reverse
  // the whole gesture at its current frame, including the text and the backdrop.
  function track(run, node, frames, easing) {
    var animation = node.animate(frames, {
      duration: run.duration, easing: easing || 'linear', fill: 'both'
    });
    run.animations.push(animation);
  }
  function fade(run, node, start, end, visible) {
    track(run, node, [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: start, easing: silk },
      { opacity: visible, offset: end },
      { opacity: visible, offset: 1 }
    ]);
  }
  function unfold(run, origin) {
    var button = run.button, rect = origin.rect;
    var w = innerWidth, h = innerHeight;
    var sx = w / button.offsetWidth, sy = h / button.offsetHeight;
    var dx = w / 2 - button.offsetLeft - button.offsetWidth / 2;
    var dy = h / 2 - button.offsetTop - button.offsetHeight / 2;
    var radius = parseFloat(origin.radius) * rect.width / button.offsetWidth;
    var curve = 'cubic-bezier(.36,.04,.16,1)';
    var inset = [rect.top, w - rect.right, h - rect.bottom, rect.left].join('px ');
    var transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';

    track(run, button, [
      { transform: origin.transform, borderRadius: origin.radius, borderColor: origin.border },
      { transform: transform, borderRadius: '0px', borderColor: 'transparent' }
    ], curve);
    // Drop the glow before the scaled shadow grows to the size of the viewport.
    track(run, button, [
      { boxShadow: origin.shadow, opacity: 1 },
      { boxShadow: 'none', offset: .24 },
      { opacity: 1, offset: .55 },
      { boxShadow: 'none', opacity: 0, offset: .65 },
      { boxShadow: 'none', opacity: 0 }
    ]);
    // Keep typography at its natural size. Only the button shell expands.
    [].forEach.call(button.children, function (child) {
      track(run, child, [{ opacity: 1 }, { opacity: 0, offset: .12 }, { opacity: 0 }]);
    });
    track(run, run.panel, [
      { clipPath: 'inset(' + inset + 'px round ' + radius + 'px)' },
      { clipPath: 'inset(0px 0px 0px 0px round 0px)' }
    ], curve);
    fade(run, run.panel, .08, .55, 1);
    [].forEach.call(run.panel.children, function (child) {
      if (!child.hidden && child.getClientRects().length) fade(run, child, .55, .96, getComputedStyle(child).opacity);
    });
    fade(run, bar, .72, 1, 1);
  }

  function playPortal(run, closing) {
    run.closing = closing;
    run.panel.inert = closing || run.wasInert;
    run.animations.forEach(function (anim) {
      anim.playbackRate = closing ? -1.25 : 1;
      if (anim.playState !== 'running') anim.play();
    });
  }
  function startPortal(section, origin, closing) {
    var panel = section.panel;
    var fixed = web();
    var run = portal = {
      button: section.button, panel: panel, wasInert: panel.inert, inert: [],
      animations: [], zoom: fixed && origin.zoom, duration: gentle.matches ? 150 : fixed ? 540 : 220
    };
    if (fixed) {
      home.forEach(function (node) { run.inert.push([node, node.inert]); node.inert = true; });
      root.classList.add('bm-portal-stage');
      if (backdrop) panel.style.setProperty('--bm-section-bg', getComputedStyle(backdrop).backgroundImage);
      panel.classList.add('bm-portal-panel');
      run.button.classList.add('is-unfolding');
      if (run.zoom) {
        root.classList.add('bm-portal-zoom');
        document.querySelectorAll('.bm-player,.adhd-btn,.odin').forEach(function (control) {
          fade(run, control, .55, .95, 1);
        });
      }
    }
    if (fixed && !gentle.matches && origin.rect.width && origin.rect.height) {
      unfold(run, origin);
    } else {
      if (run.zoom) track(run, run.button, [{ transform: origin.transform }, { transform: origin.transform }]);
      fade(run, panel, 0, 1, 1);
      fade(run, bar, 0, 1, 1);
    }
    if (closing) run.animations.forEach(function (anim) { anim.currentTime = run.duration; });
    playPortal(run, closing);
    run.animations[0].onfinish = function () {
      if (portal === run && this.playState === 'finished') stopPortal(true);
    };
  }
  addEventListener('bm:fx-change', function () { if (!effects()) stopPortal(true); });
  addEventListener('resize', function () { stopPortal(true); });
  gentle.addEventListener('change', function () { stopPortal(true); });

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
    if (portal && (!next || next === active)) {
      if (portal.closing !== !next) playPortal(portal, !next);
      return true;
    }
    if (next === active) return false;
    stopPortal(false);
    if (!next && active && effects()) {
      var source = active.origin;
      if (!source || source.width !== innerWidth || source.height !== innerHeight) {
        source = measureButton(active.button);
      }
      startPortal(active, source, true);
      return true;
    }
    // Read before changing sheet-open or dispatching view:open clears hover.
    var origin = next && openFromNode && effects() ? measureButton(next.button) : null;
    applySection(next);
    if (next) next.origin = origin;
    if (origin) startPortal(next, origin, false);
    else if (next && window.SiteMotion) window.SiteMotion.enter(next.panel);
    return !!origin;
  }
  function sync() {
    clearTimeout(backPending); backPending = 0;
    var hash = location.hash;
    var next = sections.find(function (section) { return section.hash === hash; });
    if (next || !hash) show(next && !next.button.hidden ? next : null, !!(next && next.visited));
    else if (!active || !Array.prototype.some.call(active.panel.querySelectorAll('[id]'), function (el) {
      return '#' + el.id === hash;
    })) show(null);
  }
  function close(event) {
    if (!active || backPending || (portal && portal.closing)) return;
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
      section.visited = true;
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
        document.querySelector('.lightbox:not([hidden]),.login-wrap:not([hidden]),dialog[open]')) return;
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
