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
  var home = [].slice.call(document.querySelectorAll('.hero,#menu,footer'));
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
    run.button.classList.remove('is-unfolding');
    run.panel.inert = run.wasInert;
    root.classList.remove('bm-portal-stage');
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
    if (finish && run.closing) applySection(null);
  }

  function measureButton(button) {
    var icon = button.querySelector('.sigil') || button;
    return {
      rect: icon.getBoundingClientRect(),
      width: innerWidth, height: innerHeight,
      controls: Array.from(document.querySelectorAll('.odin,.bm-player,.home-controls'), function (node) {
        return {node:node, top:node.getBoundingClientRect().top};
      })
    };
  }

  function prepareBackdrop(origin) {
    if (!origin || !web()) return;
    root.classList.add('bm-portal-stage');
  }

  function playPortal(run, closing) {
    run.closing = closing;
    run.panel.inert = closing || run.wasInert;
    run.animations.forEach(function (anim) {
      anim.playbackRate = closing ? -1.52 : 1;
      if (anim.playState !== 'running') anim.play();
    });
  }
  function startPortal(section, origin, closing) {
    var panel = section.panel;
    var fixed = web();
    var run = portal = {
      button: section.button, panel: panel, wasInert: panel.inert, inert: [],
      width: innerWidth, height: innerHeight,
      external: section.external, animations: [],
      duration: section.external ? 750 : (innerWidth < 720 ? 1040 : 1130)
    };
    if (fixed) {
      home.forEach(function (node) { run.inert.push([node, node.inert]); node.inert = true; });
      prepareBackdrop(origin);
      panel.classList.add('bm-portal-panel');
      run.button.classList.add('is-unfolding');
    }
    if (fixed && origin.rect.width && origin.rect.height && window.menuSilk) {
      run.removeSilk = window.menuSilk(run, origin, bar);
    } else {
      [panel, bar].forEach(function (node) {
        run.animations.push(node.animate([{opacity:0}, {opacity:1}], {duration:run.duration, fill:'both'}));
      });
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
    if (event.viewTransition && root.matches('.menu-link-departure,.game-crossing')) {
      event.viewTransition.ready.catch(function () {});
      event.viewTransition.skipTransition();
    }
  });
  function openMenuLink(event) {
    if (document.readyState!=='complete') return;
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey ||
        event.altKey || !web() || !effects() || portal || active) return;
    event.preventDefault();
    event.bmSectionMotion = true;
    linkPortal(event.currentTarget, false);
  }
  food.addEventListener('click', openMenuLink);
  donate.addEventListener('click', openMenuLink);
  document.querySelector('#gamesView .games').addEventListener('click', function (event) {
    var card = event.target.closest('[data-gate]');
    if (!card || event.defaultPrevented || event.button || !web() || !effects() || !window.menuSilk?.crossGame) return;
    if (card.href && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    if (portal?.closing || backPending || root.classList.contains('game-crossing')) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    stopPortal(false);
    event.bmSectionMotion = true;
    if (card.href) {
      event.preventDefault();
      window.menuSilk.crossGame(card);
    } else if (card.id === 'roshan' && !card.classList.contains('alive')) {
      window.menuSilk.cooldown(card);
    } else {
      event.bmGate = function (launch) { window.menuSilk.crossGame(card, launch); };
    }
  }, true);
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
    dispatchEvent(new CustomEvent('bm:scene',{detail:active?.panel || null}));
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
    if (root.classList.contains('game-crossing')) return;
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
  if (web() && effects()) {
    let wheelAt = 0, distance = 0, swipe;
    function boundary(event, direction) {
      if (!effects() || portal || backPending || root.matches('.silk-held,.menu-link-departure,.game-crossing') ||
          document.body.classList.contains('gta') ||
          document.querySelector('dialog[open],.lightbox:not([hidden]),.login-wrap:not([hidden])') ||
          event.target.closest('input,select,textarea,video,[contenteditable],.cookie,.bm-player,.bt-player,.home-controls,.bt-sidebar,.hero-switch,.bt-menu')) return false;
      if (!active) return direction > 0;
      const scroller = active.id==='broodtifyView' ? document.getElementById('btMain') : active.panel;
      if (!scroller.contains(event.target) && event.target!==scroller) return false;
      for (let node=event.target; node && node!==scroller; node=node.parentElement) {
        if (node.scrollHeight>node.clientHeight+1 && /scroll|auto/.test(getComputedStyle(node).overflowY)) return false;
      }
      return direction>0 ? scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-1 : scroller.scrollTop<=1;
    }
    function step(direction) {
      const available = sections.filter(item=>!item.button.hidden);
      const index = available.indexOf(active)+direction;
      if (index===-1 && active) close();
      else if (available[index]) available[index].button.click();
    }
    addEventListener('wheel',event=>{
      if (event.ctrlKey || event.metaKey || event.defaultPrevented || Math.abs(event.deltaX)>=Math.abs(event.deltaY)) return;
      const now=performance.now(), fresh=now-wheelAt>180;
      wheelAt=now;
      const delta=event.deltaY*(event.deltaMode===1?18:event.deltaMode===2?innerHeight:1);
      if (fresh) distance=0;
      if (!boundary(event,Math.sign(delta))) { distance=null; return; }
      if (distance===null) return;
      distance+=delta;
      if (Math.abs(distance)>=70) {
        step(Math.sign(distance));
        distance=null;
      }
    },{capture:true,passive:true});
    addEventListener('touchstart',event=>{
      swipe=null;
      if (event.touches.length!==1) return;
      const {clientX:x,clientY:y}=event.touches[0];
      swipe={x,y,active,down:boundary(event,1),up:boundary(event,-1)};
    },{passive:true});
    addEventListener('touchcancel',()=>{swipe=null});
    addEventListener('bm:silk',e=>{if(e.detail.grab)swipe=null});
    addEventListener('touchend',event=>{
      const start=swipe;
      swipe=null;
      if (!start || start.active!==active || event.touches.length || portal || visualViewport?.scale>1) return;
      const {clientX,clientY}=event.changedTouches[0], dy=start.y-clientY;
      if (Math.abs(dy)<72 || Math.abs(dy)<Math.abs(start.x-clientX)*1.6) return;
      if ((dy>0 ? start.down : start.up) && boundary(event,Math.sign(dy))) step(Math.sign(dy));
    },{passive:true});
  }
  sync();
})();
