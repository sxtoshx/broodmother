const V = new URL(import.meta.url).searchParams.get('v') || 'dev';
const R = await import(`./rules.js?v=${V}`);

const ICONS = 'gold,heart,aegis,cheese,gun,cross,pharmacy,bus,car,skull,apple,statue,bed,book,passport,scroll,chest,flag,spider,seven,crown,trophy,hourglass,target,gear,cards,strip,bottle,star,sun,rain,storm,snow,fog,moon,radio,tire,race,mvd,pin,sunset,barrier,license,meteor,bolt,shawarma,gres,ozon,wb,amber,kb,uschool'.split(',');
const ICONS_URL = '../img/gta-icons.png';
const API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? `http://${location.hostname}:8787/api/dvizh` : 'https://broodmother.nouten.ru/api/dvizh';
const TOKEN_KEY = 'dvizhToken';
const LOCAL_KEY = 'dvizhLocal';
const SFX = { hit: 'splat', combo5: 'doublekill', combo10: 'triplekill', combo15: 'ultrakill', combo20: 'rampage', win: 'cash', coins: 'coins', boss: 'roshan', first: 'firstblood' };
const TABS = [['district', 'Район', 'pin'], ['fight', 'Махач', 'skull'], ['shop', 'Барыга', 'chest'], ['top', 'Топ', 'trophy'], ['me', 'Я', 'heart']];

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let token = localStorage.getItem(TOKEN_KEY);
const local = { dismissed: {}, ...read(LOCAL_KEY, {}) };
const saveLocal = () => localStorage.setItem(LOCAL_KEY, JSON.stringify(local));

const S = { st: null, at: 0, tab: 'district', players: null, top: null, topTab: 'week', busy: false };
const press = { el: null, pending: false };
const PRESSABLE = '.btn, .task, .tab, .seg button, .odin, .coach button';
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('ru-RU');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const icon = (key) => `<i class="gi" style="background-position:${(ICONS.indexOf(key) / (ICONS.length - 1)) * 100}% 0" aria-hidden="true"></i>`;
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const span = (ms) => {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} д ${h} ч` : h ? `${h} ч ${m % 60} мин` : `${m % 60} мин`;
};
const stamp = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Yekaterinburg' });
document.documentElement.style.setProperty('--icons', `${ICONS.length * 100}%`);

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
  const box = $('#toast');
  const el = document.createElement('div');
  el.className = `toast${err ? ' err' : ''}`;
  el.textContent = text;
  box.append(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), err ? 4200 : 3000);
}

function floatAt(target, text) {
  const r = target.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float';
  el.textContent = text;
  el.style.left = `${r.left + r.width / 2 - 30}px`;
  el.style.top = `${r.top}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 950);
}

const STEPS = [
  { id: 'task', when: (st) => !Object.keys(st.me.mastery).length, tab: 'district', target: '[data-id="seeds"]', title: 'Первая движуха', text: 'Жми «Толкнуть семки». Движухи тратят энергию и дают голду и авторитет.' },
  { id: 'bonus', when: (st) => st.bonus.ready, tab: 'district', target: '[data-act="bonus"]', title: 'Общак', text: 'Заходи каждый день: серия до 7 дней, общак жирнеет.' },
  { id: 'shop', when: (st) => !st.me.items.length, tab: 'shop', target: '[data-id="bahily"]', title: 'Загляни к Барыге', text: 'Бахилы за 15 голды дают +1 защиты. Стволы поднимают урон.' },
  { id: 'practice', when: () => !local.practiced, tab: 'fight', target: '[data-act="practice"]', title: 'Как махаться', text: 'Кулаки летят по двум дорожкам. Жми левую или правую половину экрана, когда кулак в рамке.' },
  { id: 'daily', when: (st) => !st.daily, tab: 'fight', target: '[data-act="daily"]', title: 'Махач дня', text: 'Раз в сутки, у всех одинаковый. Очки идут в рейтинг дня и бьют босса недели.' },
  { id: 'raid', when: () => !local.raided && S.players?.length, tab: 'fight', target: '[data-act="raid"]', title: 'Наезд', text: 'Нагни кента: заберёшь голду и авторитет. Отомстить он сможет сутки.' },
  { id: 'code', when: () => !local.codeSaved, tab: 'me', target: '#code-copy', title: 'Сохрани код входа', text: 'Без него с другого телефона или с экрана «Домой» не зайдёшь.' },
];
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
      <span class="chip" title="Авторитет за неделю">${icon('star')}<span id="t-week"></span></span>
      <button class="odin" data-act="cover" aria-label="Спрятать игру">1С</button></div>
      <div class="stats"><div class="energy" role="img" id="t-energy"><i id="t-fill"></i><span>${icon('bolt')}<span id="t-e"></span><small id="t-next"></small></span></div></div></header>
      <main id="view"></main>
      <nav class="tabs"><div class="tabs-in">${TABS.map(([id, name, ico]) => `<button class="tab" data-act="tab" data-tab="${id}">${icon(ico)}${name}<span class="dot" hidden></span></button>`).join('')}</div></nav>
      <div id="coach-slot"></div>`;
  }
  renderTop();
  renderTabs();
  $('#view').innerHTML = VIEWS[S.tab]();
  renderCoach();
}

function renderTop() {
  if (!$('#t-name') || !S.st) return;
  const me = S.st.me;
  const e = energy();
  $('#t-name').textContent = me.name;
  $('#t-lvl').textContent = `ур.${me.level}`;
  $('#t-gold').textContent = fmt(me.gold);
  $('#t-week').textContent = fmt(me.week);
  $('#t-fill').style.width = `${Math.min(100, (e / me.cap) * 100)}%`;
  $('#t-e').textContent = `${Math.floor(e)}/${me.cap}`;
  $('#t-next').textContent = e >= me.cap ? 'полная' : `+1 через ${mmss((1 - (e % 1)) * R.ENERGY_MS)}`;
  $('#t-energy').setAttribute('aria-label', `Энергия ${Math.floor(e)} из ${me.cap}`);
}

function renderTabs() {
  const st = S.st;
  const unseen = st.feed.some((f) => f.at > (local.seenFeed || 0));
  const dots = { district: st.bonus.ready, fight: !st.daily || st.revenge.length > 0, me: unseen && S.tab !== 'me' };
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

function renderJoin(app) {
  app.innerHTML = `<div class="join stack">
    <h1 class="logo">ДВИЖ<small>Добрянка. Авторитет сам себя не поднимет</small></h1>
    <p>Делай движухи, качай шмот, наезжай на кентов и бей босса недели. Каждый понедельник новый сезон, лучший становится Смотрящим.</p>
    <form id="join-form" class="stack" autocomplete="off">
      <label for="name">Как тебя звать на районе?</label>
      <input id="name" class="field" maxlength="16" minlength="2" autocomplete="nickname" enterkeyhint="go" required>
      <button class="btn wide">Зайти на район</button>
    </form>
    <button class="linkish" data-act="have-code">У меня уже есть код входа</button>
    <form id="code-form" class="stack" hidden>
      <input id="code" class="field" placeholder="Вставь код" autocomplete="off" required>
      <button class="btn wide ghost">Войти по коду</button>
    </form>
  </div>`;
}

const VIEWS = {
  district() {
    const st = S.st, me = st.me, out = [];
    if (st.bonus.ready) {
      out.push(`<div class="card hot row"><span class="big-ico">${icon('chest')}</span><div class="grow"><div class="title">Общак: ${st.bonus.streak}-й день подряд</div>
        <div class="muted">+${st.bonus.gold} голды, +${st.bonus.energy} энергии, +${st.bonus.auth} авторитета</div></div>
        <button class="btn gold" data-act="bonus">Забрать</button></div>`);
    }
    R.DISTRICTS.forEach((d, i) => {
      const mastered = d.tasks.filter((t) => (me.mastery[t.id] || 0) >= d.reps).length;
      out.push(`<h2>${d.name}<small>${mastered}/${d.tasks.length} освоено</small></h2>`);
      if (!st.open.includes(d.id)) {
        out.push(`<div class="card lock">Освой «${R.DISTRICTS[i - 1].name}» целиком: каждую движуху по ${R.DISTRICTS[i - 1].reps} раза. За это район откроется, а сверху +${fmt(R.DISTRICTS[i - 1].gold)} голды.</div>`);
        return;
      }
      if (mastered < d.tasks.length) out.push(`<p class="muted">Освоишь все движухи по ${d.reps} раз — получишь +${fmt(d.gold)} голды и +${d.auth} авторитета.</p>`);
      for (const t of d.tasks) {
        const n = Math.min(me.mastery[t.id] || 0, d.reps);
        out.push(`<button class="task" data-act="task" data-id="${t.id}">${icon(t.icon)}<span class="grow"><span class="title">${t.name}</span><br>
          <span class="muted">+${t.gold[0]}–${t.gold[1]} голды · +${t.auth} авт. ${n >= d.reps ? '<span class="done-mark">· освоено</span>' : `· ${n}/${d.reps}`}</span>
          <span class="bar"><i style="width:${(n / d.reps) * 100}%"></i></span></span><span class="cost">${icon('bolt')}${t.energy}</span></button>`);
      }
    });
    return out.join('');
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
      ${boss.killed ? '' : `<button class="btn wide ghost" data-act="boss">Добить босса · ${icon('bolt')}${R.COST.boss}</button>`}</div></div>`);
    if (st.revenge.length) {
      out.push('<h2>Месть<small>бесплатно, добыча ×1.5</small></h2>');
      for (const r of st.revenge) {
        out.push(`<div class="card red row"><div class="grow"><div class="title">${esc(r.name)} нагнул тебя</div><div class="muted">−${fmt(r.gold)} голды · успей до ${stamp(r.until)}</div></div>
          <button class="btn red small" data-act="revenge" data-fight="${esc(r.fight)}">Отомстить</button></div>`);
      }
    }
    out.push(`<h2>Наехать на кента<small>${icon('bolt')}${R.COST.raid} · урон ×${R.atkMult(me.atk).toFixed(2)}</small></h2>`);
    if (!S.players) out.push('<div class="loading">Ищем кентов…</div>');
    else if (!S.players.length) out.push('<div class="card">Пока на районе никого. Кинь кентам ссылку: <b>broodmother.ru/dvizh</b></div>');
    else {
      for (const p of S.players) {
        const until = Date.now() + p.protectedFor;
        const action = p.protectedFor > 0
          ? `<span class="muted" data-until="${until}" data-prefix="в ЦРБ ">в ЦРБ ${mmss(p.protectedFor)}</span>`
          : p.raidedToday ? '<span class="muted">сегодня уже</span>'
          : `<button class="btn small" data-act="raid" data-id="${p.id}">Наехать</button>`;
        out.push(`<div class="card row"><div class="grow"><div class="title">${esc(p.name)} <span class="lvl">ур.${p.level}</span></div>
          <div class="muted">надо ${fmt(p.hp)} урона · защита ${p.def}<br>на кону ${fmt(R.raidLoot(p, false).gold)} голды и ${fmt(R.raidLoot(p, false).auth)} авт.</div></div>${action}</div>`);
      }
    }
    out.push(`<h2>Тренировка</h2><button class="btn wide ghost" data-act="practice">Груша в спортзале · без наград</button>`);
    if (st.protectedFor > 0) out.push(`<p class="muted" data-until="${Date.now() + st.protectedFor}" data-prefix="Тебя только что нагнули — отлёживаешься в ЦРБ, никто не тронет ещё ">Тебя только что нагнули — отлёживаешься в ЦРБ ещё ${mmss(st.protectedFor)}</p>`);
    return out.join('');
  },

  shop() {
    const st = S.st, me = st.me, out = [];
    out.push(`<h2>Энергетик<small>сегодня ${st.drinks}/${R.DRINK.perDay}</small></h2>
      <div class="card row">${icon(R.DRINK.icon)}<div class="grow"><div class="title">${R.DRINK.name}</div><div class="muted">+${R.DRINK.energy} энергии · ${R.DRINK.note}</div></div>
      <button class="btn small gold" data-act="buy" data-id="${R.DRINK.id}" ${st.drinks >= R.DRINK.perDay ? 'disabled' : ''}>${R.DRINK.price}</button></div>`);
    out.push(`<h2>Шмот и стволы<small>атака ${me.atk} · защита ${me.def}</small></h2>`);
    for (const it of R.ITEMS) {
      const owned = me.items.includes(it.id);
      const stat = it.atk ? `+${it.atk} атаки` : `+${it.def} защиты`;
      const action = owned ? '<span class="done-mark">есть</span>'
        : me.level < it.level ? `<span class="muted">ур.${it.level}</span>`
        : `<button class="btn small ${me.gold >= it.price ? 'gold' : 'ghost'}" data-act="buy" data-id="${it.id}">${fmt(it.price)}</button>`;
      out.push(`<div class="card row${owned ? '' : me.level < it.level ? ' lock' : ''}">${icon(it.icon)}<div class="grow"><div class="title">${it.name}</div><div class="muted">${stat} · ${it.note}</div></div>${action}</div>`);
    }
    return out.join('');
  },

  top() {
    const t = S.top, out = [];
    if (!t) return '<div class="loading">Считаем авторитет…</div>';
    out.push(t.smotryashchiy
      ? `<div class="card crown row">${icon('crown')}<div class="grow"><div class="title">Смотрящий: ${esc(t.smotryashchiy)}</div><div class="muted">лучший прошлой недели</div></div></div>`
      : '<div class="card crown row">' + icon('crown') + '<div class="grow"><div class="title">Смотрящего пока нет</div><div class="muted">лучший этой недели получит корону в понедельник</div></div></div>');
    out.push(`<div class="seg" role="group">${[['week', 'Неделя'], ['day', 'Махач дня'], ['all', 'Всё время']].map(([id, name]) => `<button data-act="top-tab" data-id="${id}" aria-pressed="${S.topTab === id}">${name}</button>`).join('')}</div>`);
    if (S.topTab === 'week') out.push(`<p class="muted">До конца сезона: <span data-until="${Date.now() + (t.weekEnds - serverNow())}" data-format="span">${span(t.weekEnds - serverNow())}</span></p>`);
    const rows = t[S.topTab];
    if (!rows.length) out.push('<div class="card">Пока пусто. Будь первым.</div>');
    else out.push(`<ol class="board">${rows.map((r, i) => `<li class="${r.name === S.st.me.name ? 'me' : ''}"><span class="pos">${i + 1}</span><span>${esc(r.name)}</span><span class="pts">${fmt(r.score)}</span></li>`).join('')}</ol>`);
    return out.join('');
  },

  me() {
    const st = S.st, me = st.me;
    const lo = R.xpFor(me.level), hi = R.xpFor(me.level + 1);
    const feed = st.feed.map((f) => `<li><time>${stamp(f.at)}</time>${feedLine(f)}</li>`).join('');
    return `<h2>${esc(me.name)}<small>уровень ${me.level}</small></h2>
      <div class="card"><div class="row"><span class="grow">Опыт ${fmt(me.xp - lo)} / ${fmt(hi - lo)}</span><span class="muted">всего авторитета ${fmt(me.auth)}</span></div>
        <div class="bar green"><i style="width:${((me.xp - lo) / (hi - lo)) * 100}%"></i></div>
        <p class="muted">Атака ${me.atk} · защита ${me.def} · урон ×${R.atkMult(me.atk).toFixed(2)} · энергии максимум ${me.cap}</p></div>
      <h2>Код входа</h2>
      <div class="card stack"><div class="muted">С ним зайдёшь с другого телефона или с иконки на экране «Домой». Никому не кидай — это твой аккаунт.</div>
        <div class="code">${esc(token)}</div>
        <button class="btn wide gold" id="code-copy" data-act="copy-code">Скопировать код</button></div>
      <h2>Настройки</h2>
      <div class="card stack">
        <button class="btn wide ghost" data-act="sound">Звук: ${local.sound ? 'вкл' : 'выкл'}</button>
        <button class="btn wide ghost" data-act="reset-guide">Показать подсказки заново</button>
        <div class="muted">Кнопка «1С» наверху мгновенно прячет игру за приказом. Тапни по приказу, чтобы вернуться.</div>
      </div>
      <h2>Что было</h2>${feed ? `<ul class="feed">${feed}</ul>` : '<p class="muted">Пока тихо.</p>'}`;
  },
};

function feedLine(f) {
  const who = esc(f.other || 'кто-то');
  switch (f.kind) {
    case 'raided': return `${who} нагнул тебя: −${fmt(-f.gold)} голды, −${fmt(-f.auth)} авт.`;
    case 'avenged': return `${who} отомстил тебе: −${fmt(-f.gold)} голды, −${fmt(-f.auth)} авт.`;
    case 'defended': return `Ты отбился от ${who}: +${f.auth} авт.`;
    case 'bosskill': return `Босс недели лёг. Твоя доля: +${fmt(f.gold)} голды, +${f.auth} авт.`;
    case 'district': return `Район «${esc(R.DISTRICTS.find((d) => d.id === f.ref)?.name || f.ref)}» твой: +${fmt(f.gold)} голды, +${f.auth} авт.`;
    default: return esc(f.kind);
  }
}

async function refresh() {
  if (!token) return;
  try {
    await api('GET', '/me');
    if (S.tab === 'fight') S.players = (await api('GET', '/players')).players;
    if (S.tab === 'top') S.top = await api('GET', '/top');
    render();
  } catch (e) {
    if (token) toast(e.message, true);
  }
}

function switchTab(tab) {
  S.tab = tab;
  if (tab === 'me') {
    local.seenFeed = Math.max(local.seenFeed || 0, ...S.st.feed.map((f) => f.at));
    saveLocal();
  }
  render();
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

async function submit(fight, taps) {
  for (let i = 0; ; i++) {
    try {
      return await api('POST', '/hit', { id: fight.id, taps, v: R.VERSION });
    } catch (e) {
      if (e.status || i >= 3) throw e;
      toast('Сеть моргнула, отправляю ещё раз…', true);
      await sleep(1500 * (i + 1));
    }
  }
}

const verdict = (skill) => (skill >= 400 ? 'Ты машина. Триада присматривается' : skill >= 250 ? 'Норм, на районе уважают' : skill >= 150 ? 'Сойдёт для Добрянки' : 'Иди качайся к Палычу в гараж');

function sheet(html) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<button class="btn wide gold" data-act="close-sheet" style="margin-top:14px">Дальше</button></div>`;
  document.body.append(m);
  m.querySelector('[data-act="close-sheet"]').focus();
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
  if (kind === 'daily') body = `<p>+${fmt(out.reward.gold)} голды, +${out.reward.auth} авторитета. По боссу прилетело ${fmt(out.damage)}.</p><p class="muted">${verdict(r.skill)}</p>`;
  if (kind === 'boss') body = `<p>+${fmt(out.reward.gold)} голды.</p>`;
  if (out.killed) body += `<p class="title" style="color:var(--green)">${esc(out.killed)} ЛЕЖИТ! Все, кто бил, получили долю.</p>`;
  if (kind === 'raid' || kind === 'revenge') {
    if (!out.won) return `<h3>${esc(fight.name)} отбился</h3><p>Нужно было ${fmt(out.hp)} урона, у тебя ${fmt(out.damage)}.${out.lost ? ` Он забрал у тебя ${out.lost} авт.` : ''} Купи ствол у Барыги или потренируйся.</p>${grades(r)}`;
    const loot = out.loot;
    const text = loot.blocked ? 'Его уже нагнули — лежит в ЦРБ. Без добычи.'
      : loot.gold || loot.auth ? `+${fmt(loot.gold)} голды, +${fmt(loot.auth)} авторитета — ровно столько ${esc(fight.name)} и потерял.`
      : `У ${esc(fight.name)} пусто: ни голды, ни авторитета за неделю.`;
    return `<h3>${kind === 'revenge' ? 'Отомстил' : 'Нагнул'} ${esc(fight.name)}!</h3><p>${text}</p>${grades(r)}`;
  }
  return `<h3>${head}</h3>${body}${grades(r)}`;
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
    const out = await submit(fight, taps);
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
    if (e < t.energy) return toast(`Не хватает энергии. +1 через ${mmss((1 - (e % 1)) * R.ENERGY_MS)} или выпей энергетик у Барыги`, true);
    const r = await api('POST', '/task', { id: t.id });
    floatAt(el, `+${r.gold} голды`);
    sfx('coins');
    if (r.district) toast(`Район «${r.district.name}» твой! +${fmt(r.district.gold)} голды, +${r.district.auth} авт.`);
    render();
  },
  async bonus() {
    const r = await api('POST', '/bonus');
    toast(`Общак забран: +${r.gold} голды, +${r.energy} энергии. Серия: ${r.streak} д.`);
    sfx('coins');
    render();
  },
  async buy(el) {
    const id = el.dataset.id;
    const price = id === R.DRINK.id ? R.DRINK.price : R.ITEM[id].price;
    if (S.st.me.gold < price) return toast(`Не хватает голды: нужно ${fmt(price)}`, true);
    await api('POST', '/buy', { id });
    toast(id === R.DRINK.id ? 'Сердце стучит. +15 энергии' : `Куплено: ${R.ITEM[id].name}`);
    sfx('win');
    render();
  },
  daily: () => startFight('daily'),
  boss: () => {
    if (energy() < R.COST.boss) return toast(`Нужно ${R.COST.boss} энергии`, true);
    return startFight('boss');
  },
  raid: (el) => {
    if (energy() < R.COST.raid) return toast(`Нужно ${R.COST.raid} энергии`, true);
    return startFight('raid', { target: Number(el.dataset.id) });
  },
  revenge: (el) => startFight('revenge', { fight: el.dataset.fight }),
  practice: () => startFight('practice'),
  cover: () => cover(true),
  uncover: () => cover(false),
  'top-tab': (el) => { S.topTab = el.dataset.id; render(); },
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
  'close-sheet': (el) => el.closest('.modal').remove(),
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
      const r = await api('POST', '/join', { name: $('#name').value });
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
document.addEventListener('pointercancel', release);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#fight')) cover(!$('#cover'));
});

setInterval(() => {
  if (!S.st || document.hidden) return;
  renderTop();
  document.querySelectorAll('[data-until]').forEach((el) => {
    const left = Number(el.dataset.until) - Date.now();
    el.textContent = el.dataset.format === 'span' ? span(left) : `${el.dataset.prefix || ''}${mmss(left)}`;
  });
}, 1000);
setInterval(() => { if (!document.hidden && !S.busy && !$('#fight')) refresh(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !S.busy) refresh(); });

render();
if (token) {
  await refresh();
  const news = S.st?.feed.filter((f) => f.at > (local.seenFeed || 0) && (f.kind === 'raided' || f.kind === 'avenged'));
  if (news?.length) toast(`Пока тебя не было: ${feedLine(news[0])}`, true);
}
