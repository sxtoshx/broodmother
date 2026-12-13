import '../fileenv.mjs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { telegramVerifier, TELEGRAM_JWKS_URL } from '../telegram-login.mjs';
import { botStartForwarder } from '../bot-login.mjs';

import { PROPOSALS_OPEN, VOTING_OPEN, ROUND_MS, MAX_NAMES, parseName, runningRound, makeField, matchIn } from './rename-election.mjs';

const env = process.env;
const PORT = Number(env.PORT) || 8080;
const START = Date.parse(env.VOTE_START);
const END = Date.parse(env.VOTE_END);
const CUTOFF = Date.parse(env.VOTE_CUTOFF);
const ROUNDS = Number(env.VOTE_ROUNDS) || 7;
const BOT_TOKEN = env.BOT_TOKEN || '';
const CHANNEL_ID = (env.CHANNEL_ID || '').trim();
const SITE_URL = env.SITE_URL || 'https://broodmother.ru/#vote';
const TG_API = env.TG_API || 'https://api.telegram.org';
const JWKS_URL = env.JWKS_URL || TELEGRAM_JWKS_URL;
const FOOD_API = (env.FOOD_API || '').trim().replace(/\/+$/, '');
const SESSION_GRACE = 3600000;
const RENAME_SESSION_END = VOTING_OPEN + Math.ceil(Math.log2(MAX_NAMES)) * ROUND_MS;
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
  create table if not exists rename_202701_proposals (
    id integer primary key, voter text unique not null, name text not null, normalized text unique not null
  );
  create table if not exists rename_202701_votes (
    voter text not null, round integer not null, match integer not null,
    side integer not null check (side in (0, 1)), primary key (voter, round, match)
  );
  create table if not exists joins (chat_id integer not null, user_id integer not null, at integer not null, primary key (chat_id, user_id));
  create table if not exists bot_chats (chat_id integer primary key, title text, status text, at integer not null);
`);

const q = {
  renameNames: db.prepare('select id, name from rename_202701_proposals order by id'),
  renameCount: db.prepare('select count(*) as n from rename_202701_proposals'),
  renameOwn: db.prepare('select name from rename_202701_proposals where voter = ?'),
  renameDuplicate: db.prepare('select 1 from rename_202701_proposals where normalized = ? and voter != ?'),
  renameSave: db.prepare(`insert into rename_202701_proposals (voter, name, normalized) values (?, ?, ?)
    on conflict (voter) do update set name = excluded.name, normalized = excluded.normalized`),
  renameTally: db.prepare('select round, match, side, count(*) as n from rename_202701_votes group by round, match, side'),
  renameMine: db.prepare('select round, match, side from rename_202701_votes where voter = ?'),
  renameVote: db.prepare(`insert into rename_202701_votes (voter, round, match, side) values (?, ?, ?, ?)
    on conflict (voter, round, match) do update set side = excluded.side`),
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

const BOT_ID = BOT_TOKEN.split(':')[0];
const voterKey = (userId) => createHmac('sha256', BOT_TOKEN).update(`voter:${userId}`).digest('hex');

const verifyIdToken = telegramVerifier({
  botId: BOT_ID,
  jwks: () => fetch(JWKS_URL, { signal: AbortSignal.timeout(10000) }).then((r) => r.json()),
});

const sessionSig = (id, exp) => createHmac('sha256', BOT_TOKEN).update(`session:${id}.${exp}`).digest('base64url');
const issueSession = (id, end = END) => {
  const exp = end + SESSION_GRACE;
  return `${id}.${exp}.${sessionSig(id, exp)}`;
};
const sessionUser = (req) => {
  const m = /^Session (\d+)\.(\d+)\.([\w-]{43})$/.exec(req.headers.authorization || '');
  if (!m || Number(m[2]) < Date.now()) return null;
  const ok = timingSafeEqual(Buffer.from(m[3], 'base64url'), Buffer.from(sessionSig(m[1], m[2]), 'base64url'));
  return ok ? { id: Number(m[1]) } : null;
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

const forwardBotStart = botStartForwarder({ botToken: BOT_TOKEN, url: FOOD_API, tg });

const memberships = new Map();
const isSubscribed = (m) => MEMBER_STATUSES.includes(m?.status) || (m?.status === 'restricted' && m.is_member);

const eligibility = async (userId, cutoff = CUTOFF) => {
  if (!CHANNEL_ID) return 'not_ready';
  const joinedAt = q.joined.get(Number(CHANNEL_ID), userId)?.at;
  if (joinedAt > cutoff) return 'late';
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
  if (forwardBotStart(msg)) return;
  if (/^\/start\b/.test(msg.text || '')) {
    tg('sendMessage', {
      chat_id: msg.chat.id,
      text: `Перевыборы названия репа: ${SITE_URL}\nВойди на сайте через Telegram. Голосуют подписчики канала, один аккаунт — один голос.`,
    }).catch(() => {});
  }
};

const pollTelegram = async () => {
  let offset = 0;
  for (;;) {
    try {
      if (!botUsername) {
        const me = await tg('getMe');
        if (me.ok) botUsername = me.result.username;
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

const readJson = (req, limit = 512) =>
  new Promise((resolve) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > limit) {
        resolve(null);
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw)); } catch { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });

const renameTally = () => q.renameTally.all().map(r => [r.round, r.match, r.side, r.n]);

const routes = {
  'POST /api/rename/login': async (req, res) => {
    const now = Date.now();
    if (now < PROPOSALS_OPEN || now >= RENAME_SESSION_END) return send(res, 409, { error: 'closed' });
    const body = await readJson(req, 8192);
    const claims = await verifyIdToken(body?.id_token).catch(() => 'telegram_down');
    if (claims === 'telegram_down') return send(res, 503, { error: 'telegram_down' });
    if (!claims) return send(res, 401, { error: 'bad_auth' });
    send(res, 200, { session: issueSession(claims.id, RENAME_SESSION_END), name: claims.name || claims.preferred_username || '' });
  },
  'GET /api/rename/state': async (req, res) => {
    const user = sessionUser(req);
    const verdict = user ? await eligibility(user.id, PROPOSALS_OPEN) : undefined;
    const now = Date.now();
    const voter = user ? voterKey(user.id) : null;
    const field = now >= VOTING_OPEN ? makeField(q.renameNames.all()) : { names: [], field: [], rounds: 0 };
    send(res, 200, {
      now, proposalStart: PROPOSALS_OPEN, start: VOTING_OPEN, end: VOTING_OPEN + field.rounds * ROUND_MS,
      round: runningRound(now, field.rounds), ...field, count: q.renameCount.get().n,
      proposal: voter ? q.renameOwn.get(voter)?.name || '' : '',
      client_id: BOT_ID, eligible: verdict, tally: field.rounds ? renameTally() : [],
      mine: voter && field.rounds ? q.renameMine.all(voter).map(r => [r.round, r.match, r.side]) : [],
    });
  },
  'POST /api/rename/proposal': async (req, res) => {
    const user = sessionUser(req);
    if (!user) return send(res, 401, { error: 'bad_auth' });
    const verdict = await eligibility(user.id, PROPOSALS_OPEN);
    if (verdict !== 'ok') return send(res, 403, { error: verdict });
    const parsed = parseName((await readJson(req, 1024))?.name);
    const now = Date.now();
    if (now < PROPOSALS_OPEN || now >= VOTING_OPEN) return send(res, 409, { error: 'proposals_closed' });
    if (!parsed) return send(res, 400, { error: 'bad_name' });
    const voter = voterKey(user.id);
    if (q.renameDuplicate.get(parsed.normalized, voter)) return send(res, 409, { error: 'duplicate' });
    if (!q.renameOwn.get(voter) && q.renameCount.get().n >= MAX_NAMES) return send(res, 409, { error: 'full' });
    q.renameSave.run(voter, parsed.name, parsed.normalized);
    send(res, 200, { ok: true, name: parsed.name });
  },
  'POST /api/rename/vote': async (req, res) => {
    const user = sessionUser(req);
    if (!user) return send(res, 401, { error: 'bad_auth' });
    const verdict = await eligibility(user.id, PROPOSALS_OPEN);
    if (verdict !== 'ok') return send(res, 403, { error: verdict });
    const { round, match, side } = await readJson(req) || {};
    const now = Date.now();
    const { field, rounds } = makeField(q.renameNames.all());
    if (round !== runningRound(now, rounds) || round < 1 || round > rounds) return send(res, 409, { error: 'round_closed', now });
    if (!Number.isInteger(match) || match < 0 || match >= (1 << (rounds - round)) || (side !== 0 && side !== 1)
      || (matchIn(field, renameTally(), round, match)?.[1] ?? -1) < 0) return send(res, 400, { error: 'bad_vote' });
    q.renameVote.run(voterKey(user.id), round, match, side);
    send(res, 200, { ok: true, now });
  },
  'POST /api/login': async (req, res) => {
    const body = await readJson(req, 8192);
    const claims = await verifyIdToken(body?.id_token).catch(() => 'telegram_down');
    if (claims === 'telegram_down') return send(res, 503, { error: 'telegram_down' });
    if (!claims) return send(res, 401, { error: 'bad_auth' });
    send(res, 200, { session: issueSession(claims.id), name: claims.name || claims.preferred_username || '' });
  },
  'GET /api/state': async (req, res) => {
    const user = sessionUser(req);
    const body = {
      now: Date.now(),
      start: START,
      end: END,
      rounds: ROUNDS,
      bot: botUsername,
      client_id: BOT_ID,
      tally: q.tally.all().map((r) => [r.round, r.match, r.side, r.n]),
      mine: user ? q.mine.all(voterKey(user.id)).map((r) => [r.round, r.match, r.side]) : [],
    };
    if (user) body.eligible = await eligibility(user.id);
    send(res, 200, body);
  },
  'GET /healthz': (req, res) => send(res, 200, { ok: true }),
  'POST /api/vote': async (req, res) => {
    const user = sessionUser(req);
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
