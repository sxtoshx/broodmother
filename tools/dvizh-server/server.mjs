import '../fileenv.mjs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHmac, randomInt } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as R from '../../dvizh/rules.js';
import { telegramVerifier, TELEGRAM_JWKS_URL } from '../telegram-login.mjs';

const PREFIX = '/api/dvizh';
const MAX_BODY = 16384;
const FIGHT_TTL = 10 * 60000;
const FIGHT_MIN = R.FIGHT.ms + 2000;

class Fail extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const SCHEMA = `
  pragma journal_mode = wal;
  pragma foreign_keys = on;
  create table if not exists players (
    id integer primary key,
    token text not null unique,
    name text not null,
    key text not null unique,
    ip text not null,
    created_at integer not null,
    energy real not null,
    energy_at integer not null
  );
  create table if not exists events (
    id integer primary key,
    player integer not null references players (id),
    kind text not null,
    ref text,
    gold integer not null default 0,
    auth integer not null default 0,
    other integer references players (id),
    at integer not null,
    day integer not null,
    week integer not null
  );
  create index if not exists events_by_player on events (player, kind, day);
  create index if not exists events_by_week on events (week, player);
  create index if not exists events_by_other on events (other, kind, day);
  create unique index if not exists events_once on events (player, kind, ref) where kind in ('item', 'bonus', 'district', 'bosskill');
  create table if not exists fights (
    id text primary key,
    player integer not null references players (id),
    kind text not null,
    target integer references players (id),
    revenge text,
    seed integer not null,
    diff real not null,
    hp integer,
    atk integer not null,
    day integer not null,
    week integer not null,
    issued_at integer not null,
    done_at integer,
    skill integer,
    damage integer,
    won integer,
    outcome text
  );
  create unique index if not exists fights_daily on fights (player, day) where kind = 'daily';
  create unique index if not exists fights_revenge on fights (player, revenge) where revenge is not null;
  create index if not exists fights_by_week on fights (week, kind);
  create table if not exists boss_kills (week integer primary key, hp integer not null, at integer not null);
`;

export function createApp({ file, secret, now = Date.now, joinsPerIp = 50, tgBotId = null, jwks = undefined, logger = console.log, roll = (n) => randomInt(n) }) {
  if (!secret) throw new Error('DVIZH_SECRET is required');
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  if (!db.prepare('pragma table_info(players)').all().some((col) => col.name === 'tg_id')) db.exec('alter table players add column tg_id integer');
  if (!db.prepare('pragma table_info(events)').all().some((col) => col.name === 'votes')) db.exec('alter table events add column votes integer not null default 0');
  db.exec('create unique index if not exists players_tg on players (tg_id) where tg_id is not null');
  const verifyTg = tgBotId ? telegramVerifier({ botId: tgBotId, jwks, log: logger }) : null;

  const q = {
    byToken: db.prepare('select * from players where token = ?'),
    byId: db.prepare('select * from players where id = ?'),
    byKey: db.prepare('select 1 from players where key = ?'),
    joinsFrom: db.prepare('select count(*) as n from players where ip = ? and created_at > ?'),
    playerCount: db.prepare('select count(*) as n from players'),
    insertPlayer: db.prepare('insert into players (token, name, key, ip, created_at, energy, energy_at, tg_id) values (?, ?, ?, ?, ?, ?, ?, ?)'),
    byTg: db.prepare('select * from players where tg_id = ?'),
    setTg: db.prepare('update players set tg_id = ? where id = ?'),
    setEnergy: db.prepare('update players set energy = ?, energy_at = ? where id = ?'),
    sums: db.prepare(`select coalesce(sum(gold), 0) as gold, coalesce(sum(auth), 0) as auth, coalesce(sum(votes), 0) as votes,
      coalesce(sum(case when auth > 0 then auth end), 0) as xp,
      coalesce(sum(case when week = ? then auth end), 0) as week
      from events where player = ?`),
    items: db.prepare("select ref from events where player = ? and kind = 'item'"),
    mastery: db.prepare("select ref, count(*) as n from events where player = ? and kind = 'task' group by ref"),
    districts: db.prepare("select ref from events where player = ? and kind = 'district'"),
    countKindDay: db.prepare('select count(*) as n from events where player = ? and kind = ? and day = ?'),
    bonusDays: db.prepare("select day from events where player = ? and kind = 'bonus' order by day desc limit 8"),
    event: db.prepare('insert into events (player, kind, ref, gold, auth, other, at, day, week, votes) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    donatRows: db.prepare("select kind, ref, at from events where player = ? and kind in ('donat', 'drop', 'use', 'title', 'topup') order by at, id"),
    usedFor: db.prepare("select 1 from events where player = ? and kind = 'use' and ref = ?"),
    allDonatRows: db.prepare(`select p.name, e.kind, e.ref, e.at from events e join players p on p.id = e.player
      where e.kind in ('donat', 'drop', 'use', 'title') order by e.at, e.id`),
    lastRaided: db.prepare("select max(at) as at from events where player = ? and kind = 'raided'"),
    pairRaids: db.prepare("select count(*) as n from events where player = ? and other = ? and kind = 'raid' and day = ?"),
    pairDefends: db.prepare("select count(*) as n from events where player = ? and other = ? and kind = 'defended' and day = ?"),
    pairSpits: db.prepare("select count(*) as n from events where player = ? and other = ? and kind = 'spit' and day = ?"),
    spatOn: db.prepare("select count(*) as n from events where player = ? and kind = 'spat' and day = ?"),
    playsToday: db.prepare('select count(*) as n from fights where player = ? and kind = ? and day = ?'),
    playsByKind: db.prepare('select kind, count(*) as n from fights where player = ? and day = ? group by kind'),
    recordsHigh: db.prepare(`select p.name, max(f.skill) as score from fights f join players p on p.id = f.player
      where f.kind = ? and f.day = ? and f.done_at is not null and f.won = 1 group by f.player order by score desc, min(f.done_at) limit 10`),
    myBestHigh: db.prepare("select max(skill) as s from fights where player = ? and kind = ? and day = ? and done_at is not null and won = 1"),
    myBestLow: db.prepare("select min(skill) as s from fights where player = ? and kind = ? and day = ? and done_at is not null and won = 1"),
    recordsLow: db.prepare(`select p.name, min(f.skill) as score from fights f join players p on p.id = f.player
      where f.kind = ? and f.day = ? and f.done_at is not null and f.won = 1 group by f.player order by score asc, min(f.done_at) limit 10`),
    chronicle: db.prepare(`select at, kind, who, whom, gold, auth, ref from (
        select e.at, e.kind, p.name as who, o.name as whom, e.gold, e.auth, e.ref from events e
          join players p on p.id = e.player left join players o on o.id = e.other
          where (e.kind in ('raid', 'revenge') and (e.gold > 0 or e.auth > 0)) or e.kind in ('district', 'spit')
            or (e.kind = 'slots' and e.gold >= 100) or (e.kind = 'shawarma' and e.auth >= 6)
            or (e.kind = 'donat' and e.ref in ('vip', 'shield', 'starter')) or (e.kind = 'drop' and e.ref = 'legbat')
            or (e.kind = 'topup' and e.ref = 'kidney')
        union all select * from (select created_at, 'join', name, null, 0, 0, null from players order by created_at desc limit 5)
        union all select at, 'boss', null, null, 0, 0, week from boss_kills
      ) order by at desc limit 200`),
    revengeable: db.prepare(`select e.ref, e.other, e.gold, e.auth, e.at, p.name from events e join players p on p.id = e.other
      where e.player = ? and e.kind = 'raided' and e.at > ?
      and not exists (select 1 from fights f where f.player = e.player and f.revenge = e.ref)
      order by e.at desc`),
    raidedEvent: db.prepare("select * from events where player = ? and kind = 'raided' and ref = ?"),
    feed: db.prepare(`select e.kind, e.gold, e.auth, e.at, e.ref, p.name as other from events e left join players p on p.id = e.other
      where e.player = ? and e.kind in ('raided', 'avenged', 'defended', 'bosskill', 'district', 'spat')
      order by e.id desc limit 15`),
    insertFight: db.prepare(`insert into fights (id, player, kind, target, revenge, seed, diff, hp, atk, day, week, issued_at)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    fight: db.prepare('select * from fights where id = ?'),
    finishFight: db.prepare('update fights set done_at = ?, skill = ?, damage = ?, won = ?, outcome = ? where id = ?'),
    daily: db.prepare("select skill, done_at from fights where player = ? and kind = 'daily' and day = ?"),
    bossDamage: db.prepare("select coalesce(sum(damage), 0) as d from fights where week = ? and kind in ('daily', 'boss') and done_at is not null"),
    bossDamageBy: db.prepare("select player, sum(damage) as d from fights where week = ? and kind in ('daily', 'boss') and done_at is not null and damage > 0 group by player"),
    myBossDamage: db.prepare("select coalesce(sum(damage), 0) as d from fights where week = ? and player = ? and kind in ('daily', 'boss') and done_at is not null"),
    bossKill: db.prepare('select * from boss_kills where week = ?'),
    insertKill: db.prepare('insert into boss_kills (week, hp, at) values (?, ?, ?)'),
    others: db.prepare('select id, name from players where id != ? order by id'),
    topWeek: db.prepare(`select p.name, sum(e.auth) as score from events e join players p on p.id = e.player
      where e.week = ? group by e.player having score != 0 order by score desc, min(e.id) limit 50`),
    topAll: db.prepare(`select p.name, sum(e.auth) as score from events e join players p on p.id = e.player
      group by e.player having score != 0 order by score desc, min(e.id) limit 50`),
    topDay: db.prepare(`select p.name, f.skill as score from fights f join players p on p.id = f.player
      where f.kind = 'daily' and f.day = ? and f.done_at is not null order by f.skill desc, f.done_at limit 50`),
  };

  const tx = (fn) => {
    db.exec('begin immediate');
    try {
      const out = fn();
      db.exec('commit');
      return out;
    } catch (e) {
      db.exec('rollback');
      throw e;
    }
  };

  const clock = () => {
    const t = now();
    return { t, day: R.dayOf(t), week: R.weekOf(t) };
  };

  const profile = (p, c) => {
    const s = q.sums.get(c.week, p.id);
    const level = R.levelOf(s.xp);
    const cap = R.energyCap(level);
    const items = q.items.all(p.id).map((r) => r.ref);
    const mastery = Object.fromEntries(q.mastery.all(p.id).map((r) => [r.ref, r.n]));
    return {
      id: p.id, name: p.name, tg: p.tg_id != null, gold: s.gold, auth: s.auth, votes: s.votes, xp: s.xp, week: s.week, level, cap,
      energy: R.energyNow(p.energy, p.energy_at, cap, c.t), items, mastery, ...R.statsOf(items),
    };
  };

  const spendEnergy = (p, prof, cost, c) => {
    if (prof.energy < cost) throw new Fail(400, 'Не хватает энергии');
    q.setEnergy.run(prof.energy - cost, c.t, p.id);
  };
  const addEnergy = (p, prof, amount, c) => q.setEnergy.run(prof.energy + amount, c.t, p.id);

  const log = (player, kind, c, { ref = null, gold = 0, auth = 0, other = null, votes = 0 } = {}) =>
    q.event.run(player, kind, ref === null ? null : String(ref), gold, auth, other, c.t, c.day, c.week, votes);

  const donat = (id, c) => R.donatOf(q.donatRows.all(id), c.t);
  const shieldOf = (id, c) => Math.max(0, donat(id, c).shield - c.t);
  const badges = (c) => {
    const rows = Map.groupBy(q.allDonatRows.all(), (r) => r.name);
    return Object.fromEntries([...rows].map(([name, list]) => [name, R.badgeOf(R.donatOf(list, c.t))]).filter(([, b]) => b.vip || b.title));
  };

  const streakOf = (p, c) => {
    const days = q.bonusDays.all(p.id).map((r) => r.day);
    const claimed = days[0] === c.day;
    let d = claimed ? c.day : c.day - 1, streak = 0;
    for (const day of days) {
      if (day !== d) break;
      streak++;
      d--;
    }
    return { claimed, streak: claimed ? streak : streak + 1 };
  };

  const bossState = (c, me) => {
    const kill = q.bossKill.get(c.week);
    const hp = kill ? kill.hp : R.bossHp(q.playerCount.get().n);
    const dmg = q.bossDamage.get(c.week).d;
    return { ...R.bossOf(c.week), hp, dmg: Math.min(dmg, hp), killed: !!kill, mine: me ? q.myBossDamage.get(c.week, me).d : 0 };
  };

  const isProtected = (id, c) => {
    const last = q.lastRaided.get(id).at;
    return last ? Math.max(0, last + R.PROTECT_MS - c.t) : 0;
  };

  const state = (p, c) => {
    const prof = profile(p, c);
    const daily = q.daily.get(p.id, c.day);
    const bonus = streakOf(p, c);
    const d = donat(p.id, c);
    return {
      me: { ...prof, ...R.badgeOf(d) },
      donat: d,
      now: c.t,
      day: c.day,
      week: c.week,
      weekEnds: R.weekStart(c.week + 1),
      version: R.VERSION,
      open: R.openDistricts(prof.mastery),
      drinks: q.countKindDay.get(p.id, 'drink', c.day).n,
      records: Object.fromEntries(['shawarma', 'light'].map((kind) => {
        const low = R.GAMES[kind].lowerIsBetter;
        return [kind, { best: (low ? q.recordsLow : q.recordsHigh).get(kind, c.day) ?? null, mine: (low ? q.myBestLow : q.myBestHigh).get(p.id, kind, c.day).s ?? null }];
      })),
      plays: { ...Object.fromEntries(q.playsByKind.all(p.id, c.day).filter((r) => Object.hasOwn(R.GAMES, r.kind)).map((r) => [r.kind, r.n])), slots: q.countKindDay.get(p.id, 'slots', c.day).n },
      bonus: { ready: !bonus.claimed, streak: bonus.streak, ...R.bonusFor(bonus.streak) },
      daily: daily ? { done: !!daily.done_at, skill: daily.skill ?? 0 } : null,
      boss: bossState(c, p.id),
      protectedFor: isProtected(p.id, c),
      shieldFor: Math.max(0, d.shield - c.t),
      revenge: q.revengeable.all(p.id, c.t - R.REVENGE_MS).map((r) => ({ fight: r.ref, name: r.other && r.name, gold: -r.gold, auth: -r.auth, until: r.at + R.REVENGE_MS })),
      feed: q.feed.all(p.id),
    };
  };

  const seedFor = (kind, c) =>
    kind === 'daily'
      ? parseInt(createHmac('sha256', secret).update(`daily:${c.day}`).digest('hex').slice(0, 8), 16)
      : randomBytes(4).readUInt32LE(0);

  const victimView = (v, c) => {
    const prof = profile(v, c);
    return { ...prof, hp: R.defenderHp(prof.def, prof.level), diff: R.raidDiff(prof.level) };
  };

  const startFight = (p, body, c) => tx(() => {
    const prof = profile(p, c);
    const d = donat(p.id, c);
    const kind = typeof body.kind === 'string' ? body.kind : '';
    let target = null, revenge = null, hp = null, diff = R.DAILY_DIFF, name, bet = 0;
    if (kind === 'raid') {
      const v = q.byId.get(Number(body.target));
      if (!v || v.id === p.id) throw new Fail(404, 'Нет такого пацана');
      if (d.shield) throw new Fail(400, 'Ты под крышей МВД — пока она есть, наезжать нельзя');
      if (isProtected(v.id, c)) throw new Fail(400, `${v.name} отлёживается в ЦРБ, не трогай`);
      if (shieldOf(v.id, c)) throw new Fail(400, `${v.name} под крышей МВД, не трогай`);
      if (q.pairRaids.get(p.id, v.id, c.day).n >= R.RAID_PER_PAIR_PER_DAY) throw new Fail(400, `Сегодня ты ${v.name} уже нагнул`);
      const vv = victimView(v, c);
      target = v.id; hp = vv.hp; diff = vv.diff; name = v.name;
    } else if (kind === 'revenge') {
      const e = q.raidedEvent.get(p.id, String(body.fight || ''));
      if (!e || e.at <= c.t - R.REVENGE_MS) throw new Fail(400, 'Месть протухла');
      const v = q.byId.get(e.other);
      const vv = victimView(v, c);
      target = v.id; revenge = e.ref; hp = vv.hp; diff = vv.diff; name = v.name;
    } else if (kind === 'boss' || kind === 'daily') {
      const boss = bossState(c);
      if (kind === 'boss' && boss.killed) throw new Fail(400, `${boss.name} уже лежит. Новый босс в понедельник`);
      if (kind === 'daily' && q.daily.get(p.id, c.day)) throw new Fail(400, 'Махач дня уже был. Завтра новый');
      name = boss.name;
    } else if (Object.hasOwn(R.GAMES, kind)) {
      const game = R.GAMES[kind];
      if (q.playsToday.get(p.id, kind, c.day).n >= game.perDay) throw new Fail(400, `На сегодня хватит: ${game.perDay} раз в день`);
      diff = game.bet ? Number(body.level) : 0;
      bet = game.bet ? game.bet(diff) : 0;
      if (game.bet && !bet) throw new Fail(400, 'Нет такой ставки');
      if (bet > prof.gold) throw new Fail(400, 'Не хватает голды на ставку');
      name = game.name;
    } else {
      throw new Fail(400, 'Не понял, какой махач');
    }
    spendEnergy(p, prof, Object.hasOwn(R.GAMES, kind) ? R.GAMES[kind].cost : R.COST[kind], c);
    const id = randomBytes(12).toString('base64url');
    const seed = seedFor(kind, c);
    const golden = (kind === 'raid' || kind === 'revenge') && d.kalash > 0;
    const atk = prof.atk + (golden ? R.DONAT.kalash.atk : 0);
    const tip = kind === 'shells' && d.bribe > 0 ? R.shellAnswer(R.shellSwaps(seed, diff)) : null;
    try {
      q.insertFight.run(id, p.id, kind, target, revenge, seed, diff, hp, atk, c.day, c.week, c.t);
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) throw new Fail(400, kind === 'daily' ? 'Махач дня уже был. Завтра новый' : 'Уже мстил');
      throw e;
    }
    if (bet) log(p.id, 'bet', c, { ref: id, gold: -bet });
    if (golden) log(p.id, 'use', c, { ref: `kalash:${id}` });
    if (tip !== null) log(p.id, 'use', c, { ref: `bribe:${id}` });
    return { id, kind, seed, diff, level: diff, bet, hp, atk, golden, tip, name, version: R.VERSION };
  });

  const killBossIfDead = (c) => {
    if (q.bossKill.get(c.week)) return null;
    const hp = R.bossHp(q.playerCount.get().n);
    const total = q.bossDamage.get(c.week).d;
    if (total < hp) return null;
    q.insertKill.run(c.week, hp, c.t);
    for (const { player, d } of q.bossDamageBy.all(c.week)) {
      const reward = R.bossKillReward(d / total);
      log(player, 'bosskill', c, { ref: c.week, ...reward });
    }
    return R.bossOf(c.week).name;
  };

  const settleGame = (p, f, input, c) => {
    const game = R.GAMES[f.kind];
    const elapsed = c.t - f.issued_at;
    if (elapsed > FIGHT_TTL) return { done: [0, 0, 0], out: { kind: f.kind, expired: true, result: null } };
    const result = game.score(f.seed, f.diff, input);
    if (!result) throw new Fail(400, 'Кривой ход');
    if (result.bot) return { done: [0, 0, 0], out: { kind: f.kind, bot: true, result, reward: { gold: 0, auth: 0 }, bet: 0 } };
    if (elapsed < game.minMs(f.seed, f.diff, result)) throw new Fail(400, 'Слишком быстро. Так не бывает');
    const bet = game.bet ? game.bet(f.diff) : 0;
    const reward = game.reward(result, bet);
    log(p.id, f.kind, c, { ref: f.id, ...reward });
    return { done: [result.score, 0, result.won ? 1 : 0], out: { kind: f.kind, result, reward, bet } };
  };

  const settle = (p, f, body, c) => {
    if (Object.hasOwn(R.GAMES, f.kind)) return settleGame(p, f, body.input, c);
    const taps = body.taps;
    const elapsed = c.t - f.issued_at;
    if (elapsed > FIGHT_TTL) return { done: [0, 0, 0], out: { kind: f.kind, expired: true, result: null, damage: 0, hp: f.hp } };
    if (elapsed < FIGHT_MIN) throw new Fail(400, 'Слишком быстро. Так не бывает');
    if (!R.validTaps(taps)) throw new Fail(400, 'Кривые удары');
    const result = R.judge(f.seed, f.diff, taps);
    if (R.tooClean(result)) return { done: [0, 0, 0], out: { kind: f.kind, bot: true, result, damage: 0, hp: f.hp } };
    const damage = Math.round(result.skill * R.atkMult(f.atk));
    const out = { kind: f.kind, result, damage, hp: f.hp };
    if (f.kind === 'daily' || f.kind === 'boss') {
      out.reward = f.kind === 'daily' ? R.dailyReward(result.skill) : R.bossHitReward(damage);
      log(p.id, f.kind, c, { ref: f.id, ...out.reward });
      q.finishFight.run(c.t, result.skill, damage, null, null, f.id);
      out.killed = killBossIfDead(c);
      return { done: [result.skill, damage, null], out };
    }
    if (f.kind !== 'raid' && f.kind !== 'revenge') throw new Fail(400, 'Не понял, какой махач');
    const v = q.byId.get(f.target);
    out.won = damage >= f.hp;
    if (!out.won) {
      const auth = q.pairDefends.get(v.id, p.id, c.day).n ? 0 : R.defendedAuth(profile(p, c));
      if (auth) {
        log(v.id, 'defended', c, { ref: f.id, auth, other: p.id });
        log(p.id, 'repelled', c, { ref: f.id, auth: -auth, other: v.id });
      }
      out.lost = auth;
      return { done: [result.skill, damage, 0], out };
    }
    const revenge = f.kind === 'revenge';
    const blocked = !revenge && (q.pairRaids.get(p.id, v.id, c.day).n >= R.RAID_PER_PAIR_PER_DAY || isProtected(v.id, c) || shieldOf(v.id, c) > 0 || shieldOf(p.id, c) > 0);
    out.golden = !!q.usedFor.get(p.id, `kalash:${f.id}`);
    out.loot = blocked ? { gold: 0, auth: 0, blocked: true } : { ...R.raidLoot(profile(v, c), revenge), ...(out.golden ? { auth: 0 } : {}) };
    if (!blocked) {
      log(p.id, revenge ? 'revenge' : 'raid', c, { ref: f.id, gold: out.loot.gold, auth: out.loot.auth, other: v.id });
      log(v.id, revenge ? 'avenged' : 'raided', c, { ref: f.id, gold: -out.loot.gold, auth: -out.loot.auth, other: p.id });
    }
    return { done: [result.skill, damage, 1], out };
  };

  const finishFight = (p, body, c) => {
    if (body.v !== R.VERSION) throw new Fail(409, 'Игра обновилась — перезагрузи страницу', { reload: true });
    return tx(() => {
      const f = q.fight.get(String(body.id || ''));
      if (!f || f.player !== p.id) throw new Fail(404, 'Нет такого махача');
      if (f.done_at) return { ...JSON.parse(f.outcome), repeat: true };
      const at = { t: c.t, day: f.day, week: f.week };
      const { done, out } = settle(p, f, body, at);
      q.finishFight.run(c.t, ...done, JSON.stringify(out), f.id);
      return out;
    });
  };

  const doTask = (p, body, c) => tx(() => {
    const task = R.TASKS[body.id];
    if (!task) throw new Fail(404, 'Нет такой движухи');
    const prof = profile(p, c);
    if (!R.openDistricts(prof.mastery).includes(task.district)) throw new Fail(400, 'Этот район пока не твой');
    spendEnergy(p, prof, task.energy, c);
    const gold = task.gold[0] + Math.floor(Math.random() * (task.gold[1] - task.gold[0] + 1));
    log(p.id, 'task', c, { ref: task.id, gold, auth: task.auth });
    const out = { gold, auth: task.auth };
    const d = R.DISTRICTS.find((x) => x.id === task.district);
    const mastery = { ...prof.mastery, [task.id]: (prof.mastery[task.id] || 0) + 1 };
    if (R.districtDone(d, mastery) && !q.districts.all(p.id).some((r) => r.ref === d.id)) {
      log(p.id, 'district', c, { ref: d.id, gold: d.gold, auth: d.auth });
      out.district = { name: d.name, gold: d.gold, auth: d.auth };
    }
    return out;
  });

  const buy = (p, body, c) => tx(() => {
    const prof = profile(p, c);
    if (body.id === R.DRINK.id) {
      if (q.countKindDay.get(p.id, 'drink', c.day).n >= R.DRINK.perDay) throw new Fail(400, 'Сердце не выдержит. Завтра');
      if (prof.gold < R.DRINK.price) throw new Fail(400, 'Не хватает голды');
      log(p.id, 'drink', c, { gold: -R.DRINK.price });
      addEnergy(p, prof, R.DRINK.energy, c);
      return { energy: R.DRINK.energy };
    }
    const item = typeof body.id === 'string' && Object.hasOwn(R.ITEM, body.id) ? R.ITEM[body.id] : null;
    if (!item || item.chest) throw new Fail(404, 'Барыга такого не возит');
    if (prof.items.includes(item.id)) throw new Fail(400, 'Уже есть');
    if (prof.level < item.level) throw new Fail(400, `Нужен ${item.level} уровень`);
    if (prof.gold < item.price) throw new Fail(400, 'Не хватает голды');
    log(p.id, 'item', c, { ref: item.id, gold: -item.price });
    return { item: item.id };
  });

  const topup = (p, body, c) => tx(() => {
    const id = typeof body.method === 'string' && Object.hasOwn(R.PAY, body.method) ? body.method : null;
    if (!id) throw new Fail(400, 'Таким не платят');
    const m = R.PAY[id];
    if (donat(p.id, c).pays[id] >= (m.once ? 1 : m.perDay)) throw new Fail(400, m.limit);
    const prof = profile(p, c);
    if (m.gold && prof.gold < m.gold) throw new Fail(400, 'Триада в долг не верит: не хватает голды');
    if (m.energy) spendEnergy(p, prof, m.energy, c);
    log(p.id, 'topup', c, { ref: id, gold: -(m.gold || 0), votes: m.votes });
    return { method: id, votes: m.votes };
  });

  const openChest = (p, prof, d, c) => {
    const drop = R.chestDrop(roll(R.CHEST.of));
    if ((drop.item && prof.items.includes(drop.item)) || (drop.title && d.titles.includes(drop.title))) {
      log(p.id, 'drop', c, { ref: `${drop.id}:dup`, gold: drop.dupGold });
      return { ...drop, dup: true, gold: drop.dupGold };
    }
    log(p.id, 'drop', c, { ref: drop.id, gold: drop.gold || 0 });
    if (drop.item) log(p.id, 'item', c, { ref: drop.item });
    if (drop.energy) addEnergy(p, prof, drop.energy, c);
    return drop;
  };

  const buyDonat = (p, body, c) => tx(() => {
    const prof = profile(p, c);
    const d = donat(p.id, c);
    const pay = (price) => {
      if (prof.votes < price) throw new Fail(400, 'Не хватает голосов — пополни');
    };
    if (body.id === 'title') {
      const t = typeof body.title === 'string' && Object.hasOwn(R.TITLES, body.title) ? R.TITLES[body.title] : null;
      if (!t?.price) throw new Fail(404, 'Такой титул не продаётся');
      if (d.titles.includes(body.title)) throw new Fail(400, 'Уже твой — надень в профиле');
      pay(t.price);
      log(p.id, 'donat', c, { ref: `title:${body.title}`, votes: -t.price });
      return { bought: 'title', title: body.title };
    }
    const id = typeof body.id === 'string' && Object.hasOwn(R.DONAT, body.id) ? body.id : null;
    if (!id) throw new Fail(404, 'Такого в донате нет');
    const item = R.DONAT[id];
    if (item.once && d.bought[id]) throw new Fail(400, 'Уже куплено. Это навсегда');
    if (item.perDay && d.drips >= item.perDay) throw new Fail(400, 'Вторую капельницу ЦРБ не ставит. Завтра');
    const cooldown = item.cooldownHours ? d.shieldAt + item.cooldownHours * 3600000 - c.t : 0;
    if (cooldown > 0) throw new Fail(400, `МВД крышует раз в двое суток. Следующая крыша через ${Math.ceil(cooldown / 3600000)} ч`);
    pay(item.price);
    log(p.id, 'donat', c, { ref: id, votes: -item.price });
    if (item.energy) addEnergy(p, prof, item.energy, c);
    return { bought: id, drop: id === 'chest' ? openChest(p, prof, d, c) : null };
  });

  const wearTitle = (p, body, c) => tx(() => {
    if (typeof body.id !== 'string') throw new Fail(400, 'Кривой титул');
    const id = body.id;
    if (id && !donat(p.id, c).titles.includes(id)) throw new Fail(400, 'Этот титул не твой');
    log(p.id, 'title', c, { ref: id });
    return { title: id || null };
  });

  const claimBonus = (p, c) => tx(() => {
    const s = streakOf(p, c);
    if (s.claimed) throw new Fail(400, 'Сегодня уже забирал');
    const b = R.bonusFor(s.streak);
    log(p.id, 'bonus', c, { ref: c.day, gold: b.gold, auth: b.auth });
    addEnergy(p, profile(p, c), b.energy, c);
    return { ...b, streak: s.streak };
  });

  const players = (p, c) => {
    const revenge = new Map(q.revengeable.all(p.id, c.t - R.REVENGE_MS).map((r) => [r.other, r.ref]));
    return q.others.all(p.id).map((o) => {
      const v = victimView(o, c);
      return {
        id: o.id, name: o.name, level: v.level, def: v.def, atk: v.atk, gold: v.gold, week: v.week, hp: v.hp,
        protectedFor: isProtected(o.id, c), shieldFor: shieldOf(o.id, c), raidedToday: q.pairRaids.get(p.id, o.id, c.day).n >= R.RAID_PER_PAIR_PER_DAY,
        spat: q.pairSpits.get(p.id, o.id, c.day).n > 0, spitFull: q.spatOn.get(o.id, c.day).n >= R.SPIT.perVictimPerDay,
        revenge: revenge.get(o.id) || null,
      };
    });
  };

  const top = (c) => {
    const prev = q.topWeek.all(c.week - 1).filter((r) => r.score > 0)[0];
    return {
      week: q.topWeek.all(c.week),
      all: q.topAll.all(),
      day: q.topDay.all(c.day),
      boss: bossState(c),
      smotryashchiy: prev ? prev.name : null,
      records: { shawarma: q.recordsHigh.all('shawarma', c.day), light: q.recordsLow.all('light', c.day) },
      weekEnds: R.weekStart(c.week + 1),
      badges: badges(c),
    };
  };

  const spin = (p, body, c) => tx(() => {
    const bet = Number(body.bet);
    if (!R.SLOTS.bets.includes(bet)) throw new Fail(400, 'Нет такой ставки');
    if (q.countKindDay.get(p.id, 'slots', c.day).n >= R.SLOTS.perDay) throw new Fail(400, `Казино закрыто до завтра: ${R.SLOTS.perDay} спинов в день`);
    if (profile(p, c).gold < bet) throw new Fail(400, 'Не хватает голды');
    const reels = [0, 1, 2].map(() => randomInt(R.SLOTS.symbols.length));
    const payout = R.slotsPayout(reels, bet);
    log(p.id, 'slots', c, { ref: reels.join(','), gold: payout - bet });
    return { reels, payout, bet };
  });

  const spit = (p, body, c) => tx(() => {
    const v = q.byId.get(Number(body.target));
    if (!v || v.id === p.id) throw new Fail(404, 'Нет такого пацана');
    if (q.pairSpits.get(p.id, v.id, c.day).n) throw new Fail(400, `Сегодня ты уже плевал ${v.name} в тарелку`);
    if (q.spatOn.get(v.id, c.day).n >= R.SPIT.perVictimPerDay) throw new Fail(400, `У ${v.name} в тарелке уже нет места`);
    spendEnergy(p, profile(p, c), R.SPIT.cost, c);
    const vp = profile(v, c);
    const drained = Math.min(R.SPIT.drain, Math.floor(vp.energy));
    q.setEnergy.run(vp.energy - drained, c.t, v.id);
    log(p.id, 'spit', c, { ref: drained, other: v.id });
    log(v.id, 'spat', c, { ref: drained, other: p.id });
    return { drained, name: v.name };
  });

  const partOfDay = (at) => {
    const hour = Math.floor((at - R.dayStart(R.dayOf(at))) / 3600000);
    return hour < 6 ? 'ночью' : hour < 12 ? 'утром' : hour < 18 ? 'днём' : 'вечером';
  };
  const whenOf = (at, c) => {
    const ago = c.day - R.dayOf(at);
    const day = ago === 0 ? 'сегодня' : ago === 1 ? 'вчера'
      : new Date(at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Asia/Yekaterinburg' });
    return `${day} ${partOfDay(at)}`;
  };

  const chronicle = (p, c) => {
    const rows = q.chronicle.all();
    const king = q.topWeek.all(c.week - 1).filter((r) => r.score > 0)[0];
    if (king) rows.push({ at: R.weekStart(c.week), kind: 'king', who: king.name, whom: null, gold: 0, auth: king.score, ref: null });
    const perActor = new Map();
    return rows
      .sort((a, b) => b.at - a.at)
      .filter((r) => !r.who || r.kind === 'king' || perActor.set(r.who, (perActor.get(r.who) || 0) + 1).get(r.who) <= 3)
      .slice(0, 40)
      .map(({ at, kind, who, whom, gold, auth, ref }) => ({
        when: whenOf(at, c), kind, who, whom, gold, auth,
        ref: kind === 'boss' ? R.bossOf(Number(ref)).name : kind === 'slots' || kind === 'donat' || kind === 'drop' || kind === 'topup' ? ref
          : kind === 'district' ? R.DISTRICTS.find((d) => d.id === ref)?.name : kind === 'spit' ? Number(ref) : null,
      }));
  };

  const tgClaims = async (idToken, c) => {
    if (!verifyTg) throw new Fail(503, 'Вход через Telegram не настроен');
    let claims;
    try {
      claims = await verifyTg(idToken, c.t);
    } catch {
      throw new Fail(503, 'Telegram не ответил. Попробуй через минуту');
    }
    if (!claims) throw new Fail(403, 'Telegram не подтвердил вход. Попробуй ещё раз');
    return claims;
  };

  const suggestName = (claims) => {
    const name = R.cleanName(String(claims.name || claims.given_name || claims.preferred_username || '').replace(/[^\p{L}\p{N}_\- ]/gu, '')).slice(0, 16).trim();
    return R.validName(name) && !q.byKey.get(name.toLowerCase()) ? name : '';
  };

  const join = (body, ip, c, tgId = null) => tx(() => {
    const name = R.cleanName(body.name);
    if (!R.validName(name)) throw new Fail(400, 'Имя: 2–16 букв или цифр, без телефонов');
    if (q.byKey.get(name.toLowerCase())) throw new Fail(400, 'Такое погоняло уже занято');
    if (q.joinsFrom.get(ip, c.t - R.DAY).n >= joinsPerIp) throw new Fail(429, 'Хватит регаться, завтра');
    if (tgId !== null && q.byTg.get(tgId)) throw new Fail(409, 'Этот Telegram уже привязан к игроку — войди через него');
    const token = randomBytes(18).toString('base64url');
    q.insertPlayer.run(token, name, name.toLowerCase(), ip, c.t, R.energyCap(1), c.t, tgId);
    return { token };
  });

  const authed = (req) => {
    const token = /^Bearer ([\w-]{16,64})$/.exec(req.headers.authorization || '')?.[1];
    const p = token && q.byToken.get(token);
    if (!p) throw new Fail(401, 'Кто ты? Зайди заново');
    return p;
  };

  const withState = (p, c, out) => ({ ...out, state: state(q.byId.get(p.id), c) });

  const routes = {
    'GET /healthz': () => ({ ok: true }),
    'GET /config': () => ({ tgClientId: verifyTg ? Number(tgBotId) : null }),
    'POST /join': async (req, body, ip, c) => {
      const claims = body.id_token ? await tgClaims(body.id_token, c) : null;
      const { token } = join(body, ip, c, claims ? claims.id : null);
      return { token, state: state(q.byToken.get(token), c) };
    },
    'POST /tg/login': async (req, body, ip, c) => {
      const claims = await tgClaims(body.id_token, c);
      const p = q.byTg.get(claims.id);
      return p ? { linked: true, token: p.token, state: state(p, c) } : { linked: false, suggested: suggestName(claims) };
    },
    'POST /tg/link': async (req, body, ip, c) => {
      const p = authed(req);
      const claims = await tgClaims(body.id_token, c);
      tx(() => {
        const other = q.byTg.get(claims.id);
        if (other && other.id !== p.id) throw new Fail(409, `Этот Telegram уже привязан к ${other.name}`);
        q.setTg.run(claims.id, p.id);
      });
      return withState(p, c, { linked: true });
    },
    'POST /tg/unlink': (req, body, ip, c) => {
      const p = authed(req);
      q.setTg.run(null, p.id);
      return withState(p, c, { linked: false });
    },
    'GET /me': (req, body, ip, c) => ({ state: state(authed(req), c) }),
    'POST /task': (req, body, ip, c) => { const p = authed(req); return withState(p, c, doTask(p, body, c)); },
    'POST /buy': (req, body, ip, c) => { const p = authed(req); return withState(p, c, buy(p, body, c)); },
    'POST /bonus': (req, body, ip, c) => { const p = authed(req); return withState(p, c, claimBonus(p, c)); },
    'GET /players': (req, body, ip, c) => ({ players: players(authed(req), c), badges: badges(c) }),
    'POST /topup': (req, body, ip, c) => { const p = authed(req); return withState(p, c, topup(p, body, c)); },
    'POST /donat': (req, body, ip, c) => { const p = authed(req); return withState(p, c, buyDonat(p, body, c)); },
    'POST /title': (req, body, ip, c) => { const p = authed(req); return withState(p, c, wearTitle(p, body, c)); },
    'POST /fight': (req, body, ip, c) => { const p = authed(req); return withState(p, c, { fight: startFight(p, body, c) }); },
    'POST /hit': (req, body, ip, c) => { const p = authed(req); return withState(p, c, finishFight(p, body, c)); },
    'GET /top': (req, body, ip, c) => top(c),
    'POST /slots': (req, body, ip, c) => { const p = authed(req); return withState(p, c, spin(p, body, c)); },
    'POST /spit': (req, body, ip, c) => { const p = authed(req); return withState(p, c, spit(p, body, c)); },
    'GET /chronicle': (req, body, ip, c) => ({ events: chronicle(authed(req), c), badges: badges(c) }),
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

  const clientIp = (req) => {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    return forwarded.at(-1) || req.socket.remoteAddress || '?';
  };

  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Fail(413, 'Слишком много букв')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!size) return resolve({});
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(v && typeof v === 'object' ? v : {});
      } catch {
        reject(new Fail(400, 'Кривой запрос'));
      }
    });
    req.on('error', reject);
  });

  const handle = async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204);
    try {
      const path = URL.parse(req.url, 'http://x')?.pathname || '';
      const route = routes[`${req.method} ${path.startsWith(PREFIX) ? path.slice(PREFIX.length) : path}`];
      if (!route) throw new Fail(404, 'Нет такого');
      const body = req.method === 'POST' ? await readBody(req) : {};
      send(res, 200, await route(req, body, clientIp(req), clock()));
    } catch (e) {
      if (e instanceof Fail) return send(res, e.status, { error: e.message, ...e.extra });
      console.error(e);
      send(res, 500, { error: 'Сервер прилёг. Попробуй ещё раз' });
    }
  };

  return { handle, db, close: () => db.close() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const jwksUrl = env.TG_JWKS_URL || TELEGRAM_JWKS_URL;
  const app = createApp({
    file: env.DVIZH_DB || '/data/dvizh.db',
    secret: env.DVIZH_SECRET,
    joinsPerIp: Number(env.DVIZH_JOINS_PER_IP) || undefined,
    tgBotId: env.TG_BOT_ID || null,
    jwks: () => fetch(jwksUrl, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()),
  });
  const server = createServer(app.handle).listen(Number(process.env.PORT) || 8080, () => console.log('dvizh up'));
  process.on('SIGTERM', () => server.close(() => {
    app.close();
    process.exit(0);
  }));
}
