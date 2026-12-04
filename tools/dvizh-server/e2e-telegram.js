async (page) => {
  const BASE = 'http://localhost:8000/dvizh/';
  const browser = page.context().browser();
  const fixture = await (await page.context().request.get('http://localhost:8000/api/tg-fixture.json')).json();
  const phone = async (idToken) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('https://oauth.telegram.org/js/telegram-login.js*', (route) => route.fulfill({
      contentType: 'application/javascript',
      body: `window.Telegram = { Login: { auth: (opts, cb) => { window.__tgOpts = opts; window.__tgGesture = navigator.userActivation.isActive; setTimeout(() => cb({ id_token: ${JSON.stringify(idToken)} }), 50); } } };`,
    }));
    const p = await ctx.newPage();
    p.__errors = [];
    p.on('pageerror', (e) => p.__errors.push(e.message));
    await p.goto(BASE);
    await p.waitForSelector('#join-form');
    await p.waitForFunction(() => window.Telegram?.Login);
    return p;
  };
  const out = {};
  const pages = [];
  try {
    const a = await phone(fixture.fresh);
    pages.push(a);
    await a.tap('[data-act="tg-login"]');
    await a.waitForFunction(() => document.querySelector('#name')?.value, null, { timeout: 10000 });
    out.suggested = await a.$eval('#name', (e) => e.value);
    out.newcomerNote = await a.$eval('.join', (e) => e.innerText.includes('Telegram подтвердил'));
    out.clientId = await a.evaluate(() => window.__tgOpts?.client_id);
    out.popupInsideTap = await a.evaluate(() => window.__tgGesture);
    await a.tap('#join-form button');
    await a.waitForSelector('.task');
    await a.tap('[data-tab="me"]');
    out.linkedCard = await a.$eval('#view', (e) => e.innerText.includes('Telegram привязан'));
    const nameA = await a.$eval('#t-name', (e) => e.textContent);

    const a2 = await phone(fixture.fresh);
    pages.push(a2);
    await a2.tap('[data-act="tg-login"]');
    await a2.waitForSelector('.task', { timeout: 10000 });
    out.secondDeviceSameName = (await a2.$eval('#t-name', (e) => e.textContent)) === nameA;

    const b = await phone(fixture.linker);
    pages.push(b);
    await b.fill('#name', `Старый${Date.now() % 10000}`);
    await b.tap('#join-form button');
    await b.waitForSelector('.task');
    const nameB = await b.$eval('#t-name', (e) => e.textContent);
    await b.tap('[data-tab="me"]');
    await b.waitForSelector('#tg-link');
    await b.waitForFunction(() => window.Telegram?.Login);
    await b.tap('#tg-link');
    await b.waitForFunction(() => document.querySelector('#view')?.innerText.includes('Telegram привязан'), null, { timeout: 10000 });
    out.oldAccountLinked = true;

    const b2 = await phone(fixture.linker);
    pages.push(b2);
    await b2.tap('[data-act="tg-login"]');
    await b2.waitForSelector('.task', { timeout: 10000 });
    out.oldAccountFromNewPhone = (await b2.$eval('#t-name', (e) => e.textContent)) === nameB;

    await b.tap('[data-act="tg-unlink"]');
    await b.waitForSelector('.sheet');
    await b.tap('.sheet [data-result="1"]');
    await b.waitForSelector('#tg-link', { timeout: 10000 });
    out.unlinked = true;
    const b3 = await phone(fixture.linker);
    pages.push(b3);
    await b3.tap('[data-act="tg-login"]');
    await b3.waitForFunction(() => document.querySelector('.join')?.innerText.includes('Telegram подтвердил'), null, { timeout: 10000 });
    out.afterUnlinkIsNewcomer = true;
    out.errors = pages.flatMap((p) => p.__errors);
  } finally {
    for (const p of pages) await p.context().close();
  }
  const fails = [
    out.errors?.length && 'page errors',
    !out.suggested && 'telegram name is suggested to a newcomer',
    !out.newcomerNote && 'newcomer sees that telegram will be linked',
    out.clientId !== 9137000000 && 'client id comes from the server config',
    out.popupInsideTap !== true && 'telegram popup must open inside the tap, or iOS blocks it',
    !out.linkedCard && 'a telegram sign-up shows as linked',
    !out.secondDeviceSameName && 'second device logs into the same player',
    !out.oldAccountFromNewPhone && 'an old account linked later opens from a new phone',
    !out.afterUnlinkIsNewcomer && 'after unlinking telegram no longer opens the account',
  ].filter(Boolean);
  if (fails.length) throw new Error(`${fails.join('; ')} :: ${JSON.stringify(out)}`);
  return out;
}
