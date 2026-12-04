import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as R from '../../dvizh/rules.js';
import { createApp } from './server.mjs';

const MONDAY = Date.parse('2026-11-30T00:00:00+05:00');
let clock = MONDAY + 10 * 3600000;
let dir, app, server, base;
const BOT = 9137000000;
const tgKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const tgJwk = { ...tgKeys.publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256' };
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const tgToken = (claims, { key = tgKeys.privateKey, kid = 'test-key' } = {}) => {
  const head = b64({ alg: 'RS256', kid, typ: 'JWT' });
  const body = b64({ iss: 'https://oauth.telegram.org', aud: String(BOT), exp: Math.floor(clock / 1000) + 600, ...claims });
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
};

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'dvizh-'));
  app = createApp({ file: join(dir, 'test.db'), secret: 'test-secret', now: () => clock, joinsPerIp: 1000, tgBotId: String(BOT), jwks: async () => ({ keys: [tgJwk] }), logger: () => {} });
  server = createServer(app.handle);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}/api/dvizh`;
});

after(() => {
  server.close();
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

const call = async (method, path, token, body) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...(await res.json()) };
};
const ok = async (...args) => {
  const r = await call(...args);
  assert.equal(r.status, 200, r.error);
  return r;
};
const join_ = async (name) => (await ok('POST', '/join', null, { name })).token;
const perfect = (fight) => R.beats(fight.seed, fight.diff).map((b, i) => [b.t + ((i * 37) % 41) - 20, b.lane]).sort((x, y) => x[0] - y[0]);
const exact = (fight) => R.beats(fight.seed, fight.diff).map((b) => [b.t, b.lane]);
const fightAndFinish = async (token, start, taps = perfect) => {
  const { fight } = await ok('POST', '/fight', token, start);
  clock += R.FIGHT.ms + 4000;
  return { fight, done: await call('POST', '/hit', token, { id: fight.id, taps: typeof taps === 'function' ? taps(fight) : taps, v: R.VERSION }) };
};
const sql = (s, ...a) => app.db.prepare(s).run(...a);

test('weeks and days turn over at midnight in Perm', () => {
  assert.equal(R.weekOf(MONDAY), R.weekOf(MONDAY - 1) + 1);
  assert.equal(R.weekOf(MONDAY + 7 * R.DAY - 1), R.weekOf(MONDAY));
  assert.equal(R.weekStart(R.weekOf(MONDAY + 3 * R.DAY)), MONDAY);
  assert.equal(R.dayOf(MONDAY), R.dayOf(MONDAY - 1) + 1);
});

test('the fight is a pure function of seed and taps', () => {
  const a = R.beats(42, 0.5), b = R.beats(42, 0.5);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, R.beats(43, 0.5));
  const best = R.judge(42, 0.5, a.map((x) => [x.t, x.lane]));
  assert.equal(best.miss, 0);
  assert.equal(best.perfect, a.length);
  const late = R.judge(42, 0.5, a.map((x) => [x.t + 120, x.lane]));
  assert.ok(late.skill < best.skill / 2);
  const spam = [];
  for (let t = 0; t < R.FIGHT.ms; t += 40) spam.push([t, 0], [t, 1]);
  assert.ok(R.judge(42, 0.5, spam.slice(0, R.FIGHT.maxTaps)).skill < best.skill / 4);
  assert.equal(R.validTaps([[10, 0], [5, 1]]), false);
  assert.equal(R.validTaps([[10.5, 0]]), false);
  assert.equal(R.validTaps([[10, 2]]), false);
});

test('names are unique regardless of case', async () => {
  await join_('Лёха');
  const r = await call('POST', '/join', null, { name: 'лЁХА' });
  assert.equal(r.status, 400);
  assert.equal((await call('POST', '/join', null, { name: 'x' })).status, 400);
  assert.equal((await call('POST', '/join', null, { name: '8 912 345 67 89' })).status, 400);
  assert.equal((await call('POST', '/join', null, { name: 'Лёха 228' })).status, 200);
  assert.equal((await call('POST', '/join', null, { name: '８９１２３４５６７８' })).status, 400);
  assert.equal((await call('GET', '/me', 'nope-nope-nope-nope')).status, 401);
});

test('tasks spend energy that refills over time, and districts unlock in order', async () => {
  const t = await join_('Таскер');
  let s = (await ok('GET', '/me', t)).state;
  assert.equal(s.me.energy, 30);
  assert.deepEqual(s.open, ['center']);
  assert.equal((await call('POST', '/task', t, { id: 'som' })).status, 400);
  s = (await ok('POST', '/task', t, { id: 'polo' })).state;
  assert.equal(s.me.energy, 28);
  assert.equal(s.me.mastery.polo, 1);
  clock += R.ENERGY_MS * 2;
  s = (await ok('GET', '/me', t)).state;
  assert.equal(s.me.energy, 30);
  let district;
  for (const task of R.DISTRICTS[0].tasks) {
    for (let i = s.me.mastery[task.id] || 0; i < R.DISTRICTS[0].reps; i++) {
      sql('update players set energy = 60 where token = ?', t);
      const r = await ok('POST', '/task', t, { id: task.id });
      district ||= r.district;
      s = r.state;
    }
  }
  assert.equal(district.name, 'Центр');
  assert.deepEqual(s.open, ['center', 'kama']);
  sql('update players set energy = 60 where token = ?', t);
  const again = await ok('POST', '/task', t, { id: 'seeds' });
  assert.equal(again.district, undefined);
  await ok('POST', '/task', t, { id: 'som' });
});

test('the daily fight: one ranked try, same layout for everyone, server-judged score', async () => {
  const a = await join_('Дейли1'), b = await join_('Дейли2');
  const fa = (await ok('POST', '/fight', a, { kind: 'daily' })).fight;
  const fb = (await ok('POST', '/fight', b, { kind: 'daily' })).fight;
  assert.equal(fa.seed, fb.seed);
  assert.equal((await call('POST', '/fight', a, { kind: 'daily' })).status, 400);
  const tooFast = await call('POST', '/hit', a, { id: fa.id, taps: perfect(fa), v: R.VERSION });
  assert.equal(tooFast.status, 400);
  clock += R.FIGHT.ms + 4000;
  const stale = await call('POST', '/hit', a, { id: fa.id, taps: perfect(fa), v: R.VERSION - 1 });
  assert.equal(stale.status, 409);
  const faked = await ok('POST', '/hit', a, { id: fa.id, taps: [], skill: 99999, damage: 99999, v: R.VERSION });
  assert.equal(faked.result.skill, 0);
  const real = await ok('POST', '/hit', b, { id: fb.id, taps: perfect(fb), v: R.VERSION });
  assert.ok(real.result.skill > 300);
  assert.deepEqual(Object.keys(real.state.plays), ['slots']);
  const retry = await ok('POST', '/hit', b, { id: fb.id, taps: [], v: R.VERSION });
  assert.equal(retry.repeat, true);
  assert.equal(retry.result.skill, real.result.skill);
  const top = await ok('GET', '/top');
  assert.equal(top.day[0].name, 'Дейли2');
});

test('raids: loot, one per pair per day, protection, revenge that cannot chain', async () => {
  const a = await join_('Налётчик'), v = await join_('Жертва'), x = await join_('Третий');
  const vid = (await ok('GET', '/me', v)).state.me.id;
  const aid = (await ok('GET', '/me', a)).state.me.id;
  sql("insert into events (player, kind, gold, auth, at, day, week) values (?, 'task', 1000, 50, ?, ?, ?)", vid, clock, R.dayOf(clock), R.weekOf(clock));
  const { done } = await fightAndFinish(a, { kind: 'raid', target: vid });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.won, true);
  assert.ok(done.loot.gold > 0 && done.loot.auth > 0);
  const victimWeek = (await ok('GET', '/me', v)).state.me.week;
  assert.equal(victimWeek, 50 - done.loot.auth);
  assert.equal((await call('POST', '/fight', x, { kind: 'raid', target: vid })).status, 400);
  clock += R.PROTECT_MS;
  assert.equal((await call('POST', '/fight', a, { kind: 'raid', target: vid })).status, 400);
  const vs = (await ok('GET', '/me', v)).state;
  assert.equal(vs.revenge.length, 1);
  assert.equal(vs.feed[0].kind, 'raided');
  const energyBefore = vs.me.energy;
  const rev = await fightAndFinish(v, { kind: 'revenge', fight: vs.revenge[0].fight });
  assert.equal(rev.done.won, true);
  assert.equal(rev.fight.kind, 'revenge');
  const after = (await ok('GET', '/me', v)).state;
  assert.ok(after.me.energy >= energyBefore);
  assert.equal(after.revenge.length, 0);
  assert.equal((await ok('GET', '/me', a)).state.revenge.length, 0);
  const xid = (await ok('GET', '/me', x)).state.me.id;
  sql("insert into events (player, kind, gold, auth, at, day, week) values (?, 'task', 0, 10, ?, ?, ?)", xid, clock, R.dayOf(clock), R.weekOf(clock));
  const lost = await fightAndFinish(x, { kind: 'raid', target: aid }, []);
  assert.equal(lost.done.lost, 3);
  assert.equal(lost.done.won, false);
  const lost2 = await fightAndFinish(x, { kind: 'raid', target: aid }, []);
  assert.equal(lost2.done.won, false);
  const defended = (await ok('GET', '/me', a)).state.feed.filter((e) => e.kind === 'defended');
  assert.equal(defended.length, 1);
});

test('the weekly board resets on Monday and last week\'s winner becomes Смотрящий', async () => {
  const before = await ok('GET', '/top');
  assert.ok(before.week.length > 0);
  clock = MONDAY + 7 * R.DAY + 60000;
  const next = await ok('GET', '/top');
  assert.equal(next.week.length, 0);
  assert.equal(next.smotryashchiy, before.week[0].name);
  assert.ok(next.all.length > 0);
});

test('the boss dies once and everyone who hit it gets paid', async () => {
  const a = await join_('Боец1'), b = await join_('Боец2');
  const boss = (await ok('GET', '/top')).boss;
  assert.equal(boss.killed, false);
  sql('update players set energy = 60');
  const first = await fightAndFinish(a, { kind: 'boss' });
  assert.equal(first.done.status, 200);
  const week = R.weekOf(clock);
  sql("update fights set damage = ? where id = ?", boss.hp, first.fight.id);
  const last = await fightAndFinish(b, { kind: 'boss' });
  assert.equal(last.done.killed, boss.name);
  const top = await ok('GET', '/top');
  assert.equal(top.boss.killed, true);
  assert.equal((await call('POST', '/fight', a, { kind: 'boss' })).status, 400);
  const paid = app.db.prepare("select count(*) as n from events where kind = 'bosskill' and ref = ?").get(String(week)).n;
  assert.equal(paid, 2);
});

test('daily bonus once a day, streak grows on consecutive days', async () => {
  const t = await join_('Стрик');
  const first = await ok('POST', '/bonus', t);
  assert.equal(first.streak, 1);
  assert.equal((await call('POST', '/bonus', t)).status, 400);
  clock += R.DAY;
  const second = await ok('POST', '/bonus', t);
  assert.equal(second.streak, 2);
  assert.ok(second.state.me.energy > 30);
});

test('shop: level and gold gates, items raise stats', async () => {
  const t = await join_('Покупатель');
  assert.equal((await call('POST', '/buy', t, { id: 'shiv' })).status, 400);
  const id = (await ok('GET', '/me', t)).state.me.id;
  sql("insert into events (player, kind, gold, auth, at, day, week) values (?, 'task', 1000, 0, ?, ?, ?)", id, clock, R.dayOf(clock), R.weekOf(clock));
  assert.equal((await call('POST', '/buy', t, { id: 'kastet' })).status, 400);
  const s = (await ok('POST', '/buy', t, { id: 'shiv' })).state;
  assert.equal(s.me.atk, 2);
  assert.equal(s.me.gold, 850);
  assert.equal((await call('POST', '/buy', t, { id: 'shiv' })).status, 400);
  await ok('POST', '/buy', t, { id: 'drink' });
  await ok('POST', '/buy', t, { id: 'drink' });
  assert.equal((await call('POST', '/buy', t, { id: 'drink' })).status, 400);
});

test('scores with machine-perfect timing are treated as a bot and burn the ticket', async () => {
  const t = await join_('Бот');
  const { done } = await fightAndFinish(t, { kind: 'daily' }, exact);
  assert.equal(done.status, 200);
  assert.equal(done.bot, true);
  assert.equal(done.state.daily.skill, 0);
});

test('raid protection is checked again when the fight ends, not only when it starts', async () => {
  const a = await join_('Первый'), b = await join_('Второй'), v = await join_('Цель');
  const vid = (await ok('GET', '/me', v)).state.me.id;
  sql("insert into events (player, kind, gold, auth, at, day, week) values (?, 'task', 1000, 40, ?, ?, ?)", vid, clock, R.dayOf(clock), R.weekOf(clock));
  const fa = (await ok('POST', '/fight', a, { kind: 'raid', target: vid })).fight;
  const fb = (await ok('POST', '/fight', b, { kind: 'raid', target: vid })).fight;
  clock += R.FIGHT.ms + 4000;
  const ra = await ok('POST', '/hit', a, { id: fa.id, taps: perfect(fa), v: R.VERSION });
  const rb = await ok('POST', '/hit', b, { id: fb.id, taps: perfect(fb), v: R.VERSION });
  assert.ok(ra.loot.auth > 0);
  assert.equal(rb.won, true);
  assert.equal(rb.loot.blocked, true);
  assert.equal(rb.loot.auth, 0);
});

test('a fresh account has nothing to take, so raiding alts creates no authority', async () => {
  const a = await join_('Фармер'), alt = await join_('Твинк');
  const altId = (await ok('GET', '/me', alt)).state.me.id;
  const { done } = await fightAndFinish(a, { kind: 'raid', target: altId });
  assert.equal(done.won, true);
  assert.equal(done.loot.auth, 0);
  assert.equal(done.loot.gold, 0);
});

test('a boss hit that crosses midnight into Monday counts for the week it started in', async () => {
  const sunday = R.weekStart(R.weekOf(clock) + 3) - 10000;
  clock = sunday;
  const t = await join_('Полночь');
  const week = R.weekOf(clock);
  const { fight } = await ok('POST', '/fight', t, { kind: 'daily' });
  const hp = (await ok('GET', '/top')).boss.hp;
  sql("update fights set atk = 100000 where id = ?", fight.id);
  clock += R.FIGHT.ms + 4000;
  assert.equal(R.weekOf(clock), week + 1);
  const done = await ok('POST', '/hit', t, { id: fight.id, taps: perfect(fight), v: R.VERSION });
  assert.ok(done.damage >= hp);
  assert.ok(done.killed);
  assert.ok(app.db.prepare('select 1 from boss_kills where week = ?').get(week));
  assert.equal(app.db.prepare("select week from events where kind = 'daily' and ref = ?").get(fight.id).week, week);
});

test('a malformed request line does not take the server down', async () => {
  const port = server.address().port;
  const raw = await new Promise((resolve) => {
    const s = connect(port, '127.0.0.1', () => s.write('GET // HTTP/1.1\r\nHost: x\r\n\r\n'));
    let data = '';
    s.on('data', (d) => { data += d; s.end(); });
    s.on('close', () => resolve(data));
    s.on('error', () => resolve(data));
    s.setTimeout(3000, () => s.destroy());
  });
  assert.match(raw, /^HTTP\/1\.1 404/);
  assert.equal((await ok('GET', '/healthz')).ok, true);
});

test('the client stops recording taps at the server limit', () => {
  const taps = [];
  for (let i = 0; i < R.FIGHT.maxTaps; i++) taps.push([i * 10, i % 2]);
  assert.equal(R.validTaps(taps), true);
  assert.equal(R.validTaps([...taps, [R.FIGHT.maxTaps * 10, 0]]), false);
});

const giveGold = (token, gold) => {
  const id = app.db.prepare('select id from players where token = ?').get(token).id;
  sql("insert into events (player, kind, gold, auth, at, day, week) values (?, 'task', ?, 0, ?, ?, ?)", id, gold, clock, R.dayOf(clock), R.weekOf(clock));
  return id;
};
const playGame = async (token, start, input) => {
  const { fight } = await ok('POST', '/fight', token, start);
  clock += 60000;
  return { fight, done: await call('POST', '/hit', token, { id: fight.id, input: typeof input === 'function' ? input(fight) : input, v: R.VERSION }) };
};

test('slots pay back less than they take, over every possible spin', () => {
  let back = 0;
  const n = R.SLOTS.symbols.length;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) back += R.slotsPayout([a, b, c], 100);
  assert.ok(back / (n ** 3 * 100) < 1);
  assert.equal(R.slotsPayout([0, 0, 0], 10), 300);
});

test('shells: the bet is taken at the start, a right guess pays double, a wrong one loses it', async () => {
  const t = await join_('Напёрсточник');
  giveGold(t, 1000);
  assert.equal((await call('POST', '/fight', t, { kind: 'shells', level: 7 })).status, 400);
  assert.equal((await call('POST', '/fight', t, { kind: 'shells', level: -1 })).status, 400);
  const start = await ok('POST', '/fight', t, { kind: 'shells', level: 2 });
  assert.equal(start.state.me.gold, 900);
  const answer = R.shellAnswer(R.shellSwaps(start.fight.seed, 2));
  assert.equal((await call('POST', '/hit', t, { id: start.fight.id, input: { pick: answer }, v: R.VERSION })).status, 400);
  clock += 60000;
  const win = await ok('POST', '/hit', t, { id: start.fight.id, input: { pick: answer }, v: R.VERSION });
  assert.equal(win.result.won, true);
  assert.equal(win.state.me.gold, 1100);
  const lose = await playGame(t, { kind: 'shells', level: 0 }, (f) => ({ pick: (R.shellAnswer(R.shellSwaps(f.seed, 0)) + 1) % 3 }));
  assert.equal(lose.done.result.won, false);
  assert.equal(lose.done.state.me.gold, 1080);
  for (let i = 0; i < 3; i++) await playGame(t, { kind: 'shells', level: 0 }, { pick: 0 });
  assert.equal((await call('POST', '/fight', t, { kind: 'shells', level: 0 })).status, 400);
});

test('shawarma counts rounds until the first wrong order and rejects junk input', async () => {
  const t = await join_('Шаурмист');
  const correct = (f, n) => Array.from({ length: n }, (_, k) => R.shawarmaOrder(f.seed).slice(0, R.SHAWARMA.first + k));
  const good = await playGame(t, { kind: 'shawarma' }, (f) => ({ rounds: [...correct(f, 5), [9]] }));
  assert.equal(good.done.status, 400);
  const five = await playGame(t, { kind: 'shawarma' }, (f) => ({ rounds: [...correct(f, 5), correct(f, 6)[5].map((v) => (v + 1) % 4)] }));
  assert.equal(five.done.result.score, 5);
  assert.deepEqual(five.done.reward, { gold: 75, auth: 5 });
  assert.equal(five.done.state.records.shawarma.mine, 5);
  assert.equal(five.done.state.records.shawarma.best.score, 5);
  const loser = await join_('Неудачник');
  const lost = await playGame(loser, { kind: 'shawarma' }, { rounds: [[0, 0]] });
  assert.equal(lost.done.state.records.shawarma.mine, null);
  assert.equal(lost.done.state.records.shawarma.best.name, 'Шаурмист');
  const zero = await playGame(t, { kind: 'shawarma' }, { rounds: [[0, 0]] });
  assert.equal(zero.done.result.score, 0);
  assert.equal(zero.done.state.records.shawarma.mine, 5);
  assert.equal(zero.done.state.plays.shawarma, 3);
  assert.equal(Math.floor(zero.done.state.me.energy), Math.floor(30 - 3 * R.GAMES.shawarma.cost + (4 * 60000) / R.ENERGY_MS));
});

test('light: reaction is measured from the green light, too early is a false start', async () => {
  const t = await join_('Гонщик');
  const quick = await playGame(t, { kind: 'light' }, (f) => ({ taps: R.lightDelays(f.seed).map((d, i) => d + 180 + i * 10) }));
  assert.equal(quick.done.result.score, 200);
  assert.equal(quick.done.reward.auth, 3);
  const robot = await playGame(t, { kind: 'light' }, (f) => ({ taps: R.lightDelays(f.seed).map((d) => d + 150) }));
  assert.equal(robot.done.bot, true);
  assert.equal(robot.done.reward.gold, 0);
  const late = await playGame(t, { kind: 'light' }, (f) => ({ taps: R.lightDelays(f.seed).map((d) => d + R.LIGHT.timeout + 20) }));
  assert.equal(late.done.status, 200);
  assert.equal(late.done.result.falseStarts, 5);
  const early = await playGame(t, { kind: 'light' }, (f) => ({ taps: R.lightDelays(f.seed).map((d) => d + 50) }));
  assert.ok(!('daily' in early.done.state.plays));
  assert.equal(early.done.result.falseStarts, 5);
  assert.equal(early.done.result.won, false);
  const top = await ok('GET', '/top');
  assert.equal(top.records.light[0].name, 'Гонщик');
  assert.equal(top.records.light[0].score, 200);
});

test('slots: fixed bets only, the ledger records the net result, a daily limit', async () => {
  const t = await join_('Лудоман');
  giveGold(t, 5000);
  assert.equal((await call('POST', '/slots', t, { bet: -100 })).status, 400);
  assert.equal((await call('POST', '/slots', t, { bet: 1e9 })).status, 400);
  let gold = 5000;
  for (let i = 0; i < R.SLOTS.perDay; i++) {
    const r = await ok('POST', '/slots', t, { bet: 100 });
    gold += r.payout - 100;
    assert.equal(r.state.me.gold, gold);
    assert.equal(r.payout, R.slotsPayout(r.reels, 100));
  }
  assert.equal((await call('POST', '/slots', t, { bet: 10 })).status, 400);
});

test('spit: drains the victim, costs the spitter, capped per pair and per victim each day', async () => {
  const v = await join_('Тарелка');
  const spitters = [];
  for (let i = 0; i < 4; i++) spitters.push(await join_(`Плевун${i}`));
  const vid = (await ok('GET', '/me', v)).state.me.id;
  const first = await ok('POST', '/spit', spitters[0], { target: vid });
  assert.equal(first.drained, 5);
  assert.equal(first.state.me.energy, 30 - R.SPIT.cost);
  assert.equal((await ok('GET', '/me', v)).state.me.energy, 25);
  assert.equal((await call('POST', '/spit', spitters[0], { target: vid })).status, 400);
  await ok('POST', '/spit', spitters[1], { target: vid });
  await ok('POST', '/spit', spitters[2], { target: vid });
  assert.equal((await call('POST', '/spit', spitters[3], { target: vid })).status, 400);
  const feed = (await ok('GET', '/me', v)).state.feed.filter((f) => f.kind === 'spat');
  assert.equal(feed.length, 3);
  sql('update players set energy = 2 where id = ?', vid);
  clock += R.DAY;
  sql('update players set energy = 2, energy_at = ? where id = ?', clock, vid);
  const dry = await ok('POST', '/spit', spitters[3], { target: vid });
  assert.equal(dry.drained, 2);
  assert.equal((await ok('GET', '/me', v)).state.me.energy, 0);
});

test('the chronicle needs a sign-in and never reveals exact times', async () => {
  const t = await join_('Летописец');
  assert.equal((await call('GET', '/chronicle')).status, 401);
  const { events } = await ok('GET', '/chronicle', t);
  assert.ok(events.length > 0);
  for (const e of events) {
    assert.equal(e.at, undefined);
    assert.match(e.when, /^(сегодня|вчера|\d+ \S+) (ночью|утром|днём|вечером)$/);
  }
  const kinds = new Set(events.map((e) => e.kind));
  for (const k of ['join', 'spit']) assert.ok(kinds.has(k), k);
  const id = giveGold(t, 0);
  clock += 1000;
  sql("insert into events (player, kind, ref, gold, auth, at, day, week) values (?, 'slots', '0,0,0', 290, 0, ?, ?, ?)", id, clock, R.dayOf(clock), R.weekOf(clock));
  const after = (await ok('GET', '/chronicle', t)).events;
  assert.equal(after[0].kind, 'slots');
  assert.equal(after[0].who, 'Летописец');
});

test('junk game kinds are refused cleanly instead of crashing', async () => {
  const t = await join_('Кривой');
  for (const kind of [['shells'], { a: 1 }, 7, '__proto__', 'toString']) {
    const r = await call('POST', '/fight', t, { kind });
    assert.equal(r.status, 400, JSON.stringify(kind));
  }
});

test('the chronicle resists a sign-up flood and empty raids between alts', async () => {
  const viewer = await join_('Наблюдатель');
  const alts = [];
  for (let i = 0; i < 12; i++) alts.push(await join_(`Флуд${i}`));
  const altId = (await ok('GET', '/me', alts[1])).state.me.id;
  const empty = await fightAndFinish(alts[0], { kind: 'raid', target: altId });
  assert.equal(empty.done.loot.auth, 0);
  const { events } = await ok('GET', '/chronicle', viewer);
  assert.ok(events.filter((e) => e.kind === 'join').length <= 5);
  assert.ok(!events.some((e) => e.kind === 'raid' && e.who === 'Флуд0'));
  const perActor = {};
  for (const e of events) if (e.who && e.kind !== 'king') perActor[e.who] = (perActor[e.who] || 0) + 1;
  assert.ok(Object.values(perActor).every((n) => n <= 3));
});

test('telegram: a new player signs up through it, then logs in from anywhere', async () => {
  const cfg = await ok('GET', '/config');
  assert.equal(cfg.tgClientId, BOT);
  const first = await ok('POST', '/tg/login', null, { id_token: tgToken({ id: 111, name: 'Вася Пупкин' }) });
  assert.equal(first.linked, false);
  assert.equal(first.suggested, 'Вася Пупкин');
  const joined = await ok('POST', '/join', null, { name: 'Вася ТГ', id_token: tgToken({ id: 111 }) });
  assert.equal(joined.state.me.tg, true);
  assert.ok(!JSON.stringify(joined.state).includes('111'));
  const again = await ok('POST', '/tg/login', null, { id_token: tgToken({ id: 111 }) });
  assert.equal(again.linked, true);
  assert.equal(again.token, joined.token);
  assert.equal((await call('POST', '/join', null, { name: 'Вася Второй', id_token: tgToken({ id: 111 }) })).status, 409);
});

test('telegram: an old account links softly, keeps its code, and the link is exclusive', async () => {
  const old = await join_('Старичок');
  assert.equal((await ok('GET', '/me', old)).state.me.tg, false);
  const linked = await ok('POST', '/tg/link', old, { id_token: tgToken({ id: 222 }) });
  assert.equal(linked.state.me.tg, true);
  assert.equal((await ok('POST', '/tg/login', null, { id_token: tgToken({ id: 222 }) })).token, old);
  assert.equal((await ok('GET', '/me', old)).state.me.name, 'Старичок');
  const other = await join_('Захватчик');
  const stolen = await call('POST', '/tg/link', other, { id_token: tgToken({ id: 222 }) });
  assert.equal(stolen.status, 409);
  await ok('POST', '/tg/unlink', old);
  assert.equal((await ok('POST', '/tg/login', null, { id_token: tgToken({ id: 222 }) })).linked, false);
  await ok('POST', '/tg/link', other, { id_token: tgToken({ id: 222 }) });
});

test('telegram: forged, foreign, expired or junk tokens are refused without logging anyone out', async () => {
  const me = await join_('Осторожный');
  const forger = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const bad = [
    tgToken({ id: 333 }, { key: forger.privateKey }),
    tgToken({ id: 333, aud: '1' }),
    tgToken({ id: 333, iss: 'https://evil.example' }),
    tgToken({ id: 333, exp: Math.floor(clock / 1000) - 1 }),
    tgToken({ id: 'nope' }),
    'junk',
    'bnVsbA.e30.eA',
    'e30.bnVsbA.eA',
  ];
  for (const id_token of bad) {
    assert.equal((await call('POST', '/tg/login', null, { id_token })).status, 403, id_token.slice(0, 20));
    assert.equal((await call('POST', '/tg/link', me, { id_token })).status, 403);
  }
  assert.equal((await ok('GET', '/me', me)).state.me.tg, false);
});

test('telegram: the user id arrives as a string, the way Telegram actually sends it', async () => {
  const first = await ok('POST', '/tg/login', null, { id_token: tgToken({ id: '444555666', name: 'Строковый' }) });
  assert.equal(first.linked, false);
  const joined = await ok('POST', '/join', null, { name: 'Строковый', id_token: tgToken({ id: '444555666' }) });
  assert.equal(joined.state.me.tg, true);
  assert.equal((await ok('POST', '/tg/login', null, { id_token: tgToken({ id: 444555666 }) })).token, joined.token);
  for (const id of ['0', '-5', 'abc', '']) assert.equal((await call('POST', '/tg/login', null, { id_token: tgToken({ id }) })).status, 403, id);
});
