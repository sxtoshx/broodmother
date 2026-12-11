/* Общие переходы без зависимостей. Настройки FX и 1С действуют на всех страницах. */
(function () {
  'use strict';
  var root = document.documentElement;
  var byNode = new WeakMap(), running = new Set();

  function enabled() { return !root.matches('.fx-muted,.serious'); }
  function stop(node) {
    var animation = node && byNode.get(node);
    if (animation) animation.cancel();
  }
  function enter(node, options) {
    stop(node);
    if (!node || !enabled() || !node.animate) return;
    var o = options || {};
    var animation = node.animate([
      { opacity: o.opacity == null ? .68 : o.opacity,
        transform: 'translate(' + (o.x || 0) + 'px,' + (o.y == null ? 6 : o.y) + 'px) scale(' + (o.scale || 1) + ')' },
      { opacity: 1, transform: 'translate(0,0) scale(1)' }
    ], { duration: o.duration || 175, easing: 'cubic-bezier(.23,1,.32,1)' });
    running.add(animation);
    byNode.set(node, animation);
    function done() {
      running.delete(animation);
      if (byNode.get(node) === animation) byNode.delete(node);
    }
    animation.onfinish = animation.oncancel = done;
    return animation;
  }
  function clearMuted() {
    if (!enabled()) running.forEach(function (animation) { animation.cancel(); });
  }
  function sync() {
    try {
      // The main page now owns its effects through СДВГ; other pages keep FX preferences.
      root.classList.toggle('fx-muted', root.dataset.fxControl !== 'adhd' && localStorage.getItem('bmFxMuted') === '1');
      root.classList.toggle('serious', localStorage.getItem('bmSerious') === '1');
    } catch (e) {}
    clearMuted();
  }
  window.BroodMotion = { enter: enter, stop: stop, enabled: enabled };
  sync();
  ['pageswap', 'pagereveal'].forEach(function (event) {
    addEventListener(event, function (e) {
      if (!enabled() && e.viewTransition) e.viewTransition.skipTransition();
    });
  });
  addEventListener('pageshow', sync);
  addEventListener('bm:fx-change', clearMuted);
  addEventListener('storage', function (e) {
    if (!e.key || e.key === 'bmFxMuted' || e.key === 'bmSerious') sync();
  });
})();
