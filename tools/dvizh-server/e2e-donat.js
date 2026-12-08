async (page) => {
  const BASE = 'http://localhost:8000/dvizh/';
  const browser = page.context().browser();
  const phone = () => browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const out = { errors: [] };
  const ctxA = await phone(), ctxB = await phone();
  const a = await ctxA.newPage(), b = await ctxB.newPage();
  for (const p of [a, b]) p.on('pageerror', (e) => out.errors.push(e.message));
  const stamp = Date.now() % 100000;
  const join = async (p, name) => {
    await p.goto(BASE);
    await p.fill('#name', name);
    await p.tap('#join-form button');
    await p.waitForSelector('#map');
  };
  const votes = (p) => p.$eval('#t-votes', (e) => Number(e.textContent.replace(/\D/g, '')));
  const okSheet = (p) => p.tap('.sheet [data-result="1"]');
  const topup = async (p, pack, method) => {
    await p.tap('[data-act="topup"]');
    await p.waitForSelector(`.pick[data-result="${pack}"]`);
    await p.tap(`.pick[data-result="${pack}"]`);
    await p.waitForSelector(`.pick[data-result="${method}"]`);
    const inputs = await p.$$eval('.modal input, .modal textarea, .modal select', (els) => els.length);
    await p.tap(`.pick[data-result="${method}"]`);
    await p.waitForSelector('#pay-step');
    const step = await p.$eval('#pay-step', (e) => e.textContent);
    await p.waitForSelector('.receipt', { timeout: 8000 });
    const receipt = await p.$eval('.sheet', (e) => e.innerText);
    await okSheet(p);
    return { inputs, step, receipt };
  };
  const buy = async (p, selector) => {
    const resp = p.waitForResponse((r) => r.url().includes('/api/dvizh/donat'));
    await p.tap(selector);
    return (await resp).json();
  };
  try {
    await join(a, `Мажор${stamp}`);
    out.chipStart = await votes(a);
    await a.tap('#t-votes-chip');
    await a.waitForSelector('.sheet h3');
    out.guide = await a.$eval('.sheet h3', (e) => e.textContent);
    await okSheet(a);
    await a.waitForSelector('.donat-head');
    out.disclaimer = await a.$eval('.donat-head .muted', (e) => e.textContent);
    out.ad = !!(await a.$('.card.ad'));
    out.countdown = await a.$eval('[data-format="hms"]', (e) => e.textContent);
    out.jokeWords = await a.$eval('#view', (e) => /прикол|не спишем|не берём|не спросим|ненастоящ/i.test(e.innerText));

    out.mama = await topup(a, 'p1337', 'mama');
    out.afterMama = await votes(a);
    out.kidney = await topup(a, 'p100', 'kidney');
    out.afterKidney = await votes(a);

    let r = await buy(a, '[data-act="donat-buy"][data-id="vip"]');
    out.vip = r.state.me.vip;
    await a.waitForTimeout(300);
    out.crownInHeader = !!(await a.$('#t-name .nm.vip .gi'));
    r = await buy(a, '[data-act="donat-buy"][data-title="major"]');
    out.title = r.state.me.title;
    await buy(a, '[data-act="donat-buy"][data-id="chest"]');
    await a.waitForSelector('.drop-big', { timeout: 5000 });
    await a.waitForFunction(() => document.querySelector('.sheet h3'), null, { timeout: 5000 });
    out.chest = await a.$eval('.sheet h3', (e) => e.textContent);
    await okSheet(a);
    await buy(a, '[data-act="donat-buy"][data-id="kalash"]');
    out.afterBuys = await votes(a);

    await a.tap('[data-tab="me"]');
    await a.waitForSelector('[data-act="wear"]');
    out.meTitles = await a.$eval('#view', (e) => e.innerText.match(/Мажор с Камы[^\n]*/)?.[0] || null);

    await a.tap('[data-tab="fight"]');
    await a.waitForSelector('.foe, .card', { timeout: 8000 });
    out.kalashCard = await a.$eval('#view', (e) => e.innerText.includes('Золотой калаш заряжен'));

    await join(b, `Зритель${stamp}`);
    await b.tap('[data-tab="fight"]');
    await b.waitForSelector('.foe .nm.vip', { timeout: 10000 });
    out.badgeSeenByOther = await b.$$eval('.foe .title', (els, name) => els.filter((e) => e.querySelector('.nm.vip') && e.innerText.includes(name)).map((e) => e.innerText)[0] || null, `Мажор${stamp}`);
    await b.tap('[data-tab="top"]');
    await b.waitForSelector('[data-act="top-tab"][data-id="chronicle"]');
    await b.tap('[data-act="top-tab"][data-id="chronicle"]');
    await b.waitForSelector('.feed li', { timeout: 10000 });
    out.chronicle = await b.$$eval('.feed li', (els) => els.map((e) => e.innerText).filter((t) => /VIP|почку/.test(t)));

    await a.tap('[data-tab="district"]');
    await a.waitForSelector('[data-pick="start"]');
    await a.tap('[data-pick="start"]');
    await a.tap('[data-act="bonus"]');
    await a.waitForTimeout(400);
    await a.tap('#t-votes-chip');
    await a.waitForSelector('[data-act="topup"]');
    for (let i = 0; i < 2; i++) await topup(a, 'p7', 'gres');
    await buy(a, '[data-act="donat-buy"][data-id="bribe"]');
    await a.tap('[data-tab="games"]');
    await a.waitForSelector('[data-game="shells"]');
    out.bribeNote = await a.$eval('[data-game="shells"]', (e) => e.innerText.includes('подкуплен'));
    const fightResp = a.waitForResponse((res) => res.url().includes('/api/dvizh/fight'));
    await a.tap('[data-act="game"][data-id="shells"][data-level="0"]');
    const guide = await a.waitForSelector('.sheet', { timeout: 5000 }).catch(() => null);
    if (guide) await okSheet(a);
    const { fight } = await (await fightResp).json();
    out.tip = fight.tip;
    await a.waitForFunction(() => document.querySelector('#sh-hint')?.textContent.includes('подмигнул'), null, { timeout: 20000 });
    const hit = a.waitForResponse((res) => res.url().includes('/api/dvizh/hit'), { timeout: 30000 });
    await a.tap('.cup.tip');
    out.bribedWin = (await (await hit).json()).result?.won;
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
  const fails = [
    out.errors.length && 'page errors',
    out.chipStart !== 0 && 'a new player starts with no голоса',
    out.guide !== 'Донат' && 'the store explains itself on first visit',
    !/обязателен/.test(out.disclaimer || '') && 'the store plays it straight',
    out.jokeWords && 'the store never explains the joke',
    !/^\d\d:\d\d:\d\d$/.test(out.countdown || '') && 'the offer counts down in hh:mm:ss',
    (out.mama.inputs || out.kidney.inputs) && 'the payment flow never asks for input',
    !/Списано\s+мамино терпение/.test(out.mama.receipt) && 'the receipt charges in-world things, never rubles',
    /прикол|не спишем|не берём|не спросим/i.test(out.mama.receipt + out.kidney.receipt) && 'receipts never explain the joke',
    out.afterMama !== 7 && 'mama gives 7',
    out.afterKidney !== 107 && 'the kidney gives 100',
    !(out.vip && out.crownInHeader) && 'VIP puts a crown on your name',
    out.title !== 'Мажор с Камы' && 'a bought title is worn',
    !out.chest && 'the chest reveals a drop',
    out.afterBuys !== 107 - 49 - 25 - 10 - 20 && 'purchases cost what they say',
    !out.kalashCard && 'the raid screen shows the charged calash',
    !/Мажор с Камы/.test(out.badgeSeenByOther || '') && 'other players see the crown and title',
    !out.chronicle?.some((t) => t.includes(`Мажор${stamp}`) && t.includes('VIP')) && 'the chronicle hears about VIP',
    !out.chronicle?.some((t) => t.includes(`Мажор${stamp}`) && t.includes('почку')) && 'the chronicle hears about the kidney',
    !out.bribeNote && 'the games screen shows the bribe',
    !(out.tip !== null && out.bribedWin === true) && 'the winked cup holds the ball',
  ].filter(Boolean);
  if (fails.length) throw new Error(`${fails.join('; ')} :: ${JSON.stringify(out)}`);
  return out;
}
