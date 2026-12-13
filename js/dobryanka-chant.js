(function () {
  'use strict';
  var button = document.getElementById('dobryankaBtn');
  if (!button || document.documentElement.classList.contains('serious')) return;

  var clip = null;
  var playing = false;
  function setPlaying(value) {
    playing = value;
    button.setAttribute('aria-pressed', String(value));
  }

  button.addEventListener('click', function () {
    if (!clip) {
      // Share the actual chant used in EGO Arena rather than distributing a second file.
      clip = new Audio('ego/crowd.mp3?v=2026121306');
      clip.volume = .76;
      clip.addEventListener('ended', function () { setPlaying(false); });
      clip.addEventListener('error', function () { setPlaying(false); });
    }
    if (playing) {
      clip.pause();
      clip.currentTime = 0;
      setPlaying(false);
      return;
    }
    setPlaying(true);
    clip.currentTime = 0;
    clip.play().catch(function () {
      // An aborted play promise from a rapid stop/restart must not reset newer playback.
      if (clip.paused) setPlaying(false);
    });
  });
  button.hidden = false;
})();
