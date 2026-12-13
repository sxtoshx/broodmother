import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http2';
import { generateKeyPairSync, verify } from 'node:crypto';
import { apnsJwt, apnsPayload, apnsSender } from './apns.mjs';

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), publicKey };
};
const part = (s) => JSON.parse(Buffer.from(s, 'base64url'));

test('the provider token is an ES256 JWT from the team, signed by the .p8 key', () => {
  const { key, publicKey } = pair();
  const now = Date.parse('2026-12-13T10:00:00Z');
  const [head, claims, signature] = apnsJwt({ key, keyId: 'ABC123DEFG', teamId: 'TEAM123456' }, now).split('.');
  assert.deepEqual(part(head), { alg: 'ES256', kid: 'ABC123DEFG' });
  assert.deepEqual(part(claims), { iss: 'TEAM123456', iat: now / 1000 });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
});

test('the payload is a titled alert with sound, grouped by kind, and keeps the link', () => {
  assert.deepEqual(JSON.parse(apnsPayload({ title: 'Комментарии', body: '2 новых комментария', url: './#p7', tag: 'comments' })), {
    aps: { alert: { title: 'Комментарии', body: '2 новых комментария' }, sound: 'default', 'thread-id': 'comments' },
    url: './#p7',
  });
});

const apple = async (t, answers) => {
  const seen = [];
  const server = createServer();
  server.on('stream', (stream, headers) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => {
      seen.push({ headers, body: JSON.parse(Buffer.concat(chunks)) });
      const [status, reason] = answers.shift() || [200];
      stream.respond({ ':status': status, 'content-type': 'application/json' });
      stream.end(reason ? JSON.stringify({ reason }) : '');
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  return { seen, origin: `http://127.0.0.1:${server.address().port}` };
};

test('a push goes over HTTP/2 to the right host with the token, topic and kind, and the answer comes back', async (t) => {
  const production = await apple(t, [[200], [410, 'Unregistered']]);
  const sandbox = await apple(t, [[400, 'BadDeviceToken']]);
  const clock = { now: Date.parse('2026-12-13T10:00:00Z') };
  const send = apnsSender({ ...pair(), keyId: 'ABC123DEFG', teamId: 'TEAM123456', topic: 'ru.broodmother.kalorii', origins: { production: production.origin, sandbox: sandbox.origin }, now: () => clock.now });
  const message = { title: 'Победа!', body: 'Твоя тарелка — блюдо дня.', url: './#p3', tag: 'won' };
  assert.deepEqual(await send({ token: 'ab'.repeat(32), sandbox: false }, message), { status: 200, reason: undefined });
  clock.now += 30 * 60_000;
  assert.deepEqual(await send({ token: 'cd'.repeat(32), sandbox: false }, message), { status: 410, reason: 'Unregistered' });
  assert.deepEqual(await send({ token: 'ef'.repeat(32), sandbox: true }, message), { status: 400, reason: 'BadDeviceToken' });
  const [first, second] = production.seen;
  assert.equal(first.headers[':path'], `/3/device/${'ab'.repeat(32)}`);
  assert.deepEqual([first.headers['apns-topic'], first.headers['apns-push-type'], first.headers['apns-collapse-id']], ['ru.broodmother.kalorii', 'alert', 'won']);
  assert.match(first.headers.authorization, /^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  assert.equal(second.headers.authorization, first.headers.authorization);
  assert.equal(first.body.aps.alert.title, 'Победа!');
  assert.equal(sandbox.seen.length, 1);
});

test('the provider token is renewed after forty minutes, never on every push', async (t) => {
  const production = await apple(t, [[200], [200], [200]]);
  const clock = { now: Date.parse('2026-12-13T10:00:00Z') };
  const send = apnsSender({ ...pair(), keyId: 'ABC123DEFG', teamId: 'TEAM123456', topic: 'ru.broodmother.kalorii', origins: { production: production.origin, sandbox: production.origin }, now: () => clock.now });
  const message = { title: 'x', body: 'y', url: './', tag: 'streak' };
  await send({ token: 'ab'.repeat(32), sandbox: false }, message);
  clock.now += 39 * 60_000;
  await send({ token: 'ab'.repeat(32), sandbox: false }, message);
  clock.now += 2 * 60_000;
  await send({ token: 'ab'.repeat(32), sandbox: false }, message);
  const tokens = production.seen.map((s) => s.headers.authorization);
  assert.equal(tokens[0], tokens[1]);
  assert.notEqual(tokens[1], tokens[2]);
});

test('a silent Apple server fails the push in time and the connection is torn down', async (t) => {
  const server = createServer();
  const closed = new Promise((done) => server.on('session', (session) => session.on('close', done)));
  server.on('stream', () => {});
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const send = apnsSender({ ...pair(), keyId: 'ABC123DEFG', teamId: 'TEAM123456', topic: 'ru.broodmother.kalorii', origins: { production: origin, sandbox: origin }, timeout: 300 });
  await assert.rejects(send({ token: 'ab'.repeat(32), sandbox: false }, { title: 'x', body: 'y', url: './', tag: 'won' }), /timeout/);
  await Promise.race([closed, new Promise((_, fail) => setTimeout(() => fail(new Error('connection left open')), 2000))]);
});
