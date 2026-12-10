const V = new URL(import.meta.url).searchParams.get('v') || 'dev';
const R = await import(`./rules.js?v=${V}`);

const ICONS = 'gold,heart,aegis,cheese,gun,cross,pharmacy,bus,car,skull,apple,statue,bed,book,passport,scroll,chest,flag,spider,seven,crown,trophy,hourglass,target,gear,cards,strip,bottle,star,sun,rain,storm,snow,fog,moon,radio,tire,race,mvd,pin,sunset,barrier,license,meteor,bolt,shawarma,gres,ozon,wb,amber,kb,uschool,votes,chain,drip,shield,goldgun,bribe,lootbox,noads,xtwo,sale,card,kidney,sock,legbat,ad,spina,spinb,spinc,spind,twinka,twinkb,twinkc,flasha,flashb,glinta,glintb,glintc,opena,openb,openc,baryga,pawn'.split(',');
const ICONS_URL = `../img/gta-icons.png?v=${V}`;
const API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? `http://${location.hostname}:8787/api/dvizh` : 'https://broodmother.nouten.ru/api/dvizh';
const TOKEN_KEY = 'dvizhToken';
const LOCAL_KEY = 'dvizhLocal';
const TG_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
const tgAvailable = () => /^(broodmother\.ru|localhost|127\.0\.0\.1)$/.test(location.hostname);
const SFX = { hit: 'splat', combo5: 'doublekill', combo10: 'triplekill', combo15: 'ultrakill', combo20: 'rampage', win: 'cash', coins: 'coins', boss: 'roshan', first: 'firstblood', register: 'register', chest: 'chest', legend: 'legend' };
const TABS = [['district', 'Район', 'pin'], ['fight', 'Махач', 'skull'], ['games', 'Игры', 'cards'], ['shop', 'Барыга', 'chest'], ['top', 'Топ', 'trophy'], ['me', 'Я', 'heart']];

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let token = localStorage.getItem(TOKEN_KEY);
const local = { dismissed: {}, ...read(LOCAL_KEY, {}) };
const saveLocal = () => localStorage.setItem(LOCAL_KEY, JSON.stringify(local));

const S = { st: null, at: 0, tab: 'district', players: null, top: null, topTab: 'week', shopTab: 'baryga', badges: {}, busy: false, pick: null, boardX: null };
const press = { el: null, pending: false };
const PRESSABLE = '.btn, .tile, .tab, .seg button, .coach button, .sw-btn';
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (Math.round(n) || 0).toLocaleString('ru-RU');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  if (S.tab === 'me') render();
});
addEventListener('appinstalled', () => {
  installPrompt = null;
  toast('ДВИЖ на экране телефона. Зайди через иконку и вставь код входа, если попросит');
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const icon = (key) => `<i class="gi" style="background-position:${(ICONS.indexOf(key) / (ICONS.length - 1)) * 100}% 0" aria-hidden="true"></i>`;
const amt = (key, n, sign = '') => `<span class="amt">${sign}${fmt(n)}${icon(key)}</span>`;
const goldAmt = (n, sign) => amt('gold', n, sign);
const amounts = (gold, auth, sign) => [gold && amt('gold', Math.abs(gold), sign), auth && amt('star', Math.abs(auth), sign)].filter(Boolean).join(' ') || 'ничего';
const authAmt = (n, sign) => amt('star', n, sign);
const energyAmt = (n, sign) => amt('bolt', n, sign);
const costTag = (n) => `<span class="cost-tag">${icon('bolt')}${n}</span>`;
const votesAmt = (n, sign) => amt('votes', n, sign);
const hms = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':'); };
const nameHtml = (name, b = S.badges[name]) => `<span class="nm${b?.vip ? ' vip' : ''}">${b?.vip ? icon('crown') : ''}${esc(name)}</span>${b?.title ? ` <span class="ttl">${esc(b.title)}</span>` : ''}`;
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const span = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} д ${h} ч` : h ? `${h} ч ${m % 60} мин` : `${m % 60} мин`;
};
const stamp = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Yekaterinburg' });
document.documentElement.style.setProperty('--icons', `${ICONS.length * 100}%`);
document.documentElement.style.setProperty('--icons-img', `url(${ICONS_URL})`);
const FRAMES = { gold: ['spina', 4, 280], star: ['twinka', 3, 240], bolt: ['flasha', 2, 160], votes: ['glinta', 3, 240], lootbox: ['opena', 2, 300] };
function flick(el, key, fill = 'none') {
  const [first, frames, ms] = FRAMES[key];
  const i = ICONS.indexOf(first);
  if (!el || i < 0) return null;
  const at = (k) => `${(k / (ICONS.length - 1)) * 100}% 0`;
  el.getAnimations().forEach((a) => a.cancel());
  return el.animate([{ backgroundPosition: at(i) }, { backgroundPosition: at(i + frames) }], { duration: ms, easing: `steps(${frames})`, fill });
}

const serverNow = () => S.st.now + (Date.now() - S.at);
const energy = () => R.energyNow(S.st.me.energy, S.st.now, S.st.me.cap, serverNow());

async function api(method, path, body) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      cache: 'no-store',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined,
    });
  } catch {
    throw new Error('Сеть отвалилась. Проверь интернет');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && path !== '/join') {
    forget();
    throw new Error(data.error || 'Кто ты? Зайди заново');
  }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Что-то сломалось'), { status: res.status, data });
  if (data.state) take(data.state);
  return data;
}

function take(st) {
  S.st = st;
  S.at = Date.now();
}

function forget() {
  token = null;
  localStorage.removeItem(TOKEN_KEY);
  S.st = null;
  S.seen = null;
  S.pick = null;
  S.boardX = null;
  render();
}

function remember(t) {
  token = t;
  localStorage.setItem(TOKEN_KEY, t);
}

let actx = null;
const buffers = {};
function sfx(name) {
  if (!local.sound || !SFX[name]) return;
  actx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  const file = SFX[name];
  buffers[file] ||= fetch(`../sfx/g/${file}.mp3`).then((r) => r.arrayBuffer()).then((b) => actx.decodeAudioData(b)).catch(() => null);
  buffers[file].then((buf) => {
    if (!buf) return;
    const src = actx.createBufferSource();
    const gain = actx.createGain();
    gain.gain.value = 0.5;
    src.buffer = buf;
    src.connect(gain).connect(actx.destination);
    src.start();
  });
}

function toast(text, err) {
  toastHtml(esc(text), err);
}

function toastHtml(html, err) {
  const box = $('#toast');
  const el = document.createElement('div');
  el.className = `toast${err ? ' err' : ''}`;
  el.innerHTML = html;
  box.append(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), err ? 4200 : 3000);
}

function floatAt(target, html) {
  const r = target.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float';
  el.innerHTML = html;
  el.style.left = `${r.left + r.width / 2 - 30}px`;
  el.style.top = `${r.top}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 950);
}

const STEPS = [
  { id: 'task', when: (st) => !Object.keys(st.me.mastery).length, tab: 'district', target: '[data-pick="seeds"]', title: 'Первая движуха', text: `Тапни клетку «Толкнуть семки» и жми «Сделать». Движухи тратят ${icon('bolt')} энергию и дают ${icon('gold')} голду и ${icon('star')} авторитет.` },
  { id: 'bonus', when: (st) => st.bonus.ready, tab: 'district', target: '[data-pick="start"]', title: 'Общак', text: 'Клетка «Старт» — общак. Забирай каждый день: серия до 7 дней, общак жирнеет.' },
  { id: 'shop', when: (st) => !st.me.items.length, tab: 'shop', target: '[data-id="bahily"]', title: 'Загляни к Барыге', text: `Бахилы за ${goldAmt(15)} дают +1 защиты. Стволы поднимают урон.` },
  { id: 'donat', when: (st) => !st.me.votes && !st.donat.pays.mama, tab: 'shop', target: '#t-votes-chip', title: 'Донат', text: `${icon('votes')} Голоса — донатная валюта района. Мамина карта даёт 7 в день. Донат обязателен.` },
  { id: 'practice', when: () => !local.practiced, tab: 'fight', target: '[data-act="practice"]', title: 'Как махаться', text: 'Кулаки летят по двум дорожкам. Жми левую или правую половину экрана, когда кулак в рамке.' },
  { id: 'daily', when: (st) => !st.daily, tab: 'fight', target: '[data-act="daily"]', title: 'Махач дня', text: 'Раз в сутки, у всех одинаковый. Очки идут в рейтинг дня и бьют босса недели.' },
  { id: 'games', when: (st) => !Object.values(st.plays || {}).some(Boolean), tab: 'games', target: '[data-game="shells"]', title: 'Мини-игры', text: 'Напёрстки, шаурма, светофор и казино. Перед первой игрой покажу правила, потом — «Как играть».' },
  { id: 'raid', when: () => !local.raided && S.players?.length, tab: 'fight', target: '[data-act="raid"]', title: 'Наезд', text: `Нагни кента: заберёшь часть его ${icon('gold')} и ${icon('star')}. Отомстить он сможет сутки.` },
  { id: 'spit', when: () => !local.spat && S.players?.length, tab: 'fight', target: '[data-act="spit"]', title: 'Подстава', text: `Плюнь кенту в тарелку: у него ${energyAmt(R.SPIT.drain, '−')}, у тебя ${energyAmt(R.SPIT.cost, '−')}. Раз в день на кента.` },
  { id: 'chronicle', when: () => !local.chronicle, tab: 'top', target: '#chronicle', title: 'Хроника района', text: 'Кто кого нагнул, кто сорвал джекпот и кто стал Смотрящим.' },
  { id: 'telegram', when: (st) => tgAvailable() && !st.me.tg, tab: 'me', target: '#tg-link', title: 'Привяжи Telegram', text: 'Тогда с любого телефона зайдёшь кнопкой «Войти через Telegram», без кода. Прогресс останется.' },
  { id: 'code', when: (st) => !local.codeSaved && !st.me.tg, tab: 'me', target: '#code-copy', title: 'Сохрани код входа', text: 'Без него или Telegram с другого телефона и с экрана «Домой» не зайдёшь.' },
  { id: 'install', when: () => !standalone(), tab: 'me', target: '#install', title: 'ДВИЖ на экран телефона', text: 'Поставь игру как приложение: своя иконка, без адресной строки, открывается одним тапом.' },
];
const ODDS = { easy: 'легко', even: 'наравне', hard: 'тяжело' };

const GUIDES = {
  shells: { title: 'Напёрстки у рынка', lines: [
    'Шарик всегда стартует под средним напёрстком — тебе его покажут.',
    'Напёрстки перемешиваются. Следи глазами за тем, под которым шарик.',
    `Тыкни в нужный напёрсток. Угадал — ставка ${icon('gold')} ×2, не угадал — ставка уходит Барыге.`,
    'Ставки 20 / 50 / 100: чем больше ставка, тем больше и быстрее мешают. 5 игр в день.'] },
  shawarma: { title: 'Шаурма на скорость', lines: [
    'Ингредиенты подсвечиваются по очереди — это заказ клиента.',
    'Повтори заказ теми же кнопками в том же порядке.',
    'Каждый следующий заказ на один ингредиент длиннее. Ошибся — клиент ушёл, игра окончена.',
    `Стоит ${energyAmt(R.GAMES.shawarma.cost)}. За каждый собранный заказ ${goldAmt(15, '+')} и ${authAmt(1, '+')}. 5 игр в день.`,
    'В рекорды дня попадает игра, где собран хотя бы один заказ.'] },
  light: { title: 'Светофор на мосту', lines: [
    'Горит красный — жди и не дёргайся.',
    'Загорелся зелёный — жми в любое место экрана как можно быстрее.',
    'Нажал до зелёного или быстрее 0,1 секунды — фальстарт, как у спринтеров. Не нажал за 1,5 секунды — проспал.',
    `5 попыток, считается среднее время. Чем быстрее, тем больше ${icon('gold')} и ${icon('star')}. Стоит ${energyAmt(R.GAMES.light.cost)}, 5 игр в день.`,
    'В рекорды дня попадает игра, где хотя бы одна попытка без фальстарта.'] },
  slots: { title: 'Казино «Крипта»', lines: [
    'Выбери ставку и крути.',
    `Три семёрки — ×${R.SLOTS.jackpot}, три одинаковых — ×${R.SLOTS.triple}, пара — ×${R.SLOTS.pair}.`,
    'Чистая удача, и в среднем казино оставляет себе около 8% ставок. Джекпоты попадают в Хронику.',
    `${R.SLOTS.perDay} спинов в день.`] },
  donat: { title: 'Донат', lines: [
    'Донат обязателен для всех жителей района. Уклонистов Триада находит сама.',
    `${icon('votes')} Голоса добываются так: мамина карта раз в день, почка один раз, смены на ГРЭС за энергию, Триада за голду.`,
    'Часть покупок работает, часть — нет. Читай мелкий шрифт: потом претензии не принимаются.',
    'Авторитет за голоса не продаётся: наезд с золотым калашом приносит только голду.'] },
  spit: { title: 'Подстава', lines: [
    `Плюнь кенту в тарелку: он теряет ${energyAmt(R.SPIT.drain)}, ты тратишь ${energyAmt(R.SPIT.cost)}.`,
    `Одному кенту — раз в день. В одну тарелку за день плюют максимум ${R.SPIT.perVictimPerDay}.`,
    `${icon('gold')} и ${icon('star')} это не даёт — чисто нагадить. Подставы видны в Хронике.`] },
};
const guideHtml = (id) => `<h3>${GUIDES[id].title}</h3><ol class="howto">${GUIDES[id].lines.map((l) => `<li>${l}</li>`).join('')}</ol>`;
const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);

async function firstTime(id, ok) {
  if (local.guides?.[id]) return true;
  const go = await sheet(guideHtml(id), { ok, cancel: 'Не сейчас' });
  local.guides = { ...local.guides, [id]: true };
  saveLocal();
  return go;
}

function coachStep() {
  if (!S.st) return null;
  const step = STEPS.find((s) => !local.dismissed[s.id] && (local.replay || s.when(S.st)));
  if (!step && local.replay) {
    local.replay = false;
    saveLocal();
  }
  return step || null;
}

function render() {
  const app = $('#app');
  if (!token) return renderJoin(app);
  if (!S.st) {
    app.innerHTML = '<div class="loading">Грузим район…</div>';
    return;
  }
  if (press.el) {
    press.pending = true;
    return;
  }
  if (!$('#view')) {
    app.innerHTML = `<header class="top"><div class="top-row"><span class="who"><span id="t-name"></span> <span class="lvl" id="t-lvl"></span></span>
      <span class="chip" title="Голда">${icon('gold')}<span id="t-gold"></span></span>
      <span class="chip" title="Авторитет за неделю">${icon('star')}<span id="t-week"></span></span></div>
      <div class="stats"><div class="energy" role="img" id="t-energy"><i id="t-fill"></i><span>${icon('bolt')}<span id="t-e"></span><small id="t-next"></small></span></div>
      <button class="chip votes" id="t-votes-chip" data-act="donat" aria-label="Голоса — пополнить">${icon('votes')}<span id="t-votes"></span><b>+</b></button></div></header>
      <main id="view"></main>
      <nav class="tabs"><div class="tabs-in">${TABS.map(([id, name, ico]) => `<button class="tab" data-act="tab" data-tab="${id}">${icon(ico)}${name}<span class="dot" hidden></span></button>`).join('')}</div></nav>
      <div id="coach-slot"></div>`;
  }
  renderTop();
  renderTabs();
  $('#view').innerHTML = VIEWS[S.tab]();
  if (S.tab === 'district') placeBoard();
  if (S.tab === 'me') preloadTg();
  renderCoach();
}

function renderTop() {
  if (!$('#t-name') || !S.st) return;
  const me = S.st.me;
  const e = energy();
  $('#t-name').innerHTML = nameHtml(me.name, { vip: me.vip });
  $('#t-lvl').textContent = `ур.${me.level}`;
  $('#t-gold').textContent = fmt(me.gold);
  $('#t-week').textContent = fmt(me.week);
  $('#t-votes').textContent = fmt(me.votes);
  $('#t-fill').style.width = `${Math.min(100, (e / me.cap) * 100)}%`;
  $('#t-e').textContent = `${Math.floor(e)}/${me.cap}`;
  $('#t-next').textContent = e >= me.cap ? 'полная' : `+1 через ${mmss((1 - (e % 1)) * R.ENERGY_MS)}`;
  $('#t-energy').setAttribute('aria-label', `Энергия ${Math.floor(e)} из ${me.cap}`);
  if (S.seen) {
    if (me.gold > S.seen.gold) flick($('#t-gold').previousElementSibling, 'gold');
    if (me.week > S.seen.week) flick($('#t-week').previousElementSibling, 'star');
    if (me.votes > S.seen.votes) flick($('#t-votes-chip .gi'), 'votes');
    if (e - S.seen.energy > 1.5) flick($('#t-energy .gi'), 'bolt');
  }
  S.seen = { gold: me.gold, week: me.week, votes: me.votes, energy: e };
}

function renderTabs() {
  const st = S.st;
  const unseen = st.feed.some((f) => f.at > (local.seenFeed || 0));
  const dots = { district: st.bonus.ready, fight: !st.daily || st.revenge.length > 0, games: !Object.values(st.plays || {}).some(Boolean), me: unseen && S.tab !== 'me' };
  for (const tab of document.querySelectorAll('.tab')) {
    const id = tab.dataset.tab;
    if (S.tab === id) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
    tab.querySelector('.dot').hidden = !dots[id];
  }
}

function renderCoach() {
  const step = coachStep();
  const slot = $('#coach-slot');
  document.querySelectorAll('.coach-target').forEach((el) => el.classList.remove('coach-target'));
  document.body.classList.toggle('coached', !!step);
  if (!step) {
    slot.innerHTML = '';
    return;
  }
  const here = S.tab === step.tab;
  slot.innerHTML = `<div class="coach" role="status"><div style="flex:1"><b>${step.title}</b>${step.text}</div>
    <button data-act="${here ? 'coach-ok' : 'coach-go'}" data-step="${step.id}">${here ? 'Понял' : 'Туда'}</button></div>`;
  const target = here && $(step.target);
  if (!target) return;
  target.classList.add('coach-target');
  if (S.coachShown !== step.id) {
    S.coachShown = step.id;
    target.scrollIntoView({ block: 'center' });
  }
}

let pendingTg = null;

function renderJoin(app, suggested = '') {
  app.innerHTML = `<div class="join stack">
    <h1 class="logo">ДВИЖ<small>Добрянка. Авторитет сам себя не поднимет</small></h1>
    ${pendingTg ? '<p class="card">Telegram подтвердил. Ты тут впервые — придумай погоняло, и Telegram привяжется к новому персонажу.</p>'
      : '<p>Делай движухи, качай шмот, наезжай на кентов и бей босса недели. Каждый понедельник новый сезон, лучший становится Смотрящим.</p>'}
    <form id="join-form" class="stack" autocomplete="off">
      <label for="name">Как тебя звать на районе?</label>
      <input id="name" class="field" maxlength="16" minlength="2" autocomplete="nickname" enterkeyhint="go" value="${esc(suggested)}" required>
      <button class="btn wide">Зайти на район</button>
    </form>
    ${tgAvailable() && !pendingTg ? '<button class="btn wide tg-btn" data-act="tg-login">Войти через Telegram</button>' : ''}
    ${standalone() ? '<p class="muted">Ты зашёл с иконки — войди через Telegram или вставь код входа из браузера, и всё твоё вернётся.</p>' : ''}
    <button class="linkish" data-act="have-code">У меня уже есть код входа</button>
    <form id="code-form" class="stack" hidden>
      <input id="code" class="field" placeholder="Вставь код" autocomplete="off" required>
      <button class="btn wide ghost">Войти по коду</button>
    </form>
  </div>`;
  preloadTg();
}

const scripts = {};
const loadScript = (src) => (scripts[src] ||= new Promise((resolve, reject) => {
  const el = document.createElement('script');
  el.src = src;
  el.onload = resolve;
  el.onerror = () => { delete scripts[src]; reject(new Error('Не загрузилось. Проверь интернет')); };
  document.head.append(el);
}));

let tgReady = null;
const preloadTg = () => tgAvailable() && (tgReady ||= (async () => {
  S.config ||= await api('GET', '/config');
  if (S.config.tgClientId) await loadScript(TG_SCRIPT);
})().catch(() => { tgReady = null; }));

function telegramAuth() {
  if (!window.Telegram?.Login || !S.config?.tgClientId) {
    preloadTg();
    throw new Error(S.config && !S.config.tgClientId ? 'Вход через Telegram пока не настроен' : 'Telegram ещё грузится — нажми через секунду');
  }
  return Promise.race([
    new Promise((resolve, reject) => window.Telegram.Login.auth({ client_id: S.config.tgClientId, scope: ['profile'] }, (data) => {
      if (data?.id_token && !data.error) resolve(data.id_token);
      else reject(new Error(data?.error ? `Telegram: ${data.error}` : 'Вход через Telegram отменён'));
    })),
    sleep(90000).then(() => { throw new Error('Telegram не ответил. Попробуй ещё раз'); }),
  ]);
}

const ZONE = { center: '#ff4fb8', kama: '#4aa3ff', triada: '#ff4a4a' };
const ZONE_SHORT = { center: 'Центр', kama: 'Кама', triada: 'Триада' };
const TILE = { task: [64, 76], corner: [92, 92] };
const BOARD = (() => {
  const height = 336, lanes = [0.3, 0.68, 0.42, 0.74, 0.26, 0.58];
  const nodes = [{ kind: 'corner', id: 'start' }];
  for (const d of R.DISTRICTS) {
    for (const t of d.tasks) nodes.push({ kind: 'task', id: t.id, d, t });
    nodes.push({ kind: 'corner', id: `d-${d.id}`, d });
  }
  nodes.push({ kind: 'task', id: 'ghost-1', ghost: true }, { kind: 'task', id: 'ghost-2', ghost: true }, { kind: 'corner', id: 'soon' });
  let x = 70;
  nodes.forEach((n, i) => {
    const corner = n.kind === 'corner';
    if (corner && i) x += 40;
    n.x = x;
    n.y = corner ? height / 2 : Math.round((height * lanes[i % lanes.length] + (((i * 37) % 7) - 3) * 4) / 8) * 8;
    x += 96 + (corner ? 40 : 0);
  });
  const width = x + 20;
  const zones = R.DISTRICTS.map((d) => {
    const first = nodes.findIndex((n) => n.d === d), last = nodes.findLastIndex((n) => n.d === d);
    return { id: d.id, name: d.name, left: (nodes[first - 1].x + nodes[first].x) / 2, right: (nodes[last].x + nodes[last + 1].x) / 2 };
  });
  zones.push({ id: 'soon', name: 'Скоро', left: zones.at(-1).right, right: width });
  return { nodes, width, zones, byId: Object.fromEntries(nodes.map((n) => [n.id, n])) };
})();

function tileState(n, st) {
  if (n.id === 'start') return st.bonus.ready ? 'ready' : 'got';
  if (!n.d) return 'soon';
  if (!st.open.includes(n.d.id)) return 'locked';
  if (n.kind === 'corner') return R.districtDone(n.d, st.me.mastery) ? 'got' : 'todo';
  return (st.me.mastery[n.id] || 0) >= n.d.reps ? 'mastered' : 'open';
}
const frontier = (st) => BOARD.nodes.find((n) => n.kind === 'task' && tileState(n, st) === 'open') || BOARD.nodes.at(-1);
const picked = (st) => BOARD.byId[S.pick] || (st.bonus.ready ? BOARD.byId.start : frontier(st));
const masteredIn = (d, st) => d.tasks.filter((t) => (st.me.mastery[t.id] || 0) >= d.reps).length;
const pawnAt = (n) => `translate(${n.x - TILE[n.kind][0] / 2 - 12}px,${n.y - TILE[n.kind][1] / 2 - 26}px)`;

function tileHtml(n, st, sel) {
  const s = tileState(n, st), [w, h] = TILE[n.kind];
  const at = `left:${n.x - w / 2}px;top:${n.y - h / 2}px`;
  if (n.ghost) return `<span class="tile task ghost" aria-hidden="true" style="${at}"><span class="band">?</span><span class="ico">?</span></span>`;
  let body;
  if (n.id === 'soon') body = `<b>Пермь</b>${icon('barrier')}<span>скоро</span>`;
  else if (n.id === 'start') body = `<b>Старт</b>${icon('chest')}<span>Общак</span>`;
  else if (n.kind === 'corner') body = `<b>${ZONE_SHORT[n.d.id]}</b>${icon(s === 'got' ? 'trophy' : 'chest')}<span>${s === 'got' ? 'взято' : `+${fmt(n.d.gold)}`}</span>`;
  else {
    const k = Math.min(st.me.mastery[n.id] || 0, n.d.reps);
    const pips = Array.from({ length: n.d.reps }, (_, j) => `<i${j < k ? ' class="on"' : ''}></i>`).join('');
    body = `<span class="band">${icon('bolt')}${n.t.energy}</span><span class="ico">${icon(n.t.icon)}</span><span class="pips">${pips}</span>${s === 'mastered' ? `<span class="badge">${icon('star')}</span>` : ''}`;
  }
  const label = n.t ? n.t.name : n.d ? `${n.d.name}: награда за район` : n.id === 'soon' ? 'Пермь: скоро' : 'Общак';
  const kind = n.id === 'start' ? 'corner start' : n.kind === 'corner' ? 'corner' : 'task';
  return `<button class="tile ${kind} ${s}${sel ? ' sel' : ''}" data-act="pick" data-pick="${n.id}" aria-label="${label}" aria-pressed="${sel}"
    style="--c:${n.d ? ZONE[n.d.id] : 'var(--gold)'};${at}">${body}</button>`;
}

function boardPanel(st, n) {
  const s = tileState(n, st);
  const row = (ico, title, ...lines) => `<div class="bp-row">${icon(ico)}<div class="bp-body"><div class="title">${title}</div>${lines.filter(Boolean).join('')}</div></div>`;
  const meta = (html) => `<div class="bp-meta">${html}</div>`;
  if (n.id === 'soon') return row('barrier', 'Пермь: скоро', meta('Мост перекрыт блокпостом МВД. Откроем, когда договоримся с сержантом.'));
  if (n.id === 'start') {
    const b = st.bonus;
    return b.ready
      ? `${row('chest', `Общак: ${b.streak}-й день подряд`, meta(`${goldAmt(b.gold, '+')} ${energyAmt(b.energy, '+')} ${authAmt(b.auth, '+')}`), meta('Заходи каждый день: серия до 7 дней, общак жирнеет'))}<button class="btn gold wide" data-act="bonus">Забрать</button>`
      : row('chest', 'Общак на сегодня забран', meta(`Серия ${b.streak} д. Завтра снова здесь`));
  }
  if (n.kind === 'corner') {
    const next = R.DISTRICTS[R.DISTRICTS.indexOf(n.d) + 1];
    const how = s === 'got' ? (next ? `Открыт проход в «${next.name}»` : 'Весь район твой') : `Освой каждую движуху по ${n.d.reps} раз${next ? `, и откроется «${next.name}»` : ''}`;
    return row(s === 'got' ? 'trophy' : 'chest', `${n.d.name}: ${s === 'got' ? 'освоен' : 'награда за район'}`, meta(`${goldAmt(n.d.gold, '+')} ${authAmt(n.d.auth, '+')}`), meta(how));
  }
  const t = n.t;
  if (s === 'locked') {
    const prev = R.DISTRICTS[R.DISTRICTS.indexOf(n.d) - 1];
    return row(t.icon, t.name, meta(`Сначала освой «${prev.name}»: каждую движуху по ${prev.reps} раз`));
  }
  const k = Math.min(st.me.mastery[t.id] || 0, n.d.reps);
  return `${row(t.icon, t.name, meta(`<span class="amt">+${t.gold[0]}–${t.gold[1]}${icon('gold')}</span>${authAmt(t.auth, '+')}${k >= n.d.reps ? '<span class="done-mark">освоено</span>' : `<span>${k}/${n.d.reps}</span>`}`),
    `<span class="bar"><i style="width:${(k / n.d.reps) * 100}%"></i></span>`)}<button class="btn wide" data-act="task" data-id="${t.id}">Сделать ${costTag(t.energy)}</button>`;
}

function boardHtml(st, pick) {
  const fi = BOARD.nodes.indexOf(frontier(st));
  const trails = BOARD.nodes.slice(1).map((b, k) => {
    const a = BOARD.nodes[k], mid = Math.round((a.x + b.x) / 2);
    const cls = ['locked', 'soon'].includes(tileState(b, st)) ? 'locked' : k < fi ? 'trav' : 'ahead';
    return { d: `M${a.x} ${a.y}H${mid}V${b.y}H${b.x}`, cls: k === fi && cls === 'ahead' ? 'ahead next' : cls };
  });
  const zones = BOARD.zones.map((z) => `<div class="zone z-${z.id}" style="left:${z.left}px;width:${z.right - z.left}px"></div>
    <div class="zlabel" style="--c:${ZONE[z.id] || 'var(--muted)'};left:${z.left + 14}px">${z.name}</div>`).join('');
  return `<div class="map" id="map"><div class="map-in" style="width:${BOARD.width}px">${zones}
    <svg width="${BOARD.width}" height="336" shape-rendering="crispEdges">${trails.map((t) => `<path class="groove" d="${t.d}"/>`).join('')}${trails.map((t) => `<path class="trail ${t.cls}" d="${t.d}"/>`).join('')}</svg>
    ${BOARD.nodes.map((n) => tileHtml(n, st, n === pick)).join('')}
    <span class="pawn" style="transform:${pawnAt(pick)}">${icon('pawn')}</span></div></div>`;
}

function dnavHtml(st, current) {
  return `<nav class="dnav">${R.DISTRICTS.map((d) => {
    const locked = !st.open.includes(d.id);
    return `<button data-act="board-jump" data-d="${d.id}" style="--c:${ZONE[d.id]}" aria-current="${d.id === current}"${locked ? ' class="locked"' : ''}><i class="sw"></i>${ZONE_SHORT[d.id]} ${locked ? icon('skull') : `${masteredIn(d, st)}/${d.tasks.length}`}</button>`;
  }).join('')}</nav>`;
}

function boardCentre() {
  const board = $('#map');
  if (!board) return null;
  const mid = board.scrollLeft + board.clientWidth / 2;
  return BOARD.nodes.filter((n) => n.d).reduce((a, b) => (Math.abs(b.x - mid) < Math.abs(a.x - mid) ? b : a)).d.id;
}

function placeBoard() {
  const board = $('#map');
  if (!board) return;
  board.scrollLeft = S.boardX ?? picked(S.st).x - board.clientWidth * 0.4;
  S.boardX = board.scrollLeft;
}

const VIEWS = {
  district() {
    const st = S.st, pick = picked(st);
    return `<div class="map-card">${dnavHtml(st, (pick.d || (pick.id === 'soon' ? R.DISTRICTS.at(-1) : R.DISTRICTS[0])).id)}${boardHtml(st, pick)}</div><div class="card map-panel" id="map-panel">${boardPanel(st, pick)}</div>`;
  },

  fight() {
    const st = S.st, boss = st.boss, me = st.me, out = [];
    const left = Math.max(0, boss.hp - boss.dmg);
    out.push(`<div class="card"><div class="row"><span class="big-ico">${icon(boss.icon)}</span><div class="grow"><div class="title">Босс недели: ${esc(boss.name)}</div><div class="muted">«${esc(boss.line)}»</div></div></div>
      <div class="bar red"><i style="width:${(left / boss.hp) * 100}%"></i></div>
      <p class="muted">${boss.killed ? 'ЛЕЖИТ. Новый босс в понедельник' : `осталось ${fmt(left)} из ${fmt(boss.hp)} · твой вклад ${fmt(boss.mine)}`}</p>
      <div class="stack">${st.daily
        ? `<div class="muted">Махач дня: ${fmt(st.daily.skill)} очков. Завтра новый</div>`
        : '<button class="btn wide gold" data-act="daily">Махач дня · одна попытка</button>'}
      ${boss.killed ? '' : `<button class="btn wide ghost" data-act="boss">Добить босса ${costTag(R.COST.boss)}</button>`}</div></div>`);
    if (st.revenge.length) {
      out.push('<h2>Месть<small>бесплатно, добыча ×1.5</small></h2>');
      for (const r of st.revenge) {
        out.push(`<div class="card red row"><div class="grow"><div class="title">${esc(r.name)} нагнул тебя</div><div class="muted">забрал ${amounts(r.gold, r.auth)} · успей до ${stamp(r.until)}</div></div>
          <button class="btn red small" data-act="revenge" data-fight="${esc(r.fight)}">Отомстить</button></div>`);
      }
    }
    if (st.donat.kalash > 0) out.push(`<div class="card hot row"><span class="d-ico">${icon('goldgun')}</span><div class="grow"><div class="title">Золотой калаш заряжен ×${st.donat.kalash}</div><div class="muted">следующий наезд или месть: +${R.DONAT.kalash.atk} атаки, потом рассыпется</div></div></div>`);
    out.push(`<h2>Наехать на кента<small>твой урон ×${R.atkMult(me.atk).toFixed(2)}</small></h2>
      <p class="muted">Махач против кента: набьёшь нужный урон — заберёшь часть его ${icon('gold')} и ${icon('star')}. На каждого — раз в день, потом он сутки может отомстить.</p>
      <button class="linkish" data-act="howto" data-id="spit">Что за подстава «Плюнуть»?</button>`);
    if (!S.players) out.push('<div class="loading">Ищем кентов…</div>');
    else if (!S.players.length) out.push('<div class="card">Пока на районе никого. Кинь кентам ссылку: <b>broodmother.ru/dvizh</b></div>');
    else {
      const usual = Math.round(R.TYPICAL_SKILL * R.atkMult(me.atk));
      for (const p of S.players) {
        const odds = R.raidOdds(p.hp, me.atk);
        const stake = R.raidLoot(p, false);
        const raid = st.shieldFor > 0 ? '<span class="status">Ты под крышей — наезды отключены</span>'
          : p.shieldFor > 0 ? `<span class="status" data-until="${Date.now() + p.shieldFor}" data-format="span" data-prefix="Под крышей МВД ещё ">Под крышей МВД ещё ${span(p.shieldFor)}</span>`
          : p.protectedFor > 0
          ? `<span class="status" data-until="${Date.now() + p.protectedFor}" data-prefix="Отлёживается в ЦРБ ещё ">Отлёживается в ЦРБ ещё ${mmss(p.protectedFor)}</span>`
          : p.raidedToday ? '<span class="status">Уже нагнул сегодня — завтра снова</span>'
          : `<button class="btn small" data-act="raid" data-id="${p.id}">Наехать ${costTag(R.COST.raid)}</button>`;
        const spit = p.spat ? '<span class="status">Плюнул сегодня</span>' : p.spitFull ? '<span class="status">Тарелка полна</span>'
          : `<button class="btn small ghost" data-act="spit" data-id="${p.id}">Плюнуть ${costTag(R.SPIT.cost)}</button>`;
        out.push(`<div class="card foe"><div class="foe-head"><span class="title">${nameHtml(p.name)}</span><span class="lvl">ур.${p.level}</span><span class="odds odds-${odds}">${ODDS[odds]}</span></div>
          <dl class="kv"><dt>Нужно урона</dt><dd>${fmt(p.hp)} <span class="muted">· ты обычно ~${fmt(usual)}</span></dd><dt>На кону</dt><dd>${stake.gold || stake.auth ? `${goldAmt(stake.gold)} ${authAmt(stake.auth)}` : '<span class="muted">пусто — брать нечего</span>'}</dd></dl>
          <div class="foe-acts">${raid}${spit}</div></div>`);
      }
    }
    out.push(`<h2>Тренировка</h2><button class="btn wide ghost" data-act="practice">Груша в спортзале · без наград</button>`);
    if (st.shieldFor > 0) out.push(`<p class="muted">${icon('shield')} Ты под крышей МВД ещё <span data-until="${Date.now() + st.shieldFor}" data-format="span">${span(st.shieldFor)}</span>. Наезжать нельзя, отомстить тебе — можно</p>`);
    if (st.protectedFor > 0) out.push(`<p class="muted" data-until="${Date.now() + st.protectedFor}" data-prefix="Тебя только что нагнули — отлёживаешься в ЦРБ, никто не тронет ещё ">Тебя только что нагнули — отлёживаешься в ЦРБ ещё ${mmss(st.protectedFor)}</p>`);
    return out.join('');
  },

  shop() {
    const seg = `<div class="seg" role="group">${[['baryga', 'Барыга', 'chest'], ['donat', 'Донат', 'votes']].map(([id, name, ico]) => `<button data-act="shop-tab" data-id="${id}" aria-pressed="${S.shopTab === id}">${icon(ico)} ${name}</button>`).join('')}</div>`;
    if (S.shopTab === 'donat') return seg + donatView();
    const st = S.st, me = st.me, out = [seg];
    out.push(`<h2>Энергетик<small>сегодня ${st.drinks}/${R.DRINK.perDay}</small></h2>
      <div class="card row"><span class="d-ico">${icon(R.DRINK.icon)}</span><div class="grow"><div class="title">${R.DRINK.name}</div><div class="muted">${energyAmt(R.DRINK.energy, '+')} · ${R.DRINK.note}</div></div>
      <button class="btn small" data-act="buy" data-id="${R.DRINK.id}" ${st.drinks >= R.DRINK.perDay ? 'disabled' : ''}>${goldAmt(R.DRINK.price)}</button></div>`);
    out.push(`<h2>Шмот и стволы<small>атака ${me.atk} · защита ${me.def}</small></h2>`);
    for (const it of R.ITEMS) {
      const owned = me.items.includes(it.id);
      const stat = it.atk ? `+${it.atk} атаки` : `+${it.def} защиты`;
      const action = owned ? '<span class="done-mark">есть</span>'
        : me.level < it.level ? `<span class="muted">ур.${it.level}</span>`
        : `<button class="btn small${me.gold >= it.price ? '' : ' ghost'}" data-act="buy" data-id="${it.id}">${goldAmt(it.price)}</button>`;
      out.push(`<div class="card row${owned ? '' : me.level < it.level ? ' lock' : ''}"><span class="d-ico">${icon(it.icon)}</span><div class="grow"><div class="title">${it.name}</div><div class="muted">${stat} · ${it.note}</div></div>${action}</div>`);
    }
    return out.join('');
  },

  games() {
    const st = S.st, plays = st.plays || {}, out = [];
    const head = (id, desc) => `<div class="row"><span class="d-ico">${icon(R.GAMES[id]?.icon || 'seven')}</span><div class="grow"><div class="title">${id === 'slots' ? 'Казино «Крипта»' : R.GAMES[id].name}</div><div class="muted">${desc}</div></div></div>`;
    const foot = (id, limit) => `<div class="row g-foot"><span class="muted grow">сегодня ${plays[id] || 0}/${limit}</span><button class="btn small ghost" data-act="howto" data-id="${id}">Как играть</button></div>`;
    const unit = { shawarma: (n) => `${n} ${plural(n, 'заказ', 'заказа', 'заказов')}`, light: (n) => `${n} мс` };
    const records = (id) => {
      const rec = st.records?.[id];
      if (!rec) return '';
      const best = rec.best ? `Рекорд дня: <b>${esc(rec.best.name)}</b> — ${unit[id](rec.best.score)}` : 'Рекорда дня пока нет — займи первое место';
      const mine = rec.mine === null ? (plays[id] ? 'Твои игры сегодня в рекорды не попали' : '') : `Твой лучший сегодня: ${unit[id](rec.mine)}`;
      return `<p class="g-rec">${best}${mine ? `<br><span class="muted">${mine}</span>` : ''}</p>`;
    };
    const done = (id, limit) => (plays[id] || 0) >= limit;
    out.push('<h2>Мини-игры<small>новые попытки в полночь</small></h2>');
    out.push(`<div class="card" data-game="shells">${head('shells', `Следи за шариком. Угадал — ставка ${icon('gold')} ×2`)}${st.donat.bribe > 0 ? `<p class="g-rec">${icon('bribe')} Напёрсточник подкуплен: подмигнёт в следующей игре ×${st.donat.bribe}</p>` : ''}
      <div class="g-levels">${done('shells', R.GAMES.shells.perDay) ? '<span class="muted">на сегодня всё</span>' : R.SHELLS.levels.map((l, i) => `<button class="btn small" data-act="game" data-id="shells" data-level="${i}">${goldAmt(l.bet)}</button>`).join('')}</div>
      ${foot('shells', R.GAMES.shells.perDay)}</div>`);
    for (const [id, desc] of [['shawarma', 'Запомни заказ и собери шаурму. Каждый раунд длиннее'], ['light', 'Жми на зелёный быстрее всех. Фальстарт — мимо']]) {
      out.push(`<div class="card" data-game="${id}">${head(id, desc)}
        <div class="g-levels">${done(id, R.GAMES[id].perDay) ? '<span class="muted">на сегодня всё</span>' : `<button class="btn small" data-act="game" data-id="${id}">Играть ${costTag(R.GAMES[id].cost)}</button>`}</div>
        ${records(id)}${foot(id, R.GAMES[id].perDay)}</div>`);
    }
    out.push(`<div class="card" data-game="slots">${head('slots', 'Однорукий бандит. Три семёрки — ×' + R.SLOTS.jackpot)}
      <div class="g-levels">${done('slots', R.SLOTS.perDay) ? '<span class="muted">казино закрыто до завтра</span>' : '<button class="btn small" data-act="casino">Зайти в казино</button>'}</div>
      ${foot('slots', R.SLOTS.perDay)}</div>`);
    return out.join('');
  },

  top() {
    const t = S.top, out = [];
    if (!t) return '<div class="loading">Считаем авторитет…</div>';
    out.push(t.smotryashchiy
      ? `<div class="card crown row">${icon('crown')}<div class="grow"><div class="title">Смотрящий: ${nameHtml(t.smotryashchiy)}</div><div class="muted">лучший прошлой недели</div></div></div>`
      : '<div class="card crown row">' + icon('crown') + '<div class="grow"><div class="title">Смотрящего пока нет</div><div class="muted">лучший этой недели получит корону в понедельник</div></div></div>');
    out.push(`<div class="seg" role="group">${[['week', 'Неделя'], ['day', 'Сегодня'], ['all', 'Всё']].map(([id, name]) => `<button data-act="top-tab" data-id="${id}" aria-pressed="${S.topTab === id}">${name}</button>`).join('')}</div>`);
    const mine = { week: S.st.me.week, all: S.st.me.auth, day: S.st.daily?.skill ?? 0 };
    const flex = (id) => (S.st.donat.flex > serverNow() ? { score: t[id].find((r) => r.name === S.st.me.name)?.score ?? mine[id] } : null);
    const board = (rows, unit = '', bought = null) => {
      const list = rows.map((r, i) => ({ ...r, pos: i + 1 }));
      const shown = bought ? [{ name: S.st.me.name, score: bought.score, pos: '1*' }, ...list.filter((r) => r.name !== S.st.me.name)] : list;
      return shown.length
        ? `<ol class="board">${shown.map((r) => `<li class="${r.name === S.st.me.name ? 'me' : ''}"><span class="pos">${r.pos}</span><span>${nameHtml(r.name)}</span><span class="pts">${fmt(r.score)}${unit}</span></li>`).join('')}</ol>${bought ? '<p class="fine">*первое место куплено. Видно только тебе</p>' : ''}`
        : '<div class="card">Пока пусто. Будь первым.</div>';
    };
    if (S.topTab === 'day') {
      out.push('<h2>Махач дня</h2>', board(t.day, '', flex('day')), '<h2>Шаурма<small>заказов подряд</small></h2>', board(t.records?.shawarma || []), '<h2>Светофор<small>средняя реакция</small></h2>', board(t.records?.light || [], ' мс'));
    } else {
      out.push(S.topTab === 'week'
        ? `<p class="muted">По ${icon('star')} авторитету за неделю. До конца сезона: <span data-until="${Date.now() + (t.weekEnds - serverNow())}" data-format="span">${span(t.weekEnds - serverNow())}</span></p>`
        : `<p class="muted">По ${icon('star')} авторитету за всё время</p>`);
      out.push(board(t[S.topTab], icon('star'), flex(S.topTab)));
    }
    out.push('<button class="btn ghost wide" data-act="chronicle" id="chronicle">Хроника района</button>');
    return out.join('');
  },

  me() {
    const st = S.st, me = st.me;
    const lo = R.xpFor(me.level), hi = R.xpFor(me.level + 1);
    const feed = st.feed.map((f) => `<li><time>${stamp(f.at)}</time>${feedLine(f)}</li>`).join('');
    return `<h2>${esc(me.name)}<small>уровень ${me.level}</small></h2>
      <div class="card"><div class="row"><span class="grow">Опыт ${fmt(me.xp - lo)} / ${fmt(hi - lo)}</span><span class="muted">всего ${authAmt(me.auth)}</span></div>
        <div class="bar green"><i style="width:${((me.xp - lo) / (hi - lo)) * 100}%"></i></div>
        <p class="muted">Атака ${me.atk} · защита ${me.def} · урон ×${R.atkMult(me.atk).toFixed(2)} · максимум ${energyAmt(me.cap)}</p></div>
      ${titlesHtml(st)}
      ${tgAvailable() ? `<h2>Вход через Telegram</h2>
      <div class="card stack">${me.tg
        ? '<div class="muted">Telegram привязан. С любого телефона жми «Войти через Telegram» — и ты дома. Код входа тоже работает.</div><button class="linkish" data-act="tg-unlink">Отвязать Telegram</button>'
        : '<div class="muted">Привяжи Telegram — тогда код входа не понадобится: с нового телефона просто «Войти через Telegram». Прогресс останется как есть.</div><button class="btn wide tg-btn" id="tg-link" data-act="tg-link">Привязать Telegram</button>'}</div>` : ''}
      <h2>Код входа</h2>
      <div class="card stack"><div class="muted">С ним зайдёшь с другого телефона или с иконки на экране «Домой». Никому не кидай — это твой аккаунт.</div>
        <div class="code">${esc(token)}</div>
        <button class="btn wide gold" id="code-copy" data-act="copy-code">Скопировать код</button></div>
      <h2>Приложение</h2>
      <div class="card stack">${standalone()
        ? '<div class="muted">Ты уже в приложении. Красавчик.</div>'
        : `<div class="muted">${installPrompt ? 'Поставь ДВИЖ как приложение: иконка на экране, без адресной строки.' : 'iPhone: в Safari нажми «Поделиться» → «На экран Домой». Android: меню браузера → «Установить приложение».'} У иконки своё хранилище — сначала скопируй код входа выше.</div>
          <button class="btn wide ${installPrompt ? 'gold' : 'ghost'}" id="install" data-act="install">${installPrompt ? 'Установить на телефон' : 'Как поставить на экран'}</button>`}</div>
      <h2>Настройки</h2>
      <div class="card stack">
        <button class="btn wide ghost" data-act="sound">Звук: ${local.sound ? 'вкл' : 'выкл'}</button>
        <button class="btn wide ghost" data-act="reset-guide">Показать подсказки заново</button>
        <button class="btn wide ghost" data-act="cover">Спрятать игру за приказом</button>
        <div class="muted">Тапни по приказу, чтобы вернуться. На компе — клавиша Esc.</div>
      </div>
      <h2>Что было</h2>${feed ? `<ul class="feed">${feed}</ul>` : '<p class="muted">Пока тихо.</p>'}`;
  },
};

function feedLine(f) {
  const who = esc(f.other || 'кто-то');
  switch (f.kind) {
    case 'raided': return `${who} нагнул тебя: ${amounts(f.gold, f.auth, '−')}`;
    case 'avenged': return `${who} отомстил тебе: ${amounts(f.gold, f.auth, '−')}`;
    case 'defended': return `Ты отбился от ${who}: ${authAmt(f.auth, '+')}`;
    case 'bosskill': return `Босс недели лёг. Твоя доля: ${amounts(f.gold, f.auth, '+')}`;
    case 'district': return `Район «${esc(R.DISTRICTS.find((d) => d.id === f.ref)?.name || f.ref)}» твой: ${goldAmt(f.gold, '+')} ${authAmt(f.auth, '+')}`;
    case 'spat': return `${who} плюнул тебе в тарелку: ${energyAmt(Number(f.ref) || 0, '−')}`;
    default: return esc(f.kind);
  }
}

function chronicleLine(e) {
  const who = `<b>${nameHtml(e.who)}</b>`, whom = `<b>${nameHtml(e.whom)}</b>`;
  switch (e.kind) {
    case 'raid': return `${who} нагнул ${whom}: ${amounts(e.gold, e.auth, '+')}`;
    case 'revenge': return `${who} отомстил ${whom}: ${amounts(e.gold, e.auth, '+')}`;
    case 'spit': return `${who} плюнул в тарелку ${whom}`;
    case 'district': return `${who} подмял район «${esc(e.ref)}»`;
    case 'slots': return `${who} сорвал джекпот в «Крипте»: ${goldAmt(e.gold, '+')}`;
    case 'shawarma': return `${who} собрал ${fmt(e.gold / 15)} заказов шаурмы подряд`;
    case 'donat': return { vip: `${who} купил VIP за ${R.DONAT.vip.price} голосов. Мама в шоке`, shield: `${who} купил крышу у МВД. Ссыкло`, starter: `${who} повёлся на стартовый набор −90%` }[e.ref] || '';
    case 'drop': return `${who} выбил ${icon('legbat')} Биту Шрёдингера из сундука`;
    case 'topup': return `${who} продал почку за ${R.PAY.kidney.votes} голосов`;
    case 'join': return `${who} заехал на район`;
    case 'boss': return `Босс недели «${esc(e.ref)}» повержен`;
    case 'king': return `${who} стал Смотрящим: ${authAmt(e.auth)} за неделю`;
    default: return '';
  }
}

async function refresh() {
  if (!token) return;
  try {
    await api('GET', '/me');
    if (S.tab === 'fight') ({ players: S.players, badges: S.badges } = await api('GET', '/players'));
    if (S.tab === 'top') {
      S.top = await api('GET', '/top');
      S.badges = S.top.badges;
    }
    render();
  } catch (e) {
    if (token) toast(e.message, true);
  }
}

function switchTab(tab) {
  const changed = S.tab !== tab;
  S.tab = tab;
  if (tab === 'me') {
    local.seenFeed = Math.max(local.seenFeed || 0, ...S.st.feed.map((f) => f.at));
    saveLocal();
  }
  render();
  if (changed) {
    const view = $('#view');
    if (view) {
      // Перезапускаем вход только при смене вкладки, а не при обновлении данных.
      view.classList.remove('bm-tab-in');
      void view.offsetWidth;
      view.classList.add('bm-tab-in');
    }
  }
  window.scrollTo(0, 0);
  if (tab === 'fight' || tab === 'top') refresh();
}

let phaserReady = null;
const loadPhaser = () => (phaserReady ||= new Promise((resolve, reject) => {
  if (window.Phaser) return resolve(window.Phaser);
  const s = document.createElement('script');
  s.src = `../js/phaser.min.js?v=${V}`;
  s.onload = () => resolve(window.Phaser);
  s.onerror = () => { phaserReady = null; reject(new Error('Махач не загрузился. Проверь интернет')); };
  document.head.append(s);
}));

async function play(fight) {
  const [Phaser, { runFight }] = await Promise.all([loadPhaser(), import(`./fight.js?v=${V}`), document.fonts.load('700 16px Monocraft'), document.fonts.load('16px Monocraft')]);
  const mount = document.createElement('div');
  mount.id = 'fight';
  document.body.append(mount);
  try {
    return await runFight({ R, Phaser, mount, fight, iconFrame: ICONS.indexOf(fight.icon), iconsUrl: ICONS_URL, sfx });
  } finally {
    mount.remove();
  }
}

async function submit(fight, payload) {
  for (let i = 0; ; i++) {
    try {
      return await api('POST', '/hit', { id: fight.id, ...payload, v: R.VERSION });
    } catch (e) {
      if (e.status || i >= 3) throw e;
      toast('Сеть моргнула, отправляю ещё раз…', true);
      await sleep(1500 * (i + 1));
    }
  }
}

const verdict = (skill) => (skill >= 400 ? 'Ты машина. Триада присматривается' : skill >= 250 ? 'Норм, на районе уважают' : skill >= 150 ? 'Сойдёт для Добрянки' : 'Иди качайся к Палычу в гараж');

function sheet(html, { ok = 'Дальше', cancel = null } = {}) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<div class="sheet-btns">${cancel ? `<button class="btn ghost" data-act="close-sheet" data-result="0">${cancel}</button>` : ''}<button class="btn gold" data-act="close-sheet" data-result="1">${ok}</button></div></div>`;
  document.body.append(m);
  m.querySelector('[data-result="1"]').focus();
  return new Promise((resolve) => { m.done = resolve; });
}

function grades(r) {
  return `<div class="grades"><div><b>${r.perfect}</b>чётко</div><div><b>${r.good}</b>норм</div><div><b>${r.ok}</b>еле-еле</div><div><b>${r.miss + r.wild}</b>мимо</div></div>
    <p class="muted">Лучшее комбо ×${r.maxCombo} · ${r.beats} кулаков</p>`;
}

function outcome(kind, fight, out) {
  if (out.expired) return '<h3>Махач протух</h3><p>Слишком долго. Попытка сгорела.</p>';
  if (out.bot) return '<h3>Слишком ровно</h3><p>Так чётко бьют только боты. Попытка сгорела — бей руками.</p>';
  const r = out.result;
  const head = { daily: `Махач дня: ${fmt(r.skill)}`, boss: `По боссу: ${fmt(out.damage)}`, raid: '', revenge: '' }[kind];
  let body = '';
  if (kind === 'daily') body = `<p>${goldAmt(out.reward.gold, '+')} ${authAmt(out.reward.auth, '+')} · по боссу прилетело ${fmt(out.damage)}.</p><p class="muted">${verdict(r.skill)}</p>`;
  if (kind === 'boss') body = `<p>${goldAmt(out.reward.gold, '+')}</p>`;
  if (out.killed) body += `<p class="title" style="color:var(--green)">${esc(out.killed)} ЛЕЖИТ! Все, кто бил, получили долю.</p>`;
  if (kind === 'raid' || kind === 'revenge') {
    if (!out.won) return `<h3>${esc(fight.name)} отбился</h3><p>Нужно было ${fmt(out.hp)} урона, у тебя ${fmt(out.damage)}.${out.lost ? ` Он забрал у тебя ${authAmt(out.lost)}.` : ''} Купи ствол у Барыги или потренируйся.</p>${grades(r)}`;
    const loot = out.loot;
    const text = loot.blocked ? 'Без добычи: он лежит в ЦРБ или кто-то из вас под крышей МВД.'
      : loot.gold || loot.auth ? `${goldAmt(loot.gold, '+')} ${authAmt(loot.auth, '+')} — ровно столько ${esc(fight.name)} и потерял.`
      : `У ${esc(fight.name)} пусто: ни ${icon('gold')}, ни ${icon('star')} за неделю.`;
    const golden = out.golden ? '<p class="muted">Золотой калаш рассыпался. Авторитет за такой наезд не дают — только голду.</p>' : '';
    return `<h3>${kind === 'revenge' ? 'Отомстил' : 'Нагнул'} ${esc(fight.name)}!</h3><p>${text}</p>${golden}${grades(r)}`;
  }
  return `<h3>${head}</h3>${body}${grades(r)}`;
}

function gameOutcome(kind, out) {
  if (out.expired) return '<h3>Игра протухла</h3><p>Слишком долго — попытка сгорела.</p>';
  if (out.bot) return '<h3>Слишком ровно</h3><p>У людей так не бывает. Попытка сгорела — жми руками.</p>';
  const r = out.result, rw = out.reward;
  const gain = rw.gold || rw.auth ? `<p>${goldAmt(rw.gold, '+')}${rw.auth ? ` ${authAmt(rw.auth, '+')}` : ''}</p>` : '';
  if (kind === 'shells') return r.won ? `<h3>Угадал!</h3><p>Ставка ${goldAmt(out.bet)} → ${goldAmt(rw.gold, '+')}</p>` : `<h3>Мимо</h3><p>Ставка ${goldAmt(out.bet)} уходит Барыге. Шарик был под ${['левым', 'средним', 'правым'][r.answer]}.</p>`;
  if (kind === 'shawarma') return `<h3>${r.score ? `Собрал ${r.score} ${plural(r.score, 'заказ', 'заказа', 'заказов')}` : 'Клиент ушёл сразу'}</h3>${gain}${r.score ? '' : '<p class="muted">Без собранных заказов в рекорды дня не попадаешь.</p>'}<p class="muted">${r.score >= 8 ? 'Шаурмен от бога' : r.score >= 5 ? 'В «Шаурму 24» берут на полставки' : 'Палыч и то быстрее заворачивает'}</p>`;
  return `<h3>Среднее: ${fmt(r.score)} мс</h3><ol class="l-times">${r.times.map((t) => `<li>${t >= R.LIGHT.falseStart ? 'мимо' : `${t} мс`}</li>`).join('')}</ol>${gain}
    <p class="muted">${r.score <= 220 ? 'Реакция как у Азиза при виде ментов' : r.score <= 300 ? 'Норм, права выдадут' : 'Бабушки на переходе быстрее'}</p>`;
}

async function startGame(kind, level) {
  if (S.busy || !(await firstTime(kind, 'Погнали'))) return;
  S.busy = true;
  let stage = null;
  try {
    const G = await import(`./games.js?v=${V}`);
    const { fight } = await api('POST', '/fight', { kind, level });
    stage = G.openStage(R.GAMES[kind].name);
    const play = { shells: G.playShells, shawarma: G.playShawarma, light: G.playLight }[kind];
    const run = await play({ R, stage, fight, icon, sfx, plural, goldAmt });
    const out = await submit(fight, { input: run.input });
    if (run.reveal && out.result) await run.reveal(out.result.answer);
    stage.close();
    stage = null;
    if (out.reward?.gold || out.reward?.auth) sfx('win');
    sheet(gameOutcome(kind, out));
  } catch (e) {
    toast(e.message, true);
  } finally {
    stage?.close();
    S.busy = false;
    render();
  }
}

async function openCasino() {
  if (S.busy || !(await firstTime('slots', 'Погнали'))) return;
  S.busy = true;
  try {
    const G = await import(`./games.js?v=${V}`);
    const stage = G.openSlots({ R, icon, spin: (bet) => api('POST', '/slots', { bet }), spinsLeft: R.SLOTS.perDay - (S.st.plays?.slots || 0), gold: S.st.me.gold, goldAmt });
    await stage.closed;
    stage.close();
  } catch (e) {
    toast(e.message, true);
  } finally {
    S.busy = false;
    render();
  }
}

async function startFight(kind, extra = {}) {
  if (S.busy) return;
  S.busy = true;
  try {
    if (kind === 'practice') {
      const fight = { kind, seed: (Math.random() * 2 ** 32) >>> 0, diff: 0.35, hp: null, atk: S.st.me.atk, name: 'Груша в спортзале', icon: 'target' };
      await loadPhaser();
      const { result } = await play(fight);
      local.practiced = true;
      saveLocal();
      sheet(`<h3>Тренировка: ${fmt(result.skill)}</h3><p class="muted">${verdict(result.skill)}. Не считается — для разминки.</p>${grades(result)}`);
      return;
    }
    await loadPhaser();
    const { fight } = await api('POST', '/fight', { kind, ...extra });
    fight.icon = kind === 'raid' || kind === 'revenge' ? 'skull' : S.st.boss.icon;
    const { taps } = await play(fight);
    const out = await submit(fight, { taps });
    if (kind === 'raid' || kind === 'revenge') {
      local.raided = true;
      saveLocal();
    }
    if (out.won || out.killed) sfx(out.killed ? 'boss' : 'win');
    sheet(outcome(kind, fight, out));
    if (S.tab === 'fight') S.players = (await api('GET', '/players')).players;
  } catch (e) {
    if (e.data?.reload) sheet(`<h3>Игра обновилась</h3><p>${esc(e.message)}</p><button class="btn wide" data-act="reload">Перезагрузить</button>`);
    else toast(e.message, true);
  } finally {
    S.busy = false;
    render();
  }
}

function cover(on) {
  let el = $('#cover');
  if (!on) {
    el?.remove();
    document.title = 'ДВИЖ — Добрянка';
    return;
  }
  const today = new Date().toLocaleDateString('ru-RU', { timeZone: 'Asia/Yekaterinburg' });
  el = document.createElement('div');
  el.id = 'cover';
  el.dataset.act = 'uncover';
  el.innerHTML = `<div class="doc"><div class="meta"><span>г. Добрянка</span><span>${today}</span></div>
    <h1>ПРИКАЗ № 228</h1><p style="text-align:center"><b>О проведении инвентаризации семечек подсолнечника</b></p>
    <p>В целях упорядочения учёта остатков и в соответствии с внутренним регламентом</p><p><b>ПРИКАЗЫВАЮ:</b></p>
    <ol><li>Провести инвентаризацию остатков семечек на складе в срок до конца квартала.</li>
    <li>Назначить ответственным за проведение инвентаризации участкового.</li>
    <li>Результаты инвентаризации оформить актом и представить на утверждение.</li>
    <li>Контроль за исполнением настоящего приказа оставляю за собой.</li></ol>
    <div class="sign"><span>Участковый</span><span>__________ М.П.</span></div></div>`;
  document.body.append(el);
  document.title = 'Приказ № 228 — 1С:Предприятие';
}

const ADS = [
  'Казино «Крипта»: ×100 к депозиту. Вывод через Триаду',
  'Знакомства: 3 одинокие бабушки в 200 м от тебя',
  'Курсы трейдинга от Азиза: из нуля в ноль за 3 дня',
  'Шаурма 24: вторая шаурма бесплатно, если первая выжила',
  'Займ до зарплаты под 1337% годовых. Без справок, под почку',
];
const PAY_STEPS = {
  mama: ['Звоним маме…', 'Мама ищет очки…', 'Мама думает…'],
  kidney: ['Ищем покупателя…', 'Едем в ЦРБ…', 'Главврач надевает бахилы…'],
  gres: ['Едем на ГРЭС…', 'Таскаем медь…', 'Мастер подписывает табель…'],
  triada: ['Звоним Триаде…', 'Триада считает…', 'Триада пишет в тетрадку…'],
};
const PAY_SPENT = { mama: 'мамино терпение', kidney: '1 почка (б/у)', gres: 'смена и здоровье', triada: 'долг перед Триадой' };
const PAY_VERDICT = { mama: 'мама одобрила', kidney: 'за почку дали', gres: 'смена принесла', triada: 'Триада отсыпала' };
const OFFER_END = Date.now() + R.DAY - 1000;
const BOUGHT = {
  starter: () => `Стартовый набор твой: ${icon('crown')} VIP на 3 дня, ${icon('goldgun')} калаш заряжен, ${energyAmt(R.DONAT.starter.energy, '+')}`,
  vip: () => `${icon('crown')} Ты VIP. Мама в шоке`,
  drip: () => `Капельница поставлена: ${energyAmt(R.DONAT.drip.energy, '+')}`,
  kalash: () => `${icon('goldgun')} Золотой калаш заряжен на следующий наезд`,
  shield: () => `${icon('shield')} Ты под крышей МВД на сутки. Район уже в курсе`,
  bribe: () => `${icon('bribe')} Напёрсточник подкуплен. Подмигнёт в следующей игре`,
  flex: () => `${icon('trophy')} Сутки ты первый в топе. На своём экране`,
  noads: () => 'Реклама отключена. Навсегда. Её было много',
  xtwo: () => `${icon('xtwo')} Опыт удвоен*. *в твоём воображении`,
};

function donatCard({ id, title, ico, name, note, fine, price, was, status, cls = '' }) {
  const action = status ? `<span class="status">${status}</span>`
    : `<button class="btn small ${S.st.me.votes >= price ? 'gold' : 'ghost'}" data-act="donat-buy" data-id="${id}"${title ? ` data-title="${title}"` : ''}>${was ? `<s class="was">${was}</s>` : ''}${votesAmt(price)}</button>`;
  return `<div class="card row${cls}"><span class="d-ico">${icon(ico)}</span><div class="grow"><div class="title">${name}</div><div class="muted">${note}</div>${fine ? `<div class="fine">${fine}</div>` : ''}</div>${action}</div>`;
}

function donatView() {
  const st = S.st, me = st.me, d = st.donat, D = R.DONAT, now = serverNow(), out = [];
  const until = (t, label) => (t ? ` · <b class="lvl">${label} ещё <span data-until="${Date.now() + (t - now)}" data-format="span">${span(t - now)}</span></b>` : '');
  out.push(`<img class="donat-banner" src="../img/donat-banner.png?v=${V}" alt="Лавка доната" width="128" height="56">`);
  out.push(`<div class="card row donat-head"><span class="d-ico">${icon('votes')}</span><div class="grow"><div class="title">Голоса: ${fmt(me.votes)}</div><div class="muted">донат обязателен. Должников Триада находит сама</div></div><button class="btn small green" data-act="topup">Пополнить</button></div>`);
  if (!d.bought.noads) out.push(`<div class="card ad row">${icon('ad')}<div class="grow"><small>РЕКЛАМА</small>${ADS[Math.floor(now / 60000) % ADS.length]}</div></div>`);
  if (!d.bought.starter) {
    out.push('<h2>Акция<small>только сегодня*</small></h2>');
    out.push(donatCard({ id: 'starter', ico: 'sale', name: `${D.starter.name} −90%`, note: D.starter.note, price: D.starter.price, was: D.starter.was, cls: ' offer',
      fine: `до конца акции <span data-until="${OFFER_END}" data-format="hms">${hms(OFFER_END - Date.now())}</span> · *продлевается каждый раз, как ты заходишь` }));
  }
  out.push('<h2>Статус<small>видно всем</small></h2>');
  out.push(donatCard({ id: 'vip', ico: 'crown', name: D.vip.name, note: `на ${D.vip.vipDays} дней: ${D.vip.note}${until(d.vip, 'активен')}`, fine: D.vip.fine, price: D.vip.price }));
  const titleRows = Object.entries(R.TITLES).filter(([, t]) => t.price).map(([id, t]) => {
    const act = d.titles.includes(id) ? `<span class="status">${d.title === id ? 'надет' : 'твой'}</span>`
      : `<button class="btn small ${me.votes >= t.price ? 'gold' : 'ghost'}" data-act="donat-buy" data-id="title" data-title="${id}">${votesAmt(t.price)}</button>`;
    return `<div class="row title-row"><span class="grow">«${t.name}»</span>${act}</div>`;
  }).join('');
  out.push(`<div class="card"><div class="row"><span class="d-ico">${icon('chain')}</span><div class="grow"><div class="title">Титул рядом с ником</div><div class="muted">в топе, хронике и у кентов. Надеть и снять — в «Я»</div></div></div>${titleRows}</div>`);
  out.push('<h2>Буст<small>работает по-настоящему</small></h2>');
  out.push(donatCard({ id: 'drip', ico: 'drip', name: D.drip.name, note: `${energyAmt(D.drip.energy, '+')} · ${D.drip.note}`, price: D.drip.price, status: d.drips >= D.drip.perDay ? 'вене нужен отдых — завтра' : null }));
  out.push(donatCard({ id: 'kalash', ico: 'goldgun', name: D.kalash.name, note: `+${D.kalash.atk} атаки ${D.kalash.note}${d.kalash ? ` · <b class="lvl">заряжено ×${d.kalash}</b>` : ''}`, fine: D.kalash.fine, price: D.kalash.price }));
  const shieldNext = d.shieldAt + D.shield.cooldownHours * 3600000 - now;
  out.push(donatCard({ id: 'shield', ico: 'shield', name: D.shield.name, note: `${D.shield.note}${until(d.shield, 'под крышей')}`, fine: D.shield.fine, price: D.shield.price,
    status: d.shieldAt && shieldNext > 0 && !d.shield ? `следующая через ${span(shieldNext)}` : d.shield ? 'крыша есть' : null }));
  out.push(donatCard({ id: 'bribe', ico: 'bribe', name: D.bribe.name, note: `${D.bribe.note}${d.bribe ? ` · <b class="lvl">подкуплен ×${d.bribe}</b>` : ''}`, price: D.bribe.price }));
  out.push('<h2>Удача</h2>');
  out.push(donatCard({ id: 'chest', ico: 'lootbox', name: D.chest.name, note: `${D.chest.note}: носки, голда, капельница, калаш, титул или ${icon('legbat')} Бита Шрёдингера`, fine: D.chest.fine, price: D.chest.price }));
  out.push('<h2>Для мажоров<small>чистые понты</small></h2>');
  out.push(donatCard({ id: 'flex', ico: 'trophy', name: D.flex.name, note: `${D.flex.note}${until(d.flex, 'ты первый')}`, fine: D.flex.fine, price: D.flex.price }));
  out.push(donatCard({ id: 'noads', ico: 'noads', name: D.noads.name, note: D.noads.note, fine: D.noads.fine, price: D.noads.price, status: d.bought.noads ? 'куплено' : null }));
  out.push(donatCard({ id: 'xtwo', ico: 'xtwo', name: D.xtwo.name, note: D.xtwo.note, fine: D.xtwo.fine, price: D.xtwo.price, status: d.bought.xtwo ? 'АКТИВЕН*' : null }));
  out.push('<p class="fine">Голоса возврату и обмену не подлежат. Авторитет за голоса не продаётся: наезд с калашом даёт только голду.</p>');
  return out.join('');
}

function titlesHtml(st) {
  const d = st.donat, now = serverNow();
  const rows = d.titles.map((t) => `<div class="row"><span class="grow">${icon('chain')} ${esc(R.TITLES[t].name)}</span>${d.title === t
    ? '<button class="btn small ghost" data-act="wear" data-id="">Снять</button>'
    : `<button class="btn small" data-act="wear" data-id="${t}">Надеть</button>`}</div>`).join('');
  const vip = d.vip ? `<div class="muted">${icon('crown')} VIP ещё <span data-until="${Date.now() + (d.vip - now)}" data-format="span">${span(d.vip - now)}</span></div>` : '';
  const xtwo = d.bought.xtwo ? `<div class="muted">${icon('xtwo')} ×2 опыт: АКТИВЕН*</div><div class="fine">*в твоём воображении</div>` : '';
  return `<h2>Титул и понты<small>${votesAmt(st.me.votes)}</small></h2><div class="card stack">${rows || '<div class="muted">Титулов нет. Купи в Донате — видно всем рядом с ником.</div>'}${vip}${xtwo}
    <button class="btn wide ghost" data-act="donat">${icon('votes')} В донат</button></div>`;
}

function pick(html) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.picker = true;
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<div class="sheet-btns"><button class="btn ghost" data-act="close-sheet" data-result="">Отмена</button></div></div>`;
  document.body.append(m);
  return new Promise((resolve) => { m.done = resolve; });
}

async function paying(steps, work) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet pay" role="status"><div class="drop-big">${icon('card')}</div><p class="title center" id="pay-step">${steps[0]}</p><p class="muted center">Не закрывай страницу: транзакция под контролем МВД Добрянки</p></div>`;
  document.body.append(m);
  try {
    const job = work();
    job.catch(() => {});
    for (const step of steps) {
      m.querySelector('#pay-step').textContent = step;
      await sleep(600);
    }
    return await job;
  } finally {
    m.remove();
  }
}

async function topupFlow() {
  const d = S.st.donat;
  const pack = await pick(`<h3>Пополнить голоса</h3><p class="muted">Выбирай пакет. Отказ не принимается.</p>
    ${R.PACKS.map((p) => `<button class="pick" data-act="close-sheet" data-result="${p.id}">${icon('votes')}<span class="grow"><b>${fmt(p.votes)} голосов</b>${p.tag ? ` <span class="tag">${p.tag}</span>` : ''}</span><span class="rub">${fmt(p.rub)} ₽</span></button>`).join('')}`);
  if (!pack) return;
  const p = R.PACKS.find((x) => x.id === pack);
  const left = (id, m) => (m.once ? 1 : m.perDay) - d.pays[id];
  const method = await pick(`<h3>Чем платим за ${fmt(p.votes)} голосов?</h3><p class="muted">Возврата нет. Чарджбэк — это статья.</p>
    ${Object.entries(R.PAY).map(([id, m]) => {
      const off = left(id, m) <= 0;
      const cost = m.energy ? ` ${energyAmt(m.energy, '−')}` : m.gold ? ` ${goldAmt(m.gold, '−')}` : '';
      return `<button class="pick" data-act="close-sheet" data-result="${id}"${off ? ' disabled' : ''}>${icon(m.icon)}<span class="grow"><b>${m.name}</b><br><span class="muted">${off ? m.limit : `${m.note}${m.once ? '' : ` · осталось ${left(id, m)}`}`}</span></span><span class="amt">+${m.votes}${icon('votes')}${cost}</span></button>`;
    }).join('')}`);
  if (!method) return;
  const m = R.PAY[method];
  const r = await paying(PAY_STEPS[method], () => api('POST', '/topup', { method }));
  sfx('register');
  const no = `${S.st.me.id}-${String(serverNow() % 100000).padStart(5, '0')}`;
  await sheet(`<h3>Чек № 228-${no}</h3>
    <div class="receipt"><div><span>Товар</span><span>${fmt(p.votes)} голосов</span></div><div><span>Цена</span><span>${fmt(p.rub)} ₽</span></div>
      <div><span>Оплата</span><span>${m.name}</span></div><div><span>Списано</span><b>${PAY_SPENT[method]}</b></div><div><span>Начислено</span><b>+${r.votes} голосов</b></div></div>
    ${r.votes < p.votes ? `<p>Хотел ${fmt(p.votes)}, ${PAY_VERDICT[method]} ${r.votes}.</p>` : ''}
    <p class="muted">Чек передан в Триаду. Претензии — лично, в гаражах за «Дружбой».</p>`, { ok: 'Принято' });
  render();
}

async function chestReveal(drop) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet"><div class="drop-big shake">${icon('lootbox')}</div><p class="title center">Открываем сундук…</p></div>`;
  document.body.append(m);
  sfx('chest');
  await sleep(900);
  await flick(m.querySelector('.gi'), 'lootbox', 'forwards')?.finished.catch(() => {});
  m.remove();
  const legend = drop.id === 'legbat' && !drop.dup;
  if (legend) sfx('legend');
  const gain = drop.dup ? `${drop.item ? 'Вторую биту кот Шрёдингера унёс' : 'Ты и так везунчик'}. Взамен ${goldAmt(drop.gold, '+')}`
    : drop.gold ? goldAmt(drop.gold, '+') : drop.energy ? energyAmt(drop.energy, '+') : drop.charge ? 'заряд на следующий наезд'
    : drop.title ? 'титул уже в «Я»' : drop.item ? `+${R.ITEM[drop.item].atk} атаки навсегда` : esc(drop.note || '');
  await sheet(`<div class="drop-big${legend ? ' legend' : ''}">${icon(drop.icon)}</div><h3 class="center">${legend ? 'ЛЕГЕНДАРКА! ' : ''}${esc(drop.name)}</h3><p class="center">${gain}</p>`, { ok: 'Забрать' });
}

async function buyDonat(el) {
  const { id, title } = el.dataset;
  const price = title ? R.TITLES[title].price : R.DONAT[id].price;
  if (S.st.me.votes < price) return toastHtml(`Не хватает: нужно ${votesAmt(price)}. Пополни — должникам на районе не рады`, true);
  const r = await api('POST', '/donat', title ? { id: 'title', title } : { id });
  sfx('win');
  if (r.drop) await chestReveal(r.drop);
  else toastHtml(BOUGHT[id]?.() ?? `Титул «${esc(R.TITLES[title].name)}» твой и уже надет`);
  render();
}

const ACTIONS = {
  tab: (el) => switchTab(el.dataset.tab),
  'coach-go': (el) => switchTab(STEPS.find((s) => s.id === el.dataset.step).tab),
  'coach-ok': (el) => {
    local.dismissed[el.dataset.step] = true;
    saveLocal();
    const next = coachStep();
    if (next && next.tab !== S.tab) switchTab(next.tab);
    else renderCoach();
  },
  'reset-guide': () => {
    local.dismissed = {};
    local.replay = true;
    S.coachShown = null;
    saveLocal();
    switchTab(STEPS[0].tab);
    toast('Подсказки снова с тобой — пройдём всё с начала');
  },
  async task(el) {
    const t = R.TASKS[el.dataset.id];
    const e = energy();
    if (e < t.energy) return toastHtml(`Не хватает ${icon('bolt')}. +1 через ${mmss((1 - (e % 1)) * R.ENERGY_MS)} или выпей энергетик у Барыги`, true);
    const r = await api('POST', '/task', { id: t.id });
    floatAt(el, `${goldAmt(r.gold, '+')} ${authAmt(r.auth, '+')}`);
    sfx('coins');
    if (r.district) toastHtml(`Район «${esc(r.district.name)}» твой! ${goldAmt(r.district.gold, '+')} ${authAmt(r.district.auth, '+')}`);
    render();
  },
  async bonus() {
    const r = await api('POST', '/bonus');
    toastHtml(`Общак забран: ${goldAmt(r.gold, '+')} ${energyAmt(r.energy, '+')} ${authAmt(r.auth, '+')} · серия ${r.streak} д.`);
    sfx('coins');
    S.pick = frontier(S.st).id;
    render();
    const board = $('#map');
    board?.scrollTo({ left: BOARD.byId[S.pick].x - board.clientWidth * 0.4, behavior: 'smooth' });
  },
  pick(el) {
    const n = BOARD.byId[el.dataset.pick];
    S.pick = n.id;
    document.querySelectorAll('.tile.sel').forEach((t) => {
      t.classList.remove('sel');
      t.setAttribute('aria-pressed', 'false');
    });
    el.classList.add('sel');
    el.setAttribute('aria-pressed', 'true');
    $('.pawn').style.transform = pawnAt(n);
    $('#map-panel').innerHTML = boardPanel(S.st, n);
  },
  'board-jump': (el) => {
    const n = BOARD.nodes.find((x) => x.d?.id === el.dataset.d);
    $('#map').scrollTo({ left: n.x - 60, behavior: 'smooth' });
  },
  async buy(el) {
    const id = el.dataset.id;
    const price = id === R.DRINK.id ? R.DRINK.price : R.ITEM[id].price;
    if (S.st.me.gold < price) return toastHtml(`Не хватает: нужно ${goldAmt(price)}`, true);
    await api('POST', '/buy', { id });
    toastHtml(id === R.DRINK.id ? `Сердце стучит. ${energyAmt(R.DRINK.energy, '+')}` : `Куплено: ${R.ITEM[id].name}`);
    sfx('win');
    render();
  },
  daily: () => startFight('daily'),
  boss: () => {
    if (energy() < R.COST.boss) return toastHtml(`Нужно ${energyAmt(R.COST.boss)}`, true);
    return startFight('boss');
  },
  raid: (el) => {
    if (energy() < R.COST.raid) return toastHtml(`Нужно ${energyAmt(R.COST.raid)}`, true);
    return startFight('raid', { target: Number(el.dataset.id) });
  },
  revenge: (el) => startFight('revenge', { fight: el.dataset.fight }),
  practice: () => startFight('practice'),
  game: (el) => startGame(el.dataset.id, el.dataset.level === undefined ? undefined : Number(el.dataset.level)),
  casino: () => openCasino(),
  'shop-tab': (el) => {
    S.shopTab = el.dataset.id;
    render();
    if (S.shopTab === 'donat') firstTime('donat', 'Понятно');
  },
  donat: () => {
    S.shopTab = 'donat';
    switchTab('shop');
    firstTime('donat', 'Понятно');
  },
  topup: () => topupFlow(),
  'donat-buy': (el) => buyDonat(el),
  async wear(el) {
    const r = await api('POST', '/title', { id: el.dataset.id });
    toast(r.title ? `Титул «${R.TITLES[r.title].name}» надет` : 'Титул снят');
    render();
  },
  howto: (el) => sheet(guideHtml(el.dataset.id)),
  async 'tg-login'() {
    const id_token = await telegramAuth();
    const r = await api('POST', '/tg/login', { id_token });
    if (r.linked) {
      remember(r.token);
      toast(`С возвращением, ${r.state.me.name}`);
      render();
      return;
    }
    pendingTg = id_token;
    renderJoin($('#app'), r.suggested);
    $('#name').focus();
  },
  async 'tg-link'() {
    const id_token = await telegramAuth();
    await api('POST', '/tg/link', { id_token });
    local.codeSaved = true;
    saveLocal();
    toast('Telegram привязан. Теперь заходи с любого телефона через него');
    render();
  },
  async 'tg-unlink'() {
    if (!(await sheet(`<h3>Отвязать Telegram?</h3><p>Заходить с других телефонов снова придётся по коду входа. Сохрани его сейчас:</p><div class="code">${esc(token)}</div>`, { ok: 'Отвязать', cancel: 'Оставить' }))) return;
    await api('POST', '/tg/unlink');
    toast('Telegram отвязан');
    render();
  },
  async install() {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice.catch(() => null);
      installPrompt = null;
      render();
      return;
    }
    sheet(`<h3>ДВИЖ на экран телефона</h3><ol class="howto">
      <li>Сначала привяжи Telegram или скопируй код входа во вкладке «Я» — у иконки своё хранилище.</li>
      <li>iPhone: открой broodmother.ru/dvizh в Safari, нажми «Поделиться» → «На экран Домой» → «Добавить».</li>
      <li>Android: меню браузера (три точки) → «Установить приложение» или «Добавить на гл. экран».</li>
      <li>Открой ДВИЖ с иконки и войди через Telegram или вставь код: «У меня уже есть код входа».</li></ol>`);
  },
  async spit(el) {
    if (!(await firstTime('spit', 'Плюнуть'))) return;
    if (energy() < R.SPIT.cost) return toastHtml(`Нужно ${energyAmt(R.SPIT.cost)}`, true);
    const r = await api('POST', '/spit', { target: Number(el.dataset.id) });
    local.spat = true;
    saveLocal();
    toastHtml(`Плюнул ${esc(r.name)} в тарелку: у него ${energyAmt(r.drained, '−')}`);
    S.players = (await api('GET', '/players')).players;
    render();
  },
  cover: () => cover(true),
  uncover: () => cover(false),
  'top-tab': (el) => {
    S.topTab = el.dataset.id;
    render();
  },
  async chronicle() {
    local.chronicle = true;
    saveLocal();
    renderCoach();
    const r = await api('GET', '/chronicle');
    S.badges = r.badges;
    await sheet(`<h3>Хроника района</h3><p class="muted">Заметные события района. Время примерное — до части дня.</p>
      ${r.events.length ? `<ul class="feed">${r.events.map((e) => `<li><time>${esc(e.when)}</time>${chronicleLine(e)}</li>`).join('')}</ul>` : '<p>Пока тихо.</p>'}`, { ok: 'Закрыть' });
  },
  async 'copy-code'() {
    try {
      await navigator.clipboard.writeText(token);
      toast('Код скопирован. Сохрани его в заметки');
    } catch {
      toast('Не скопировалось — выдели код и скопируй руками', true);
    }
    local.codeSaved = true;
    saveLocal();
    renderCoach();
  },
  sound: () => { local.sound = !local.sound; saveLocal(); if (local.sound) sfx('coins'); render(); },
  'have-code': () => { $('#code-form').hidden = false; $('#code').focus(); },
  'close-sheet': (el) => {
    const m = el.closest('.modal');
    m.remove();
    m.done?.(m.picker ? el.dataset.result || null : el.dataset.result === '1');
  },
  reload: () => location.reload(),
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !ACTIONS[el.dataset.act]) return;
  if (el.tagName === 'BUTTON' && el.dataset.act !== 'close-sheet') el.disabled = true;
  try {
    await ACTIONS[el.dataset.act](el);
  } catch (err) {
    toast(err.message, true);
  } finally {
    if (el.isConnected) el.disabled = false;
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button');
  btn.disabled = true;
  try {
    if (form.id === 'join-form') {
      const r = await api('POST', '/join', { name: $('#name').value, ...(pendingTg ? { id_token: pendingTg } : {}) });
      pendingTg = null;
      remember(r.token);
    } else if (form.id === 'code-form') {
      remember($('#code').value.trim());
      try {
        await api('GET', '/me');
      } catch (err) {
        forget();
        throw err;
      }
    }
    render();
  } catch (err) {
    if (form.id === 'join-form' && pendingTg && (err.status === 403 || err.status === 409)) {
      pendingTg = null;
      renderJoin($('#app'));
    }
    toast(err.message, true);
  } finally {
    btn.disabled = false;
  }
});

function release() {
  press.el?.classList.remove('is-pressed');
  press.el = null;
  if (press.pending) {
    press.pending = false;
    setTimeout(render, 170);
  }
}

document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest(PRESSABLE);
  if (!el || el.disabled || e.button > 0) return;
  press.el = el;
  el.classList.add('is-pressed');
});
document.addEventListener('pointerup', release);
document.addEventListener('scroll', (e) => {
  if (e.target.id !== 'map') return;
  S.boardX = e.target.scrollLeft;
  const current = boardCentre();
  document.querySelectorAll('.dnav button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.d === current)));
}, { capture: true, passive: true });
document.addEventListener('pointercancel', release);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#fight')) cover(!$('#cover'));
});

let ticks = 0;
setInterval(() => {
  if (!S.st || document.hidden) return;
  renderTop();
  if (++ticks % 9 === 0 && !S.st.donat.pays.mama) flick($('#t-votes-chip .gi'), 'votes');
  document.querySelectorAll('[data-until]').forEach((el) => {
    const left = Number(el.dataset.until) - Date.now();
    const f = el.dataset.format;
    el.textContent = `${el.dataset.prefix || ''}${f === 'span' ? span(left) : f === 'hms' ? hms(left) : mmss(left)}`;
  });
}, 1000);
setInterval(() => { if (!document.hidden && !S.busy && !$('#fight') && !$('#game')) refresh(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !S.busy) refresh(); });

render();
if (token) {
  await refresh();
  const news = S.st?.feed.filter((f) => f.at > (local.seenFeed || 0) && (f.kind === 'raided' || f.kind === 'avenged'));
  if (news?.length) toastHtml(`Пока тебя не было: ${feedLine(news[0])}`, true);
}
