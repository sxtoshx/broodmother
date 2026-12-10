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
  var strand = null, strandTimer = 0;
  function cutThread() {
    clearTimeout(strandTimer);
    if (strand) strand.remove();
    strand = null;
  }
  function traceThread(from, to) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'section-thread');
    svg.setAttribute('aria-hidden', 'true');
    var x = from.left + from.width / 2, y = from.top + from.height / 2;
    var tx = to.left + to.width / 2, ty = to.bottom;
    [1, -0.55].forEach(function (bend) {
      var path = document.createElementNS(ns, 'path');
      var cx = (x + tx) / 2 + bend * Math.min(64, Math.abs(y - ty) * .16);
      path.setAttribute('d', 'M' + x + ' ' + y + ' Q' + cx + ' ' + (y + ty) / 2 + ' ' + tx + ' ' + ty);
      path.setAttribute('pathLength', '1');
      svg.appendChild(path);
    });
    var pulse = svg.firstChild.cloneNode(false);
    pulse.setAttribute('class', 'head');
    svg.appendChild(pulse);
    document.body.appendChild(svg);
    strand = svg;
    strandTimer = setTimeout(cutThread, 560);
  }
  addEventListener('bm:fx-change', cutThread);

  function placeBar() {
    root.classList.toggle('section-open', !!active);
    root.classList.toggle('sheet-open', !!active && web());
    if (active && !web()) active.panel.before(bar);
    else marker.after(bar);
  }
  function focusBack() {
    back.focus({ preventScroll: true });
    if (!web()) bar.scrollIntoView({ block: 'start' });
  }
  function show(next, origin) {
    if (next === active) return;
    cutThread();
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
    if (origin && web() && !root.matches('.fx-muted,.serious')) {
      traceThread(origin, title.getBoundingClientRect());
      return true;
    }
  }
  function sync() {
    var hash = location.hash;
    var next = sections.find(function (section) { return section.hash === hash; });
    if (next || !hash) show(next && !next.button.hidden ? next : null);
    else if (!active || !Array.prototype.some.call(active.panel.querySelectorAll('[id]'), function (el) {
      return '#' + el.id === hash;
    })) show(null);
  }
  function close() {
    if (history.state && history.state.bmSection) history.back();
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      show(null);
    }
  }
  sections.forEach(function (section) {
    section.button.addEventListener('click', function (event) {
      if (section.button.hidden) return;
      if (active === section) return close();
      if (location.hash !== section.hash) {
        if (active) history.replaceState(history.state, '', section.hash);
        else history.pushState({ bmSection: true }, '', section.hash);
      }
      if (show(section, web() ? section.button.getBoundingClientRect() : null)) event.bmSectionMotion = true;
    });
  });
  back.addEventListener('click', close);
  addEventListener('hashchange', sync);
  addEventListener('bm:section-available', sync);
  addEventListener('bm:web', function () {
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
