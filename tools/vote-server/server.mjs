import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';

const PORT = Number(process.env.PORT) || 8080;
const START = Date.parse(process.env.VOTE_START);
const END = Date.parse(process.env.VOTE_END);
const ROUNDS = 7;
const TOKENS_PER_IP_PER_DAY = Number(process.env.VOTE_TOKENS_PER_IP) || 20;
const DAY = 86400000;

if (!(END > START)) throw new Error('VOTE_START and VOTE_END must be ISO dates with END after START');

const db = new DatabaseSync(process.env.VOTE_DB || '/data/vote.db');
db.exec(`
  pragma journal_mode = wal;
  create table if not exists voters (token text primary key, ip text not null, at integer not null);
  create index if not exists voters_by_ip on voters (ip, at);
  create table if not exists votes (
    token text not null references voters (token),
    round integer not null,
    match integer not null,
    side integer not null check (side in (0, 1)),
    at integer not null,
    primary key (token, round, match)
  );
`);

const q = {
  tally: db.prepare('select round, match, side, count(*) as n from votes group by round, match, side'),
  mine: db.prepare('select round, match, side from votes where token = ?'),
  voter: db.prepare('select 1 from voters where token = ?'),
  mintedFrom: db.prepare('select count(*) as n from voters where ip = ? and at > ?'),
  mint: db.prepare('insert into voters (token, ip, at) values (?, ?, ?)'),
  vote: db.prepare(`insert into votes (token, round, match, side, at) values (?, ?, ?, ?, ?)
    on conflict (token, round, match) do update set side = excluded.side, at = excluded.at`),
};

const roundAt = (t) => (t < START ? 0 : t >= END ? ROUNDS + 1 : Math.floor(((t - START) * ROUNDS) / (END - START)) + 1);
const matchesIn = (round) => 128 >> round;

const clientIp = (req) => {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return forwarded.at(-1) || req.socket.remoteAddress || '?';
};
const tokenOf = (req) => {
  const token = /^Bearer ([\w-]{16,64})$/.exec(req.headers.authorization || '')?.[1];
  return token && q.voter.get(token) ? token : null;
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

const state = (token) => ({
  now: Date.now(),
  start: START,
  end: END,
  rounds: ROUNDS,
  tally: q.tally.all().map((r) => [r.round, r.match, r.side, r.n]),
  mine: token ? q.mine.all(token).map((r) => [r.round, r.match, r.side]) : [],
});

const routes = {
  'GET /api/state': (req, res) => send(res, 200, state(tokenOf(req))),
  'GET /healthz': (req, res) => send(res, 200, { ok: true }),
  'POST /api/hello': (req, res) => {
    const now = Date.now();
    const ip = clientIp(req);
    if (q.mintedFrom.get(ip, now - DAY).n >= TOKENS_PER_IP_PER_DAY) return send(res, 429, { error: 'too_many_voters_from_ip' });
    const token = randomBytes(18).toString('base64url');
    q.mint.run(token, ip, now);
    send(res, 200, { token });
  },
  'POST /api/vote': async (req, res) => {
    const token = tokenOf(req);
    if (!token) return send(res, 401, { error: 'unknown_voter' });
    const body = await readJson(req);
    const now = Date.now();
    const { round, match, side } = body || {};
    if (round !== roundAt(now) || round < 1 || round > ROUNDS) return send(res, 409, { error: 'round_closed', now });
    if (!Number.isInteger(match) || match < 0 || match >= matchesIn(round) || (side !== 0 && side !== 1))
      return send(res, 400, { error: 'bad_vote' });
    q.vote.run(token, round, match, side, now);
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
}).listen(PORT, () => console.log(`vote on :${PORT}, ${new Date(START).toISOString()} → ${new Date(END).toISOString()}`));
