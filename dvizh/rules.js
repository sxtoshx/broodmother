export const VERSION = 2;

export const DAY = 86400000;
const PERM = 5 * 3600000;
const FIRST_MONDAY = 4;

export const dayOf = (t) => Math.floor((t + PERM) / DAY);
export const weekOf = (t) => Math.floor((dayOf(t) - FIRST_MONDAY) / 7);
export const dayStart = (day) => day * DAY - PERM;
export const weekStart = (week) => dayStart(week * 7 + FIRST_MONDAY);

export const levelOf = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1;
export const xpFor = (level) => 40 * (level - 1) ** 2;

export const ENERGY_MS = 4 * 60000;
export const energyCap = (level) => Math.min(60, 30 + 2 * (level - 1));
export const energyNow = (stored, at, cap, now) =>
  stored >= cap ? stored : Math.min(cap, stored + Math.max(0, now - at) / ENERGY_MS);

export const NAME = /^[\p{L}\p{N}_\- ]{2,16}$/u;
export const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim();
export const validName = (name) => NAME.test(name) && (name.match(/\p{N}/gu) || []).length < 7;

export const DISTRICTS = [
  {
    id: 'center', name: 'Центр', reps: 4, gold: 300, auth: 15,
    tasks: [
      { id: 'seeds', name: 'Толкнуть семки у «Янтаря»', icon: 'amber', energy: 1, gold: [6, 14], auth: 1 },
      { id: 'polo', name: 'Помыть Поло Азиза', icon: 'license', energy: 2, gold: [14, 26], auth: 2 },
      { id: 'bottles', name: 'Сдать бутылки за «Дружбой»', icon: 'bottle', energy: 2, gold: [12, 30], auth: 2 },
      { id: 'shuher', name: 'Постоять на шухере у ларька', icon: 'hourglass', energy: 3, gold: [20, 40], auth: 3 },
      { id: 'ozon', name: 'Перепутать посылки на ПВЗ Ozon', icon: 'ozon', energy: 3, gold: [24, 44], auth: 3 },
    ],
  },
  {
    id: 'kama', name: 'Набережная Камы', reps: 6, gold: 900, auth: 40,
    tasks: [
      { id: 'som', name: 'Поймать сома в Каме', icon: 'pin', energy: 3, gold: [30, 60], auth: 4 },
      { id: 'shawarma', name: 'Крутить шаурму в «Шаурме 24»', icon: 'shawarma', energy: 4, gold: [45, 80], auth: 5 },
      { id: 'palych', name: 'Перебить номера у Палыча', icon: 'tire', energy: 4, gold: [50, 90], auth: 5 },
      { id: 'wb', name: 'Крышевать ПВЗ Wildberries', icon: 'wb', energy: 5, gold: [60, 110], auth: 7 },
      { id: 'gres', name: 'Отжать медь на ГРЭС', icon: 'gres', energy: 5, gold: [70, 120], auth: 7 },
    ],
  },
  {
    id: 'triada', name: 'Территория Триады', reps: 8, gold: 3000, auth: 120,
    tasks: [
      { id: 'parcel', name: 'Отвезти посылку Триады', icon: 'chest', energy: 5, gold: [90, 150], auth: 9 },
      { id: 'uchastkovy', name: 'Развести участкового', icon: 'mvd', energy: 6, gold: [110, 180], auth: 11 },
      { id: 'crypto', name: 'Подмять казино «Крипта»', icon: 'cards', energy: 6, gold: [120, 200], auth: 12 },
      { id: 'bridge', name: 'Устроить гонку на мосту', icon: 'race', energy: 7, gold: [140, 240], auth: 14 },
      { id: 'statue', name: 'Помолиться на статую создателю', icon: 'statue', energy: 8, gold: [160, 280], auth: 17 },
    ],
  },
];

export const TASKS = Object.fromEntries(DISTRICTS.flatMap((d) => d.tasks.map((t) => [t.id, { ...t, district: d.id, reps: d.reps }])));

export const districtDone = (d, mastery) => d.tasks.every((t) => (mastery[t.id] || 0) >= d.reps);
export const openDistricts = (mastery) => {
  const open = [];
  for (const d of DISTRICTS) {
    open.push(d.id);
    if (!districtDone(d, mastery)) break;
  }
  return open;
};

export const ITEMS = [
  { id: 'bahily', name: 'Бахилы из ЦРБ', icon: 'cross', def: 1, price: 15, level: 1, note: 'ЦРБ уважает' },
  { id: 'shiv', name: 'Заточка из ложки', icon: 'target', atk: 2, price: 150, level: 1, note: 'столовая школы №2 недосчиталась' },
  { id: 'olimpiyka', name: 'Олимпийка с рынка', icon: 'star', def: 3, price: 300, level: 1, note: 'три полоски, как у взрослых' },
  { id: 'kastet', name: 'Кастет', icon: 'skull', atk: 4, price: 450, level: 2, note: 'с гравировкой «Добрянка»' },
  { id: 'puhovik', name: 'Пуховик до пяток', icon: 'snow', def: 5, price: 800, level: 2, note: 'в нём не страшно даже на ГРЭС' },
  { id: 'bita', name: 'Бита «Триада»', icon: 'flag', atk: 7, price: 1100, level: 3, note: 'бейсбол в Добрянке никто не видел' },
  { id: 'ksiva', name: 'Ксива помощника участкового', icon: 'passport', def: 8, price: 1800, level: 4, note: 'печать кривая, но настоящая' },
  { id: 'obrez', name: 'Обрез', icon: 'gun', atk: 11, price: 2600, level: 5, note: 'из «Охоты и рыбалки», без вопросов' },
  { id: 'bronik', name: 'Бронежилет МВД', icon: 'mvd', def: 12, price: 4200, level: 6, note: 'на спине написано «НЕ СТРЕЛЯТЬ»' },
  { id: 'travmat', name: 'Травмат', icon: 'bolt', atk: 16, price: 5500, level: 7, note: 'стреляет резинкой, бьёт по самолюбию' },
  { id: 'krysha', name: 'Крыша Триады', icon: 'crown', def: 20, price: 9000, level: 9, note: 'тебя трогать себе дороже' },
  { id: 'kalash', name: 'Калаш', icon: 'gun', atk: 24, price: 12000, level: 10, note: 'дедовский, с картошкой в прикладе' },
];
export const CHEST_ITEMS = [
  { id: 'bitas', name: 'Бита Шрёдингера', icon: 'legbat', atk: 10, chest: true, note: 'то ли бьёт, то ли нет — пока не ударишь, не узнаешь' },
];
export const ITEM = Object.fromEntries([...ITEMS, ...CHEST_ITEMS].map((i) => [i.id, i]));

export const DRINK = { id: 'drink', name: 'Энергетик «Триада»', icon: 'bolt', energy: 15, price: 228, perDay: 2, note: 'сердце стучит как саб в девятке' };

export const statsOf = (items) => items.reduce((s, id) => ({ atk: s.atk + (ITEM[id]?.atk || 0), def: s.def + (ITEM[id]?.def || 0) }), { atk: 0, def: 0 });
export const atkMult = (atk) => 1 + atk / 40;

export const BOSSES = [
  { name: 'Участковый Петрович', icon: 'mvd', line: 'Документики предъявляем' },
  { name: 'Азиз на Гранте', icon: 'license', line: 'Права купил? Сдавай заново' },
  { name: 'Сом-мутант из Камы', icon: 'pin', line: 'Вырос на стоках ГРЭС' },
  { name: 'Метеорит Беписа', icon: 'meteor', line: 'Прилетел за своим' },
  { name: 'Главврач ЦРБ', icon: 'cross', line: 'Бахилы надел?' },
  { name: 'Вахтёрша «Дружбы»', icon: 'kb', line: 'После одиннадцати не пускаем' },
];
export const bossOf = (week) => BOSSES[((week % BOSSES.length) + BOSSES.length) % BOSSES.length];
export const bossHp = (players) => 2000 * Math.max(3, players);

export const bonusFor = (streak) => {
  const s = Math.min(streak, 7);
  return { gold: 50 * s, auth: s, energy: 10 };
};

export const COST = { raid: 5, boss: 8, daily: 0, revenge: 0 };
export const RAID_PER_PAIR_PER_DAY = 1;
export const PROTECT_MS = 3600000;
export const REVENGE_MS = DAY;

export const raidDiff = (targetLevel) => Math.min(0.8, 0.2 + (targetLevel - 1) * 0.04);
export const DAILY_DIFF = 0.5;
export const TYPICAL_SKILL = 200;
export const raidOdds = (hp, atk) => {
  const ratio = hp / (TYPICAL_SKILL * atkMult(atk));
  return ratio < 0.75 ? 'easy' : ratio < 1.1 ? 'even' : 'hard';
};
export const defenderHp = (def, level) => 120 + def * 5 + (level - 1) * 10;

export const raidLoot = (victim, revenge) => {
  const k = revenge ? 1.5 : 1;
  return {
    gold: Math.floor(Math.min(victim.gold * 0.1, 100 + 50 * victim.level) * k),
    auth: Math.min(Math.floor((10 + 2 * victim.level) * k), Math.max(0, victim.week)),
  };
};
export const defendedAuth = (attacker) => Math.min(3, Math.max(0, attacker.week));

export const dailyReward = (skill) => ({ gold: Math.floor(skill / 2), auth: Math.floor(skill / 6) });
export const bossHitReward = (damage) => ({ gold: Math.floor(damage / 4), auth: 0 });
export const bossKillReward = (share) => ({ gold: Math.floor(share * 4000), auth: Math.floor(share * 300) });

export const FIGHT = { ms: 12000, lead: 900, window: 150, perfect: 45, good: 95, fall: 1100, maxTaps: 240, minGap: 220 };
export const GRADE = { perfect: 10, good: 6, ok: 3 };
export const WILD_PENALTY = 2;
export const comboMult = (combo) => 1 + Math.min(combo, 20) * 0.05;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function beats(seed, diff) {
  const r = rng(seed);
  const out = [];
  let t = FIGHT.lead;
  while (t <= FIGHT.ms - 300) {
    out.push({ t, lane: r() < 0.5 ? 0 : 1 });
    const p = t / FIGHT.ms;
    const gap = (620 - 260 * p) * (1 - 0.45 * diff) * (0.8 + 0.4 * r());
    t += Math.max(FIGHT.minGap, Math.round(gap));
  }
  return out;
}

export function createJudge(list) {
  const hit = new Uint8Array(list.length);
  const n = { perfect: 0, good: 0, ok: 0, miss: 0, wild: 0 };
  let next = 0, combo = 0, maxCombo = 0, score = 0, offset = 0;
  const expire = (t) => {
    const gone = [];
    while (next < list.length && list[next].t + FIGHT.window < t) {
      if (!hit[next]) { n.miss++; combo = 0; gone.push(next); }
      next++;
    }
    return gone;
  };
  return {
    expire,
    live: () => Math.round(score),
    tap(t, lane) {
      const missed = expire(t);
      for (let j = next; j < list.length && list[j].t - FIGHT.window <= t; j++) {
        const dt = Math.abs(t - list[j].t);
        if (hit[j] || list[j].lane !== lane || dt > FIGHT.window) continue;
        const grade = dt <= FIGHT.perfect ? 'perfect' : dt <= FIGHT.good ? 'good' : 'ok';
        hit[j] = 1;
        n[grade]++;
        offset += dt;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        const gained = GRADE[grade] * comboMult(combo);
        score += gained;
        return { grade, beat: j, combo, gained, missed };
      }
      n.wild++;
      combo = 0;
      score = Math.max(0, score - WILD_PENALTY);
      return { grade: 'wild', beat: -1, combo, gained: 0, missed };
    },
    result() {
      expire(Infinity);
      const hits = n.perfect + n.good + n.ok;
      return { skill: Math.round(score), ...n, maxCombo, beats: list.length, offset: hits ? Math.round((offset / hits) * 10) / 10 : 0 };
    },
  };
}

export const tooClean = (r) => r.perfect + r.good + r.ok >= 10 && r.offset < 4;

export function validTaps(taps) {
  if (!Array.isArray(taps) || taps.length > FIGHT.maxTaps) return false;
  let last = -1;
  for (const tap of taps) {
    if (!Array.isArray(tap) || tap.length !== 2) return false;
    const [t, lane] = tap;
    if (!Number.isInteger(t) || t < last || t < 0 || t > FIGHT.ms + 1000 || (lane !== 0 && lane !== 1)) return false;
    last = t;
  }
  return true;
}

export function judge(seed, diff, taps) {
  const j = createJudge(beats(seed, diff));
  for (const [t, lane] of taps) j.tap(t, lane);
  return j.result();
}

export const SHELLS = {
  levels: [{ bet: 20, swaps: 5, ms: 520 }, { bet: 50, swaps: 8, ms: 380 }, { bet: 100, swaps: 12, ms: 280 }],
  start: 1,
  payout: 2,
};
export function shellSwaps(seed, level) {
  const r = rng(seed);
  return Array.from({ length: SHELLS.levels[level].swaps }, () => {
    const a = Math.floor(r() * 3);
    return [a, (a + 1 + Math.floor(r() * 2)) % 3];
  });
}
export const shellAnswer = (swaps) => swaps.reduce((pos, [a, b]) => (pos === a ? b : pos === b ? a : pos), SHELLS.start);

export const SHAWARMA = {
  items: [
    { name: 'Мясо', icon: 'shawarma', color: '#ff7a59' },
    { name: 'Капуста', icon: 'apple', color: '#39d353' },
    { name: 'Соус', icon: 'bottle', color: '#f2f2f5' },
    { name: 'Картошка', icon: 'cheese', color: '#ffd23f' },
  ],
  first: 3,
  rounds: 12,
  showMs: 420,
};
export function shawarmaOrder(seed) {
  const r = rng(seed);
  return Array.from({ length: SHAWARMA.first + SHAWARMA.rounds - 1 }, () => Math.floor(r() * SHAWARMA.items.length));
}

export const LIGHT = { attempts: 5, minDelay: 1200, spread: 2600, falseStart: 1000, minReaction: 100, timeout: 1500, humanSpread: 10 };
export function lightDelays(seed) {
  const r = rng(seed);
  return Array.from({ length: LIGHT.attempts }, () => LIGHT.minDelay + Math.floor(r() * LIGHT.spread));
}
export const lightReaction = (delay, tap) => {
  if (!Number.isInteger(tap)) return LIGHT.falseStart;
  const rt = tap - delay;
  return rt < LIGHT.minReaction ? LIGHT.falseStart : Math.min(rt, LIGHT.falseStart);
};

export const SLOTS = { bets: [10, 50, 100], symbols: ['seven', 'gold', 'spider', 'bolt', 'crown', 'shawarma'], perDay: 20, jackpot: 30, triple: 12, pair: 1.2 };
export const slotsPayout = (reels, bet) => {
  const [a, b, c] = reels;
  if (a === b && b === c) return bet * (a === 0 ? SLOTS.jackpot : SLOTS.triple);
  if (a === b || b === c || a === c) return Math.floor(bet * SLOTS.pair);
  return 0;
};

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

export const GAMES = {
  shells: {
    name: 'Напёрстки у рынка', icon: 'gold', cost: 0, perDay: 5,
    bet: (level) => SHELLS.levels[level]?.bet,
    score(seed, level, input) {
      if (!isInt(input?.pick, 0, 2)) return null;
      const won = input.pick === shellAnswer(shellSwaps(seed, level));
      return { score: won ? 1 : 0, won, answer: shellAnswer(shellSwaps(seed, level)) };
    },
    minMs: (seed, level) => SHELLS.levels[level].swaps * SHELLS.levels[level].ms,
    reward: (r, bet) => ({ gold: r.won ? bet * SHELLS.payout : 0, auth: 0 }),
  },
  shawarma: {
    name: 'Шаурма на скорость', icon: 'shawarma', cost: 4, perDay: 5,
    score(seed, level, input) {
      const rounds = input?.rounds;
      if (!Array.isArray(rounds) || rounds.length > SHAWARMA.rounds) return null;
      if (!rounds.every((r) => Array.isArray(r) && r.length <= SHAWARMA.first + SHAWARMA.rounds && r.every((i) => isInt(i, 0, SHAWARMA.items.length - 1)))) return null;
      const order = shawarmaOrder(seed);
      let score = 0;
      for (const [k, answer] of rounds.entries()) {
        const need = order.slice(0, SHAWARMA.first + k);
        if (answer.length !== need.length || answer.some((v, i) => v !== need[i])) break;
        score++;
      }
      return { score, won: score > 0 };
    },
    minMs: (seed, level, r) => Array.from({ length: r.score }, (_, k) => (SHAWARMA.first + k) * SHAWARMA.showMs).reduce((a, b) => a + b, 0),
    reward: (r) => ({ gold: 15 * r.score, auth: Math.min(r.score, 6) }),
  },
  light: {
    name: 'Светофор на мосту', icon: 'barrier', cost: 2, perDay: 5, lowerIsBetter: true,
    score(seed, level, input) {
      const taps = input?.taps;
      if (!Array.isArray(taps) || taps.length !== LIGHT.attempts) return null;
      if (!taps.every((t) => t === null || isInt(t, 0, LIGHT.minDelay + LIGHT.spread + LIGHT.timeout + 1000))) return null;
      const times = lightDelays(seed).map((d, i) => lightReaction(d, taps[i]));
      const score = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      const clean = times.every((t) => t < LIGHT.falseStart) && Math.max(...times) - Math.min(...times) < LIGHT.humanSpread;
      return { score, times, falseStarts: times.filter((t) => t === LIGHT.falseStart).length, won: score < LIGHT.falseStart, bot: clean };
    },
    minMs: (seed) => lightDelays(seed).reduce((a, b) => a + b, 0),
    reward: (r) => ({ gold: Math.max(0, Math.floor((600 - r.score) / 4)), auth: r.score <= 220 ? 3 : r.score <= 300 ? 2 : r.score < 450 ? 1 : 0 }),
  },
};

export const SPIT = { cost: 3, drain: 5, perVictimPerDay: 3 };

const HOUR = 3600000;

export const PACKS = [
  { id: 'p7', votes: 7, rub: 49 },
  { id: 'p100', votes: 100, rub: 699, tag: 'ВЫГОДНО' },
  { id: 'p1337', votes: 1337, rub: 9999, tag: 'ХИТ' },
];

export const PAY = {
  mama: { name: 'Мамина карта', icon: 'card', votes: 7, perDay: 1, note: 'мама одобряет 7 голосов в день', limit: 'Мама уже одобрила сегодня. Завтра' },
  kidney: { name: 'Почка (б/у)', icon: 'kidney', votes: 100, once: true, note: 'одна на всю жизнь', limit: 'Почка была одна. Вторую оставь себе' },
  gres: { name: 'Смена на ГРЭС', icon: 'gres', votes: 3, energy: 10, perDay: 5, note: 'отпахал — получил', limit: 'Смены кончились: 5 в день' },
  triada: { name: 'Пусть Триада заплатит', icon: 'skull', votes: 4, gold: 400, perDay: 3, note: 'Триада платит. Триада запомнит', limit: 'Триада на сегодня всё. Завтра' },
};

export const DONAT = {
  starter: { name: 'Стартовый набор пацана', icon: 'sale', price: 29, was: 290, once: true, vipDays: 3, energy: 30, note: 'VIP на 3 дня, Золотой калаш, капельница и титул «Пацан со стартером»' },
  vip: { name: 'VIP «Смотрящий по донату»', icon: 'crown', price: 49, vipDays: 7, note: 'корона и золотой ник везде, где тебя видно', fine: '×2 голды* · VIP-очередь в «Шаурме 24»* · *настоящая только корона' },
  drip: { name: 'Капельница энергетика', icon: 'drip', price: 12, energy: 30, perDay: 1, note: 'энергия прямо в вену. Раз в день' },
  kalash: { name: 'Золотой калаш', icon: 'goldgun', price: 20, atk: 60, note: 'на следующий наезд', fine: 'одноразовый, после наезда рассыпается. Авторитет за такой наезд не дают — только голду' },
  shield: { name: 'Крыша МВД на сутки', icon: 'shield', price: 30, hours: 24, cooldownHours: 48, note: 'сутки никто не наедет', fine: 'МВД крышует раз в двое суток. Под крышей сам не наедешь, от мести не спасает, а район узнает, что ты ссыкло' },
  bribe: { name: 'Подкупить напёрсточника', icon: 'bribe', price: 8, note: 'в следующей игре подмигнёт, где шарик' },
  chest: { name: 'Сундук Барыги', icon: 'lootbox', price: 10, note: 'шанс легендарки 0,01%*', fine: '*на самом деле 0,5% — мы же не Valve' },
  flex: { name: 'Место в топе', icon: 'trophy', price: 15, hours: 24, note: 'сутки ты первый в топе', fine: 'только на твоём экране. Остальные видят правду' },
  noads: { name: 'Отключить рекламу', icon: 'noads', price: 20, once: true, note: 'навсегда', fine: 'реклама была только в этом магазине' },
  xtwo: { name: '×2 опыт НАВСЕГДА', icon: 'xtwo', price: 5, once: true, note: 'опыт удваивается*', fine: '*в твоём воображении' },
};

export const TITLES = {
  donater: { name: 'Донатер', price: 25 },
  major: { name: 'Мажор с Камы', price: 25 },
  mamin: { name: 'Сын маминой подруги', price: 25 },
  crb: { name: 'Почётный клиент ЦРБ', price: 25 },
  starter: { name: 'Пацан со стартером' },
  lucky: { name: 'Везунчик' },
};

export const CHEST = {
  of: 10000,
  drops: [
    { id: 'socks', upTo: 5500, name: 'Носки', icon: 'sock', note: 'б/у, с дыркой. Зато тёплые' },
    { id: 'gold150', upTo: 7500, name: 'Пачка голды', icon: 'gold', gold: 150 },
    { id: 'gold400', upTo: 8500, name: 'Котлета голды', icon: 'bribe', gold: 400 },
    { id: 'drip', upTo: 9300, name: 'Капельница', icon: 'drip', energy: 30 },
    { id: 'kalash', upTo: 9800, name: 'Золотой калаш', icon: 'goldgun', charge: 'kalash' },
    { id: 'lucky', upTo: 9950, name: 'Титул «Везунчик»', icon: 'chain', title: 'lucky', dupGold: 300 },
    { id: 'legbat', upTo: 10000, name: 'Бита Шрёдингера', icon: 'legbat', item: 'bitas', dupGold: 500 },
  ],
};
export const chestDrop = (roll) => CHEST.drops.find((d) => roll < d.upTo);

const until = (rows, ms) => rows.reduce((u, r) => (Object.hasOwn(ms, r.ref) ? Math.max(u, r.at) + ms[r.ref] : u), 0);

export function donatOf(rows, now) {
  const day = dayOf(now);
  const bought = {}, payDay = {}, payEver = {};
  const charges = { kalash: 0, bribe: 0 };
  let title = null, drips = 0, shieldAt = 0;
  const titles = new Set();
  for (const r of rows) {
    if (r.kind === 'donat') {
      bought[r.ref] = (bought[r.ref] || 0) + 1;
      if (r.ref === 'drip' && dayOf(r.at) === day) drips++;
      if (r.ref === 'kalash' || r.ref === 'starter') charges.kalash++;
      if (r.ref === 'bribe') charges.bribe++;
      if (r.ref === 'shield') shieldAt = r.at;
      const t = r.ref === 'starter' ? 'starter' : r.ref.startsWith('title:') ? r.ref.slice(6) : null;
      if (t && Object.hasOwn(TITLES, t)) { titles.add(t); title = t; }
    } else if (r.kind === 'drop') {
      if (r.ref === 'kalash') charges.kalash++;
      if (r.ref === 'lucky') { titles.add('lucky'); title = 'lucky'; }
    } else if (r.kind === 'use') {
      const charge = r.ref.split(':')[0];
      if (Object.hasOwn(charges, charge)) charges[charge]--;
    } else if (r.kind === 'title') {
      title = r.ref || null;
    } else if (r.kind === 'topup') {
      payEver[r.ref] = (payEver[r.ref] || 0) + 1;
      if (dayOf(r.at) === day) payDay[r.ref] = (payDay[r.ref] || 0) + 1;
    }
  }
  const store = rows.filter((r) => r.kind === 'donat');
  const live = (t) => (t > now ? t : 0);
  return {
    vip: live(until(store, { vip: DONAT.vip.vipDays * DAY, starter: DONAT.starter.vipDays * DAY })),
    shield: live(until(store, { shield: DONAT.shield.hours * HOUR })),
    flex: live(until(store, { flex: DONAT.flex.hours * HOUR })),
    shieldAt,
    kalash: charges.kalash,
    bribe: charges.bribe,
    titles: [...titles],
    title: title && titles.has(title) ? title : null,
    bought,
    drips,
    pays: Object.fromEntries(Object.entries(PAY).map(([id, m]) => [id, (m.once ? payEver : payDay)[id] || 0])),
  };
}

export const badgeOf = (d) => ({ vip: d.vip > 0, title: d.title ? TITLES[d.title]?.name ?? null : null });
