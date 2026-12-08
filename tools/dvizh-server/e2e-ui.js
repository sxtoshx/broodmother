async (page) => {
  const BASE = 'http://localhost:8000/dvizh/';
  const browser = page.context().browser();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const out = {};
  try {
    await p.goto(BASE);
    await p.fill('#name', `Гайд${Date.now() % 100000}`);
    await p.tap('#join-form button');
    await p.waitForSelector('#map');

    await p.tap('[data-pick="seeds"]');
    await p.tap('[data-act="task"][data-id="seeds"]');
    await p.waitForTimeout(400);
    await p.tap('[data-pick="start"]');
    await p.tap('[data-act="bonus"]');
    await p.waitForTimeout(400);
    await p.tap('[data-tab="shop"]');
    await p.tap('[data-id="bahily"]');
    await p.waitForTimeout(400);
    await p.evaluate(() => {
      const l = JSON.parse(localStorage.getItem('dvizhLocal') || '{}');
      Object.assign(l, { practiced: true, raided: true, codeSaved: true, dismissed: { daily: true } });
      localStorage.setItem('dvizhLocal', JSON.stringify(l));
    });
    await p.reload();
    await p.waitForSelector('#view');
    await p.waitForTimeout(500);
    out.coachBeforeReset = await p.$('.coach') ? await p.$eval('.coach b', (e) => e.textContent) : null;

    await p.tap('[data-tab="me"]');
    await p.tap('[data-act="reset-guide"]');
    const seen = [];
    for (let i = 0; i < 20; i++) {
      await p.waitForTimeout(250);
      const coach = await p.$('.coach');
      if (!coach) break;
      const title = await p.$eval('.coach b', (e) => e.textContent);
      const act = await p.$eval('.coach button', (e) => e.dataset.act);
      if (act === 'coach-ok') seen.push(title);
      await p.tap('.coach button');
    }
    out.replayed = seen;
    out.coachAfterReplay = !!(await p.$('.coach'));

    await p.tap('[data-tab="district"]');
    const tab = await p.$('[data-tab="fight"]');
    const box = await tab.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(120);
    out.tabPressed = await tab.evaluate((el) => ({ cls: el.classList.contains('is-pressed'), transform: getComputedStyle(el).transform }));
    await p.mouse.up();
    await p.waitForTimeout(40);
    out.tabReleasing = await tab.evaluate((el) => ({ connected: el.isConnected, cls: el.classList.contains('is-pressed'), transform: getComputedStyle(el).transform }));
    await p.waitForTimeout(250);
    out.tabRest = await tab.evaluate((el) => getComputedStyle(el).transform);
    out.tabSwitched = await p.$eval('[data-tab="fight"]', (el) => el.getAttribute('aria-current'));

    await p.tap('[data-tab="district"]');
    const task = await p.$('[data-pick="polo"]');
    const tb = await task.boundingBox();
    await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(120);
    out.taskPressed = await task.evaluate((el) => ({ cls: el.classList.contains('is-pressed'), transform: getComputedStyle(el).transform, shadow: getComputedStyle(el).boxShadow }));
    await p.mouse.move(tb.x + tb.width / 2, tb.y - 200);
    await p.mouse.up();
    await p.waitForTimeout(250);
    out.taskCancelled = await task.evaluate((el) => ({ cls: el.classList.contains('is-pressed'), transform: getComputedStyle(el).transform }));

    const chip = await p.$('#t-votes-chip');
    const before = await chip.evaluate((el) => el === document.querySelector('#t-votes-chip'));
    await p.waitForTimeout(1200);
    out.headerStable = before && (await chip.evaluate((el) => el.isConnected));
  } finally {
    await ctx.close();
  }
  out.errors = errors;
  const fails = [
    errors.length && 'page errors',
    out.replayed.length !== 13 && 'guide replay must show all 13 tips',
    out.coachAfterReplay && 'guide must end after replay',
    !(out.tabPressed.cls && out.tabPressed.transform !== 'none') && 'tab press phase',
    !(out.tabReleasing.connected && !out.tabReleasing.cls) && 'tab release phase',
    out.tabRest !== 'none' && 'tab back at rest',
    !out.taskPressed.cls && 'task press phase',
    out.taskCancelled.cls && 'press cancelled by sliding off',
    !out.headerStable && 'header must not be rebuilt every second',
  ].filter(Boolean);
  if (fails.length) throw new Error(`${fails.join('; ')} :: ${JSON.stringify(out)}`);
  return out;
}
