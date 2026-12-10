/* На отдельных страницах читаем настройки декора главной, не меняя оформление игры. */
(function () {
  'use strict';
  function sync() {
    try {
      document.documentElement.classList.toggle('fx-muted', localStorage.getItem('bmFxMuted') === '1');
      document.documentElement.classList.toggle('serious', localStorage.getItem('bmSerious') === '1');
    } catch (e) {}
  }
  sync();
  addEventListener('pageshow', sync);
  addEventListener('storage', function (e) {
    if (!e.key || e.key === 'bmFxMuted' || e.key === 'bmSerious') sync();
  });
})();
