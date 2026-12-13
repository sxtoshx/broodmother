import { test } from 'node:test';
import assert from 'node:assert/strict';
import { botStartForwarder, challengeOf, handoffSigned, HANDOFF_HEADER } from './bot-login.mjs';

const TOKEN = '9137358066:test-secret';
const CHALLENGE = challengeOf('browser-secret');
const NOW = 1_800_000_000_000;
const message = (patch = {}) => ({
  message_id: 7, date: NOW / 1000, chat: { id: 101, type: 'private' },
  from: { id: 101, is_bot: false, first_name: 'Аня', last_name: 'Т' }, text: `/start kal_${CHALLENGE}`, ...patch,
});
const flush = () => new Promise((done) => setTimeout(done, 10));

const forwarder = ({ url = 'http://food/api/food', answer = { ok: true, status: 200 } } = {}) => {
  const posts = [], told = [], logged = [];
  const forward = botStartForwarder({
    botToken: TOKEN, url, now: () => NOW, log: (line) => logged.push(line),
    tg: async (method, body) => { told.push([method, body]); return { ok: true }; },
    post: async (to, init) => { posts.push([to, init]); if (answer instanceof Error) throw answer; return answer; },
  });
  return { forward, posts, told, logged };
};

test('a private Start with a login challenge goes to КАЛории signed, and nothing else does', async () => {
  const { forward, posts, told } = forwarder();
  assert.equal(forward(message()), true);
  await flush();
  const [[to, init]] = posts;
  assert.equal(to, 'http://food/api/food/bot/start');
  assert.deepEqual(JSON.parse(init.body), { challenge: CHALLENGE, user: 101, name: 'Аня Т', at: NOW });
  assert.equal(handoffSigned(TOKEN, init.headers[HANDOFF_HEADER], init.body, NOW), true);
  assert.equal(handoffSigned(TOKEN, init.headers[HANDOFF_HEADER], init.body.replace('101', '202'), NOW), false);
  assert.equal(handoffSigned('9137358066:other', init.headers[HANDOFF_HEADER], init.body, NOW), false);
  assert.equal(handoffSigned(TOKEN, init.headers[HANDOFF_HEADER], init.body, NOW + 61_000), false);
  assert.deepEqual(told, []);
  for (const other of [
    message({ text: '/start' }),
    message({ text: '/start vote' }),
    message({ text: `/start kal_${CHALLENGE}x` }),
    message({ text: `/start@some_bot kal_${CHALLENGE}` }),
    message({ chat: { id: -100, type: 'group' } }),
    message({ chat: { id: 202, type: 'private' } }),
    message({ from: { id: 101, is_bot: true } }),
    message({ forward_origin: { type: 'user' } }),
    message({ text: undefined, caption: `/start kal_${CHALLENGE}` }),
    message({ from: undefined }),
    null,
  ]) assert.equal(forward(other), false);
  await flush();
  assert.equal(posts.length, 1);
});

test('without a КАЛории address the bot keeps answering Start as before', () => {
  const { forward } = forwarder({ url: '' });
  assert.equal(forward(message()), false);
});

test('when КАЛории cannot be reached the person hears about it and the bot keeps running', async () => {
  for (const answer of [new Error('fetch failed'), { ok: false, status: 502 }]) {
    const { forward, told, logged } = forwarder({ answer });
    assert.equal(forward(message()), true);
    await flush();
    assert.deepEqual(told.map(([method, body]) => [method, body.chat_id]), [['sendMessage', 101]]);
    assert.match(told[0][1].text, /не отвечают/);
    assert.equal(logged.length, 1);
    assert.doesNotMatch(logged[0], new RegExp(CHALLENGE));
  }
});
