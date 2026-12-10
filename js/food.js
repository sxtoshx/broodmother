(function () {
  'use strict';
  var ORIGIN = 'https://broodmother.nouten.ru', API = ORIGIN + '/api/food';
  var LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
  var SESSION_KEY = 'bmFoodSession', SEEN_KEY = 'bmFoodSeen', STORY_HASH = '#foodStory';
  var CHANNEL = '«Добрянка RolePlay»';
  var SIDE = 1024, SHAWARMA_KCAL = 650, RUN_KCAL_PER_MIN = 10;
  var STORY_MS = 5000, DOUBLE_TAP_MS = 320, TAP_MS = 280, SWIPE_CLOSE_PX = 80, DAY_MS = 864e5, ZONE = 'Asia/Yekaterinburg';
  var UNREADABLE = 'Не получилось открыть фото. Попробуй другое.';
  var RUBRICS = [
    { kind: 'day', title: 'Блюдо дня', next: 'завтра' },
    { kind: 'week', title: 'Блюдо недели', next: 'в понедельник' },
    { kind: 'month', title: 'Блюдо месяца', next: 'первого числа' },
  ];
  var view = document.getElementById('foodView');
  if (!view) return;
  var serious = document.documentElement.classList.contains('serious');
  var byId = function (id) { return document.getElementById(id); };
  var gate = byId('foodGate'), gateText = byId('foodGateText'), gateNote = byId('foodGateNote');
  var loginBtn = byId('foodLogin'), recheck = byId('foodRecheck'), gateLogout = byId('foodGateLogout');
  var app = byId('foodApp'), who = byId('foodWho'), logout = byId('foodLogout');
  var pick = byId('foodPick'), file = byId('foodFile'), draft = byId('foodDraft'), preview = byId('foodPreview');
  var status = byId('foodStatus'), result = byId('foodResult'), storiesBox = byId('foodStories');
  var topList = byId('foodTop'), feedBox = byId('foodFeed'), more = byId('foodMore');
  var panels = { feed: byId('foodFeedPanel'), top: byId('foodTopPanel') };
  var sectionTabs = [].slice.call(view.querySelectorAll('[data-panel]'));
  var tabs = [].slice.call(view.querySelectorAll('[data-period]'));
  var storyBox = byId('foodStory'), storySegs = storyBox.querySelector('.food-story-segs'), storyTitle = storyBox.querySelector('.food-story-title');
  var storyDate = storyBox.querySelector('.food-story-date'), storyStage = storyBox.querySelector('.food-story-stage'), storyFoot = storyBox.querySelector('.food-story-foot');
  var session = localStorage.getItem(SESSION_KEY) || '', clientId = null, scriptReady = null, board = null, period = 'week', oldest = 0, feedTurn = 0, started = false;
  var known = {}, likeTurns = {}, stories = null, storyAt = 0, storyElapsed = 0, storyPaused = false, storyFrame = 0, storyLast = 0, press = null;

  function node(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
  }
  function decimal(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }
  function number(n) { return Number(n).toLocaleString('ru-RU'); }
  function when(at) {
    var d = new Date(at), today = new Date(), clock = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    var days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 864e5);
    return (days === 0 ? 'сегодня' : days === 1 ? 'вчера' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })) + ' в ' + clock;
  }
  function dateIn(t, options) { return new Date(t).toLocaleDateString('ru-RU', Object.assign({ timeZone: ZONE }, options)); }
  function periodLabel(kind, start) {
    if (kind === 'day') return dateIn(start, { day: 'numeric', month: 'short' });
    if (kind === 'week') return dateIn(start, { day: 'numeric', month: 'numeric' }) + '–' + dateIn(start + 6 * DAY_MS, { day: 'numeric', month: 'numeric' });
    return dateIn(start, { month: 'long' });
  }
  function rubric(kind) { return RUBRICS.filter(function (r) { return r.kind === kind; })[0]; }
  function kcalText(meal) { return meal.kcal_min + '–' + meal.kcal_max + ' ккал'; }

  function api(path, body) {
    var headers = { 'content-type': 'application/json' };
    if (session) headers.authorization = 'Session ' + session;
    return fetch(API + path, { method: body === undefined ? 'GET' : 'POST', headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          if (res.status === 401 && session) signOut();
          if (!res.ok) throw Object.assign(new Error((data && data.error) || 'Сервер не ответил. Попробуй ещё раз.'), { status: res.status });
          if (!data || typeof data !== 'object') throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
          return data;
        });
      }, function () { throw new Error('Нет связи с сервером. Попробуй ещё раз.'); });
  }

  function loadScript() {
    scriptReady = scriptReady || new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = LOGIN_SCRIPT;
      s.async = true;
      s.onload = resolve;
      s.onerror = function () { scriptReady = null; reject(); };
      document.head.appendChild(s);
    });
    return scriptReady;
  }
  function prepare() {
    if (!clientId) api('/config').then(function (c) { clientId = c.client_id; }, function () {});
    loadScript().catch(function () {});
  }

  function showGate(text, canRecheck) {
    gate.hidden = false;
    app.hidden = true;
    gateText.textContent = text;
    loginBtn.hidden = !!session;
    gateLogout.hidden = !session;
    recheck.hidden = !canRecheck;
  }
  function welcome() {
    return 'Калории, обжоры и чужие тарелки только для подписчиков канала ' + CHANNEL + '. Войди через Telegram, и мы проверим подписку.';
  }
  function applyState(state) {
    gateNote.textContent = '';
    if (state.eligible === 'ok') {
      gate.hidden = true;
      app.hidden = false;
      who.textContent = 'Ты вошёл как ' + (state.name || 'кто-то') + '.';
      refreshStories();
      refreshBoard();
      refreshFeed(true);
      return;
    }
    if (state.eligible === 'not_subscribed') return showGate('Ты вошёл как ' + (state.name || 'кто-то') + ', но не подписан на канал ' + CHANNEL + '. Подпишись и нажми «Проверить ещё раз».', true);
    if (state.eligible === 'telegram_down') return showGate('Telegram не ответил, подписку проверить не вышло.', true);
    showGate('Калории пока не подключены.', false);
  }
  function check() {
    if (!session) return showGate(welcome(), false);
    api('/me').then(applyState, function (err) { if (session) showGate(err.message, true); });
  }
  function signOut() {
    session = '';
    localStorage.removeItem(SESSION_KEY);
    board = null;
    stories = null;
    known = {};
    oldest = 0;
    feedTurn += 1;
    closeStory();
    topList.replaceChildren();
    feedBox.replaceChildren();
    storiesBox.replaceChildren();
    closeDraft();
    say('');
    showGate(welcome(), false);
  }
  function lostAccess(err) { if (err.status === 403) check(); }
  function login() {
    if (!window.Telegram || !Telegram.Login || !clientId) {
      gateNote.textContent = 'Вход через Telegram ещё загружается, нажми через секунду.';
      prepare();
      return;
    }
    Telegram.Login.auth({ client_id: Number(clientId), scope: ['profile'] }, function (data) {
      if (!data || data.error || !data.id_token) {
        gateNote.textContent = data && data.error ? 'Вход не удался: ' + data.error : 'Вход отменён.';
        return;
      }
      api('/login', { id_token: data.id_token }).then(function (state) {
        session = state.session;
        localStorage.setItem(SESSION_KEY, session);
        applyState(state);
      }, function (err) { gateNote.textContent = err.message; });
    });
  }

  function showPanel(name) {
    sectionTabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.panel === name)); });
    Object.keys(panels).forEach(function (key) { panels[key].hidden = key !== name; });
    window.BroodMotion?.enter(panels[name], { y: 4, opacity: .83, duration: 150 });
  }
  function drawBoard() {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.period === period)); });
    topList.replaceChildren();
    var rows = (board && board[period]) || [];
    if (!rows.length) {
      topList.append(node('li', 'food-empty', period === 'week' ? 'На этой неделе ещё никто ничего не съел.' : 'Пока никто ничего не съел.'));
      return;
    }
    rows.forEach(function (row, i) {
      var li = node('li', row.me ? 'me' : '');
      li.append(node('span', 'food-place', String(i + 1)), node('span', 'food-name', row.name), node('span', 'food-sum', number(row.kcal) + ' ккал'), node('small', null, row.photos + ' фото'));
      topList.append(li);
    });
  }
  function refreshBoard() {
    api('/top').then(function (data) { board = data; drawBoard(); }, lostAccess);
  }

  function remember(meal) {
    known[meal.id] = Object.assign(known[meal.id] || {}, meal);
    return known[meal.id];
  }
  function likersText(meal) {
    var names = meal.likers || [], rest = meal.likes - names.length;
    if (!meal.likes || !names.length) return '';
    if (rest > 0) return 'Нравится: ' + names.join(', ') + ' и ещё ' + number(rest);
    return 'Нравится: ' + names.join(' и ');
  }
  function drawLike(b, meal) {
    b.setAttribute('aria-pressed', String(!!meal.liked));
    b.setAttribute('aria-label', (meal.mine ? 'Лайков' : meal.liked ? 'Убрать лайк, лайков' : 'Лайкнуть, лайков') + ': ' + meal.likes);
    if (serious) b.textContent = 'Нравится (' + number(meal.likes) + ')' + (meal.liked ? ' ✓' : '');
    else b.replaceChildren(node('span', 'food-heart', meal.liked || meal.mine ? '♥' : '♡'), node('span', 'food-count', number(meal.likes)));
  }
  function drawLikers(p, meal) {
    p.textContent = likersText(meal);
    p.hidden = !p.textContent;
  }
  function paint(id) {
    var meal = known[id];
    if (!meal) return;
    [].forEach.call(document.querySelectorAll('[data-meal="' + id + '"]'), function (el) {
      [].forEach.call(el.querySelectorAll('.food-like'), function (b) { drawLike(b, meal); });
      [].forEach.call(el.querySelectorAll('.food-likers'), function (p) { drawLikers(p, meal); });
    });
  }
  function like(id, on) {
    var meal = known[id];
    if (!meal || meal.mine || meal.liked === on) return;
    var before = { likes: meal.likes, liked: meal.liked, likers: meal.likers };
    var turn = (likeTurns[id] || 0) + 1;
    likeTurns[id] = turn;
    meal.liked = on;
    meal.likes += on ? 1 : -1;
    paint(id);
    api('/like', { id: id, liked: on }).then(function (r) {
      if (likeTurns[id] !== turn) return;
      remember(r);
      paint(id);
    }, function (err) {
      if (likeTurns[id] !== turn) return;
      Object.assign(meal, before);
      paint(id);
      say(err.message);
    });
  }
  function likeButton(meal) {
    var b = node('button', 'food-like');
    b.type = 'button';
    if (meal.mine) {
      b.disabled = true;
      b.title = 'Свою тарелку лайкать нельзя';
    } else {
      b.addEventListener('click', function () { like(meal.id, !known[meal.id].liked); });
    }
    drawLike(b, meal);
    return b;
  }
  function onDoubleTap(el, action) {
    var last = 0;
    el.addEventListener('click', function () {
      var now = Date.now();
      if (now - last < DOUBLE_TAP_MS) { last = 0; action(); } else last = now;
    });
  }
  function avatar(name, src) {
    var box = node('span', 'food-ava', (String(name || '?').trim().charAt(0) || '?').toUpperCase());
    if (src && !serious) {
      var img = node('img');
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () { img.remove(); };
      img.src = src;
      box.append(img);
    }
    return box;
  }
  function badges(meal) {
    var box = node('span', 'food-badges');
    (meal.wins || []).forEach(function (w) {
      var r = rubric(w.kind);
      if (r) box.append(node('span', 'food-badge', (serious ? '' : '🏆 ') + r.title + ' · ' + periodLabel(w.kind, w.start)));
    });
    return box;
  }

  function describe(item, kcalMin, kcalMax, names) {
    var img = item.querySelector('.food-photo img');
    if (img) img.alt = names.join(', ');
    item.querySelector('.food-card-kcal').textContent = kcalMin + '–' + kcalMax + ' ккал';
    item.querySelector('.food-card-items').textContent = names.join(', ');
  }
  function closeMenus(except) {
    [].forEach.call(view.querySelectorAll('.food-menu'), function (list) {
      if (list === except) return;
      list.hidden = true;
      list.previousElementSibling.setAttribute('aria-expanded', 'false');
    });
  }
  function menu(meal, item) {
    var wrap = node('div', 'food-more-menu'), toggle = node('button', 'food-menu-btn', '⋯'), list = node('div', 'food-menu');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Ещё');
    toggle.setAttribute('aria-expanded', 'false');
    list.hidden = true;
    toggle.addEventListener('click', function () {
      closeMenus(list);
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
    });
    var fix = fixer(meal.id, item);
    fix.className = 'food-menu-item';
    fix.addEventListener('click', function () { closeMenus(); });
    var drop = button('Удалить', 'food-menu-item food-menu-danger', function () {
      closeMenus();
      if (!confirm('Удалить это фото из ленты и обжор?')) return;
      api('/delete', { id: meal.id }).then(function () {
        item.remove();
        delete known[meal.id];
        refreshBoard();
        refreshStories();
      }, function (err) { say(err.message); });
    });
    list.append(fix, drop);
    wrap.append(toggle, list);
    return wrap;
  }
  function post(data) {
    var meal = remember(data);
    var item = node('article', 'food-post');
    item.dataset.meal = meal.id;
    var head = node('header', 'food-post-head');
    head.append(avatar(meal.name, meal.avatar), node('b', 'food-post-name', meal.name), node('span', 'food-post-time', when(meal.at)));
    if (meal.mine) head.append(menu(meal, item));
    var photo = node('div', 'food-photo'), img = node('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = ORIGIN + meal.photo;
    photo.append(img);
    if (!meal.mine) onDoubleTap(photo, function () { like(meal.id, true); });
    var bar = node('div', 'food-post-bar'), likers = node('p', 'food-likers');
    bar.append(likeButton(meal), badges(meal));
    drawLikers(likers, meal);
    item.append(head, photo, bar, likers, node('p', 'food-card-kcal'), node('p', 'food-card-items'));
    describe(item, meal.kcal_min, meal.kcal_max, meal.items);
    return item;
  }
  function refreshFeed(reset) {
    var turn = ++feedTurn;
    api('/feed' + (reset ? '' : '?before=' + oldest)).then(function (data) {
      if (turn !== feedTurn) return;
      if (reset) feedBox.replaceChildren();
      data.meals.forEach(function (meal) { feedBox.append(post(meal)); oldest = meal.id; });
      if (!feedBox.children.length) feedBox.append(node('p', 'food-empty', 'В ленте пусто. Сфоткай что-нибудь первым.'));
      more.hidden = !data.more;
    }, lostAccess);
  }

  function seenMarks() {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; }
  }
  function markSeen(kind, start) {
    var marks = seenMarks();
    if ((marks[kind] || 0) >= start) return;
    marks[kind] = start;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(marks)); } catch (e) {}
  }
  function refreshStories() {
    api('/stories').then(function (data) {
      stories = data;
      RUBRICS.forEach(function (r) { if (data[r.kind] && data[r.kind].meal) remember(data[r.kind].meal); });
      drawStories();
    }, lostAccess);
  }
  function drawStories() {
    storiesBox.replaceChildren();
    if (!stories) return;
    if (serious) return drawRubricList();
    var marks = seenMarks();
    RUBRICS.forEach(function (r, i) {
      var story = stories[r.kind], meal = story && story.meal;
      if (!story) return;
      var b = node('button', 'food-story-btn'), ring = node('span', 'food-ring ' + (!meal ? 'none' : story.start > (marks[r.kind] || 0) ? 'fresh' : 'seen'));
      b.type = 'button';
      b.setAttribute('aria-label', r.title + (meal ? ', ' + periodLabel(r.kind, story.start) + ': ' + meal.name : ': пока никого'));
      if (meal) {
        var img = node('img');
        img.alt = '';
        img.decoding = 'async';
        img.src = ORIGIN + meal.photo;
        ring.append(img);
      } else {
        ring.append(node('span', null, '?'));
      }
      b.append(ring, node('b', null, r.title), node('small', null, meal ? periodLabel(r.kind, story.start) : 'пока никого'));
      b.addEventListener('click', function () { openStory(i); });
      storiesBox.append(b);
    });
  }
  function drawRubricList() {
    var list = node('ol', 'food-rubrics');
    RUBRICS.forEach(function (r) {
      var story = stories[r.kind], meal = story && story.meal, li = node('li');
      if (!meal) {
        li.textContent = r.title + ': пока никого.';
        list.append(li);
        return;
      }
      var reveal = node('button', 'food-link', 'Показать');
      reveal.type = 'button';
      reveal.addEventListener('click', function () {
        var shown = li.querySelector('img');
        if (shown) { shown.remove(); reveal.textContent = 'Показать'; return; }
        var img = node('img', 'food-rubric-photo');
        img.alt = meal.items.join(', ');
        img.src = ORIGIN + meal.photo;
        li.append(img);
        reveal.textContent = 'Скрыть';
      });
      li.append(r.title + ' (' + periodLabel(r.kind, story.start) + '): ' + meal.name + ', ' + number(meal.likes) + ' ' + plural(meal.likes, 'лайк', 'лайка', 'лайков') + ', ' + kcalText(meal) + '. ', reveal);
      list.append(li);
    });
    storiesBox.append(node('p', 'food-rubrics-h', 'Рубрики'), list);
  }

  function drawSegments() {
    [].forEach.call(storySegs.children, function (seg, i) {
      seg.firstChild.style.transform = 'scaleX(' + (i < storyAt ? 1 : i > storyAt ? 0 : Math.min(1, storyElapsed / STORY_MS)) + ')';
    });
  }
  function showStory(i) {
    if (i >= RUBRICS.length) return closeStory();
    storyAt = Math.max(0, i);
    storyElapsed = 0;
    var r = RUBRICS[storyAt], story = stories[r.kind], meal = story.meal && known[story.meal.id];
    markSeen(r.kind, story.start);
    storyTitle.textContent = r.title;
    storyDate.textContent = periodLabel(r.kind, story.start);
    storyStage.replaceChildren();
    storyFoot.replaceChildren();
    if (meal) {
      var img = node('img', 'food-story-photo'), whoBox = node('div', 'food-story-who');
      img.alt = meal.items.join(', ');
      img.src = ORIGIN + meal.photo;
      whoBox.append(avatar(meal.name, meal.avatar), node('b', null, meal.name));
      storyStage.append(img);
      storyFoot.dataset.meal = meal.id;
      storyFoot.append(whoBox, likeButton(meal), node('p', 'food-story-kcal', kcalText(meal) + ' · ' + meal.items.join(', ')));
    } else {
      delete storyFoot.dataset.meal;
      storyStage.append(node('p', 'food-story-empty', r.title + ' ещё не выбрано. Лайкай чужие тарелки, и ' + r.next + ' здесь будет победитель.'));
    }
    drawSegments();
  }
  function tick(now) {
    if (!storyBox.open) return;
    if (storyLast && !storyPaused && !document.hidden) storyElapsed += now - storyLast;
    storyLast = now;
    if (storyElapsed >= STORY_MS) showStory(storyAt + 1);
    else drawSegments();
    if (storyBox.open) storyFrame = requestAnimationFrame(tick);
  }
  function openStory(i) {
    if (serious || !stories || !storyBox.showModal) return;
    if (!storyBox.open) {
      storyBox.showModal();
      history.pushState({ bmStory: true }, '', STORY_HASH);
      storyLast = 0;
      storyPaused = false;
      storyFrame = requestAnimationFrame(tick);
    }
    showStory(i);
  }
  function closeStory() {
    if (!storyBox.open) return;
    cancelAnimationFrame(storyFrame);
    storyBox.close();
    press = null;
    if (history.state && history.state.bmStory) history.back();
    drawStories();
  }
  function storyPress(e) {
    if (e.target.closest('button')) return;
    press = { x: e.clientX, y: e.clientY, at: Date.now() };
    storyPaused = true;
  }
  function storyRelease(e) {
    var start = press;
    press = null;
    storyPaused = false;
    if (!start) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (dy > SWIPE_CLOSE_PX && Math.abs(dy) > Math.abs(dx)) return closeStory();
    if (Date.now() - start.at > TAP_MS || Math.abs(dx) > 16 || Math.abs(dy) > 16) return;
    var box = storyBox.getBoundingClientRect();
    showStory(e.clientX - box.left < box.width / 3 ? storyAt - 1 : storyAt + 1);
  }

  function say(text) { status.textContent = text; }
  function closeDraft() {
    draft.hidden = true;
    result.replaceChildren();
    result.hidden = true;
    delete result.dataset.meal;
    preview.removeAttribute('src');
  }
  function shrink(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        try {
          var k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch (err) {
          reject(new Error(UNREADABLE));
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(UNREADABLE)); };
      img.src = url;
    });
  }
  function isEstimate(r) {
    return !!r && Array.isArray(r.items) && ['kcal_min', 'kcal_max', 'protein', 'fat', 'carbs', 'left'].every(function (k) { return typeof r[k] === 'number'; });
  }
  function leftText(n) { return 'Осталось оценок на сегодня: ' + n; }
  function render(r) {
    result.replaceChildren();
    result.dataset.meal = r.id || '';
    if (!r.items.length) {
      result.append(node('p', 'food-none', 'Еды не нашёл. МВД Добрянки тоже ничего не нашло.'));
    } else {
      var middle = (r.kcal_min + r.kcal_max) / 2, minutes = Math.round(middle / RUN_KCAL_PER_MIN);
      var total = node('p', 'food-total');
      total.append(node('b', null, r.kcal_min + '–' + r.kcal_max + ' ккал'), node('span', null, 'уверенность ' + r.confidence));
      var list = node('ul', 'food-items');
      r.items.forEach(function (item) {
        var li = node('li');
        li.append(node('span', null, item.name), node('span', 'food-g', item.grams + ' г'), node('span', 'food-k', item.kcal + ' ккал'));
        list.append(li);
      });
      result.append(
        total,
        list,
        node('p', 'food-macros', 'Белки ' + r.protein + ' г, жиры ' + r.fat + ' г, углеводы ' + r.carbs + ' г'),
        node('p', 'food-joke', 'Это ≈ ' + decimal(middle / SHAWARMA_KCAL) + ' шаурмы. Или ' + minutes + ' ' + plural(minutes, 'минута', 'минуты', 'минут') + ' убегать от МВД Добрянки.')
      );
    }
    if (r.id && !r.published) result.append(choice(r.id));
    result.append(node('p', 'food-left', leftText(r.left)));
    result.hidden = false;
    window.BroodMotion?.enter(result, { y: 5, duration: 180 });
  }
  function fixed(r) {
    var names = r.items.map(function (item) { return item.name; });
    if (!draft.hidden && result.dataset.meal === String(r.id)) render(r);
    else if (result.querySelector('.food-left')) result.querySelector('.food-left').textContent = leftText(r.left);
    if (known[r.id]) Object.assign(known[r.id], { kcal_min: r.kcal_min, kcal_max: r.kcal_max, items: names });
    [].forEach.call(document.querySelectorAll('.food-post[data-meal="' + r.id + '"]'), function (item) { describe(item, r.kcal_min, r.kcal_max, names); });
    if (r.published) refreshBoard();
  }

  function button(text, cls, onClick) {
    var b = node('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function fixer(id, host) {
    return button('Поправить', 'ui-btn', function () {
      var open = host.querySelector('.food-fix');
      if (open) return open.querySelector('input').focus();
      var form = node('form', 'food-fix'), label = node('label', null, 'Что не так?'), input = node('input');
      var go = node('button', 'ui-btn main', 'Пересчитать'), note = node('small', 'food-fix-note');
      input.type = 'text';
      input.maxLength = 200;
      input.autocomplete = 'off';
      input.enterKeyHint = 'send';
      input.placeholder = 'это курица, а не свинина';
      go.type = 'submit';
      note.setAttribute('role', 'status');
      label.append(input);
      form.append(label, go, note);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = input.value.trim();
        if (!text) { note.textContent = 'Напиши, что нейросеть перепутала.'; input.focus(); return; }
        input.disabled = go.disabled = true;
        note.textContent = 'Нейросеть пересчитывает…';
        api('/fix', { id: id, note: text }).then(function (r) {
          if (!isEstimate(r)) throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
          form.remove();
          fixed(r);
        }).catch(function (err) {
          input.disabled = go.disabled = false;
          note.textContent = err.message;
          lostAccess(err);
        });
      });
      host.append(form);
      input.focus();
    });
  }
  function choice(id) {
    var box = node('div', 'food-choice'), actions = node('div', 'food-actions');
    var busy = function (on) { [].forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = on; }); };
    actions.append(
      button('Опубликовать в ленту', 'ui-btn main', function () {
        busy(true);
        api('/publish', { id: id }).then(function () {
          closeDraft();
          say('Опубликовано в ленту.');
          showPanel('feed');
          refreshBoard();
          refreshFeed(true);
        }, function (err) { busy(false); say(err.message); });
      }),
      button('Не публиковать', 'ui-btn', function () {
        busy(true);
        api('/delete', { id: id }).then(function () {
          closeDraft();
          say('Не публикуем. Фото удалено с сервера.');
        }, function (err) { busy(false); say(err.message); });
      }),
      fixer(id, box)
    );
    box.append(node('p', null, 'Опубликовать? Фото и калории увидят подписчики канала, а калории пойдут в «Обжоры».'), actions);
    return box;
  }

  loginBtn.addEventListener('click', login);
  recheck.addEventListener('click', check);
  logout.addEventListener('click', signOut);
  gateLogout.addEventListener('click', signOut);
  more.addEventListener('click', function () { refreshFeed(false); });
  sectionTabs.forEach(function (t) { t.addEventListener('click', function () { showPanel(t.dataset.panel); }); });
  tabs.forEach(function (t) { t.addEventListener('click', function () {
    if (period === t.dataset.period) return;
    period = t.dataset.period;
    drawBoard();
    window.BroodMotion?.enter(topList, {y: 4, opacity: .83, duration: 150});
  }); });
  document.addEventListener('click', function (e) { if (!e.target.closest('.food-more-menu')) closeMenus(); });
  storyBox.querySelector('.food-story-close').addEventListener('click', closeStory);
  storyBox.addEventListener('cancel', function (e) { e.preventDefault(); closeStory(); });
  storyBox.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') showStory(storyAt - 1);
    if (e.key === 'ArrowRight') showStory(storyAt + 1);
  });
  storyBox.addEventListener('pointerdown', storyPress);
  storyBox.addEventListener('pointerup', storyRelease);
  storyBox.addEventListener('pointercancel', function () { press = null; storyPaused = false; });
  addEventListener('hashchange', function () { if (location.hash !== STORY_HASH) closeStory(); });
  RUBRICS.forEach(function () {
    var seg = node('span');
    seg.append(node('i'));
    storySegs.append(seg);
  });
  pick.addEventListener('click', function () { file.click(); });
  file.addEventListener('change', function () {
    var chosen = file.files && file.files[0];
    file.value = '';
    if (!chosen) return;
    pick.disabled = true;
    closeDraft();
    say('Ужимаю фото…');
    shrink(chosen)
      .then(function (dataUrl) {
        preview.src = dataUrl;
        draft.hidden = false;
        window.BroodMotion?.enter(draft, { y: 6, duration: 180 });
        say('Нейросеть разглядывает тарелку…');
        return api('/estimate', { image: dataUrl });
      })
      .then(function (r) {
        if (!isEstimate(r)) throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
        say('');
        render(r);
        draft.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function (err) {
        closeDraft();
        say(err.message || 'Что-то сломалось. Попробуй ещё раз.');
      })
      .then(function () { pick.disabled = false; });
  });

  function start() {
    if (started) return;
    started = true;
    prepare();
    check();
  }
  addEventListener('view:open', function (e) { if (e.detail === 'foodView') start(); });
  if (!view.hidden) start();
})();
