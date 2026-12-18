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

  const ZOOM = '.viewer .photo, .story-stage, .grid .tile';
  const touches = new Map();
  const swallowed = new Set();
  let pinch = null;
  let pinchEnd = 0;
  let replaying = false;
  const middleOf = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const spanOf = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
  const pictureAt = (area, point) => {
    const pictures = [...area.querySelectorAll('img')].filter((img) => img.complete && img.naturalWidth);
    return pictures.find((img) => {
      const box = img.getBoundingClientRect();
      return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
    }) || pictures[pictures.length - 1];
  };
  const startPinch = (area, first, second) => {
    const point = middleOf(first, second);
    const picture = pictureAt(area, point);
    if (!picture) return null;
    endTilt();
    const frame = (area.matches('.story-stage') ? picture : area).getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'kal-zoom';
    layer.setAttribute('popover', 'manual');
    layer.setAttribute('aria-hidden', 'true');
    const box = document.createElement('div');
    box.className = 'kal-zoom-box';
    Object.assign(box.style, {
      left: `${frame.left}px`, top: `${frame.top}px`, width: `${frame.width}px`, height: `${frame.height}px`,
      borderRadius: getComputedStyle(area).borderRadius, transformOrigin: `${point.x - frame.left}px ${point.y - frame.top}px`,
    });
    const copy = document.createElement('img');
    copy.src = picture.currentSrc || picture.src;
    copy.alt = '';
    copy.style.objectFit = getComputedStyle(picture).objectFit;
    box.append(copy);
    layer.append(box);
    document.body.append(layer);
    layer.showPopover();
    picture.style.visibility = 'hidden';
    return { picture, layer, box, span: spanOf(first, second), point, dim: 0 };
  };
  const movePinch = () => {
    const [first, second] = [...touches.values()];
    if (!pinch || !second) return;
    const point = middleOf(first, second), scale = clamp(spanOf(first, second) / pinch.span, 1, 4);
    pinch.dim = Math.min(0.7, (scale - 1) * 0.7);
    pinch.box.style.transform = `translate(${point.x - pinch.point.x}px, ${point.y - pinch.point.y}px) scale(${scale})`;
    pinch.layer.style.backgroundColor = `rgba(15,14,15,${pinch.dim})`;
  };
  const endPinch = () => {
    const { picture, layer, box, dim, firstId, firstTarget } = pinch;
    pinch = null;
    pinchEnd = performance.now();
    const from = box.style.transform || 'none';
    box.style.transform = '';
    layer.style.backgroundColor = '';
    box.animate([{ transform: from }, { transform: 'none' }], { duration: 300, easing: easeOut });
    layer.animate([{ backgroundColor: `rgba(15,14,15,${dim})` }, { backgroundColor: 'rgba(15,14,15,0)' }], { duration: 300, easing: easeOut }).finished.then(() => {
      picture.style.visibility = '';
      layer.remove();
    });
    if (!firstTarget.isConnected) return;
    replaying = true;
    firstTarget.dispatchEvent(new PointerEvent('pointercancel', { pointerId: firstId, bubbles: true }));
    replaying = false;
  };
  if (popover) {
    document.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse') return;
      const area = event.target.closest(ZOOM);
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY, area, target: event.target });
      if (pinch || !area || touches.size !== 2) return;
      const [firstId, first] = [...touches.entries()].find(([id]) => id !== event.pointerId);
      if (first.area !== area) return;
      pinch = startPinch(area, first, touches.get(event.pointerId));
      if (!pinch) return;
      Object.assign(pinch, { firstId, firstTarget: first.target });
      swallowed.add(firstId);
      swallowed.add(event.pointerId);
      event.stopPropagation();
      event.preventDefault();
    }, true);
    document.addEventListener('pointermove', (event) => {
      const touch = touches.get(event.pointerId);
      if (touch) Object.assign(touch, { x: event.clientX, y: event.clientY });
      if (!swallowed.has(event.pointerId)) return;
      event.stopPropagation();
      movePinch();
    }, true);
    const lift = (event) => {
      if (replaying) return;
      touches.delete(event.pointerId);
      if (!swallowed.has(event.pointerId)) return;
      swallowed.delete(event.pointerId);
      event.stopPropagation();
      if (pinch) endPinch();
    };
    document.addEventListener('pointerup', lift, true);
    document.addEventListener('pointercancel', lift, true);
    document.addEventListener('click', (event) => {
      if (performance.now() - pinchEnd > 450) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    document.addEventListener('gesturestart', (event) => {
      if (event.target.closest && event.target.closest(ZOOM)) event.preventDefault();
    });
  }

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
