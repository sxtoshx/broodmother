const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EASE_MOVE = 'cubic-bezier(0.77, 0, 0.175, 1)';
const stampOf = (e) => {
  const now = performance.now();
  return e.timeStamp > 0 && e.timeStamp <= now + 50 && now - e.timeStamp < 250 ? e.timeStamp : now;
};

export function openStage(title, { closable = false } = {}) {
  const root = document.createElement('div');
  root.id = 'game';
  root.innerHTML = `<div class="g-head"><b>${title}</b>${closable ? '<button class="g-close" data-close aria-label="Закрыть">×</button>' : ''}</div><div class="g-body"></div>`;
  document.body.append(root);
  const closed = new Promise((resolve) => root.querySelector('[data-close]')?.addEventListener('click', resolve));
  return { root, body: root.querySelector('.g-body'), closed, close: () => root.remove() };
}

export async function playShells({ R, stage, fight, icon, goldAmt }) {
  const conf = R.SHELLS.levels[fight.level];
  const swaps = R.shellSwaps(fight.seed, fight.level);
  stage.body.innerHTML = `<p class="g-hint" id="sh-hint">Шарик под средним напёрстком. Следи!</p>
    <div class="shells" id="shells">${[0, 1, 2].map((i) => `<button class="cup" data-cup="${i}" disabled aria-label="Напёрсток"><i></i></button>`).join('')}<span class="ball">${icon('gold')}</span></div>
    <p class="muted g-sub">Ставка ${goldAmt(conf.bet)} · ${conf.swaps} перемешиваний</p>`;
  const box = stage.body.querySelector('#shells');
  const hint = stage.body.querySelector('#sh-hint');
  const cups = [...box.querySelectorAll('.cup')];
  const ball = box.querySelector('.ball');
  const slot = [0, 1, 2];
  const xOf = (s) => (s - 1) * (box.clientWidth / 3);
  const place = (cup, s, y = 0) => { cup.style.transform = `translate(${xOf(s)}px, ${y}px)`; };
  cups.forEach((cup, i) => place(cup, i));
  const lift = (s, up) => {
    const cup = cups[slot.indexOf(s)];
    ball.style.transform = `translateX(${xOf(s)}px)`;
    ball.classList.toggle('shown', up);
    return cup.animate([{ transform: `translate(${xOf(s)}px, ${up ? 0 : -70}px)` }, { transform: `translate(${xOf(s)}px, ${up ? -70 : 0}px)` }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished;
  };
  await sleep(300);
  await lift(R.SHELLS.start, true);
  await sleep(900);
  await lift(R.SHELLS.start, false);
  ball.classList.remove('shown');
  cups.forEach((cup) => { cup.getAnimations().forEach((a) => a.cancel()); place(cup, slot[cups.indexOf(cup)]); });
  hint.textContent = 'Мешаем…';
  for (const [a, b] of swaps) {
    const ca = cups[slot.indexOf(a)], cb = cups[slot.indexOf(b)];
    const mid = (xOf(a) + xOf(b)) / 2;
    place(ca, b);
    place(cb, a);
    await Promise.all([
      ca.animate([{ transform: `translate(${xOf(a)}px, 0)` }, { transform: `translate(${mid}px, -28px)` }, { transform: `translate(${xOf(b)}px, 0)` }], { duration: conf.ms, easing: EASE_MOVE }).finished,
      cb.animate([{ transform: `translate(${xOf(b)}px, 0)` }, { transform: `translate(${mid}px, 28px)` }, { transform: `translate(${xOf(a)}px, 0)` }], { duration: conf.ms, easing: EASE_MOVE }).finished,
    ]);
    slot[cups.indexOf(ca)] = b;
    slot[cups.indexOf(cb)] = a;
  }
  if (fight.tip != null) cups[slot.indexOf(fight.tip)].classList.add('tip');
  hint.textContent = fight.tip != null ? 'Напёрсточник подмигнул: шарик тут' : 'Где шарик? Тыкай в напёрсток';
  cups.forEach((c) => { c.disabled = false; });
  const pick = await new Promise((resolve) => box.addEventListener('click', (e) => {
    const cup = e.target.closest('.cup');
    if (cup) resolve(slot[cups.indexOf(cup)]);
  }));
  cups.forEach((c) => { c.disabled = true; });
  hint.textContent = 'Смотрим…';
  return {
    input: { pick },
    async reveal(answer) {
      if (pick !== answer) {
        await lift(pick, true);
        ball.classList.remove('shown');
        await sleep(250);
      }
      await lift(answer, true);
      hint.textContent = pick === answer ? 'Угадал!' : 'Мимо. Барыга доволен';
      await sleep(900);
    },
  };
}

export async function playShawarma({ R, stage, fight, icon, sfx, plural }) {
  const order = R.shawarmaOrder(fight.seed);
  const items = R.SHAWARMA.items;
  stage.body.innerHTML = `<p class="g-hint" id="sw-hint"></p><p class="muted g-sub" id="sw-sub"></p>
    <div class="sw-pad">${items.map((it, i) => `<button class="sw-btn" data-i="${i}" style="--c:${it.color}" disabled>${icon(it.icon)}<span>${it.name}</span></button>`).join('')}</div>`;
  const hint = stage.body.querySelector('#sw-hint');
  const sub = stage.body.querySelector('#sw-sub');
  const btns = [...stage.body.querySelectorAll('.sw-btn')];
  const flash = (i, ms) => {
    btns[i].classList.add('lit');
    setTimeout(() => btns[i].classList.remove('lit'), ms);
  };
  const rounds = [];
  for (let k = 0; k < R.SHAWARMA.rounds; k++) {
    const need = order.slice(0, R.SHAWARMA.first + k);
    btns.forEach((b) => { b.disabled = true; });
    hint.textContent = `Заказ №${k + 1}: запоминай`;
    sub.textContent = `${need.length} ${plural(need.length, 'ингредиент', 'ингредиента', 'ингредиентов')}`;
    await sleep(600);
    for (const i of need) {
      flash(i, R.SHAWARMA.showMs * 0.7);
      await sleep(R.SHAWARMA.showMs);
    }
    hint.textContent = 'Собирай в том же порядке';
    btns.forEach((b) => { b.disabled = false; });
    const answer = [];
    const ok = await new Promise((resolve) => {
      const onClick = (e) => {
        const b = e.target.closest('.sw-btn');
        if (!b) return;
        const i = Number(b.dataset.i);
        answer.push(i);
        flash(i, 160);
        sub.textContent = `${answer.length} / ${need.length}`;
        if (i !== need[answer.length - 1] || answer.length === need.length) {
          stage.body.removeEventListener('click', onClick);
          resolve(i === need[answer.length - 1]);
        }
      };
      stage.body.addEventListener('click', onClick);
    });
    rounds.push(answer);
    btns.forEach((b) => { b.disabled = true; });
    if (!ok) {
      hint.textContent = 'Не то! Клиент ушёл к конкурентам';
      await sleep(1000);
      break;
    }
    sfx('coins');
    hint.textContent = 'Заказ готов!';
    await sleep(500);
  }
  return { input: { rounds } };
}

export async function playLight({ R, stage, fight }) {
  const delays = R.lightDelays(fight.seed);
  stage.body.innerHTML = `<div class="lamp" id="lamp"><i class="red"></i><i class="green"></i></div>
    <p class="g-hint" id="l-hint">Жми куда угодно, как только загорится зелёный</p><ol class="l-times" id="l-times"></ol>`;
  const lamp = stage.body.querySelector('#lamp');
  const hint = stage.body.querySelector('#l-hint');
  const list = stage.body.querySelector('#l-times');
  const taps = [];
  await sleep(1200);
  for (let i = 0; i < R.LIGHT.attempts; i++) {
    lamp.className = 'lamp red-on';
    hint.textContent = `Попытка ${i + 1} из ${R.LIGHT.attempts}: жди зелёный…`;
    const start = performance.now();
    const tap = await new Promise((resolve) => {
      let raf = 0;
      const done = (v) => {
        cancelAnimationFrame(raf);
        stage.root.removeEventListener('pointerdown', onDown);
        resolve(v);
      };
      const onDown = (e) => {
        if (e.target.closest('[data-close]')) return;
        e.preventDefault();
        done(Math.max(0, Math.round(stampOf(e) - start)));
      };
      const tick = () => {
        const t = performance.now() - start;
        if (t >= delays[i] && !lamp.classList.contains('green-on')) {
          lamp.className = 'lamp green-on';
          hint.textContent = 'ЖМИ!';
        }
        if (t > delays[i] + R.LIGHT.timeout) return done(null);
        raf = requestAnimationFrame(tick);
      };
      stage.root.addEventListener('pointerdown', onDown);
      raf = requestAnimationFrame(tick);
    });
    taps.push(tap);
    const rt = R.lightReaction(delays[i], tap);
    const text = rt < R.LIGHT.falseStart ? `${rt} мс` : tap === null ? 'проспал' : 'фальстарт';
    lamp.className = 'lamp';
    hint.textContent = rt < R.LIGHT.falseStart ? `${rt} мс` : tap === null ? 'Проспал. Мент уже машет жезлом' : 'Фальстарт! Рано рванул';
    list.insertAdjacentHTML('beforeend', `<li>${text}</li>`);
    await sleep(Math.max(0, delays[i] - (performance.now() - start)) + 900);
  }
  return { input: { taps } };
}

export function openSlots({ R, icon, spin, spinsLeft, gold, goldAmt }) {
  const stage = openStage('Казино «Крипта»', { closable: true });
  const sym = (i) => icon(R.SLOTS.symbols[i]);
  stage.body.innerHTML = `<div class="reels">${[0, 1, 2].map(() => `<div class="reel">${sym(0)}</div>`).join('')}</div>
    <p class="g-hint" id="sl-hint">Три семёрки — ×${R.SLOTS.jackpot}. Три одинаковых — ×${R.SLOTS.triple}. Пара — ×${R.SLOTS.pair}</p>
    <p class="muted g-sub" id="sl-sub"></p>
    <div class="sl-bets">${R.SLOTS.bets.map((b) => `<button class="btn" data-bet="${b}">Крутить ${goldAmt(b)}</button>`).join('')}</div>`;
  const reels = [...stage.body.querySelectorAll('.reel')];
  const hint = stage.body.querySelector('#sl-hint');
  const sub = stage.body.querySelector('#sl-sub');
  const bets = [...stage.body.querySelectorAll('[data-bet]')];
  let left = spinsLeft;
  const info = (g) => { sub.innerHTML = `У тебя ${goldAmt(g)} · спинов сегодня осталось: ${left}`; };
  info(gold);
  let busy = false;
  stage.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-bet]');
    if (!b || busy) return;
    busy = true;
    bets.forEach((x) => { x.disabled = true; });
    const timers = reels.map((reel) => setInterval(() => { reel.innerHTML = sym(Math.floor(Math.random() * R.SLOTS.symbols.length)); }, 70));
    reels.forEach((r) => r.classList.add('spinning'));
    try {
      const r = await spin(Number(b.dataset.bet));
      for (const [i, reel] of reels.entries()) {
        await sleep(i ? 300 : 450);
        clearInterval(timers[i]);
        reel.classList.remove('spinning');
        reel.innerHTML = sym(r.reels[i]);
      }
      left--;
      hint.innerHTML = r.payout ? `${goldAmt(r.payout, '+')}${r.payout >= r.bet * R.SLOTS.triple ? ' — ДЖЕКПОТ!' : ''}` : 'Мимо. Крипта обменяла тебя на ничего';
      info(r.state.me.gold);
    } catch (err) {
      hint.textContent = err.message;
    } finally {
      timers.forEach(clearInterval);
      reels.forEach((x) => x.classList.remove('spinning'));
      busy = false;
      bets.forEach((x) => { x.disabled = left <= 0; });
    }
  });
  return stage;
}
