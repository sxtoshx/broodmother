import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { createApp, sniffImage, tidy } from './server.mjs';

const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(40).fill(7)]).toString('base64')}`;
const PNG = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(40, 1)]).toString('base64')}`;
const FAKE = `data:image/jpeg;base64,${Buffer.from('<svg onload=alert(1)>'.repeat(3)).toString('base64')}`;
const ESTIMATE = { items: [{ name: 'Борщ', grams: 300, kcal: 180 }], kcal_min: 150, kcal_max: 220, protein: 8, fat: 9, carbs: 15, confidence: 'средняя' };

const reply = (body, { status = 200, stop = 'end_turn' } = {}) => async () => ({
  ok: status < 400,
  status,
  json: async () => ({ stop_reason: stop, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(body) }], usage: { cost: 0.009 } }),
});

const serve = async (t, options) => {
  const app = createApp({ key: 'test-key', logger: () => {}, ...options });
  const server = createServer(app.handle);
  await new Promise((done) => server.listen(0, done));
  t.after(() => new Promise((done) => server.close(done)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (body, headers = {}) => fetch(`${url}/api/food/estimate`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { url, post, port: server.address().port };
};

test('only real JPEG, PNG or WebP bytes pass, whatever the data URL claims', () => {
  assert.equal(sniffImage(JPEG).media, 'image/jpeg');
  assert.equal(sniffImage(PNG.replace('image/png', 'image/jpeg')).media, 'image/png');
  assert.equal(sniffImage(FAKE), null);
  assert.equal(sniffImage('data:text/html;base64,PGI+'), null);
  assert.equal(sniffImage(42), null);
});

test('model output is clamped to sane, rounded numbers and a known confidence', () => {
  const clean = tidy({ items: [{ name: ' '.repeat(3), grams: -5, kcal: 9e9 }, ...Array(20).fill({ name: 'x', grams: 1.6, kcal: 2.4 })], kcal_min: 900, kcal_max: 300, protein: 'много', confidence: 'абсолютная' });
  assert.equal(clean.items.length, 12);
  assert.deepEqual(clean.items[0], { name: 'что-то', grams: 0, kcal: 6000 });
  assert.deepEqual(clean.items[1], { name: 'x', grams: 2, kcal: 2 });
  assert.deepEqual([clean.kcal_min, clean.kcal_max, clean.protein, clean.confidence], [300, 900, 0, 'низкая']);
});

test('a photo goes to the gateway as a sniffed image with the schema, and the estimate comes back', async (t) => {
  const calls = [];
  const app = await serve(t, { fetcher: async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return reply(ESTIMATE)(); } });
  const res = await app.post({ image: PNG.replace('image/png', 'image/jpeg') });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await res.json(), { ...ESTIMATE, left: 9 });
  const [{ url, init, body }] = calls;
  assert.equal(url, 'https://opencode.ai/inference/anthropic/v1/messages');
  assert.equal(init.headers.authorization, 'Bearer test-key');
  assert.equal(body.model, 'claude-opus-5-5');
  assert.equal(body.output_config.effort, 'low');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.equal(body.messages[0].content[0].source.media_type, 'image/png');
});

test('bad input is refused before any paid call', async (t) => {
  let paid = 0;
  const app = await serve(t, { fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  assert.equal((await app.post({ image: FAKE })).status, 400);
  assert.equal((await app.post('{not json')).status, 400);
  assert.equal((await app.post({ image: `data:image/jpeg;base64,${'A'.repeat(3_100_000)}` })).status, 413);
  assert.equal((await fetch(`${app.url}/api/food/estimate`)).status, 404);
  assert.equal((await fetch(`${app.url}/api/food/estimate`, { method: 'OPTIONS' })).status, 204);
  assert.equal(paid, 0);
});

test('each address gets its daily photos, the whole site gets its cap, and a new day resets both', async (t) => {
  let clock = Date.parse('2026-12-09T10:00:00+05:00');
  const app = await serve(t, { fetcher: reply(ESTIMATE), addressLimit: 2, dailyLimit: 3, now: () => clock });
  const from = (ip) => app.post({ image: JPEG }, { 'x-forwarded-for': ip });
  assert.deepEqual([(await from('1.1.1.1')).status, (await from('1.1.1.1')).status, (await from('1.1.1.1')).status], [200, 200, 429]);
  assert.match((await (await from('1.1.1.1')).json()).error, /не больше 2 фото/);
  assert.equal((await from('2.2.2.2')).status, 200);
  assert.equal((await from('3.3.3.3')).status, 429);
  clock = Date.parse('2026-12-10T00:30:00+05:00');
  assert.equal((await from('1.1.1.1')).status, 200);
});

test('a gateway error gives the photo back, a refusal still counts because it was paid for', async (t) => {
  let mode = 'down';
  const app = await serve(t, { addressLimit: 2, fetcher: async () => (mode === 'down' ? reply({}, { status: 529 })() : mode === 'refuse' ? reply({}, { stop: 'refusal' })() : reply(ESTIMATE)()) });
  assert.equal((await app.post({ image: JPEG })).status, 502);
  mode = 'refuse';
  assert.equal((await app.post({ image: JPEG })).status, 422);
  mode = 'up';
  const ok = await app.post({ image: JPEG });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).left, 0);
});

test('a refund restores the site-wide count too', async (t) => {
  let down = true;
  const app = await serve(t, { dailyLimit: 1, fetcher: async () => (down ? reply({}, { status: 500 })() : reply(ESTIMATE)()) });
  assert.equal((await app.post({ image: JPEG }, { 'x-forwarded-for': '1.1.1.1' })).status, 502);
  down = false;
  assert.equal((await app.post({ image: JPEG }, { 'x-forwarded-for': '2.2.2.2' })).status, 200);
});

test('the address Caddy appended decides, not what the client put in front of it', async (t) => {
  const app = await serve(t, { addressLimit: 1, fetcher: reply(ESTIMATE) });
  assert.equal((await app.post({ image: JPEG }, { 'x-forwarded-for': '9.9.9.9, 1.1.1.1' })).status, 200);
  assert.equal((await app.post({ image: JPEG }, { 'x-forwarded-for': '8.8.8.8, 1.1.1.1' })).status, 429);
});

test('only four photos are judged at once, and a finished one frees its slot', async (t) => {
  let release;
  const gate = new Promise((done) => { release = done; });
  const app = await serve(t, { fetcher: async () => { await gate; return reply(ESTIMATE)(); } });
  const first = Array.from({ length: 4 }, (_, i) => app.post({ image: JPEG }, { 'x-forwarded-for': `10.0.0.${i}` }));
  await new Promise((done) => setTimeout(done, 50));
  const fifth = await app.post({ image: JPEG }, { 'x-forwarded-for': '10.0.0.9' });
  assert.equal(fifth.status, 429);
  assert.match((await fifth.json()).error, /жуёт/);
  release();
  assert.deepEqual((await Promise.all(first)).map((r) => r.status), [200, 200, 200, 200]);
  assert.equal((await app.post({ image: JPEG }, { 'x-forwarded-for': '10.0.0.9' })).status, 200);
});

test('a malformed request line gets a 400 and the server keeps serving', async (t) => {
  const app = await serve(t, { fetcher: reply(ESTIMATE) });
  const raw = await new Promise((done) => {
    const socket = connect(app.port, '127.0.0.1', () => socket.write('GET //[ HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
    let text = '';
    socket.on('data', (d) => { text += d; });
    socket.on('end', () => done(text));
    socket.on('error', () => done(text));
  });
  assert.match(raw, /^HTTP\/1\.1 400/);
  assert.equal((await app.post({ image: JPEG })).status, 200);
});

test('without a key the service says it is not connected', async (t) => {
  const app = await serve(t, { key: '' });
  assert.equal((await app.post({ image: JPEG })).status, 503);
});
