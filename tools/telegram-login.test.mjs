import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { telegramVerifier } from './telegram-login.mjs';

const BOT = '9137358066';
const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'oidc-1', alg: 'RS256' };
const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (claims = {}) => {
  const head = enc({ alg: 'RS256', kid: 'oidc-1', typ: 'JWT' });
  const body = enc({ iss: 'https://oauth.telegram.org', aud: BOT, exp: Math.floor(Date.now() / 1000) + 600, id: '42', name: 'Аня', ...claims });
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), pair.privateKey).toString('base64url')}`;
};

test('a valid token signed by a published key is accepted', async () => {
  const verify = telegramVerifier({ botId: BOT, jwks: async () => ({ keys: [jwk] }), log: () => {} });
  assert.equal((await verify(token())).id, 42);
});

test('one failed key download does not lock everybody out: the next login fetches the keys again', async () => {
  const lines = [];
  let calls = 0;
  const jwks = async () => {
    calls += 1;
    if (calls <= 2) throw new Error('socket hang up');
    return { keys: [jwk] };
  };
  const verify = telegramVerifier({ botId: BOT, jwks, log: (s) => lines.push(s) });
  await assert.rejects(verify(token()));
  assert.equal((await verify(token())).id, 42);
  assert.ok(lines.some((s) => /socket hang up/.test(s)), 'the download failure is logged');
});

test('a single hiccup is retried within the same login', async () => {
  let calls = 0;
  const jwks = async () => {
    calls += 1;
    if (calls === 1) throw new Error('socket hang up');
    return { keys: [jwk] };
  };
  const verify = telegramVerifier({ botId: BOT, jwks, log: () => {} });
  assert.equal((await verify(token())).id, 42);
  assert.equal(calls, 2);
});

test('logins at the same moment share one download', async () => {
  let calls = 0;
  const jwks = async () => {
    calls += 1;
    await new Promise((done) => setTimeout(done, 20));
    return { keys: [jwk] };
  };
  const verify = telegramVerifier({ botId: BOT, jwks, log: () => {} });
  const results = await Promise.all([verify(token()), verify(token()), verify(token())]);
  assert.deepEqual(results.map((r) => r.id), [42, 42, 42]);
  assert.equal(calls, 1);
});

test('a forged key id does not make every request download the keys again', async () => {
  let calls = 0;
  const verify = telegramVerifier({ botId: BOT, jwks: async () => { calls += 1; return { keys: [jwk] }; }, log: () => {} });
  const forged = token().replace(/^[^.]+/, enc({ alg: 'RS256', kid: 'nope' }));
  for (let i = 0; i < 5; i++) assert.equal(await verify(forged), null);
  assert.equal(calls, 1);
});
