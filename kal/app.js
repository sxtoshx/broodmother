(function () {
  'use strict';
  var ORIGIN = 'https://broodmother.nouten.ru', API = ORIGIN + '/api/food';
  var LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
  var SESSION_KEY = 'bmFoodSession', SEEN_KEY = 'kalSeen';
  var CHANNEL = '«Добрянка RolePlay»';
  var SIDE = 1024, SHAWARMA_KCAL = 650, RUN_KCAL_PER_MIN = 10;
  var STORY_MS = 5000, DOUBLE_TAP_MS = 320, TAP_MS = 280, SWIPE_PX = 60, DAY_MS = 864e5, ZONE = 'Asia/Yekaterinburg', ZONE_MS = 5 * 36e5;
  var UNDO_POST_MS = 10000, UNDO_DELETE_MS = 5000, EDIT_DEBOUNCE_MS = 350, STALE_MS = 10 * 6e4, GHOST_TILES = 6, GHOST_PEOPLE = 4, GHOST_ROWS = 6;
  var PORTIONS = [[0.5, '½'], [1, '1'], [1.5, '1½'], [2, '2']];
  var UNREADABLE = 'Не получилось открыть фото. Попробуй другое.';
  var RUBRICS = [
    { kind: 'day', title: 'Блюдо дня' },
    { kind: 'week', title: 'Блюдо недели' },
    { kind: 'month', title: 'Блюдо месяца' },
  ];
  var byId = function (id) { return document.getElementById(id); };
  var gate = byId('gate'), gateText = byId('gateText'), gateNote = byId('gateNote');
  var loginBtn = byId('login'), recheck = byId('recheck'), gateOut = byId('gateOut');
  var backBtn = byId('backBtn'), logo = byId('logo'), barTitle = byId('barTitle'), barActs = byId('barActs'), boardBtn = byId('boardBtn'), meBtn = byId('meBtn');
  var homeBox = byId('home'), storiesBox = byId('stories'), pinsBox = byId('pins'), feedBox = byId('feed'), more = byId('more'), note = byId('note'), file = byId('file');
  var personBox = byId('person'), boardBox = byId('board'), mayorBox = byId('mayor'), topList = byId('top');
  var postBox = byId('post'), editBox = byId('edit'), storyBox = byId('story'), toastBox = byId('toast');
  var segsBox = byId('segs'), storyHead = byId('storyHead'), storyStage = byId('storyStage'), storyFoot = byId('storyFoot');
  var tabs = [].slice.call(boardBox.querySelectorAll('[data-period]'));
  var DIALOGS = { '#post': postBox, '#edit': editBox, '#story': storyBox };
  var session = localStorage.getItem(SESSION_KEY) || '', clientId = null, scriptReady = null;
  var me = null, home = null, board = null, period = 'week', homeTurn = 0, person = null, personTurn = 0;
  var known = {}, who = {}, likeTurns = {}, hidden = {}, pending = null, layers = [];
  var viewing = { ids: [], at: 0 }, editing = null, toastState = null, savedScroll = 0, leaving = false;
  var story = null, press = null, swipe = null, refreshedAt = 0;

  function node(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function icon(name, cls) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    svg.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#i-' + name);
    svg.append(use);
    return svg;
  }
  function button(content, cls, onClick) {
    var b = node('button', cls);
    b.type = 'button';
    [].concat(content).forEach(function (part) { if (part != null) b.append(part); });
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
  function ago(t) {
    var minutes = Math.floor((Date.now() - t) / 6e4);
    if (minutes < 1) return 'только что';
    if (minutes < 60) return minutes + ' мин';
    return Math.floor(minutes / 60) + ' ч';
  }
  function periodLabel(kind, start) {
    if (kind === 'day') return dateIn(start, { day: 'numeric', month: 'short' });
    if (kind === 'week') return dateIn(start, { day: 'numeric', month: 'numeric' }) + '–' + dateIn(start + 6 * DAY_MS, { day: 'numeric', month: 'numeric' });
    return dateIn(start, { month: 'long' });
  }
  function nextMonthStart(t) {
    var d = new Date(t + ZONE_MS);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - ZONE_MS;
  }
  function revealText(kind, pin) {
    if (kind === 'day') return 'выберут завтра';
    if (kind === 'week') return 'выберут в понедельник';
    return 'выберут ' + dateIn(nextMonthStart(pin.end), { day: 'numeric', month: 'long' });
  }
  function rubric(kind) { return RUBRICS.filter(function (r) { return r.kind === kind; })[0]; }
  function middle(meal) { return Math.round((meal.kcal_min + meal.kcal_max) / 2); }
  function kcalText(meal) { return number(meal.kcal_min) + '–' + number(meal.kcal_max) + ' ккал'; }
  function isMayor(id) { return !!(home && home.mayor && home.mayor.id === id); }
  function firstName(id, name) { return me && me.id === id ? 'Ты' : name; }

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
  function welcome() {
    return 'Сфоткай еду — нейросеть прикинет калории. Лента, истории и обжоры только для подписчиков канала ' + CHANNEL + '. Войди через Telegram, и мы проверим подписку.';
  }
  function showGate(text, canRecheck) {
    gate.hidden = false;
    homeBox.hidden = personBox.hidden = boardBox.hidden = true;
    gateText.textContent = text;
    loginBtn.hidden = !!session;
    gateOut.hidden = !session;
    recheck.hidden = !canRecheck;
    drawBar();
  }
  function applyState(state) {
    gateNote.textContent = '';
    if (state.eligible === 'ok') {
      gate.hidden = true;
      me = { id: state.id, name: state.name || 'кто-то', avatar: state.avatar || '' };
      who[me.id] = { name: me.name, avatar: me.avatar };
      meBtn.replaceChildren(avatar(me.name, me.avatar, false));
      syncView();
      if (!home) drawAll();
      refreshHome();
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
    me = home = board = person = pending = null;
    known = {};
    hidden = {};
    homeTurn += 1;
    feedBox.replaceChildren();
    storiesBox.replaceChildren();
    pinsBox.replaceChildren();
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

  function noop() {}
  function topHash() { return layers.length ? layers[layers.length - 1].hash : ''; }
  function subScreen() { return layers.filter(function (l) { return l.hash === '#person' || l.hash === '#board'; }).pop(); }
  function topDialog() {
    for (var i = layers.length - 1; i >= 0; i--) if (DIALOGS[layers[i].hash] && DIALOGS[layers[i].hash].open) return DIALOGS[layers[i].hash];
    return null;
  }
  function drawBar() {
    var sub = gate.hidden ? subScreen() : null, signedIn = !!me && gate.hidden;
    document.body.classList.toggle('gated', !gate.hidden);
    backBtn.hidden = !sub;
    logo.hidden = !!sub;
    barTitle.hidden = !sub;
    barActs.hidden = !signedIn || !!sub;
    if (sub) barTitle.textContent = sub.hash === '#board' ? 'Обжоры' : (person && person.name) || '';
  }
  function syncView() {
    var sub = subScreen(), hash = sub ? sub.hash : '', wasHome = !homeBox.hidden;
    if (!gate.hidden) return drawBar();
    if (wasHome && sub) savedScroll = scrollY;
    homeBox.hidden = !!sub;
    personBox.hidden = hash !== '#person';
    boardBox.hidden = hash !== '#board';
    var changed = hash === '#person' && (!person || person.id !== sub.id);
    if (hash !== '#person') person = null;
    else if (changed) showPerson(sub.id);
    drawBar();
    var host = topDialog() || document.body;
    if (toastBox.parentNode !== host) host.append(toastBox);
    if (!sub && !wasHome) scrollTo(0, savedScroll);
    else if (sub && (wasHome || changed)) scrollTo(0, 0);
  }
  function stateFor(hash) { return { kal: hash, depth: layers.length }; }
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
    if (history.state && history.state.kal === hash) goBack(1);
    else { layers.pop().close(); syncView(); }
  }
  function closeMany(count) {
    if (!count || leaving) return;
    if (history.state && history.state.kal === topHash()) goBack(count);
    else { while (count--) layers.pop().close(); syncView(); }
  }
  function closeOverlays() {
    var count = 0;
    for (var i = layers.length - 1; i >= 0 && DIALOGS[layers[i].hash]; i--) count += 1;
    closeMany(count);
  }
  function resetLayers() {
    while (layers.length) layers.pop().close();
    syncView();
  }
  function setCard(dialog, card) {
    var old = dialog.querySelector(':scope > .card');
    if (old) old.replaceWith(card);
    else dialog.prepend(card);
  }
  function closeOnBackdrop(dialog, hash) {
    var downOnBackdrop = false;
    dialog.addEventListener('pointerdown', function (e) { downOnBackdrop = e.target === dialog; });
    dialog.addEventListener('click', function (e) {
      if (downOnBackdrop && e.target === dialog) closeLayer(hash);
      downOnBackdrop = false;
    });
  }

  function remember(meal) {
    known[meal.id] = Object.assign(known[meal.id] || {}, meal);
    who[meal.author] = { name: meal.name, avatar: meal.avatar };
    return known[meal.id];
  }
  function photo(src, alt, cls) {
    var img = node('img', cls);
    img.alt = alt || '';
    img.decoding = 'async';
    img.onload = function () { img.classList.add('ready'); };
    img.onerror = function () { img.classList.add('ready'); };
    img.src = ORIGIN + src;
    if (img.complete && img.naturalWidth) img.classList.add('ready');
    return img;
  }
  function avatar(name, src, crowned) {
    var box = node('span', 'ava', (String(name || '?').trim().charAt(0) || '?').toUpperCase());
    if (src) {
      var img = photo(src, '');
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () { img.remove(); };
      box.append(img);
    }
    if (crowned) box.append(icon('crown', 'crown'));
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
    b.replaceChildren(icon('heart'), node('span', null, number(meal.likes)));
  }
  function likeButton(meal) {
    var b = node('button', 'like');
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
  function tileLikes(el, meal) {
    var box = el.querySelector('.tile-likes');
    if (!meal.likes) { if (box) box.remove(); return; }
    if (!box) {
      box = node('span', 'tile-likes');
      el.append(box);
    }
    box.replaceChildren(icon('heart'), node('span', null, number(meal.likes)));
  }
  function paintLikes(id) {
    var meal = known[id];
    if (!meal) return;
    [].forEach.call(document.querySelectorAll('[data-meal="' + id + '"]'), function (el) {
      if (el.classList.contains('tile')) tileLikes(el, meal);
      [].forEach.call(el.querySelectorAll('.like'), function (b) { drawLike(b, meal); });
      [].forEach.call(el.querySelectorAll('.likers'), function (p) { p.textContent = likersText(meal); p.hidden = !p.textContent; });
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

  function tile(meal, list, withAuthor, label) {
    var b = node('button', 'tile' + (meal.mine ? ' mine' : ''));
    b.type = 'button';
    b.dataset.meal = meal.id;
    b.setAttribute('aria-label', meal.name + ', ' + kcalText(meal) + ', ' + meal.items.join(', ') + (meal.likes ? ', лайков: ' + meal.likes : ''));
    b.append(photo(meal.photo, ''));
    if (withAuthor) b.append(avatar(meal.name, meal.avatar, isMayor(meal.author)));
    if (label) {
      var tag = node('span', 'tile-label');
      tag.append(icon('pin'), node('span', null, label));
      b.append(tag);
    } else if ((meal.wins || []).length) {
      var pin = node('span', 'tile-pin');
      pin.append(icon('pin'));
      b.append(pin);
    }
    b.append(node('span', 'tile-kcal', number(middle(meal))));
    tileLikes(b, meal);
    b.addEventListener('click', function () { openPost(meal.id, list()); });
    return b;
  }
  function ghostTiles(count) {
    var grid = node('div', 'grid');
    for (var i = 0; i < count; i++) grid.append(node('span', 'tile ghost'));
    return grid;
  }
  function waitingTile() {
    var box = node('div', 'tile mine'), img = node('img', 'ready');
    img.alt = 'Твоя еда';
    img.src = pending.preview;
    box.append(img, node('span', 'tile-wait', 'Нейросеть считает…'));
    return box;
  }
  function visible(meals) { return meals.filter(function (m) { return !hidden[m.id]; }); }
  function homeIds() { return visible(home ? home.meals : []).map(function (m) { return m.id; }); }
  function dayMeta(stats) {
    var meta = node('span', 'meta'), parts = [
      ['utensils', stats.meals, plural(stats.meals, 'тарелка', 'тарелки', 'тарелок')],
      ['users', stats.people, plural(stats.people, 'человек', 'человека', 'человек')],
      ['flame', stats.kcal, 'ккал'],
    ];
    parts.forEach(function (p) {
      var item = node('span', 'num');
      item.setAttribute('aria-label', number(p[1]) + ' ' + p[2]);
      item.append(icon(p[0]), node('span', null, number(p[1])));
      meta.append(item);
    });
    return meta;
  }

  function seenMarks() {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; }
  }
  function markSeen(id, at) {
    var marks = seenMarks();
    if ((marks[id] || 0) >= at) return;
    marks[id] = at;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(marks)); } catch (e) {}
  }
  function freshPeople() {
    return ((home && home.fresh) || []).map(function (p) {
      var meals = visible(p.meals.map(function (m) { return known[m.id] || m; }));
      return { id: p.id, name: p.name, avatar: p.avatar, meals: meals, at: meals.length ? meals[meals.length - 1].at : 0 };
    }).filter(function (p) { return p.meals.length; }).sort(function (a, b) { return b.at - a.at; });
  }
  function addButton() {
    var b = button([], 'story-btn add' + (pending ? ' busy' : ''), function () { if (!pending) file.click(); });
    var ring = node('span', 'ring'), inner = node('span');
    inner.append(icon('plus'));
    ring.append(inner);
    b.append(ring, node('b', null, pending ? 'Считаю…' : 'Я поел'), node('small', null, '\u00a0'));
    b.setAttribute('aria-label', pending ? 'Нейросеть считает твою тарелку' : 'Я поел: добавить фото еды');
    b.disabled = !!pending;
    return b;
  }
  function drawStories() {
    var row = [addButton()];
    if (!home) {
      for (var i = 0; i < GHOST_PEOPLE; i++) {
        var ghost = node('span', 'story-btn ghost');
        ghost.append(node('span', 'ring'), node('b', null, '\u00a0'), node('small', null, '\u00a0'));
        row.push(ghost);
      }
      return storiesBox.replaceChildren.apply(storiesBox, row);
    }
    var marks = seenMarks();
    freshPeople().forEach(function (p, index) {
      var unseen = p.at > (marks[p.id] || 0), name = firstName(p.id, p.name);
      var b = button([], 'story-btn', function () { openStory(index); }), ring = node('span', 'ring' + (unseen ? ' fresh' : ''));
      ring.append(avatar(p.name, p.avatar, isMayor(p.id)));
      b.append(ring, node('b', null, name), node('small', null, ago(p.at)));
      b.setAttribute('aria-label', name + ', ' + p.meals.length + ' ' + plural(p.meals.length, 'тарелка', 'тарелки', 'тарелок') + ' за сутки' + (unseen ? ', есть новое' : ''));
      row.push(b);
    });
    storiesBox.replaceChildren.apply(storiesBox, row);
  }
  function pinIds() {
    return RUBRICS.map(function (r) { var pin = home && home.pins && home.pins[r.kind]; return pin && pin.meal && !hidden[pin.meal.id] ? pin.meal.id : null; }).filter(Boolean);
  }
  function drawPins() {
    var cells = RUBRICS.map(function (r) {
      if (!home) return node('span', 'tile ghost');
      var pin = home.pins && home.pins[r.kind], meal = pin && pin.meal && known[pin.meal.id];
      if (!meal || hidden[meal.id]) {
        var empty = node('div', 'pin-empty'), text = node('span');
        text.append(icon('pin'), node('b', null, r.title), pin ? revealText(r.kind, pin) : '');
        empty.append(text);
        return empty;
      }
      var b = tile(meal, pinIds, false, r.title);
      b.setAttribute('aria-label', r.title + ' ' + periodLabel(r.kind, pin.start) + ': ' + b.getAttribute('aria-label'));
      return b;
    });
    pinsBox.replaceChildren.apply(pinsBox, cells);
  }
  function drawFeed() {
    if (!home) {
      var section = node('section', 'day'), head = node('div', 'sec'), h = node('h2', null, 'Сегодня');
      head.append(h);
      section.append(head, ghostTiles(GHOST_TILES));
      feedBox.replaceChildren(section);
      more.hidden = true;
      return;
    }
    var meals = visible(home.meals), groups = [], byKey = {};
    if (pending) byKey[dayKey(Date.now())] = groups[groups.push({ t: Date.now(), meals: [] }) - 1];
    meals.forEach(function (m) {
      var key = dayKey(m.at);
      if (!byKey[key]) byKey[key] = groups[groups.push({ t: m.at, meals: [] }) - 1];
      byKey[key].meals.push(m);
    });
    if (!groups.length) {
      feedBox.replaceChildren(node('p', 'feed-empty', 'В ленте пусто. Нажми «Я поел» и будь первым.'));
      more.hidden = true;
      return;
    }
    feedBox.replaceChildren.apply(feedBox, groups.map(function (g) {
      var section = node('section', 'day'), head = node('div', 'sec'), grid = node('div', 'grid');
      var stats = home.days.filter(function (d) { return dayKey(d.start) === dayKey(g.t); })[0];
      head.append(node('h2', null, dayName(g.t)));
      if (stats) head.append(dayMeta(stats));
      if (pending && dayKey(g.t) === dayKey(Date.now())) grid.append(waitingTile());
      g.meals.forEach(function (m) { grid.append(tile(m, homeIds, true)); });
      section.append(head, grid);
      return section;
    }));
    more.hidden = !home.more;
  }
  function drawAll() {
    note.hidden = !home;
    drawStories();
    drawPins();
    drawFeed();
  }
  function remembered(data) {
    data.meals = data.meals.map(remember);
    (data.fresh || []).forEach(function (p) {
      who[p.id] = { name: p.name, avatar: p.avatar };
      p.meals = p.meals.map(remember);
    });
    RUBRICS.forEach(function (r) { var pin = data.pins && data.pins[r.kind]; if (pin && pin.meal) pin.meal = remember(pin.meal); });
    if (data.mayor) who[data.mayor.id] = { name: data.mayor.name, avatar: data.mayor.avatar };
    return data;
  }
  function refreshHome() {
    var turn = ++homeTurn;
    return api('/feed').then(function (data) {
      if (turn !== homeTurn) return;
      data = remembered(data);
      if (home && home.meals.length > data.meals.length && data.meals.length) {
        var oldest = data.meals[data.meals.length - 1].id, keys = data.days.map(function (d) { return d.start; });
        var older = home.meals.filter(function (m) { return m.id < oldest; });
        if (older.length) {
          data.meals = data.meals.concat(older);
          data.days = data.days.concat(home.days.filter(function (d) { return keys.indexOf(d.start) < 0; }));
          data.more = home.more;
        }
      }
      home = data;
      refreshedAt = Date.now();
      drawAll();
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
      drawFeed();
    }, function (err) { more.disabled = false; toast(err.message); });
  }

  function openPerson(id) {
    var top = topHash();
    if (top === '#post' && person && person.id === id && person.meals) return closeLayer('#post');
    if (top === '#post' || top === '#story' || top === '#person') swapLayer('#person', noop, id);
    else openLayer('#person', noop, id);
  }
  function showPerson(id) {
    var w = who[id] || {};
    person = { id: id, name: w.name || '', avatar: w.avatar || '', mayor: isMayor(id), me: !!me && me.id === id };
    drawPerson();
    loadPerson(id);
  }
  function loadPerson(id) {
    var turn = ++personTurn;
    api('/person?id=' + id).then(function (p) {
      if (turn !== personTurn || !person || person.id !== id) return;
      p.meals = p.meals.map(remember);
      who[p.id] = { name: p.name, avatar: p.avatar };
      person = p;
      drawPerson();
      drawBar();
    }, function (err) {
      if (turn !== personTurn || !person || person.id !== id) return;
      person.error = err.message;
      drawPerson();
      lostAccess(err);
    });
  }
  function personIds() { return visible(person && person.meals ? person.meals : []).map(function (m) { return m.id; }); }
  function drawPerson() {
    var p = person;
    if (!p) return;
    var head = node('div', 'person-head'), text = node('div');
    text.append(node('h2', null, p.name || ' '), node('p', null, p.meals ? (p.mayor ? 'Мэр Добрянки' : 'Житель Добрянки') + (p.last ? ', ел ' + when(p.last) : '') : (p.mayor ? 'Мэр Добрянки' : ' ')));
    head.append(avatar(p.name, p.avatar, p.mayor), text);
    var stats = node('div', 'stats'), loaded = !!p.meals;
    [
      ['flame', loaded ? number(p.week.kcal) : '', 'ккал за неделю'],
      ['trophy', loaded ? (p.week.place ? p.week.place + '-й' : '—') : '', 'в «Обжорах»'],
      ['utensils', loaded ? number(p.total) : '', loaded ? plural(p.total, 'тарелка', 'тарелки', 'тарелок') : 'тарелок'],
    ].forEach(function (s) {
      var cell = node('div', 'stat' + (loaded ? '' : ' wait'));
      cell.append(icon(s[0]), node('b', 'num', s[1]), node('span', null, s[2]));
      stats.append(cell);
    });
    var parts = [head, stats];
    if (p.error) parts.push(node('p', 'empty', p.error));
    else if (!loaded) parts.push(ghostTiles(GHOST_TILES));
    else {
      var grid = node('div', 'grid');
      visible(p.meals).forEach(function (m) { grid.append(tile(m, personIds, false)); });
      parts.push(grid.children.length ? grid : node('p', 'empty', p.me ? 'Тут будут твои тарелки. Нажми «Я поел» на главной.' : 'Фото пока нет.'));
    }
    if (p.me) parts.push(button([icon('log-out'), 'Выйти'], 'out', signOut));
    personBox.replaceChildren.apply(personBox, parts);
  }

  function openBoard() {
    if (topHash() === '#board') return;
    openLayer('#board', noop);
    drawBoard();
    api('/top').then(function (data) {
      board = data;
      data.week.concat(data.all).forEach(function (r) { who[r.id] = { name: r.name, avatar: r.avatar }; });
      drawBoard();
    }, lostAccess);
  }
  function drawBoard() {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.period === period)); });
    if (!board) {
      mayorBox.replaceChildren(node('div', 'mayor wait'), node('p', 'race', '\u00a0'));
      topList.replaceChildren.apply(topList, Array.apply(null, Array(GHOST_ROWS)).map(function () {
        var li = node('li'), row = node('div', 'row wait');
        row.append(node('span'), node('span', 'ava'), node('span'), node('span'));
        li.append(row);
        return li;
      }));
      return;
    }
    if (board.mayor) {
      var m = board.mayor, card = button([], 'mayor', function () { openPerson(m.id); }), text = node('span');
      text.append(node('b', null, 'Мэр Добрянки: ' + m.name), node('small', null, 'Прошлая неделя, ' + number(m.kcal) + ' ккал'));
      card.append(avatar(m.name, m.avatar, true), text);
      mayorBox.replaceChildren(card, node('p', 'race', 'Гонка за следующий срок'));
    } else mayorBox.replaceChildren(node('p', 'race', 'Мэра выберут в понедельник: кто съест больше всех за неделю.'));
    var rows = board[period] || [];
    if (!rows.length) {
      topList.replaceChildren(node('li', 'empty', period === 'week' ? 'На этой неделе ещё никто ничего не съел.' : 'Пока никто ничего не съел.'));
      return;
    }
    topList.replaceChildren.apply(topList, rows.map(function (row, i) {
      var li = node('li', row.me ? 'me' : ''), name = node('span', 'name', firstName(row.id, row.name));
      name.append(node('small', null, row.photos + ' ' + plural(row.photos, 'тарелка', 'тарелки', 'тарелок')));
      li.append(button([node('span', 'place', String(i + 1)), avatar(row.name, row.avatar, board.mayor && board.mayor.id === row.id), name, node('span', 'sum', number(row.kcal))], 'row', function () { openPerson(row.id); }));
      return li;
    }));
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
      openLayer('#post', function () { postBox.close(); });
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
    var card = node('article', 'card');
    card.dataset.meal = meal.id;
    var pic = node('div', 'photo');
    pic.append(photo(meal.photo, meal.items.join(', ')));
    if ((meal.wins || []).length) {
      var ribbons = node('div', 'ribbons');
      meal.wins.forEach(function (w) {
        var r = rubric(w.kind), tag = node('span', 'ribbon');
        if (!r) return;
        tag.append(icon('pin'), node('span', null, r.title + ', ' + periodLabel(w.kind, w.start)));
        ribbons.append(tag);
      });
      pic.append(ribbons);
    }
    if (viewing.ids.length > 1) pic.append(node('span', 'counter', (viewing.at + 1) + ' / ' + viewing.ids.length));
    if (!meal.mine) onDoubleTap(pic, function () { like(meal.id, true); });
    pic.addEventListener('pointerdown', function (e) { swipe = { x: e.clientX, y: e.clientY }; });
    pic.addEventListener('pointerup', function (e) {
      var start = swipe;
      swipe = null;
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) stepPost(dx < 0 ? 1 : -1);
      else if (dy > SWIPE_PX * 1.4 && Math.abs(dy) > Math.abs(dx)) closeLayer('#post');
    });
    var row = node('div', 'who-row'), whoBtn = button([], 'who', function () { openPerson(meal.author); }), text = node('span');
    text.append(node('b', null, firstName(meal.author, meal.name)), node('small', null, when(meal.at)));
    whoBtn.append(avatar(meal.name, meal.avatar, isMayor(meal.author)), text);
    var close = button(icon('x'), 'close', function () { closeLayer('#post'); });
    close.setAttribute('aria-label', 'Закрыть');
    row.append(whoBtn, close);
    var mid = middle(meal), minutes = Math.round(mid / RUN_KCAL_PER_MIN);
    var dishes = node('ul', 'dishes');
    if (meal.detail) meal.detail.items.forEach(function (i) {
      var li = node('li');
      li.append(node('span', null, i.name), node('span', null, number(i.grams) + ' г, ' + number(i.kcal) + ' ккал'));
      dishes.append(li);
    });
    else meal.items.forEach(function (name) { dishes.append(node('li', null, name)); });
    var likeRow = node('div', 'like-row'), likers = node('p', 'likers');
    likers.textContent = likersText(meal);
    likers.hidden = !likers.textContent;
    likeRow.append(likeButton(meal), likers);
    var sub = 'От ' + number(meal.kcal_min) + ' до ' + number(meal.kcal_max) + ' ккал';
    if (meal.detail) sub += '. Белки ' + meal.detail.protein + ' г, жиры ' + meal.detail.fat + ' г, углеводы ' + meal.detail.carbs + ' г';
    card.append(pic, row, node('p', 'kcal-big', '~' + number(mid) + ' ккал'), node('p', 'kcal-sub', sub), dishes, likeRow,
      node('p', 'joke', 'Это ≈ ' + decimal(mid / SHAWARMA_KCAL) + ' шаурмы. Или ' + minutes + ' ' + plural(minutes, 'минута', 'минуты', 'минут') + ' убегать от МВД Добрянки.'));
    if (meal.mine) {
      var own = node('div', 'own');
      if (meal.detail && Date.now() < meal.detail.until) own.append(button([icon('pencil'), 'Изменить'], 'btn main', function () { openEdit(meal.id); }));
      own.append(button([icon('trash-2'), 'Удалить'], 'btn danger', function () { removePost(meal.id); }));
      card.append(own);
    }
    setCard(postBox, card);
  }

  function partsOf(meal) { return meal.detail.items.map(function (i) { return { base: i.base, grams: i.grams }; }); }
  function stepOf(grams) { return Math.max(5, Math.round(grams / 10 / 5) * 5); }
  function openEdit(id) {
    var meal = known[id];
    if (!meal || !meal.detail) return;
    editing = { id: id, parts: partsOf(meal), timer: 0, note: '', busy: false, inflight: false, dirty: false };
    editBox.showModal();
    openLayer('#edit', function () { flushEdit(); editBox.close(); editing = null; });
    drawEdit();
  }
  function portionOf(base, parts) {
    return PORTIONS.filter(function (p) {
      return parts.length === base.length && parts.every(function (part) { return part.grams === Math.max(1, Math.round(base[part.base].grams * p[0])); });
    }).map(function (p) { return p[0]; })[0];
  }
  function setParts(parts) {
    var e = editing;
    e.parts = parts.slice().sort(function (a, b) { return a.base - b.base; });
    e.note = '';
    clearTimeout(e.timer);
    e.timer = setTimeout(function () { sendEdit(e); }, EDIT_DEBOUNCE_MS);
    drawEdit();
  }
  function sendEdit(e, keepalive) {
    e.timer = 0;
    if (e.inflight) { e.dirty = true; return; }
    e.inflight = true;
    var id = e.id, settled = function () {
      e.inflight = false;
      if (e.dirty) { e.dirty = false; sendEdit(e, keepalive); }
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
      sendEdit(editing, keepalive);
    }
  }
  function iconButton(name, label, cls, onClick) {
    var b = button(icon(name), cls, onClick);
    b.setAttribute('aria-label', label);
    return b;
  }
  function drawEdit() {
    var e = editing, meal = e && known[e.id];
    if (!meal) return;
    var base = meal.detail.base, saved = {};
    meal.detail.items.forEach(function (i) { saved[i.base] = i; });
    var card = node('div', 'card'), head = node('div', 'sheet-head');
    head.append(node('h3', null, 'Твоя тарелка'), button('Готово', 'btn main', function () { closeLayer('#edit'); }));
    var total = node('div', 'total');
    total.append(node('span', null, e.timer || e.busy ? 'Считаю…' : 'Итого'), node('b', null, kcalText(meal)));
    var chips = node('div', 'chips'), current = portionOf(base, e.parts);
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
      var part = e.parts.filter(function (x) { return x.base === i; })[0], row = node('div', 'dish' + (part ? '' : ' off'));
      row.append(node('span', 'dish-name', b.name));
      if (!part) {
        row.append(button('Вернуть', 'link', function () { setParts(e.parts.concat({ base: i, grams: b.grams })); }));
        dishes.append(row);
        return;
      }
      var step = stepOf(b.grams), change = function (delta) {
        setParts(e.parts.map(function (x) { return x.base === i ? { base: i, grams: Math.min(3000, Math.max(1, x.grams + delta)) } : x; }));
      };
      var less = iconButton('minus', 'Меньше: ' + b.name, 'step', function () { change(-step); }), add = iconButton('plus', 'Больше: ' + b.name, 'step', function () { change(step); });
      less.disabled = add.disabled = e.busy;
      var shown = saved[i] && saved[i].grams === part.grams ? number(saved[i].kcal) + ' ккал' : '…';
      var drop = iconButton('x', 'Убрать: ' + b.name, 'drop', function () { if (e.parts.length > 1) setParts(e.parts.filter(function (x) { return x.base !== i; })); });
      drop.disabled = e.busy || e.parts.length < 2;
      row.append(less, node('span', 'dish-g', number(part.grams) + ' г'), add, node('span', 'dish-k', shown), drop);
      dishes.append(row);
    });
    var form = node('form', 'fix'), label = node('label', null, 'Нейросеть перепутала еду? Пересчёт стоит одну оценку из 10 на сегодня.'), fixRow = node('div', 'fix-row'), input = node('input'), go = node('button', 'btn');
    input.type = 'text';
    input.maxLength = 200;
    input.autocomplete = 'off';
    input.enterKeyHint = 'send';
    input.placeholder = 'это курица, а не свинина';
    input.id = 'fixNote';
    label.htmlFor = 'fixNote';
    go.type = 'submit';
    go.append(icon('refresh-cw'), 'Пересчитать');
    fixRow.append(input, go);
    form.append(label, fixRow);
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
    card.append(head, total, node('p', 'label', 'Сколько съел'), chips, dishes, form, node('p', 'sheet-note', e.note), button([icon('trash-2'), 'Удалить пост'], 'danger-link', function () { removePost(e.id); }));
    setCard(editBox, card);
  }
  function repaint(id) {
    if (home) drawAll();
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
    var host = topDialog() || document.body;
    if (toastBox.parentNode !== host) host.append(toastBox);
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
    finishToast();
    shrink(chosen)
      .then(function (dataUrl) {
        pending = { preview: dataUrl };
        closeMany(layers.length);
        drawAll();
        feedBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return api('/estimate', { image: dataUrl });
      })
      .then(function (r) {
        pending = null;
        if (!r.post) {
          drawAll();
          return toast('Еды не нашёл. МВД Добрянки тоже ничего не нашло.');
        }
        var post = remember(r.post);
        if (home) home.meals.unshift(post);
        drawAll();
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
        drawAll();
        toast(err.message || 'Что-то сломалось. Попробуй ещё раз.');
        lostAccess(err);
      });
  }

  function firstUnseen(p) {
    var seen = seenMarks()[p.id] || 0;
    for (var i = 0; i < p.meals.length; i++) if (p.meals[i].at > seen) return i;
    return 0;
  }
  function drawSegments() {
    if (!story) return;
    [].forEach.call(segsBox.children, function (seg, i) {
      seg.firstChild.style.transform = 'scaleX(' + (i < story.i ? 1 : i > story.i ? 0 : Math.min(1, story.elapsed / STORY_MS)) + ')';
    });
  }
  function showStory(p, i) {
    var people = story.people;
    if (p >= people.length) return closeLayer('#story');
    if (p < 0) { p = 0; i = 0; }
    if (i < 0) {
      if (p === 0) i = 0;
      else { p -= 1; i = people[p].meals.length - 1; }
    }
    if (i >= people[p].meals.length) return showStory(p + 1, p + 1 < people.length ? firstUnseen(people[p + 1]) : 0);
    var changed = story.p !== p || !segsBox.children.length;
    story.p = p;
    story.i = i;
    story.elapsed = 0;
    var eater = people[p], meal = known[eater.meals[i].id] || eater.meals[i];
    markSeen(eater.id, meal.at);
    if (changed) segsBox.replaceChildren.apply(segsBox, eater.meals.map(function () { var seg = node('span'); seg.append(node('i')); return seg; }));
    var whoBtn = button([], 'who', function () { openPerson(eater.id); }), text = node('span');
    text.append(node('b', null, firstName(eater.id, eater.name)), node('small', null, ago(meal.at)));
    whoBtn.append(avatar(eater.name, eater.avatar, isMayor(eater.id)), text);
    storyHead.replaceChildren(whoBtn, iconButton('x', 'Закрыть', 'close', function () { closeLayer('#story'); }));
    storyStage.replaceChildren(photo(meal.photo, meal.items.join(', ')));
    var caption = node('p');
    caption.append(node('b', null, '~' + number(middle(meal)) + ' ккал'), meal.items.join(', '));
    storyFoot.dataset.meal = meal.id;
    storyFoot.replaceChildren(caption, likeButton(meal));
    drawSegments();
  }
  function tick(now) {
    if (!story || !storyBox.open) return;
    if (story.last && !story.paused && !document.hidden) story.elapsed += now - story.last;
    story.last = now;
    if (story.elapsed >= STORY_MS) showStory(story.p, story.i + 1);
    else drawSegments();
    if (story && storyBox.open) story.frame = requestAnimationFrame(tick);
  }
  function openStory(index) {
    var people = freshPeople();
    if (!people[index] || !storyBox.showModal) return;
    story = { people: people, p: -1, i: 0, elapsed: 0, paused: false, last: 0, frame: 0 };
    segsBox.replaceChildren();
    storyBox.showModal();
    openLayer('#story', function () {
      if (story) cancelAnimationFrame(story.frame);
      story = null;
      press = null;
      storyBox.close();
      drawStories();
    });
    showStory(index, firstUnseen(people[index]));
    story.frame = requestAnimationFrame(tick);
  }
  function storyPress(e) {
    if (!story || e.target.closest('button') || e.target === storyBox) return;
    press = { x: e.clientX, y: e.clientY, at: Date.now() };
    story.paused = true;
  }
  function storyRelease(e) {
    var start = press;
    press = null;
    if (!story) return;
    story.paused = false;
    if (!start) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (dy > SWIPE_PX * 1.4 && Math.abs(dy) > Math.abs(dx)) return closeLayer('#story');
    if (Date.now() - start.at > TAP_MS || Math.abs(dx) > 16 || Math.abs(dy) > 16) return;
    var box = storyBox.querySelector('.story-card').getBoundingClientRect();
    showStory(story.p, e.clientX - box.left < box.width / 3 ? story.i - 1 : story.i + 1);
  }

  loginBtn.addEventListener('click', login);
  recheck.addEventListener('click', check);
  gateOut.addEventListener('click', signOut);
  logo.addEventListener('click', function () { scrollTo({ top: 0, behavior: 'smooth' }); });
  backBtn.addEventListener('click', function () { var sub = subScreen(); if (sub) closeLayer(sub.hash); });
  meBtn.addEventListener('click', function () { if (me) openPerson(me.id); });
  boardBtn.addEventListener('click', openBoard);
  more.addEventListener('click', loadMore);
  tabs.forEach(function (t) { t.addEventListener('click', function () {
    if (period === t.dataset.period) return;
    period = t.dataset.period;
    drawBoard();
  }); });
  [postBox, editBox, storyBox].forEach(function (dialog) {
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeLayer('#' + dialog.id); });
    closeOnBackdrop(dialog, '#' + dialog.id);
  });
  postBox.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') stepPost(-1);
    if (e.key === 'ArrowRight') stepPost(1);
  });
  storyBox.addEventListener('keydown', function (e) {
    if (!story) return;
    if (e.key === 'ArrowLeft') showStory(story.p, story.i - 1);
    if (e.key === 'ArrowRight') showStory(story.p, story.i + 1);
  });
  storyBox.addEventListener('pointerdown', storyPress);
  storyBox.addEventListener('pointerup', storyRelease);
  storyBox.addEventListener('pointercancel', function () { press = null; if (story) story.paused = false; });
  addEventListener('popstate', function (e) {
    leaving = false;
    var depth = e.state && e.state.kal ? e.state.depth : 0, changed = false;
    while (layers.length > depth) { layers.pop().close(); changed = true; }
    if (changed) syncView();
  });
  addEventListener('pagehide', function () { flushEdit(true); finishToast(); });
  function wake() {
    if (document.hidden) return;
    if (story) story.last = 0;
    if (me && home && Date.now() - refreshedAt > STALE_MS) afterChange();
  }
  document.addEventListener('visibilitychange', wake);
  addEventListener('pageshow', function (e) { if (e.persisted) wake(); });
  file.addEventListener('change', function () {
    var chosen = file.files && file.files[0];
    file.value = '';
    if (chosen) addMeal(chosen);
  });

  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  prepare();
  if (session) {
    gate.hidden = true;
    homeBox.hidden = false;
    drawAll();
  }
  check();
})();
