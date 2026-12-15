(function () {
  'use strict';
  const root = document.documentElement;
  if (root.classList.contains('serious')) return;
  const layer = document.createElement('canvas');
  layer.setAttribute('class', 'web-layer');
  layer.setAttribute('aria-hidden', 'true');
  document.body.prepend(layer);

  function weave() {
    const w = layer.clientWidth, h = layer.clientHeight;
    const x = w * .74, y = h * .49;
    const edges = [];
    for (let i = 0; i < 6; i++) {
      const t = i / 6;
      edges.push([w*t,0],[w,h*t],[w*(1-t),h],[0,h*(1-t)]);
    }
    window.bmWeb = {x,y,paths:edges.map(([x,y]) => ({x,y}))};
    layer.dispatchEvent(new Event('weave'));
  }

  function visibility() {
    root.classList.toggle('home-visible', !document.hidden);
  }
  visibility();
  document.addEventListener('visibilitychange', visibility);
  const menu = document.getElementById('menu');
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        root.matches('.section-open') || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    if (event.target !== document.body && !menu.contains(event.target)) return;
    const buttons = [...menu.querySelectorAll('button:not([hidden]),a')];
    const index = buttons.indexOf(event.target);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    event.preventDefault();
    buttons[((index < 0 ? 0 : index) + step + buttons.length) % buttons.length].focus();
  });
  root.classList.add('web');
  root.classList.remove('web-pending');
  new ResizeObserver(weave).observe(layer);
  dispatchEvent(new Event('bm:web'));
})();
