(function () {
  'use strict';
  var NAMES = [], FIELD = [];
  var API = 'https://broodmother.nouten.ru/api/rename';
  var LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
  var SESSION_KEY = 'bm-rename-202701-session', NAME_KEY = 'bm-rename-202701-name';
  var POLL_MS = 2000;
  var ROUNDS = 0, submitting = false;
  var GSAP_V = '3.15.1';
  var DENIED = {
    bad_auth: 'Вход устарел. Войди через Telegram ещё раз.',
    not_subscribed: 'Голосуют только подписчики канала.',
    proposals_closed: 'Приём названий закрыт.',
    bad_name: 'Введите название от 1 до 64 символов.',
    duplicate: 'Такое название уже есть. Попробуй другое.',
    full: 'Сетка уже набрала 128 уникальных вариантов.',
    late: 'Подписаться на канал нужно было до начала приёма названий.',
    not_ready: 'Голосование ещё не подключено к каналу.',
    telegram_down: 'Telegram не ответил, подписку проверить не вышло. Попробуй через минуту.'
  };
  var DAMAGE = ['-228', '-1337', '-322', '-69', '-420', '-777', '-666', '-9000', '-100500'];
  var CONFETTI = ['#ff4fb8', '#ffb15e', '#9b4dff', '#f1e3c8', '#fff200', '#39ff14'];

  var view = document.getElementById('voteView');
  var reduce = { get matches() {
    return document.documentElement.matches('.fx-muted,.serious');
  } };
  var session = '', userName = '', loginReady = null;
  try {
    session = localStorage.getItem(SESSION_KEY) || '';
    userName = localStorage.getItem(NAME_KEY) || '';
  } catch (e) {}
  var snap = null, B = null, offset = 0, round = -1, fights = [], cur = 0;
  var seen = {}, pending = {}, inflight = 0, pollTimer = 0, advanceTimer = 0, clockTimer = 0;
  var started = false, cinematic = null, fetching = false, el = {};
  var revision = 0, gsapReady = null, lastGate = '', lastGrid = '', expired = 0;
  var permTime = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Yekaterinburg', hour: '2-digit', minute: '2-digit' });

  function roundAt(t) {
    if (t < snap.start) return 0;
    if (t >= snap.end) return ROUNDS + 1;
    return Math.floor(((t - snap.start) * ROUNDS) / (snap.end - snap.start)) + 1;
  }
  function boundary(r) { return snap.start + Math.ceil((r * (snap.end - snap.start)) / ROUNDS); }
  function arenaRound() { return Math.min(Math.max(round, 1), ROUNDS); }
  function isOpen() { return round >= 1 && round <= ROUNDS; }
  function collecting() { return snap && snap.now >= snap.proposalStart && snap.now < snap.start; }
  function canVote() { return isOpen() && Date.now() + offset < boundary(round) && !!session && snap.eligible === 'ok'; }
  function auth() { return session ? { authorization: 'Session ' + session } : {}; }
  function forget() {
    revision++;
    session = '';
    userName = '';
    clearTimeout(advanceTimer);
    pending = {};
    el.input.value = '';
    if (B) B.mine = {};
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(NAME_KEY);
    } catch (e) {}
  }
  function logout() {
    forget();
    status('');
    if (snap) { snap.eligible = undefined; snap.proposal = ''; renderAll(false); }
    poll();
  }
  function stage(r) {
    var n = 1 << (ROUNDS - r);
    return n === 1 ? 'Финал' : n === 2 ? 'Полуфинал' : n === 4 ? 'Четвертьфинал' : '1/' + n + ' финала';
  }
  function key(r, m) { return r + ':' + m; }

  function decide(pair, t) {
    if (t[0] !== t[1]) return t[0] > t[1] ? pair[0] : pair[1];
    return NAMES[pair[1]][1] > NAMES[pair[0]][1] ? pair[1] : pair[0];
  }

  function bracket(s) {
    var tally = {}, mine = {};
    s.tally.forEach(function (x) { (tally[key(x[0], x[1])] = tally[key(x[0], x[1])] || [0, 0])[x[2]] = x[3]; });
    s.mine.forEach(function (x) { mine[key(x[0], x[1])] = x[2]; });
    var closedThrough = roundAt(s.now) - 1;
    var rounds = [null, FIELD.map(function (e) { return [e[0], e.length > 1 ? e[1] : -1]; })];
    for (var r = 1; r <= ROUNDS; r++) {
      var next = [];
      rounds[r].forEach(function (p, m) {
        var w = -2;
        if (p[1] === -1) w = p[0];
        else if (r <= closedThrough && p[0] >= 0 && p[1] >= 0) w = decide(p, tally[key(r, m)] || [0, 0]);
        if (m % 2 === 0) next.push([w, -2]);
        else next[next.length - 1][1] = w;
      });
      rounds[r + 1] = next;
    }
    return { rounds: rounds, tally: tally, mine: mine };
  }

  function tallyOf(r, m) { var k = key(r, m); return B.tally[k] || (B.tally[k] = [0, 0]); }
  function mySide(r, m) { var k = key(r, m); return k in pending ? pending[k] : B.mine[k]; }
  function plural(n) {
    var d = n % 10, h = n % 100;
    return n + (d === 1 && h !== 11 ? ' голос' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? ' голоса' : ' голосов');
  }
  function hp(t, side) { var all = t[0] + t[1]; return all ? 1 - t[1 - side] / all : 1; }
  function clock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    return (h >= 24 ? Math.floor(h / 24) + ' д ' + two(h % 24) + ':' + two(m) : h ? h + ':' + two(m) : two(m)) + ':' + two(s % 60);
  }
  function hhmm(t) { return permTime.format(t); }
  function status(text) { el.status.textContent = text || ''; }
  function animated() { return !!(window.gsap && window.SplitText && window.Physics2DPlugin && window.CustomWiggle); }
  function timeout() { return window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined; }
  function esc(text) { return text.replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  function script(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function loadGsap() {
    var src = function (n) { return 'js/gsap/' + n + '.min.js?v=' + GSAP_V; };
    return (window.gsap ? Promise.resolve() : window.bmGsap || script(src('gsap')))
      .then(function () { return Promise.all(['CustomEase', 'SplitText', 'Physics2DPlugin'].map(function (n) { return script(src(n)); })); })
      .then(function () { return script(src('CustomWiggle')); })
      .then(function () {
        gsap.registerPlugin(CustomEase, CustomWiggle, SplitText, Physics2DPlugin);
        CustomWiggle.create('vtShake', { wiggles: 7, type: 'easeOut' });
      });
  }

  var CSS = [
    '@font-face{font-family:VCraft;src:url(fonts/monocraft-regular.woff2) format("woff2");font-weight:400;font-display:swap}',
    '@font-face{font-family:VCraft;src:url(fonts/monocraft-bold.woff2) format("woff2");font-weight:700;font-display:swap}',
    '#voteView [hidden]{display:none!important}',
    '#vtProposal input{min-width:0;width:100%;padding:10px;font:inherit;font-size:16px}',
    '#voteView{--p1:#ff4fb8;--p2:#ffb15e;--ink:#120a24;max-width:760px;font-family:VCraft,ui-monospace,monospace}',
    '.vt-top{display:flex;align-items:center;justify-content:space-between;gap:10px 18px;flex-wrap:wrap;margin:0 0 6px}',
    '.vt-timer{display:grid;gap:4px;text-align:right;font-size:13px;font-variant-numeric:tabular-nums}',
    '.vt-title{margin:0;font-size:clamp(24px,6.4vw,40px);line-height:1;color:var(--bone)}',
    '.vt-clock{font-size:clamp(24px,6.4vw,40px);line-height:1;font-weight:700;color:var(--p2);font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.vt-sub{margin:0 0 16px;color:var(--muted);font-size:14px;line-height:1.5}',
    '.vt-arena{position:relative;padding:14px;border:3px solid var(--bone);background:radial-gradient(120% 80% at 50% 0%,#3a145e 0%,#160a2a 55%,#0b0614 100%);box-shadow:6px 6px 0 #000}',
    '.vt-hud{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;margin:0 0 14px}',
    '.vt-hp{position:relative;height:18px;border:2px solid var(--bone);background:#3b0a14;overflow:hidden}',
    '.vt-hp i{position:absolute;inset:0;transform-origin:left center}',
    '.vt-hp.p2 i{transform-origin:right center}',
    '.vt-hp .lag{background:#ff2a55}',
    '.vt-hp.p1 .cur{background:var(--p1)}',
    '.vt-hp.p2 .cur{background:var(--p2)}',
    '.vt-pos{font-size:12px;color:var(--bone);white-space:nowrap;text-align:center}',
    '.vt-ring{display:grid;grid-template-columns:1fr;gap:8px;align-items:stretch}',
    '.vt-fighter{position:relative;display:flex;flex-direction:column;justify-content:center;gap:10px;min-width:0;min-height:128px;padding:18px 14px;border:3px solid currentColor;background:rgba(0,0,0,.42);color:var(--p1);font:inherit;text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;user-select:none;-webkit-user-select:none;transition:background-color .15s ease,box-shadow .15s ease}',
    '.vt-fighter.p2{color:var(--p2)}',
    '.vt-fighter:disabled{cursor:default}',
    '.vt-fighter:focus-visible{outline:3px solid #fff;outline-offset:3px}',
    '.vt-fighter.picked{background:color-mix(in srgb,currentColor 22%,transparent);box-shadow:inset 0 0 0 3px currentColor,0 0 22px color-mix(in srgb,currentColor 55%,transparent)}',
    '.vt-name{display:block;font-weight:700;font-size:clamp(22px,6.6vw,40px);line-height:1.12;color:var(--bone);overflow-wrap:anywhere;text-shadow:3px 3px 0 #000}',
    '.vt-votes{font-size:13px;color:currentColor}',
    '.vt-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}',
    '.vt-vs{justify-self:center;font-weight:700;font-style:italic;font-size:28px;line-height:1;color:#fff200;text-shadow:3px 3px 0 #000,0 0 18px #ff4fb8}',
    '.vt-fx{position:absolute;inset:0;pointer-events:none;overflow:visible;z-index:3}',
    '.vt-dmg{position:absolute;font-weight:700;font-size:26px;color:#fff;white-space:nowrap;text-shadow:3px 3px 0 #000,0 0 10px #ff2a55;will-change:transform,opacity}',
    '.vt-dmg.big{font-size:38px;color:#fff200}',
    '.vt-bit{position:absolute;left:50%;top:30%;width:9px;height:14px}',
    '.vt-ko{position:absolute;inset:0;display:grid;place-items:center;visibility:hidden;z-index:4;pointer-events:none}',
    '.vt-ko b{font-size:clamp(64px,22vw,150px);line-height:1;color:#ff2a2a;text-shadow:6px 6px 0 #000,0 0 30px #ff2a2a;white-space:nowrap}',
    '.vt-ko b.long{font-size:clamp(40px,13vw,96px)}',
    '.vt-nav{display:flex;align-items:center;gap:10px;margin:14px 0 0}',
    '.vt-nav[hidden]{display:none}',
    '.vt-step{flex:none;width:44px;height:44px;border:2px solid var(--bone);background:rgba(0,0,0,.4);color:var(--bone);font:inherit;font-size:16px;cursor:pointer;touch-action:manipulation}',
    '.vt-step:disabled{opacity:.3;cursor:default}',
    '.vt-strip{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none;flex:1;justify-content:center}',
    '.vt-dot{display:block;width:26px;height:26px;border:2px solid rgba(241,227,200,.55);background:transparent;padding:0;cursor:pointer;touch-action:manipulation}',
    '.vt-dot.v0{background:var(--p1);border-color:var(--p1)}',
    '.vt-dot.v1{background:var(--p2);border-color:var(--p2)}',
    '.vt-dot[aria-current="true"]{outline:2px solid #fff;outline-offset:2px}',
    '.vt-status{margin:12px 0 0;font-size:14px;color:var(--p2)}',
    '.vt-status:empty{display:none}',
    '.vt-grid{margin:18px 0 0;border:2px solid rgba(241,227,200,.3);padding:0 12px}',
    '.vt-grid summary{cursor:pointer;padding:12px 0;font-weight:700;color:var(--bone)}',
    '.vt-bracket{display:flex;gap:14px;overflow-x:auto;padding:4px 0 14px;-webkit-overflow-scrolling:touch}',
    '.vt-col{flex:none;width:190px}',
    '.vt-col h4{margin:0 0 8px;font-size:13px;color:var(--p2)}',
    '.vt-pair{margin:0 0 8px;padding:4px 0 4px 8px;border-left:3px solid rgba(241,227,200,.35);font-size:12px;line-height:1.45}',
    '.vt-pair span{display:flex;justify-content:space-between;gap:8px;overflow-wrap:anywhere}',
    '.vt-pair em{flex:none;font-style:normal;color:var(--muted)}',
    '.vt-pair .w{color:#fff;font-weight:700}',
    '.vt-pair .l{opacity:.4;text-decoration:line-through}',
    '.vt-pair.now{border-left-color:var(--p1)}',
    '.vt-rule{margin:20px 0 0;font-size:14px;line-height:1.6;color:var(--muted)}',
    '.vt-rule summary{cursor:pointer;padding:8px 0;font-weight:700}',
    '.vt-rule p{max-width:68ch;margin:6px 0}',
    '#voteView :is(.vt-gate,.vt-status,#vtMyProposal){overflow-wrap:anywhere}',
    '.vt-gate{margin:-6px 0 16px;font-size:14px;line-height:1.5;color:var(--p2)}',
    '.vt-gate:empty{display:none}',
    '.vt-gate button{font:inherit;cursor:pointer}',
    '.vt-login{display:inline-flex;align-items:center;gap:8px;margin:6px 0 0;padding:10px 16px;border:0;border-radius:6px;background:#2aabee;color:#fff;font-weight:700}',
    '.vt-login:disabled{opacity:.6;cursor:default}',
    '.vt-logout{margin-left:6px;padding:0;border:0;background:none;color:#fff;text-decoration:underline;text-underline-offset:3px}',
    '.vt-champ{display:none;padding:28px 8px 34px;text-align:center}',
    '.vt-arena.done .vt-champ{display:block}',
    '.vt-arena.done .vt-hud,.vt-arena.done .vt-ring{display:none}',
    '.vt-champ small{display:block;font-size:14px;color:var(--p2);margin:0 0 14px}',
    '.vt-champ strong{display:block;font-size:clamp(34px,10vw,72px);line-height:1.08;color:#fff;overflow-wrap:anywhere;text-shadow:4px 4px 0 #000,0 0 28px #ff4fb8;cursor:pointer}',
    '.vt-champ p{margin:18px 0 0;font-size:13px;color:var(--muted)}',
    '@media (min-width:640px){.vt-ring{grid-template-columns:1fr auto 1fr}.vt-fighter{min-height:190px}.vt-vs{align-self:center;font-size:40px}}',
    '@media (hover:hover) and (pointer:fine){.vt-fighter:not(:disabled):hover{background:color-mix(in srgb,currentColor 14%,rgba(0,0,0,.42))}.vt-step:not(:disabled):hover,.vt-dot:hover{border-color:#fff}}'
  ].join('\n');

  function build() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    var fighter = function (s) {
      return '<button type="button" class="vt-fighter p' + (s + 1) + '" data-side="' + s + '"><i class="vt-flash"></i><span class="vt-name"></span><small class="vt-votes"></small></button>';
    };
    view.innerHTML =
      '<header class="vt-top"><div><h2 class="vt-title" id="vtTitle">Новое название репа</h2><p class="vt-sub" id="vtSub">2 января 2027 года по времени Добрянки (UTC+5)</p></div>' +
        '<div class="vt-timer" hidden><span id="vtUntil"></span><b class="vt-clock" id="vtClock" role="timer" aria-labelledby="vtUntil"></b></div></header>' +
      '<div class="vt-schedule">' +
        '<div><svg class="sigil" aria-hidden="true"><use href="img/menu-symbols.svg#quill-ink"/></svg><b>15:00–18:00</b><p>Предложи одно название. До 18:00 его можно изменить.</p></div>' +
        '<div><svg class="sigil" aria-hidden="true"><use href="img/menu-symbols.svg#crossed-swords"/></svg><b>С 18:00</b><p>Выбирай победителя в каждой паре. На раунд даётся 40 минут.</p></div>' +
        '<p>Для участия подпишись на канал до 15:00. Вход через Telegram откроется вместе с приёмом названий.</p></div>' +
      '<p class="vt-gate" id="vtGate"></p>' +
      '<form id="vtProposal" hidden><label for="vtProposalName">Твоё название репа</label>' +
        '<input id="vtProposalName" name="name" maxlength="64" autocomplete="off" placeholder="До 64 символов" required>' +
        '<button class="vt-login" type="submit">Сохранить вариант</button><p id="vtMyProposal"></p></form>' +
      '<div class="vt-arena" id="vtArena" hidden>' +
        '<div class="vt-hud"><div class="vt-hp p1"><i class="lag"></i><i class="cur"></i></div><b class="vt-pos" id="vtPos"></b><div class="vt-hp p2"><i class="lag"></i><i class="cur"></i></div></div>' +
        '<div class="vt-ring">' + fighter(0) + '<div class="vt-vs" aria-hidden="true">VS</div>' + fighter(1) + '</div>' +
        '<div class="vt-champ"><small>Новое название репа по итогам перевыборов</small><strong id="vtChamp"></strong><p id="vtChampNote"></p></div>' +
        '<div class="vt-fx" aria-hidden="true"></div>' +
        '<div class="vt-ko" aria-hidden="true"><b></b></div>' +
      '</div>' +
      '<nav class="vt-nav" aria-label="Бои круга" hidden><button type="button" class="vt-step" data-step="-1" aria-label="Предыдущий бой">&#9664;</button><ol class="vt-strip" id="vtStrip"></ol><button type="button" class="vt-step" data-step="1" aria-label="Следующий бой">&#9654;</button></nav>' +
      '<p class="vt-status" id="vtStatus" role="status"></p>' +
      '<details class="vt-grid" id="vtGrid" hidden><summary>Вся сетка</summary><div class="vt-bracket" id="vtBracket"></div></details>' +
      '<details class="vt-rule"><summary>Правила выборов</summary>' +
        '<p>Участвуют подписчики канала, вступившие до 15:00 2 января 2027 года (UTC+5). Для входа нужен Telegram.</p>' +
        '<p>С 15:00 до 18:00 каждый может предложить одно название до 64 символов и изменить его. В сетке до 128 разных названий.</p>' +
        '<p>В 18:00 жеребьёвка распределит названия по парам. Если сетка неполная, часть вариантов пройдёт дальше без боя. Единственный вариант побеждает сразу.</p>' +
        '<p>В каждой паре у тебя один голос. Его можно менять до конца раунда. При равном счёте проходит первый в паре по жеребьёвке.</p>' +
        '<p>Каждый раунд длится 40 минут. Раундов не больше семи, поэтому победителя узнаем не позднее 22:40 (UTC+5).</p></details>';
    var $ = function (s) { return view.querySelector(s); };
    el = {
      title: $('#vtTitle'), clock: $('#vtClock'), timer: $('.vt-timer'), until: $('#vtUntil'), schedule: $('.vt-schedule'),
      sub: $('#vtSub'), gate: $('#vtGate'), arena: $('#vtArena'), pos: $('#vtPos'),
      ring: $('.vt-ring'), fighters: [$('.vt-fighter.p1'), $('.vt-fighter.p2')],
      bars: [[$('.vt-hp.p1 .cur'), $('.vt-hp.p1 .lag')], [$('.vt-hp.p2 .cur'), $('.vt-hp.p2 .lag')]],
      fx: $('.vt-fx'), ko: $('.vt-ko'), koText: $('.vt-ko b'), nav: $('.vt-nav'), strip: $('#vtStrip'),
      steps: view.querySelectorAll('.vt-step'), status: $('#vtStatus'), grid: $('#vtGrid'), bracket: $('#vtBracket'),
      champ: $('#vtChamp'), champNote: $('#vtChampNote')
    };
    el.proposal = $('#vtProposal');
    el.input = $('#vtProposalName');
    el.savedProposal = $('#vtMyProposal');
    el.submitProposal = el.proposal.querySelector('button');
    el.schedule.hidden = !document.getElementById('renameVoteButton').hidden;
    el.proposal.addEventListener('submit', propose);
    el.fighters.forEach(function (f) { f.addEventListener('click', function () { vote(+f.dataset.side); }); });
    el.steps.forEach(function (b) { b.addEventListener('click', function () { step(+b.dataset.step); }); });
    el.strip.addEventListener('click', function (e) {
      var d = e.target.closest('[data-i]');
      if (d) go(+d.dataset.i, +d.dataset.i > cur ? 1 : -1);
    });
    el.grid.addEventListener('toggle', renderGrid);
    el.gate.addEventListener('click', function (e) {
      var act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'login') login();
      if (act && act.dataset.act === 'logout') logout();
    });
    el.champ.addEventListener('click', function () { confetti(40); });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) poll();
      else if (cinematic) cinematic.progress(1);
    });
  }

  function setFights() {
    var r = arenaRound();
    fights = [];
    if (ROUNDS) B.rounds[r].forEach(function (p, m) { if (p[0] >= 0 && p[1] >= 0) fights.push(m); });
  }
  function firstUnvoted(from) {
    var r = arenaRound();
    for (var k = 0; k < fights.length; k++) {
      var i = (from + k) % fights.length;
      if (mySide(r, fights[i]) === undefined) return i;
    }
    return -1;
  }

  function setBars(t, instant) {
    [0, 1].forEach(function (s) {
      var v = hp(t, s), bar = el.bars[s];
      if (instant || !window.gsap) {
        if (window.gsap) gsap.set(bar, { scaleX: v, overwrite: true });
        else bar.forEach(function (b) { b.style.transform = 'scaleX(' + v + ')'; });
        return;
      }
      gsap.to(bar[0], { scaleX: v, duration: 0.16, ease: 'power3.out', overwrite: true });
      gsap.to(bar[1], { scaleX: v, duration: 0.5, delay: 0.35, ease: 'power2.inOut', overwrite: true });
    });
  }

  function propose(event) {
    event.preventDefault();
    if (!collecting() || !session || snap.eligible !== 'ok' || submitting) return;
    if (Date.now() + offset >= snap.start) { poll(); return; }
    if (!el.input.value.trim()) { status(DENIED.bad_name); el.input.focus(); return; }
    var account = session, draft = el.input.value;
    submitting = true;
    el.submitProposal.disabled = true;
    status('');
    fetch(API + '/proposal', {
      method: 'POST', headers: { authorization: 'Session ' + session, 'content-type': 'application/json' },
      body: JSON.stringify({ name: draft }), signal: timeout()
    }).then(function (res) {
      return res.json().then(function (j) {
        if (account !== session || !collecting()) return;
        if (res.status === 401) logout();
        if (!res.ok) throw new Error(DENIED[j.error] || 'Вариант не сохранился.');
        revision++;
        if (el.input.value === draft) el.input.value = j.name;
        snap.proposal = j.name;
        renderProposal();
        status('Вариант сохранён.');
        poll();
      });
    }).catch(function (err) {
      if (account === session || !session) status(err.name === 'Error' ? err.message : 'Не удалось сохранить вариант. Проверь связь и попробуй ещё раз.');
    }).then(function () {
      submitting = false;
      el.submitProposal.disabled = false;
    });
  }

  function renderProposal() {
    el.proposal.hidden = !(collecting() && session && snap.eligible === 'ok');
    el.savedProposal.textContent = snap.proposal ? 'Твой вариант — ' + snap.proposal : '';
    el.submitProposal.textContent = snap.proposal ? 'Изменить вариант' : 'Сохранить вариант';
  }

  function renderHead() {
    el.schedule.hidden = round !== 0 || collecting();
    el.timer.hidden = round > ROUNDS;
    if (round === 0) {
      el.title.textContent = collecting() ? 'Предложи название репа' : 'Новое название репа';
      el.until.textContent = collecting() ? 'До голосования' : 'До приёма названий';
      el.sub.textContent = collecting()
        ? 'Приём до 18:00 (UTC+5). Принято ' + snap.count + ' из 128.'
        : '2 января 2027 года по времени Добрянки (UTC+5)';
    } else if (!ROUNDS) {
      el.title.textContent = NAMES.length ? 'Победитель' : 'Выборы завершены';
      el.sub.textContent = NAMES.length ? 'Предложили только один вариант.' : 'Никто не предложил название.';
    } else if (isOpen()) {
      el.title.textContent = stage(round);
      el.until.textContent = 'До конца раунда';
      el.sub.textContent = 'Раунд ' + round + ' из ' + ROUNDS + ', до ' + hhmm(boundary(round)) + ' (UTC+5).';
    } else {
      el.title.textContent = 'Победитель';
      el.sub.textContent = 'Голосование закончилось в ' + hhmm(snap.end) + ' (UTC+5).';
    }
    renderGate();
  }

  function renderGate() {
    var html = '';
    if (collecting() || isOpen()) {
      if (!session) {
        html = (collecting() ? 'Подписчики канала могут предложить по одному названию.' : 'Войди, чтобы проголосовать в каждой паре.') +
          '<br><button type="button" class="vt-login" data-act="login">Войти через Telegram</button>';
        if (lastGate !== html) loadLogin();
      } else {
        var deny = snap.eligible && snap.eligible !== 'ok' ? ' ' + (DENIED[snap.eligible] || '') : '';
        html = 'Ты вошёл' + (userName ? ' как <b>' + esc(userName) + '</b>' : '') + '.' + esc(deny) + ' <button type="button" class="vt-logout" data-act="logout">Выйти</button>';
      }
    }
    if (html !== lastGate) el.gate.innerHTML = lastGate = html;
  }

  function loadLogin() {
    loginReady = loginReady || script(LOGIN_SCRIPT).catch(function () {
      loginReady = null;
      if (!session && (collecting() || isOpen())) status('Не удалось загрузить Telegram. Проверь связь и нажми кнопку входа ещё раз.');
    });
    return loginReady;
  }
  function login() {
    if (!window.Telegram || !Telegram.Login || !snap) {
      status('Вход через Telegram ещё загружается, нажми через секунду.');
      loadLogin();
      return;
    }
    Telegram.Login.auth({ client_id: Number(snap.client_id), scope: ['profile'] }, function (data) {
      if (!data || data.error || !data.id_token) {
        status(data && data.error ? 'Вход не удался: ' + data.error : 'Вход отменён.');
        return;
      }
      fetch(API + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id_token: data.id_token }), signal: timeout() })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) {
          revision++;
          session = j.session;
          userName = j.name || '';
          try {
            localStorage.setItem(SESSION_KEY, session);
            localStorage.setItem(NAME_KEY, userName);
          } catch (e) {}
          status('');
          poll();
        })
        .catch(function (err) { status(err.message === '409' ? 'Сейчас вход закрыт.' : 'Не удалось войти через Telegram. Попробуй ещё раз.'); });
    });
  }


  function renderFight(instantBars) {
    var r = arenaRound(), m = fights[cur];
    if (m === undefined) return;
    var p = B.rounds[r][m], t = tallyOf(r, m), mine = mySide(r, m);
    [0, 1].forEach(function (s) {
      var f = el.fighters[s], name = NAMES[p[s]][0];
      f.querySelector('.vt-name').textContent = name;
      f.querySelector('.vt-votes').textContent = plural(t[s]) + (mine === s ? ', твой голос' : '');
      f.classList.toggle('picked', mine === s);
      f.disabled = !canVote();
      f.setAttribute('aria-pressed', String(mine === s));
      f.setAttribute('aria-label', name + ', ' + plural(t[s]) + (mine === s ? ', твой голос' : '') + (canVote() ? '. Голосовать' : ''));
    });
    el.pos.textContent = 'бой ' + (cur + 1) + ' из ' + fights.length;
    setBars(t, instantBars);
    renderStrip();
  }

  function renderStrip() {
    if (fights.length < 2) return;
    var r = arenaRound();
    if (el.strip.children.length !== fights.length) {
      el.strip.innerHTML = fights.map(function (m, i) {
        return '<li><button type="button" class="vt-dot" data-i="' + i + '">' + (i + 1) + '</button></li>';
      }).join('');
    }
    fights.forEach(function (m, i) {
      var s = mySide(r, m), dot = el.strip.children[i].firstElementChild;
      dot.classList.toggle('v0', s === 0);
      dot.classList.toggle('v1', s === 1);
      dot.setAttribute('aria-current', String(i === cur));
      dot.setAttribute('aria-label', 'Бой ' + (i + 1) + (s === undefined ? '' : ', ты проголосовал'));
    });
  }
  function centerFight() {
    if (el.nav.hidden || !el.strip.children[cur]) return;
    var item = el.strip.children[cur];
    el.strip.scrollLeft = item.offsetLeft + (item.offsetWidth - el.strip.clientWidth) / 2;
  }

  function renderGrid() {
    if (!el.grid.open || !B || !ROUNDS) return;
    var html = '';
    for (var r = 1; r <= ROUNDS; r++) {
      html += '<div class="vt-col"><h4>' + stage(r) + '</h4>';
      B.rounds[r].forEach(function (p, m) {
        if (p[1] === -1) {
          html += '<div class="vt-pair"><span class="w"><b>' + esc(NAMES[p[0]][0]) + '</b><em>Без боя</em></span></div>';
          return;
        }
        var w = B.rounds[r + 1][m >> 1][m & 1], t = B.tally[key(r, m)] || [0, 0];
        html += '<div class="vt-pair' + (r === round ? ' now' : '') + '">' + [0, 1].map(function (s) {
          var cls = w < 0 ? '' : w === p[s] ? 'w' : 'l';
          return '<span class="' + cls + '"><b>' + (p[s] >= 0 ? esc(NAMES[p[s]][0]) : '—') + '</b><em>' + (r <= round && p[s] >= 0 ? t[s] : '') + '</em></span>';
        }).join('') + '</div>';
      });
      html += '</div>';
    }
    if (html !== lastGrid) el.bracket.innerHTML = lastGrid = html;
  }

  function renderAll(instantBars) {
    renderHead();
    var done = round > ROUNDS;
    var active = isOpen() && fights.length > 0;
    renderProposal();
    el.arena.hidden = !(active || (done && NAMES.length));
    el.arena.classList.toggle('done', done);
    el.nav.hidden = !active || fights.length < 2;
    el.grid.hidden = round < 1 || !ROUNDS;
    if (active) renderFight(instantBars);
    renderGrid();
  }

  function go(i, dir) {
    if (!fights.length || cinematic) return;
    clearTimeout(advanceTimer);
    if (!inflight && !el.status.dataset.offline) status('');
    cur = (i + fights.length) % fights.length;
    renderFight(true);
    centerFight();
    if (window.gsap && !reduce.matches) {
      gsap.fromTo(el.ring, { x: 26 * (dir || 1), opacity: 0 }, { x: 0, opacity: 1, duration: 0.22, ease: 'power3.out', overwrite: true });
    }
  }
  function step(dir) { go(cur + dir, dir); }
  function scheduleAdvance() {
    clearTimeout(advanceTimer);
    var next = firstUnvoted(cur + 1);
    if (next < 0 || next === cur) return;
    advanceTimer = setTimeout(function () { go(next, 1); }, 650);
  }

  function spawnDamage(def, strong) {
    var box = el.fx.getBoundingClientRect(), d = def.getBoundingClientRect(), n = document.createElement('b');
    n.className = 'vt-dmg' + (strong ? ' big' : '');
    n.textContent = DAMAGE[(Math.random() * DAMAGE.length) | 0];
    n.style.left = d.left - box.left + d.width * (0.2 + Math.random() * 0.6) + 'px';
    n.style.top = d.top - box.top + d.height * (0.15 + Math.random() * 0.3) + 'px';
    el.fx.appendChild(n);
    var gone = function () { n.remove(); };
    if (reduce.matches) {
      gsap.fromTo(n, { xPercent: -50, opacity: 1 }, { opacity: 0, duration: 0.6, delay: 0.3, ease: 'power1.out', onComplete: gone });
      return;
    }
    gsap.timeline({ onComplete: gone })
      .fromTo(n, { xPercent: -50, scale: 0.6, opacity: 0, rotation: gsap.utils.random(-14, 14) }, { scale: strong ? 1.2 : 1, opacity: 1, duration: 0.12, ease: 'back.out(3)' })
      .to(n, { y: -70, opacity: 0, duration: 0.7, ease: 'power2.out' }, 0.2);
  }

  function hit(attacker, strong) {
    if (!animated()) return;
    var att = el.fighters[attacker], def = el.fighters[1 - attacker];
    spawnDamage(def, strong);
    if (reduce.matches) return;
    var a = att.getBoundingClientRect(), d = def.getBoundingClientRect();
    var dx = d.left + d.width / 2 - (a.left + a.width / 2), dy = d.top + d.height / 2 - (a.top + a.height / 2);
    var len = Math.hypot(dx, dy) || 1, k = strong ? 22 : 12;
    gsap.fromTo(att, { x: 0, y: 0 }, { x: (dx / len) * k, y: (dy / len) * k, duration: 0.08, ease: 'power2.out', yoyo: true, repeat: 1, overwrite: 'auto' });
    gsap.fromTo(def, { x: 0, rotation: 0 }, { x: strong ? 12 : 7, rotation: (attacker ? -1 : 1) * (strong ? 3 : 1.5), duration: 0.42, ease: 'vtShake', overwrite: 'auto' });
    gsap.fromTo(def.querySelector('.vt-flash'), { opacity: strong ? 0.85 : 0.45 }, { opacity: 0, duration: 0.24, ease: 'power2.out', overwrite: true });
    if (strong) gsap.fromTo(el.arena, { y: 0 }, { y: 5, duration: 0.3, ease: 'vtShake', overwrite: 'auto' });
  }

  function send(r, m, side, account) {
    return fetch(API + '/vote', {
      method: 'POST',
      headers: { authorization: 'Session ' + account, 'content-type': 'application/json' },
      body: JSON.stringify({ round: r, match: m, side: side }),
      signal: timeout()
    }).then(function (res) {
      if (res.ok) return;
      if (res.status === 409) throw new Error('Этот круг уже закончился, голос не засчитан.');
      if (res.status === 401 && session === account) logout();
      return res.json().catch(function () { return {}; }).then(function (j) {
        throw new Error(DENIED[j.error] || 'Голос не засчитан. Тапни ещё раз.');
      });
    });
  }

  function vote(side) {
    if (!canVote() || !fights.length || cinematic) return;
    var r = round, m = fights[cur], k = key(r, m), prev = mySide(r, m), t = tallyOf(r, m);
    if (k in pending) return;
    clearTimeout(advanceTimer);
    if (prev === side) {
      hit(side, false);
      scheduleAdvance();
      return;
    }
    if (prev === 0 || prev === 1) t[prev]--;
    t[side]++;
    seen[k] = t.slice();
    pending[k] = side;
    var account = session;
    inflight++;
    status('Сохраняю голос…');
    hit(side, true);
    renderFight(false);
    send(r, m, side, account).then(function () {
      if (account !== session) return;
      B.mine[k] = side;
      status('Голос принят.');
      if (fights[cur] === m) scheduleAdvance();
    }, function (err) {
      t[side]--;
      if (prev === 0 || prev === 1) t[prev]++;
      seen[k] = t.slice();
      if (account === session || !session) status(err.name === 'Error' ? err.message : 'Не удалось подтвердить голос. Проверь связь и попробуй ещё раз.');
    }).then(function () {
      if (session === account) delete pending[k];
      revision++;
      inflight--;
      if (fights[cur] === m && round === r) renderFight(false);
      else renderStrip();
      if (!inflight) poll();
    });
  }

  function incomingHits() {
    if (!isOpen() || cinematic || !fights.length) return;
    var m = fights[cur], before = seen[key(round, m)] || [0, 0], now = tallyOf(round, m);
    for (var i = 0; i < Math.min(now[0] - before[0], 3); i++) setTimeout(hit, i * 150, 0, false);
    for (var j = 0; j < Math.min(now[1] - before[1], 3); j++) setTimeout(hit, 75 + j * 150, 1, false);
  }
  function rememberSeen() {
    seen = {};
    Object.keys(B.tally).forEach(function (k) { seen[k] = B.tally[k].slice(); });
  }

  function slam(text) {
    el.koText.textContent = text;
    el.koText.classList.toggle('long', text.length > 5);
    var split = SplitText.create(el.koText, { type: 'chars' });
    var tl = gsap.timeline({ onComplete: function () { split.revert(); } });
    tl.set(el.ko, { autoAlpha: 1 });
    if (reduce.matches) tl.from(el.koText, { opacity: 0, duration: 0.3 });
    else tl.from(split.chars, { scale: 3, opacity: 0, rotation: function () { return gsap.utils.random(-30, 30); }, duration: 0.35, ease: 'power4.out', stagger: 0.08 });
    tl.to(el.ko, { autoAlpha: 0, duration: 0.25, ease: 'power1.out' }, '+=0.7');
    return tl;
  }

  function knockout(prevRound, m, then) {
    var p = B.rounds[prevRound][m], winner = B.rounds[prevRound + 1][m >> 1][m & 1];
    var loser = winner === p[0] ? 1 : 0;
    setBars(tallyOf(prevRound, m), false);
    var split, deadline;
    var tl = cinematic = gsap.timeline({ onComplete: function () {
      clearTimeout(deadline);
      if (split) split.revert();
      cinematic = null;
      then();
    } });
    if (!reduce.matches) {
      var rnd = gsap.utils.random;
      tl.to(el.bars[loser], { scaleX: 0, duration: 0.35, ease: 'power2.out' }, 0)
        .fromTo(el.arena, { x: 0 }, { x: 10, duration: 0.5, ease: 'vtShake' }, 0.15);
      split = SplitText.create(el.fighters[loser].querySelector('.vt-name'), { type: 'chars' });
      split.chars.forEach(function (c) {
        tl.to(c, { duration: 1.5, physics2D: { velocity: rnd(320, 760), angle: rnd(205, 335), gravity: 1300 }, rotation: rnd(-540, 540), opacity: 0, ease: 'none' }, 0.2);
      });
    }
    tl.add(slam('K.O.'), 0.1).to({}, { duration: 0.3 });
    deadline = setTimeout(function () { tl.progress(1); }, 2400);
  }

  function confetti(count) {
    if (!animated() || reduce.matches) return;
    for (var i = 0; i < count; i++) {
      var bit = document.createElement('i');
      bit.className = 'vt-bit';
      bit.style.background = CONFETTI[i % CONFETTI.length];
      el.fx.appendChild(bit);
      gsap.to(bit, {
        duration: gsap.utils.random(2.2, 3.4),
        physics2D: { velocity: gsap.utils.random(380, 900), angle: gsap.utils.random(200, 340), gravity: 700 },
        rotation: gsap.utils.random(-720, 720),
        scaleX: gsap.utils.random(0.4, 1.2),
        opacity: 0,
        ease: 'power1.in',
        onComplete: bit.remove.bind(bit)
      });
    }
  }

  function champion(animate) {
    if (!NAMES.length) return;
    if (!ROUNDS) {
      el.champ.textContent = NAMES[0][0];
      el.champNote.textContent = 'Единственный предложенный вариант.';
      return;
    }
    var w = B.rounds[ROUNDS + 1][0][0], t = tallyOf(ROUNDS, 0), ws = B.rounds[ROUNDS][0][0] === w ? 0 : 1;
    el.champ.textContent = NAMES[w][0];
    el.champNote.textContent = 'В финале ' + t[ws] + ':' + t[1 - ws] + (t[0] === t[1] ? '. Победителя определила жеребьёвка.' : '.');
    if (!animate || reduce.matches || !animated()) return;
    var split = SplitText.create(el.champ, { type: 'chars' });
    gsap.timeline({ onComplete: function () { split.revert(); } })
      .add(slam('FATALITY'), 0)
      .from(split.chars, { y: -140, opacity: 0, rotation: function () { return gsap.utils.random(-40, 40); }, duration: 0.9, ease: 'bounce.out', stagger: 0.05 }, 0.9)
      .call(confetti, [90], 1.4);
  }

  function enterRound(prevRound) {
    setFights();
    cur = Math.max(0, firstUnvoted(0));
    renderAll(true);
    centerFight();
    view.scrollTop = 0;
    tick();
    rememberSeen();
    var visible = !view.hidden && !document.hidden;
    if (visible && !document.documentElement.classList.contains('web')) document.querySelector('.sheet-bar').scrollIntoView({ block: 'start', behavior: 'instant' });
    if (round > ROUNDS) {
      champion(visible);
      return;
    }
    if (!visible || !isOpen() || !animated()) return;
    if (!reduce.matches) gsap.fromTo(el.ring, { scale: 0.94, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'power3.out' });
    if (prevRound === 0 && isOpen()) slam('FIGHT!');
  }

  function apply(s) {
    if (inflight || cinematic) return;
    if (!Array.isArray(s.names) || !Array.isArray(s.field) || !Number.isFinite(s.now) || !Number.isFinite(s.proposalStart)) throw new Error('incompatible state');
    offset = s.now - Date.now();
    var first = !snap, prevRound = round, wasCollecting = collecting(), viewing = fights[cur];
    if (session && s.eligible === undefined) forget();
    if (s.proposal && (!snap || !snap.proposal || el.input.value === snap.proposal) && !submitting) el.input.value = s.proposal;
    snap = s;
    NAMES = s.names;
    FIELD = s.field;
    ROUNDS = s.rounds;
    B = bracket(s);
    round = s.round;
    if (!gsapReady && !reduce.matches && (collecting() || ROUNDS)) {
      gsapReady = loadGsap().then(function () {
        if (round > ROUNDS && !view.hidden) champion(true);
      }).catch(function () {});
    }
    if (first) {
      setFights();
      cur = Math.max(0, firstUnvoted(0));
      renderAll(true);
      centerFight();
      rememberSeen();
      if (round > ROUNDS) champion(false);
      return;
    }
    if (round === prevRound && wasCollecting === collecting()) {
      incomingHits();
      renderAll(false);
      rememberSeen();
      return;
    }
    clearTimeout(advanceTimer);
    status('');
    if (prevRound >= 1 && round === prevRound + 1 && viewing !== undefined && !view.hidden && !document.hidden && animated()) knockout(prevRound, viewing, function () { enterRound(prevRound); });
    else enterRound(prevRound);
  }

  function poll() {
    if (fetching) return;
    clearTimeout(pollTimer);
    if (view.hidden || document.hidden) return;
    var requestRevision = revision;
    fetching = true;
    fetch(API + '/state', { headers: auth(), cache: 'no-store', signal: timeout() })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (s) {
        if (requestRevision !== revision) return;
        apply(s);
        tick();
        if (el.status.dataset.offline) { status(''); delete el.status.dataset.offline; }
      })
      .catch(function () {
        if (requestRevision !== revision) return;
        el.status.dataset.offline = '1';
        status('Нет связи с сервером голосования, переподключаюсь…');
      })
      .then(function () {
        fetching = false;
        if (requestRevision !== revision) { poll(); return; }
        if (view.hidden || document.hidden || round > ROUNDS) return;
        var waiting = snap && snap.now < snap.proposalStart && !el.status.dataset.offline;
        pollTimer = setTimeout(poll, waiting ? Math.min(60000, Math.max(500, snap.proposalStart - snap.now)) : POLL_MS);
      });
  }

  function tick() {
    if (view.hidden || document.hidden || !snap || cinematic) return;
    var now = Date.now() + offset;
    var target = round === 0 ? (collecting() ? snap.start : snap.proposalStart) : isOpen() ? boundary(round) : 0;
    var text = target ? clock(target - now) : '';
    if (el.clock.textContent !== text) el.clock.textContent = text;
    if (target && now >= target && expired !== target && !inflight) {
      expired = target;
      if (isOpen()) el.fighters.forEach(function (b) { b.disabled = true; });
      poll();
    }
  }

  function start() {
    if (!started) {
      started = true;
      build();
    }
    poll();
    clearInterval(clockTimer);
    clockTimer = setInterval(tick, 250);
  }

  addEventListener('bm:scene', function () {
    if (!view.hidden) return;
    if (cinematic) cinematic.progress(1);
    clearTimeout(pollTimer);
    clearTimeout(advanceTimer);
    clearInterval(clockTimer);
  });
  addEventListener('view:open', function (e) { if (e.detail === 'voteView') start(); });
})();
