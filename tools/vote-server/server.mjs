import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, timingSafeEqual } from 'node:crypto';

const env = process.env;
const PORT = Number(env.PORT) || 8080;
const START = Date.parse(env.VOTE_START);
const END = Date.parse(env.VOTE_END);
const CUTOFF = Date.parse(env.VOTE_CUTOFF);
const ROUNDS = Number(env.VOTE_ROUNDS) || 7;
const BOT_TOKEN = env.BOT_TOKEN || '';
const CHANNEL_ID = (env.CHANNEL_ID || '').trim();
const APP_URL = env.APP_URL || 'https://broodmother.ru/?tg=vote';
const TG_API = env.TG_API || 'https://api.telegram.org';
const DAY = 86400000;
const MEMBER_TTL = 60000;
const MEMBER_STATUSES = ['creator', 'administrator', 'member'];

if (!(END > START)) throw new Error('VOTE_START and VOTE_END must be ISO dates with END after START');
if (!(CUTOFF > 0)) throw new Error('VOTE_CUTOFF must be an ISO date: subscribers who join the channel after it cannot vote');
if (!BOT_TOKEN) throw new Error('BOT_TOKEN is required');
if (CHANNEL_ID && !/^-100\d+$/.test(CHANNEL_ID)) throw new Error('CHANNEL_ID must be the numeric channel id (-100…), not @username: joins are matched by numeric id');

const db = new DatabaseSync(env.VOTE_DB || '/data/vote.db');
db.exec(`
  pragma journal_mode = wal;
  create table if not exists votes (
    voter text not null,
    round integer not null,
    match integer not null,
    side integer not null check (side in (0, 1)),
    at integer not null,
    primary key (voter, round, match)
  );
  create table if not exists joins (chat_id integer not null, user_id integer not null, at integer not null, primary key (chat_id, user_id));
  create table if not exists bot_chats (chat_id integer primary key, title text, status text, at integer not null);
`);

const q = {
  tally: db.prepare('select round, match, side, count(*) as n from votes group by round, match, side'),
  mine: db.prepare('select round, match, side from votes where voter = ?'),
  vote: db.prepare(`insert into votes (voter, round, match, side, at) values (?, ?, ?, ?, ?)
    on conflict (voter, round, match) do update set side = excluded.side, at = excluded.at`),
  joined: db.prepare('select at from joins where chat_id = ? and user_id = ?'),
  join: db.prepare('insert into joins (chat_id, user_id, at) values (?, ?, ?) on conflict (chat_id, user_id) do update set at = excluded.at'),
  chat: db.prepare(`insert into bot_chats (chat_id, title, status, at) values (?, ?, ?, ?)
    on conflict (chat_id) do update set title = excluded.title, status = excluded.status, at = excluded.at`),
};

const roundAt = (t) => (t < START ? 0 : t >= END ? ROUNDS + 1 : Math.floor(((t - START) * ROUNDS) / (END - START)) + 1);
const matchesIn = (round) => 1 << (ROUNDS - round);

const webAppKey = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
const voterKey = (userId) => createHmac('sha256', BOT_TOKEN).update(`voter:${userId}`).digest('hex');

const telegramUser = (req) => {
  const raw = /^tma (.+)$/.exec(req.headers.authorization || '')?.[1];
  if (!raw) return null;
  const fields = new URLSearchParams(raw);
  const hash = fields.get('hash') || '';
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  fields.delete('hash');
  const check = [...fields].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const expected = createHmac('sha256', webAppKey).update(check).digest();
  if (!timingSafeEqual(Buffer.from(hash, 'hex'), expected)) return null;
  if (Date.now() - Number(fields.get('auth_date')) * 1000 > DAY) return null;
  try {
    const user = JSON.parse(fields.get('user'));
    return Number.isInteger(user?.id) ? user : null;
  } catch {
    return null;
  }
};

const tg = async (method, body, ms = 10000) => {
  const res = await fetch(`${TG_API}/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(ms),
  });
  return res.json();
};

const memberships = new Map();
const isSubscribed = (m) => MEMBER_STATUSES.includes(m?.status) || (m?.status === 'restricted' && m.is_member);

const eligibility = async (userId) => {
  if (!CHANNEL_ID) return 'not_ready';
  const joinedAt = q.joined.get(Number(CHANNEL_ID), userId)?.at;
  if (joinedAt > CUTOFF) return 'late';
  const cached = memberships.get(userId);
  if (cached && cached.until > Date.now()) return cached.verdict;
  const r = await tg('getChatMember', { chat_id: CHANNEL_ID, user_id: userId }).catch(() => null);
  if (!r?.ok) return 'telegram_down';
  const verdict = isSubscribed(r.result) ? 'ok' : 'not_subscribed';
  memberships.set(userId, { verdict, until: Date.now() + MEMBER_TTL });
  return verdict;
};

let botUsername = env.BOT_USERNAME || '';

const handleUpdate = (u) => {
  const mine = u.my_chat_member;
  if (mine) {
    q.chat.run(mine.chat.id, mine.chat.title || mine.chat.username || '', mine.new_chat_member.status, Date.now());
    console.log(`bot is ${mine.new_chat_member.status} in ${mine.chat.type} ${mine.chat.id} «${mine.chat.title || ''}»`);
  }
  const member = u.chat_member;
  if (member && !isSubscribed(member.old_chat_member) && isSubscribed(member.new_chat_member)) {
    q.join.run(member.chat.id, member.new_chat_member.user.id, member.date * 1000);
  }
  const msg = u.message;
  if (msg?.chat.type !== 'private') return;
  const origin = msg.forward_origin;
  if (origin?.type === 'channel') {
    q.chat.run(origin.chat.id, origin.chat.title || '', 'forwarded', Date.now());
    console.log(`forwarded post from channel ${origin.chat.id} «${origin.chat.title || ''}»`);
  }
  if (/^\/start\b/.test(msg.text || '')) {
    tg('sendMessage', {
      chat_id: msg.chat.id,
      text: 'Перевыборы названия репа. Голосуют подписчики канала, один аккаунт — один голос.',
      reply_markup: { inline_keyboard: [[{ text: 'Открыть голосование', web_app: { url: APP_URL } }]] },
    }).catch(() => {});
  }
};

const pollTelegram = async () => {
  let offset = 0, menuSet = false;
  for (;;) {
    try {
      if (!botUsername) {
        const me = await tg('getMe');
        if (me.ok) botUsername = me.result.username;
      }
      if (!menuSet) {
        const r = await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Голосовать', web_app: { url: APP_URL } } });
        menuSet = r.ok;
      }
      const r = await tg('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'chat_member', 'my_chat_member'] }, 60000);
      if (!r.ok) throw new Error(r.description);
      for (const u of r.result) {
        handleUpdate(u);
        offset = u.update_id + 1;
      }
    } catch (err) {
      console.error('telegram poll failed:', err.message);
      await new Promise((done) => setTimeout(done, 5000));
    }
  }
};

const send = (res, status, body) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-max-age': '86400',
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const readJson = (req) =>
  new Promise((resolve) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512) {
        resolve(null);
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw)); } catch { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });

const routes = {
  'GET /api/state': async (req, res) => {
    const user = telegramUser(req);
    const body = {
      now: Date.now(),
      start: START,
      end: END,
      rounds: ROUNDS,
      bot: botUsername,
      tally: q.tally.all().map((r) => [r.round, r.match, r.side, r.n]),
      mine: user ? q.mine.all(voterKey(user.id)).map((r) => [r.round, r.match, r.side]) : [],
    };
    if (user) body.eligible = await eligibility(user.id);
    send(res, 200, body);
  },
  'GET /healthz': (req, res) => send(res, 200, { ok: true }),
  'POST /api/vote': async (req, res) => {
    const user = telegramUser(req);
    if (!user) return send(res, 401, { error: 'bad_auth' });
    const verdict = await eligibility(user.id);
    if (verdict !== 'ok') return send(res, 403, { error: verdict });
    const body = await readJson(req);
    const now = Date.now();
    const { round, match, side } = body || {};
    if (round !== roundAt(now) || round < 1 || round > ROUNDS) return send(res, 409, { error: 'round_closed', now });
    if (!Number.isInteger(match) || match < 0 || match >= matchesIn(round) || (side !== 0 && side !== 1))
      return send(res, 400, { error: 'bad_vote' });
    q.vote.run(voterKey(user.id), round, match, side, now);
    send(res, 200, { ok: true, now });
  },
};

const fail = (res) => (err) => {
  console.error(err);
  if (!res.headersSent) send(res, 500, { error: 'internal' });
};

createServer((req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204);
    const route = routes[`${req.method} ${new URL(req.url, 'http://x').pathname}`];
    if (!route) return send(res, 404, { error: 'not_found' });
    Promise.resolve(route(req, res)).catch(fail(res));
  } catch (err) {
    fail(res)(err);
  }
}).listen(PORT, () => console.log(`vote on :${PORT}, ${new Date(START).toISOString()} → ${new Date(END).toISOString()}, channel ${CHANNEL_ID || 'not set'}`));

pollTelegram();
