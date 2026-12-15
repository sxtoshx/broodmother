/* Broodmother: музыка сайта.
   - громкость по умолчанию 0, музыка стартует при первом движении ползунка
   - чем громче, тем больше «ебанутости» (только на сайте, в GTA эффекты выключены; от «уменьшить движение» в системе не зависят)
   - при смене трека (если звук есть) на пару секунд всплывает название
   - API для GTA: BMusic.game({on, radio, vol}) */
(function () {
  'use strict';

  var BUILTIN_TRACKS = [
    { src: 'music/01.mp3', title: '🙏  .  .  .' },
    { src: 'music/02.mp3', title: 'БЕГИИИИ АХАХАХ +madk1d' },
    { src: 'music/03.mp3', title: 'О бруде' },
    { src: 'music/04.mp3', title: 'снайпер' },
    { src: 'music/05.mp3', title: 'темный принц - project 1(ТАЧКА РЕМИКС)' },
    { src: 'music/06.mp3', title: 'BebeGarik I\u2019M МИХАЛ ПАЛЫЧ  (мэшап)' },
    { src: 'music/07.mp3', title: 'madk1d - Крипипасты' },
    { src: 'music/08.mp3', title: 'madk1d - выводы' },
    { src: 'music/09.mp3', title: 'madk1d, тёмный принц - люблю' }
  ];

  var TRACKS = BUILTIN_TRACKS.slice();
  var S = { site: 0, last: .5, mode: 'site', radio: false, gvol: .6, started: false, idx: -1, bag: [], back: [], forward: [], errors: 0, lastV: 0 };
  var audio, ctx, gain, analyser, bins, srcNode;
  var mobileMusic = matchMedia("(hover:none) and (pointer:coarse) and (max-width:950px)");

  /* ---------- стили ---------- */
  var css = document.createElement('style');
  css.textContent = [
    '.bm-player{position:fixed;left:12px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:57;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border-radius:12px;background:rgba(0,0,0,.55);border:1px solid rgba(241,227,200,.12);color:var(--bone,#f1e3c8)}',
    'body.gta .bm-player,body.gta .bm-toast{display:none}',
    '.bm-mute.ui-btn{display:grid;place-items:center;width:40px;height:40px;padding:0;flex:none}',
    '.bm-mute svg{width:22px;height:22px;display:block}',
    '.bm-nav.ui-btn{display:grid;place-items:center;min-width:36px;width:36px;height:36px;padding:0;flex:none}',
    '.bm-nav svg{display:block;width:17px;height:17px}',
    '.bm-nav.ui-btn:disabled{cursor:default}',
    '@media(max-width:480px){.bm-player{gap:4px;padding-right:6px}.bm-player .bm-vol{width:clamp(54px,18vw,82px)}.bm-nav.ui-btn{min-width:32px;width:32px;height:34px}}',
    '.bm-vol{width:112px;height:28px;margin:0;accent-color:var(--ember2,#ff7a1a);cursor:pointer;touch-action:pan-x}',
    '.bm-toast{pointer-events:none;position:fixed;left:12px;bottom:calc(74px + env(safe-area-inset-bottom,0px));z-index:58;max-width:min(320px,calc(100vw - 24px));padding:10px 14px;border-radius:12px;background:rgba(0,0,0,.74);border:1px solid rgba(241,227,200,.12);border-left:3px solid var(--ember2,#ff7a1a);color:var(--bone,#f1e3c8);box-shadow:0 6px 24px rgba(0,0,0,.5);opacity:0;translate:-16px 0;transition:opacity .3s,translate .3s}',
    '.bm-toast[hidden]{display:none}',
    '.bm-toast.on{opacity:1;translate:0 0}',
    '.bm-toast small{display:block;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#b9a98b)}',
    '.bm-toast b{display:block;font-family:Georgia,serif;font-size:1rem;line-height:1.25;overflow-wrap:anywhere}',
    '#bmFx,#bmScan,#bmGlitch{position:fixed;inset:0;pointer-events:none;opacity:0}',
    '#bmFx{z-index:55;mix-blend-mode:color;background:linear-gradient(115deg,#ff0080,#ff8c00,#ffee00,#00ff6a,#00d4ff,#8000ff,#ff0080);background-size:300% 300%}',
    '#bmScan{z-index:55;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 1px,transparent 1px 3px)}',
    '#bmGlitch{z-index:55;left:0;right:0;top:0;bottom:auto;height:8%;backdrop-filter:invert(1) hue-rotate(90deg);-webkit-backdrop-filter:invert(1) hue-rotate(90deg)}',
    '@keyframes bmSplit{0%{text-shadow:3px 0 #f0f,-3px 0 #0ff}50%{text-shadow:-3px 0 #f0f,3px 0 #0ff}100%{text-shadow:2px 2px #ff0,-2px -2px #0ff}}',
    'html.bm-hot h1,html.bm-hot h2,html.bm-hot h3{animation:bmSplit .4s steps(2) infinite}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- громкость ---------- */
  function eff() { return S.mode === 'game' ? (S.radio ? S.gvol : 0) : (siteMuted ? 0 : S.site); }
  function shouldPlay() { return S.mode === 'site' ? S.site > 0 : S.radio; }

  function pickNext() {
    if (!S.bag.length) {
      S.bag = TRACKS.map(function (_, i) { return i; });
      for (var i = S.bag.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = S.bag[i]; S.bag[i] = S.bag[j]; S.bag[j] = t; }
      if (S.bag.length > 1 && S.bag[S.bag.length - 1] === S.idx) { S.bag.unshift(S.bag.pop()); }
    }
    return S.bag.pop();
  }

  function setup() {
    if (audio) return;
    audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.addEventListener('ended', function () {
      if (!shouldPlay()) return;
      var q = siteQueueCursor();
      if (S.mode === 'site' && q >= 0 && siteQueue.length) {
        if (siteRepeat === 'one') {audio.currentTime = 0; apply(); return;}
        if (siteRepeat === 'off' && q === siteQueue.length - 1) { S.site = 0; apply(); return; }
        for (var shift = 1; shift <= siteQueue.length; shift++) {
          if (siteRepeat === 'off' && q + shift >= siteQueue.length) break;
          var at = (q + shift) % siteQueue.length, j = trackIndex(siteQueue[at]);
          if (j >= 0) { sitePosition = at; playIndex(j); return; }
        }
        S.site = 0; apply(); return;
      }
      if (S.mode === 'site' && mobileMusic.matches && TRACKS.length > 1) playIndex((S.idx + 1) % TRACKS.length);
      else next();
    });
    ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked'].forEach(function (name) {
      audio.addEventListener(name, function () { if (mobileMusic.matches || document.documentElement.classList.contains('bt-open')) dispatchEvent(new Event('bmusic:time')); });
    });
    audio.addEventListener('error', function () {
      console.error('[music] не загрузился трек', audio.src, 'код', audio.error && audio.error.code);
      if (++S.errors > TRACKS.length) {
        if (S.errors === TRACKS.length + 1) showToast('\u26A0 Музыка не загрузилась', 'Не удалось воспроизвести треки. Попробуй обновить страницу.', 7000);
        return;
      }
      if (shouldPlay()) next(true, true);
    });
    audio.addEventListener('playing', function () { S.errors = 0; emitSiteTrack(); });
    ['pause', 'emptied', 'ended', 'error'].forEach(function (name) { audio.addEventListener(name, emitSiteTrack); });
    // Safari can keep ordinary media playback separate from the effects graph.
    if (mobileMusic.matches) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      srcNode = ctx.createMediaElementSource(audio);
      gain = ctx.createGain();
      gain.gain.value = 0;
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = .6;
      bins = new Uint8Array(analyser.frequencyBinCount);
      srcNode.connect(analyser);
      srcNode.connect(gain);
      gain.connect(ctx.destination);
    } catch (e) { ctx = gain = analyser = null; }
  }

  function playIndex(index, silent) {
    S.idx = index;
    audio.src = TRACKS[S.idx].src;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {});
    if (!silent) announce(TRACKS[S.idx].title);
    ui();
    emitSiteTrack();
  }
  function trackIndex(src) {
    return TRACKS.findIndex(function (t) { return t.src === src; });
  }
  function pushTrack(stack, src) {
    if (!src || stack[stack.length - 1] === src) return;
    stack.push(src);
    if (stack.length > 50) stack.shift();
  }
  function popTrack(stack) {
    while (stack.length) {
      var index = trackIndex(stack.pop());
      if (index >= 0 && index !== S.idx) return index;
    }
    return -1;
  }
  function next(silent, discardCurrent) {
    var from = TRACKS[S.idx];
    var index = popTrack(S.forward);
    if (index < 0) index = pickNext();
    if (!discardCurrent && from && index !== S.idx) pushTrack(S.back, from.src);
    playIndex(index, silent);
  }
  function previous() {
    var from = TRACKS[S.idx];
    var index = popTrack(S.back);
    if (index < 0) { ui(); return; }
    if (from) pushTrack(S.forward, from.src);
    playIndex(index);
  }
  function siteTrack() {
    return S.mode === 'site' && S.site > 0 && audio && !audio.paused && !audio.ended &&
      audio.readyState >= 2 && TRACKS[S.idx] && audio.currentSrc === audio.src ? TRACKS[S.idx].src : null;
  }
  function emitSiteTrack() { dispatchEvent(new Event('bmusic:site-track')); }
  function canGoBack() {
    return S.back.some(function (src) { var i = trackIndex(src); return i >= 0 && i !== S.idx; });
  }
  function canSeek() {
    return !!audio && isFinite(audio.duration) && audio.seekable.length > 0 && audio.seekable.end(0) > 0;
  }
  function skip(direction) {
    if (!S.started || !shouldPlay()) return;
    S.errors = 0;
    if (direction === 'prev') previous();
    else if (direction === 'next') next();
  }

  function setUploadedTracks(uploaded) {
    var fresh = BUILTIN_TRACKS.concat(uploaded);
    if (fresh.length === TRACKS.length && fresh.every(function (t, i) { return t.src === TRACKS[i].src && t.title === TRACKS[i].title; })) return;
    var current = TRACKS[S.idx];
    TRACKS = fresh;
    S.bag = [];
    S.idx = current ? trackIndex(current.src) : -1;
    S.back = S.back.filter(function (src) { return trackIndex(src) >= 0; });
    S.forward = S.forward.filter(function (src) { return trackIndex(src) >= 0; });
    if (current && S.idx < 0 && audio) {
      if (eff() > 0) next();
      else {
        audio.pause(); audio.removeAttribute('src'); audio.load(); S.started = false;
      }
    }
    ui();
    dispatchEvent(new Event('bmusic:catalog'));
  }

  function apply() {
    var v = eff(), was = S.lastV;
    S.lastV = v;
    if (v > 0 && !S.started && shouldPlay()) {
      if (window.BroodTracks) window.BroodTracks.refresh();
      setup();
      S.started = true;
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
      next();
    } else if (v > 0 && was <= 0 && S.started && S.idx >= 0) {
      announce(TRACKS[S.idx].title);
    }
    if (audio) {
      audio.muted = S.mode === 'site' && siteMuted;
      if (gain) gain.gain.setTargetAtTime(v * v, ctx.currentTime, .03);
      else audio.volume = v * v;
      if (S.started) {
        if (shouldPlay()) { if (audio.paused && audio.src) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } }
        else if (!audio.paused) audio.pause();
      }
    }
    ui();
    emitSiteTrack();
    fxKick();
  }

  /* жест пользователя нужен браузеру, чтобы разрешить звук: подхватываем, если запуск не удался */
  function kick() {
    if (!S.started || !audio) return;
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    if (shouldPlay() && audio.paused && audio.src) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { addEventListener(ev, kick, true); });
  /* ---------- всплывающее название ---------- */
  var toast, toastT1, toastT2;
  function showToast(label, title, ms) {
    if (!toast || S.mode !== 'site') return;
    toast.querySelector('small').textContent = label;
    toast.querySelector('b').textContent = title;
    clearTimeout(toastT1); clearTimeout(toastT2);
    toast.hidden = false;
    void toast.offsetWidth;
    toast.classList.add('on');
    toastT1 = setTimeout(function () { toast.classList.remove('on'); toastT2 = setTimeout(function () { toast.hidden = true; }, 350); }, ms || 3800);
  }
  function announce(title) {
    if (eff() <= 0) return;
    if (S.mode === 'game') { dispatchEvent(new CustomEvent('bmusic:track', { detail: { title: title } })); return; }
    showToast('\u266A Сейчас играет', title);
  }

  /* ---------- интерфейс ---------- */
  var box, btn, range, prevBtn, nextBtn;
  var ICON = {
    base: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3z"/>',
    w1: '<path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    w2: '<path d="M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    x: '<path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  };
  function ui() {
    if (!btn) return;
    var v = S.site;
    range.style.setProperty('--volume', v * 100 + '%');
    box.querySelector('.bm-song').textContent = v && !siteMuted && TRACKS[S.idx] ? TRACKS[S.idx].title : 'Музыка сайта';
    btn.innerHTML = ICON.base + (v <= 0 || siteMuted ? ICON.x : (v > .05 ? ICON.w1 : '') + (v > .6 ? ICON.w2 : '')) + '</svg>';
    btn.setAttribute('aria-label', v > 0 && !siteMuted ? 'Выключить звук' : 'Включить звук');
    if (+range.value !== v) range.value = v;
    nextBtn.disabled = S.mode !== 'site' || !shouldPlay() || !S.started;
    prevBtn.disabled = nextBtn.disabled || !canGoBack();
  }
  function build() {
    box = document.createElement('div');
    box.className = 'bm-player';
    box.id = 'sitePlayer';
    box.innerHTML = '<button type="button" class="ui-btn bm-mute"></button><span class="bm-song"></span><input class="bm-vol" type="range" min="0" max="1" step="0.01" value="0" aria-label="Громкость музыки">' +
      '<button type="button" class="ui-btn bm-nav bm-prev" aria-label="Предыдущий трек" title="Назад" disabled><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 5h2v14H5zM19 5v14l-11-7z"/></svg></button>' +
      '<button type="button" class="ui-btn bm-nav bm-next" aria-label="Следующий трек" title="Скип" disabled><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 5h2v14h-2zM5 5l11 7-11 7z"/></svg></button>';
    btn = box.querySelector('.bm-mute'); range = box.querySelector('input');
    prevBtn = box.querySelector('.bm-prev'); nextBtn = box.querySelector('.bm-next');
    prevBtn.addEventListener('click', function () { skip('prev'); });
    nextBtn.addEventListener('click', function () { skip('next'); });
    toast = document.createElement('div');
    toast.className = 'bm-toast'; toast.hidden = true;
    toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
    toast.innerHTML = '<small>\u266A Сейчас играет</small><b></b>';
    var fx = document.createElement('div'); fx.id = 'bmFx'; fx.setAttribute('aria-hidden', 'true');
    var scan = document.createElement('div'); scan.id = 'bmScan'; scan.setAttribute('aria-hidden', 'true');
    var gl = document.createElement('div'); gl.id = 'bmGlitch'; gl.setAttribute('aria-hidden', 'true');
    document.body.append(fx, scan, gl, toast, box);
    if (window.loudBtn) { [btn, prevBtn, nextBtn].forEach(window.loudBtn); }
    range.addEventListener('input', function () { siteMuted = false; S.site = +range.value; if (S.site > 0) S.last = S.site; apply(); });
    btn.addEventListener('click', function () { if(siteMuted) {siteMuted=false;S.site=S.site||S.last;} else S.site = S.site > 0 ? 0 : S.last; apply(); });
    ui();
  }

  /* ---------- эффекты «чем громче, тем ебанутее» ---------- */
  var L = 0, beat = 0, raf = 0, t0 = 0, nextGlitch = 0, glitchOff = 0, tgAt = 0, targets = [];
  function target() {
    if (S.mode !== 'site' || document.hidden || !document.body.classList.contains('adhd') ||
        document.documentElement.matches('.fx-muted,.serious')) return 0;
    var v = S.site, x = (v - .45) / .55;
    if (x <= 0) return 0;
    x = Math.min(1, x);
    return x * x * (3 - 2 * x);
  }
  function fxKick() { if (!raf && (target() > 0 || L > .002)) { t0 = performance.now(); raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', fxKick);

  function clearFx() {
    var fx = document.getElementById('bmFx'), sc = document.getElementById('bmScan'), gl = document.getElementById('bmGlitch');
    if (fx) fx.style.opacity = 0; if (sc) sc.style.opacity = 0; if (gl) gl.style.opacity = 0;
    targets.forEach(function (e) { e.style.translate = ''; e.style.rotate = ''; });
    if (box) box.style.translate = '';
    document.documentElement.classList.remove('bm-hot', 'bm-fx');
  }

  function syncMusicFx() {
    if (target() > 0) { fxKick(); return; }
    cancelAnimationFrame(raf); raf = 0; L = 0; beat = 0;
    clearFx();
  }
  addEventListener('bm:fx-change', syncMusicFx);
  addEventListener('bm:adhd-change', syncMusicFx);
  function frame(now) {
    raf = 0;
    if (S.mode === 'game') { L = 0; clearFx(); return; }
    var tg = target();
    L += (tg - L) * .08;
    if (tg === 0 && L < .003) { L = 0; clearFx(); return; }

    // бас из музыки подкручивает эффекты
    var b = 0;
    if (analyser && audio && !audio.paused) {
      analyser.getByteFrequencyData(bins);
      b = (bins[0] + bins[1] + bins[2] + bins[3]) / (4 * 255);
    }
    beat = Math.max(b, beat * .88);

    var fx = document.getElementById('bmFx'), sc = document.getElementById('bmScan'), gl = document.getElementById('bmGlitch');
    var de = document.documentElement;
    de.classList.add('bm-fx');
    de.classList.toggle('bm-hot', L > .8);

    // переливы: радужный слой, скорость растёт с громкостью
    var op = L * .5 + Math.min(.12, beat * L * .2);
    fx.style.opacity = op.toFixed(3);
    fx.style.backgroundPosition = (((now - t0) / 1000) * (20 + L * 380)) % 300 + '% 50%';

    // сканлайны
    sc.style.opacity = (L > .45 ? (L - .45) * 1.2 : 0).toFixed(3);

    {
      // тряска всего экрана, кроме фиксированных кнопок
      if (!targets.length || now - tgAt > 2000) { tgAt = now; targets = [].slice.call(document.querySelectorAll('body > section, body > footer, body > #heroesView')); }
      var amp = L * L * (.35 + .65 * beat) * 14, rot = L * L * L * (.3 + .7 * beat) * .7;
      var x = ((Math.random() - .5) * 2 * amp).toFixed(1) + 'px', y = ((Math.random() - .5) * 2 * amp).toFixed(1) + 'px', r = ((Math.random() - .5) * 2 * rot).toFixed(2) + 'deg';
      targets.forEach(function (e) { e.style.translate = x + ' ' + y; e.style.rotate = r; });
      if (box) box.style.translate = ((Math.random() - .5) * amp * .6).toFixed(1) + 'px ' + ((Math.random() - .5) * amp * .6).toFixed(1) + 'px';

      // редкие глитч-полосы (не чаще ~1 в секунду, небольшая площадь)
      if (L > .65) {
        if (now > nextGlitch) {
          gl.style.top = (Math.random() * 90).toFixed(1) + '%';
          gl.style.height = (3 + Math.random() * 9).toFixed(1) + '%';
          gl.style.opacity = 1;
          glitchOff = now + 90;
          nextGlitch = now + 700 + Math.random() * (2200 - L * 1200);
        } else if (now > glitchOff) gl.style.opacity = 0;
      } else gl.style.opacity = 0;
    }
    raf = requestAnimationFrame(frame);
  }

  var siteQueue = [], siteRepeat = null, siteMuted = false, sitePosition = -1;
  function siteQueueCursor() {
    var src = TRACKS[S.idx] && TRACKS[S.idx].src;
    return siteQueue[sitePosition] === src && src ? sitePosition : siteQueue.indexOf(src);
  }
  function siteOrder(queue, repeat, position) {
    // Preserve positions (including duplicates) when a catalogue entry goes offline.
    siteQueue = Array.isArray(queue) ? queue.slice() : [];
    sitePosition = Number.isInteger(position) && position >= 0 && position < siteQueue.length ? position : -1;
    siteRepeat = ['off','all','one'].includes(repeat) ? repeat : null;
  }
  function playSiteTrack(src, queue, repeat, position, restart) {
    siteOrder(queue,repeat,position);
    var index = trackIndex(src);
    if (S.mode !== 'site' || index < 0) return;
    if (window.BroodTracks && !S.started) window.BroodTracks.refresh();
    setup();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    S.site = S.site || S.last;
    S.started = true;
    S.errors = 0;
    if (S.idx !== index || !audio.src) playIndex(index);
    else if (audio.ended || restart) audio.currentTime = 0;
    apply();
  }
  function toggleSite() {
    if (S.mode !== 'site' || !TRACKS.length) return;
    if (audio && !audio.paused && !audio.ended && S.site > 0) {
      S.site = 0;
      apply();
      return;
    }
    playSiteTrack((TRACKS[S.idx] || TRACKS[0]).src, siteQueue, siteRepeat, siteQueueCursor());
  }

  /* ---------- API ---------- */
  window.BMusic = {
    /* для GTA: BMusic.game({on:true, radio:bool, vol:0..1}) / BMusic.game({on:false}) */
    game: function (o) {
      o = o || {};
      if (o.on) { S.mode = 'game'; S.radio = !!o.radio; S.gvol = typeof o.vol === 'number' ? o.vol : S.gvol; }
      else S.mode = 'site';
      if (S.mode === 'game') clearFx();
      apply();
    },
    setUploadedTracks: setUploadedTracks,
    skip: skip,
    playTrack: playSiteTrack,
    toggleSite: toggleSite,
    setSiteOrder: siteOrder,
    setSiteVolume: function (value) {
      if (S.mode !== 'site' || !Number.isFinite(value)) return;
      var v = Math.max(0, Math.min(1, value));
      if (v > 0) { S.last=v; if(S.site > 0) S.site=v; }
      siteMuted=v===0; apply();
    },
    toggleSiteMute: function () { if (S.mode === 'site') {siteMuted=!siteMuted;apply();} },
    get siteControls() {return {volume:siteMuted?0:(S.site||S.last),muted:siteMuted};},
    siteLevels: function () {
      if(!analyser || !bins || !audio || audio.paused || S.mode!=='site')return null;
      analyser.getByteFrequencyData(bins);
      return [bins[2], (bins[5]+bins[8])/2, (bins[10]+bins[16])/2].map(function(v){return v/255;});
    },
    seek: function (fraction) {
      if (canSeek() && fraction >= 0 && fraction <= 1) audio.currentTime = fraction * audio.duration;
    },
    get current() {
      return {
        title: TRACKS[S.idx] ? TRACKS[S.idx].title : '',
        src: TRACKS[S.idx] ? TRACKS[S.idx].src : '',
        queueIndex: siteQueueCursor(),
        playing: Boolean(S.mode === 'site' && audio && !audio.paused && !audio.ended && S.site > 0),
        canGoBack: canGoBack(),
        canSeek: canSeek(),
        failed: S.errors > TRACKS.length,
        elapsed: audio ? audio.currentTime : 0,
        duration: audio && isFinite(audio.duration) ? audio.duration : 0
      };
    },
    get playingSrc() { return siteTrack(); },
    get tracks() { return TRACKS.map(function (t) { return { src: t.src, title: t.title, uploaded: !!t.uploaded, id: t.id || null, createdAt: t.createdAt || null }; }); },
    get volume() { return eff(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
