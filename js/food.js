(function () {
  'use strict';
  var ORIGIN = 'https://broodmother.nouten.ru', API = ORIGIN + '/api/food';
  var LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
  var SESSION_KEY = 'bmFoodSession';
  var CHANNEL = '«Добрянка RolePlay»';
  var SIDE = 1024, SHAWARMA_KCAL = 650, RUN_KCAL_PER_MIN = 10;
  var UNREADABLE = 'Не получилось открыть фото. Попробуй другое.';
  var view = document.getElementById('foodView');
  if (!view) return;
  var byId = function (id) { return document.getElementById(id); };
  var gate = byId('foodGate'), gateText = byId('foodGateText'), gateNote = byId('foodGateNote');
  var loginBtn = byId('foodLogin'), recheck = byId('foodRecheck'), gateLogout = byId('foodGateLogout');
  var app = byId('foodApp'), who = byId('foodWho'), logout = byId('foodLogout');
  var pick = byId('foodPick'), file = byId('foodFile'), shot = view.querySelector('.food-shot'), preview = byId('foodPreview');
  var status = byId('foodStatus'), result = byId('foodResult');
  var topList = byId('foodTop'), feedBox = byId('foodFeed'), more = byId('foodMore');
  var tabs = [].slice.call(view.querySelectorAll('[data-period]'));
  var session = localStorage.getItem(SESSION_KEY) || '', clientId = null, scriptReady = null, board = null, period = 'week', oldest = 0, feedTurn = 0, started = false;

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
    oldest = 0;
    feedTurn += 1;
    topList.replaceChildren();
    feedBox.replaceChildren();
    result.replaceChildren();
    result.hidden = true;
    shot.hidden = true;
    preview.removeAttribute('src');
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

  function describe(item, kcalMin, kcalMax, names) {
    item.querySelector('img').alt = names.join(', ');
    item.querySelector('.food-card-kcal').textContent = kcalMin + '–' + kcalMax + ' ккал';
    item.querySelector('.food-card-items').textContent = names.join(', ');
  }
  function card(meal) {
    var item = node('figure', 'food-card');
    item.dataset.meal = meal.id;
    var img = node('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = ORIGIN + meal.photo;
    var caption = node('figcaption');
    var head = node('p', 'food-card-head');
    head.append(node('b', null, meal.name), node('span', null, when(meal.at)));
    caption.append(head, node('p', 'food-card-kcal'), node('p', 'food-card-items'));
    if (meal.mine) {
      var actions = node('div', 'food-actions');
      var drop = button('Удалить', 'ui-btn food-del', function () {
        if (!confirm('Удалить это фото из ленты и обжор?')) return;
        drop.disabled = true;
        api('/delete', { id: meal.id }).then(function () { item.remove(); refreshBoard(); }, function (err) { drop.disabled = false; say(err.message); });
      });
      actions.append(fixer(meal.id, caption), drop);
      caption.append(actions);
    }
    item.append(img, caption);
    describe(item, meal.kcal_min, meal.kcal_max, meal.items);
    return item;
  }
  function refreshFeed(reset) {
    var turn = ++feedTurn;
    api('/feed' + (reset ? '' : '?before=' + oldest)).then(function (data) {
      if (turn !== feedTurn) return;
      if (reset) feedBox.replaceChildren();
      data.meals.forEach(function (meal) { feedBox.append(card(meal)); oldest = meal.id; });
      if (!feedBox.children.length) feedBox.append(node('p', 'food-empty', 'В ленте пусто. Сфоткай что-нибудь первым.'));
      more.hidden = !data.more;
    }, lostAccess);
  }

  function say(text) { status.textContent = text; }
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
    if (r.id) result.append(choice(r.id, r.published));
    result.append(node('p', 'food-left', leftText(r.left)));
    result.hidden = false;
    window.BroodMotion?.enter(result, { y: 5, duration: 180 });
  }
  function fixed(r) {
    if (!result.hidden && result.dataset.meal === String(r.id)) render(r);
    else if (result.querySelector('.food-left')) result.querySelector('.food-left').textContent = leftText(r.left);
    var shown = feedBox.querySelector('[data-meal="' + r.id + '"]');
    if (shown) describe(shown, r.kcal_min, r.kcal_max, r.items.map(function (item) { return item.name; }));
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
  function choice(id, published) {
    var box = node('div', 'food-choice');
    var show = function (text, buttons) {
      var actions = node('div', 'food-actions');
      actions.append.apply(actions, buttons || []);
      box.replaceChildren(node('p', null, text), actions);
    };
    var busy = function (on) { [].forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = on; }); };
    var drop = function () {
      return button('Удалить из ленты', 'ui-btn food-del', function () {
        if (!confirm('Удалить это фото из ленты и обжор?')) return;
        busy(true);
        api('/delete', { id: id }).then(function () {
          show('Удалено из ленты и обжор.');
          refreshBoard();
          refreshFeed(true);
        }, function (err) { busy(false); say(err.message); });
      });
    };
    var posted = function () { show('Опубликовано в ленту.', [fixer(id, box), drop()]); };
    var ask = function () {
      show('Опубликовать? Фото и калории увидят подписчики канала, а калории пойдут в «Обжоры».', [
        button('Опубликовать в ленту', 'ui-btn main', function () {
          busy(true);
          api('/publish', { id: id }).then(function () {
            posted();
            refreshBoard();
            refreshFeed(true);
          }, function (err) { busy(false); say(err.message); });
        }),
        button('Не публиковать', 'ui-btn', function () {
          busy(true);
          api('/delete', { id: id }).then(function () { show('Не публикуем. Фото удалено с сервера.'); }, function (err) { busy(false); say(err.message); });
        }),
        fixer(id, box),
      ]);
    };
    (published ? posted : ask)();
    return box;
  }

  loginBtn.addEventListener('click', login);
  recheck.addEventListener('click', check);
  logout.addEventListener('click', signOut);
  gateLogout.addEventListener('click', signOut);
  more.addEventListener('click', function () { refreshFeed(false); });
  tabs.forEach(function (t) { t.addEventListener('click', function () {
    if (period === t.dataset.period) return;
    var direction = t === tabs[0] ? -1 : 1;
    period = t.dataset.period;
    drawBoard();
    window.BroodMotion?.enter(topList, {x: direction * 7, y: 0, duration: 165});
  }); });
  pick.addEventListener('click', function () { file.click(); });
  file.addEventListener('change', function () {
    var chosen = file.files && file.files[0];
    file.value = '';
    if (!chosen) return;
    pick.disabled = true;
    result.hidden = true;
    say('Ужимаю фото…');
    shrink(chosen)
      .then(function (dataUrl) {
        preview.src = dataUrl;
        shot.hidden = false;
        say('Нейросеть разглядывает тарелку…');
        return api('/estimate', { image: dataUrl });
      })
      .then(function (r) {
        if (!isEstimate(r)) throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
        say('');
        render(r);
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function (err) { say(err.message || 'Что-то сломалось. Попробуй ещё раз.'); })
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
