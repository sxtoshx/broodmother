(function () {
  'use strict';
  var cue = document.querySelector('.subscribe-cue');
  var chime = new Audio('sfx/subscribe-chime.wav');
  chime.volume = .35;
  var timer, pendingSound = false;

  function available() {
    return !document.hidden && !document.documentElement.matches('.serious,.fx-muted,.section-open');
  }
  function playSound() {
    if (!pendingSound || cue.hidden || !available()) return;
    pendingSound = false;
    chime.play().catch(function (error) {
      if (error.name === 'NotAllowedError' && !cue.hidden) pendingSound = true;
    });
  }
  function finish() {
    clearTimeout(timer);
    pendingSound = false;
    cue.hidden = true;
    chime.pause();
    chime.currentTime = 0;
  }
  function show() {
    if (!available() || location.hash) return;
    cue.hidden = false;
    pendingSound = true;
    playSound();
    timer = setTimeout(finish, 2500);
  }
  function onArrival() {
    finish();
    if (document.hidden) {
      document.addEventListener('visibilitychange', onArrival, {once:true});
    } else {
      timer = setTimeout(show, 450);
    }
  }
  addEventListener('pageshow', onArrival);
  addEventListener('pagehide', finish);
  addEventListener('view:open', finish);
  document.addEventListener('visibilitychange', function () { if (document.hidden) finish(); });
  document.addEventListener('pointerup', playSound);
  document.addEventListener('keydown', playSound);
})();
