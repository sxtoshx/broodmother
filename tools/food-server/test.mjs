import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { createDecipheriv, createECDH, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SYSTEM, SCHEMA, createApp, festive, monthEnd, monthStart, readJpeg, scale, sniffImage, tidy, weekStart } from './server.mjs';
import { challengeOf, signHandoff } from '../bot-login.mjs';

const segment = (marker, payload) => Buffer.concat([Buffer.from([0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255]), Buffer.from(payload)]);
const latin = (text) => Buffer.from(text, 'latin1');
const shot = (seed = 7, { side = 1024, meta = true } = {}) => Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, latin('JFIF\0\x01\x01\0\0\x48\0\x48\0\0')),
  ...(meta ? [segment(0xe1, latin('Exif\0\0MM\0*GPS 58.47N 56.41E iPhone')), segment(0xed, latin('Photoshop 3.0\x008BIM')), segment(0xfe, latin('shot in Dobryanka'))] : []),
  segment(0xe2, latin('ICC_PROFILE\0\x01\x01sRGB')),
  segment(0xc0, [8, side >> 8, side & 255, 3, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]),
  segment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]),
  Buffer.alloc(40, seed),
  Buffer.from([0xff, 0xd9]),
  ...(meta ? [latin('GPS trailer')] : []),
]);
const dataUrl = (bytes) => `data:image/jpeg;base64,${bytes.toString('base64')}`;
const jpeg = (seed = 7, options) => dataUrl(shot(seed, options));
const PNG = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(40, 1)]).toString('base64')}`;
const FAKE = `data:image/jpeg;base64,${Buffer.from('<svg onload=alert(1)>'.repeat(3)).toString('base64')}`;
const AVATAR = /^\/api\/food\/avatar\/\d+\?exp=\d+&sig=[\w-]{43}$/;
const plain = (rows) => rows.map(({ name, kcal, photos, me }) => ({ name, kcal, photos, me }));
const ESTIMATE = { items: [{ name: 'Борщ', grams: 300, kcal: 180 }], kcal_min: 150, kcal_max: 250, protein: 8, fat: 9, carbs: 15, confidence: 'средняя' };
const CHICKEN = { items: [{ name: 'Курица жареная', grams: 130, kcal: 250 }], kcal_min: 400, kcal_max: 600, protein: 40, fat: 10, carbs: 0, confidence: 'высокая' };
const NOT_FOOD = { items: [], kcal_min: 0, kcal_max: 0, protein: 0, fat: 0, carbs: 0, confidence: 'низкая' };
const MONDAY = Date.parse('2026-12-07T10:00:00+05:00');

const reply = (body, { status = 200, stop = 'end_turn' } = {}) => async () => ({
  ok: status < 400,
  status,
  json: async () => ({ stop_reason: stop, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(body) }], usage: { cost: 0.009 } }),
});

const PEOPLE = { 'token-ann': { id: 101, name: 'Аня', picture: 'https://cdn4.telesco.pe/file/ann.jpg' }, 'token-bob': { id: 202, name: 'Боб', picture: 'javascript:alert(1)' }, 'token-eve': { id: 303, name: 'Ева' } };

const serve = async (t, options = {}) => {
  const dir = options.dir || mkdtempSync(join(tmpdir(), 'food-'));
  const members = options.members || new Set([101, 202]);
  const clock = options.clock || { now: MONDAY };
  const app = createApp({
    key: 'test-key',
    botToken: '9137358066:test-secret',
    channelId: '-1001116526117',
    file: join(dir, 'food.db'),
    photos: join(dir, 'photos'),
    verify: async (token) => (token === 'down' ? Promise.reject(new Error('jwks')) : PEOPLE[token] || null),
    telegram: async (method, body) => ({ ok: true, result: { status: members.has(body.user_id) ? 'member' : 'left' } }),
    fetcher: reply(ESTIMATE),
    now: () => clock.now,
    logger: () => {},
    ...options,
  });
  const server = createServer((req, res) => { res.shouldKeepAlive = false; app.handle(req, res); });
  await new Promise((done) => server.listen(0, done));
  t.after(() => new Promise((done) => { server.close(done); app.close(); }));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = (path, { body, session, method = body === undefined ? 'GET' : 'POST' } = {}) => fetch(`${url}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(session ? { authorization: `Session ${session}` } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const login = async (token) => (await (await call('/api/food/login', { body: { id_token: token } })).json()).session;
  const upload = (session, image = jpeg()) => call('/api/food/estimate', { body: { image }, session });
  const publish = (session, id) => call('/api/food/publish', { body: { id }, session });
  const post = async (session, image = jpeg()) => {
    const { id } = await (await upload(session, image)).json();
    assert.equal((await publish(session, id)).status, 200);
    return id;
  };
  const fix = (session, id, note = 'это курица, а не свинина') => call('/api/food/fix', { body: { id, note }, session });
  const like = (session, id, liked = true) => call('/api/food/like', { body: { id, liked }, session });
  const react = (session, id, kind) => call('/api/food/like', { body: { id, kind }, session });
  const feed = async (session) => (await (await call('/api/food/feed', { session })).json()).meals;
  return { url, call, login, upload, publish, post, fix, like, react, feed, dir, clock, notify: app.notify, prune: app.prune, port: server.address().port };
};

test('only real JPEG bytes pass, whatever the data URL claims', () => {
  assert.equal(sniffImage(jpeg()).media, 'image/jpeg');
  assert.equal(sniffImage(PNG.replace('image/png', 'image/jpeg')), null);
  assert.equal(sniffImage(PNG), null);
  assert.equal(sniffImage(FAKE), null);
  assert.equal(sniffImage('data:text/html;base64,PGI+'), null);
  assert.equal(sniffImage(42), null);
});

test('model output is clamped to sane, rounded numbers and a known confidence', () => {
  const clean = tidy({ items: [{ name: '   ', grams: -5, kcal: 9e9 }, ...Array(20).fill({ name: 'x', grams: 1.6, kcal: 2.4 })], kcal_min: 900, kcal_max: 300, protein: 'много', confidence: 'абсолютная' });
  assert.equal(clean.items.length, 12);
  assert.deepEqual(clean.items[0], { name: 'что-то', grams: 0, kcal: 6000 });
  assert.deepEqual(clean.items[1], { name: 'x', grams: 2, kcal: 2 });
  assert.deepEqual([clean.kcal_min, clean.kcal_max, clean.protein, clean.confidence], [300, 900, 0, 'низкая']);
});

test('the week starts on Monday at midnight in Perm', () => {
  assert.equal(weekStart(Date.parse('2026-12-13T23:59:00+05:00')), Date.parse('2026-12-07T00:00:00+05:00'));
  assert.equal(weekStart(Date.parse('2026-12-14T00:00:00+05:00')), Date.parse('2026-12-14T00:00:00+05:00'));
});

test('login hands out a session and says whether the person is subscribed', async (t) => {
  const app = await serve(t);
  const res = await app.call('/api/food/login', { body: { id_token: 'token-ann' } });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual([body.id, body.name, AVATAR.test(body.avatar), body.eligible, body.left], [101, 'Аня', true, 'ok', 10]);
  const me = await (await app.call('/api/food/me', { session: body.session })).json();
  assert.deepEqual([me.id, me.name, AVATAR.test(me.avatar)], [101, 'Аня', true]);
  assert.match(body.session, /^101\.\d+\.[\w-]{43}$/);
  assert.equal((await (await app.call('/api/food/login', { body: { id_token: 'token-eve' } })).json()).eligible, 'not_subscribed');
  assert.equal((await app.call('/api/food/login', { body: { id_token: 'forged' } })).status, 401);
  assert.equal((await app.call('/api/food/login', { body: { id_token: 'down' } })).status, 503);
  assert.equal((await (await app.call('/api/food/config')).json()).client_id, '9137358066');
});

test('nothing is visible or uploadable without a session, and non-subscribers are turned away', async (t) => {
  let paid = 0;
  const app = await serve(t, { fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  for (const path of ['/api/food/feed', '/api/food/top', '/api/food/me']) assert.equal((await app.call(path)).status, 401);
  assert.equal((await app.upload(null)).status, 401);
  assert.equal((await app.upload(`101.9999999999999.${'x'.repeat(43)}`)).status, 401);
  const eve = await app.login('token-eve');
  assert.equal((await app.upload(eve)).status, 403);
  assert.equal((await app.call('/api/food/feed', { session: eve })).status, 403);
  assert.equal((await app.call('/api/food/top', { session: eve })).status, 403);
  assert.equal(paid, 0);
});

test('an estimated photo is stored, shown in the feed through a signed link, and counted in the week', async (t) => {
  const calls = [];
  const app = await serve(t, { fetcher: async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  const res = await app.upload(ann, jpeg());
  const { post, ...result } = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual({ ...result, id: undefined }, { ...ESTIMATE, joke: '', id: undefined, published: true, left: 9 });
  assert.deepEqual([post.id, post.mine, post.author, post.kcal_min], [result.id, true, 101, 150]);
  assert.equal(calls[0].url, 'https://opencode.ai/inference/anthropic/v1/messages');
  assert.equal(calls[0].init.headers.authorization, 'Bearer test-key');
  assert.equal(calls[0].body.model, 'claude-opus-5-5');
  assert.equal(calls[0].body.output_config.format.type, 'json_schema');
  assert.equal(calls[0].body.messages[0].content[0].source.media_type, 'image/jpeg');

  const bob = await app.login('token-bob');
  assert.equal((await app.publish(bob, result.id)).status, 404);
  assert.equal((await app.publish(ann, result.id)).status, 200);
  const { meals } = await (await app.call('/api/food/feed', { session: bob })).json();
  assert.equal(meals.length, 1);
  assert.deepEqual({ name: meals[0].name, author: meals[0].author, items: meals[0].items, kcal: [meals[0].kcal_min, meals[0].kcal_max], mine: meals[0].mine, detail: meals[0].detail }, { name: 'Аня', author: 101, items: ['Борщ'], kcal: [150, 250], mine: false, detail: undefined });
  const picture = await fetch(`${app.url}${meals[0].photo}`);
  assert.equal(picture.status, 200);
  assert.equal(picture.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), shot(7, { meta: false }));
  const exp = Number(new URL(meals[0].photo, app.url).searchParams.get('exp'));
  assert.equal((await fetch(`${app.url}${meals[0].photo.replace(`exp=${exp}`, `exp=${exp + 1}`)}`)).status, 404);
  assert.equal((await fetch(`${app.url}${meals[0].photo.replace(`/photo/${meals[0].id}?`, `/photo/${meals[0].id + 1}?`)}`)).status, 404);
  app.clock.now = exp;
  assert.equal((await fetch(`${app.url}${meals[0].photo}`)).status, 404);

  const top = await (await app.call('/api/food/top', { session: bob })).json();
  assert.deepEqual(plain(top.week), [{ name: 'Аня', kcal: 200, photos: 1, me: false }]);
  assert.deepEqual(top.all, top.week);
});

test('sessions expire after 30 days and an unsubscribed member loses access once the cache runs out', async (t) => {
  const members = new Set([101]);
  const app = await serve(t, { members });
  const ann = await app.login('token-ann');
  assert.equal((await app.call('/api/food/top', { session: ann })).status, 200);
  members.delete(101);
  app.clock.now += 11 * 60_000;
  assert.equal((await app.call('/api/food/top', { session: ann })).status, 403);
  members.add(101);
  assert.equal((await app.call('/api/food/top', { session: ann })).status, 200);
  app.clock.now += 31 * 24 * 3600_000;
  assert.equal((await app.call('/api/food/top', { session: ann })).status, 401);
});

test('a non-subscriber who joins the channel is let in on the very next check', async (t) => {
  const members = new Set();
  const app = await serve(t, { members });
  const ann = await app.login('token-ann');
  assert.equal((await (await app.call('/api/food/me', { session: ann })).json()).eligible, 'not_subscribed');
  members.add(101);
  assert.equal((await (await app.call('/api/food/me', { session: ann })).json()).eligible, 'ok');
});

test('a timed-out model call still counts, because it may have been paid for', async (t) => {
  const app = await serve(t, { userLimit: 1, fetcher: async () => { throw Object.assign(new Error('slow'), { name: 'TimeoutError' }); } });
  const ann = await app.login('token-ann');
  assert.equal((await app.upload(ann, jpeg(1))).status, 502);
  assert.equal((await app.upload(ann, jpeg(2))).status, 429);
});

test('one photo sent twice at once gets into the feed only once', async (t) => {
  const app = await serve(t, { fetcher: async () => { await new Promise((done) => setTimeout(done, 30)); return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  const statuses = (await Promise.all([app.upload(ann, jpeg(9)), app.upload(ann, jpeg(9))])).map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 409]);
  assert.equal((await app.feed(ann)).length, 1);
});

test('undoing a fresh post deletes it with its file, and the estimate still counts', async (t) => {
  const app = await serve(t, { userLimit: 3 });
  const ann = await app.login('token-ann');
  const { id } = await (await app.upload(ann, jpeg(1))).json();
  assert.ok(existsSync(join(app.dir, 'photos', `${id}.jpg`)));
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: ann })).status, 200);
  assert.equal(existsSync(join(app.dir, 'photos', `${id}.jpg`)), false);
  assert.equal((await app.feed(ann)).length, 0);
  assert.equal((await (await app.call('/api/food/me', { session: ann })).json()).left, 2);
});

test('not food is answered but not stored, and the same photo cannot be posted twice', async (t) => {
  let answer = NOT_FOOD;
  const app = await serve(t, { fetcher: async () => reply(answer)() });
  const ann = await app.login('token-ann');
  const empty = await (await app.upload(ann, jpeg(1))).json();
  assert.deepEqual([empty.items, empty.id, empty.left], [[], null, 9]);
  assert.equal((await (await app.call('/api/food/feed', { session: ann })).json()).meals.length, 0);
  answer = ESTIMATE;
  await app.post(ann, jpeg(2));
  const again = await app.upload(ann, jpeg(2));
  assert.equal(again.status, 409);
  assert.match((await again.json()).error, /уже было/);
});

test('daily limits come from the database, so a restart does not reset them', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'food-'));
  const clock = { now: MONDAY };
  const first = await serve(t, { dir, clock, userLimit: 2, dailyLimit: 3 });
  const ann = await first.login('token-ann');
  assert.deepEqual([(await first.upload(ann, jpeg(1))).status, (await first.upload(ann, jpeg(2))).status], [200, 200]);
  const second = await serve(t, { dir, clock, userLimit: 2, dailyLimit: 3 });
  const blocked = await second.upload(ann, jpeg(3));
  assert.equal(blocked.status, 429);
  assert.match((await blocked.json()).error, /Завтра снова 2\./);
  const bob = await second.login('token-bob');
  assert.equal((await second.upload(bob, jpeg(4))).status, 200);
  assert.equal((await second.upload(bob, jpeg(5))).status, 429);
  clock.now += 24 * 3600_000;
  assert.equal((await second.upload(ann, jpeg(6))).status, 200);
});

test('a gateway error gives the photo back, a refusal still counts because it was paid for', async (t) => {
  let mode = 'down';
  const app = await serve(t, { userLimit: 2, fetcher: async () => (mode === 'down' ? reply({}, { status: 529 })() : mode === 'refuse' ? reply({}, { stop: 'refusal' })() : reply(ESTIMATE)()) });
  const ann = await app.login('token-ann');
  assert.equal((await app.upload(ann, jpeg(1))).status, 502);
  mode = 'refuse';
  assert.equal((await app.upload(ann, jpeg(2))).status, 422);
  mode = 'up';
  const ok = await app.upload(ann, jpeg(3));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).left, 0);
});

test('the week resets on Monday while the all-time table keeps counting', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.post(ann, jpeg(1));
  await app.post(ann, jpeg(2));
  app.clock.now = Date.parse('2026-12-14T09:00:00+05:00');
  await app.post(bob, jpeg(3));
  const top = await (await app.call('/api/food/top', { session: ann })).json();
  assert.deepEqual(plain(top.week), [{ name: 'Боб', kcal: 200, photos: 1, me: false }]);
  assert.deepEqual(plain(top.all), [{ name: 'Аня', kcal: 400, photos: 2, me: true }, { name: 'Боб', kcal: 200, photos: 1, me: false }]);
});

test('only the owner can delete a photo, and it leaves the feed, the tables and the disk', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: bob })).status, 404);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: ann })).status, 200);
  assert.equal((await (await app.call('/api/food/feed', { session: bob })).json()).meals.length, 0);
  assert.deepEqual(plain((await (await app.call('/api/food/top', { session: bob })).json()).all), []);
  assert.deepEqual(readdirSync(join(app.dir, 'photos')), []);
});

test('photos older than 30 days are deleted but their calories stay in the all-time table', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  assert.ok(existsSync(join(app.dir, 'photos', `${id}.jpg`)));
  app.clock.now += 31 * 24 * 3600_000;
  const later = await serve(t, { dir: app.dir, clock: app.clock });
  const session = await later.login('token-ann');
  assert.equal(existsSync(join(app.dir, 'photos', `${id}.jpg`)), false);
  assert.equal((await (await later.call('/api/food/feed', { session })).json()).meals.length, 0);
  assert.deepEqual(plain((await (await later.call('/api/food/top', { session })).json()).all), [{ name: 'Аня', kcal: 200, photos: 1, me: true }]);
});

test('bad input is refused before any paid call', async (t) => {
  let paid = 0;
  const app = await serve(t, { fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  assert.equal((await app.upload(ann, FAKE)).status, 400);
  assert.equal((await app.call('/api/food/estimate', { body: '{not json', session: ann })).status, 400);
  assert.equal((await app.upload(ann, `data:image/jpeg;base64,${'A'.repeat(6_100_000)}`)).status, 413);
  assert.equal((await app.call('/api/food/estimate')).status, 404);
  assert.equal((await app.call('/api/food/estimate', { method: 'OPTIONS' })).status, 204);
  assert.equal(paid, 0);
});

test('people on the short list get three estimates a day, fixes included, everyone else keeps ten', async (t) => {
  const app = await serve(t, { limitedUsers: [202] });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  assert.equal((await (await app.call('/api/food/me', { session: bob })).json()).left, 3);
  assert.equal((await (await app.call('/api/food/me', { session: ann })).json()).left, 10);
  const first = await app.post(bob, jpeg(1));
  assert.equal((await app.fix(bob, first)).status, 200);
  const third = await (await app.upload(bob, jpeg(2))).json();
  assert.equal(third.left, 0);
  const fourth = await app.upload(bob, jpeg(3));
  assert.equal(fourth.status, 429);
  assert.match((await fourth.json()).error, /Завтра снова 3\./);
  assert.equal((await app.upload(ann, jpeg(4))).status, 200);
  app.clock.now += 24 * 3600_000;
  assert.equal((await (await app.call('/api/food/me', { session: bob })).json()).left, 3);
});

test('only four photos are judged at once, and a finished one frees its slot', async (t) => {
  let release;
  const gate = new Promise((done) => { release = done; });
  const app = await serve(t, { members: new Set([101, 202, 303]), fetcher: async () => { await gate; return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const first = [app.upload(ann, jpeg(1)), app.upload(ann, jpeg(2)), app.upload(bob, jpeg(3)), app.upload(bob, jpeg(4))];
  await new Promise((done) => setTimeout(done, 50));
  const fifth = await app.upload(eve, jpeg(5));
  assert.equal(fifth.status, 429);
  assert.match((await fifth.json()).error, /жуёт/);
  release();
  assert.deepEqual((await Promise.all(first)).map((r) => r.status), [200, 200, 200, 200]);
  assert.equal((await app.upload(eve, jpeg(5))).status, 200);
});

test('a malformed request line gets a 400 and the server keeps serving', async (t) => {
  const app = await serve(t);
  const raw = await new Promise((done) => {
    const socket = connect(app.port, '127.0.0.1', () => socket.write('GET //[ HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
    let text = '';
    socket.on('data', (d) => { text += d; });
    socket.on('end', () => done(text));
    socket.on('error', () => done(text));
  });
  assert.match(raw, /^HTTP\/1\.1 400/);
  assert.equal((await app.call('/api/food/config')).status, 200);
});

test('without a model key the upload says it is not connected', async (t) => {
  const app = await serve(t, { key: '' });
  assert.equal((await app.upload(await app.login('token-ann'))).status, 503);
});

test('a fix recounts the stored photo with the note and the previous items, and the feed and the tables follow', async (t) => {
  const sent = [];
  let answer = ESTIMATE;
  const app = await serve(t, { fetcher: async (url, init) => { sent.push(JSON.parse(init.body)); return reply(answer)(); } });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann, jpeg(6));
  answer = CHICKEN;
  const res = await app.fix(ann, id);
  assert.equal(res.status, 200);
  const { post, ...body } = await res.json();
  assert.deepEqual(body, { ...CHICKEN, joke: '', id, published: true, left: 8 });
  assert.deepEqual([post.id, post.kcal_min, post.detail.base], [id, 400, CHICKEN.items]);
  const [picture, prompt] = sent[1].messages[0].content;
  assert.deepEqual([picture.source.media_type, picture.source.data], ['image/jpeg', shot(6, { meta: false }).toString('base64')]);
  assert.match(prompt.text, /Борщ, 300 г, 180 ккал/);
  assert.match(prompt.text, /«это курица, а не свинина»/);
  const { meals } = await (await app.call('/api/food/feed', { session: bob })).json();
  assert.deepEqual([meals[0].id, meals[0].items, meals[0].kcal_min, meals[0].kcal_max], [id, ['Курица жареная'], 400, 600]);
  assert.deepEqual(plain((await (await app.call('/api/food/top', { session: bob })).json()).week), [{ name: 'Аня', kcal: 500, photos: 1, me: false }]);
});

test('a fix counts toward the daily limit, a gateway error gives it back, and at the limit nothing is paid for', async (t) => {
  let mode = 'up', paid = 0;
  const app = await serve(t, { userLimit: 3, fetcher: async () => { paid += 1; return mode === 'down' ? reply({}, { status: 529 })() : reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  mode = 'down';
  assert.equal((await app.fix(ann, id)).status, 502);
  mode = 'up';
  assert.equal((await (await app.fix(ann, id)).json()).left, 1);
  assert.equal((await (await app.fix(ann, id)).json()).left, 0);
  paid = 0;
  const blocked = await app.fix(ann, id);
  assert.equal(blocked.status, 429);
  assert.match((await blocked.json()).error, /Оценки на сегодня кончились/);
  assert.equal(paid, 0);
});

test('no paid call to fix someone else\'s photo, a retired photo, an empty note or without a subscription', async (t) => {
  let paid = 0;
  const app = await serve(t, { members: new Set([101, 202]), fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  paid = 0;
  assert.equal((await app.fix(bob, id)).status, 404);
  assert.equal((await app.fix(ann, id, '   ')).status, 400);
  assert.equal((await app.fix(ann, id + 1)).status, 404);
  assert.equal((await app.fix(eve, id)).status, 403);
  assert.equal((await app.fix(null, id)).status, 401);
  app.clock.now += 31 * 24 * 3600_000;
  const later = await serve(t, { dir: app.dir, clock: app.clock, fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  assert.equal((await later.fix(await later.login('token-ann'), id)).status, 404);
  assert.equal(paid, 0);
});

test('a fix that finds no food leaves the meal as it was', async (t) => {
  let answer = ESTIMATE;
  const app = await serve(t, { fetcher: async () => reply(answer)() });
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  answer = NOT_FOOD;
  assert.equal((await app.fix(ann, id)).status, 422);
  const { meals } = await (await app.call('/api/food/feed', { session: ann })).json();
  assert.deepEqual([meals[0].items, meals[0].kcal_min, meals[0].kcal_max], [['Борщ'], 150, 250]);
  assert.deepEqual(plain((await (await app.call('/api/food/top', { session: ann })).json()).week), [{ name: 'Аня', kcal: 200, photos: 1, me: true }]);
});

const social = ({ id, likes, liked, likers }) => ({ id, likes, liked, likers });

test('a like is counted once, can be taken back, and is shown with the last names', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  assert.deepEqual(social(await (await app.like(bob, id)).json()), { id, likes: 1, liked: true, likers: ['Боб'] });
  assert.deepEqual(social(await (await app.like(bob, id)).json()), { id, likes: 1, liked: true, likers: ['Боб'] });
  app.clock.now += 60_000;
  assert.equal((await app.like(eve, id)).status, 200);
  assert.deepEqual(social((await app.feed(ann))[0]), { id, likes: 2, liked: false, likers: ['Ева', 'Боб'] });
  assert.deepEqual(social(await (await app.like(bob, id, false)).json()), { id, likes: 1, liked: false, likers: ['Ева'] });
  assert.deepEqual(social(await (await app.like(bob, id, false)).json()), { id, likes: 1, liked: false, likers: ['Ева'] });
  assert.deepEqual(social((await app.feed(eve))[0]), { id, likes: 1, liked: true, likers: ['Ева'] });
});

test('nobody likes their own plate, a missing post or without a subscription', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  assert.equal((await app.like(ann, id)).status, 409);
  assert.equal((await app.like(bob, id + 100)).status, 404);
  assert.equal((await app.like(eve, id)).status, 403);
  assert.equal((await app.like(null, id)).status, 401);
  assert.deepEqual(social((await app.feed(bob))[0]), { id, likes: 0, liked: false, likers: [] });
});

const reacted = ({ id, likes, liked, reaction, kinds, likers }) => ({ id, likes, liked, reaction, kinds, likers });

test('a reaction is one vote per person, and switching it changes only the kind', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  assert.deepEqual(reacted(await (await app.react(bob, id, 'heart')).json()), { id, likes: 1, liked: true, reaction: 'heart', kinds: { heart: 1 }, likers: ['Боб'] });
  app.clock.now += 60_000;
  await app.react(eve, id, 'lol');
  app.clock.now += 60_000;
  assert.deepEqual(reacted(await (await app.react(bob, id, 'puke')).json()), { id, likes: 2, liked: true, reaction: 'puke', kinds: { lol: 1, puke: 1 }, likers: ['Ева', 'Боб'] });
  assert.deepEqual(reacted((await app.feed(ann))[0]), { id, likes: 2, liked: false, reaction: null, kinds: { lol: 1, puke: 1 }, likers: ['Ева', 'Боб'] });
  assert.deepEqual(reacted(await (await app.react(bob, id, null)).json()), { id, likes: 1, liked: false, reaction: null, kinds: { lol: 1 }, likers: ['Ева'] });
});

test('switching a reaction after the day ended keeps the vote that won it', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(2));
  await app.react(await at('2026-12-08T12:00:00', 'token-eve'), a, 'heart');
  await app.react(await at('2026-12-08T12:05:00', 'token-bob'), a, 'fire');
  await app.react(await at('2026-12-08T12:10:00', 'token-ann'), b, 'heart');
  await app.react(await at('2026-12-09T10:00:00', 'token-bob'), a, 'lol');
  const story = await stories(app, await at('2026-12-09T12:00:00', 'token-eve'));
  assert.deepEqual([winner(story.day), story.day.meal.likes, story.day.meal.kinds], [a, 2, { heart: 1, lol: 1 }]);
});

test('the old liked flag is a heart, keeps another reaction, and false takes any reaction back', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  assert.equal((await (await app.like(eve, id)).json()).reaction, 'heart');
  await app.react(bob, id, 'fire');
  assert.equal((await (await app.like(bob, id)).json()).reaction, 'fire');
  assert.deepEqual(reacted(await (await app.like(bob, id, false)).json()), { id, likes: 1, liked: false, reaction: null, kinds: { heart: 1 }, likers: ['Ева'] });
});

test('an unknown reaction is refused and the own plate stays off limits', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  assert.equal((await app.react(bob, id, 'poop')).status, 400);
  assert.equal((await app.react(bob, id, 7)).status, 400);
  assert.equal((await app.react(ann, id, 'heart')).status, 409);
  assert.deepEqual(reacted((await app.feed(bob))[0]), { id, likes: 0, liked: false, reaction: null, kinds: {}, likers: [] });
});

test('a deleted post takes its likes with it', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  await app.like(bob, id);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: ann })).status, 200);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM likes').get().n, 0);
  db.close();
});

const say = (app, session, meal, text, replyTo = null) => app.call('/api/food/comment', { body: { meal, text, reply_to: replyTo }, session });
const thread = async (app, session, meal) => (await (await app.call(`/api/food/comments?meal=${meal}`, { session })).json()).comments;
const seen = (list) => list.map(({ author, name, text, reply_to_name, mine, removable }) => ({ author, name, text, reply_to_name, mine, removable }));

test('comments come back oldest first with the reply target and who may delete them', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  assert.equal((await say(app, bob, id, 'фу')).status, 200);
  app.clock.now += 60_000;
  const list = (await (await say(app, ann, id, '@Боб сам ты фу', 202)).json()).comments;
  assert.equal(list.length, 2);
  assert.match(list[0].avatar, AVATAR);
  assert.ok(list[0].at < list[1].at);
  assert.deepEqual(seen(await thread(app, eve, id)), [
    { author: 202, name: 'Боб', text: 'фу', reply_to_name: null, mine: false, removable: false },
    { author: 101, name: 'Аня', text: '@Боб сам ты фу', reply_to_name: 'Боб', mine: false, removable: false },
  ]);
  assert.deepEqual(seen(await thread(app, ann, id)).map((c) => [c.mine, c.removable]), [[false, true], [true, true]]);
  assert.deepEqual(seen(await thread(app, bob, id)).map((c) => [c.mine, c.removable]), [[true, true], [false, false]]);
});

test('the author and the plate owner may delete a comment, nobody else', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  await say(app, bob, id, 'раз');
  const [first, second] = (await (await say(app, eve, id, 'два')).json()).comments;
  const drop = (session, cid) => app.call('/api/food/uncomment', { body: { id: cid }, session });
  assert.equal((await drop(eve, first.id)).status, 404);
  assert.deepEqual((await (await drop(bob, first.id)).json()).comments.map((c) => c.text), ['два']);
  assert.deepEqual((await (await drop(ann, second.id)).json()).comments, []);
  assert.equal((await drop(ann, second.id)).status, 404);
});

test('empty, blank and over-long comments are refused, and 300 characters fit', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  for (const text of ['', '   ', 'я'.repeat(301), 42, null]) assert.equal((await say(app, bob, id, text)).status, 400);
  const [kept] = (await (await say(app, bob, id, ` ${'я'.repeat(300)} `)).json()).comments;
  assert.equal(kept.text, 'я'.repeat(300));
  assert.equal((await say(app, bob, id + 100, 'где')).status, 404);
  assert.equal((await say(app, null, id, 'кто')).status, 401);
  assert.equal((await say(app, await app.login('token-eve'), id, 'я не подписан')).status, 403);
});

test('the fifty-first comment of a day waits for tomorrow', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  for (let i = 0; i < 50; i++) assert.equal((await say(app, bob, id, `ещё ${i}`)).status, 200);
  assert.equal((await say(app, bob, id, 'пятьдесят первый')).status, 429);
  assert.equal((await say(app, ann, id, 'а мне можно')).status, 200);
  app.clock.now += 24 * 3600_000;
  assert.equal((await say(app, await app.login('token-bob'), id, 'новый день')).status, 200);
});

test('the feed counts comments and a deleted plate takes them along', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  await say(app, bob, id, 'раз');
  await say(app, ann, id, 'два');
  assert.equal((await app.feed(bob))[0].comments, 2);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: ann })).status, 200);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM comments').get().n, 0);
  db.close();
});

test('a reply hangs under the first comment of its branch, answers the replied person and keeps old flat replies working', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  const [root] = (await (await say(app, bob, id, 'фу')).json()).comments;
  const answer = async (session, body) => (await app.call('/api/food/comment', { body: { meal: id, ...body }, session })).json();
  const first = (await answer(ann, { text: '@Боб сам фу', parent: root.id, mentions: [202] })).comments.at(-1);
  const second = (await answer(eve, { text: '@Аня согласна', parent: first.id, mentions: [101] })).comments.at(-1);
  const flat = (await answer(eve, { text: '@Боб старый ответ', reply_to: 202 })).comments.at(-1);
  assert.deepEqual([root.parent, first.parent, second.parent, flat.parent], [null, root.id, root.id, null]);
  assert.deepEqual([first.reply_to_name, second.reply_to_name, flat.reply_to_name], ['Боб', 'Аня', 'Боб']);
  assert.deepEqual([first.mentions, second.mentions, flat.mentions], [[{ id: 202, name: 'Боб' }], [{ id: 101, name: 'Аня' }], []]);
  const other = await app.post(bob, jpeg(2));
  assert.equal((await app.call('/api/food/comment', { body: { meal: other, text: 'не туда', parent: root.id }, session: eve })).status, 404);
  assert.equal((await app.call('/api/food/comment', { body: { meal: id, text: 'нет такого', parent: 999 }, session: eve })).status, 404);
  assert.equal((await app.call('/api/food/uncomment', { body: { id: root.id }, session: bob })).status, 200);
  assert.deepEqual((await thread(app, eve, id)).map((c) => [c.text, c.parent]), [['@Боб сам фу', root.id], ['@Аня согласна', root.id], ['@Боб старый ответ', null]]);
});

test('a mention counts only for a real person whose name stands in the text, never for the writer', async (t) => {
  const app = await serve(t, { members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.login('token-eve');
  const id = await app.post(ann);
  const list = (await (await app.call('/api/food/comment', { body: { meal: id, text: '@Аня и @Ева, гляньте', mentions: [101, 303, 303, 202, 999, 'x', 1.5] }, session: bob })).json()).comments;
  assert.deepEqual(list[0].mentions, [{ id: 101, name: 'Аня' }, { id: 303, name: 'Ева' }]);
  const quiet = (await (await app.call('/api/food/comment', { body: { meal: id, text: 'без имён', mentions: [303] }, session: bob })).json()).comments;
  assert.deepEqual(quiet[1].mentions, []);
  const longer = (await (await app.call('/api/food/comment', { body: { meal: id, text: '@Аняша привет, @Ева.', mentions: [101, 303] }, session: bob })).json()).comments;
  assert.deepEqual(longer[2].mentions, [{ id: 303, name: 'Ева' }]);
});

test('two to four photos make one plate judged in one call, each photo has its own link and leaves with the plate', async (t) => {
  const calls = [];
  const app = await serve(t, { fetcher: async (url, init) => { calls.push(JSON.parse(init.body)); return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const many = (session, images) => app.call('/api/food/estimate', { body: { images }, session });
  const res = await many(ann, [jpeg(11), jpeg(12), jpeg(13)]);
  assert.equal(res.status, 200);
  const { post, left } = await res.json();
  assert.equal(left, 9);
  assert.equal(calls.length, 1);
  const content = calls[0].messages[0].content;
  assert.deepEqual(content.map((block) => block.type), ['image', 'image', 'image', 'text']);
  assert.match(content.at(-1).text, /одна трапеза на нескольких фото/);
  assert.equal(post.photos.length, 3);
  assert.equal(post.photo, post.photos[0]);
  const seen = (await (await app.call(`/api/food/post?id=${post.id}`, { session: bob })).json()).photos;
  for (const [index, link] of seen.entries()) {
    const picture = await fetch(`${app.url}${link}`);
    assert.equal(picture.status, 200, link);
    assert.deepEqual(Buffer.from(await picture.arrayBuffer()), shot(11 + index, { meta: false }));
  }
  assert.equal((await fetch(`${app.url}${seen[1].replace(`/photo/${post.id}-1?`, `/photo/${post.id}-3?`)}`)).status, 404);
  assert.equal((await fetch(`${app.url}${seen[2].replace(`/photo/${post.id}-2?`, `/photo/${post.id}-1?`)}`)).status, 404);
  const exp = new URL(seen[0], app.url).searchParams.get('exp');
  const forged = createHmac('sha256', '9137358066:test-secret').update(`food:photo:${post.id}-3.${exp}`).digest('base64url');
  assert.equal((await fetch(`${app.url}/api/food/photo/${post.id}-3?exp=${exp}&sig=${forged}`)).status, 404, 'a validly signed fourth photo of a three-photo plate does not exist');
  assert.equal((await many(ann, [jpeg(12)])).status, 409);
  assert.equal((await many(ann, [jpeg(21), jpeg(21)])).status, 409);
  assert.equal((await many(ann, [jpeg(31), jpeg(32), jpeg(33), jpeg(34), jpeg(35)])).status, 400);
  assert.equal((await many(ann, [])).status, 400);
  assert.equal(calls.length, 1);
  assert.equal((await app.fix(ann, post.id)).status, 200);
  assert.deepEqual(calls[1].messages[0].content.map((block) => block.type), ['image', 'image', 'image', 'text']);
  assert.equal((await app.call('/api/food/delete', { body: { id: post.id }, session: ann })).status, 200);
  assert.deepEqual(readdirSync(join(app.dir, 'photos')), []);
});

const inboxOf = async (app, session) => (await app.call('/api/food/inbox', { session })).json();

test('the inbox gathers replies, mentions, comments and reactions to me, newest first, without my own or blocked people', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const mine = await app.post(ann, jpeg(1));
  const bob = await at('2026-12-08T10:05:00', 'token-bob');
  const theirs = await app.post(bob, jpeg(2));
  const [root] = (await (await say(app, ann, theirs, 'ням')).json()).comments;
  await app.call('/api/food/comment', { body: { meal: theirs, text: '@Аня не дам', parent: root.id }, session: await at('2026-12-08T11:00:00', 'token-bob') });
  await app.call('/api/food/comment', { body: { meal: theirs, text: '@Аня смотри', mentions: [101] }, session: await at('2026-12-08T11:10:00', 'token-eve') });
  await say(app, await at('2026-12-08T11:20:00', 'token-eve'), mine, 'красиво');
  await app.react(await at('2026-12-08T11:30:00', 'token-bob'), mine, 'fire');
  await say(app, await at('2026-12-08T11:40:00', 'token-ann'), mine, 'сама себе');
  const box = await inboxOf(app, await at('2026-12-08T12:00:00', 'token-ann'));
  assert.deepEqual(box.items.map((i) => [i.kind, i.name, i.text ?? i.reaction, i.meal]), [
    ['reaction', 'Боб', 'fire', mine], ['comment', 'Ева', 'красиво', mine], ['mention', 'Ева', '@Аня смотри', theirs], ['reply', 'Боб', '@Аня не дам', theirs],
  ]);
  assert.equal(box.unread, 4);
  assert.match(box.items[0].photo, /^\/api\/food\/photo\/\d+\?exp=/);
  assert.equal(box.items[0].dish, 'Борщ');
  await app.call('/api/food/block', { body: { id: 303 }, session: ann });
  assert.deepEqual((await inboxOf(app, ann)).items.map((i) => i.name), ['Боб', 'Боб']);
  await app.react(await at('2026-12-08T12:10:00', 'token-bob'), mine, null);
  assert.deepEqual((await inboxOf(app, await at('2026-12-08T12:11:00', 'token-ann'))).items.map((i) => i.kind), ['reply']);
  await app.call('/api/food/block', { body: { id: 202 }, session: ann });
  await app.call('/api/food/unblock', { body: { id: 303 }, session: ann });
  assert.deepEqual((await inboxOf(app, ann)).items.map((i) => [i.kind, i.name]), [['comment', 'Ева']], 'nothing from a blocked person\'s plate, even by others');
});

test('marking the inbox read moves one cursor: older items go quiet, newer ones stay new, and the feed carries the count', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const mine = await app.post(ann, jpeg(1));
  await say(app, await at('2026-12-08T10:10:00', 'token-bob'), mine, 'раз');
  const unreadIn = async (session) => (await (await app.call('/api/food/feed', { session })).json()).unread;
  assert.equal(await unreadIn(await at('2026-12-08T10:20:00', 'token-ann')), 1);
  const [first] = (await inboxOf(app, ann)).items;
  await say(app, await at('2026-12-08T10:30:00', 'token-eve'), mine, 'два');
  const seen = await app.call('/api/food/inbox/seen', { body: { at: first.at }, session: await at('2026-12-08T10:40:00', 'token-ann') });
  assert.deepEqual(await seen.json(), { unread: 1 });
  assert.deepEqual((await inboxOf(app, ann)).items.map((i) => [i.text, i.unread]), [['два', true], ['раз', false]]);
  await app.call('/api/food/inbox/seen', { body: { at: first.at - 60_000 }, session: ann });
  assert.equal(await unreadIn(ann), 1);
  await app.call('/api/food/inbox/seen', { body: { at: Number.MAX_SAFE_INTEGER }, session: ann });
  assert.equal(await unreadIn(ann), 0);
  await say(app, await at('2026-12-08T10:41:00', 'token-bob'), mine, 'три');
  assert.equal(await unreadIn(await at('2026-12-08T10:42:00', 'token-ann')), 1);
  assert.equal((await app.call('/api/food/inbox/seen', { body: { at: 'вчера' }, session: ann })).status, 400);
  assert.equal((await app.call('/api/food/inbox/seen', { body: { at: 1 } })).status, 401);
});

test('the inbox shows my wins from the end of their period and my week as mayor', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  await app.react(await at('2026-12-08T12:00:00', 'token-bob'), a, 'heart');
  assert.deepEqual((await inboxOf(app, await at('2026-12-08T23:59:00', 'token-ann'))).items.map((i) => i.kind), ['reaction']);
  const box = await inboxOf(app, await at('2026-12-14T09:00:00', 'token-ann'));
  assert.deepEqual(box.items.map((i) => [i.kind, i.period ?? null, i.at]), [
    ['won', 'week', perm('2026-12-14T00:00:00')], ['mayor', null, perm('2026-12-14T00:00:00')], ['won', 'day', perm('2026-12-09T00:00:00')], ['reaction', null, perm('2026-12-08T12:00:00')],
  ]);
  assert.equal(box.items.find((i) => i.kind === 'won').meal, a);
  assert.deepEqual((await inboxOf(app, await at('2026-12-14T09:00:00', 'token-bob'))).items, []);
});

const perm = (s) => Date.parse(`${s}+05:00`);

test('the first three plates of a person are marked newcomer, the fourth is not, and a deleted early plate moves the mark', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const ids = [];
  for (const seed of [41, 42, 43, 44]) ids.push(await app.post(ann, jpeg(seed)));
  const mark = async () => new Map((await app.feed(bob)).map((m) => [m.id, m.newcomer]));
  const before = await mark();
  assert.deepEqual(ids.map((id) => before.get(id)), [true, true, true, false]);
  assert.equal((await app.call('/api/food/delete', { body: { id: ids[0] }, session: ann })).status, 200);
  const after = await mark();
  assert.deepEqual(ids.slice(1).map((id) => after.get(id)), [true, true, true]);
});

test('the holiday runs from the fourteenth of December to the twelfth of January in Perm, and only then the jokes turn festive', async (t) => {
  for (const time of ['2026-12-14T00:00:00', '2026-12-31T12:00:00', '2027-01-12T23:59:00']) assert.equal(festive(perm(time)), true, time);
  for (const time of ['2026-12-13T23:59:00', '2027-01-13T00:00:00', '2026-07-01T12:00:00']) assert.equal(festive(perm(time)), false, time);
  const prompts = [];
  const clock = { now: perm('2026-12-20T12:00:00') };
  const app = await serve(t, { clock, fetcher: async (url, init) => { prompts.push(JSON.parse(init.body).system); return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  await app.upload(ann, jpeg(51));
  clock.now = perm('2027-01-13T12:00:00');
  await app.upload(ann, jpeg(52));
  assert.match(prompts[0], /Новый год/);
  assert.equal(prompts[1], SYSTEM);
});
const stories = async (app, session) => (await app.call('/api/food/stories', { session })).json();
const winner = (story) => story.meal && story.meal.id;
const scene = async (t, start, options = {}) => {
  const clock = { now: perm(start) };
  const app = await serve(t, { clock, members: new Set([101, 202, 303]), ...options });
  const at = (time, token) => { clock.now = perm(time); return app.login(token); };
  return { app, clock, at };
};

test('the month starts on the first at midnight in Perm', () => {
  assert.equal(monthStart(perm('2026-12-31T23:59:00')), perm('2026-12-01T00:00:00'));
  assert.equal(monthStart(perm('2027-01-01T00:00:00')), perm('2027-01-01T00:00:00'));
  assert.equal(monthStart(Date.parse('2026-11-30T19:30:00Z')), perm('2026-12-01T00:00:00'));
  assert.equal(monthEnd(perm('2026-12-15T12:00:00')), perm('2027-01-01T00:00:00'));
});

test('stories show yesterday\'s, last week\'s and last month\'s most liked plates', async (t) => {
  const { app, at } = await scene(t, '2026-11-10T12:00:00');
  const a1 = await app.post(await at('2026-11-10T12:00:00', 'token-ann'), jpeg(1));
  await app.like(await at('2026-11-10T13:00:00', 'token-bob'), a1);
  const b1 = await app.post(await at('2026-11-20T12:00:00', 'token-bob'), jpeg(2));
  await app.like(await at('2026-11-20T13:00:00', 'token-ann'), b1);
  await app.like(await at('2026-11-20T14:00:00', 'token-eve'), b1);
  const a2 = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(3));
  const b2 = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(4));
  await app.like(await at('2026-12-08T12:00:00', 'token-eve'), b2);
  await app.like(await at('2026-12-08T12:30:00', 'token-eve'), a2);
  await app.like(await at('2026-12-09T01:00:00', 'token-ann'), b2);

  let story = await stories(app, await at('2026-12-09T12:00:00', 'token-eve'));
  assert.deepEqual([winner(story.day), story.week.meal, winner(story.month)], [a2, null, b1]);
  assert.deepEqual([story.day.start, story.day.end], [perm('2026-12-08T00:00:00'), perm('2026-12-09T00:00:00')]);
  assert.deepEqual([story.month.start, story.month.end], [perm('2026-11-01T00:00:00'), perm('2026-12-01T00:00:00')]);
  assert.deepEqual([story.day.meal.name, story.day.meal.likes, story.day.meal.liked, story.day.meal.items], ['Аня', 1, true, ['Борщ']]);
  assert.match(story.day.meal.photo, /^\/api\/food\/photo\/\d+\?exp=/);

  const eve = await at('2026-12-14T12:00:00', 'token-eve');
  story = await stories(app, eve);
  assert.deepEqual([story.day.meal, winner(story.week)], [null, b2]);
  assert.deepEqual([story.week.start, story.week.end], [perm('2026-12-07T00:00:00'), perm('2026-12-14T00:00:00')]);
  const feed = await app.feed(eve);
  assert.deepEqual(Object.fromEntries(feed.map((m) => [m.id, m.wins.map((w) => w.kind)])), { [b2]: ['week'], [a2]: ['day'], [b1]: ['day', 'week', 'month'], [a1]: ['day', 'week'] });
  assert.deepEqual(feed.find((m) => m.id === a2).wins, [{ kind: 'day', start: perm('2026-12-08T00:00:00') }]);
});

test('a closed result stays put when a like is taken back or given again', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(2));
  await app.like(await at('2026-12-08T12:00:00', 'token-eve'), a);
  await app.like(await at('2026-12-08T12:05:00', 'token-bob'), a);
  await app.like(await at('2026-12-08T12:10:00', 'token-ann'), b);
  const eve = await at('2026-12-09T10:00:00', 'token-eve');
  assert.equal(winner((await stories(app, eve)).day), a);
  await app.like(eve, a, false);
  await app.like(await at('2026-12-09T10:05:00', 'token-bob'), a, false);
  assert.equal(winner((await stories(app, eve)).day), a);
  await app.like(await at('2026-12-09T11:00:00', 'token-eve'), a);
  await app.like(await at('2026-12-09T11:05:00', 'token-ann'), b, false);
  await app.like(await at('2026-12-09T11:10:00', 'token-ann'), b);
  const story = await stories(app, await at('2026-12-09T12:00:00', 'token-eve'));
  assert.deepEqual([winner(story.day), story.day.meal.likes], [a, 1]);
});

test('a deleted winner gives way to the runner-up', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(2));
  await app.like(await at('2026-12-08T12:00:00', 'token-eve'), a);
  await app.like(await at('2026-12-08T12:05:00', 'token-bob'), a);
  await app.like(await at('2026-12-08T12:10:00', 'token-ann'), b);
  const ann = await at('2026-12-09T10:00:00', 'token-ann');
  assert.equal(winner((await stories(app, ann)).day), a);
  assert.equal((await app.call('/api/food/delete', { body: { id: a }, session: ann })).status, 200);
  assert.equal(winner((await stories(app, ann)).day), b);
});

test('a post whose photo is gone cannot win, even when the winner is deleted', async (t) => {
  const { app, clock, at } = await scene(t, '2026-11-02T10:00:00');
  const a = await app.post(await at('2026-11-02T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-11-02T11:00:00', 'token-bob'), jpeg(2));
  await app.like(await at('2026-11-02T12:00:00', 'token-bob'), a);
  await app.like(await at('2026-11-02T12:05:00', 'token-eve'), a);
  await app.like(await at('2026-11-02T12:10:00', 'token-ann'), b);
  clock.now = perm('2026-12-04T12:00:00');
  const later = await serve(t, { dir: app.dir, clock, members: new Set([101, 202, 303]) });
  const ann = await later.login('token-ann');
  assert.deepEqual([a, b].map((id) => existsSync(join(app.dir, 'photos', `${id}.jpg`))), [true, false]);
  assert.equal(winner((await stories(later, ann)).month), a);
  assert.equal((await later.call('/api/food/delete', { body: { id: a }, session: ann })).status, 200);
  assert.equal((await stories(later, ann)).month.meal, null);
});

test('winners keep their photo for good, others go once their month is over and 30 days have passed', async (t) => {
  const { app, clock, at } = await scene(t, '2026-12-01T10:00:00');
  const a = await app.post(await at('2026-12-01T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-01T11:00:00', 'token-bob'), jpeg(2));
  await app.like(await at('2026-12-01T12:00:00', 'token-bob'), a);
  const l = await app.post(await at('2027-01-01T10:00:00', 'token-ann'), jpeg(3));
  const kept = () => [a, b, l].map((id) => existsSync(join(app.dir, 'photos', `${id}.jpg`)));
  const reopen = async (time) => { clock.now = perm(time); await serve(t, { dir: app.dir, clock, members: new Set([101, 202, 303]) }); };
  await reopen('2027-01-31T12:00:00');
  assert.deepEqual(kept(), [true, false, true]);
  await reopen('2027-02-01T01:00:00');
  assert.deepEqual(kept(), [true, false, false]);
  await reopen('2027-06-01T12:00:00');
  assert.deepEqual(kept(), [true, false, false]);
});

test('metadata is cut out and the picture and colour profile stay', async (t) => {
  const sent = [];
  const app = await serve(t, { fetcher: async (url, init) => { sent.push(JSON.parse(init.body)); return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  const id = await app.post(ann, jpeg(5));
  const stored = readFileSync(join(app.dir, 'photos', `${id}.jpg`));
  assert.deepEqual(stored, shot(5, { meta: false }));
  for (const word of ['Exif', 'GPS', 'Photoshop', 'Dobryanka']) assert.equal(stored.includes(word), false, word);
  assert.ok(stored.includes('ICC_PROFILE'));
  assert.equal(sent[0].messages[0].content[0].source.data, stored.toString('base64'));
});

test('a cut or endless JPEG is not read, a whole one tells its size', () => {
  const whole = shot(3);
  assert.equal(readJpeg(whole.subarray(0, 30)), null);
  assert.equal(readJpeg(whole.subarray(0, whole.length - 13)), null);
  assert.equal(readJpeg(latin('not a jpeg at all')), null);
  assert.deepEqual([readJpeg(whole).width, readJpeg(whole).height], [768, 1024]);
});

test('a PNG, a broken JPEG, a picture over 2048 px or over 1 MB is refused before any paid call', async (t) => {
  let paid = 0;
  const app = await serve(t, { fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  const whole = shot(3);
  const padded = Buffer.concat([whole.subarray(0, 2), ...Array(16).fill(segment(0xe1, Buffer.alloc(65000, 0x41))), whole.subarray(2)]);
  assert.equal((await app.upload(ann, PNG)).status, 400);
  assert.equal((await app.upload(ann, PNG.replace('image/png', 'image/jpeg'))).status, 400);
  assert.equal((await app.upload(ann, dataUrl(whole.subarray(0, 60)))).status, 400);
  assert.equal((await app.upload(ann, jpeg(2, { side: 2100 }))).status, 413);
  assert.equal((await app.upload(ann, dataUrl(padded))).status, 413);
  assert.equal(paid, 0);
  assert.equal((await app.upload(ann, jpeg(4, { side: 2048 }))).status, 200);
});

test('avatars come from the bot, are kept for a few days, and a person without a photo gets a 404', async (t) => {
  const asked = [];
  const albums = { 101: [[{ file_id: 'small-ann', width: 160 }, { file_id: 'big-ann', width: 640 }]], 202: [] };
  const telegram = async (method, body) => {
    if (method === 'getChatMember') return { ok: true, result: { status: 'member' } };
    if (method === 'getMe') return { ok: false };
    asked.push(`${method} ${body.user_id ?? body.file_id}`);
    if (method === 'getUserProfilePhotos') return { ok: true, result: { total_count: albums[body.user_id].length, photos: albums[body.user_id] } };
    if (method === 'getFile') return { ok: true, result: { file_path: `photos/${body.file_id}.jpg` } };
    return { ok: false };
  };
  const files = async (path) => (path === 'photos/small-ann.jpg' ? shot(1, { meta: false }) : null);
  const app = await serve(t, { telegram, files });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.post(ann, jpeg(1));
  await app.post(bob, jpeg(2));
  const [bobs, anns] = (await app.feed(ann)).map((m) => m.avatar);
  assert.ok(AVATAR.test(anns) && AVATAR.test(bobs));
  const first = await fetch(app.url + anns);
  assert.deepEqual([first.status, first.headers.get('content-type')], [200, 'image/jpeg']);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), shot(1, { meta: false }));
  assert.equal((await fetch(app.url + anns)).status, 200);
  assert.equal((await fetch(app.url + bobs)).status, 404);
  assert.equal((await fetch(app.url + bobs)).status, 404);
  assert.deepEqual(asked, ['getUserProfilePhotos 101', 'getFile small-ann', 'getUserProfilePhotos 202']);
  assert.equal((await fetch(app.url + anns.replace(/sig=[\w-]+/, `sig=${'x'.repeat(43)}`))).status, 404);
  app.clock.now += 4 * 24 * 3600_000;
  const fresh = (await app.feed(await app.login('token-ann')))[1].avatar;
  assert.equal((await fetch(app.url + fresh)).status, 200);
  assert.equal(asked.length, 5);
});

const TWO = { items: [{ name: 'Паста', grams: 300, kcal: 520 }, { name: 'Сыр', grams: 30, kcal: 110 }], kcal_min: 600, kcal_max: 760, protein: 38, fat: 24, carbs: 70, confidence: 'средняя' };
const BIG = { items: [{ name: 'Плов', grams: 500, kcal: 400 }], kcal_min: 300, kcal_max: 500, protein: 20, fat: 20, carbs: 40, confidence: 'средняя' };
const edit = (app, session, id, parts) => app.call('/api/food/edit', { body: { id, parts }, session });
const numbers = ({ kcal_min, kcal_max, protein, fat, carbs }) => [kcal_min, kcal_max, protein, fat, carbs];

test('a portion scales every dish and the totals from the first estimate', () => {
  assert.deepEqual(scale(TWO, [{ base: 0, grams: 150 }, { base: 1, grams: 15 }]), {
    items: [{ name: 'Паста', grams: 150, kcal: 260, base: 0 }, { name: 'Сыр', grams: 15, kcal: 55, base: 1 }],
    kcal_min: 300, kcal_max: 380, protein: 19, fat: 12, carbs: 35,
  });
  assert.deepEqual(numbers(scale(TWO, [{ base: 0, grams: 300 }])), [495, 627, 31, 20, 58]);
  assert.deepEqual(scale(TWO, [{ base: 1, grams: 60 }, { base: 0, grams: 600 }]).items.map((i) => [i.base, i.kcal]), [[0, 1040], [1, 220]]);
  assert.deepEqual(scale(TWO, [{ base: 0, grams: 99999, kcal: 99999 }]).items[0], { name: 'Паста', grams: 900, kcal: 1560, base: 0 });
  assert.equal(scale(TWO, [{ base: 0, grams: 0 }]).items[0].grams, 1);
  for (const parts of [[], [{ base: 5, grams: 10 }], [{ base: 0, grams: 10 }, { base: 0, grams: 20 }], [{ base: '0', grams: 10 }], 'всё', null]) assert.equal(scale(TWO, parts), null, JSON.stringify(parts));
});

test('the author edits grams without the model, and the feed and the tables follow at once', async (t) => {
  let paid = 0;
  const app = await serve(t, { fetcher: async () => { paid += 1; return reply(TWO)(); } });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const { post } = await (await app.upload(ann)).json();
  assert.deepEqual(post.detail.base, TWO.items);
  assert.deepEqual(post.detail.items, TWO.items.map((item, base) => ({ ...item, base })));
  assert.equal(post.detail.until, MONDAY + 24 * 3600_000);
  assert.deepEqual([post.detail.protein, post.detail.fat, post.detail.carbs, post.detail.confidence], [38, 24, 70, 'средняя']);
  const res = await edit(app, ann, post.id, [{ base: 0, grams: 150 }, { base: 1, grams: 15 }]);
  assert.equal(res.status, 200);
  const edited = (await res.json()).post;
  assert.deepEqual([edited.kcal_min, edited.kcal_max, edited.items], [300, 380, ['Паста', 'Сыр']]);
  assert.deepEqual(edited.detail.items.map((i) => [i.grams, i.kcal]), [[150, 260], [15, 55]]);
  assert.deepEqual(edited.detail.base, TWO.items);
  assert.deepEqual([(await app.feed(bob))[0].kcal_min, (await app.feed(bob))[0].detail], [300, undefined]);
  assert.deepEqual(plain((await (await app.call('/api/food/top', { session: bob })).json()).week), [{ name: 'Аня', kcal: 340, photos: 1, me: false }]);
  assert.deepEqual(numbers((await (await edit(app, ann, post.id, [{ base: 0, grams: 300 }])).json()).post), [495, 627, undefined, undefined, undefined]);
  assert.equal((await edit(app, bob, post.id, [{ base: 0, grams: 10 }])).status, 404);
  assert.equal((await edit(app, ann, post.id, [])).status, 400);
  assert.equal((await edit(app, ann, post.id + 100, [{ base: 0, grams: 10 }])).status, 404);
  assert.equal(paid, 1);
});

test('a recount by the model becomes the new base for later edits', async (t) => {
  let answer = ESTIMATE;
  const app = await serve(t, { fetcher: async () => reply(answer)() });
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  answer = CHICKEN;
  const fixed = await (await app.fix(ann, id)).json();
  assert.deepEqual(fixed.post.detail.base, CHICKEN.items);
  const { post } = await (await edit(app, ann, id, [{ base: 0, grams: 65 }])).json();
  assert.deepEqual([post.kcal_min, post.kcal_max, post.detail.items[0].kcal], [200, 300, 125]);
});

test('edits and recounts are open for a day after posting, deleting always', async (t) => {
  let paid = 0;
  const app = await serve(t, { fetcher: async () => { paid += 1; return reply(ESTIMATE)(); } });
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  app.clock.now += 23 * 3600_000;
  assert.equal((await edit(app, ann, id, [{ base: 0, grams: 150 }])).status, 200);
  app.clock.now += 2 * 3600_000;
  const late = await edit(app, ann, id, [{ base: 0, grams: 100 }]);
  assert.equal(late.status, 409);
  assert.match((await late.json()).error, /Поправить уже нельзя/);
  assert.equal((await app.fix(ann, id)).status, 409);
  assert.equal(paid, 1);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: ann })).status, 200);
});

test('the feed tells how many plates, people and calories each day had, and who ate today', async (t) => {
  const { app, at } = await scene(t, '2026-12-07T10:00:00');
  await app.post(await at('2026-12-07T10:00:00', 'token-ann'), jpeg(1));
  await app.post(await at('2026-12-07T12:00:00', 'token-bob'), jpeg(2));
  await app.post(await at('2026-12-08T09:00:00', 'token-ann'), jpeg(3));
  await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(4));
  await app.post(await at('2026-12-08T12:00:00', 'token-ann'), jpeg(5));
  const page = await (await app.call('/api/food/feed', { session: await at('2026-12-08T13:00:00', 'token-eve') })).json();
  assert.deepEqual(page.days, [
    { start: perm('2026-12-08T00:00:00'), meals: 3, people: 2, kcal: 600 },
    { start: perm('2026-12-07T00:00:00'), meals: 2, people: 2, kcal: 400 },
  ]);
  assert.deepEqual(page.today.map(({ avatar, ...rest }) => ({ ...rest, avatar: AVATAR.test(avatar) })), [
    { id: 101, name: 'Аня', avatar: true, at: perm('2026-12-08T12:00:00') },
    { id: 202, name: 'Боб', avatar: true, at: perm('2026-12-08T11:00:00') },
  ]);
  const next = await (await app.call(`/api/food/feed?before=${page.meals.at(-1).id}`, { session: await at('2026-12-08T13:00:00', 'token-eve') })).json();
  assert.deepEqual([next.meals.length, next.today], [0, undefined]);
});

test('the mayor is last week\'s biggest eater, and a tie goes to more plates', async (t) => {
  let answer = ESTIMATE;
  const { app, at } = await scene(t, '2026-12-07T10:00:00', { fetcher: async () => reply(answer)() });
  await app.post(await at('2026-12-07T10:00:00', 'token-ann'), jpeg(1));
  await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(2));
  await app.post(await at('2026-12-09T10:00:00', 'token-bob'), jpeg(3));
  let eve = await at('2026-12-13T23:00:00', 'token-eve');
  assert.equal((await (await app.call('/api/food/feed', { session: eve })).json()).mayor, null);
  eve = await at('2026-12-14T10:00:00', 'token-eve');
  const mayor = { id: 101, name: 'Аня', avatar: true, kcal: 400, photos: 2, start: perm('2026-12-07T00:00:00') };
  const seen = ({ avatar, ...rest }) => ({ ...rest, avatar: AVATAR.test(avatar) });
  assert.deepEqual(seen((await (await app.call('/api/food/feed', { session: eve })).json()).mayor), mayor);
  assert.deepEqual(seen((await (await app.call('/api/food/top', { session: eve })).json()).mayor), mayor);
  answer = BIG;
  await app.post(await at('2026-12-15T10:00:00', 'token-ann'), jpeg(4));
  answer = ESTIMATE;
  await app.post(await at('2026-12-16T10:00:00', 'token-bob'), jpeg(5));
  await app.post(await at('2026-12-17T10:00:00', 'token-bob'), jpeg(6));
  const next = (await (await app.call('/api/food/top', { session: await at('2026-12-21T10:00:00', 'token-eve') })).json()).mayor;
  assert.deepEqual([next.id, next.kcal, next.photos], [202, 400, 2]);
});

test('a person page shows their plates, their week and whether they are the mayor', async (t) => {
  const { app, at } = await scene(t, '2026-12-07T10:00:00');
  await app.post(await at('2026-12-07T10:00:00', 'token-ann'), jpeg(1));
  await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(2));
  const b1 = await app.post(await at('2026-12-09T10:00:00', 'token-bob'), jpeg(3));
  const b2 = await app.post(await at('2026-12-15T10:00:00', 'token-bob'), jpeg(4));
  const eve = await at('2026-12-15T12:00:00', 'token-eve');
  const person = async (id, session = eve) => app.call(`/api/food/person?id=${id}`, { session });
  const { streak, chart, favorite, badges, ...bob } = await (await person(202)).json();
  assert.deepEqual([streak, favorite, badges.map((b) => b.code)], [{ now: 1, best: 1 }, { name: 'Борщ', count: 2 }, []]);
  assert.deepEqual({ ...bob, avatar: AVATAR.test(bob.avatar), meals: bob.meals.map((m) => [m.id, m.author, m.mine]) }, {
    id: 202, name: 'Боб', avatar: true, mayor: false, me: false, blocked: false, week: { kcal: 200, place: 1 }, total: 2, last: perm('2026-12-15T10:00:00'),
    meals: [[b2, 202, false], [b1, 202, false]],
  });
  const ann = await (await person(101, await at('2026-12-15T12:00:00', 'token-ann'))).json();
  assert.deepEqual([ann.mayor, ann.me, ann.week, ann.total, !!ann.meals[0].detail], [true, true, { kcal: 0, place: null }, 2, true]);
  assert.deepEqual(ann.badges.map((b) => [b.code, b.count]), [['mayor', undefined]]);
  assert.equal((await person(999)).status, 404);
  assert.equal((await person(202, await at('2026-12-15T12:00:00', 'token-eve').then(() => app.login('token-eve')))).status, 200);
  const outsider = await serve(t, { dir: app.dir, clock: app.clock, members: new Set([101]) });
  assert.equal((await outsider.call('/api/food/person?id=202', { session: await outsider.login('token-bob') })).status, 403);
});

test('a dish grows at most three times and the totals stay within the model limits', () => {
  const HUGE = { items: [{ name: 'Торт', grams: 1000, kcal: 6000 }], kcal_min: 15000, kcal_max: 20000, protein: 900, fat: 1500, carbs: 1800 };
  const big = scale(HUGE, [{ base: 0, grams: 3000 }]);
  assert.deepEqual([big.items[0].grams, big.items[0].kcal], [3000, 18000]);
  assert.deepEqual(numbers(big), [20000, 20000, 2000, 2000, 2000]);
  assert.equal(scale(TWO, [{ base: 1, grams: 1000 }]).items[0].grams, 90);
});

test('edits close when the post\'s week ends, even within the day', async (t) => {
  const clock = { now: perm('2026-12-13T23:00:00') };
  const app = await serve(t, { clock });
  const ann = await app.login('token-ann');
  const { post } = await (await app.upload(ann)).json();
  assert.equal(post.detail.until, perm('2026-12-14T00:00:00'));
  clock.now = perm('2026-12-13T23:59:00');
  assert.equal((await edit(app, ann, post.id, [{ base: 0, grams: 150 }])).status, 200);
  clock.now = perm('2026-12-14T00:01:00');
  assert.equal((await edit(app, ann, post.id, [{ base: 0, grams: 100 }])).status, 409);
});

test('a post saved before bases existed keeps its first dishes as the base after an edit', async (t) => {
  const app = await serve(t, { fetcher: async () => reply(TWO)() });
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  db.prepare("UPDATE meals SET base = '' WHERE id = ?").run(id);
  db.close();
  assert.equal((await edit(app, ann, id, [{ base: 0, grams: 300 }])).status, 200);
  const res = await edit(app, ann, id, [{ base: 0, grams: 300 }, { base: 1, grams: 30 }]);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).post.detail.base, TWO.items);
});

test('the first feed page carries everyone who ate in the last 24 hours with their plates, freshest first', async (t) => {
  const { app, at } = await scene(t, '2026-12-07T08:00:00');
  await app.post(await at('2026-12-07T08:00:00', 'token-eve'), jpeg(1));
  const old = await app.post(await at('2026-12-07T12:00:00', 'token-ann'), jpeg(2));
  const b1 = await app.post(await at('2026-12-08T08:00:00', 'token-bob'), jpeg(4));
  const a1 = await app.post(await at('2026-12-08T09:00:00', 'token-ann'), jpeg(3));
  const a2 = await app.post(await at('2026-12-08T12:00:00', 'token-ann'), jpeg(5));
  const session = await at('2026-12-08T13:00:00', 'token-eve');
  const page = await (await app.call('/api/food/feed', { session })).json();
  assert.deepEqual(page.fresh.map(({ id, name, avatar, at: last, meals }) => ({ id, name, avatar: AVATAR.test(avatar), at: last, meals: meals.map((m) => m.id) })), [
    { id: 101, name: 'Аня', avatar: true, at: perm('2026-12-08T12:00:00'), meals: [a1, a2] },
    { id: 202, name: 'Боб', avatar: true, at: perm('2026-12-08T08:00:00'), meals: [b1] },
  ]);
  const first = page.fresh[0].meals[0];
  assert.deepEqual([first.author, first.name, first.items, first.likes, first.mine], [101, 'Аня', ['Борщ'], 0, false]);
  assert.match(first.photo, /^\/api\/food\/photo\/\d+\?exp=/);
  assert.ok(!page.fresh.flatMap((p) => p.meals).some((m) => m.id === old));
  const next = await (await app.call(`/api/food/feed?before=${page.meals.at(-1).id}`, { session })).json();
  assert.equal(next.fresh, undefined);
});

test('the first feed page pins the same winners as stories', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  await app.like(await at('2026-12-08T12:00:00', 'token-bob'), a);
  const session = await at('2026-12-09T12:00:00', 'token-eve');
  const page = await (await app.call('/api/food/feed', { session })).json();
  const pinned = await stories(app, session);
  assert.deepEqual(page.pins, pinned);
  assert.equal(page.pins.day.meal.id, a);
  const next = await (await app.call(`/api/food/feed?before=${page.meals.at(-1).id}`, { session })).json();
  assert.equal(next.pins, undefined);
});

test('a person page carries the streak, the week, the favourite and badges, and a deleted plate shortens the streak', async (t) => {
  const { app, at } = await scene(t, '2026-12-07T10:00:00');
  await app.post(await at('2026-12-07T10:00:00', 'token-ann'), jpeg(1));
  const tuesday = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(2));
  await app.post(await at('2026-12-09T10:00:00', 'token-ann'), jpeg(3));
  const bob = await at('2026-12-09T12:00:00', 'token-bob');
  const person = async () => (await app.call('/api/food/person?id=101', { session: bob })).json();
  const p = await person();
  assert.deepEqual([p.streak, p.chart, p.favorite, p.badges], [{ now: 3, best: 3 }, [200, 200, 200, null, null, null, null], { name: 'Борщ', count: 3 }, []]);
  const { fresh } = await (await app.call('/api/food/feed', { session: bob })).json();
  assert.equal(fresh.find((f) => f.id === 101).streak, 3);
  assert.equal((await app.call('/api/food/delete', { body: { id: tuesday }, session: await at('2026-12-09T12:00:00', 'token-ann') })).status, 200);
  assert.deepEqual((await person()).streak, { now: 1, best: 1 });
});

const settle = (app, session, body) => app.call('/api/food/settings', { body, session });

test('settings start with everything shown and every push on, and take only booleans', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann');
  const all = { hide_rank: false, hide_stats: false, hide_kcal: false, push_won: true, push_replies: true, push_comments: true, push_reactions: true, push_streak: true };
  assert.deepEqual(await (await app.call('/api/food/settings', { session: ann })).json(), all);
  assert.deepEqual(await (await settle(app, ann, { hide_kcal: true, push_streak: false })).json(), { ...all, hide_kcal: true, push_streak: false });
  assert.equal((await settle(app, ann, { hide_kcal: 'yes' })).status, 400);
  assert.equal((await settle(app, ann, { admin: true })).status, 400);
  assert.equal((await settle(app, null, { hide_kcal: true })).status, 401);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  assert.equal(db.prepare('SELECT active_at FROM users WHERE id = 101').get().active_at, app.clock.now);
  db.close();
});

test('hiding from rankings today leaves yesterday\'s winner and last week\'s mayor alone', async (t) => {
  const { app, at } = await scene(t, '2026-12-12T10:00:00');
  await app.post(await at('2026-12-12T10:00:00', 'token-ann'), jpeg(1));
  const a = await app.post(await at('2026-12-13T10:00:00', 'token-ann'), jpeg(2));
  await app.post(await at('2026-12-13T11:00:00', 'token-bob'), jpeg(3));
  await app.react(await at('2026-12-13T12:00:00', 'token-eve'), a, 'heart');
  assert.equal((await settle(app, await at('2026-12-14T10:00:00', 'token-ann'), { hide_rank: true })).status, 200);
  const eve = await at('2026-12-14T12:00:00', 'token-eve');
  const story = await stories(app, eve);
  assert.deepEqual([winner(story.day), winner(story.week)], [a, a]);
  const page = await (await app.call('/api/food/feed', { session: eve })).json();
  assert.equal(page.mayor.id, 101);
  await app.post(await at('2026-12-14T13:00:00', 'token-ann'), jpeg(4));
  const top = await (await app.call('/api/food/top', { session: eve })).json();
  assert.deepEqual([top.week.map((r) => r.id), top.all.map((r) => r.id)], [[], [202]]);
});

test('a plate whose author was hidden at the end of the day cannot win it, even after coming back', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T09:00:00');
  await settle(app, await at('2026-12-08T09:00:00', 'token-ann'), { hide_rank: true });
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(2));
  await app.react(await at('2026-12-08T12:00:00', 'token-eve'), a, 'heart');
  await app.react(await at('2026-12-08T12:05:00', 'token-ann'), b, 'fire');
  await settle(app, await at('2026-12-09T09:00:00', 'token-ann'), { hide_rank: false });
  assert.equal(winner((await stories(app, await at('2026-12-09T12:00:00', 'token-eve'))).day), b);
});

test('forgetting removes the person\'s plates and comments, keeps their votes, and ends the session', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(2));
  await app.react(await at('2026-12-08T12:00:00', 'token-eve'), b, 'heart');
  await app.react(await at('2026-12-08T12:01:00', 'token-eve'), a, 'heart');
  await app.react(await at('2026-12-08T12:02:00', 'token-ann'), b, 'lol');
  await say(app, await at('2026-12-08T12:03:00', 'token-bob'), a, 'ого');
  await say(app, await at('2026-12-08T12:04:00', 'token-ann'), b, 'моё');
  await say(app, await at('2026-12-08T12:05:00', 'token-bob'), b, 'твоё');
  const ann = await at('2026-12-09T10:00:00', 'token-ann');
  assert.equal((await app.call('/api/food/feed?app=v1-tab', { session: ann })).status, 200);
  assert.equal((await app.call('/api/food/forget', { body: {}, session: ann })).status, 200);
  assert.equal((await app.call('/api/food/feed', { session: ann })).status, 401);
  const { DatabaseSync: Sqlite } = await import('node:sqlite');
  const gone = new Sqlite(join(app.dir, 'food.db'));
  assert.equal(gone.prepare('SELECT count(*) AS n FROM visits WHERE user = 101').get().n, 0);
  gone.close();
  const eve = await at('2026-12-09T12:00:00', 'token-eve');
  const story = await stories(app, eve);
  assert.deepEqual([winner(story.day), story.day.meal.likes, story.day.meal.likers], [b, 1, ['Ева']]);
  assert.deepEqual((await thread(app, eve, b)).map((c) => c.text), ['твоё']);
  assert.deepEqual((await app.feed(eve)).map((m) => m.id), [b]);
  const again = await app.login('token-ann');
  const person = await (await app.call('/api/food/person?id=101', { session: again })).json();
  assert.deepEqual([person.total, person.meals, person.streak], [0, [], { now: 0, best: 0 }]);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  for (const table of ['meals', 'comments', 'likes', 'hidden']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table} WHERE user = 101`).get().n, 0, table);
  assert.equal(readdirSync(join(app.dir, 'photos')).length, 1);
  db.close();
});

test('hidden calories vanish for others but not for the owner, and the board shows no number', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.post(ann);
  await settle(app, ann, { hide_kcal: true });
  const theirs = (await app.feed(bob))[0], own = (await app.feed(ann))[0];
  assert.deepEqual([theirs.kcal_min, theirs.kcal_max, theirs.kcal_hidden], [null, null, true]);
  assert.deepEqual([own.kcal_min, own.kcal_max, own.kcal_hidden], [150, 250, undefined]);
  const top = async (session) => (await (await app.call('/api/food/top', { session })).json()).week[0].kcal;
  assert.deepEqual([await top(bob), await top(ann)], [null, 200]);
  assert.equal((await (await app.call('/api/food/person?id=101', { session: bob })).json()).week.kcal, null);
});

test('hidden stats leave others only the name, the grid, the place and the plate count', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.post(ann);
  await settle(app, ann, { hide_stats: true });
  const theirs = await (await app.call('/api/food/person?id=101', { session: bob })).json();
  assert.deepEqual([theirs.streak, theirs.chart, theirs.favorite, theirs.badges, theirs.week, theirs.total, theirs.meals.length], [undefined, undefined, undefined, undefined, { kcal: null, place: 1 }, 1, 1]);
  const own = await (await app.call('/api/food/person?id=101', { session: ann })).json();
  assert.deepEqual([own.streak, own.week.kcal], [{ now: 1, best: 1 }, 200]);
  const { fresh } = await (await app.call('/api/food/feed', { session: bob })).json();
  assert.equal(fresh[0].streak, null);
});

const phone = (endpoint = `https://web.push.apple.com/${randomBytes(6).toString('hex')}`) => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  const subscription = { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };
  const read = (body) => {
    const salt = body.subarray(0, 16), idlen = body[20], sender = body.subarray(21, 21 + idlen), sealed = body.subarray(21 + idlen);
    const hkdf = (secret, s2, info, n) => Buffer.from(hkdfSync('sha256', secret, s2, info, n));
    const ikm = hkdf(ecdh.computeSecret(sender), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), sender]), 32);
    const decipher = createDecipheriv('aes-128-gcm', hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
    decipher.setAuthTag(sealed.subarray(-16));
    const plain = Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
    return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
  };
  return { subscription, read };
};
const postbox = (status = 201) => {
  const sent = [];
  const pusher = async (endpoint, init) => { sent.push({ endpoint, headers: init.headers, body: Buffer.from(init.body) }); return { ok: status < 300, status, body: null }; };
  return { sent, pusher };
};
const subscribe = (app, session, device) => app.call('/api/food/push', { body: device.subscription, session });

test('push subscriptions take only known push services and well-formed keys, and can be dropped', async (t) => {
  const box = postbox();
  const app = await serve(t, { pusher: box.pusher });
  const ann = await app.login('token-ann');
  const config = await (await app.call('/api/food/config')).json();
  assert.equal(Buffer.from(config.vapid, 'base64url').length, 65);
  const device = phone();
  assert.equal((await subscribe(app, ann, device)).status, 200);
  for (const endpoint of ['https://172.30.8.1/x', 'http://web.push.apple.com/x', 'https://evil.com/web.push.apple.com']) {
    assert.equal((await subscribe(app, ann, phone(endpoint))).status, 400, endpoint);
  }
  assert.equal((await app.call('/api/food/push', { body: { ...device.subscription, keys: { p256dh: 'AAAA', auth: 'BBBB' } }, session: ann })).status, 400);
  assert.equal((await app.call('/api/food/unpush', { body: { endpoint: device.subscription.endpoint }, session: ann })).status, 200);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM pushes').get().n, 0);
  db.close();
});

test('a post link opens one plate', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  const post = await (await app.call(`/api/food/post?id=${id}`, { session: bob })).json();
  assert.deepEqual([post.id, post.items, post.mine], [id, ['Борщ'], false]);
  assert.equal((await app.call(`/api/food/post?id=${id + 1}`, { session: bob })).status, 404);
});

test('a win waits for nine in the morning and arrives once', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { pusher: box.pusher });
  const device = phone();
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  await subscribe(app, ann, device);
  await app.react(await at('2026-12-08T12:00:00', 'token-eve'), a, 'heart');
  for (const time of ['2026-12-09T00:30:00', '2026-12-09T08:59:00']) {
    app.clock.now = perm(time);
    await app.notify();
  }
  assert.equal(box.sent.length, 0);
  app.clock.now = perm('2026-12-09T09:00:00');
  await app.notify();
  app.clock.now = perm('2026-12-09T09:01:00');
  await app.notify();
  assert.deepEqual(box.sent.map((p) => device.read(p.body).tag), ['won', 'reactions']);
  assert.equal(device.read(box.sent[1].body).body, 'Ева: ❤️ к «Борщ»');
  const [push] = box.sent;
  assert.equal(push.endpoint, device.subscription.endpoint);
  assert.deepEqual([push.headers['Content-Encoding'], push.headers.TTL], ['aes128gcm', '43200']);
  assert.match(push.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
  const message = device.read(push.body);
  assert.match(message.body, /блюдо дня/);
  assert.deepEqual([message.url, message.tag], [`./#p${a}`, 'won']);
});

test('wins due together come as one notification, and with the comments and the reaction that is all', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2027-01-31T10:00:00', { pusher: box.pusher });
  const device = phone();
  const ann = await at('2027-01-31T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  await subscribe(app, await at('2027-01-31T10:01:00', 'token-ann'), device);
  await app.react(await at('2027-01-31T12:00:00', 'token-eve'), a, 'heart');
  await say(app, await at('2027-01-31T20:00:00', 'token-bob'), a, 'дай кусочек');
  for (const time of ['2027-02-01T09:00:00', '2027-02-01T09:01:00', '2027-02-01T20:00:00']) {
    app.clock.now = perm(time);
    await app.notify();
  }
  const messages = box.sent.map((p) => device.read(p.body));
  assert.deepEqual(messages.map((m) => m.tag), ['won', 'comments', 'reactions']);
  for (const word of ['блюдо дня', 'блюдо недели', 'блюдо месяца', 'мэр']) assert.match(messages[0].body, new RegExp(word));
  assert.match(messages[1].body, /1 новый комментарий/);
});

test('comments the person already saw in the app are not pushed, and replies count anywhere', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { pusher: box.pusher });
  const device = phone();
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  await subscribe(app, ann, device);
  const tick = async (time) => { app.clock.now = perm(time); await app.notify(); };
  await say(app, await at('2026-12-08T12:00:00', 'token-bob'), a, 'видел?');
  await app.feed(await at('2026-12-08T12:01:00', 'token-ann'));
  await tick('2026-12-08T12:05:00');
  assert.equal(box.sent.length, 0);
  await say(app, await at('2026-12-08T12:30:00', 'token-bob'), a, 'а теперь?');
  await tick('2026-12-08T12:35:00');
  await say(app, await at('2026-12-08T13:00:00', 'token-bob'), a, 'ау');
  await tick('2026-12-08T13:05:00');
  assert.equal(box.sent.length, 1);
  const b = await app.post(await at('2026-12-08T13:10:00', 'token-bob'), jpeg(2));
  await say(app, await at('2026-12-08T13:20:00', 'token-eve'), b, '@Аня ты где', 101);
  await tick('2026-12-08T14:36:00');
  assert.deepEqual(box.sent.map((p) => device.read(p.body).tag), ['comments', 'replies', 'comments']);
  assert.deepEqual([device.read(box.sent[1].body).title, device.read(box.sent[1].body).body, device.read(box.sent[1].body).url], ['Ева', '@Аня ты где', `./#p${b}`]);
  assert.match(device.read(box.sent[2].body).body, /1 новый комментарий к «Борщ»/);
});

test('a streak reminder comes from eight in the evening, only for two days or more and an empty today', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2026-12-07T10:00:00', { pusher: box.pusher });
  const device = phone();
  await app.post(await at('2026-12-07T10:00:00', 'token-ann'), jpeg(1));
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  await app.post(ann, jpeg(2));
  await subscribe(app, ann, device);
  const tick = async (time) => { app.clock.now = perm(time); await app.notify(); };
  await tick('2026-12-09T19:59:00');
  await tick('2026-12-09T20:00:00');
  await tick('2026-12-09T21:00:00');
  assert.deepEqual(box.sent.map((p) => device.read(p.body).tag), ['streak']);
  assert.match(device.read(box.sent[0].body).body, /2 дня подряд/);
  await app.post(await at('2026-12-10T10:00:00', 'token-ann'), jpeg(3));
  await tick('2026-12-10T20:00:00');
  assert.equal(box.sent.length, 1);
});

test('the third push of a day is the last, and a switched-off kind stays silent', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2026-12-07T10:00:00', { pusher: box.pusher });
  const device = phone();
  await app.post(await at('2026-12-07T10:00:00', 'token-ann'), jpeg(1));
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(2));
  await subscribe(app, ann, device);
  await app.react(await at('2026-12-08T12:00:00', 'token-eve'), a, 'heart');
  const tick = async (time) => { app.clock.now = perm(time); await app.notify(); };
  await tick('2026-12-09T09:00:00');
  await say(app, await at('2026-12-09T11:00:00', 'token-bob'), a, 'раз');
  await tick('2026-12-09T11:01:00');
  await say(app, await at('2026-12-09T13:30:00', 'token-bob'), a, 'два');
  await tick('2026-12-09T13:31:00');
  await tick('2026-12-09T20:00:00');
  assert.deepEqual(box.sent.map((p) => device.read(p.body).tag), ['won', 'reactions', 'comments']);
  await settle(app, await at('2026-12-10T08:00:00', 'token-ann'), { push_comments: false });
  await say(app, await at('2026-12-10T11:00:00', 'token-bob'), a, 'три');
  await tick('2026-12-10T11:01:00');
  assert.equal(box.sent.length, 3);
});

test('replies and mentions come as their own push and can be switched off apart from comments', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { pusher: box.pusher });
  const device = phone();
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  await subscribe(app, ann, device);
  const theirs = await app.post(await at('2026-12-08T10:05:00', 'token-bob'), jpeg(1));
  const tick = async (time) => { app.clock.now = perm(time); await app.notify(); };
  await app.call('/api/food/comment', { body: { meal: theirs, text: '@Аня ты тут?', mentions: [101] }, session: await at('2026-12-08T11:00:00', 'token-eve') });
  await app.call('/api/food/comment', { body: { meal: theirs, text: '@Аня и ты', mentions: [101] }, session: await at('2026-12-08T11:10:00', 'token-bob') });
  await tick('2026-12-08T11:20:00');
  assert.deepEqual(box.sent.map((p) => device.read(p.body)).map((m) => [m.tag, m.title, m.body, m.url]), [['replies', 'Тебе ответили', '2 новых ответа к «Борщ»', `./#p${theirs}`]]);
  await settle(app, await at('2026-12-08T12:00:00', 'token-ann'), { push_replies: false });
  await app.call('/api/food/comment', { body: { meal: theirs, text: '@Аня ау', mentions: [101] }, session: await at('2026-12-08T13:00:00', 'token-eve') });
  await tick('2026-12-08T14:00:00');
  assert.equal(box.sent.length, 1);
});

test('several reactions come as one summary that opens the inbox when they touch several plates', async (t) => {
  const box = postbox();
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { pusher: box.pusher });
  const device = phone();
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1)), b = await app.post(ann, jpeg(2));
  await subscribe(app, ann, device);
  await app.react(await at('2026-12-08T11:00:00', 'token-bob'), a, 'fire');
  await app.react(await at('2026-12-08T11:01:00', 'token-eve'), b, 'pig');
  app.clock.now = perm('2026-12-08T11:05:00');
  await app.notify();
  assert.deepEqual(box.sent.map((p) => device.read(p.body)).map((m) => [m.tag, m.body, m.url]), [['reactions', '2 новые реакции', './#inbox']]);
});

test('an old database keeps everyone\'s comment choice for replies and starts the inbox read', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'food-'));
  const { DatabaseSync } = await import('node:sqlite');
  const old = new DatabaseSync(join(dir, 'food.db'));
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, seen INTEGER NOT NULL, push_comments INTEGER NOT NULL DEFAULT 1);
    INSERT INTO users (id, name, seen, push_comments) VALUES (101, 'Аня', 1, 0), (202, 'Боб', 1, 1);`);
  old.close();
  await serve(t, { dir });
  const db = new DatabaseSync(join(dir, 'food.db'));
  assert.deepEqual(db.prepare('SELECT id, push_replies, push_reactions, inbox_at FROM users ORDER BY id').all().map((r) => ({ ...r })), [
    { id: 101, push_replies: 0, push_reactions: 1, inbox_at: MONDAY },
    { id: 202, push_replies: 1, push_reactions: 1, inbox_at: MONDAY },
  ]);
  db.close();
});

test('a gone subscription is dropped, and an old win never reaches a new subscriber', async (t) => {
  const box = postbox(410);
  const { app, at } = await scene(t, '2026-12-01T10:00:00', { pusher: box.pusher });
  const a = await app.post(await at('2026-12-01T10:00:00', 'token-ann'), jpeg(1));
  await app.react(await at('2026-12-01T12:00:00', 'token-eve'), a, 'heart');
  const ann = await at('2026-12-09T10:00:00', 'token-ann');
  await subscribe(app, ann, phone());
  app.clock.now = perm('2026-12-09T20:00:00');
  await app.notify();
  assert.equal(box.sent.length, 0);
  await say(app, await at('2026-12-09T21:00:00', 'token-bob'), a, 'старьё');
  app.clock.now = perm('2026-12-09T21:01:00');
  await app.notify();
  await app.notify();
  assert.equal(box.sent.length, 1);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM pushes').get().n, 0);
  db.close();
});

test('the plate keeps the model\'s joke, shows it, and a fix writes a new one', async (t) => {
  const answers = [{ ...ESTIMATE, joke: '  Борщ без сметаны — бульон с амбициями  ' }, { ...CHICKEN, joke: 'Курица честнее свинины' }];
  const bodies = [];
  const fetcher = async (url, init) => { bodies.push(JSON.parse(init.body)); return reply(answers[bodies.length - 1])(); };
  const app = await serve(t, { fetcher });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  assert.equal((await app.feed(bob))[0].joke, 'Борщ без сметаны — бульон с амбициями');
  assert.equal((await app.fix(ann, id)).status, 200);
  assert.equal((await app.feed(bob))[0].joke, 'Курица честнее свинины');
  assert.equal(bodies[0].output_config.format.schema.required.includes('joke'), true);
});

test('a joke is cut at 140 characters and anything else becomes empty', () => {
  assert.equal(tidy({ ...ESTIMATE, joke: 'х'.repeat(300) }).joke.length, 140);
  assert.equal(tidy({ ...ESTIMATE, joke: 42 }).joke, '');
  assert.equal(tidy(ESTIMATE).joke, '');
});

test('the prompt roasts the food and never the person', () => {
  assert.match(SYSTEM, /joke/);
  assert.match(SYSTEM, /мат/);
  assert.match(SYSTEM, /не шути про тело, вес и внешность/i);
  assert.match(SYSTEM, /политик/);
  assert.deepEqual(SCHEMA.properties.joke, { type: 'string' });
});

test('comment ideas are three short lines at most, and anything else is dropped', () => {
  assert.deepEqual(tidy({ ...ESTIMATE, ideas: ['  Банан для приличия?  ', 42, '   ', 'х'.repeat(100), 'третья', 'четвёртая'] }).ideas, ['Банан для приличия?', 'х'.repeat(60), 'третья']);
  assert.deepEqual(tidy({ ...ESTIMATE, ideas: 'не список' }).ideas, []);
  assert.deepEqual(tidy(ESTIMATE).ideas, []);
});

test('the same model answer carries the comment ideas', () => {
  assert.match(SYSTEM, /ideas/);
  assert.deepEqual(SCHEMA.properties.ideas, { type: 'array', items: { type: 'string' } });
  assert.equal(SCHEMA.required.includes('ideas'), true);
});

test('friends get the plate\'s comment ideas, the author does not, and a fix writes new ones', async (t) => {
  const answers = [{ ...ESTIMATE, ideas: ['Борщ без сметаны?', 'Где хлеб?', 'Красиво налил'] }, { ...CHICKEN, ideas: ['Курица или свинина, решись'] }, ESTIMATE];
  let turn = 0;
  const app = await serve(t, { fetcher: async () => reply(answers[turn++])() });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const first = await (await app.upload(ann)).json();
  const id = first.id;
  assert.deepEqual(['ideas' in first, first.post.ideas], [false, []]);
  assert.deepEqual((await app.feed(bob))[0].ideas, ['Борщ без сметаны?', 'Где хлеб?', 'Красиво налил']);
  assert.deepEqual((await app.feed(ann))[0].ideas, []);
  const fixed = await app.fix(ann, id);
  assert.deepEqual([fixed.status, 'ideas' in await fixed.json()], [200, false]);
  assert.deepEqual((await (await app.call(`/api/food/post?id=${id}`, { session: bob })).json()).ideas, ['Курица или свинина, решись']);
  await app.post(ann, jpeg(8));
  assert.deepEqual((await app.feed(bob))[0].ideas, []);
});

test('everyone sees grams, calories per dish and macros, unless the author hides calories', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.post(ann);
  const theirs = (await app.feed(bob))[0];
  assert.deepEqual([theirs.dishes, theirs.macros, theirs.detail], [[{ name: 'Борщ', grams: 300, kcal: 180 }], { protein: 8, fat: 9, carbs: 15 }, undefined]);
  await settle(app, ann, { hide_kcal: true });
  const hidden = (await app.feed(bob))[0], own = (await app.feed(ann))[0];
  assert.deepEqual([hidden.dishes, hidden.macros, hidden.items], [null, null, ['Борщ']]);
  assert.deepEqual([own.dishes, own.macros], [[{ name: 'Борщ', grams: 300, kcal: 180 }], { protein: 8, fat: 9, carbs: 15 }]);
});

test('hidden calories also hide the week chart and the heavyweight badge from others', async (t) => {
  const app = await serve(t, { fetcher: reply({ ...ESTIMATE, kcal_min: 1500, kcal_max: 1700 }) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await app.post(ann);
  await settle(app, ann, { hide_kcal: true });
  const theirs = await (await app.call('/api/food/person?id=101', { session: bob })).json();
  assert.deepEqual([theirs.chart, theirs.badges.map((b) => b.code), theirs.streak], [undefined, [], { now: 1, best: 1 }]);
  const own = await (await app.call('/api/food/person?id=101', { session: ann })).json();
  assert.deepEqual([own.chart[0], own.badges.map((b) => b.code)], [1600, ['heavy']]);
});

test('forgetting closes the person\'s live votes, so coming back cannot vote twice', async (t) => {
  const app = await serve(t);
  const bob = await app.login('token-bob');
  const id = await app.post(bob);
  for (let round = 0; round < 3; round++) {
    const ann = await app.login('token-ann');
    await app.react(ann, id, 'heart');
    assert.equal((await app.feed(bob))[0].likes, 1);
    assert.equal((await app.call('/api/food/forget', { body: {}, session: ann })).status, 200);
    assert.equal((await app.feed(bob))[0].likes, 0);
  }
});

test('reactions are found by plate through an index, not by scanning every vote', async (t) => {
  const app = await serve(t);
  await app.login('token-ann');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  const plan = db.prepare('EXPLAIN QUERY PLAN SELECT count(*) FROM likes WHERE meal = ? AND at < ?').all(1, 2).map((r) => r.detail).join(' ');
  db.close();
  assert.match(plan, /USING (COVERING )?INDEX likes_meal/);
});

test('a plate whose author is gone never breaks the feed or the mayor', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  db.prepare("INSERT INTO meals (user, at, kcal, kcal_min, kcal_max, protein, fat, carbs, confidence, items, hash, media, published) VALUES (999, ?, 9000, 8000, 10000, 1, 1, 1, 'средняя', '[]', 'x', 'image/jpeg', 1)").run(perm('2026-12-08T11:00:00'));
  db.close();
  const page = await app.call('/api/food/feed', { session: await at('2026-12-15T10:00:00', 'token-bob') });
  assert.equal(page.status, 200);
  assert.equal((await page.json()).mayor.id, 101);
});

const block = (app, session, id) => app.call('/api/food/block', { body: { id }, session });
const unblock = (app, session, id) => app.call('/api/food/unblock', { body: { id }, session });

test('a blocked person disappears from the blocker\'s feed, stories, comments and links, and comes back after unblocking', async (t) => {
  const { app, at } = await scene(t, '2026-12-08T10:00:00');
  const a = await app.post(await at('2026-12-08T10:00:00', 'token-ann'), jpeg(1));
  const b = await app.post(await at('2026-12-08T11:00:00', 'token-bob'), jpeg(2));
  await say(app, await at('2026-12-08T11:30:00', 'token-bob'), a, 'гадость');
  await say(app, await at('2026-12-08T11:31:00', 'token-eve'), a, 'вкусно');
  const ann = await at('2026-12-08T12:00:00', 'token-ann');
  assert.equal((await block(app, ann, 202)).status, 200);
  const home = await (await app.call('/api/food/feed', { session: ann })).json();
  assert.deepEqual(home.meals.map((m) => m.id), [a]);
  assert.deepEqual(home.fresh.map((p) => p.id), [101]);
  assert.deepEqual(home.today.map((p) => p.id), [101]);
  assert.deepEqual((await thread(app, ann, a)).map((c) => c.text), ['вкусно']);
  assert.equal(home.meals[0].comments, 1);
  assert.equal((await app.call(`/api/food/post?id=${b}`, { session: ann })).status, 404);
  const person = await (await app.call('/api/food/person?id=202', { session: ann })).json();
  assert.deepEqual([person.blocked, person.meals], [true, []]);
  assert.deepEqual((await app.feed(await at('2026-12-08T12:01:00', 'token-eve'))).map((m) => m.id), [b, a]);
  assert.equal((await unblock(app, ann, 202)).status, 200);
  assert.deepEqual((await app.feed(ann)).map((m) => m.id), [b, a]);
});

test('blocking needs another real person, and the blocked list says who', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann');
  await app.login('token-bob');
  assert.equal((await block(app, ann, 101)).status, 400);
  assert.equal((await block(app, ann, 999)).status, 404);
  const { people } = await (await block(app, ann, 202)).json();
  assert.deepEqual(people.map(({ id, name }) => ({ id, name })), [{ id: 202, name: 'Боб' }]);
  assert.match(people[0].avatar, AVATAR);
  assert.deepEqual((await (await app.call('/api/food/blocked', { session: ann })).json()).people.map((p) => p.id), [202]);
  assert.deepEqual((await (await unblock(app, ann, 202)).json()).people, []);
});

test('a report reaches the admin chat with what was reported, and so does a message to the author', async (t) => {
  const told = [];
  const telegram = async (method, body) => {
    if (method === 'sendMessage') { told.push(body); return { ok: true }; }
    return { ok: true, result: { status: [101, 202].includes(body.user_id) ? 'member' : 'left' } };
  };
  const app = await serve(t, { telegram, adminChat: '42' });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(ann);
  await say(app, bob, id, 'ты дебил');
  const [c] = await thread(app, ann, id);
  assert.equal((await app.call('/api/food/report', { body: { meal: id }, session: bob })).status, 200);
  assert.equal((await app.call('/api/food/report', { body: { comment: c.id, text: 'оскорбление' }, session: ann })).status, 200);
  assert.equal((await app.call('/api/food/report', { body: { text: 'добавьте тёмную тему' }, session: ann })).status, 200);
  assert.deepEqual(told.map((m) => m.chat_id), ['42', '42', '42']);
  assert.match(told[0].text, new RegExp(`Боб.*тарелк.*${id}.*Аня`, 's'));
  assert.match(told[1].text, /Аня.*Боб.*ты дебил.*оскорбление/s);
  assert.match(told[2].text, /Аня.*добавьте тёмную тему/s);
});

test('a report takes one target or a message, and at most twenty a day', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann');
  const id = await app.post(ann);
  const report = (body) => app.call('/api/food/report', { body, session: ann });
  for (const body of [{}, { meal: id, comment: 1 }, { meal: 999 }, { comment: 999 }, { text: '' }, { text: 'х'.repeat(501) }]) {
    assert.ok([400, 404].includes((await report(body)).status), JSON.stringify(body).slice(0, 40));
  }
  for (let i = 0; i < 20; i += 1) assert.equal((await report({ meal: id })).status, 200);
  assert.equal((await report({ meal: id })).status, 429);
});

const apnsBox = (status = 200, reason) => {
  const sent = [];
  const apns = async (device, message) => { sent.push({ device, message }); return { status, reason }; };
  return { sent, apns };
};
const TOKEN = 'ab'.repeat(32);

test('a native phone registers its token and gets the same pushes, and a dead token is dropped', async (t) => {
  const box = apnsBox();
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { apns: box.apns });
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  for (const token of ['xyz', 'AB'.repeat(32), 'a'.repeat(63), 'a'.repeat(202)]) {
    assert.equal((await app.call('/api/food/apns', { body: { token, sandbox: false }, session: ann })).status, 400, token);
  }
  assert.equal((await app.call('/api/food/apns', { body: { token: TOKEN, sandbox: true }, session: ann })).status, 200);
  await say(app, await at('2026-12-08T12:00:00', 'token-bob'), a, 'ого');
  app.clock.now = perm('2026-12-08T12:05:00');
  await app.notify();
  assert.equal(box.sent.length, 1);
  assert.deepEqual(box.sent[0].device, { token: TOKEN, sandbox: true });
  assert.deepEqual([box.sent[0].message.title, box.sent[0].message.url], ['Комментарии', `./#p${a}`]);
  const dead = apnsBox(410, 'Unregistered');
  const { app: other, at: then } = await scene(t, '2026-12-08T10:00:00', { apns: dead.apns });
  const bob = await then('2026-12-08T10:00:00', 'token-bob');
  const b = await other.post(bob, jpeg(2));
  await other.call('/api/food/apns', { body: { token: TOKEN, sandbox: false }, session: bob });
  await say(other, await then('2026-12-08T12:00:00', 'token-ann'), b, 'ого');
  other.clock.now = perm('2026-12-08T12:05:00');
  await other.notify();
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(other.dir, 'food.db'));
  assert.equal(db.prepare('SELECT count(*) AS n FROM apns').get().n, 0);
  db.close();
  assert.equal((await app.call('/api/food/unapns', { body: { token: TOKEN }, session: ann })).status, 200);
});

test('comments from a blocked person are never pushed', async (t) => {
  const box = apnsBox();
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { apns: box.apns });
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  await app.call('/api/food/apns', { body: { token: TOKEN, sandbox: false }, session: ann });
  const bob = await at('2026-12-08T11:00:00', 'token-bob');
  assert.equal((await block(app, ann, 202)).status, 200);
  await say(app, await at('2026-12-08T12:00:00', 'token-bob'), a, 'ого');
  await say(app, await at('2026-12-08T12:01:00', 'token-eve'), a, 'вкусно');
  app.clock.now = perm('2026-12-08T12:05:00');
  await app.notify();
  assert.equal(box.sent.length, 1);
  assert.match(box.sent[0].message.body, /^1 новый комментарий/);
  assert.ok(bob);
});

test('forgetting also removes the person\'s phones, blocks and reports', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  const id = await app.post(bob);
  await app.call('/api/food/apns', { body: { token: TOKEN, sandbox: false }, session: ann });
  await block(app, ann, 202);
  await block(app, bob, 101);
  await app.call('/api/food/report', { body: { meal: id }, session: ann });
  assert.equal((await app.call('/api/food/forget', { body: {}, session: ann })).status, 200);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(app.dir, 'food.db'));
  for (const [table, column] of [['apns', 'user'], ['blocks', 'user'], ['reports', 'user']]) {
    assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column} = 101`).get().n, 0, `${table}.${column}`);
  }
  db.close();
});

test('the reviewer code signs in a reviewer who passes the channel check, and nothing else does', async (t) => {
  const code = 'apple-review-0123456789';
  const app = await serve(t, { reviewCode: code });
  const res = await app.call('/api/food/login', { body: { review: code } });
  const body = await res.json();
  assert.deepEqual([res.status, body.eligible], [200, 'ok']);
  assert.equal((await app.call('/api/food/feed', { session: body.session })).status, 200);
  assert.equal((await app.call('/api/food/login', { body: { review: 'apple-review-0123456788' } })).status, 401);
  const closed = await serve(t);
  assert.equal((await closed.call('/api/food/login', { body: { review: '' } })).status, 401);
  const short = await serve(t, { reviewCode: 'short' });
  assert.equal((await short.call('/api/food/login', { body: { review: 'short' } })).status, 401);
});

test('the prompt and the pushes never name the town', async (t) => {
  assert.match(SYSTEM, /не называй фамилий и городов/);
  const box = apnsBox();
  const { app, at } = await scene(t, '2026-12-07T10:00:00', { apns: box.apns });
  const ann = await at('2026-12-07T10:00:00', 'token-ann');
  await app.post(ann, jpeg(1));
  await app.call('/api/food/apns', { body: { token: TOKEN, sandbox: false }, session: ann });
  app.clock.now = perm('2026-12-14T10:00:00');
  await app.notify();
  assert.equal(box.sent.length, 1);
  assert.equal(box.sent[0].message.body, 'Ты — мэр недели: съел больше всех за неделю.');
});

test('the admin may delete anyone\'s plate and comment from the app, others may not', async (t) => {
  const app = await serve(t, { adminChat: '303', members: new Set([101, 202, 303]) });
  const ann = await app.login('token-ann'), bob = await app.login('token-bob'), eve = await app.login('token-eve');
  const id = await app.post(ann);
  await say(app, bob, id, 'ты дебил');
  const [c] = await thread(app, eve, id);
  assert.deepEqual([c.removable, (await app.feed(eve))[0].removable, (await app.feed(bob))[0].removable], [true, true, false]);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: bob })).status, 404);
  assert.equal((await app.call('/api/food/uncomment', { body: { id: c.id }, session: eve })).status, 200);
  assert.equal((await app.call('/api/food/delete', { body: { id }, session: eve })).status, 200);
  assert.deepEqual(await app.feed(ann), []);
});

test('the website and the iPhone get the same mayor push', async (t) => {
  const box = postbox(), phones = apnsBox();
  const { app, at } = await scene(t, '2026-12-07T10:00:00', { pusher: box.pusher, apns: phones.apns });
  const device = phone();
  const ann = await at('2026-12-07T10:00:00', 'token-ann');
  await app.post(ann, jpeg(1));
  await subscribe(app, ann, device);
  await app.call('/api/food/apns', { body: { token: TOKEN, sandbox: false }, session: ann });
  app.clock.now = perm('2026-12-14T10:00:00');
  await app.notify();
  assert.deepEqual(device.read(box.sent[0].body), phones.sent[0].message);
  assert.match(phones.sent[0].message.body, /мэр недели/);
});

test('a report Telegram refuses to deliver is logged, not lost silently', async (t) => {
  const logs = [];
  const telegram = async (method, body) => (method === 'sendMessage'
    ? { ok: false, description: 'Forbidden: bot can\'t initiate conversation with a user' }
    : { ok: true, result: { status: [101, 202].includes(body.user_id) ? 'member' : 'left' } });
  const app = await serve(t, { telegram, adminChat: '42', logger: (line) => logs.push(line) });
  const ann = await app.login('token-ann');
  assert.equal((await app.call('/api/food/report', { body: { text: 'привет' }, session: ann })).status, 200);
  await new Promise((done) => setImmediate(done));
  assert.ok(logs.some((line) => /admin message refused: Forbidden/.test(line)), logs.join('\n'));
});

test('a blocked person who deletes their data and comes back stays blocked', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann'), bob = await app.login('token-bob');
  await block(app, ann, 202);
  assert.equal((await app.call('/api/food/forget', { body: {}, session: bob })).status, 200);
  const again = await app.login('token-bob');
  await app.post(again);
  assert.deepEqual(await app.feed(ann), []);
  assert.deepEqual((await (await app.call('/api/food/blocked', { session: ann })).json()).people.map((p) => p.id), [202]);
});

test('an iPhone push Apple rejects is retried on the next tick, not marked as sent', async (t) => {
  const answers = [{ status: 403, reason: 'InvalidProviderToken' }, { status: 0 }, { status: 200 }];
  const sent = [];
  const apns = async (device, message) => { sent.push(message); return answers.shift(); };
  const { app, at } = await scene(t, '2026-12-08T10:00:00', { apns });
  const ann = await at('2026-12-08T10:00:00', 'token-ann');
  const a = await app.post(ann, jpeg(1));
  await app.call('/api/food/apns', { body: { token: TOKEN, sandbox: false }, session: ann });
  await say(app, await at('2026-12-08T12:00:00', 'token-bob'), a, 'ого');
  for (const time of ['2026-12-08T12:05:00', '2026-12-08T12:06:00', '2026-12-08T12:07:00', '2026-12-08T12:08:00']) {
    app.clock.now = perm(time);
    await app.notify();
  }
  assert.equal(sent.length, 3);
});

test('the reviewer is turned away without asking Telegram once the code is gone', async (t) => {
  const code = 'apple-review-0123456789';
  const asked = [];
  const telegram = async (method, body) => {
    if (method === 'getChatMember') asked.push(body.user_id);
    return { ok: true, result: { status: 'member' } };
  };
  const open = await serve(t, { reviewCode: code, telegram });
  const session = (await (await open.call('/api/food/login', { body: { review: code } })).json()).session;
  const closed = await serve(t, { dir: open.dir, clock: open.clock, telegram });
  assert.equal((await closed.call('/api/food/feed', { session })).status, 403);
  assert.deepEqual(asked, []);
});

const BOT_TOKEN = '9137358066:test-secret';
const browserSecret = () => randomBytes(32).toString('base64url');
const botLogin = async (t, options = {}) => {
  const told = [];
  const members = options.members || new Set([101, 202]);
  const telegram = async (method, body) => {
    if (method === 'sendMessage') { told.push(body); return { ok: options.deliver !== false }; }
    if (method === 'getMe') return { ok: true, result: { username: 'kal_test_bot' } };
    return { ok: true, result: { status: members.has(body.user_id) ? 'member' : 'left' } };
  };
  const app = await serve(t, { telegram, ...options });
  const handoff = (raw, header) => fetch(`${app.url}/api/food/bot/start`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kal-handoff': header }, body: raw });
  const started = (secret, user, { name = 'Аня Т', token = BOT_TOKEN, at = app.clock.now, stamp = app.clock.now } = {}) => {
    const raw = JSON.stringify({ challenge: challengeOf(secret), user, name, at });
    return handoff(raw, signHandoff(token, raw, stamp));
  };
  const codeOf = (user) => /\b(\d{6})\b/.exec(told.filter((m) => m.chat_id === user).at(-1)?.text || '')?.[1];
  const enter = (secret, code) => app.call('/api/food/bot/login', { body: { secret, code } });
  return { app, told, handoff, started, codeOf, enter };
};

test('a code from the bot signs in the browser that started, once, into the same account as the web login', async (t) => {
  const { app, told, started, codeOf, enter } = await botLogin(t);
  const web = await app.login('token-ann');
  const plate = await app.post(web);
  const secret = browserSecret();
  assert.equal((await started(secret, 101)).status, 200);
  assert.deepEqual(told.map((m) => m.chat_id), [101]);
  assert.match(told[0].text, /^Код для входа в КАЛории: \d{6}\n/);
  assert.doesNotMatch(told[0].text, /Добрянк/);
  const res = await enter(secret, codeOf(101));
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual([body.id, body.name, body.eligible, AVATAR.test(body.avatar)], [101, 'Аня Т', 'ok', true]);
  assert.match(body.session, /^101\.\d+\.[\w-]{43}$/);
  const mine = (await app.feed(body.session)).find((m) => m.id === plate);
  assert.equal(mine.mine, true);
  assert.equal((await app.call('/api/food/feed', { session: web })).status, 200);
  const replay = await enter(secret, codeOf(101));
  assert.equal(replay.status, 401);
  assert.match((await replay.json()).error, /устарел/);
});

test('a code works only in the browser that started that login, and only for five minutes after Start', async (t) => {
  const { app, started, codeOf, enter } = await botLogin(t);
  const ann = browserSecret(), bob = browserSecret(), late = browserSecret();
  await started(ann, 101);
  const annCode = codeOf(101);
  assert.equal((await enter(bob, annCode)).status, 401);
  await started(bob, 202);
  if (codeOf(202) !== annCode) assert.equal((await enter(bob, annCode)).status, 401);
  await started(late, 202);
  app.clock.now += 5 * 60_000 - 1000;
  assert.equal((await enter(ann, annCode)).status, 200);
  app.clock.now += 2000;
  assert.equal((await enter(late, codeOf(202))).status, 401);
  assert.equal((await enter(bob, codeOf(202))).status, 401);
});

test('five wrong codes burn the login, and a code typed with spaces still counts', async (t) => {
  const { started, codeOf, enter } = await botLogin(t);
  const secret = browserSecret();
  await started(secret, 101);
  const code = codeOf(101), wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) assert.match((await (await enter(secret, wrong)).json()).error, /Проверь цифры/);
  assert.match((await (await enter(secret, wrong)).json()).error, /пять раз/);
  assert.equal((await enter(secret, code)).status, 401);
  const spaced = browserSecret();
  await started(spaced, 202);
  assert.equal((await enter(spaced, `${codeOf(202).slice(0, 3)} ${codeOf(202).slice(3)}`)).status, 200);
  for (const bad of [{ secret: 'short', code }, { secret: null, code }, { secret: browserSecret(), code }, {}]) {
    assert.equal((await enter(bad.secret, bad.code)).status, 401);
  }
});

test('a non-subscriber signed in through the bot is still turned away by the channel check', async (t) => {
  const { app, started, codeOf, enter } = await botLogin(t);
  const secret = browserSecret();
  await started(secret, 303, { name: 'Ева' });
  const body = await (await enter(secret, codeOf(303))).json();
  assert.equal(body.eligible, 'not_subscribed');
  assert.equal((await app.call('/api/food/feed', { session: body.session })).status, 403);
  assert.equal((await app.upload(body.session)).status, 403);
});

test('only the bot can tie a Telegram account to a login, and the browser cannot name one', async (t) => {
  const { app, told, handoff, started, enter } = await botLogin(t);
  const secret = browserSecret();
  assert.equal((await started(secret, 101, { token: '9137358066:someone-else' })).status, 403);
  assert.equal((await started(secret, 101, { stamp: app.clock.now - 61_000 })).status, 403);
  assert.equal((await started(secret, 101, { stamp: app.clock.now + 61_000 })).status, 403);
  const raw = JSON.stringify({ challenge: challengeOf(secret), user: 101, name: 'Аня', at: app.clock.now });
  const swapped = JSON.stringify({ challenge: challengeOf(secret), user: 202, name: 'Аня', at: app.clock.now });
  assert.equal((await handoff(swapped, signHandoff(BOT_TOKEN, raw, app.clock.now))).status, 403);
  assert.equal((await handoff(raw, '')).status, 403);
  assert.equal((await started(secret, 1_000_000_000_000)).status, 400);
  assert.equal((await started(secret, 101, { at: app.clock.now - 5 * 60_000 - 1 })).status, 200);
  assert.deepEqual(told, []);
  assert.equal((await app.call('/api/food/bot/login', { body: { secret, code: '123456', user: 101, id: 101 } })).status, 401);
  assert.equal((await enter(secret, '123456')).status, 401);
});

test('a repeated Start resends the same code and never hands the login to someone else', async (t) => {
  const { told, started, codeOf, enter } = await botLogin(t);
  const secret = browserSecret();
  await started(secret, 101);
  await started(secret, 101);
  assert.equal(told.length, 2);
  assert.equal(told[0].text, told[1].text);
  await started(secret, 202);
  assert.match(told.at(-1).text, /другой аккаунт/);
  assert.equal(told.at(-1).chat_id, 202);
  const body = await (await enter(secret, codeOf(101))).json();
  assert.equal(body.id, 101);
});

test('one person holds at most three live codes, and Telegram failing to deliver is reported to the bot', async (t) => {
  const { app, told, started, codeOf, enter } = await botLogin(t);
  for (let i = 0; i < 3; i++) assert.equal((await started(browserSecret(), 101)).status, 200);
  const fourth = browserSecret();
  await started(fourth, 101);
  assert.match(told.at(-1).text, /Слишком много кодов/);
  assert.equal((await enter(fourth, '000000')).status, 401);
  app.clock.now += 5 * 60_000 + 1;
  const fresh = browserSecret();
  await started(fresh, 101);
  assert.equal((await enter(fresh, codeOf(101))).status, 200);
  const mute = await botLogin(t, { deliver: false });
  assert.equal((await mute.started(browserSecret(), 101)).status, 502);
});

test('the config names the bot once Telegram has said its username', async (t) => {
  const { app } = await botLogin(t);
  assert.equal((await (await app.call('/api/food/config')).json()).bot, 'kal_test_bot');
  const plain = await serve(t);
  assert.equal('bot' in (await (await plain.call('/api/food/config')).json()), false);
});

const visitsOf = async (dir, user) => {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(dir, 'food.db'));
  const rows = db.prepare('SELECT day, what, app, n FROM visits WHERE user = ? ORDER BY day, what, app').all(user).map((r) => ({ ...r }));
  db.close();
  return rows;
};

test('each request leaves one row per person, day, route and app, repeats only count up, and the day turns at midnight in Perm', async (t) => {
  const clock = { now: Date.parse('2026-12-07T23:58:00+05:00') };
  const app = await serve(t, { clock });
  const ann = await app.login('token-ann');
  for (const path of ['/api/food/feed?app=v2-home', '/api/food/feed?app=v2-home', '/api/food/inbox?app=v2-home', '/api/food/feed', '/api/food/feed?app=v9-moon', '/api/food/person?id=101&app=v1-tab']) {
    assert.equal((await app.call(path, { session: ann })).status, 200, path);
  }
  assert.equal((await app.call('/api/food/feed?app=v1-home')).status, 401);
  clock.now = Date.parse('2026-12-08T00:01:00+05:00');
  await app.call('/api/food/feed?app=v2-home', { session: ann });
  const monday = Date.parse('2026-12-07T00:00:00+05:00'), tuesday = Date.parse('2026-12-08T00:00:00+05:00');
  assert.deepEqual(await visitsOf(app.dir, 101), [
    { day: monday, what: 'feed', app: '', n: 2 },
    { day: monday, what: 'feed', app: 'v2-home', n: 2 },
    { day: monday, what: 'inbox', app: 'v2-home', n: 1 },
    { day: monday, what: 'person', app: 'v1-tab', n: 1 },
    { day: tuesday, what: 'feed', app: 'v2-home', n: 1 },
  ]);
});

test('model calls keep their kind, plate, cost and time, and lose the person after two days', async (t) => {
  const app = await serve(t);
  const ann = await app.login('token-ann');
  const id = await app.post(ann, jpeg(1));
  assert.equal((await app.fix(ann, id)).status, 200);
  const { DatabaseSync } = await import('node:sqlite');
  const rows = () => {
    const db = new DatabaseSync(join(app.dir, 'food.db'));
    const all = db.prepare('SELECT user, kind, meal, cost, ms FROM attempts ORDER BY id').all().map((r) => ({ ...r }));
    db.close();
    return all;
  };
  assert.deepEqual(rows(), [{ user: 101, kind: 'estimate', meal: id, cost: 0.009, ms: 0 }, { user: 101, kind: 'fix', meal: id, cost: 0.009, ms: 0 }]);
  app.clock.now += 3 * 24 * 3600_000;
  app.prune();
  assert.deepEqual(rows().map((r) => [r.user, r.kind]), [[0, 'estimate'], [0, 'fix']]);
});
