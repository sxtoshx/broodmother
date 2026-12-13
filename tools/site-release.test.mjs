import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../js/site-release.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function open({ live = '2026121302', status = 200, active = false, editing = false,
  hidden = false, url = 'https://example.test/?ref=test#games' } = {}) {
  const events = {};
  const requests = [];
  const reloads = [];
  let retry;
  let now = 0;
  let poll;
  const document = {
    hidden,
    activeElement: { matches: () => editing },
    querySelector: selector => selector === 'dialog[open]' ? active : { content: '2026121301' },
    addEventListener: (name, fn) => { events[name] = fn; }
  };
  runInNewContext(script, {
    document, URL, Date: { now: () => now },
    location: { href: url, replace: target => reloads.push(target) },
    addEventListener: (name, fn) => { events[name] = fn; },
    setInterval: fn => { poll = fn; },
    setTimeout: fn => { retry = fn; return 1; },
    clearTimeout: () => { retry = undefined; },
    fetch: async (target, options) => {
      requests.push([target, options.cache]);
      if (status === 0) throw new Error('offline');
      return { ok: status === 200, text: async () => '<head><meta name="bm-release" content="' + live + '"></head>' };
    }
  });
  return { document, requests, reloads, events, close: () => { active = false; editing = false; retry?.(); },
    tick: () => { now += 60000; poll(); } };
}

test('main page registers the release checker and numeric release stamp', () => {
  assert.match(index, /<meta name="bm-release" content="\d{10}">/);
  assert.match(index, /src="js\/site-release\.js\?v=1"/);
});

test('stale tab reloads with a new cache key and keeps params and section', async () => {
  const x = open();
  await flush();
  assert.deepEqual(x.requests, [['./index.html', 'no-cache']]);
  assert.deepEqual(x.reloads, ['https://example.test/?ref=test&bm-release=2026121302#games']);
});

test('new deploy waits until an open game or active input is closed', async () => {
  for (const options of [{ active: true }, { editing: true }]) {
    const x = open(options);
    await flush();
    assert.equal(x.reloads.length, 0);
    x.close();
    assert.equal(x.reloads.length, 1);
  }
});

test('hidden tabs check when shown and visible tabs check again later', async () => {
  const x = open({ hidden: true, live: '2026121301' });
  assert.equal(x.requests.length, 0);
  x.document.hidden = false;
  x.events.visibilitychange();
  x.events.focus();
  await flush();
  assert.equal(x.requests.length, 1);
  x.tick();
  await flush();
  assert.equal(x.requests.length, 2);
});

test('same, older, malformed, failed and already attempted releases do not reload', async () => {
  for (const options of [{ live: '2026121301' }, { live: '2026121230' }, { live: 'bad' },
    { status: 404 }, { status: 0 }, { url: 'https://example.test/?bm-release=2026121302#games' }]) {
    const x = open(options);
    await flush();
    assert.equal(x.reloads.length, 0);
  }
});
