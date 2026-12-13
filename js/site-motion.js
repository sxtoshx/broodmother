/* Анимации только неигровых разделов главной. */
(function () {
  'use strict';
  var root = document.documentElement, running = new Map();
  var gentle = matchMedia('(prefers-reduced-motion: reduce)');
  var menu = document.getElementById('menu');
  var hoverMenu = matchMedia('(any-hover:hover) and (any-pointer:fine)');
  var spotlight = null;
  function clearSpotlight() {
    if (spotlight) spotlight.classList.remove('is-spotlit');
    spotlight = null;
  }
  function focusButton(event) {
    var button = event.currentTarget;
    if (!hoverMenu.matches || event.pointerType === 'touch' || !enabled() || root.matches('.section-open')) return;
    if (event.type === 'focus' && !button.matches(':focus-visible')) return;
    clearSpotlight();
    // Use layout coordinates even when reversing a partially completed zoom.
    var parent = button.offsetParent.getBoundingClientRect();
    var x = parent.left + button.offsetLeft;
    var y = parent.top + button.offsetTop;
    var width = button.offsetWidth, height = button.offsetHeight;
    var scale = Math.max(1, Math.min(1.6, (innerWidth - 24) / width, (innerHeight - 24) / height));
    function shift(start, size, limit, lift) {
      var extra = size * (scale - 1) / 2;
      return Math.max(12 + extra - start, Math.min(lift, limit - 12 - start - size - extra));
    }
    button.style.setProperty('--focus-scale', scale);
    button.style.setProperty('--focus-x', shift(x, width, innerWidth, 0) + 'px');
    button.style.setProperty('--focus-y', shift(y, height, innerHeight, -12) + 'px');
    spotlight = button;
    button.classList.add('is-spotlit');
  }
  menu.querySelectorAll('.menu-btn').forEach(function (button) {
    button.addEventListener('pointerenter', focusButton);
    button.addEventListener('focus', focusButton);
    button.addEventListener('blur', function () {
      if (spotlight === button) clearSpotlight();
    });
    button.addEventListener('pointerleave', function () {
      if (spotlight === button && !button.matches(':focus-visible')) clearSpotlight();
    });
  });
  // A stationary pointer can still be over a card when Tab moves outside the menu.
  document.addEventListener('focusin', function (event) {
    if (!menu.contains(event.target) && event.target.matches(':focus-visible')) clearSpotlight();
  });
  addEventListener('blur', clearSpotlight);
  addEventListener('resize', clearSpotlight);
  addEventListener('view:open', clearSpotlight);
  addEventListener('pagehide', clearSpotlight);
  function enabled() { return !root.matches('.fx-muted,.serious'); }
  function cancel(node) {
    var animation = running.get(node);
    if (animation) animation.cancel();
  }
  function play(node, frames, options) {
    cancel(node);
    if (!node || !node.animate || !enabled()) return Promise.resolve();
    var animation = node.animate(frames, Object.assign({
      duration: 260, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards'
    }, options));
    running.set(node, animation);
    return animation.finished.catch(function () {}).then(function () {
      if (running.get(node) === animation) running.delete(node);
    });
  }
  function enter(node, delay) {
    return play(node, [
      { opacity: gentle.matches ? .7 : .35, transform: gentle.matches ? 'none' : 'translateY(10px)' },
      { opacity: 1, transform: 'none' }
    ], { delay: delay || 0, duration: gentle.matches ? 140 : 280 });
  }
  function exit(node, destination) {
    var style = getComputedStyle(node);
    return play(node, [
      { opacity: style.opacity, transform: style.transform },
      { opacity: 0, transform: gentle.matches ? 'none' : destination || 'translateY(6px) scale(.99)' }
    ], { duration: gentle.matches ? 100 : 150, fill: 'forwards' }).then(function () {
      // Убираем заполнение только после того, как вызывающий код скроет окно.
      node.getAnimations().filter(function (a) { return a.playState === 'finished'; }).forEach(function (a) { a.cancel(); });
    });
  }
  function group(container, selector) {
    if (!container || !container.getClientRects().length) return;
    [].slice.call(container.querySelectorAll(selector)).slice(0,12).forEach(function (node, i) {
      if (node.getBoundingClientRect().top < innerHeight) enter(node, gentle.matches ? 0 : Math.min(i * 35,175));
    });
  }
  function stopAll() { running.forEach(function (a) { a.cancel(); }); running.clear(); }
  addEventListener('bm:fx-change',function () { if (!enabled()) stopAll(); });
  document.addEventListener('visibilitychange',function () { if (document.hidden) stopAll(); });
  gentle.addEventListener('change',stopAll);
  document.addEventListener('toggle',function (event) {
    var detail=event.target;
    if (!detail.open || !detail.matches('details') || !detail.closest('#heroesView,#voteView')) return;
    [].slice.call(detail.children).filter(function (node) { return node.tagName !== 'SUMMARY'; })
      .forEach(function (node) { enter(node); });
  },true);
  window.SiteMotion = { enter:enter, exit:exit, group:group, cancel:cancel, enabled:enabled, gentle:gentle };
})();
