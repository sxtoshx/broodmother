async (page) => {
  const BASE = 'http://localhost:8000/dvizh/';
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const out = { errors: [] };
  p.on('pageerror', (e) => out.errors.push(e.message));
  try {
    await p.goto(BASE);
    await p.waitForSelector('#join-form');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();
    await p.waitForSelector('#join-form');
    out.controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);

    const cdp = await ctx.newCDPSession(p);
    out.installErrors = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.map((e) => e.errorId);
    out.manifestErrors = (await cdp.send('Page.getAppManifest')).errors.map((e) => e.message);
    out.icons = await p.evaluate(async () => {
      const m = await (await fetch('manifest.webmanifest')).json();
      return Promise.all([...m.icons.map((i) => i.src), 'icon-180.png'].map(async (src) => {
        const r = await fetch(src);
        const bmp = await createImageBitmap(await r.blob());
        return `${src} ${r.status} ${bmp.width}x${bmp.height}`;
      }));
    });

    const read = () => p.evaluate(() => fetch('manifest.webmanifest').then((r) => `${r.status} ${r.headers.get('content-type')}`).catch((e) => `ERR ${e.message}`));
    out.probeOnline = await read();
    await ctx.setOffline(true);
    out.probeOffline = await read();
    await p.reload().catch(() => null);
    await p.waitForTimeout(800);
    out.offlineTitle = await p.title();
    out.offlineJoin = !!(await p.$('#join-form'));
    await p.goto(BASE + '?from=link').catch(() => null);
    await p.waitForTimeout(800);
    out.offlineWithQuery = !!(await p.$('#join-form'));
    await ctx.setOffline(false);
    await p.reload();
    await p.waitForSelector('#join-form');
    out.oneVersionPerFile = await p.evaluate(async () => {
      await fetch('rules.js?v=old-a');
      await fetch('rules.js?v=old-b');
      const apiStatus = (await fetch('/api/probe.json')).status;
      await new Promise((r) => setTimeout(r, 300));
      const keys = (await (await caches.open('dvizh-shell')).keys()).map((r) => new URL(r.url));
      return { rules: keys.filter((u) => u.pathname === '/dvizh/rules.js').map((u) => u.search), apiStatus, api: keys.filter((u) => u.pathname.startsWith('/api/')).length, names: await caches.keys() };
    });
    await p.goto(BASE + 'nope-' + Date.now());
    out.notFoundStatus = await p.evaluate(() => document.title);
  } finally {
    await ctx.close();
  }
  const fails = [
    out.errors.length && 'page errors',
    !out.controlled && 'service worker controls the page',
    out.installErrors.some((e) => e !== 'in-incognito') && 'installability',
    out.manifestErrors.length && 'manifest errors',
    out.icons.length !== 4 && 'icons',
    !out.probeOffline.startsWith('200') && 'offline cache fallback',
    !(out.offlineTitle === 'ДВИЖ — Добрянка' && out.offlineJoin) && 'app opens offline',
    !out.offlineWithQuery && 'app opens offline from a link with a query string',
    !(out.oneVersionPerFile.rules.length === 1 && out.oneVersionPerFile.rules[0] === '?v=old-b') && 'one cached version per file',
    out.oneVersionPerFile.apiStatus !== 200 && 'fixture api/probe.json must exist in the served root for this run',
    out.oneVersionPerFile.api !== 0 && 'api is never cached',
  ].filter(Boolean);
  if (fails.length) throw new Error(`${fails.join('; ')} :: ${JSON.stringify(out)}`);
  return out;
}
