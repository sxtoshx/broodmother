(function () {
  'use strict';
  var ORIGIN = 'https://broodmother.nouten.ru', API = ORIGIN + '/api/food';
  var LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
  var SESSION_KEY = 'bmFoodSession', SEEN_KEY = 'bmFoodSeen';
  var CHANNEL = '«Добрянка RolePlay»';
  var SIDE = 1024, SHAWARMA_KCAL = 650, RUN_KCAL_PER_MIN = 10;
  var STORY_MS = 5000, DOUBLE_TAP_MS = 320, TAP_MS = 280, SWIPE_PX = 60, DAY_MS = 864e5, ZONE = 'Asia/Yekaterinburg';
  var UNDO_POST_MS = 10000, UNDO_DELETE_MS = 5000, EDIT_DEBOUNCE_MS = 350;
  var PORTIONS = [[0.5, '½'], [1, '1'], [1.5, '1½'], [2, '2']];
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
  var app = byId('foodApp'), meBtn = byId('foodMe'), boardBtn = byId('foodBoardBtn');
  var pick = byId('foodPick'), file = byId('foodFile'), status = byId('foodStatus');
  var homeBox = byId('foodHome'), storiesBox = byId('foodStories'), feedBox = byId('foodFeed'), more = byId('foodMore');
  var personBox = byId('foodPerson'), boardBox = byId('foodBoard'), mayorBox = byId('foodMayor'), topList = byId('foodTop');
  var postBox = byId('foodPost'), editBox = byId('foodEdit'), toastBox = byId('foodToast');
  var tabs = [].slice.call(view.querySelectorAll('[data-period]'));
  var storyBox = byId('foodStory'), storySegs = storyBox.querySelector('.food-story-segs'), storyTitle = storyBox.querySelector('.food-story-title');
  var storyDate = storyBox.querySelector('.food-story-date'), storyStage = storyBox.querySelector('.food-story-stage'), storyFoot = storyBox.querySelector('.food-story-foot');
  var session = localStorage.getItem(SESSION_KEY) || '', clientId = null, scriptReady = null, started = false;
  var me = null, home = null, board = null, period = 'week', homeTurn = 0, person = null, personTurn = 0;
  var known = {}, likeTurns = {}, hidden = {}, pending = null, stories = null, layers = [];
  var viewing = { ids: [], at: 0 }, editing = null, toastState = null, savedScroll = 0, leaving = false;
  var storyAt = 0, storyElapsed = 0, storyPaused = false, storyFrame = 0, storyLast = 0, press = null, swipe = null;

  function node(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function button(text, cls, onClick) {
    var b = node('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
  }
  function decimal(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }
  function number(n) { return Number(n).toLocaleString('ru-RU'); }
  function dateIn(t, options) { return new Date(t).toLocaleDateString('ru-RU', Object.assign({ timeZone: ZONE }, options)); }
  function dayKey(t) { return dateIn(t, { year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function clock(t) { return new Date(t).toLocaleTimeString('ru-RU', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }); }
  function dayName(t) {
    var key = dayKey(t);
    if (key === dayKey(Date.now())) return 'Сегодня';
    if (key === dayKey(Date.now() - DAY_MS)) return 'Вчера';
    return dateIn(t, { day: 'numeric', month: 'long' });
  }
  function when(t) {
    var name = dayName(t);
    return (name === 'Сегодня' ? 'сегодня' : name === 'Вчера' ? 'вчера' : name) + ' в ' + clock(t);
  }
  function periodLabel(kind, start) {
    if (kind === 'day') return dateIn(start, { day: 'numeric', month: 'short' });
    if (kind === 'week') return dateIn(start, { day: 'numeric', month: 'numeric' }) + '–' + dateIn(start + 6 * DAY_MS, { day: 'numeric', month: 'numeric' });
    return dateIn(start, { month: 'long' });
  }
  function rubric(kind) { return RUBRICS.filter(function (r) { return r.kind === kind; })[0]; }
  function middle(meal) { return Math.round((meal.kcal_min + meal.kcal_max) / 2); }
  function kcalText(meal) { return number(meal.kcal_min) + '–' + number(meal.kcal_max) + ' ккал'; }
  function isMayor(id) { return !!(home && home.mayor && home.mayor.id === id); }
  function say(text) { status.textContent = text; }

  function api(path, body, keepalive) {
    var headers = { 'content-type': 'application/json' };
    if (session) headers.authorization = 'Session ' + session;
    return fetch(API + path, { method: body === undefined ? 'GET' : 'POST', headers: headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!keepalive })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          if (res.status === 401 && session) signOut();
          if (!res.ok) throw Object.assign(new Error((data && data.error) || 'Сервер не ответил. Попробуй ещё раз.'), { status: res.status });
          if (!data || typeof data !== 'object') throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
          return data;
        });
      }, function () { throw new Error('Нет связи с сервером. Попробуй ещё раз.'); });
  }
  function lostAccess(err) { if (err.status === 403) check(); }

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
      me = { id: state.id, name: state.name || 'кто-то', avatar: state.avatar || '' };
      meBtn.replaceChildren(avatar(me.name, me.avatar, false));
      refreshHome();
      refreshStories();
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
    finishToast();
    flushEdit();
    session = '';
    localStorage.removeItem(SESSION_KEY);
    resetLayers();
    me = home = board = stories = person = pending = null;
    known = {};
    hidden = {};
    homeTurn += 1;
    feedBox.replaceChildren();
    storiesBox.replaceChildren();
    say('');
    showGate(welcome(), false);
  }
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

  function scroller() { return getComputedStyle(view).overflowY === 'auto' ? view : document.scrollingElement; }
  function toTop() {
    if (scroller() === view) view.scrollTop = 0;
    else view.scrollIntoView({ block: 'start' });
  }
  function noop() {}
  function topHash() { return layers.length ? layers[layers.length - 1].hash : ''; }
  function syncView() {
    var sub = layers.filter(function (l) { return l.hash === '#foodPerson' || l.hash === '#foodBoard'; }).pop();
    var hash = sub ? sub.hash : '', wasHome = !homeBox.hidden;
    if (wasHome && sub) savedScroll = scroller().scrollTop;
    homeBox.hidden = !!sub;
    personBox.hidden = hash !== '#foodPerson';
    boardBox.hidden = hash !== '#foodBoard';
    if (hash !== '#foodPerson') person = null;
    else if (!person || person.id !== sub.id) showPerson(sub.id);
    if (!sub && !wasHome) scroller().scrollTop = savedScroll;
    else if (sub && wasHome) toTop();
  }
  function stateFor(hash) { return { bmSection: true, bmFood: hash, depth: layers.length }; }
  function openLayer(hash, close, id) {
    layers.push({ hash: hash, close: close, id: id });
    history.pushState(stateFor(hash), '', hash);
    syncView();
  }
  function swapLayer(hash, close, id) {
    var top = layers.pop();
    if (top) top.close();
    layers.push({ hash: hash, close: close, id: id });
    history.replaceState(stateFor(hash), '', hash);
    syncView();
  }
  function goBack(count) {
    leaving = true;
    history.go(-count);
  }
  function closeLayer(hash) {
    if (leaving || topHash() !== hash) return;
    if (history.state && history.state.bmFood === hash) goBack(1);
    else { layers.pop().close(); syncView(); }
  }
  function closeMany(count) {
    if (!count || leaving) return;
    if (history.state && history.state.bmFood === topHash()) goBack(count);
    else { while (count--) layers.pop().close(); syncView(); }
  }
  function closeOverlays() {
    var count = 0;
    for (var i = layers.length - 1; i >= 0 && /^#food(Post|Edit|Story)$/.test(layers[i].hash); i--) count += 1;
    closeMany(count);
  }
  function resetLayers() {
    while (layers.length) layers.pop().close();
    syncView();
  }

  function remember(meal) {
    known[meal.id] = Object.assign(known[meal.id] || {}, meal);
    return known[meal.id];
  }
  function avatar(name, src, crowned) {
    var box = node('span', 'food-ava', (String(name || '?').trim().charAt(0) || '?').toUpperCase());
    if (src && !serious) {
      var img = node('img');
      img.alt = '';
      img.decoding = 'async';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () { img.remove(); };
      img.src = ORIGIN + src;
      box.append(img);
    }
    if (crowned) box.append(node('span', 'food-crown', '👑'));
    return box;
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
  function paintLikes(id) {
    var meal = known[id];
    if (!meal) return;
    [].forEach.call(document.querySelectorAll('[data-meal="' + id + '"]'), function (el) {
      [].forEach.call(el.querySelectorAll('.food-like'), function (b) { drawLike(b, meal); });
      [].forEach.call(el.querySelectorAll('.food-likers'), function (p) { p.textContent = likersText(meal); p.hidden = !p.textContent; });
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
    paintLikes(id);
    api('/like', { id: id, liked: on }).then(function (r) {
      if (likeTurns[id] !== turn) return;
      remember(r);
      paintLikes(id);
    }, function (err) {
      if (likeTurns[id] !== turn) return;
      Object.assign(meal, before);
      paintLikes(id);
      toast(err.message);
    });
  }
  function badges(meal) {
    var box = node('span', 'food-badges');
    (meal.wins || []).forEach(function (w) {
      var r = rubric(w.kind);
      if (r) box.append(node('span', 'food-badge', (serious ? '' : '🏆 ') + r.title + ' · ' + periodLabel(w.kind, w.start)));
    });
    return box;
  }

  function tile(meal, list, withAuthor) {
    var b = node('button', 'food-tile' + (meal.mine ? ' mine' : ''));
    b.type = 'button';
    b.dataset.meal = meal.id;
    b.setAttribute('aria-label', meal.name + ', ' + kcalText(meal) + ', ' + meal.items.join(', '));
    var img = node('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = ORIGIN + meal.photo;
    b.append(img);
    if (withAuthor) b.append(avatar(meal.name, meal.avatar, isMayor(meal.author)));
    if ((meal.wins || []).length) b.append(node('span', 'food-tile-win', '🏆'));
    b.append(node('span', 'food-tile-kcal', number(middle(meal))), node('span', 'food-tile-line', clock(meal.at) + ' ' + meal.name + ': ' + meal.items.join(', ') + ', ' + kcalText(meal)));
    b.addEventListener('click', function () { openPost(meal.id, list()); });
    return b;
  }
  function waitingTile() {
    var box = node('div', 'food-tile mine'), img = node('img');
    img.alt = 'Твоя еда';
    img.src = pending.preview;
    box.append(img, node('span', 'food-tile-wait', 'Нейросеть считает…'), node('span', 'food-tile-line', 'Нейросеть считает твою тарелку…'));
    return box;
  }
  function visible(meals) { return meals.filter(function (m) { return !hidden[m.id]; }); }
  function homeIds() { return visible(home ? home.meals : []).map(function (m) { return m.id; }); }
  function dayText(stats) {
    return number(stats.meals) + ' ' + plural(stats.meals, 'тарелка', 'тарелки', 'тарелок') + ' · ' + number(stats.people) + ' ' +
      plural(stats.people, 'человек', 'человека', 'человек') + ' · ' + number(stats.kcal) + ' ккал';
  }
  function drawHome() {
    feedBox.replaceChildren();
    if (!home) return;
    var meals = visible(home.meals), groups = [], byKey = {};
    if (pending) byKey[dayKey(Date.now())] = groups[groups.push({ t: Date.now(), meals: [] }) - 1];
    meals.forEach(function (m) {
      var key = dayKey(m.at);
      if (!byKey[key]) byKey[key] = groups[groups.push({ t: m.at, meals: [] }) - 1];
      byKey[key].meals.push(m);
    });
    if (!groups.length) {
      feedBox.append(node('p', 'food-empty', 'В ленте пусто. Сфоткай что-нибудь первым.'));
      more.hidden = true;
      return;
    }
    groups.forEach(function (g) {
      var section = node('section', 'food-day'), head = node('div', 'food-day-head'), grid = node('div', 'food-grid');
      var stats = home.days.filter(function (d) { return dayKey(d.start) === dayKey(g.t); })[0];
      head.append(node('h3', null, dayName(g.t)));
      if (stats) head.append(node('span', null, dayText(stats)));
      if (pending && dayKey(g.t) === dayKey(Date.now())) grid.append(waitingTile());
      g.meals.forEach(function (m) { grid.append(tile(m, homeIds, true)); });
      section.append(head, grid);
      feedBox.append(section);
    });
    more.hidden = !home.more;
  }
  function refreshHome() {
    var turn = ++homeTurn;
    return api('/feed').then(function (data) {
      if (turn !== homeTurn) return;
      data.meals = data.meals.map(remember);
      home = data;
      drawHome();
      drawStories();
    }, lostAccess);
  }
  function loadMore() {
    var turn = ++homeTurn, last = home.meals[home.meals.length - 1];
    more.disabled = true;
    api('/feed?before=' + last.id).then(function (data) {
      more.disabled = false;
      if (turn !== homeTurn) return;
      data.meals = data.meals.map(remember);
      var keys = data.days.map(function (d) { return d.start; });
      home.meals = home.meals.concat(data.meals);
      home.days = home.days.filter(function (d) { return keys.indexOf(d.start) < 0; }).concat(data.days);
      home.more = data.more;
      drawHome();
    }, function (err) { more.disabled = false; toast(err.message); });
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
  function personButton(p) {
    var b = button('', 'food-story-btn food-person-btn', function () { openPerson(p.id); });
    b.append(avatar(p.name, p.avatar, isMayor(p.id)), node('b', null, p.name), node('small', null, clock(p.at)));
    b.setAttribute('aria-label', p.name + ', ел в ' + clock(p.at));
    return b;
  }
  function drawStories() {
    storiesBox.replaceChildren();
    if (serious) return drawRubricList();
    var marks = seenMarks();
    if (stories) RUBRICS.forEach(function (r, i) {
      var story = stories[r.kind], meal = story && story.meal;
      if (!story) return;
      var b = button('', 'food-story-btn', function () { openStory(i); });
      var ring = node('span', 'food-ring ' + (!meal ? 'none' : story.start > (marks[r.kind] || 0) ? 'fresh' : 'seen'));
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
      storiesBox.append(b);
    });
    var today = (home && home.today) || [];
    if (today.length) {
      if (stories) storiesBox.append(node('span', 'food-split'));
      today.forEach(function (p) { storiesBox.append(personButton(p)); });
    }
  }
  function drawRubricList() {
    if (stories) {
      var list = node('ol', 'food-rubrics');
      RUBRICS.forEach(function (r) {
        var story = stories[r.kind], meal = story && story.meal, li = node('li');
        if (!meal) {
          li.textContent = r.title + ': пока никого.';
          list.append(li);
          return;
        }
        var reveal = button('Показать', 'food-link', function () {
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
    var today = (home && home.today) || [];
    if (!today.length) return;
    var line = node('p', null, 'Сегодня ели: ');
    today.forEach(function (p, i) {
      if (i) line.append(', ');
      line.append(button(p.name, 'food-link', function () { openPerson(p.id); }));
    });
    storiesBox.append(line);
  }

  function backButton(hash) { return button('← Назад', 'food-back', function () { closeLayer(hash); }); }
  function openPerson(id) {
    var top = topHash();
    if (top === '#foodPost' && person && person.id === id && person.meals) return closeLayer('#foodPost');
    if (top === '#foodPost' || top === '#foodStory' || top === '#foodPerson') swapLayer('#foodPerson', noop, id);
    else openLayer('#foodPerson', noop, id);
  }
  function showPerson(id) {
    person = { id: id };
    personBox.replaceChildren(backButton('#foodPerson'), node('p', 'food-empty', 'Открываю досье…'));
    loadPerson(id);
  }
  function loadPerson(id) {
    var turn = ++personTurn;
    api('/person?id=' + id).then(function (p) {
      if (turn !== personTurn || !person || person.id !== id) return;
      p.meals = p.meals.map(remember);
      person = p;
      drawPerson();
    }, function (err) {
      if (turn !== personTurn || !person || person.id !== id) return;
      personBox.replaceChildren(backButton('#foodPerson'), node('p', 'food-empty', err.message));
      lostAccess(err);
    });
  }
  function personIds() { return visible(person && person.meals ? person.meals : []).map(function (m) { return m.id; }); }
  function drawPerson() {
    var p = person;
    if (!p || !p.meals) return;
    var head = node('div', 'food-person-head'), text = node('div');
    text.append(node('h3', null, p.name), node('p', null, (p.mayor ? '👑 мэр Добрянки' : 'житель Добрянки') + (p.last ? ' · ел ' + when(p.last) : '')));
    head.append(avatar(p.name, p.avatar, p.mayor), text);
    var stats = node('div', 'food-stats');
    [[number(p.week.kcal), 'ккал за неделю'], [p.week.place ? p.week.place + '-й' : '—', 'в «Обжорах»'], [number(p.total), plural(p.total, 'тарелка', 'тарелки', 'тарелок')]].forEach(function (s) {
      var cell = node('div');
      cell.append(node('b', null, s[0]), s[1]);
      stats.append(cell);
    });
    var grid = node('div', 'food-grid');
    visible(p.meals).forEach(function (m) { grid.append(tile(m, personIds, false)); });
    personBox.replaceChildren(backButton('#foodPerson'), head, stats, grid);
    if (!grid.children.length) personBox.append(node('p', 'food-empty', 'Фото пока нет.'));
    if (p.me) personBox.append(button('Выйти', 'food-link food-out', signOut));
  }

  function openBoard() {
    openLayer('#foodBoard', noop);
    drawBoard();
    api('/top').then(function (data) { board = data; drawBoard(); }, lostAccess);
  }
  function drawBoard() {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.period === period)); });
    mayorBox.replaceChildren();
    topList.replaceChildren();
    if (!board) return;
    if (board.mayor) {
      var m = board.mayor, mayor = button('', 'food-mayor', function () { openPerson(m.id); }), text = node('span');
      text.append(node('b', null, 'Мэр Добрянки: ' + m.name), node('small', null, 'прошлая неделя, ' + number(m.kcal) + ' ккал'));
      mayor.append(avatar(m.name, m.avatar, true), text);
      mayorBox.append(mayor, node('p', 'food-empty', 'Гонка за следующий срок:'));
    }
    var rows = board[period] || [];
    if (!rows.length) {
      topList.append(node('li', 'food-empty', period === 'week' ? 'На этой неделе ещё никто ничего не съел.' : 'Пока никто ничего не съел.'));
      return;
    }
    rows.forEach(function (row, i) {
      var li = node('li', row.me ? 'me' : ''), b = button('', 'food-row', function () { openPerson(row.id); });
      b.append(node('span', 'food-place', String(i + 1)), avatar(row.name, row.avatar, board.mayor && board.mayor.id === row.id), node('span', 'food-name', row.name), node('span', 'food-sum', number(row.kcal) + ' ккал'), node('small', null, row.photos + ' фото'));
      li.append(b);
      topList.append(li);
    });
  }

  function onDoubleTap(el, action) {
    var last = 0;
    el.addEventListener('click', function () {
      var now = Date.now();
      if (now - last < DOUBLE_TAP_MS) { last = 0; action(); } else last = now;
    });
  }
  function openPost(id, ids) {
    viewing.ids = ids && ids.indexOf(id) >= 0 ? ids : [id];
    viewing.at = viewing.ids.indexOf(id);
    if (!postBox.open) {
      postBox.showModal();
      openLayer('#foodPost', function () { postBox.close(); });
    }
    drawPost();
  }
  function stepPost(delta) {
    var next = viewing.at + delta;
    if (next < 0 || next >= viewing.ids.length) return;
    viewing.at = next;
    drawPost();
  }
  function drawPost() {
    var meal = known[viewing.ids[viewing.at]];
    if (!meal || hidden[meal.id]) return;
    var root = node('div');
    root.dataset.meal = meal.id;
    var top = node('div', 'food-viewer-top');
    top.append(button('✕', 'food-x', function () { closeLayer('#foodPost'); }), node('span', null, viewing.ids.length > 1 ? (viewing.at + 1) + ' из ' + viewing.ids.length : ''));
    var who = button('', 'food-who', function () { openPerson(meal.author); }), text = node('span');
    text.append(node('b', null, meal.name), node('small', null, when(meal.at)));
    who.append(avatar(meal.name, meal.avatar, isMayor(meal.author)), text);
    var photo = node('div', 'food-photo'), img = node('img');
    img.alt = meal.items.join(', ');
    img.src = ORIGIN + meal.photo;
    photo.append(img);
    if (!meal.mine) onDoubleTap(photo, function () { like(meal.id, true); });
    photo.addEventListener('pointerdown', function (e) { swipe = { x: e.clientX, y: e.clientY }; });
    photo.addEventListener('pointerup', function (e) {
      var start = swipe;
      swipe = null;
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) stepPost(dx < 0 ? 1 : -1);
      else if (dy > SWIPE_PX * 1.4 && Math.abs(dy) > Math.abs(dx)) closeLayer('#foodPost');
    });
    var bar = node('div', 'food-post-bar'), likers = node('p', 'food-likers');
    bar.append(likeButton(meal), badges(meal));
    likers.textContent = likersText(meal);
    likers.hidden = !likers.textContent;
    var dishes = meal.detail ? meal.detail.items.map(function (i) { return i.name + ' ' + number(i.grams) + ' г'; }) : meal.items;
    var mid = middle(meal), minutes = Math.round(mid / RUN_KCAL_PER_MIN);
    root.append(top, who, photo, bar, likers, node('p', 'food-card-kcal', kcalText(meal)), node('p', 'food-card-items', dishes.join(', ')));
    if (meal.detail) root.append(node('p', 'food-macros', 'Белки ' + meal.detail.protein + ' г, жиры ' + meal.detail.fat + ' г, углеводы ' + meal.detail.carbs + ' г · уверенность ' + meal.detail.confidence));
    root.append(node('p', 'food-joke', 'Это ≈ ' + decimal(mid / SHAWARMA_KCAL) + ' шаурмы. Или ' + minutes + ' ' + plural(minutes, 'минута', 'минуты', 'минут') + ' убегать от МВД Добрянки.'));
    if (meal.mine) {
      var own = node('div', 'food-own');
      if (meal.detail && Date.now() < meal.detail.until) own.append(button('Изменить', 'ui-btn main', function () { openEdit(meal.id); }));
      own.append(button('Удалить', 'ui-btn', function () { removePost(meal.id); }));
      root.append(own);
    }
    postBox.replaceChildren(root);
  }

  function partsOf(meal) { return meal.detail.items.map(function (i) { return { base: i.base, grams: i.grams }; }); }
  function stepOf(grams) { return Math.max(5, Math.round(grams / 10 / 5) * 5); }
  function openEdit(id) {
    var meal = known[id];
    if (!meal || !meal.detail) return;
    editing = { id: id, parts: partsOf(meal), timer: 0, note: '', busy: false, inflight: false, dirty: false };
    editBox.showModal();
    openLayer('#foodEdit', function () { flushEdit(); editBox.close(); editing = null; });
    drawEdit();
  }
  function portionOf(base, parts) {
    return PORTIONS.filter(function (p) {
      return parts.length === base.length && parts.every(function (part) { return part.grams === Math.max(1, Math.round(base[part.base].grams * p[0])); });
    }).map(function (p) { return p[0]; })[0];
  }
  function setParts(parts) {
    editing.parts = parts.slice().sort(function (a, b) { return a.base - b.base; });
    editing.note = '';
    clearTimeout(editing.timer);
    editing.timer = setTimeout(sendEdit, EDIT_DEBOUNCE_MS);
    drawEdit();
  }
  function sendEdit(keepalive) {
    var e = editing;
    if (!e) return;
    e.timer = 0;
    if (e.inflight) { e.dirty = true; return; }
    e.inflight = true;
    var id = e.id, settled = function () {
      e.inflight = false;
      if (e.dirty) { e.dirty = false; sendEdit(keepalive); }
    };
    api('/edit', { id: id, parts: e.parts }, keepalive).then(function (r) {
      remember(r.post);
      repaint(id);
      if (editing === e) {
        if (!e.dirty && !e.timer) e.parts = partsOf(known[id]);
        drawEdit();
      }
      settled();
    }, function (err) {
      e.dirty = false;
      if (editing !== e) toast(err.message);
      else {
        if (!e.timer) e.parts = partsOf(known[id]);
        e.note = err.message;
        drawEdit();
      }
      settled();
    });
  }
  function flushEdit(keepalive) {
    if (editing && editing.timer) {
      clearTimeout(editing.timer);
      sendEdit(keepalive);
    }
  }
  function drawEdit() {
    var e = editing, meal = e && known[e.id];
    if (!meal) return;
    var base = meal.detail.base, saved = {};
    meal.detail.items.forEach(function (i) { saved[i.base] = i; });
    var head = node('div', 'food-sheet-head');
    head.append(node('h3', null, 'Твоя тарелка'), button('Готово', 'ui-btn main', function () { closeLayer('#foodEdit'); }));
    var total = node('div', 'food-sheet-total');
    total.append(node('span', null, e.timer || e.busy ? 'Считаю…' : 'Итого'), node('b', null, kcalText(meal)));
    var chips = node('div', 'food-chips'), current = portionOf(base, e.parts);
    PORTIONS.forEach(function (p) {
      var chip = button(p[1], null, function () {
        if (e.busy) return;
        setParts(base.map(function (b, i) { return { base: i, grams: Math.max(1, Math.round(b.grams * p[0])) }; }));
      });
      chip.setAttribute('aria-pressed', String(current === p[0]));
      chip.setAttribute('aria-label', 'Порция ' + p[1]);
      chips.append(chip);
    });
    var dishes = node('div');
    base.forEach(function (b, i) {
      var part = e.parts.filter(function (x) { return x.base === i; })[0], row = node('div', 'food-dish' + (part ? '' : ' off'));
      row.append(node('span', 'food-dish-name', b.name));
      if (!part) {
        row.append(button('вернуть', 'food-drop', function () { setParts(e.parts.concat({ base: i, grams: b.grams })); }));
        dishes.append(row);
        return;
      }
      var step = stepOf(b.grams), change = function (delta) {
        setParts(e.parts.map(function (x) { return x.base === i ? { base: i, grams: Math.min(3000, Math.max(1, x.grams + delta)) } : x; }));
      };
      var less = button('−', 'food-step', function () { change(-step); }), add = button('+', 'food-step', function () { change(step); });
      less.disabled = add.disabled = e.busy;
      less.setAttribute('aria-label', 'Меньше ' + b.name);
      add.setAttribute('aria-label', 'Больше ' + b.name);
      var shown = saved[i] && saved[i].grams === part.grams ? number(saved[i].kcal) + ' ккал' : '…';
      var drop = button('✕', 'food-drop', function () { if (e.parts.length > 1) setParts(e.parts.filter(function (x) { return x.base !== i; })); });
      drop.setAttribute('aria-label', 'Убрать ' + b.name);
      drop.disabled = e.busy || e.parts.length < 2;
      row.append(less, node('span', 'food-dish-g', number(part.grams) + ' г'), add, node('span', 'food-dish-k', shown), drop);
      dishes.append(row);
    });
    var form = node('form', 'food-fix'), label = node('label', null, 'Нейросеть перепутала еду? Пересчёт стоит одну оценку из 10 на сегодня.'), input = node('input'), go = node('button', 'ui-btn', 'Пересчитать');
    input.type = 'text';
    input.maxLength = 200;
    input.autocomplete = 'off';
    input.enterKeyHint = 'send';
    input.placeholder = 'это курица, а не свинина';
    go.type = 'submit';
    label.append(input);
    form.append(label, go);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = input.value.trim();
      if (!text) { e.note = 'Напиши, что нейросеть перепутала.'; return drawEdit(); }
      flushEdit();
      e.busy = true;
      e.note = 'Нейросеть пересчитывает…';
      drawEdit();
      api('/fix', { id: e.id, note: text }).then(function (r) {
        remember(r.post);
        repaint(e.id);
        if (editing !== e) return;
        e.busy = false;
        e.parts = partsOf(known[e.id]);
        e.note = 'Пересчитано. Осталось оценок на сегодня: ' + r.left;
        drawEdit();
      }, function (err) {
        if (editing !== e) return toast(err.message);
        e.busy = false;
        e.note = err.message;
        drawEdit();
        lostAccess(err);
      });
    });
    go.disabled = input.disabled = e.busy;
    editBox.replaceChildren(head, total, node('p', 'food-sheet-label', 'Сколько съел'), chips, dishes, node('p', 'food-sheet-label', ''), form, node('p', 'food-sheet-note', e.note), button('Удалить пост', 'food-link food-danger', function () { removePost(e.id); }));
  }
  function repaint(id) {
    if (home) drawHome();
    if (person && person.meals) drawPerson();
    if (postBox.open && viewing.ids[viewing.at] === id) drawPost();
    paintLikes(id);
  }

  function toast(text, action, ms, onAction, onExpire) {
    finishToast();
    var label = node('span', null, text), state = { expire: onExpire, timer: 0, tick: 0 };
    toastBox.replaceChildren(label);
    if (action) {
      var left = Math.round((ms || 5000) / 1000), b = button(action + ' (' + left + ')', null, function () {
        if (toastState !== state) return;
        clearTimeout(state.timer);
        clearInterval(state.tick);
        toastState = null;
        toastBox.hidden = true;
        onAction();
      });
      toastBox.append(b);
      state.tick = setInterval(function () { left = Math.max(0, left - 1); b.textContent = action + ' (' + left + ')'; }, 1000);
    }
    toastBox.hidden = false;
    toastState = state;
    state.timer = setTimeout(finishToast, ms || 4000);
  }
  function finishToast() {
    var state = toastState;
    if (!state) return;
    toastState = null;
    clearTimeout(state.timer);
    clearInterval(state.tick);
    toastBox.hidden = true;
    if (state.expire) state.expire();
  }
  function afterChange() {
    refreshHome();
    refreshStories();
    if (person && person.id) loadPerson(person.id);
    if (board) api('/top').then(function (data) { board = data; drawBoard(); }, function () {});
  }
  function removePost(id) {
    if (hidden[id]) return;
    if (editing && editing.id === id) flushEdit();
    closeOverlays();
    hidden[id] = true;
    repaint(id);
    toast('Пост удалён', 'Вернуть', UNDO_DELETE_MS, function () {
      delete hidden[id];
      repaint(id);
    }, function () {
      api('/delete', { id: id }, true).then(function () {
        delete known[id];
        afterChange();
      }, function (err) {
        delete hidden[id];
        repaint(id);
        toast(err.message);
      });
    });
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
  function addMeal(chosen) {
    pick.disabled = true;
    say('');
    finishToast();
    shrink(chosen)
      .then(function (dataUrl) {
        pending = { preview: dataUrl };
        closeMany(layers.length);
        drawHome();
        feedBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return api('/estimate', { image: dataUrl });
      })
      .then(function (r) {
        pending = null;
        if (!r.post) {
          drawHome();
          return toast('Еды не нашёл. МВД Добрянки тоже ничего не нашло.');
        }
        var post = remember(r.post);
        if (home) home.meals.unshift(post);
        drawHome();
        toast('Опубликовано: ' + kcalText(post), 'Отменить', UNDO_POST_MS, function () {
          hidden[post.id] = true;
          repaint(post.id);
          api('/delete', { id: post.id }).then(function () { delete known[post.id]; afterChange(); }, function (err) {
            delete hidden[post.id];
            repaint(post.id);
            toast(err.message);
          });
        });
        afterChange();
      })
      .catch(function (err) {
        pending = null;
        drawHome();
        toast(err.message || 'Что-то сломалось. Попробуй ещё раз.');
        lostAccess(err);
      })
      .then(function () { pick.disabled = false; });
  }

  function drawSegments() {
    [].forEach.call(storySegs.children, function (seg, i) {
      seg.firstChild.style.transform = 'scaleX(' + (i < storyAt ? 1 : i > storyAt ? 0 : Math.min(1, storyElapsed / STORY_MS)) + ')';
    });
  }
  function showStory(i) {
    if (i >= RUBRICS.length) return closeLayer('#foodStory');
    storyAt = Math.max(0, i);
    storyElapsed = 0;
    var r = RUBRICS[storyAt], story = stories[r.kind], meal = story.meal && known[story.meal.id];
    markSeen(r.kind, story.start);
    storyTitle.textContent = r.title;
    storyDate.textContent = periodLabel(r.kind, story.start);
    storyStage.replaceChildren();
    storyFoot.replaceChildren();
    if (meal && !hidden[meal.id]) {
      var img = node('img', 'food-story-photo'), whoBox = button('', 'food-story-who food-who', function () { openPerson(meal.author); });
      img.alt = meal.items.join(', ');
      img.src = ORIGIN + meal.photo;
      whoBox.append(avatar(meal.name, meal.avatar, isMayor(meal.author)), node('b', null, meal.name));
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
      openLayer('#foodStory', function () {
        cancelAnimationFrame(storyFrame);
        storyBox.close();
        press = null;
        drawStories();
      });
      storyLast = 0;
      storyPaused = false;
      storyFrame = requestAnimationFrame(tick);
    }
    showStory(i);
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
    if (dy > SWIPE_PX * 1.4 && Math.abs(dy) > Math.abs(dx)) return closeLayer('#foodStory');
    if (Date.now() - start.at > TAP_MS || Math.abs(dx) > 16 || Math.abs(dy) > 16) return;
    var box = storyBox.getBoundingClientRect();
    showStory(e.clientX - box.left < box.width / 3 ? storyAt - 1 : storyAt + 1);
  }

  loginBtn.addEventListener('click', login);
  recheck.addEventListener('click', check);
  gateLogout.addEventListener('click', signOut);
  meBtn.addEventListener('click', function () { if (me) openPerson(me.id); });
  boardBtn.addEventListener('click', function () {
    if (layers.length && layers[layers.length - 1].hash === '#foodBoard') return;
    openBoard();
  });
  boardBox.querySelector('[data-back]').addEventListener('click', function () { closeLayer('#foodBoard'); });
  more.addEventListener('click', loadMore);
  tabs.forEach(function (t) { t.addEventListener('click', function () {
    if (period === t.dataset.period) return;
    period = t.dataset.period;
    drawBoard();
    window.BroodMotion?.enter(topList, { y: 4, opacity: .83, duration: 150 });
  }); });
  [postBox, editBox, storyBox].forEach(function (dialog) {
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeLayer('#' + dialog.id); });
  });
  postBox.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') stepPost(-1);
    if (e.key === 'ArrowRight') stepPost(1);
  });
  storyBox.querySelector('.food-story-close').addEventListener('click', function () { closeLayer('#foodStory'); });
  storyBox.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') showStory(storyAt - 1);
    if (e.key === 'ArrowRight') showStory(storyAt + 1);
  });
  storyBox.addEventListener('pointerdown', storyPress);
  storyBox.addEventListener('pointerup', storyRelease);
  storyBox.addEventListener('pointercancel', function () { press = null; storyPaused = false; });
  addEventListener('popstate', function (e) {
    leaving = false;
    var depth = e.state && e.state.bmFood ? e.state.depth : 0, changed = false;
    while (layers.length > depth) { layers.pop().close(); changed = true; }
    if (changed) syncView();
  });
  addEventListener('pagehide', function () { flushEdit(true); finishToast(); });
  RUBRICS.forEach(function () {
    var seg = node('span');
    seg.append(node('i'));
    storySegs.append(seg);
  });
  pick.addEventListener('click', function () { file.click(); });
  file.addEventListener('change', function () {
    var chosen = file.files && file.files[0];
    file.value = '';
    if (chosen) addMeal(chosen);
  });

  function start() {
    if (started) return;
    started = true;
    prepare();
    check();
  }
  addEventListener('view:open', function (e) {
    if (e.detail !== 'foodView') return;
    resetLayers();
    start();
  });
  if (!view.hidden) start();
})();
