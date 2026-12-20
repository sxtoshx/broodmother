import { html, render, useState, useEffect, useLayoutEffect, useRef } from './vendor/preact.js';

const ORIGIN = 'https://broodmother.nouten.ru', API = ORIGIN + '/api/food';
const LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
const SESSION_KEY = 'bmFoodSession', SEEN_KEY = 'kalSeen', NUDGE_KEY = 'kalPushNudge', LAST_CALL_KEY = 'kalLastCall';
const CHANNEL = '«Добрянка RolePlay»';
const SIDE = 1024;
const DOUBLE_TAP_MS = 320, TAP_MS = 280, SWIPE_PX = 60, STORY_TURN = 35, STORY_EASE = 'cubic-bezier(.22,1,.36,1)', DAY_MS = 864e5, ZONE = 'Asia/Yekaterinburg', ZONE_MS = 5 * 36e5;
const UNDO_POST_MS = 10000, UNDO_DELETE_MS = 5000, EDIT_DEBOUNCE_MS = 350, FEED_POLL_MS = 20000, COMMENT_POLL_MS = 5000, MAX_COMMENT = 300, TOP_PX = 40;
const GHOST_TILES = 6, GHOST_PERSON = 3, GHOST_PEOPLE = 4, GHOST_ROWS = 4, GHOST_INBOX = 4, GHOST_COMMENTS = 4, EXIT_MS = 200, BLANK = '\u00a0';
const MAX_SHOTS = 4, LIT_MS = 1800, MENTION_ROWS = 5, MENTION_QUERY = 24, DRAG_START_PX = 8, RUBBER = 0.55, DECELERATION = 0.998, TRAIL = 5, VELOCITY_MS = 100;
const OPENED_ON = '9 декабря 2026', CLOSES_AT = Date.UTC(2027, 0, 13) - ZONE_MS, NEW_YEAR = Date.UTC(2027, 0, 1) - ZONE_MS;
const LAST_DAY = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: ZONE }).format(CLOSES_AT - 1);
const LAST_CALLS = {
  supper: { when: '31 декабря', title: 'Последний ужин года', text: `Сфоткай новогодний стол: оливье, шубу, мандарины и что там у тебя ещё. Это последний большой ужин КАЛорий: ${LAST_DAY} приложение работает последний день.`, button: 'Буду фоткать' },
  tonight: { when: 'Сегодня', title: 'Последний ужин года', text: `Стол накрыт — фоткай, пока не съели. КАЛории работают до ${LAST_DAY} включительно, это их последний Новый год.`, button: 'Иду фоткать' },
  last: { when: LAST_DAY, title: 'Последний день КАЛорий', text: 'Новогодний стол доели, лента остывает. Ещё можно выложить пару тарелок, потом приложение закроется.', button: 'Остаться до конца' },
};
const PORTIONS = [[0.5, '½'], [1, '1'], [1.5, '1½'], [2, '2']];
const UNREADABLE = 'Не получилось открыть фото. Попробуй другое.';
const RUBRICS = [
  { kind: 'day', title: 'Блюдо дня' },
  { kind: 'week', title: 'Блюдо недели' },
  { kind: 'month', title: 'Блюдо месяца' },
];
const REACTIONS = [
  { kind: 'heart', emoji: '❤️', title: 'Сердце' },
  { kind: 'fire', emoji: '🔥', title: 'Огонь' },
  { kind: 'drool', emoji: '🤤', title: 'Слюнки' },
  { kind: 'lol', emoji: '😂', title: 'Ржака' },
  { kind: 'puke', emoji: '🤢', title: 'Фу' },
  { kind: 'pig', emoji: '🐷', title: 'Свинство' },
];
const BADGE_ICONS = { mayor: 'crown', day: 'trophy', week: 'trophy', month: 'trophy', night: 'moon', early: 'sunrise', streak7: 'calendar-check', streak30: 'calendar-check', shawarma: 'sandwich', heavy: 'weight', hundred: 'award' };
const STORY_FLAME = 3;
const DIALOGS = ['post', 'edit', 'ask', 'say', 'forget', 'story', 'lastcall'];
const BOT_CODE = /^\d{6}$/;
const SCREENS = ['person', 'board', 'settings', 'inbox'];
const WIN_WORDS = { day: 'блюдо дня', week: 'блюдо недели', month: 'блюдо месяца' };

let session = localStorage.getItem(SESSION_KEY) || '', clientId = null, vapidKey = null, scriptReady = null;
let scriptFailed = false, botSecret = '';
const linkIn = (hash) => (/^#(p\d+|board|inbox)$/.test(hash) ? hash : '');
let pendingLink = linkIn(location.hash);
let state = {
  phase: session ? 'app' : 'boot',
  gate: { text: '', recheck: false, note: '' },
  me: null, home: null, known: {}, who: {}, hidden: {}, pending: null,
  layers: [], viewing: { id: 0 }, editing: null, people: {}, board: null, period: 'week',
  story: null, toast: null, loadingMore: false, picking: null, threads: {}, saying: null, incoming: [], unread: null, inbox: null, highlight: null,
  settings: null, push: 'checking', nudgeHidden: localStorage.getItem(NUDGE_KEY) === '1', forgetting: false, forgetNote: '',
  bot: '', botLink: '', botBusy: false,
};
let rerender = () => {};
let homeTurn = 0, leaving = false, savedScroll = 0, refreshedAt = 0;
let editTimer = 0, editInflight = false, outbox = null, toastTimers = null;
const personTurns = {}, reactTurns = {}, threadTurns = {};

function set(patch) {
  state = Object.assign({}, state, typeof patch === 'function' ? patch(state) : patch);
  rerender();
}

function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
}
const number = (n) => Number(n).toLocaleString('ru-RU');
const dateIn = (t, options) => new Date(t).toLocaleDateString('ru-RU', Object.assign({ timeZone: ZONE }, options));
const dayKey = (t) => dateIn(t, { year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = (t) => new Date(t).toLocaleTimeString('ru-RU', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
function dayName(t) {
  const key = dayKey(t);
  if (key === dayKey(Date.now())) return 'Сегодня';
  if (key === dayKey(Date.now() - DAY_MS)) return 'Вчера';
  return dateIn(t, { day: 'numeric', month: 'long' });
}
function when(t) {
  const name = dayName(t);
  return (name === 'Сегодня' ? 'сегодня' : name === 'Вчера' ? 'вчера' : name) + ' в ' + clock(t);
}
function ago(t) {
  const minutes = Math.floor((Date.now() - t) / 6e4);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return minutes + ' мин';
  if (minutes < 24 * 60) return Math.floor(minutes / 60) + ' ч';
  return when(t);
}
function periodLabel(kind, start) {
  if (kind === 'day') return dateIn(start, { day: 'numeric', month: 'short' });
  if (kind === 'week') return dateIn(start, { day: 'numeric', month: 'numeric' }) + '–' + dateIn(start + 6 * DAY_MS, { day: 'numeric', month: 'numeric' });
  return dateIn(start, { month: 'long' });
}
function nextMonthStart(t) {
  const d = new Date(t + ZONE_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - ZONE_MS;
}
function revealText(kind, pin) {
  if (kind === 'day') return 'выберут завтра';
  if (kind === 'week') return 'выберут в понедельник';
  return 'выберут ' + dateIn(nextMonthStart(pin.end), { day: 'numeric', month: 'long' });
}
const rubric = (kind) => RUBRICS.find((r) => r.kind === kind);
const middle = (meal) => Math.round((meal.kcal_min + meal.kcal_max) / 2);
const kcalHidden = (meal) => meal.kcal_min === null || !!meal.kcal_hidden;
const kcalText = (meal) => (kcalHidden(meal) ? 'калории скрыты' : '~' + number(middle(meal)) + ' ккал');
const isMayor = (id) => !!(state.home && state.home.mayor && state.home.mayor.id === id);
const isMyName = (name) => !!state.me && name === state.me.name;
const visibleIds = (ids) => ids.filter((id) => !state.hidden[id] && state.known[id]);

const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const APP_TAG = 'app=' + (STANDALONE ? 'home' : 'tab');
const tagged = (path) => path + (path.includes('?') ? '&' : '?') + APP_TAG;

function api(path, body, keepalive) {
  if (closed(Date.now())) {
    location.reload();
    return new Promise(() => {});
  }
  const headers = { 'content-type': 'application/json' };
  if (session) headers.authorization = 'Session ' + session;
  return fetch(API + tagged(path), { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!keepalive })
    .then((res) => res.json().catch(() => null).then((data) => {
      if (res.status === 401 && session) signOut();
      if (!res.ok) throw Object.assign(new Error((data && data.error) || 'Сервер не ответил. Попробуй ещё раз.'), { status: res.status });
      if (!data || typeof data !== 'object') throw new Error('Сервер ответил что-то странное. Попробуй ещё раз.');
      return data;
    }), () => { throw new Error('Нет связи с сервером. Попробуй ещё раз.'); });
}
const lostAccess = (err) => { if (err.status === 403) check(); };

const LOGIN_UNAVAILABLE = 'Вход через Telegram не загрузился. Попробуй другую сеть или браузер.';

function loadScript() {
  if (typeof window.Telegram?.Login?.auth === 'function') return Promise.resolve();
  if (scriptReady) return scriptReady;

  scriptReady = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const finish = (ok) => {
      clearTimeout(timer);
      s.onload = s.onerror = null;
      if (ok) {
        scriptFailed = false;
        resolve();
      } else {
        s.remove();
        scriptReady = null;
        scriptFailed = true;
        reject(new Error(LOGIN_UNAVAILABLE));
      }
    };
    const timer = setTimeout(() => finish(false), 10000);
    s.src = LOGIN_SCRIPT;
    s.async = true;
    s.onload = () => finish(typeof window.Telegram?.Login?.auth === 'function');
    s.onerror = () => finish(false);
    document.head.appendChild(s);
  });
  return scriptReady;
}
function prepare() {
  if (!clientId) api('/config').then((c) => {
    clientId = c.client_id;
    vapidKey = c.vapid || null;
    if (c.bot) set({ bot: c.bot });
  }, () => {});
  return loadScript().then(() => true, () => false);
}
const welcome = () => 'Фоткаешь еду, нейросеть считает калории. Только для подписчиков ' + CHANNEL + '.';
const showGate = (text, recheck) => set({ phase: 'gate', gate: { text, recheck, note: '' } });
function applyState(s) {
  if (s.eligible === 'ok') {
    const me = { id: s.id, name: s.name || 'кто-то', avatar: s.avatar || '' };
    set((st) => ({ phase: 'app', me, who: Object.assign({}, st.who, { [me.id]: { name: me.name, avatar: me.avatar } }) }));
    refreshHome();
    checkPush();
    openPendingLink();
    return;
  }
  if (s.eligible === 'not_subscribed') return showGate((s.name || 'Эй') + ', сначала подпишись на ' + CHANNEL + '.', true);
  if (s.eligible === 'telegram_down') return showGate('Telegram не ответил, подписку проверить не вышло.', true);
  showGate('Калории пока не подключены.', false);
}
function check() {
  if (!session) return showGate(welcome(), false);
  api('/me').then(applyState, (err) => { if (session) showGate(err.message, true); });
}
function signOut() {
  finishToast();
  flushEdit();
  session = '';
  localStorage.removeItem(SESSION_KEY);
  homeTurn += 1;
  closeMany(state.layers.length - (isOpen('lastcall') ? 1 : 0));
  set({ me: null, home: null, known: {}, hidden: {}, pending: null, people: {}, board: null, story: null, editing: null, phase: 'gate', gate: { text: welcome(), recheck: false, note: '' } });
}
const gateNote = (note) => set((s) => ({ gate: Object.assign({}, s.gate, { note }) }));
function login() {
  if (typeof window.Telegram?.Login?.auth !== 'function' || !clientId) {
    gateNote(scriptFailed ? LOGIN_UNAVAILABLE : 'Готовим вход через Telegram…');
    prepare().then((ready) => {
      if (state.phase !== 'gate' || session) return;
      gateNote(ready ? (clientId ? 'Telegram загрузился, нажми ещё раз.' :
        'Вход ещё не готов. Попробуй через пару секунд.') : LOGIN_UNAVAILABLE);
    });
    return;
  }
  Telegram.Login.auth({ client_id: Number(clientId), scope: ['profile'] }, (data) => {
    if (!data || data.error || !data.id_token) return gateNote(data && data.error ? 'Вход не удался: ' + data.error : 'Вход отменён.');
    api('/login', { id_token: data.id_token }).then((s) => {
      session = s.session;
      localStorage.setItem(SESSION_KEY, session);
      applyState(s);
    }, (err) => gateNote(err.message));
  });
}

const topKind = () => (state.layers.length ? state.layers[state.layers.length - 1].kind : '');
const subScreen = () => state.layers.filter((l) => SCREENS.includes(l.kind)).pop() || null;
const topDialog = () => state.layers.map((l) => l.kind).filter((k) => DIALOGS.includes(k)).pop() || '';
const isOpen = (kind) => state.layers.some((l) => l.kind === kind);
function rememberScroll(next) {
  if (!subScreen() && SCREENS.includes(next)) savedScroll = scrollY;
}
const hashOf = (kind, id) => (kind === 'post' && id ? '#p' + id : '#' + kind);
function openLayer(kind, id) {
  rememberScroll(kind);
  const layers = state.layers.concat({ kind, id });
  history.pushState({ kal: kind, depth: layers.length }, '', hashOf(kind, id));
  set({ layers });
}
function swapLayer(kind, id) {
  rememberScroll(kind);
  const layers = state.layers.slice(0, -1).concat({ kind, id });
  dropLayers(state.layers.slice(-1));
  history.replaceState({ kal: kind, depth: layers.length }, '', hashOf(kind, id));
  set({ layers });
}
function dropLayers(removed) {
  const kinds = removed.map((l) => l.kind);
  if (kinds.includes('edit')) { flushEdit(); set({ editing: null }); }
  if (kinds.includes('story')) set({ story: null });
  if (kinds.includes('say')) set({ saying: null });
  if (kinds.includes('post')) set({ highlight: null });
  const call = removed.find((l) => l.kind === 'lastcall');
  if (call) rememberLastCall(call.id);
}
function popTo(depth) {
  if (state.layers.length <= depth) return;
  dropLayers(state.layers.slice(depth));
  set({ layers: state.layers.slice(0, depth) });
  openPendingLink();
}
function goBack(count) {
  leaving = true;
  history.go(-count);
}
function closeLayer(kind) {
  if (leaving || topKind() !== kind) return;
  if (history.state && history.state.kal === kind) goBack(1);
  else popTo(state.layers.length - 1);
}
function closeMany(count) {
  if (!count || leaving) return;
  if (history.state && history.state.kal === topKind()) goBack(count);
  else popTo(state.layers.length - count);
}
function closeOverlays() {
  let count = 0;
  for (let i = state.layers.length - 1; i >= 0 && DIALOGS.includes(state.layers[i].kind); i--) count += 1;
  closeMany(count);
}

function merge(known, who, meal) {
  known[meal.id] = Object.assign({}, known[meal.id], meal);
  who[meal.author] = { name: meal.name, avatar: meal.avatar };
  return meal.id;
}
function remember(meals) {
  const known = Object.assign({}, state.known), who = Object.assign({}, state.who);
  const ids = [].concat(meals).map((m) => merge(known, who, m));
  set({ known, who });
  return ids;
}
const atTop = () => scrollY < TOP_PX && !subScreen();
const newestFirst = (a, b) => b - a;
function showIncoming() {
  if (!state.incoming.length || !state.home) return;
  set((s) => ({ incoming: [], home: Object.assign({}, s.home, { meals: s.incoming.concat(s.home.meals.filter((id) => !s.incoming.includes(id))).sort(newestFirst) }) }));
}
const appBadge = (n) => {
  if (!('setAppBadge' in navigator)) return;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
};
function noteUnread(n) {
  if (typeof n !== 'number') return;
  if (n !== state.unread) set({ unread: n });
  appBadge(n);
}
function refreshHome(live) {
  const turn = ++homeTurn;
  return api('/feed').then((data) => {
    if (turn !== homeTurn) return;
    noteUnread(data.unread);
    const known = Object.assign({}, state.known), who = Object.assign({}, state.who);
    const keep = (m) => merge(known, who, m);
    let meals = data.meals.map(keep), days = data.days, more = data.more;
    const freshList = (data.fresh || []).map((p) => {
      who[p.id] = { name: p.name, avatar: p.avatar };
      return { id: p.id, name: p.name, avatar: p.avatar, streak: p.streak, meals: p.meals.map(keep) };
    });
    const pins = {};
    RUBRICS.forEach((r) => {
      const pin = data.pins && data.pins[r.kind];
      pins[r.kind] = pin ? { start: pin.start, end: pin.end, meal: pin.meal ? keep(pin.meal) : null } : null;
    });
    if (data.mayor) who[data.mayor.id] = { name: data.mayor.name, avatar: data.mayor.avatar };
    const old = state.home;
    if (live && old && meals.length && !atTop()) {
      const oldest = meals[meals.length - 1], fresh = meals;
      const added = fresh.filter((id) => !old.meals.includes(id));
      const keys = days.map((d) => d.start);
      refreshedAt = Date.now();
      set((st) => ({
        known, who,
        incoming: st.incoming.filter((id) => fresh.includes(id)).concat(added.filter((id) => !st.incoming.includes(id))).sort(newestFirst),
        home: { meals: old.meals.filter((id) => id < oldest || fresh.includes(id)), days: days.concat(old.days.filter((d) => !keys.includes(d.start))), more: old.more, fresh: freshList, pins, mayor: data.mayor || null },
      }));
      return;
    }
    if (old && old.meals.length > meals.length && meals.length) {
      const oldest = meals[meals.length - 1], keys = days.map((d) => d.start);
      const older = old.meals.filter((id) => id < oldest);
      if (older.length) {
        meals = meals.concat(older);
        days = days.concat(old.days.filter((d) => !keys.includes(d.start)));
        more = old.more;
      }
    }
    refreshedAt = Date.now();
    set({ known, who, incoming: [], home: { meals, days, more, fresh: freshList, pins, mayor: data.mayor || null } });
  }, lostAccess);
}
function loadMore() {
  const home = state.home, turn = ++homeTurn;
  set({ loadingMore: true });
  api('/feed?before=' + home.meals[home.meals.length - 1]).then((data) => {
    set({ loadingMore: false });
    if (turn !== homeTurn) return;
    const ids = remember(data.meals), keys = data.days.map((d) => d.start);
    set((s) => ({ home: Object.assign({}, s.home, { meals: s.home.meals.concat(ids), days: s.home.days.filter((d) => !keys.includes(d.start)).concat(data.days), more: data.more }) }));
  }, (err) => { set({ loadingMore: false }); toast(err.message); });
}
function loadPerson(id) {
  const turn = (personTurns[id] || 0) + 1;
  personTurns[id] = turn;
  api('/person?id=' + id).then((p) => {
    if (personTurns[id] !== turn) return;
    const ids = remember(p.meals);
    set((s) => ({ people: Object.assign({}, s.people, { [id]: Object.assign({}, p, { meals: ids }) }), who: Object.assign({}, s.who, { [id]: { name: p.name, avatar: p.avatar } }) }));
  }, (err) => {
    if (personTurns[id] !== turn) return;
    set((s) => ({ people: Object.assign({}, s.people, { [id]: Object.assign({}, s.people[id], { error: err.message }) }) }));
    lostAccess(err);
  });
}
function loadBoard() {
  api('/top').then((data) => {
    const who = Object.assign({}, state.who);
    data.week.concat(data.all).forEach((r) => { who[r.id] = { name: r.name, avatar: r.avatar }; });
    set({ board: data, who });
  }, lostAccess);
}
function afterChange() {
  refreshHome();
  const sub = subScreen();
  if (sub && sub.kind === 'person') loadPerson(sub.id);
  if (state.board) loadBoard();
}

function openPerson(id) {
  const top = topKind(), sub = subScreen();
  if (top === 'post' && sub && sub.kind === 'person' && sub.id === id) return closeLayer('post');
  if (state.people[id] && state.people[id].error) set((s) => ({ people: Object.assign({}, s.people, { [id]: null }) }));
  loadPerson(id);
  if (top === 'post' || top === 'story' || top === 'person') swapLayer('person', id);
  else openLayer('person', id);
}
function openBoard() {
  if (topKind() === 'board') return;
  openLayer('board');
  loadBoard();
}
function openSettings() {
  if (topKind() === 'settings') return;
  openLayer('settings');
  api('/settings').then((r) => set({ settings: r }), (err) => toast(err.message));
  checkPush().then(syncPush);
}
function setFlag(flag, on) {
  const before = state.settings;
  if (!before) return;
  set({ settings: Object.assign({}, before, { [flag]: on }) });
  api('/settings', { [flag]: on }).then((r) => {
    set({ settings: r });
    afterChange();
  }, (err) => { set({ settings: before }); toast(err.message); });
}
function showPostById(id) {
  if (state.known[id]) return openPost(id);
  api('/post?id=' + id).then((meal) => { remember(meal); openPost(id); }, (err) => toast(err.message));
}
function openPendingLink() {
  if (!pendingLink || !state.me || isOpen('lastcall')) return;
  const link = pendingLink;
  pendingLink = '';
  openLink(link);
}
function openLink(hash) {
  const post = /#p(\d+)$/.exec(hash || '');
  if (post) return showPostById(Number(post[1]));
  if (/#board$/.test(hash || '')) openBoard();
  if (/#inbox$/.test(hash || '')) openInbox();
}
function loadInbox(live) {
  return api('/inbox').then((r) => {
    const who = Object.assign({}, state.who);
    r.items.forEach((i) => { if (i.author) who[i.author] = { name: i.name, avatar: i.avatar }; });
    const kept = live && state.inbox ? state.inbox.fresh : [];
    const fresh = kept.concat(r.items.filter((i) => i.unread && !kept.includes(i.id)).map((i) => i.id));
    set({ who, inbox: { items: r.items, fresh } });
    noteUnread(r.unread);
    if (r.items.length && r.unread) api('/inbox/seen', { at: r.items[0].at }).then((seen) => noteUnread(seen.unread), () => {});
  }, (err) => {
    set((s) => ({ inbox: Object.assign({ items: [], fresh: [] }, s.inbox, { error: err.message }) }));
    lostAccess(err);
  });
}
function openInbox() {
  if (topKind() === 'inbox') return;
  set({ inbox: null });
  openLayer('inbox');
  loadInbox();
  checkPush();
}
function openInboxItem(item) {
  if (item.kind === 'mayor') return openBoard();
  set({ highlight: item.comment || null });
  showPostById(item.meal);
}
const permDate = (t) => new Date(t + ZONE_MS);
const festive = (t) => {
  const d = permDate(t), month = d.getUTCMonth(), day = d.getUTCDate();
  return (month === 11 && day >= 14) || (month === 0 && day <= 12);
};
const newYearsEve = (t) => permDate(t).getUTCMonth() === 11 && permDate(t).getUTCDate() === 31;
const closed = (t) => t >= CLOSES_AT;
const lastCallKind = (t) => (t >= NEW_YEAR ? 'last' : newYearsEve(t) ? 'tonight' : 'supper');
const lastCallMark = (kind) => CLOSES_AT + ':' + kind;
function openLastCall() {
  const kind = lastCallKind(Date.now());
  if (localStorage.getItem(LAST_CALL_KEY) !== lastCallMark(kind)) openLayer('lastcall', kind);
}
function rememberLastCall(kind) {
  try { localStorage.setItem(LAST_CALL_KEY, lastCallMark(kind)); } catch (e) {}
}
function openPost(id) {
  set({ viewing: { id }, picking: null });
  if (topKind() !== 'post') return openLayer('post', id);
  set({ layers: state.layers.slice(0, -1).concat({ kind: 'post', id }) });
  history.replaceState(history.state, '', hashOf('post', id));
}
function sharePost(id) {
  const url = location.origin + location.pathname + hashOf('post', id);
  if (navigator.share) return navigator.share({ url }).catch(() => {});
  Promise.resolve().then(() => navigator.clipboard.writeText(url)).then(() => toast('Ссылка скопирована'), () => toast('Не получилось скопировать ссылку'));
}
const rubberband = (over, size) => (over * size * RUBBER) / (size + RUBBER * Math.abs(over));
const projected = (velocity) => ((velocity / 1000) * DECELERATION) / (1 - DECELERATION);
const shownOffset = (el) => {
  const t = getComputedStyle(el).transform;
  return t && t !== 'none' ? new DOMMatrixReadOnly(t).m41 : 0;
};

function react(id, kind) {
  const meal = state.known[id];
  const was = (meal && meal.reaction) || null;
  if (!meal || meal.mine || was === kind) return;
  const before = { likes: meal.likes, liked: meal.liked, reaction: was, kinds: meal.kinds, likers: meal.likers };
  const turn = (reactTurns[id] || 0) + 1;
  reactTurns[id] = turn;
  const kinds = Object.assign({}, meal.kinds);
  if (was) kinds[was] -= 1;
  if (!kinds[was]) delete kinds[was];
  if (kind) kinds[kind] = (kinds[kind] || 0) + 1;
  const others = (meal.likers || []).filter((n) => !isMyName(n));
  const likers = !kind ? others : was ? meal.likers : [state.me.name].concat(others).slice(0, 2);
  remember(Object.assign({}, meal, { reaction: kind, liked: !!kind, likes: meal.likes + (kind ? 1 : 0) - (was ? 1 : 0), kinds, likers }));
  api('/like', { id, kind }).then((r) => {
    if (reactTurns[id] === turn) remember(r);
  }, (err) => {
    if (reactTurns[id] !== turn) return;
    remember(Object.assign({}, state.known[id], before));
    toast(err.message);
  });
}

function keepThread(id, list) {
  set((s) => {
    const meal = s.known[id];
    const known = meal && meal.comments !== list.length ? Object.assign({}, s.known, { [id]: Object.assign({}, meal, { comments: list.length }) }) : s.known;
    return { known, threads: Object.assign({}, s.threads, { [id]: Object.assign({}, s.threads[id], { list }) }) };
  });
}
function loadThread(id) {
  const turn = (threadTurns[id] || 0) + 1;
  threadTurns[id] = turn;
  api('/comments?meal=' + id).then((r) => { if (threadTurns[id] === turn) keepThread(id, r.comments); }, () => {});
}
function openSay(meal, replyTo) {
  const start = replyTo ? '@' + replyTo.name + ' ' : '';
  const picked = replyTo ? [{ id: replyTo.author, name: replyTo.name }] : [];
  set({ saying: { meal, replyTo: replyTo || null, busy: false, note: '', start, text: start, caret: start.length, picked } });
  openLayer('say');
}
function sendComment(text) {
  const say = state.saying;
  if (!say || say.busy) return;
  if (!text) return set({ saying: Object.assign({}, say, { note: 'Напиши хоть что-нибудь.' }) });
  set({ saying: Object.assign({}, say, { busy: true, note: '' }) });
  const mentions = say.picked.filter((p) => text.includes('@' + p.name)).map((p) => p.id);
  api('/comment', { meal: say.meal, text, parent: say.replyTo ? say.replyTo.id : null, mentions }).then((r) => {
    keepThread(say.meal, r.comments);
    closeLayer('say');
  }, (err) => {
    set((s) => (s.saying ? { saying: Object.assign({}, s.saying, { busy: false, note: err.message }) } : {}));
    lostAccess(err);
  });
}
function removeComment(id, meal) {
  api('/uncomment', { id }).then((r) => { keepThread(meal, r.comments); toast('Комментарий удалён'); }, (err) => toast(err.message));
}

const partsOf = (meal) => meal.detail.items.map((i) => ({ base: i.base, grams: i.grams }));
const stepOf = (grams) => Math.max(5, Math.round(grams / 10 / 5) * 5);
function openEdit(id) {
  const meal = state.known[id];
  if (!meal || !meal.detail) return;
  set({ editing: { id, parts: partsOf(meal), note: '', busy: false, waiting: false } });
  openLayer('edit');
}
function portionOf(base, parts) {
  const hit = PORTIONS.find((p) => parts.length === base.length && parts.every((part) => part.grams === Math.max(1, Math.round(base[part.base].grams * p[0]))));
  return hit ? hit[0] : null;
}
function setParts(parts) {
  const e = state.editing;
  if (!e || e.busy) return;
  const sorted = parts.slice().sort((a, b) => a.base - b.base);
  outbox = { id: e.id, parts: sorted };
  clearTimeout(editTimer);
  editTimer = setTimeout(() => { editTimer = 0; sendEdit(); }, EDIT_DEBOUNCE_MS);
  set({ editing: Object.assign({}, e, { parts: sorted, note: '', waiting: true }) });
}
function sendEdit(keepalive) {
  if (editInflight || !outbox) return;
  const { id, parts } = outbox;
  outbox = null;
  editInflight = true;
  const settled = () => {
    editInflight = false;
    if (outbox && !editTimer) sendEdit(keepalive);
  };
  api('/edit', { id, parts }, keepalive).then((r) => {
    remember(r.post);
    const cur = state.editing;
    if (cur && cur.id === id && !outbox) set({ editing: Object.assign({}, cur, { parts: partsOf(state.known[id]), waiting: false }) });
    settled();
  }, (err) => {
    const cur = state.editing;
    if (!cur || cur.id !== id) toast(err.message);
    else set({ editing: Object.assign({}, cur, { parts: outbox ? cur.parts : partsOf(state.known[id]), note: err.message, waiting: !!outbox }) });
    settled();
  });
}
function flushEdit(keepalive) {
  clearTimeout(editTimer);
  editTimer = 0;
  sendEdit(keepalive);
}
function openAsk() {
  const e = state.editing;
  if (!e || e.busy) return;
  set({ editing: Object.assign({}, e, { askNote: '' }) });
  openLayer('ask');
}
function recount(text) {
  const e = state.editing;
  if (!e || e.busy) return;
  if (!text) return set({ editing: Object.assign({}, e, { askNote: 'Напиши, что на фото.' }) });
  flushEdit();
  set({ editing: Object.assign({}, e, { busy: true, askNote: '' }) });
  api('/fix', { id: e.id, note: text }).then((r) => {
    remember(r.post);
    const cur = state.editing;
    if (!cur || cur.id !== e.id) return;
    set({ editing: Object.assign({}, cur, { busy: false, waiting: false, parts: partsOf(state.known[e.id]), note: 'Пересчитано. Осталось оценок на сегодня: ' + r.left }) });
    closeLayer('ask');
  }, (err) => {
    const cur = state.editing;
    if (!cur || cur.id !== e.id) return toast(err.message);
    set({ editing: Object.assign({}, cur, { busy: false, askNote: err.message }) });
    lostAccess(err);
  });
}

function toast(text, action, ms, onAction, onExpire) {
  finishToast();
  const duration = ms || 4000, timers = { expire: onExpire, timer: 0, tick: 0 };
  toastTimers = timers;
  const press = () => {
    if (toastTimers !== timers) return;
    clearTimeout(timers.timer);
    clearInterval(timers.tick);
    toastTimers = null;
    set({ toast: null });
    onAction();
  };
  set({ toast: { text, action: action || '', left: Math.round(duration / 1000), press: action ? press : null, born: Date.now() } });
  if (action) timers.tick = setInterval(() => set((s) => (s.toast ? { toast: Object.assign({}, s.toast, { left: Math.max(0, s.toast.left - 1) }) } : {})), 1000);
  timers.timer = setTimeout(finishToast, duration);
}
function finishToast() {
  const timers = toastTimers;
  if (!timers) return;
  toastTimers = null;
  clearTimeout(timers.timer);
  clearInterval(timers.tick);
  set({ toast: null });
  if (timers.expire) timers.expire();
}
const hide = (id, on) => set((s) => {
  const hidden = Object.assign({}, s.hidden);
  if (on) hidden[id] = true;
  else delete hidden[id];
  return { hidden };
});
const forget = (id) => set((s) => {
  const known = Object.assign({}, s.known);
  delete known[id];
  return { known };
});
function removePost(id) {
  if (state.hidden[id]) return;
  if (state.editing && state.editing.id === id) flushEdit();
  closeOverlays();
  hide(id, true);
  toast('Пост удалён', 'Вернуть', UNDO_DELETE_MS, () => hide(id, false), () => {
    api('/delete', { id }, true).then(() => { forget(id); afterChange(); }, (err) => {
      hide(id, false);
      toast(err.message);
    });
  });
}

function shrink(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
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
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(UNREADABLE)); };
    img.src = url;
  });
}
function withMyPost(home, meal) {
  const start = home.days.length && dayKey(home.days[0].start) === dayKey(meal.at) ? home.days[0] : null;
  const ateToday = home.meals.some((id) => state.known[id] && state.known[id].mine && id !== meal.id && dayKey(state.known[id].at) === dayKey(meal.at));
  const today = start ? Object.assign({}, start, { meals: start.meals + 1, people: start.people + (ateToday ? 0 : 1), kcal: start.kcal + middle(meal) })
    : { start: meal.at, meals: 1, people: 1, kcal: middle(meal) };
  const mine = home.fresh.find((p) => p.id === meal.author);
  const fresh = [{ id: meal.author, name: mine ? mine.name : state.me.name, avatar: mine ? mine.avatar : state.me.avatar, meals: (mine ? mine.meals : []).concat(meal.id) }]
    .concat(home.fresh.filter((p) => p.id !== meal.author));
  return Object.assign({}, home, { meals: [meal.id].concat(home.meals.filter((x) => x !== meal.id)), days: [today].concat(start ? home.days.slice(1) : home.days), fresh });
}
function addMeal(files) {
  finishToast();
  let preview = '';
  Promise.all(files.map(shrink))
    .then((images) => {
      preview = images[0];
      closeMany(state.layers.length);
      set({ pending: { preview, count: images.length } });
      scrollTo({ top: 0, behavior: 'smooth' });
      return api('/estimate', images.length > 1 ? { images } : { image: images[0] });
    })
    .then((r) => {
      if (!r.post) {
        set({ pending: null });
        return toast('Еды не нашёл. МВД Добрянки тоже ничего не нашло.');
      }
      const [id] = remember(Object.assign({}, r.post, { preview }));
      set((s) => ({ pending: null, home: s.home ? withMyPost(s.home, state.known[id]) : s.home }));
      toast('Опубликовано: ' + kcalText(r.post), 'Отменить', UNDO_POST_MS, () => {
        hide(id, true);
        api('/delete', { id }).then(() => { forget(id); afterChange(); }, (err) => {
          hide(id, false);
          toast(err.message);
        });
      });
      afterChange();
    })
    .catch((err) => {
      set({ pending: null });
      toast(err.message || 'Что-то сломалось. Попробуй ещё раз.');
      lostAccess(err);
    });
}

const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
const currentSubscription = () => navigator.serviceWorker.getRegistration().then((reg) => (reg ? reg.pushManager.getSubscription() : null));
function checkPush() {
  const settle = (push, sub) => { set({ push }); return sub; };
  if (!canPush()) return Promise.resolve(settle(IOS && !STANDALONE ? 'install' : 'unsupported', null));
  if (Notification.permission === 'denied') return Promise.resolve(settle('denied', null));
  return currentSubscription().then((sub) => settle(sub ? 'on' : 'off', sub), () => settle('off', null));
}
const syncPush = (sub) => { if (sub) api('/push', sub.toJSON()).catch(() => {}); };
function enablePush() {
  if (!vapidKey) {
    prepare();
    toast('Секунду, уведомления ещё грузятся.');
    return Promise.resolve();
  }
  set({ push: 'busy' });
  return Notification.requestPermission().then((permission) => {
    if (permission !== 'granted') return set({ push: permission === 'denied' ? 'denied' : 'off' });
    return navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription().then((old) => old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) })))
      .then((sub) => api('/push', sub.toJSON()))
      .then(() => set({ push: 'on' }));
  }).catch((err) => {
    set({ push: 'off' });
    toast(err.message || 'Не получилось включить уведомления.');
  });
}
function disablePush() {
  set({ push: 'busy' });
  currentSubscription().then((sub) => {
    if (!sub) return null;
    const endpoint = sub.endpoint;
    return sub.unsubscribe().then(() => api('/unpush', { endpoint }));
  }).then(() => { set({ push: 'off' }); hideNudge(); }, (err) => { set({ push: 'on' }); toast(err.message); });
}
function hideNudge() {
  try { localStorage.setItem(NUDGE_KEY, '1'); } catch (e) {}
  set({ nudgeHidden: true });
}
function enableFromNudge() {
  enablePush().then(() => {
    if (state.push === 'on') toast('Уведомления включены');
    if (state.push === 'denied') toast(PUSH_HINTS.denied);
  });
}
function leave() {
  const lookup = canPush() ? currentSubscription().catch(() => null) : Promise.resolve(null);
  lookup.then((sub) => {
    if (sub) {
      api('/unpush', { endpoint: sub.endpoint }, true).catch(() => {});
      sub.unsubscribe().catch(() => {});
    }
    signOut();
  });
}
function forgetAll() {
  if (state.forgetting) return;
  set({ forgetting: true, forgetNote: '' });
  api('/forget', {}).then(() => {
    if (canPush()) currentSubscription().then((sub) => sub && sub.unsubscribe()).catch(() => {});
    set({ forgetting: false });
    signOut();
    gateNote('Все твои данные удалены.');
  }, (err) => set({ forgetting: false, forgetNote: err.message }));
}

function seenMarks() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; }
}
function markSeen(id, at) {
  const marks = seenMarks();
  if ((marks[id] || 0) >= at) return;
  marks[id] = at;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(marks)); } catch (e) {}
}
function freshPeople() {
  return ((state.home && state.home.fresh) || []).map((p) => {
    const meals = visibleIds(p.meals);
    return { id: p.id, name: p.name, avatar: p.avatar, streak: p.streak, meals, at: meals.length ? state.known[meals[meals.length - 1]].at : 0 };
  }).filter((p) => p.meals.length).sort((a, b) => b.at - a.at);
}
function firstUnseen(p) {
  const seen = seenMarks()[p.id] || 0;
  const i = p.meals.findIndex((id) => state.known[id].at > seen);
  return i < 0 ? 0 : i;
}
const warmed = new Set();
function warmStory(s) {
  [[s.p, s.i + 1], [s.p, s.i - 1], [s.p + 1, 'first'], [s.p - 1, 'first'], [s.p - 1, 'last']].forEach(([p, i]) => {
    const person = s.people[p];
    if (!person) return;
    const id = person.meals[i === 'first' ? firstUnseen(person) : i === 'last' ? person.meals.length - 1 : i], meal = id && state.known[id];
    if (!meal || !meal.photo || warmed.has(meal.photo)) return;
    warmed.add(meal.photo);
    const img = new Image();
    img.decoding = 'async';
    img.src = ORIGIN + meal.photo;
  });
}
function openStory(index) {
  const people = freshPeople();
  if (!people[index]) return;
  set({ story: { people, p: index, i: firstUnseen(people[index]), held: false, away: document.hidden } });
  openLayer('story');
}
function showStory(p, i, step) {
  const s = state.story;
  if (!s) return;
  const people = s.people;
  if (p >= people.length) return closeLayer('story');
  if (p < 0) { p = 0; i = 0; step = 1; }
  if (i < 0) {
    if (p === 0) { i = 0; step = 1; } else { p -= 1; i = people[p].meals.length - 1; }
  }
  if (i >= people[p].meals.length) return showStory(p + 1, p + 1 < people.length ? firstUnseen(people[p + 1]) : 0, 1);
  const id = people[p].meals[i];
  if (state.hidden[id] || !state.known[id]) return showStory(p, i + step, step);
  set({ story: Object.assign({}, s, { p, i }) });
}

function Icon({ name, cls }) {
  return html`<svg class=${'ic' + (cls ? ' ' + cls : '')} aria-hidden="true"><use href=${'#i-' + name} /></svg>`;
}
function useReady(src) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const img = ref.current;
    setReady(!!(img && img.complete && img.naturalWidth));
  }, [src]);
  return [ref, ready, () => setReady(true)];
}
function Photo({ src, alt, lazy }) {
  const [ref, ready, done] = useReady(src);
  return html`<img ref=${ref} class=${ready ? 'ready' : ''} src=${src} alt=${alt || ''} decoding="async" loading=${lazy ? 'lazy' : 'eager'} onLoad=${done} onError=${done} />`;
}
function AvatarImg({ src, onBroken }) {
  const [ref, ready, done] = useReady(src);
  return html`<img ref=${ref} class=${ready ? 'ready' : ''} src=${src} alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer" onLoad=${done} onError=${onBroken} />`;
}
function Avatar({ name, src, crowned }) {
  const [broken, setBroken] = useState('');
  const letter = (String(name || '?').trim().charAt(0) || '?').toUpperCase();
  return html`<span class="ava">${letter}${src && broken !== src ? html`<${AvatarImg} src=${ORIGIN + src} onBroken=${() => setBroken(src)} />` : null}${crowned ? html`<${Icon} name="crown" cls="crown" />` : null}</span>`;
}

function Tile({ id, withAuthor, label }) {
  const meal = state.known[id];
  const shots = (meal.photos || []).length;
  const aria = meal.name + ', ' + kcalText(meal) + ', ' + meal.items.join(', ') + (shots > 1 ? ', фото: ' + shots : '') + (meal.likes ? ', реакций: ' + meal.likes : '') + (meal.comments ? ', комментариев: ' + meal.comments : '');
  const pin = label ? html`<span class="tile-label"><${Icon} name="pin" /><span>${label}</span></span>`
    : (meal.wins || []).length ? html`<span class="tile-pin"><${Icon} name="pin" /></span>` : null;
  return html`<button type="button" class=${'tile' + (meal.mine ? ' mine' : '')} aria-label=${label ? label + ': ' + aria : aria} onClick=${() => openPost(id)}>
    ${meal.preview ? html`<img class="preview" src=${meal.preview} alt="" />` : null}
    <${Photo} src=${ORIGIN + meal.photo} lazy=${true} />
    ${withAuthor ? html`<span class="tile-who" aria-label=${'Досье: ' + meal.name} onClick=${(e) => { e.stopPropagation(); openPerson(meal.author); }}><${Avatar} name=${meal.name} src=${meal.avatar} crowned=${isMayor(meal.author)} /></span>` : null}
    ${pin}
    ${shots > 1 ? html`<span class="tile-many"><${Icon} name="layers" /></span>` : null}
    ${meal.likes || meal.comments ? html`<span class="tile-social">${meal.likes ? html`<span><${Icon} name="heart" />${number(meal.likes)}</span>` : null}${meal.comments ? html`<span><${Icon} name="message-circle" />${number(meal.comments)}</span>` : null}</span>` : null}
    ${kcalHidden(meal) ? null : html`<span class="tile-kcal">${number(middle(meal))}</span>`}
  </button>`;
}
function Ghosts({ count }) {
  return html`<div class="grid">${Array.from({ length: count }, (_, i) => html`<span key=${i} class="tile ghost"></span>`)}</div>`;
}

function Bar() {
  const sub = state.phase === 'app' ? subScreen() : null, signedIn = state.phase === 'app' && !!state.me;
  let title = '';
  if (sub) title = sub.kind === 'board' ? 'Обжоры' : sub.kind === 'settings' ? 'Настройки' : sub.kind === 'inbox' ? 'Уведомления' : ((state.people[sub.id] && state.people[sub.id].name) || (state.who[sub.id] && state.who[sub.id].name) || '');
  const ownPage = !!sub && sub.kind === 'person' && signedIn && sub.id === state.me.id;
  return html`<header class="bar"><div class="bar-in">
    ${sub ? html`<button type="button" id="backBtn" class="icon-btn back" aria-label="Назад" onClick=${() => closeLayer(sub.kind)}><${Icon} name="chevron-left" /></button><h1 id="barTitle" class="bar-title">${title}</h1>`
      : html`<button type="button" id="logo" class="logo" aria-label="КАЛории, наверх" onClick=${() => scrollTo({ top: 0, behavior: 'smooth' })}><b>КАЛ</b>ории</button>`}
    ${ownPage ? html`<div class="bar-acts"><button type="button" id="settingsBtn" class="icon-btn" aria-label="Настройки" onClick=${openSettings}><${Icon} name="settings" /></button></div>` : null}
    ${signedIn && !sub ? html`<div class="bar-acts">
      <button type="button" id="inboxBtn" class="icon-btn" aria-label=${'Уведомления' + (state.unread ? ', новых: ' + state.unread : '')} onClick=${openInbox}><${Icon} name="bell" />${state.unread ? html`<span class="count">${state.unread > 9 ? '9+' : state.unread}</span>` : null}</button>
      <button type="button" id="boardBtn" class="icon-btn" aria-label="Обжоры" onClick=${openBoard}><${Icon} name="crown" /></button>
      <button type="button" id="meBtn" class="me-btn" aria-label="Моё досье" onClick=${() => openPerson(state.me.id)}><${Avatar} name=${state.me.name} src=${state.me.avatar} /></button>
    </div>` : null}
  </div></header>`;
}

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function openBotLogin() {
  if (botSecret) return;
  botSecret = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botSecret))));
  set((st) => ({ botLink: 'tg://resolve?domain=' + st.bot + '&start=kal_' + challenge, gate: Object.assign({}, st.gate, { note: '' }) }));
}
function enterBotCode(e) {
  e.preventDefault();
  const code = String(new FormData(e.currentTarget).get('code') || '').replace(/\D/g, '');
  if (!BOT_CODE.test(code)) return gateNote('В коде шесть цифр.');
  if (state.botBusy) return;
  set({ botBusy: true });
  api('/bot/login', { secret: botSecret, code }).then((s) => {
    botSecret = '';
    session = s.session;
    localStorage.setItem(SESSION_KEY, session);
    set({ botLink: '', botBusy: false });
    applyState(s);
  }, (err) => {
    set({ botBusy: false });
    gateNote(err.message);
  });
}
function BotLogin() {
  const start = state.botLink.slice(state.botLink.indexOf('start=') + 6);
  return html`<form class="bot-login" onSubmit=${enterBotCode}>
    <p>1. Открой бота и нажми «Запустить» — придёт код.</p>
    <a class="btn" href=${state.botLink}><${Icon} name="send" />Открыть бота</a>
    <p>2. Введи его здесь.</p>
    <div class="actions">
      <input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" spellcheck="false"
        placeholder="Код из бота" aria-label="Код из бота" required />
      <button type="submit" class="btn main" disabled=${state.botBusy}>Войти</button>
    </div>
    <p class="bot-manual">Бот не открылся? Напиши @${state.bot}: <code>/start ${start}</code></p>
  </form>`;
}

function Gate() {
  const g = state.gate;
  return html`<section id="gate" class="gate">
    <p class="gate-logo" aria-hidden="true"><b>КАЛ</b>ории</p>
    <p>${g.text}</p>
    <div class="actions">
      ${session ? null : html`<button type="button" class="btn main" onClick=${login}><${Icon} name="send" />Войти через Telegram</button>`}
      ${session || !state.bot || state.botLink ? null : html`<button type="button" class="btn" onClick=${openBotLogin}><${Icon} name="message-circle" />Войти через бота</button>`}
      ${g.recheck ? html`<button type="button" class="btn" onClick=${check}><${Icon} name="refresh-cw" />Проверить ещё раз</button>` : null}
      ${session ? html`<button type="button" class="btn" onClick=${signOut}><${Icon} name="log-out" />Выйти</button>` : null}
    </div>
    ${session || !state.botLink ? null : html`<${BotLogin} />`}
    <p class="gate-note" role="status">${g.note}</p>
  </section>`;
}

function Stories({ pick }) {
  const home = state.home, pending = !!state.pending;
  const add = html`<button type="button" key="add" class=${'story-btn add' + (pending ? ' busy' : '')} disabled=${pending}
    aria-label=${pending ? 'Нейросеть считает твою тарелку' : 'Я поел: добавить фото еды'} onClick=${pick}>
    <span class="ring"><span><${Icon} name="plus" /></span></span><b>${pending ? 'Считаю…' : 'Я поел'}</b><small>${BLANK}</small>
  </button>`;
  if (!home) {
    return html`<div id="stories" class="stories" aria-label="Кто ел за сутки">${add}${Array.from({ length: GHOST_PEOPLE }, (_, i) => html`<span key=${'g' + i} class="story-btn ghost"><span class="ring"></span><b>${BLANK}</b><small>${BLANK}</small></span>`)}</div>`;
  }
  const marks = seenMarks();
  return html`<div id="stories" class="stories" aria-label="Кто ел за сутки">${add}${freshPeople().map((p, index) => {
    const unseen = p.at > (marks[p.id] || 0), name = p.name;
    return html`<button type="button" key=${p.id} class="story-btn" onClick=${() => openStory(index)}
      aria-label=${name + ', ' + p.meals.length + ' ' + plural(p.meals.length, 'тарелка', 'тарелки', 'тарелок') + ' за сутки' + (unseen ? ', есть новое' : '')}>
      <span class=${'ring' + (unseen ? ' fresh' : '')}><${Avatar} name=${p.name} src=${p.avatar} crowned=${isMayor(p.id)} /></span>
      ${p.streak >= STORY_FLAME ? html`<span class="flame" aria-label=${p.streak + ' ' + plural(p.streak, 'день', 'дня', 'дней') + ' подряд'}><${Icon} name="flame" />${p.streak}</span>` : null}
      <b>${name}</b><small>${ago(p.at)}</small>
    </button>`;
  })}</div>`;
}
function Pins() {
  const home = state.home;
  return html`<section class="pins" aria-labelledby="pinsTitle">
    <div class="sec"><h2 id="pinsTitle"><${Icon} name="pin" />Лучшие</h2></div>
    <div id="pins" class="grid">${RUBRICS.map((r) => {
      if (!home) return html`<span key=${r.kind} class="tile ghost"></span>`;
      const pin = home.pins[r.kind], id = pin && pin.meal;
      if (!id || state.hidden[id] || !state.known[id]) {
        return html`<div key=${r.kind} class="pin-empty"><span><${Icon} name="pin" /><b>${r.title}</b>${pin ? revealText(r.kind, pin) : ''}</span></div>`;
      }
      return html`<${Tile} key=${r.kind} id=${id} label=${r.title} />`;
    })}</div>
  </section>`;
}
function DayMeta({ stats }) {
  const parts = [['utensils', stats.meals, plural(stats.meals, 'тарелка', 'тарелки', 'тарелок')], ['users', stats.people, plural(stats.people, 'человек', 'человека', 'человек')], ['flame', stats.kcal, 'ккал']];
  return html`<span class="meta">${parts.map((p) => html`<span key=${p[0]} class="num" aria-label=${number(p[1]) + ' ' + p[2]}><${Icon} name=${p[0]} /><span>${number(p[1])}</span></span>`)}</span>`;
}
function Feed() {
  const home = state.home;
  if (!home) return html`<div id="feed"><section class="day"><div class="sec"><h2>Сегодня</h2></div><${Ghosts} count=${GHOST_TILES} /></section></div>`;
  const groups = [], byKey = {}, today = dayKey(Date.now());
  if (state.pending) byKey[today] = groups[groups.push({ key: today, t: Date.now(), ids: [] }) - 1];
  visibleIds(state.home.meals).forEach((id) => {
    const key = dayKey(state.known[id].at);
    if (!byKey[key]) byKey[key] = groups[groups.push({ key, t: state.known[id].at, ids: [] }) - 1];
    byKey[key].ids.push(id);
  });
  if (!groups.length) return html`<div id="feed"><p class="feed-empty">Пусто. Будь первым.</p></div>`;
  return html`<div id="feed">${groups.map((g) => {
    const stats = home.days.find((d) => dayKey(d.start) === g.key);
    return html`<section key=${g.key} class="day">
      <div class="sec"><h2>${newYearsEve(g.t) ? 'Последний ужин года' : dayName(g.t)}</h2>${stats ? html`<${DayMeta} stats=${stats} />` : null}</div>
      <div class="grid">
        ${state.pending && g.key === today ? html`<div key="pending" class="tile mine"><img class="preview" src=${state.pending.preview} alt="Твоя еда" /><span class="tile-wait">Нейросеть считает…</span>${state.pending.count > 1 ? html`<span class="tile-count">×${state.pending.count}</span>` : null}</div>` : null}
        ${g.ids.map((id) => html`<${Tile} key=${id} id=${id} withAuthor=${true} />`)}
      </div>
    </section>`;
  })}</div>`;
}
function Home({ hidden, pick }) {
  const home = state.home, waiting = state.incoming.length;
  return html`<section id="home" hidden=${hidden}>
    ${waiting && !hidden ? html`<button type="button" id="incoming" class="fresh-pill" onClick=${() => { showIncoming(); scrollTo({ top: 0, behavior: 'smooth' }); }}>
      <${Icon} name="arrow-up" />${number(waiting)} ${plural(waiting, 'новая', 'новые', 'новых')}</button>` : null}
    <${Stories} pick=${pick} />
    <${Pins} />
    <${Feed} />
    ${home && home.more ? html`<button type="button" class="more" disabled=${state.loadingMore} onClick=${loadMore}>${state.loadingMore ? 'Загружаю…' : 'Показать ещё'}</button>` : null}
  </section>`;
}

function Person({ id }) {
  const p = state.people[id], w = state.who[id] || {}, me = !!state.me && state.me.id === id;
  const name = (p && p.name) || w.name || '', avatar = (p && p.avatar) || w.avatar || '', mayor = p ? !!p.mayor : isMayor(id);
  const loaded = !!(p && p.meals);
  const stats = [
    ['flame', loaded ? (p.week.kcal === null ? '—' : number(p.week.kcal)) : '', 'ккал за неделю', openBoard],
    ['trophy', loaded ? (p.week.place ? p.week.place + '-й' : '—') : '', 'в «Обжорах»', openBoard],
    ['utensils', loaded ? number(p.total) : '', loaded ? plural(p.total, 'тарелка', 'тарелки', 'тарелок') : 'тарелок', () => { const plates = document.querySelector('#person .grid'); if (plates) plates.scrollIntoView({ block: 'start', behavior: 'smooth' }); }],
  ];
  const list = () => visibleIds((state.people[id] && state.people[id].meals) || []);
  let grid;
  if (p && p.error) grid = html`<p class="empty">${p.error}</p>`;
  else if (!loaded) grid = html`<${Ghosts} count=${GHOST_PERSON} />`;
  else {
    const ids = list();
    grid = ids.length ? html`<div class="grid">${ids.map((mid) => html`<${Tile} key=${mid} id=${mid} />`)}</div>`
      : html`<p class="empty">Тарелок пока нет.</p>`;
  }
  const storyAt = freshPeople().findIndex((x) => x.id === id);
  const status = (mayor ? 'Мэр Добрянки' : 'Житель Добрянки') + (loaded && p.last ? ', ел ' + when(p.last) : '');
  const streak = loaded && p.streak;
  let tag = null;
  if (streak && streak.now) tag = html`<${Icon} name="flame" />${streak.now} ${plural(streak.now, 'день', 'дня', 'дней')} подряд${streak.best > streak.now ? ', рекорд ' + streak.best : ''}`;
  else if (streak && me) tag = html`<${Icon} name="flame" />${streak.best ? 'Рекорд серии: ' + streak.best : 'Серии пока нет'}`;
  return html`<section id="person">
    <div class="person-head">${storyAt >= 0 ? html`<button type="button" class="person-story" aria-label=${'История: ' + name} onClick=${() => openStory(storyAt)}><${Avatar} name=${name} src=${avatar} crowned=${mayor} /></button>` : html`<${Avatar} name=${name} src=${avatar} crowned=${mayor} />`}<div><h2>${name || BLANK}</h2><p>${loaded || mayor ? status : BLANK}</p>
      <span class=${'streak-tag' + (tag ? '' : ' unset') + (streak && !streak.now ? ' cold' : '')}>${tag || BLANK}</span></div></div>
    <div class="stats">${stats.map((s) => html`<button type="button" key=${s[0]} class=${'stat' + (loaded ? '' : ' wait')} disabled=${!loaded} onClick=${s[3]}><${Icon} name=${s[0]} /><b class="num">${s[1]}</b><span>${s[2]}</span></button>`)}</div>
    ${loaded ? html`<${Profile} p=${p} />` : html`<div class="profile"><div class="pcard wait"></div><div class="pcard wait small"></div><div class="badges wait"></div></div>`}
    ${grid}
  </section>`;
}

function Spark({ chart }) {
  const top = Math.max(1, ...chart.filter((v) => v !== null)), today = chart.filter((v) => v !== null).length - 1;
  return html`<div class="spark" aria-hidden="true">${chart.map((v, i) => html`<i key=${i} class=${i === today ? 'today' : v ? '' : 'none'} style=${v ? 'height:' + Math.max(8, Math.round(v / top * 100)) + '%' : ''}></i>`)}</div>`;
}
function Profile({ p }) {
  if (!p.streak) {
    return html`<div class="profile"><div class="pcard veil"><${Icon} name="eye-off" /><div class="pline"><b>Статистика скрыта</b></div></div></div>`;
  }
  const days = (p.chart || []).filter((v) => v !== null), sum = days.reduce((a, v) => a + v, 0), average = days.length ? Math.round(sum / days.length) : 0;
  const week = !p.chart ? 'калории скрыты' : sum ? 'в среднем ' + number(average) + ' ккал в день' : 'пока пусто';
  return html`<div class="profile">
    <div class="pcard"><div class="pline"><b>Эта неделя</b><span>${week}</span></div>${p.chart ? html`<${Spark} chart=${p.chart} />` : null}</div>
    <div class="pcard small"><${Icon} name="utensils" /><div class="pline">${p.favorite
      ? html`<b>${p.favorite.name}</b><span>любимое блюдо, ${p.favorite.count} ${plural(p.favorite.count, 'тарелка', 'тарелки', 'тарелок')}</span>`
      : html`<b>Любимого блюда пока нет</b><span>${BLANK}</span>`}</div></div>
    <div class="badges" aria-label="Значки">${p.badges.length ? p.badges.map((b) => html`<button key=${b.code} type="button" class="badge-chip" onClick=${() => toast(b.title + ': ' + b.why.charAt(0).toLowerCase() + b.why.slice(1))}>
      <${Icon} name=${BADGE_ICONS[b.code] || 'award'} />${b.title}${b.count ? ' ×' + b.count : ''}</button>`) : html`<span class="badges-none">Значков пока нет</span>`}</div>
  </div>`;
}

function Board() {
  const b = state.board, period = state.period;
  let mayor, rows;
  if (!b) {
    mayor = html`<div class="mayor wait"></div><p class="race">${BLANK}</p>`;
    rows = Array.from({ length: GHOST_ROWS }, (_, i) => html`<li key=${i}><div class="row wait"><span></span><span class="ava"></span><span></span><span></span></div></li>`);
  } else {
    const m = b.mayor, list = b[period] || [];
    mayor = m ? html`<button type="button" class="mayor" onClick=${() => openPerson(m.id)}><${Avatar} name=${m.name} src=${m.avatar} crowned=${true} /><span><b>Мэр Добрянки: ${m.name}</b><small>Прошлая неделя${m.kcal === null ? '' : ', ' + number(m.kcal) + ' ккал'}</small></span></button><p class="race">Гонка за следующий срок</p>`
      : html`<p class="race">Мэра выберут в понедельник.</p>`;
    rows = list.length ? list.map((row, i) => html`<li key=${row.id} class=${row.me ? 'me' : ''}>
      <button type="button" class="row" onClick=${() => openPerson(row.id)}>
        <span class="place">${i + 1}</span><${Avatar} name=${row.name} src=${row.avatar} crowned=${!!(m && m.id === row.id)} />
        <span class="name">${row.name}<small>${row.photos} ${plural(row.photos, 'тарелка', 'тарелки', 'тарелок')}</small></span>
        <span class="sum">${row.kcal === null ? '—' : number(row.kcal)}</span>
      </button></li>`)
      : html`<li class="empty">${period === 'week' ? 'На этой неделе ещё никто ничего не съел.' : 'Пока никто ничего не съел.'}</li>`;
  }
  return html`<section id="board">
    <div id="mayor">${mayor}</div>
    <div class="tabs" role="tablist" aria-label="Период">${[['week', 'Неделя'], ['all', 'Всё время']].map((t) => html`<button key=${t[0]} type="button" role="tab" aria-selected=${String(period === t[0])} onClick=${() => set({ period: t[0] })}>${t[1]}</button>`)}</div>
    <ol id="top" class="top">${rows}</ol>
  </section>`;
}

function Toast() {
  const t = state.toast;
  if (!t) return null;
  return html`<div id="toast" class=${'toast' + (Date.now() - t.born < 250 ? ' enter' : '')} role="status"><span>${t.text}</span>${t.press ? html`<button type="button" onClick=${t.press}>${t.action} (${t.left})</button>` : null}</div>`;
}

function Modal({ kind, cls, label, style, children }) {
  const ref = useRef(null), down = useRef(false), last = useRef(null), open = isOpen(kind);
  const [closing, setClosing] = useState(false);
  if (open) last.current = children;
  useLayoutEffect(() => {
    const d = ref.current;
    if (open) {
      setClosing(false);
      if (!d.open) d.showModal();
      return undefined;
    }
    if (!d.open) return undefined;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { d.close(); return undefined; }
    setClosing(true);
    const timer = setTimeout(() => { d.close(); setClosing(false); }, EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return html`<dialog ref=${ref} id=${kind} class=${cls + (closing ? ' closing' : '')} aria-label=${label} style=${style} inert=${closing}
    onCancel=${(e) => { e.preventDefault(); closeLayer(kind); }}
    onPointerDown=${(e) => { down.current = e.target === ref.current; }}
    onClick=${(e) => { if (down.current && e.target === ref.current) closeLayer(kind); down.current = false; }}>
    ${open ? children : closing ? last.current : null}
    ${open && topDialog() === kind ? html`<${Toast} />` : null}
  </dialog>`;
}

function likersText(meal) {
  const names = meal.likers || [], rest = meal.likes - names.length;
  if (!meal.likes || !names.length) return '';
  if (rest > 0) return 'Отреагировали: ' + names.join(', ') + ' и ещё ' + number(rest);
  return 'Отреагировали: ' + names.join(' и ');
}
const reactionOf = (kind) => REACTIONS.find((r) => r.kind === kind);
function Reactions({ meal, children }) {
  const open = state.picking === meal.id, mine = meal.reaction || null;
  const choose = (kind) => { set({ picking: null }); react(meal.id, mine === kind ? null : kind); };
  const given = REACTIONS.filter((r) => meal.kinds && meal.kinds[r.kind]);
  return html`<div class="react-row">
    ${open ? html`<div class="picker" role="group" aria-label="Выбери реакцию">${REACTIONS.map((r) => html`<button key=${r.kind} type="button" class=${mine === r.kind ? 'on' : ''}
      aria-label=${r.title} aria-pressed=${String(mine === r.kind)} onClick=${() => choose(r.kind)}>${r.emoji}</button>`)}</div>` : null}
    ${given.map((r) => html`<button key=${r.kind} type="button" class=${'rchip' + (mine === r.kind ? ' on' : '')} disabled=${meal.mine}
      aria-label=${r.title + ': ' + meal.kinds[r.kind]} aria-pressed=${String(mine === r.kind)} onClick=${() => choose(r.kind)}><span class="e">${r.emoji}</span><span class="num">${number(meal.kinds[r.kind])}</span></button>`)}
    ${meal.mine ? (given.length ? null : html`<span class="react-none">Реакций пока нет</span>`) : html`<button type="button" class=${'rchip add' + (open ? ' on' : '')} aria-label="Выбрать реакцию" aria-expanded=${String(open)}
      onClick=${() => set({ picking: open ? null : meal.id })}><${Icon} name="smile-plus" /></button>`}
    ${children}
  </div>`;
}
function StoryReact({ meal }) {
  const mine = meal.reaction ? reactionOf(meal.reaction) : null;
  const label = meal.mine ? 'Реакций: ' + meal.likes : mine ? 'Убрать реакцию ' + mine.title : 'Поставить сердце';
  return html`<button type="button" class="like" aria-pressed=${String(!!mine)} aria-label=${label} disabled=${meal.mine}
    onClick=${() => react(meal.id, mine ? null : 'heart')}>${mine ? html`<span class="e">${mine.emoji}</span>` : html`<${Icon} name="heart" />`}<span>${number(meal.likes)}</span></button>`;
}
function mentionMarks(c) {
  const marks = (c.mentions || []).map((m) => ({ tag: '@' + m.name, id: m.id }));
  const replyTag = c.reply_to_name ? '@' + c.reply_to_name : '';
  if (replyTag && c.text.startsWith(replyTag) && !marks.some((m) => m.tag === replyTag)) marks.push({ tag: replyTag, id: null });
  return marks.sort((a, b) => b.tag.length - a.tag.length);
}
function CommentText({ c }) {
  const marks = mentionMarks(c), out = [];
  let plain = '';
  for (let i = 0; i < c.text.length;) {
    const hit = c.text[i] === '@' && marks.find((m) => c.text.startsWith(m.tag, i));
    if (!hit) { plain += c.text[i]; i += 1; continue; }
    if (plain) out.push(plain);
    plain = '';
    out.push(hit.id ? html`<button type="button" class="to" onClick=${() => openPerson(hit.id)}>${hit.tag}</button>` : html`<span class="to">${hit.tag}</span>`);
    i += hit.tag.length;
  }
  if (plain) out.push(plain);
  return out;
}
function Comment({ c, meal, reply }) {
  const ref = useRef(null), lit = state.highlight === c.id;
  useLayoutEffect(() => {
    if (!lit) return undefined;
    const frame = requestAnimationFrame(() => { if (ref.current) ref.current.scrollIntoView({ block: 'center' }); });
    const timer = setTimeout(() => { if (state.highlight === c.id) set({ highlight: null }); }, LIT_MS);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [lit]);
  return html`<div ref=${ref} id=${'c' + c.id} class=${'cm' + (reply ? ' reply' : '') + (lit ? ' lit' : '')}>
    <button type="button" class="cm-ava" aria-label=${c.name} onClick=${() => openPerson(c.author)}><${Avatar} name=${c.name} src=${c.avatar} /></button>
    <div class="cm-body">
      <p><button type="button" class="cm-name" onClick=${() => openPerson(c.author)}>${c.name}</button><${CommentText} c=${c} /></p>
      <small>${ago(c.at)}${c.mine ? null : html`<button type="button" class="cm-act" onClick=${() => openSay(meal, { id: c.id, author: c.author, name: c.name })}>Ответить</button>`}${c.removable ? html`<button type="button" class="cm-act" onClick=${() => removeComment(c.id, meal)}>Удалить</button>` : null}</small>
    </div>
  </div>`;
}
function branches(list) {
  const ids = new Set(list.map((c) => c.id)), roots = [], replies = {};
  list.forEach((c) => {
    if (c.parent && ids.has(c.parent)) (replies[c.parent] = replies[c.parent] || []).push(c);
    else roots.push(c);
  });
  return roots.map((root) => ({ root, replies: replies[root.id] || [] }));
}
function Comments({ meal }) {
  const thread = state.threads[meal.id], list = (thread && thread.list) || [];
  const ghosts = thread ? 0 : Math.min(meal.comments || 0, GHOST_COMMENTS);
  return html`<section id="comments" class="comments" aria-label="Комментарии">
    ${Array.from({ length: ghosts }, (_, k) => html`<div key=${'g' + k} class="cm ghost"><span class="ava"></span><span class="cm-body"><i></i><i></i></span></div>`)}
    ${branches(list).map((b) => html`<div key=${b.root.id} class="branch">
      <${Comment} c=${b.root} meal=${meal.id} />
      ${b.replies.map((c) => html`<${Comment} key=${c.id} c=${c} meal=${meal.id} reply=${true} />`)}
    </div>`)}
    <button type="button" class="write" onClick=${() => openSay(meal.id)}><span>Написать комментарий…</span><${Icon} name="send" /></button>
  </section>`;
}
const MACROS = [['protein', 'белки'], ['fat', 'жиры'], ['carbs', 'углеводы']];
const FOLD_FROM = 5, FOLDED_ROWS = 3;
function Dishes({ meal }) {
  const [open, setOpen] = useState(false);
  const rows = meal.dishes ? meal.dishes.slice().sort((a, b) => b.kcal - a.kcal) : meal.items.map((name) => ({ name }));
  const foldable = rows.length >= FOLD_FROM, rest = rows.length - FOLDED_ROWS;
  const total = rows.reduce((sum, d) => sum + (d.kcal || 0), 0) || 1;
  return html`<ul class="dishes">${(foldable && !open ? rows.slice(0, FOLDED_ROWS) : rows).map((d, k) => html`<li key=${k}>
    <span>${d.name}</span>${meal.dishes ? html`<b>${number(d.kcal)} ккал</b>
    <span class="dish-share"><small>${d.grams ? number(d.grams) + ' г' : BLANK}</small>${rows.length > 1 ? html`<span><i style=${'width:' + (100 * d.kcal) / total + '%'}></i></span>` : null}</span>` : null}
  </li>`)}${foldable ? html`<li class="dish-more"><button type="button" aria-expanded=${String(open)} onClick=${() => setOpen(!open)}>
    ${open ? 'Свернуть' : 'Ещё ' + rest + ' ' + plural(rest, 'блюдо', 'блюда', 'блюд')}<${Icon} name="chevron-down" /></button></li>` : null}</ul>`;
}
function PostCard() {
  const id = state.viewing.id, meal = state.known[id];
  const swipe = useRef(null), lastTap = useRef(0), strip = useRef(null), dragged = useRef(false);
  const [burst, setBurst] = useState(0);
  const [view, setView] = useState({ id: 0, shot: 0 });
  const shots = meal && meal.photos && meal.photos.length > 1 ? meal.photos : meal ? [meal.photo] : [];
  const shot = view.id === id ? Math.min(view.shot, shots.length - 1) : 0;
  const place = (px) => { if (strip.current) strip.current.style.transform = px === undefined ? 'translateX(' + (-shot * 100) + '%)' : 'translateX(' + px + 'px)'; };
  useLayoutEffect(() => {
    if (!strip.current) return;
    strip.current.classList.remove('drag');
    place();
  }, [id, shot, shots.length]);
  useEffect(() => {
    if (!id) return undefined;
    loadThread(id);
    const timer = setInterval(() => { if (!document.hidden && isOpen('post')) loadThread(id); }, COMMENT_POLL_MS);
    return () => clearInterval(timer);
  }, [id]);
  if (!meal || state.hidden[id]) return null;
  const hiddenKcal = kcalHidden(meal), mid = hiddenKcal ? 0 : middle(meal);
  const likers = likersText(meal);
  const onTap = () => {
    if (dragged.current) { dragged.current = false; return; }
    if (meal.mine) return;
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      setBurst((n) => n + 1);
      if (!state.known[id].reaction) react(id, 'heart');
    } else lastTap.current = now;
  };
  const settle = () => {
    if (strip.current) strip.current.classList.remove('drag');
    place();
  };
  const show = (next) => {
    const to = Math.max(0, Math.min(shots.length - 1, next));
    if (to === shot) return settle();
    if (strip.current) strip.current.classList.remove('drag');
    setView({ id, shot: to });
  };
  const onDown = (e) => {
    const many = shots.length > 1 && strip.current;
    const from = many ? shownOffset(strip.current) : 0;
    if (many && Math.abs(from + shot * strip.current.parentElement.clientWidth) > 0.5) { strip.current.classList.add('drag'); place(from); }
    swipe.current = { x: e.clientX, y: e.clientY, from, moved: false, trail: [{ x: e.clientX, t: e.timeStamp }] };
    if (many && e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    const start = swipe.current;
    if (!start || shots.length < 2) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!start.moved && (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy))) return;
    if (!start.moved) { start.moved = true; strip.current.classList.add('drag'); }
    start.trail.push({ x: e.clientX, t: e.timeStamp });
    if (start.trail.length > TRAIL) start.trail.shift();
    const width = strip.current.parentElement.clientWidth, end = -(shots.length - 1) * width, at = start.from + dx;
    place(at > 0 ? rubberband(at, width) : at < end ? end - rubberband(end - at, width) : at);
  };
  const onUp = (e) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    if (!start.moved) return settle();
    dragged.current = true;
    lastTap.current = 0;
    const recent = start.trail.concat({ x: e.clientX, t: e.timeStamp }).filter((point) => e.timeStamp - point.t <= VELOCITY_MS);
    const first = recent[0], last = recent[recent.length - 1];
    const velocity = last.t > first.t ? ((last.x - first.x) / (last.t - first.t)) * 1000 : 0;
    const width = strip.current.parentElement.clientWidth;
    const landing = start.from + (e.clientX - start.x) + projected(velocity);
    show(Math.max(shot - 1, Math.min(shot + 1, Math.round(-landing / width))));
  };
  return html`<article class="card" tabindex="-1" autofocus onKeyDown=${(e) => { if (e.key === 'ArrowLeft') show(shot - 1); if (e.key === 'ArrowRight') show(shot + 1); }}>
    <div class="photo" onPointerDown=${onDown}
      onPointerMove=${onMove} onPointerUp=${onUp} onPointerCancel=${() => { swipe.current = null; settle(); }} onClick=${onTap}>
      <div ref=${strip} class="shots">${shots.map((src, k) => html`<div key=${id + ':' + k} class="shot">
        ${k === 0 && meal.preview ? html`<img class="preview" src=${meal.preview} alt="" />` : null}
        <${Photo} src=${ORIGIN + src} alt=${shots.length > 1 ? meal.items.join(', ') + ', фото ' + (k + 1) + ' из ' + shots.length : meal.items.join(', ')} />
      </div>`)}</div>
      ${shots.length > 1 ? html`<span class="dots" role="img" aria-label=${'Фото ' + (shot + 1) + ' из ' + shots.length}>${shots.map((_, k) => html`<i key=${k} class=${k === shot ? 'on' : ''}></i>`)}</span>` : null}
      ${(meal.wins || []).length ? html`<div class="ribbons">${meal.wins.map((w) => (rubric(w.kind) ? html`<span key=${w.kind + w.start} class="ribbon"><${Icon} name="pin" /><span>${rubric(w.kind).title}, ${periodLabel(w.kind, w.start)}</span></span>` : null))}</div>` : null}
      ${burst ? html`<span key=${burst} class="burst"><${Icon} name="heart" /></span>` : null}
    </div>
    <div class="who-row">
      <button type="button" class="who" onClick=${() => openPerson(meal.author)}><${Avatar} name=${meal.name} src=${meal.avatar} crowned=${isMayor(meal.author)} /><span><span class="who-name"><b>${meal.name}</b>${meal.newcomer ? html`<span class="newbie"><${Icon} name="sprout" />новичок</span>` : null}</span><small>${when(meal.at)}</small></span></button>
      ${meal.mine ? html`<span class="own">
        ${meal.detail && Date.now() < meal.detail.until ? html`<button type="button" class="btn main icon" aria-label="Изменить" title="Изменить" onClick=${() => openEdit(id)}><${Icon} name="pencil" /></button>` : null}
        <button type="button" class="btn danger icon" aria-label="Удалить пост" title="Удалить пост" onClick=${() => removePost(id)}><${Icon} name="trash-2" /></button>
      </span>` : null}
      <button type="button" class="close" aria-label="Закрыть" onClick=${() => closeLayer('post')}><${Icon} name="x" /></button>
    </div>
    <p class="kcal-big">${hiddenKcal ? 'Калории скрыты' : '~' + number(mid) + ' ккал'}</p>
    ${meal.macros ? html`<div class="macros">${MACROS.map(([key, label]) => html`<div key=${key}><b>${number(meal.macros[key])} г</b><span>${label}</span></div>`)}</div>` : null}
    <${Dishes} key=${id} meal=${meal} />
    <${Reactions} meal=${meal}>
      <button type="button" class="cmt-btn" aria-label=${'Комментарии: ' + (meal.comments || 0)} onClick=${() => { const box = document.getElementById('comments'); if (box) box.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}>
        <${Icon} name="message-circle" /><span class="num">${number(meal.comments || 0)}</span></button>
      <button type="button" class="share-btn" aria-label="Поделиться" title="Поделиться" onClick=${() => sharePost(id)}><${Icon} name="share" /></button>
    <//>
    ${likers ? html`<p class="likers">${likers}</p>` : null}
    <${Comments} meal=${meal} />
  </article>`;
}

function EditCard({ e }) {
  const meal = e && state.known[e.id];
  if (!meal || !meal.detail) return null;
  const base = meal.detail.base, saved = {}, current = portionOf(base, e.parts), counting = e.waiting || e.busy;
  meal.detail.items.forEach((i) => { saved[i.base] = i; });
  return html`<div class="card" tabindex="-1" autofocus>
    <div class="sheet-head"><h3>Твоя тарелка</h3><button type="button" class="btn main" onClick=${() => closeLayer('edit')}>Готово</button></div>
    <div class="total"><span>${counting ? 'Считаю…' : 'Итого'}</span><b class=${counting ? 'stale' : ''}>${kcalText(meal)}</b></div>
    <p class="label">Сколько съел</p>
    <div class="chips">${PORTIONS.map((p) => html`<button key=${p[1]} type="button" aria-pressed=${String(current === p[0])} aria-label=${'Порция ' + p[1]} disabled=${e.busy}
      onClick=${() => setParts(base.map((b, i) => ({ base: i, grams: Math.max(1, Math.round(b.grams * p[0])) })))}>${p[1]}</button>`)}</div>
    <div class="dishes-edit">${base.map((b, i) => {
      const part = e.parts.find((x) => x.base === i);
      if (!part) return html`<div key=${i} class="dish off"><span class="dish-name">${b.name}</span><button type="button" class="link" onClick=${() => setParts(e.parts.concat({ base: i, grams: b.grams }))}>Вернуть</button></div>`;
      const step = stepOf(b.grams), change = (delta) => setParts(e.parts.map((x) => (x.base === i ? { base: i, grams: Math.min(3000, Math.max(1, x.grams + delta)) } : x)));
      const fresh = saved[i] && saved[i].grams === part.grams;
      return html`<div key=${i} class="dish"><span class="dish-name">${b.name}</span>
        <button type="button" class="step" aria-label=${'Меньше: ' + b.name} disabled=${e.busy} onClick=${() => change(-step)}><${Icon} name="minus" /></button>
        <span class="dish-g">${number(part.grams)} г</span>
        <button type="button" class="step" aria-label=${'Больше: ' + b.name} disabled=${e.busy} onClick=${() => change(step)}><${Icon} name="plus" /></button>
        <span class=${'dish-k' + (fresh ? '' : ' stale')}>${saved[i] ? number(saved[i].kcal) + ' ккал' : BLANK}</span>
        <button type="button" class="drop" aria-label=${'Убрать: ' + b.name} disabled=${e.busy || e.parts.length < 2} onClick=${() => { if (e.parts.length > 1) setParts(e.parts.filter((x) => x.base !== i)); }}><${Icon} name="x" /></button>
      </div>`;
    })}</div>
    <div class="fix-ask"><span>Нейросеть перепутала еду?</span><button type="button" class="btn" disabled=${e.busy} onClick=${openAsk}><${Icon} name="refresh-cw" />Пересчитать</button></div>
    <p class="sheet-note" role="status">${e.note}</p>
    <button type="button" class="danger-link" onClick=${() => removePost(e.id)}><${Icon} name="trash-2" />Удалить пост</button>
  </div>`;
}
function AskCard({ e }) {
  const input = useRef(null);
  if (!e) return null;
  return html`<form class="card" tabindex="-1" autofocus onSubmit=${(ev) => { ev.preventDefault(); recount(input.current.value.trim()); }}>
    <h3>Что на фото на самом деле?</h3>
    <p class="ask-hint">Минус одна оценка на сегодня.</p>
    <input ref=${input} type="text" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="это курица, а не свинина" aria-label="Подсказка нейросети" disabled=${e.busy} />
    <p class="sheet-note" role="status">${e.busy ? 'Нейросеть пересчитывает…' : e.askNote}</p>
    <div class="ask-actions">
      <button type="button" class="btn" onClick=${() => closeLayer('ask')}>Отмена</button>
      <button type="submit" class="btn main" disabled=${e.busy}><${Icon} name="refresh-cw" />Пересчитать</button>
    </div>
  </form>`;
}

function Switch({ icon, label, hint, on, disabled, onChange }) {
  return html`<label class="item"><${Icon} name=${icon} /><span class="item-text"><b>${label}</b>${hint ? html`<small>${hint}</small>` : null}</span>
    <input type="checkbox" role="switch" class="switch" checked=${!!on} disabled=${disabled} onChange=${(e) => onChange(e.target.checked)} /></label>`;
}
const PUSH_HINTS = {
  install: 'На айфоне работают только с экрана «Домой»: Поделиться → На экран «Домой».',
  unsupported: 'Этот браузер не умеет уведомления.',
  denied: 'Разреши уведомления для КАЛорий в настройках телефона.',
};
function Settings() {
  const st = state.settings, push = state.push, ready = !!st;
  const flag = (name, icon, label, hint) => html`<${Switch} icon=${icon} label=${label} hint=${hint} on=${ready && st[name]} disabled=${!ready} onChange=${(on) => setFlag(name, on)} />`;
  return html`<section id="settings" class="settings">
    <h3>Уведомления</h3>
    <div class="group">
      ${PUSH_HINTS[push] ? html`<div class="item hint"><${Icon} name="bell" /><span class="item-text"><b>Уведомления</b><small>${PUSH_HINTS[push]}</small></span></div>`
        : html`<${Switch} icon="bell" label="Уведомления" on=${push === 'on'} disabled=${push === 'busy' || push === 'checking'} onChange=${(on) => (on ? enablePush() : disablePush())} />`}
      ${flag('push_won', 'trophy', 'Победы и мэр недели')}
      ${flag('push_replies', 'reply', 'Ответы и упоминания')}
      ${flag('push_comments', 'message-circle', 'Комментарии к моим тарелкам')}
      ${flag('push_reactions', 'smile-plus', 'Реакции на мои тарелки')}
      ${flag('push_streak', 'flame', 'Серия под угрозой')}
    </div>
    <h3>Приватность</h3>
    <div class="group">
      ${flag('hide_rank', 'crown', 'Не участвовать в рейтингах')}
      ${flag('hide_stats', 'chart-column', 'Скрыть мою статистику')}
      ${flag('hide_kcal', 'eye-off', 'Скрыть мои калории')}
    </div>
    <h3>Аккаунт</h3>
    <div class="group">
      <button type="button" class="item" onClick=${leave}><${Icon} name="log-out" /><span class="item-text"><b>Выйти</b></span></button>
      <button type="button" class="item danger" onClick=${() => { set({ forgetNote: '' }); openLayer('forget'); }}><${Icon} name="trash-2" /><span class="item-text"><b>Удалить все мои данные</b></span></button>
    </div>
  </section>`;
}
function ForgetCard() {
  return html`<div class="card" tabindex="-1" autofocus>
    <h3>Удалить все твои данные?</h3>
    <p class="ask-hint">Сотрём тарелки, фото, комментарии и настройки. Вернуть не получится. Твои реакции на чужих тарелках останутся, но без имени.</p>
    <p class="sheet-note" role="status">${state.forgetting ? 'Удаляю…' : state.forgetNote}</p>
    <div class="ask-actions">
      <button type="button" class="btn" onClick=${() => closeLayer('forget')}>Отмена</button>
      <button type="button" class="btn main" disabled=${state.forgetting} onClick=${forgetAll}><${Icon} name="trash-2" />Удалить навсегда</button>
    </div>
  </div>`;
}

function mentionQuery(text, caret) {
  const head = text.slice(0, caret), at = head.lastIndexOf('@');
  if (at < 0 || (at > 0 && !/[\s(«"]/.test(head[at - 1]))) return null;
  const query = head.slice(at + 1);
  return query.length > MENTION_QUERY || /[\n@]/.test(query) ? null : { at, query };
}
function mentionPeople(mealId, query) {
  const meal = state.known[mealId], list = (state.threads[mealId] && state.threads[mealId].list) || [];
  const seen = new Set(state.me ? [state.me.id] : []), people = [];
  const add = (id, name, avatar) => {
    if (!id || !name || seen.has(id)) return;
    seen.add(id);
    people.push({ id, name, avatar });
  };
  if (meal) add(meal.author, meal.name, meal.avatar);
  list.slice().reverse().forEach((c) => add(c.author, c.name, c.avatar));
  Object.keys(state.who).forEach((id) => add(Number(id), state.who[id].name, state.who[id].avatar));
  const q = query.toLowerCase();
  const fits = (name) => {
    const n = name.toLowerCase();
    return n.startsWith(q) || (!q.includes(' ') && n.split(/\s+/).some((w) => w.startsWith(q)));
  };
  return people.filter((p) => fits(p.name)).slice(0, MENTION_ROWS);
}
const ideasFor = (meal) => (!meal || meal.mine ? [] : meal.ideas && meal.ideas.length ? meal.ideas : meal.joke ? [meal.joke] : []);
function SayCard({ s }) {
  const input = useRef(null);
  if (!s) return null;
  const submit = () => sendComment(input.current.value.trim());
  const query = mentionQuery(s.text, s.caret);
  const people = query ? mentionPeople(s.meal, query.query) : [];
  const ideas = ideasFor(state.known[s.meal]);
  const untouched = s.text === s.start || ideas.some((idea) => s.text === s.start + idea);
  const typed = () => {
    const el = input.current;
    if (!el) return;
    set((st) => (st.saying && (st.saying.text !== el.value || st.saying.caret !== el.selectionStart) ? { saying: Object.assign({}, st.saying, { text: el.value, caret: el.selectionStart }) } : {}));
  };
  const choose = (p) => {
    const el = input.current;
    const before = el.value.slice(0, query.at), after = el.value.slice(s.caret), tag = '@' + p.name + ' ';
    el.value = before + tag + after;
    const caret = before.length + tag.length;
    el.focus();
    el.setSelectionRange(caret, caret);
    set((st) => (st.saying ? { saying: Object.assign({}, st.saying, { text: el.value, caret, picked: st.saying.picked.filter((x) => x.id !== p.id).concat({ id: p.id, name: p.name }) }) } : {}));
  };
  const suggest = (idea) => {
    const el = input.current, text = s.start + idea;
    el.value = text;
    el.focus();
    el.setSelectionRange(text.length, text.length);
    set((st) => (st.saying ? { saying: Object.assign({}, st.saying, { text, caret: text.length }) } : {}));
  };
  return html`<form class="card" tabindex="-1" autofocus onSubmit=${(ev) => { ev.preventDefault(); submit(); }}>
    <h3>${s.replyTo ? 'Ответ ' + s.replyTo.name : 'Комментарий'}</h3>
    <textarea ref=${input} rows="3" maxlength=${MAX_COMMENT} enterkeyhint="send" placeholder=${ideas.length ? 'Написать комментарий…' : 'голубец на улице поймал?'} aria-label="Текст комментария" disabled=${s.busy} defaultValue=${s.start}
      onFocus=${(e) => { const end = e.target.value.length; e.target.setSelectionRange(end, end); typed(); }}
      onInput=${typed} onKeyUp=${typed} onClick=${typed}
      onKeyDown=${(e) => {
        if (e.key !== 'Enter' || e.shiftKey) return;
        e.preventDefault();
        if (people.length) choose(people[0]);
        else submit();
      }}></textarea>
    ${untouched && ideas.length ? html`<div class="ideas" role="group" aria-label="Подсказки">${ideas.map((idea) => html`<button key=${idea} type="button" aria-pressed=${String(s.text === s.start + idea)} disabled=${s.busy}
      onPointerDown=${(e) => e.preventDefault()} onClick=${() => suggest(idea)}>${idea}</button>`)}</div>` : null}
    ${people.length ? html`<ul class="mentions" role="listbox" aria-label="Кого упомянуть">${people.map((p) => html`<li key=${p.id}>
      <button type="button" role="option" aria-selected="false" onPointerDown=${(e) => e.preventDefault()} onClick=${() => choose(p)}><${Avatar} name=${p.name} src=${p.avatar} /><span>${p.name}</span></button>
    </li>`)}</ul>` : null}
    <p class="sheet-note" role="status">${s.busy ? 'Отправляю…' : s.note}</p>
    <div class="ask-actions">
      <button type="button" class="btn" onClick=${() => closeLayer('say')}>Отмена</button>
      <button type="submit" class="btn main" disabled=${s.busy}><${Icon} name="send" />Отправить</button>
    </div>
  </form>`;
}

function inboxCaption(i) {
  if (i.kind === 'reply') return 'ответ на твой комментарий';
  if (i.kind === 'mention') return 'упоминание';
  if (i.kind === 'comment') return 'комментарий к «' + i.dish + '»';
  if (i.kind === 'reaction') return 'реакция на «' + i.dish + '»';
  if (i.kind === 'won') return 'Твоя тарелка «' + i.dish + '» — ' + (WIN_WORDS[i.period] || 'победитель');
  return 'Ты — мэр недели';
}
function InboxRow({ i }) {
  const reaction = i.kind === 'reaction' ? reactionOf(i.reaction) : null;
  return html`<li><button type="button" id=${'n-' + i.id} class=${'inbox-row' + (i.author ? '' : ' win')} onClick=${() => openInboxItem(i)}>
    ${i.author ? html`<${Avatar} name=${i.name} src=${i.avatar} />` : html`<span class="inbox-badge"><${Icon} name=${i.kind === 'mayor' ? 'crown' : 'trophy'} /></span>`}
    <span class="inbox-text">
      <span class="inbox-line">${i.author ? html`<b>${i.name}</b> ` : null}${inboxCaption(i)}</span>
      ${i.text ? html`<span class="inbox-quote">${i.text}</span>` : reaction ? html`<span class="inbox-emoji" aria-label=${reaction.title}>${reaction.emoji}</span>` : null}
      <small>${ago(i.at)}</small>
    </span>
    ${i.photo ? html`<span class="inbox-thumb"><${Photo} src=${ORIGIN + i.photo} lazy=${true} /></span>` : null}
  </button></li>`;
}
function PushNudge() {
  const push = state.push, install = push === 'install';
  if (state.nudgeHidden || !(install || push === 'off' || push === 'busy')) return null;
  return html`<div id="pushNudge" class="nudge">
    <span class="inbox-badge"><${Icon} name="bell" /></span>
    <span class="nudge-text"><b>Уведомления выключены</b>
      <small>${install ? PUSH_HINTS.install : 'Ответы, реакции и победы ждут здесь, пока не заглянешь. Включи, и узнаешь сразу.'}</small>
      ${install ? null : html`<button type="button" class="btn main" disabled=${push === 'busy'} onClick=${enableFromNudge}>Включить</button>`}
    </span>
    <button type="button" class="icon-btn" aria-label="Скрыть" onClick=${hideNudge}><${Icon} name="x" /></button>
  </div>`;
}
function InboxBody({ box }) {
  if (!box) return html`<h3>${BLANK}</h3><ul class="inbox-list">${Array.from({ length: GHOST_INBOX }, (_, k) => html`<li key=${k}><span class="inbox-row wait"><span class="ava"></span><span class="inbox-text"><i></i><i></i></span></span></li>`)}</ul>`;
  if (!box.items.length) return html`<p class="empty">${box.error || 'Пока тихо.'}</p>`;
  const fresh = box.items.filter((i) => box.fresh.includes(i.id)), old = box.items.filter((i) => !box.fresh.includes(i.id));
  return html`${fresh.length ? html`<h3>Новые</h3><ul class="inbox-list">${fresh.map((i) => html`<${InboxRow} key=${i.id} i=${i} />`)}</ul>` : null}
    ${old.length ? html`<h3>Раньше</h3><ul class="inbox-list">${old.map((i) => html`<${InboxRow} key=${i.id} i=${i} />`)}</ul>` : null}`;
}
function Inbox() {
  return html`<section id="inbox" class="inbox"><${PushNudge} /><${InboxBody} box=${state.inbox} /></section>`;
}

function StoryCard({ s }) {
  const press = useRef(null), card = useRef(null);
  const eater = s && s.people[s.p], id = eater && eater.meals[s.i], meal = id && state.known[id];
  useEffect(() => {
    const away = () => set((st) => (st.story ? { story: Object.assign({}, st.story, { away: document.hidden }) } : {}));
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);
  useEffect(() => { if (eater && meal) markSeen(eater.id, meal.at); }, [eater && eater.id, id]);
  useEffect(() => { if (s) warmStory(s); }, [s && s.p, s && s.i]);
  useLayoutEffect(() => {
    const dialog = card.current && card.current.closest('dialog');
    if (dialog) dialog.style.removeProperty('--veil');
  }, []);
  if (!s || !meal) return null;
  const paused = s.held || s.away;
  const hold = (held) => set((st) => (st.story ? { story: Object.assign({}, st.story, { held }) } : {}));
  const turn = (el, dx) => {
    const width = el.offsetWidth || 1;
    el.style.transformOrigin = dx < 0 ? 'right center' : 'left center';
    el.style.transform = `perspective(1200px) translateX(${dx}px) rotateY(${Math.max(-1, Math.min(1, dx / width)) * STORY_TURN}deg)`;
  };
  const veil = (el, value, dragging) => {
    const dialog = el.closest('dialog');
    if (!dialog) return;
    if (dragging) dialog.dataset.drag = '';
    else delete dialog.dataset.drag;
    dialog.style.setProperty('--veil', String(Math.max(0, Math.min(1, value))));
  };
  const drop = (el, dy) => {
    const shift = Math.max(0, dy), part = Math.min(1, shift / (el.offsetHeight || 1));
    el.style.transformOrigin = '';
    el.style.transform = `translateY(${shift}px) scale(${1 - part * 0.3})`;
    el.style.borderRadius = `${Math.min(28, shift / 4)}px`;
    veil(el, 1 - part * 1.6, true);
  };
  const settle = (el) => {
    const from = el.style.transform, radius = el.style.borderRadius;
    el.style.transform = '';
    el.style.borderRadius = '';
    veil(el, 1, false);
    if (!from) return;
    el.animate(radius ? [{ transform: from, borderRadius: radius }, { transform: 'none', borderRadius: getComputedStyle(el).borderRadius }] : [{ transform: from }, { transform: 'none' }], { duration: 260, easing: STORY_EASE });
  };
  const dismiss = (el) => {
    const dialog = el.closest('dialog'), height = el.offsetHeight || 1;
    el.animate([{ transform: el.style.transform || 'none', opacity: 1 }, { transform: `translateY(${height * 0.6}px) scale(0.6)`, opacity: 0 }], { duration: EXIT_MS, easing: STORY_EASE, fill: 'forwards' });
    veil(el, 0, false);
    closeLayer('story');
    setTimeout(() => { if (dialog && !dialog.open) dialog.style.removeProperty('--veil'); }, EXIT_MS + 120);
  };
  const jump = (el, dir) => {
    const now = state.story, next = now && now.p + dir;
    if (!now || next < 0) return settle(el);
    const width = el.offsetWidth || 1, away = `perspective(1200px) translateX(${-dir * width * 0.6}px) rotateY(${-dir * STORY_TURN}deg)`;
    el.animate([{ transform: el.style.transform || 'none' }, { transform: away, opacity: 0.2 }], { duration: 160, easing: STORY_EASE, fill: 'forwards' }).finished.then((out) => {
      if (next >= now.people.length) return closeLayer('story');
      showStory(next, firstUnseen(now.people[next]), 1);
      out.cancel();
      el.style.transform = '';
      el.style.transformOrigin = dir > 0 ? 'left center' : 'right center';
      el.animate([{ transform: `perspective(1200px) translateX(${dir * width * 0.6}px) rotateY(${dir * STORY_TURN}deg)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: STORY_EASE });
    }, () => {});
  };
  const onDown = (e) => {
    if (e.target.closest('button, .toast')) return;
    press.current = { x: e.clientX, y: e.clientY, at: Date.now(), lx: e.clientX, ly: e.clientY, t: e.timeStamp, v: 0, vy: 0, axis: null };
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
    hold(true);
  };
  const onMove = (e) => {
    const start = press.current;
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!start.axis && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) start.axis = 'x';
    else if (!start.axis && dy > 10 && dy > Math.abs(dx)) start.axis = 'y';
    if (!start.axis) return;
    const dt = Math.max(1, e.timeStamp - start.t);
    start.v = (e.clientX - start.lx) / dt;
    start.vy = (e.clientY - start.ly) / dt;
    start.lx = e.clientX;
    start.ly = e.clientY;
    start.t = e.timeStamp;
    if (start.axis === 'x') turn(e.currentTarget, dx);
    else drop(e.currentTarget, dy);
  };
  const onUp = (e) => {
    const start = press.current;
    press.current = null;
    if (!start || !state.story) return;
    hold(false);
    if (!isOpen('story')) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (start.axis === 'x') {
      const far = Math.abs(dx) > e.currentTarget.offsetWidth * 0.25 || (Math.abs(start.v) > 0.45 && Math.sign(start.v) === Math.sign(dx));
      return far ? jump(e.currentTarget, dx < 0 ? 1 : -1) : settle(e.currentTarget);
    }
    if (start.axis === 'y') return dy > SWIPE_PX * 1.4 || start.vy > 0.5 ? dismiss(e.currentTarget) : settle(e.currentTarget);
    if (dy > SWIPE_PX * 1.4 && Math.abs(dy) > Math.abs(dx)) return closeLayer('story');
    if (Date.now() - start.at > TAP_MS || Math.abs(dx) > 16 || Math.abs(dy) > 16) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX - box.left < box.width / 3) showStory(s.p, s.i - 1, -1);
    else showStory(s.p, s.i + 1, 1);
  };
  return html`<div ref=${card} class="story-card" tabindex="-1" autofocus onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp} onPointerCancel=${(e) => { press.current = null; hold(false); settle(e.currentTarget); }}
    onKeyDown=${(e) => { if (e.key === 'ArrowLeft') showStory(s.p, s.i - 1, -1); if (e.key === 'ArrowRight') showStory(s.p, s.i + 1, 1); }}>
    <div class="story-top">
      <div id="segs" class="segs">${eater.meals.map((mid, k) => html`<span key=${eater.id + ':' + k}>${k === s.i
        ? html`<i key=${s.p + ':' + s.i} class=${'run' + (paused ? ' paused' : '')} onAnimationEnd=${() => showStory(s.p, s.i + 1, 1)}></i>`
        : html`<i class=${k < s.i ? 'done' : ''}></i>`}</span>`)}</div>
      <div id="storyHead" class="story-head">
        <button type="button" class="who" onClick=${() => openPerson(eater.id)}><${Avatar} name=${eater.name} src=${eater.avatar} crowned=${isMayor(eater.id)} /><span><b>${eater.name}</b><small>${ago(meal.at)}</small></span></button>
        <button type="button" class="close" aria-label="Закрыть" onClick=${() => closeLayer('story')}><${Icon} name="x" /></button>
      </div>
    </div>
    <div class="story-stage"><${Photo} key=${id} src=${ORIGIN + meal.photo} alt=${meal.items.join(', ')} /></div>
    <div class="story-foot"><p><button type="button" class="story-open" onClick=${() => openPost(id)}><b>${kcalHidden(meal) ? 'калории скрыты' : '~' + number(middle(meal)) + ' ккал'}</b>${meal.items.join(', ')}</button></p>${(meal.photos || []).length > 1 ? html`<span class="story-many" aria-label=${'Фото: ' + meal.photos.length}><${Icon} name="layers" />${meal.photos.length}</span>` : null}<${StoryReact} meal=${meal} /></div>
  </div>`;
}

function LastCall({ kind }) {
  const c = LAST_CALLS[kind];
  return html`<div class="finale">
    <p class="gate-logo" aria-hidden="true"><b>КАЛ</b>ории</p>
    <img class="finale-art" src="last-supper.webp" alt="" width="440" height="440" />
    <p class="finale-when">${c.when}</p>
    <h2>${c.title}</h2>
    <p>${c.text}</p>
    <button type="button" class="btn main" onClick=${() => closeLayer('lastcall')}>${c.button}</button>
  </div>`;
}

function Farewell() {
  return html`<main class="farewell">
    <div class="finale">
      <h1 class="gate-logo"><b>КАЛ</b>ории<br />всё.</h1>
      <p class="finale-dates">${OPENED_ON} — ${LAST_DAY} ${permDate(CLOSES_AT - 1).getUTCFullYear()}</p>
      <p>Мэр сложил полномочия, лента остыла. Спасибо всем, кто фоткал еду.</p>
      <a class="btn main" href="../">На главную</a>
    </div>
  </main>`;
}

function App() {
  const [, force] = useState(0);
  const fileRef = useRef(null), first = useRef(true);
  rerender = () => force((n) => n + 1);
  const sub = state.phase === 'app' ? subScreen() : null, subKey = sub ? sub.kind + ':' + (sub.id || '') : '';
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    scrollTo(0, subKey ? 0 : savedScroll);
  }, [subKey]);
  useLayoutEffect(() => { document.body.classList.toggle('gated', state.phase === 'gate'); });
  useLayoutEffect(() => { document.documentElement.classList.toggle('festive', festive(Date.now())); });
  const call = state.layers.find((l) => l.kind === 'lastcall');
  const lastCall = html`<${Modal} kind="lastcall" cls="lastcall" label="Объявление"><${LastCall} kind=${call && call.id} /><//>`;
  if (state.phase === 'boot') return html`${lastCall}<${Bar} />`;
  if (state.phase === 'gate') return html`${lastCall}<${Bar} /><main><${Gate} /></main>`;
  const pick = () => { if (!state.pending && fileRef.current) fileRef.current.click(); };
  return html`${lastCall}<${Bar} />
    <main>
      <${Home} hidden=${!!sub} pick=${pick} />
      ${sub && sub.kind === 'person' ? html`<${Person} key=${sub.id} id=${sub.id} />` : null}
      ${sub && sub.kind === 'board' ? html`<${Board} />` : null}
      ${sub && sub.kind === 'settings' ? html`<${Settings} />` : null}
      ${sub && sub.kind === 'inbox' ? html`<${Inbox} />` : null}
    </main>
    <input ref=${fileRef} id="file" type="file" accept="image/*" multiple hidden onChange=${(e) => {
      const list = Array.from(e.target.files || []);
      e.target.value = '';
      if (list.length > MAX_SHOTS) return toast('Не больше ' + MAX_SHOTS + ' фото в одну тарелку.');
      if (list.length) addMeal(list);
    }} />
    <${Modal} kind="post" cls="viewer" label="Тарелка"><${PostCard} /><//>
    <${Modal} kind="edit" cls="sheet" label="Твоя тарелка"><${EditCard} e=${state.editing} /><//>
    <${Modal} kind="ask" cls="ask" label="Пересчитать"><${AskCard} e=${state.editing} /><//>
    <${Modal} kind="say" cls="ask" label="Комментарий"><${SayCard} s=${state.saying} /><//>
    <${Modal} kind="forget" cls="ask" label="Удалить все данные"><${ForgetCard} /><//>
    <${Modal} kind="story" cls="story" label="История"><${StoryCard} s=${state.story} /><//>
    ${topDialog() ? null : html`<${Toast} />`}`;
}

addEventListener('popstate', (e) => {
  leaving = false;
  const ours = !!(e.state && e.state.kal), pasted = ours ? '' : linkIn(location.hash);
  popTo(ours ? e.state.depth : 0);
  if (!pasted) return;
  history.replaceState(null, '', location.pathname + location.search);
  pendingLink = pasted;
  openPendingLink();
});
addEventListener('pagehide', () => { flushEdit(true); finishToast(); });
function live() {
  if (document.hidden || !state.me || !state.home || state.loadingMore) return;
  refreshHome(true);
  const sub = subScreen();
  if (sub && sub.kind === 'person') loadPerson(sub.id);
  if (sub && sub.kind === 'board') loadBoard();
  if (sub && sub.kind === 'inbox') loadInbox(true);
}
function wake() {
  if (!document.hidden && Date.now() - refreshedAt > FEED_POLL_MS) live();
}
function tick() {
  if (closed(Date.now())) location.reload();
  else live();
}
addEventListener('scroll', () => { if (state.incoming.length && atTop()) showIncoming(); }, { passive: true });
document.addEventListener('visibilitychange', wake);
addEventListener('pageshow', (e) => { if (e.persisted) wake(); });

function start() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (!e.data || !e.data.open) return;
      pendingLink = e.data.open;
      openPendingLink();
    });
  }
  render(html`<${App} />`, document.getElementById('app'));
  openLastCall();
  setInterval(tick, FEED_POLL_MS);
  prepare();
  check();
}
function closeForGood() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then((r) => r && r.unregister(), () => {});
  render(html`<${Farewell} />`, document.getElementById('app'));
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
document.addEventListener('touchstart', () => {}, { passive: true });
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
if (closed(Date.now())) closeForGood();
else start();
