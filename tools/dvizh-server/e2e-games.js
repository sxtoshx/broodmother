async (page) => {
  const BASE = 'http://localhost:8000/dvizh/';
  const browser = page.context().browser();
  const phone = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const out = { errors: [] };
  const ctxA = await phone(), ctxB = await phone();
  const a = await ctxA.newPage(), b = await ctxB.newPage();
  for (const p of [a, b]) p.on('pageerror', (e) => out.errors.push(e.message));
  const join = async (p, name) => {
    await p.goto(BASE);
    await p.fill('#name', name);
    const joined = p.waitForResponse((r) => r.url().includes('/api/dvizh/join'));
    await p.tap('#join-form button');
    const { state } = await (await joined).json();
    await p.waitForSelector('#map');
    return state.me.id;
  };
  const center = async (el) => { const r = await el.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const tapEl = async (p, el) => { const [x, y] = await center(el); await p.touchscreen.tap(x, y); };
  const rules = (p) => p.evaluate(() => import('/dvizh/rules.js').then((R) => ({ ok: true })));
  const startGame = async (p, selector) => {
    const fightResp = p.waitForResponse((r) => r.url().includes('/api/dvizh/fight'));
    await p.tap(selector);
    const guide = await p.waitForSelector('.sheet', { timeout: 5000 }).catch(() => null);
    let guideTitle = null;
    if (guide) {
      guideTitle = await p.$eval('.sheet h3', (e) => e.textContent);
      await p.tap('.sheet [data-result="1"]');
    }
    const { fight } = await (await fightResp).json();
    return { fight, guideTitle };
  };
  const result = async (p) => {
    const hit = await p.waitForResponse((r) => r.url().includes('/api/dvizh/hit'), { timeout: 60000 });
    const body = await hit.json();
    await p.waitForSelector('.sheet', { timeout: 15000 });
    const text = await p.$eval('.sheet', (e) => e.innerText.split('\n')[0]);
    await p.tap('.sheet [data-result="1"]');
    return { status: hit.status(), body, text };
  };
  try {
    const stamp = Date.now() % 100000;
    const aId = await join(a, `Игрок${stamp}`);
    await rules(a);
    await a.tap('[data-pick="start"]');
    await a.tap('[data-act="bonus"]');
    await a.waitForTimeout(500);
    await a.tap('[data-tab="games"]');
    await a.waitForSelector('[data-game="shells"]');

    await a.tap('[data-act="howto"][data-id="light"]');
    out.howto = await a.$eval('.sheet h3', (e) => e.textContent);
    await a.tap('.sheet [data-result="1"]');

    const shells = async (win) => {
      const { fight, guideTitle } = await startGame(a, '[data-act="game"][data-id="shells"][data-level="0"]');
      const answer = await a.evaluate(({ seed, level }) => import('/dvizh/rules.js').then((R) => R.shellAnswer(R.shellSwaps(seed, level))), fight);
      await a.waitForFunction(() => document.querySelector('#sh-hint')?.textContent.startsWith('Где'), null, { timeout: 20000 });
      const cups = await a.$$('.cup');
      const xs = await Promise.all(cups.map(async (c) => (await c.boundingBox()).x));
      const bySlot = cups.map((c, i) => [xs[i], c]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
      await tapEl(a, bySlot[win ? answer : (answer + 1) % 3]);
      return { guideTitle, ...(await result(a)) };
    };
    const sWin = await shells(true);
    const sLose = await shells(false);
    out.shells = { guide: sWin.guideTitle, win: sWin.body.result?.won, winText: sWin.text, lose: sLose.body.result?.won, loseText: sLose.text, gold: sLose.body.state.me.gold };

    const sw = await startGame(a, '[data-act="game"][data-id="shawarma"]');
    const order = await a.evaluate((seed) => import('/dvizh/rules.js').then((R) => R.shawarmaOrder(seed)), sw.fight.seed);
    for (let k = 0; k < 3; k++) {
      await a.waitForFunction(() => document.querySelector('#sw-hint')?.textContent.startsWith('Собирай'), null, { timeout: 20000 });
      const need = order.slice(0, 3 + k);
      const btns = await a.$$('.sw-btn');
      const seq = k < 2 ? need : [...need.slice(0, -1), (need.at(-1) + 1) % 4];
      for (const i of seq) {
        await tapEl(a, btns[i]);
        await a.waitForTimeout(60);
      }
    }
    const swr = await result(a);
    out.shawarma = { guide: sw.guideTitle, score: swr.body.result?.score, reward: swr.body.reward, text: swr.text };

    const li = await startGame(a, '[data-act="game"][data-id="light"]');
    const reacts = [];
    for (let i = 0; i < 5; i++) {
      if (i === 2) {
        await a.waitForSelector('#lamp.red-on', { timeout: 20000 });
        await a.waitForTimeout(150);
        await a.touchscreen.tap(195, 600);
        await a.waitForSelector('#lamp:not(.red-on)', { timeout: 20000 });
        reacts.push('false-start');
        continue;
      }
      await a.waitForSelector('#lamp.green-on', { timeout: 20000 });
      await a.waitForTimeout(180);
      await a.touchscreen.tap(195, 600);
      await a.waitForSelector('#lamp:not(.green-on)', { timeout: 20000 });
      reacts.push('tap');
    }
    const lir = await result(a);
    out.light = { guide: li.guideTitle, score: lir.body.result?.score, times: lir.body.result?.times, falseStarts: lir.body.result?.falseStarts, reward: lir.body.reward };

    await a.tap('[data-act="casino"]');
    const sg = await a.waitForSelector('.sheet', { timeout: 5000 }).catch(() => null);
    out.slotsGuide = sg ? await a.$eval('.sheet h3', (e) => e.textContent) : null;
    if (sg) await a.tap('.sheet [data-result="1"]');
    await a.waitForSelector('.reels');
    const spins = [];
    for (let i = 0; i < 3; i++) {
      const resp = a.waitForResponse((r) => r.url().includes('/api/dvizh/slots'));
      await a.tap('[data-bet="10"]');
      const r = await (await resp).json();
      await a.waitForFunction(() => !document.querySelector('.reel.spinning'), null, { timeout: 5000 });
      const shown = await a.$$eval('.reel .gi', (els) => els.map((e) => e.getAttribute('style')));
      spins.push({ reels: r.reels, payout: r.payout, gold: r.state.me.gold, shownCount: shown.length });
      await a.waitForTimeout(200);
    }
    out.slots = { spins, sub: await a.$eval('#sl-sub', (e) => e.textContent) };
    await a.tap('[data-close]');
    await a.waitForSelector('#game', { state: 'detached' });
    out.gamesView = await a.$eval("#view", (e) => e.innerText.match(/сегодня \d+\/\d+/g));

    await join(b, `Плевака${stamp}`);
    await b.tap('[data-tab="fight"]');
    await b.waitForSelector(`[data-act="spit"][data-id="${aId}"]`, { timeout: 10000 });
    const spitResp = b.waitForResponse((r) => r.url().includes('/api/dvizh/spit'));
    await b.tap(`[data-act="spit"][data-id="${aId}"]`);
    const spitGuide = await b.waitForSelector('.sheet', { timeout: 5000 }).catch(() => null);
    out.spitGuide = spitGuide ? await b.$eval('.sheet h3', (e) => e.textContent) : null;
    if (spitGuide) await b.tap('.sheet [data-result="1"]');
    const spit = await (await spitResp).json();
    out.spit = { drained: spit.drained, name: spit.name };

    await a.reload();
    await a.waitForSelector('#view');
    await a.tap('[data-tab="me"]');
    out.feed = await a.$eval('.feed', (e) => e.innerText).catch(() => null);
    await a.tap('[data-tab="top"]');
    await a.waitForSelector('[data-act="top-tab"][data-id="chronicle"]');
    await a.tap('[data-act="top-tab"][data-id="chronicle"]');
    await a.waitForSelector('.feed li', { timeout: 10000 });
    out.chronicle = await a.$$eval('.feed li', (els) => els.slice(0, 6).map((e) => e.innerText));
    await a.tap('[data-act="top-tab"][data-id="day"]');
    await a.waitForTimeout(300);
    out.dayTop = await a.$eval('#view', (e) => e.innerText.replace(/\n+/g, ' | ').slice(0, 400));
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
  const fails = [
    out.errors.length && 'page errors',
    !(out.shells?.win === true && out.shells?.lose === false) && 'shells win and loss',
    out.shells?.guide !== 'Напёрстки у рынка' && 'shells guide before first play',
    out.shawarma?.score !== 2 && 'shawarma scores rounds until the mistake',
    !(out.light?.falseStarts >= 1 && out.light?.times?.length === 5) && 'light counts the false start',
    !out.slots?.spins.every((s) => s.shownCount === 3) && 'slots show three reels',
    !out.gamesView?.length && 'games screen shows plays left today',
    out.spit?.drained !== 5 && 'spit drains 5 energy',
    !out.feed?.includes('плюнул тебе в тарелку') && 'victim feed shows the spit',
    !out.chronicle?.some((l) => l.includes('плюнул в тарелку')) && 'chronicle shows the spit',
  ].filter(Boolean);
  if (fails.length) throw new Error(`${fails.join('; ')} :: ${JSON.stringify(out)}`);
  return out;
}
