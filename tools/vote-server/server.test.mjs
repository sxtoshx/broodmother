import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../food-server/server.mjs';
import { challengeOf } from '../bot-login.mjs';

const BOT_TOKEN = '9137358066:test-secret';
const BOT_ID = '9137358066';
const CHANNEL = '-1001116526117';
const MEMBERS = new Set([101, 102]);

const listen = async (t, handler) => {
  const server = createServer(handler);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => { server.closeAllConnections(); server.close(done); }));
  return `http://127.0.0.1:${server.address().port}`;
};
const freePort = async () => {
  const probe = createServer();
  await new Promise((done) => probe.listen(0, '127.0.0.1', done));
  const { port } = probe.address();
  await new Promise((done) => probe.close(done));
  return port;
};
const readJson = (req) => new Promise((done) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => done(raw ? JSON.parse(raw) : {}));
});
const until = async (check, what) => {
  for (let i = 0; i < 100; i++) {
    const value = check();
    if (value) return value;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`timed out waiting for ${what}`);
};

const fakeTelegram = (t) => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const updates = [], told = [];
  const idToken = (claims) => {
    const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const head = part({ alg: 'RS256', kid: 'test', typ: 'JWT' });
    const body = part({ iss: 'https://oauth.telegram.org', aud: BOT_ID, exp: Math.floor(Date.now() / 1000) + 3600, ...claims });
    return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
  };
  const reply = (res, body) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  return {
    updates, told, idToken,
    url: listen(t, async (req, res) => {
      if (req.url === '/jwks.json') return reply(res, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256' }] });
      const method = req.url.split('/').pop(), body = await readJson(req);
      if (!req.url.startsWith(`/bot${BOT_TOKEN}/`)) return reply(res, { ok: false });
      if (method === 'getMe') return reply(res, { ok: true, result: { username: 'kal_test_bot' } });
      if (method === 'getChatMember') return reply(res, { ok: true, result: { status: MEMBERS.has(body.user_id) ? 'member' : 'left' } });
      if (method === 'sendMessage') { told.push(body); return reply(res, { ok: true }); }
      if (method === 'getUpdates') {
        await new Promise((done) => setTimeout(done, 30));
        return reply(res, { ok: true, result: updates.filter((u) => u.update_id >= (body.offset || 0)) });
      }
      reply(res, { ok: false });
    }),
  };
};

const foodApp = (t) => {
  const told = [];
  const dir = mkdtempSync(join(tmpdir(), 'vote-food-'));
  const app = createApp({
    botToken: BOT_TOKEN, channelId: CHANNEL, file: join(dir, 'food.db'), photos: join(dir, 'photos'),
    verify: async () => null, logger: () => {},
    telegram: async (method, body) => {
      if (method === 'sendMessage') { told.push(body); return { ok: true }; }
      return { ok: true, result: { status: MEMBERS.has(body.user_id) ? 'member' : 'left' } };
    },
  });
  t.after(() => app.close());
  return { told, url: listen(t, app.handle) };
};

const voteServer = async (t, env) => {
  const port = await freePort();
  const now = Date.now();
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'tools/vote-server/server.mjs'], {
    env: {
      PATH: process.env.PATH, PORT: String(port), BOT_TOKEN, CHANNEL_ID: CHANNEL,
      VOTE_START: new Date(now - 60_000).toISOString(), VOTE_END: new Date(now + 3600_000).toISOString(),
      VOTE_CUTOFF: new Date(now + 3600_000).toISOString(), VOTE_DB: join(mkdtempSync(join(tmpdir(), 'vote-')), 'vote.db'), ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  t.after(() => child.kill());
  const url = `http://127.0.0.1:${port}`;
  await until(() => /vote on :/.test(output), `the vote server to start:\n${output}`);
  return { url, output: () => output };
};

const update = (id, from, text) => ({
  update_id: id,
  message: { message_id: id, date: Math.floor(Date.now() / 1000), chat: { id: from, type: 'private' }, from: { id: from, is_bot: false, first_name: 'Аня' }, text },
});

test('the bot still answers Start and the vote still works, while a login Start goes to КАЛории and signs the browser in', async (t) => {
  const telegram = fakeTelegram(t), food = foodApp(t);
  const tgUrl = await telegram.url, foodUrl = await food.url;
  const vote = await voteServer(t, { TG_API: tgUrl, JWKS_URL: `${tgUrl}/jwks.json`, FOOD_API: `${foodUrl}/api/food/` });

  const secret = randomBytes(32).toString('base64url');
  telegram.updates.push(update(1, 101, `/start kal_${challengeOf(secret)}`), update(2, 102, '/start'));
  const [coded] = await until(() => food.told.length && food.told, 'КАЛории to send the code');
  const election = await until(() => telegram.told.find((m) => m.chat_id === 102), 'the election reply');
  assert.match(election.text, /Перевыборы названия репа/);
  assert.equal(coded.chat_id, 101);
  assert.equal(telegram.told.some((m) => m.chat_id === 101), false);

  const code = /\b(\d{6})\b/.exec(coded.text)[1];
  const login = await fetch(`${foodUrl}/api/food/bot/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret, code }) });
  const signed = await login.json();
  assert.equal(login.status, 200);
  assert.deepEqual([signed.id, signed.name, signed.eligible], [101, 'Аня', 'ok']);

  const web = await (await fetch(`${vote.url}/api/login`, { method: 'POST', body: JSON.stringify({ id_token: telegram.idToken({ id: '101', name: 'Аня' }) }) })).json();
  assert.match(web.session, /^101\./);
  const auth = { authorization: `Session ${web.session}` };
  const before = await (await fetch(`${vote.url}/api/state`, { headers: auth })).json();
  assert.deepEqual([before.eligible, before.bot], ['ok', 'kal_test_bot']);
  const voted = await fetch(`${vote.url}/api/vote`, { method: 'POST', headers: auth, body: JSON.stringify({ round: 1, match: 0, side: 1 }) });
  assert.equal(voted.status, 200);
  const after = await (await fetch(`${vote.url}/api/state`, { headers: auth })).json();
  assert.deepEqual([after.tally, after.mine], [[[1, 0, 1, 1]], [[1, 0, 1]]]);
  assert.equal((await fetch(`${vote.url}/api/login`, { method: 'POST', body: JSON.stringify({ id_token: 'forged' }) })).status, 401);
  const rename = await (await fetch(`${vote.url}/api/rename/state`)).json();
  assert.deepEqual(['proposalStart', 'start', 'round', 'field'].map((key) => key in rename), [true, true, true, true]);
  assert.doesNotMatch(vote.output(), new RegExp(`${secret}|${code}`));
});

test('without a КАЛории address a login Start gets the usual election reply', async (t) => {
  const telegram = fakeTelegram(t);
  const tgUrl = await telegram.url;
  await voteServer(t, { TG_API: tgUrl, JWKS_URL: `${tgUrl}/jwks.json` });
  telegram.updates.push(update(1, 101, `/start kal_${challengeOf('x')}`));
  const reply = await until(() => telegram.told.find((m) => m.chat_id === 101), 'the election reply');
  assert.match(reply.text, /Перевыборы названия репа/);
});
