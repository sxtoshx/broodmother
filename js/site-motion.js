/* Анимации только неигровых разделов главной. */
(function () {
  'use strict';
  var root = document.documentElement, running = new Map();
  var gentle = matchMedia('(prefers-reduced-motion: reduce)');
  // Give the separate image and label one shared centre of enlargement.
  // The actual button stays fixed, so its hover boundary never jumps.
  var menuButtons = [].slice.call(document.querySelectorAll('#menu .menu-btn'));
  function alignMenuSurfaces() {
    menuButtons.forEach(function (button) {
      [].slice.call(button.children).forEach(function (child) {
        child.style.transformOrigin = (button.clientWidth / 2 - child.offsetLeft) + 'px ' +
          (button.clientHeight / 2 - child.offsetTop) + 'px';
      });
    });
  }
  if (window.ResizeObserver) {
    var menuObserver = new ResizeObserver(alignMenuSurfaces);
    menuButtons.forEach(function (button) { menuObserver.observe(button); });
  }
  addEventListener('bm:web', alignMenuSurfaces);
  alignMenuSurfaces();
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
