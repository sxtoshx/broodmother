(() => {
  const root = document.documentElement;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const easeOut = 'cubic-bezier(.22,1,.36,1)';
  const easeSwap = 'cubic-bezier(.32,.72,0,1)';
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const HOLD = '#forget .ask-actions .btn.main';
  const HEART = 'M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
  let write = null;
  let tilt = null;
  let heartId = 0;

  document.addEventListener('click', (event) => {
    const button = event.target.closest(HOLD);
    if (button && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
    const field = event.target.closest('.write');
    if (field) write = { rect: field.getBoundingClientRect(), at: performance.now() };
  }, true);

  document.addEventListener('pointerdown', (event) => {
    const button = event.target.closest(HOLD);
    if (button && !button.disabled && event.isPrimary && event.button === 0) {
      button.classList.add('holding');
      const release = () => {
        button.classList.remove('holding');
        removeEventListener('pointerup', release);
        removeEventListener('pointercancel', release);
        button.removeEventListener('pointerleave', release);
        removeEventListener('contextmenu', release);
      };
      addEventListener('pointerup', release);
      addEventListener('pointercancel', release);
      button.addEventListener('pointerleave', release);
      addEventListener('contextmenu', release);
    }
    const photo = event.target.closest('.viewer .photo');
    if (photo && !(tilt && tilt.live)) {
      photo.classList.remove('settle');
      tilt = { photo, x: event.clientX, t: event.timeStamp, v: 0, live: true };
      requestAnimationFrame(decay);
    }
  });

  document.addEventListener('transitionend', (event) => {
    const button = event.target;
    if (event.pseudoElement !== '::before' || !button.matches(`${HOLD}.holding`)) return;
    button.classList.remove('holding');
    button.click();
  });

  const paintTilt = () => {
    const dragging = tilt.photo.querySelector('.shots.drag');
    tilt.photo.style.transform = dragging ? `rotate(${clamp(tilt.v * 6, -6, 6)}deg)` : '';
  };
  const decay = () => {
    if (!tilt || !tilt.live) return;
    tilt.v *= 0.86;
    paintTilt();
    requestAnimationFrame(decay);
  };
  document.addEventListener('pointermove', (event) => {
    if (tilt && tilt.live) {
      const elapsed = Math.max(1, event.timeStamp - tilt.t);
      tilt.v = tilt.v * 0.5 + ((event.clientX - tilt.x) / elapsed) * 0.5;
      tilt.x = event.clientX;
      tilt.t = event.timeStamp;
      paintTilt();
    }
    if (!finePointer) return;
    const magnet = document.querySelector('.gate>.actions>.btn.main');
    if (!magnet) return;
    const box = magnet.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const near = Math.abs(dx) < box.width * 0.8 && Math.abs(dy) < box.height * 1.6;
    magnet.classList.toggle('pull', near);
    magnet.style.transform = near ? `translate(${clamp(dx * 0.16, -10, 10)}px, ${clamp(dy * 0.3, -8, 8)}px)` : '';
  });
  const endTilt = () => {
    if (!tilt) return;
    tilt.live = false;
    tilt.photo.classList.add('settle');
    tilt.photo.style.transform = '';
    tilt = null;
  };
  addEventListener('pointerup', endTilt);
  addEventListener('pointercancel', endTilt);

  const growSay = (dialog) => {
    const card = dialog.querySelector('.card');
    if (!card || !write || performance.now() - write.at > 800) return;
    const from = write.rect;
    write = null;
    const to = card.getBoundingClientRect();
    dialog.dataset.grow = '';
    const move = card.animate([
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
      { transform: 'none' },
    ], { duration: 320, easing: easeSwap });
    [...card.children].forEach((part) => part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: 120, easing: easeOut, fill: 'backwards' }));
    move.finished.then(() => delete dialog.dataset.grow, () => delete dialog.dataset.grow);
  };

  const popover = typeof HTMLElement.prototype.showPopover === 'function';
  const pourHeart = (burst) => {
    if (!popover) return;
    const box = burst.getBoundingClientRect();
    const id = `kal-heart-${heartId += 1}`;
    const layer = document.createElement('div');
    layer.className = 'kal-heart';
    layer.setAttribute('popover', 'manual');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = `${box.left + box.width / 2 - 56}px`;
    layer.style.top = `${box.top + box.height / 2 - 56}px`;
    layer.innerHTML = `<svg viewBox="0 0 24 24"><defs><clipPath id="${id}"><path d="${HEART}"/></clipPath></defs><path class="shell" d="${HEART}"/><g clip-path="url(#${id})"><g class="liquid"><path class="wave" d="M-12 3q3-2 6 0t6 0 6 0 6 0 6 0 6 0 6 0 6 0V28H-12Z"/></g></g></svg>`;
    document.body.append(layer);
    layer.showPopover();
    const svg = layer.querySelector('svg');
    layer.querySelector('.liquid').animate([{ transform: 'translateY(22px)' }, { transform: 'translateY(2px)' }], { duration: 560, easing: easeOut, fill: 'forwards' });
    layer.querySelector('.wave').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(12px)' }], { duration: 420, iterations: 3, easing: 'linear' });
    svg.animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.12)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 520, easing: easeOut });
    layer.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }], { duration: 1150, easing: 'linear', fill: 'forwards' }).finished.then(() => layer.remove());
  };

  const originPicker = (picker) => {
    const add = picker.parentElement && picker.parentElement.querySelector('.rchip.add');
    if (add) picker.style.setProperty('--ox', `${add.offsetLeft + add.offsetWidth / 2 - picker.offsetLeft}px`);
  };

  const seen = (node, selector, run) => {
    if (node.nodeType !== 1) return;
    if (node.matches(selector)) run(node);
    node.querySelectorAll(selector).forEach(run);
  };
  new MutationObserver((records) => {
    records.forEach((record) => {
      if (record.type === 'attributes') {
        if (record.target.id === 'say' && record.target.open) growSay(record.target);
        return;
      }
      record.addedNodes.forEach((node) => {
        seen(node, '.picker', originPicker);
        seen(node, '.burst', pourHeart);
      });
    });
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });

  root.classList.toggle('liquid-heart', popover);
})();
