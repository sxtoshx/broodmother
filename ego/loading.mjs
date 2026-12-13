const screen = document.getElementById('arena-loading');
const arena = document.getElementById('arena');
const progress = document.getElementById('arena-loading-progress');
const percent = document.getElementById('arena-loading-percent');
const label = document.getElementById('arena-loading-label');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const started = performance.now();

const INTRO_MS = 6000;
const MAX_SPLASH_MS = 9500;
let engineSettled = false;
let frame = 0;
let escapeTimer;
let closing = false;

function showProgress(value) {
  if (progress.value === value) return;
  progress.value = value;
  percent.textContent = `${value}%`;
}

function revealMenu() {
  if (closing) return;
  closing = true;
  cancelAnimationFrame(frame);
  clearTimeout(escapeTimer);
  const wasFocused = screen.contains(document.activeElement);
  screen.classList.add('is-leaving');
  screen.inert = true;
  arena.inert = false;
  document.dispatchEvent(new Event('ego:lobby-visible'));
  if (!engineSettled) document.getElementById('intro').textContent = 'Загружаем модели арены и физику мяча…';
  if (wasFocused) {
    const start = document.getElementById('start');
    const play = arena.querySelector('[data-open=mode]:not(:disabled)');
    const next = play || (start.disabled ? arena.querySelector('.ops-return, .brand') : start);
    next.focus({preventScroll: true});
  }
  if (reducedMotion.matches) screen.hidden = true;
  else setTimeout(() => { screen.hidden = true; }, 240);
}

function tick(now) {
  const ratio = Math.max(0, Math.min(1, (now - started) / INTRO_MS));
  if (ratio === 1 && engineSettled) {
    showProgress(100);
    // Keep 100% visible briefly before fading into the game menu.
    setTimeout(revealMenu, 180);
    return;
  }
  showProgress(Math.floor(96 * (1 - (1 - ratio) ** 1.45)));
  if (ratio === 1) label.textContent = 'ЗАПУСК ИГРЫ…';
  frame = requestAnimationFrame(tick);
}

frame = requestAnimationFrame(tick);
// If real loading is slow, hand off to the existing game menu rather than
// trapping the player behind a fake progress bar.
escapeTimer = setTimeout(revealMenu, MAX_SPLASH_MS);

import('./game.mjs?v=2026121309').catch(error => {
  console.error(error);
  for (const control of arena.querySelectorAll('.ops-nav button')) control.disabled = true;
  document.getElementById('ops-engine').textContent = 'ДВИЖОК НЕ ЗАПУСТИЛСЯ. ОБНОВИ СТРАНИЦУ.';
  document.getElementById('intro').textContent =
    'Не удалось запустить игру. Обнови страницу или вернись к списку игр.';
}).finally(() => { engineSettled = true; });
