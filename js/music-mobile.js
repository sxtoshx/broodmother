/* Mobile UI for the shared Broodmother audio engine. No second audio element. */
(function () {
  'use strict';
  var player = window.BMusic;
  var dock = document.querySelector('.bm-player');
  var mobile = matchMedia('(hover: none) and (pointer: coarse) and (max-width: 950px)');
  if (!player || !dock || document.documentElement.classList.contains('serious')) return;
  var key = 'bm-music-likes-v1', liked = new Set(), filter = 'all';
  try {
    var saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(saved)) liked = new Set(saved.filter(function (s) { return typeof s === 'string'; }));
  } catch (_) {}

  var icons = {
    note:'<path d="M9 18V5l12-2v13M9 18a3 2 0 1 1-3-2 3 2 0 0 1 3 2Zm12-2a3 2 0 1 1-3-2 3 2 0 0 1 3 2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    play:'<path fill="currentColor" d="M8 4.8a.7.7 0 0 0-1 .6v13.2a.7.7 0 0 0 1 .6l10.5-6.6a.7.7 0 0 0 0-1.2Z"/>',
    pause:'<path fill="currentColor" d="M7 5h4v14H7zm6 0h4v14h-4z"/>',
    next:'<path fill="currentColor" d="M5 5.5v13L16 12zM17 5h2v14h-2z"/>',
    prev:'<path fill="currentColor" d="M19 5.5v13L8 12zM5 5h2v14H5z"/>',
    heart:'<path class="bm-m-heart" d="M12 20.5 4.5 13C-1 7 6.5 3 12 8c5.5-5 13-1 7.5 5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    close:'<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  };
  function svg(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>'; }
  function button(action,label,icon,cls) {
    return '<button type="button" class="bm-m-btn ' + (cls || '') + '" data-music="' + action +
      '" aria-label="' + label + '">' + svg(icon) + '</button>';
  }
  var mini = document.createElement('div');
  mini.className = 'bm-m-mini';
  mini.innerHTML = '<button type="button" class="bm-m-open" aria-label="Открыть плеер" aria-haspopup="dialog">' +
    '<span class="bm-m-art" aria-hidden="true">' + svg('note') + '</span><span class="bm-m-mini-meta"><strong data-title>Музыка</strong><small>ДОБРЯНКА FM</small></span></button>' +
    button('toggle','Воспроизвести','play') + button('next','Следующий трек','next') + '<div class="bm-m-mini-progress" aria-hidden="true"><i></i></div>';
  dock.appendChild(mini);
  dock.classList.add('bm-mobile-ready');
  var rightDock = document.querySelector('.home-controls');
  function fitDock() {
    if (!mobile.matches || !rightDock) return;
    var right = rightDock.getBoundingClientRect();
    var left = dock.getBoundingClientRect().left;
    var reserved = Math.max(108, Math.ceil(innerWidth - right.left + left + 8));
    dock.style.setProperty('--bm-m-reserve', reserved + 'px');
  }
  if (rightDock && window.ResizeObserver) new ResizeObserver(fitDock).observe(rightDock);
  addEventListener('resize', fitDock);
  fitDock();

  var sheet = document.createElement('dialog');
  sheet.className = 'bm-m-sheet';
  sheet.setAttribute('aria-labelledby','bm-m-heading');
  sheet.innerHTML = '<header class="bm-m-head">' + button('close','Свернуть плеер','close') +
    '<div><small>BROODMOTHER / MUSIC</small><h2 id="bm-m-heading">Добрянка FM</h2></div><a href="#broodtify" class="bm-m-import" aria-label="Импорт MP3 в BROODTIFY">Импорт <span aria-hidden="true">↗&#xfe0e;</span></a></header>' +
    '<section class="bm-m-now"><div class="bm-m-cover" aria-hidden="true"><div class="bm-m-disc"><i></i></div><span>ДОБРЯНКА<br>FM</span><small>BM / 01</small></div>' +
    '<div class="bm-m-track"><div><strong data-title>Выбери трек</strong><small>Библиотека Broodmother</small></div>' + button('like','В избранное','heart') + '</div>' +
    '<input class="bm-m-seek" aria-label="Позиция в треке" type="range" min="0" max="1000" value="0" disabled><div class="bm-m-time"><time data-elapsed>0:00</time><time data-duration>0:00</time></div>' +
    '<div class="bm-m-transport">' + button('prev','Предыдущий трек','prev') + button('toggle','Воспроизвести','play','bm-m-primary') + button('next','Следующий трек','next') + '</div></section>' +
    '<section class="bm-m-library" aria-label="Треки"><div class="bm-m-filters" role="group" aria-label="Показать треки"><button type="button" data-filter="all" aria-pressed="true">Все треки</button><button type="button" data-filter="likes" aria-pressed="false">Избранное <span data-count>0</span></button></div>' +
    '<p class="bm-m-empty" hidden></p><ol class="bm-m-list"></ol></section>';
  document.body.appendChild(sheet);
  var list = sheet.querySelector('.bm-m-list'), seek = sheet.querySelector('.bm-m-seek');
  var miniTitle = mini.querySelector('[data-title]'), mainTitle = sheet.querySelector('[data-title]');
  var bar = mini.querySelector('.bm-m-mini-progress i'), open = mini.querySelector('.bm-m-open');
  var like = sheet.querySelector('[data-music="like"]');
  var binder = [mini.querySelector('[data-music="toggle"]'),sheet.querySelector('[data-music="toggle"]')];
  var lastTrack = null, lastState = null, scrubbing = false, goToCatalog = false;

  function format(n) { return Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2,'0'); }
  function mark(btn,src) {
    var yes = liked.has(src);
    btn.setAttribute('aria-pressed',String(yes));
    btn.title = yes ? 'Убрать из избранного' : 'В избранное';
  }
  function time() {
    var c = player.current;
    var fraction = c.duration > 0 ? Math.min(1,c.elapsed / c.duration) : 0;
    bar.style.transform = 'scaleX(' + fraction + ')';
    if (!sheet.open) return;
    if (!scrubbing) seek.value = Math.round(fraction * 1000);
    seek.disabled = !c.canSeek;
    sheet.querySelector('[data-elapsed]').textContent = format(scrubbing ? seek.value / 1000 * c.duration : c.elapsed);
    sheet.querySelector('[data-duration]').textContent = format(c.duration);
    seek.style.setProperty('--bm-progress', (seek.value / 10) + '%');
  }
  function render() {
    var c = player.current, tracks = player.tracks;
    var target = c.src || (tracks[0] && tracks[0].src);
    miniTitle.textContent = c.title || 'Музыка';
    mainTitle.textContent = c.title || 'Выбери трек';
    if (lastState !== c.playing) {
      binder.forEach(function (b) { b.innerHTML = svg(c.playing ? 'pause' : 'play'); b.setAttribute('aria-label',c.playing ? 'Пауза' : 'Воспроизвести'); });
      lastState = c.playing;
    }
    like.disabled = !c.src; mark(like, c.src);
    mini.dataset.playing = String(c.playing);
    lastTrack = target;
    if (sheet.open) {
      Array.from(list.children).forEach(function (row) {
        if (row.dataset.src === c.src) row.setAttribute('aria-current','true');
        else row.removeAttribute('aria-current');
      });
    }
    time();
  }
  function renderList() {
    if (!sheet.open) return;
    var tracks = player.tracks;
    var shown = filter === 'likes' ? tracks.filter(function (t) { return liked.has(t.src); }) : tracks;
    sheet.querySelector('[data-count]').textContent = tracks.filter(function (t) { return liked.has(t.src); }).length;
    var empty = sheet.querySelector('.bm-m-empty');
    empty.hidden = !!shown.length;
    empty.textContent = filter === 'likes' ? 'Нажми на сердечко, чтобы сохранить трек здесь.' : 'Треков пока нет.';
    var frag = document.createDocumentFragment();
    shown.forEach(function (t,i) {
      var row = document.createElement('li');
      row.dataset.src = t.src;
      row.innerHTML = '<button type="button" class="bm-m-row-play"><span class="bm-m-index">' + String(i + 1).padStart(2,'0') +
        '</span><span class="bm-m-row-meta"><strong></strong><small></small></span>' + svg('play') + '</button>' +
        button('like-row','Избранное','heart');
      row.querySelector('strong').textContent = t.title;
      row.querySelector('small').textContent = t.uploaded ? 'Загружено на сайт' : 'Добрянка FM';
      mark(row.lastElementChild,t.src);
      frag.appendChild(row);
    });
    list.replaceChildren(frag);
    render();
  }
  function toggleLike(src) {
    if (!src) return;
    if (liked.has(src)) liked.delete(src); else liked.add(src);
    try { localStorage.setItem(key,JSON.stringify(Array.from(liked))); } catch (_) {}
    renderList();
    render();
  }
  function move(delta) {
    var tracks = player.tracks;
    if (!tracks.length) return;
    var index = tracks.findIndex(function (t) { return t.src === lastTrack; });
    if (delta < 0 && player.current.elapsed > 3 && player.current.canSeek) { player.seek(0); return; }
    var next = player.current.src ? (index + delta + tracks.length) % tracks.length : 0;
    player.playTrack(tracks[next].src);
  }
  function action(event) {
    var btn = event.target.closest('button');
    if (!btn) return;
    if (btn.matches('.bm-m-row-play')) return player.playTrack(btn.closest('li').dataset.src);
    switch (btn.dataset.music) {
      case 'close': sheet.close(); break;
      case 'toggle': player.toggleSite(); break;
      case 'prev': move(-1); break;
      case 'next': move(1); break;
      case 'like': toggleLike(player.current.src); break;
      case 'like-row': toggleLike(btn.closest('li').dataset.src); break;
    }
    if (btn.dataset.filter) {
      filter = btn.dataset.filter;
      sheet.querySelectorAll('[data-filter]').forEach(function (tab) { tab.setAttribute('aria-pressed',String(tab === btn)); });
      renderList();
    }
  }
  mini.addEventListener('click',action);
  sheet.addEventListener('click',action);
  sheet.querySelector('.bm-m-import').addEventListener('click',function () {
    var panel=document.getElementById('btCatalogAdmin');if(panel)panel.open=true;
    goToCatalog=true;sheet.close();
  });
  open.addEventListener('click',function () {
    if (!mobile.matches || sheet.open) return;
    sheet.showModal(); renderList();
    if (window.BroodTracks) window.BroodTracks.refresh().then(renderList);
  });
  seek.addEventListener('input',function () { scrubbing = true; time(); });
  seek.addEventListener('change',function () { player.seek(seek.value / 1000); scrubbing = false; time(); });
  seek.addEventListener('pointercancel',function () { scrubbing = false; time(); });
  addEventListener('bmusic:site-track',render);
  addEventListener('bmusic:time',time);
  addEventListener('bmusic:catalog',renderList);
  mobile.addEventListener('change',function () { if (!mobile.matches && sheet.open) sheet.close(); });
  sheet.addEventListener('close',function () { if (mobile.matches&&!goToCatalog) open.focus({preventScroll:true});goToCatalog=false; });
  render();
})();
