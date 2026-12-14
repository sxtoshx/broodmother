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
  function effects() {
    return !root.matches('.fx-muted,.serious') && typeof bar.animate === 'function';
  }
  function stopPortal(finish) {
    if (!portal) return;
    var run = portal;
    portal = null;
    if (run.removeSilk) run.removeSilk();
    run.animations.forEach(function (anim) { anim.cancel(); });
    run.panel.classList.remove('bm-portal-panel');
    run.panel.style.removeProperty('--bm-section-bg');
    run.button.classList.remove('is-unfolding');
    run.panel.inert = run.wasInert;
    root.classList.remove('bm-portal-stage', 'bm-portal-zoom');
    run.inert.forEach(function (entry) { entry[0].inert = entry[1]; });
    if (run.external && finish && !run.closing) {
      leaveMenu(run);
      return;
    }
    if (run.external) {
      run.panel.remove();
      root.classList.remove('menu-link-departure');
      placeBar();
    }
    if (finish && run.closing) {
      applySection(null);
      if (run.zoom && web()) {
        // Hand the enlarged button back to CSS before releasing its hover.
        // A pointer still over it keeps the normal spotlight active.
        run.button.classList.add('is-landing');
        run.button.getBoundingClientRect();
        requestAnimationFrame(function () { run.button.classList.remove('is-landing'); });
      }
      if (run.removeSilk && web() && effects()) {
        run.button.animate([
          { scale:1, rotate:'0deg', filter:'brightness(1)' },
          { scale:1.095, rotate:'-2.5deg', filter:'brightness(1.7)', offset:.22 },
          { scale:.97, rotate:'1.2deg', filter:'brightness(1.08)', offset:.58 },
          { scale:1, rotate:'0deg', filter:'brightness(1)' }
        ], {duration:400, easing:'ease-out', id:'silk-landing'});
      }
    }
  }

  function measureButton(button) {
    button.getAnimations().forEach(function (anim) {
      if (anim.id === 'silk-landing') anim.cancel();
    });
    var rect = button.getBoundingClientRect();
    var style = getComputedStyle(button);
    return {
      rect: rect, transform: style.transform, radius: style.borderTopLeftRadius,
      shadow: style.boxShadow, border: style.borderTopColor,
      zoom: button.classList.contains('is-spotlit'),
      width: innerWidth, height: innerHeight
    };
  }

  function prepareBackdrop(origin) {
    // Keep the spotlight through synchronous layout reads in view:open handlers.
    if (!origin || !web()) return;
    root.classList.add('bm-portal-stage');
    root.classList.toggle('bm-portal-zoom', origin.zoom);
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
    var color = getComputedStyle(button).getPropertyValue('--silk-color').trim() || '#bd72ff';
    var chaos = document.body.classList.contains('adhd');
    // Both layers follow the same rectangles, including the initial press.
    var steps = [
      { offset:0, bounds:rect, easing:'ease-out' },
      { offset:.09, bounds:{ left:rect.x + rect.width * .05, top:rect.y + rect.height * .05,
          width:rect.width * .9, height:rect.height * .9 }, easing:'cubic-bezier(.26,.04,.16,1)' },
      { offset:.46, bounds:{left:w * .18, top:h * .23, width:w * .64, height:h * .54},
        easing:'cubic-bezier(.45,0,.15,1)' },
      { offset:.84, bounds:{left:-5,top:-5,width:w + 10,height:h + 10}, easing:silk },
      { offset:1, bounds:{left:0,top:0,width:w,height:h} }
    ];
    track(run, button, steps.map(function (step) {
      var b = step.bounds;
      var x = dx + b.left + (b.width - w) / 2;
      var y = dy + b.top + (b.height - h) / 2;
      return {
        offset:step.offset, easing:step.easing || 'linear',
        transform:step.offset === 0 && origin.zoom ? origin.transform :
          'translate(' + x + 'px,' + y + 'px) scale(' + sx * b.width / w + ',' + sy * b.height / h + ')',
        borderRadius:step.offset < .2 ? origin.radius : step.offset === .46 ? '7px' : '0px',
        borderColor:step.offset === 0 ? origin.border : color
      };
    }));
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
      track(run, child, [{ opacity: 1 }, { opacity: 1, offset:.07 }, { opacity: 0, offset: .18 }, { opacity: 0 }]);
    });
    track(run, run.panel, steps.map(function (step) {
      var b = step.bounds;
      var inset = [b.top, w - b.left - b.width, h - b.top - b.height, b.left].join('px ');
      var corner = step.offset < .2 ? radius : step.offset === .46 ? 24 : 0;
      return {offset:step.offset, easing:step.easing || 'linear',
        clipPath:'inset(' + inset + 'px round ' + corner + 'px)'};
    }));
    fade(run, run.panel, .16, .55, 1);
    if (chaos) {
      track(run, run.panel, [
        { transform:'none' }, { transform:'none', offset:.18 },
        { transform:'translateX(-3px) skewX(2deg) scale(1.04)', offset:.3 },
        { transform:'translateX(4px) skewX(-1deg) scale(1.025)', offset:.36 },
        { transform:'translateX(-2px) scale(1.012)', offset:.42 },
        { transform:'none', offset:.53 }, { transform:'none' }
      ]);
    }
    if (window.menuSilk) run.removeSilk = window.menuSilk(run, color, chaos);
    [].forEach.call(run.panel.children, function (child) {
      if (!child.hidden && child.getClientRects().length) fade(run, child, .72, .98, getComputedStyle(child).opacity);
    });
    if (!run.external) fade(run, bar, .78, 1, 1);
  }

  function playPortal(run, closing) {
    run.closing = closing;
    if (run.drawCaption) run.drawCaption();
    run.panel.inert = closing || run.wasInert;
    run.animations.forEach(function (anim) {
      anim.playbackRate = closing ? -1.36 : 1;
      if (anim.playState !== 'running') anim.play();
    });
  }
  function startPortal(section, origin, closing) {
    var panel = section.panel;
    var fixed = web();
    var run = portal = {
      button: section.button, panel: panel, wasInert: panel.inert, inert: [],
      width: innerWidth, height: innerHeight,
      external: section.external, animations: [], zoom: fixed && origin.zoom,
      duration: fixed ? 1200 : 480
    };
    if (fixed) {
      home.forEach(function (node) { run.inert.push([node, node.inert]); node.inert = true; });
      prepareBackdrop(origin);
      if (backdrop && !run.external) panel.style.setProperty('--bm-section-bg', getComputedStyle(backdrop).backgroundImage);
      panel.classList.add('bm-portal-panel');
      run.button.classList.add('is-unfolding');
      if (run.zoom) {
        document.querySelectorAll('.bm-player,.home-controls,.odin').forEach(function (control) {
          fade(run, control, .72, .98, 1);
        });
      }
    }
    if (fixed && origin.rect.width && origin.rect.height) {
      unfold(run, origin);
    } else {
      var accent = getComputedStyle(run.button).getPropertyValue('--silk-color').trim();
      if (window.menuSilk) run.removeSilk = window.menuSilk(run, accent, false, true);
      if (run.zoom) track(run, run.button, [{ transform: origin.transform }, { transform: origin.transform }]);
      fade(run, panel, .32, .62, 1);
      fade(run, bar, .32, .62, 1);
    }
    if (closing) run.animations.forEach(function (anim) { anim.currentTime = run.duration; });
    playPortal(run, closing);
    run.animations[0].onfinish = function () {
      if (portal === run && this.playState === 'finished') stopPortal(true);
    };
  }
  addEventListener('bm:fx-change', function () { if (!effects()) stopPortal(true); });
  addEventListener('resize', function () {
    if (portal && (portal.width !== innerWidth || portal.height !== innerHeight)) stopPortal(true);
  });

  // Keep the final frame until navigation and remember which card to return to.
  var food = document.querySelector('#menu .menu-food');
  var donate = document.getElementById('donateBtn');
  var linkOrigins = new WeakMap();
  function linkPortal(button, closing) {
    var panel = document.createElement('div');
    panel.className = 'menu-link-transition';
    panel.setAttribute('aria-hidden', 'true');
    document.body.appendChild(panel);
    var origin = linkOrigins.get(button);
    if (!closing || !origin || origin.width !== innerWidth || origin.height !== innerHeight) {
      origin = measureButton(button);
      linkOrigins.set(button, origin);
    }
    prepareBackdrop(origin);
    root.classList.add('menu-link-departure', 'sheet-open', 'section-open');
    startPortal({button:button, panel:panel, external:true}, origin, closing);
  }
  function leaveMenu(run) {
    history.replaceState(Object.assign({}, history.state, {bmMenuReturn:run.button === donate ? 'donate' : 'food'}), '');
    location.assign(run.button.href);
  }
  addEventListener('pageswap', function (event) {
    // The full-screen cover already completed the transition to the next page.
    if (event.viewTransition && root.classList.contains('menu-link-departure')) {
      event.viewTransition.ready.catch(function () {});
      event.viewTransition.skipTransition();
    }
  });
  function openMenuLink(event) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.altKey || !web() || !effects() || portal || active) return;
    event.preventDefault();
    event.bmSectionMotion = true;
    linkPortal(event.currentTarget, false);
  }
  food.addEventListener('click', openMenuLink);
  donate.addEventListener('click', openMenuLink);
  addEventListener('pageshow', function (event) {
    if (!history.state || !(history.state.bmMenuReturn || history.state.bmFoodReturn)) return;
    var state = Object.assign({}, history.state);
    var button = state.bmMenuReturn === 'donate' ? donate : food;
    delete state.bmMenuReturn;
    delete state.bmFoodReturn;
    history.replaceState(state, '');
    var navigation = performance.getEntriesByType('navigation')[0];
    var returning = event.persisted || (navigation && navigation.type === 'back_forward');
    var cover = document.querySelector('.menu-link-transition');
    if (cover) cover.remove();
    root.classList.remove('menu-link-departure');
    placeBar();
    if (returning && web() && effects() && !active) {
      root.classList.remove('web-in');
      linkPortal(button, true);
    }
  });

  function placeBar() {
    root.classList.toggle('bt-open', !!active && active.id === 'broodtifyView');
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
    if (!next && active && active.id !== 'broodtifyView' && effects()) {
      var source = active.origin;
      if (!source || source.width !== innerWidth || source.height !== innerHeight) {
        source = measureButton(active.button);
      }
      startPortal(active, source, true);
      return true;
    }
    // Read before changing sheet-open or dispatching view:open clears hover.
    var origin = next && next.id !== 'broodtifyView' && openFromNode && effects() ? measureButton(next.button) : null;
    prepareBackdrop(origin);
    applySection(next);
    if (next) next.origin = origin;
    if (origin) startPortal(next, origin, false);
    else if (next && window.SiteMotion) window.SiteMotion.enter(next.panel);
    return !!origin;
  }
  function sync() {
    clearTimeout(backPending); backPending = 0;
    var hash = location.hash;
    if (hash === '#music') {
      hash = '#broodtify';
      history.replaceState(history.state, '', hash);
    }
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
    if (e.key === 'Escape' && portal && portal.external) {
      if (!portal.closing) playPortal(portal, true);
      return;
    }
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
