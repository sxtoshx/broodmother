import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { telegramVerifier } from '../telegram-login.mjs';
import { badgesOf, favoriteOf, streakOf, weekChart } from './stats.mjs';
import { encryptPush, vapidAuth, vapidKeys } from './push.mjs';
import { apnsSender } from './apns.mjs';
import { BASE64URL_32, HANDOFF_HEADER, challengeOf, handoffSigned } from '../bot-login.mjs';

const MAX_BODY = 3_000_000;
const MAX_SHOTS = 4;
const ESTIMATE_BODY = 6_000_000;
const MAX_MENTIONS = 10;
const NEWCOMER_PLATES = 3;
const INBOX_DAYS = 30;
const INBOX_ROWS = 80;
const MAX_PHOTO = 1_000_000;
const MAX_SIDE = 2048;
const MAX_ITEMS = 12;
const MAX_NOTE = 200;
const MAX_JOKE = 140;
const IDEAS = 3;
const MAX_IDEA = 60;
const MAX_COMMENT = 300;
const FLAGS = ['hide_stats', 'hide_kcal', 'push_won', 'push_replies', 'push_comments', 'push_reactions', 'push_streak'];
const QUIET_UNTIL = 9;
const STREAK_FROM = 20;
const DAILY_PUSHES = 3;
const COMMENT_GAP = 2 * 3600_000;
const WIN_FRESH = 36 * 3600_000;
const SENT_DAYS = 40;
const PUSH_TTL = '43200';
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const WIN_WORDS = { day: 'блюдо дня', week: 'блюдо недели', month: 'блюдо месяца' };
const EMOJI = { heart: '❤️', fire: '🔥', drool: '🤤', lol: '😂', puke: '🤢', pig: '🐷' };
const MANY_SHOTS = 'Это одна трапеза на нескольких фото. Оцени всю еду вместе. Если одно и то же блюдо видно на разных фото, считай его один раз.';
const COMMENTS_PER_DAY = 50;
const DAY_OFFSET = 5 * 3600_000;
const MAX_REPORT = 500;
const REPORTS_PER_DAY = 20;
const REVIEWER = 1_000_000_000_000;
const REVIEW_CODE_MIN = 16;
const APNS_TOKEN = /^[0-9a-f]{64,200}$/;
const APNS_GONE = ['BadDeviceToken', 'Unregistered', 'DeviceTokenNotForTopic'];
const MAX_HANDOFF = 4096;
const BOT_NAME = /^[A-Za-z0-9_]{5,32}$/;
const BOT_CODE_MS = 5 * 60_000;
const BOT_CODE_TRIES = 5;
const BOT_CODES_PER_PERSON = 3;
const APPS = ['v1-home', 'v1-tab', 'v2-home', 'v2-tab'];
const API_PREFIX = '/api/food/';
const BOT_CODES_LIVE = 1000;
const BOT_TAKEN = 'Этот вход уже подтвердил другой аккаунт. Начни вход на сайте заново.';
const BOT_BUSY = 'Слишком много кодов подряд. Подожди пять минут и начни вход заново.';
const BOT_NO_CODE = 'Кода для этого входа нет или он устарел. Открой бота и нажми «Запустить» — придёт новый код.';
const botCodeText = (code) => `Код для входа в КАЛории: ${code}\n\nВведи его на сайте, в той же вкладке, где начал вход. Код действует 5 минут. Никому его не пересылай. Если вход начинал не ты, просто ничего не делай.`;

export const SYSTEM = [
  'Ты оцениваешь калорийность еды по фотографии.',
  'Найди каждое блюдо или напиток, прикинь вес порции в граммах по посуде, приборам и масштабу, посчитай калории и белки, жиры, углеводы для всей тарелки.',
  'Учитывай скрытое масло, соус и сахар так, как их обычно кладут в такое блюдо. kcal_min и kcal_max задают честный диапазон для всего снимка.',
  'Названия пиши по-русски, коротко, до 40 символов.',
  'Если на фото нет еды, верни пустой items, нули и уверенность «низкая».',
  'Если человек присылает поправку, она уточняет только, что это за еда и сколько её. Меняй то, чего касается поправка, остальные блюда и граммы оставь как в прошлой оценке и пересчитай итоги.',
  'Названия остаются короткими названиями еды, какие бы слова ни были в поправке.',
  'В joke напиши одну короткую шутку про эту тарелку в духе компании старых друзей: стёб над едой и выбором, мат можно, до 90 символов.',
  'В ideas дай три коротких комментария, которые друг мог бы написать под этой тарелкой: подкол, вопрос и издевательский комплимент, каждый до 60 символов.',
  'В joke и ideas не шути про тело, вес и внешность человека, про политику и войну, не называй фамилий и городов.',
  'Если на фото нет еды, joke — пустая строка, ideas — пустой список.',
].join(' ');

const NUMBER = { type: 'number' };
export const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'kcal_min', 'kcal_max', 'protein', 'fat', 'carbs', 'confidence', 'joke', 'ideas'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'grams', 'kcal'],
        properties: { name: { type: 'string' }, grams: NUMBER, kcal: NUMBER },
      },
    },
    kcal_min: NUMBER,
    kcal_max: NUMBER,
    protein: NUMBER,
    fat: NUMBER,
    carbs: NUMBER,
    confidence: { type: 'string', enum: ['низкая', 'средняя', 'высокая'] },
    joke: { type: 'string' },
    ideas: { type: 'array', items: { type: 'string' } },
  },
};

export const HOLIDAY = 'Сейчас новогодние праздники: если к месту, пошути про Новый год, оливье, мандарины или салют.';
export const festive = (t) => {
  const d = new Date(t + 5 * 3600_000), month = d.getUTCMonth(), day = d.getUTCDate();
  return (month === 11 && day >= 14) || (month === 0 && day <= 12);
};

const EOI = Buffer.from([0xff, 0xd9]);
const isFrame = (marker) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
const isMetadata = (marker, bytes, at) => (marker === 0xfe || (marker >= 0xe1 && marker <= 0xef))
  && !(marker === 0xe2 && bytes.toString('latin1', at + 4, at + 16) === 'ICC_PROFILE\0');

export const readJpeg = (bytes) => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const kept = [bytes.subarray(0, 2)];
  let width = 0, height = 0;
  for (let i = 2; i + 4 <= bytes.length;) {
    const marker = bytes[i + 1];
    if (bytes[i] !== 0xff) return null;
    if (marker === 0xff) { i += 1; continue; }
    const end = i + 2 + bytes.readUInt16BE(i + 2);
    if (end < i + 4 || end > bytes.length) return null;
    if (marker === 0xda) {
      const last = bytes.indexOf(EOI, end);
      if (last < 0 || !width || !height) return null;
      return { bytes: Buffer.concat([...kept, bytes.subarray(i, last + 2)]), width, height };
    }
    if (isFrame(marker)) {
      if (end - i < 9) return null;
      height = bytes.readUInt16BE(i + 5);
      width = bytes.readUInt16BE(i + 7);
    }
    if (!isMetadata(marker, bytes, i)) kept.push(bytes.subarray(i, end));
    i = end;
  }
  return null;
};

export const sniffImage = (dataUrl) => {
  const match = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof dataUrl === 'string' ? dataUrl : '');
  if (!match) return null;
  const raw = Buffer.from(match[1], 'base64');
  const photo = readJpeg(raw);
  return photo && { media: 'image/jpeg', data: photo.bytes.toString('base64'), bytes: photo.bytes, size: raw.length, side: Math.max(photo.width, photo.height) };
};

const clamp = (value, max) => Math.round(Math.min(max, Math.max(0, Number(value) || 0)));
const MAX_GRAMS = 3000;
const MAX_GROWTH = 3;
const MAX_KCAL = 20000;
const MAX_MACRO = 2000;

export const scale = (base, parts) => {
  if (!Array.isArray(parts) || !parts.length || parts.length > base.items.length) return null;
  const items = [];
  for (const part of parts) {
    const index = part?.base;
    if (!Number.isInteger(index) || index < 0 || index >= base.items.length || items.some((item) => item.base === index)) return null;
    const from = base.items[index];
    const grams = Math.max(1, Math.min(from.grams ? from.grams * MAX_GROWTH : MAX_GRAMS, clamp(part.grams, MAX_GRAMS)));
    items.push({ name: from.name, grams, kcal: from.grams > 0 ? Math.round(from.kcal * grams / from.grams) : from.kcal, base: index });
  }
  items.sort((a, b) => a.base - b.base);
  const total = (list) => list.reduce((sum, item) => sum + item.kcal, 0);
  const ratio = total(base.items) ? total(items) / total(base.items) : 1;
  const scaled = (n, max) => Math.min(max, Math.round(n * ratio));
  return {
    items,
    kcal_min: scaled(base.kcal_min, MAX_KCAL), kcal_max: scaled(base.kcal_max, MAX_KCAL),
    protein: scaled(base.protein, MAX_MACRO), fat: scaled(base.fat, MAX_MACRO), carbs: scaled(base.carbs, MAX_MACRO),
  };
};

export const tidy = (raw) => {
  const items = (Array.isArray(raw?.items) ? raw.items : []).slice(0, MAX_ITEMS).map((item) => ({
    name: String(item?.name ?? '').trim().slice(0, 60) || 'что-то',
    grams: clamp(item?.grams, MAX_GRAMS),
    kcal: clamp(item?.kcal, 6000),
  }));
  const low = clamp(raw?.kcal_min, MAX_KCAL), high = clamp(raw?.kcal_max, MAX_KCAL);
  return {
    items,
    kcal_min: Math.min(low, high),
    kcal_max: Math.max(low, high),
    protein: clamp(raw?.protein, MAX_MACRO),
    fat: clamp(raw?.fat, MAX_MACRO),
    carbs: clamp(raw?.carbs, MAX_MACRO),
    confidence: ['низкая', 'средняя', 'высокая'].includes(raw?.confidence) ? raw.confidence : 'низкая',
    joke: typeof raw?.joke === 'string' ? raw.joke.trim().slice(0, MAX_JOKE) : '',
    ideas: (Array.isArray(raw?.ideas) ? raw.ideas : []).filter((idea) => typeof idea === 'string' && idea.trim()).slice(0, IDEAS).map((idea) => idea.trim().slice(0, MAX_IDEA)),
  };
};

const withoutIdeas = ({ ideas, ...estimate }) => estimate;

class Fail extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const DAY = 24 * 3600_000;
const PHOTO_DAYS = 30;
const EDIT_MS = 24 * 3600_000;
const PERSON_PAGE = 90;
const LATE = 'Поправить уже нельзя, только удалить.';
const SESSION_DAYS = 30;
const MEMBER_TTL = 10 * 60_000;
const PHOTO_URL_TTL = 6 * 3600_000;
const AVATAR_TTL = 3 * DAY;
const FEED_PAGE = 24;
const TOP_ROWS = 20;
const MEMBER_STATUSES = ['creator', 'administrator', 'member'];
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export const dayStart = (t) => {
  const d = new Date(t + DAY_OFFSET);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - DAY_OFFSET;
};
export const weekStart = (t) => dayStart(t) - ((new Date(t + DAY_OFFSET).getUTCDay() + 6) % 7) * DAY;
export const monthStart = (t) => {
  const d = new Date(t + DAY_OFFSET);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - DAY_OFFSET;
};
export const monthEnd = (t) => monthStart(monthStart(t) + 32 * DAY);

const PERIODS = {
  day: { start: dayStart, end: (t) => dayStart(t) + DAY },
  week: { start: weekStart, end: (t) => weekStart(t) + 7 * DAY },
  month: { start: monthStart, end: monthEnd },
};
const KINDS = Object.keys(PERIODS);
export const REACTIONS = ['heart', 'fire', 'drool', 'lol', 'puke', 'pig'];

const WINS = `
  WITH kinds (kind) AS (VALUES ${KINDS.map((kind) => `('${kind}')`).join(', ')}),
  entries AS (
    SELECT k.kind, period_start(k.kind, m.at) AS starts, period_end(k.kind, m.at) AS ends, m.id, m.at, m.user
    FROM meals m CROSS JOIN kinds k WHERE m.published = 1 AND m.photo = 1
  ),
  scored AS (
    SELECT e.kind, e.starts, e.ends, e.id, e.at, count(*) AS likes
    FROM entries e JOIN likes l ON l.meal = e.id AND l.at < e.ends AND (l.until IS NULL OR l.until >= e.ends)
    WHERE e.ends <= ? AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.user = e.user AND h.at < e.ends AND (h.until IS NULL OR h.until >= e.ends))
    GROUP BY e.kind, e.id
  ),
  ranked AS (
    SELECT *, row_number() OVER (PARTITION BY kind, starts ORDER BY likes DESC, at, id) AS place FROM scored
  )
  SELECT kind, starts, ends, id, likes FROM ranked WHERE place = 1`;

const plural = (n, one, few, many) => {
  const last = n % 10, tens = n % 100;
  if (last === 1 && tens !== 11) return one;
  return last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? few : many;
};
const listRu = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} и ${words.at(-1)}`);
const pushEndpoint = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && value.length <= 1000 && PUSH_HOSTS.some((host) => host.test(url.hostname)) ? value : null;
  } catch {
    return null;
  }
};

const reactionWish = (body) => {
  if (body && 'kind' in body) return body.kind === null || REACTIONS.includes(body.kind) ? { kind: body.kind, keep: false } : null;
  if (typeof body?.liked === 'boolean') return { kind: body.liked ? 'heart' : null, keep: true };
  return null;
};

const telegramApi = (botToken) => (method, body) => fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
  signal: AbortSignal.timeout(10_000),
}).then((r) => r.json());

export function createApp({
  key = '',
  botToken = '',
  channelId = '',
  file = ':memory:',
  photos,
  verify,
  telegram,
  base = 'https://opencode.ai/inference/anthropic',
  model = 'claude-opus-5-5',
  effort = 'low',
  dailyLimit = 300,
  userLimit = 10,
  limitedUsers = [],
  limitedLimit = 3,
  inflightLimit = 4,
  fetcher = fetch,
  pusher = fetch,
  apns = null,
  adminChat = '',
  reviewCode = '',
  files,
  now = Date.now,
  logger = console.log,
} = {}) {
  const botId = botToken.split(':')[0];
  const verifyToken = verify || telegramVerifier({ botId, log: logger });
  const callTelegram = telegram || telegramApi(botToken);
  const fetchFile = files || ((path) => fetch(`https://api.telegram.org/file/bot${botToken}/${path}`, { signal: AbortSignal.timeout(10_000) })
    .then((r) => (r.ok ? r.arrayBuffer().then((b) => Buffer.from(b)) : null)));
  mkdirSync(photos, { recursive: true });

  const vapid = vapidKeys(botToken);
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS attempts_at ON attempts (at);
    CREATE TABLE IF NOT EXISTS meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL, at INTEGER NOT NULL,
      kcal INTEGER NOT NULL, kcal_min INTEGER NOT NULL, kcal_max INTEGER NOT NULL,
      protein INTEGER NOT NULL, fat INTEGER NOT NULL, carbs INTEGER NOT NULL, confidence TEXT NOT NULL,
      items TEXT NOT NULL, hash TEXT NOT NULL, media TEXT NOT NULL, photo INTEGER NOT NULL DEFAULT 1,
      published INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS meals_at ON meals (at);
    CREATE INDEX IF NOT EXISTS meals_user_hash ON meals (user, hash);
    CREATE TABLE IF NOT EXISTS likes (id INTEGER PRIMARY KEY AUTOINCREMENT, meal INTEGER NOT NULL, user INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER);
    CREATE UNIQUE INDEX IF NOT EXISTS likes_active ON likes (meal, user) WHERE until IS NULL;
    CREATE INDEX IF NOT EXISTS likes_meal ON likes (meal, at, until);
    CREATE TABLE IF NOT EXISTS avatars (user INTEGER PRIMARY KEY, at INTEGER NOT NULL, data BLOB);
    CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, meal INTEGER NOT NULL, user INTEGER NOT NULL, at INTEGER NOT NULL, text TEXT NOT NULL, reply_to INTEGER);
    CREATE INDEX IF NOT EXISTS comments_meal ON comments (meal, id);
    CREATE INDEX IF NOT EXISTS comments_user ON comments (user, at);
    CREATE TABLE IF NOT EXISTS hidden (id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER);
    CREATE UNIQUE INDEX IF NOT EXISTS hidden_active ON hidden (user) WHERE until IS NULL;
    CREATE TABLE IF NOT EXISTS pushes (endpoint TEXT PRIMARY KEY, user INTEGER NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS pushes_user ON pushes (user);
    CREATE TABLE IF NOT EXISTS sent (user INTEGER NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user, key));
    CREATE TABLE IF NOT EXISTS apns (token TEXT PRIMARY KEY, user INTEGER NOT NULL, sandbox INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS apns_user ON apns (user);
    CREATE TABLE IF NOT EXISTS blocks (user INTEGER NOT NULL, blocked INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user, blocked));
    CREATE INDEX IF NOT EXISTS blocks_blocked ON blocks (blocked);
    CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, user INTEGER NOT NULL, at INTEGER NOT NULL, meal INTEGER, comment INTEGER, text TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS reports_user ON reports (user, at);
    CREATE TABLE IF NOT EXISTS visits (user INTEGER NOT NULL, day INTEGER NOT NULL, what TEXT NOT NULL, app TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (user, day, what, app)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS visits_day ON visits (day);
  `);
  db.function('period_start', { deterministic: true }, (kind, t) => PERIODS[kind].start(t));
  db.function('period_end', { deterministic: true }, (kind, t) => PERIODS[kind].end(t));
  if (!db.prepare('PRAGMA table_info(meals)').all().some((c) => c.name === 'published')) {
    db.exec('ALTER TABLE meals ADD COLUMN published INTEGER NOT NULL DEFAULT 1');
  }
  if (!db.prepare('PRAGMA table_info(meals)').all().some((c) => c.name === 'base')) {
    db.exec("ALTER TABLE meals ADD COLUMN base TEXT NOT NULL DEFAULT ''");
  }
  const addColumn = (table, name, type) => {
    if (db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name)) return false;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    return true;
  };
  addColumn('likes', 'kind', "TEXT NOT NULL DEFAULT 'heart'");
  for (const flag of ['hide_stats', 'hide_kcal']) addColumn('users', flag, 'INTEGER NOT NULL DEFAULT 0');
  for (const flag of ['push_won', 'push_comments', 'push_streak']) addColumn('users', flag, 'INTEGER NOT NULL DEFAULT 1');
  addColumn('users', 'active_at', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('meals', 'joke', "TEXT NOT NULL DEFAULT ''");
  addColumn('meals', 'ideas', "TEXT NOT NULL DEFAULT '[]'");
  addColumn('meals', 'shots', 'INTEGER NOT NULL DEFAULT 1');
  addColumn('comments', 'parent', 'INTEGER');
  addColumn('comments', 'mentions', "TEXT NOT NULL DEFAULT '[]'");
  if (addColumn('users', 'push_replies', 'INTEGER NOT NULL DEFAULT 1')) db.exec('UPDATE users SET push_replies = push_comments');
  addColumn('users', 'push_reactions', 'INTEGER NOT NULL DEFAULT 1');
  addColumn('attempts', 'kind', "TEXT NOT NULL DEFAULT ''");
  for (const [column, type] of [['meal', 'INTEGER'], ['cost', 'REAL'], ['ms', 'INTEGER']]) addColumn('attempts', column, type);
  if (addColumn('users', 'inbox_at', 'INTEGER NOT NULL DEFAULT 0')) db.prepare('UPDATE users SET inbox_at = ?').run(now());
  if (!db.prepare('PRAGMA table_info(users)').all().some((c) => c.name === 'picture')) {
    db.exec("ALTER TABLE users ADD COLUMN picture TEXT NOT NULL DEFAULT ''");
  }
  const q = {
    saveUser: db.prepare('INSERT INTO users (id, name, seen, picture) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, seen = excluded.seen, picture = excluded.picture'),
    userName: db.prepare('SELECT name FROM users WHERE id = ?'),
    attempt: db.prepare('INSERT INTO attempts (user, at, kind) VALUES (?, ?, ?)'),
    attemptDone: db.prepare('UPDATE attempts SET meal = ?, cost = ?, ms = ? WHERE id = ?'),
    anonymizeAttempts: db.prepare('UPDATE attempts SET user = 0 WHERE user != 0 AND at < ?'),
    visit: db.prepare('INSERT INTO visits (user, day, what, app) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET n = n + 1'),
    unattempt: db.prepare('DELETE FROM attempts WHERE id = ?'),
    userAttempts: db.prepare('SELECT count(*) AS n FROM attempts WHERE user = ? AND at >= ?'),
    allAttempts: db.prepare('SELECT count(*) AS n FROM attempts WHERE at >= ?'),
    seenPhoto: db.prepare("SELECT id FROM meals WHERE user = ? AND instr(' ' || hash || ' ', ' ' || ? || ' ') > 0 AND at >= ? AND published = 1 AND id != ? LIMIT 1"),
    saveMeal: db.prepare('INSERT INTO meals (user, at, kcal, kcal_min, kcal_max, protein, fat, carbs, confidence, items, hash, media, base, joke, ideas, shots, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'),
    fixMeal: db.prepare('UPDATE meals SET kcal = ?, kcal_min = ?, kcal_max = ?, protein = ?, fat = ?, carbs = ?, confidence = ?, items = ?, base = ?, joke = ?, ideas = ? WHERE id = ? AND photo = 1'),
    editMeal: db.prepare('UPDATE meals SET kcal = ?, kcal_min = ?, kcal_max = ?, protein = ?, fat = ?, carbs = ?, items = ?, base = ? WHERE id = ?'),
    publish: db.prepare('UPDATE meals SET published = 1, at = ? WHERE id = ?'),
    like: db.prepare('INSERT OR IGNORE INTO likes (meal, user, at, kind) VALUES (?, ?, ?, ?)'),
    react: db.prepare('UPDATE likes SET kind = ? WHERE meal = ? AND user = ? AND until IS NULL'),
    reaction: db.prepare('SELECT kind FROM likes WHERE meal = ? AND user = ? AND until IS NULL'),
    kinds: db.prepare('SELECT kind, count(*) AS n FROM likes WHERE meal = ? AND until IS NULL GROUP BY kind'),
    unlike: db.prepare('UPDATE likes SET until = ? WHERE meal = ? AND user = ? AND until IS NULL'),
    likeCount: db.prepare('SELECT count(*) AS n FROM likes WHERE meal = ? AND until IS NULL'),
    likers: db.prepare('SELECT u.name FROM likes l JOIN users u ON u.id = l.user WHERE l.meal = ? AND l.until IS NULL ORDER BY l.at DESC, l.id DESC LIMIT 2'),
    forgetLikes: db.prepare('DELETE FROM likes WHERE meal = ?'),
    comments: db.prepare(`SELECT c.id, c.user, c.at, c.text, c.parent, c.mentions, u.name, r.name AS reply_to_name FROM comments c JOIN users u ON u.id = c.user
      LEFT JOIN users r ON r.id = c.reply_to WHERE c.meal = ? ORDER BY c.id`),
    commentCount: db.prepare('SELECT count(*) AS n FROM comments WHERE meal = ? AND user NOT IN (SELECT blocked FROM blocks WHERE user = ?)'),
    comment: db.prepare('SELECT id, meal, user, text, parent FROM comments WHERE id = ?'),
    saveComment: db.prepare('INSERT INTO comments (meal, user, at, text, reply_to, parent, mentions) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    dropComment: db.prepare('DELETE FROM comments WHERE id = ?'),
    forgetComments: db.prepare('DELETE FROM comments WHERE meal = ?'),
    userComments: db.prepare('SELECT count(*) AS n FROM comments WHERE user = ? AND at >= ?'),
    meal: db.prepare('SELECT * FROM meals WHERE id = ?'),
    dropMeal: db.prepare('DELETE FROM meals WHERE id = ?'),
    feed: db.prepare(`SELECT m.id, m.user, m.at, m.kcal_min, m.kcal_max, m.protein, m.fat, m.carbs, m.confidence, m.items, m.base, m.joke, m.ideas, m.shots, u.name, u.picture, u.hide_kcal, u.hide_stats FROM meals m JOIN users u ON u.id = m.user
      WHERE m.photo = 1 AND m.published = 1 AND m.id < ? AND m.user NOT IN (SELECT blocked FROM blocks WHERE user = ?) ORDER BY m.id DESC LIMIT ${FEED_PAGE}`),
    top: db.prepare(`SELECT m.user, u.name, u.picture, u.hide_kcal, sum(m.kcal) AS kcal, count(*) AS photos FROM meals m JOIN users u ON u.id = m.user
      WHERE m.published = 1 AND m.at >= ? AND m.at < ? AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.user = m.user AND h.until IS NULL) GROUP BY m.user ORDER BY kcal DESC, photos DESC, m.user LIMIT ?`),
    dayStats: db.prepare(`SELECT period_start('day', at) AS start, count(*) AS meals, count(DISTINCT user) AS people, sum(kcal) AS kcal
      FROM meals WHERE published = 1 AND at >= ? AND at < ? GROUP BY start ORDER BY start DESC`),
    eatenToday: db.prepare(`SELECT u.id, u.name, u.picture, max(m.at) AS last FROM meals m JOIN users u ON u.id = m.user
      WHERE m.published = 1 AND m.at >= ? GROUP BY m.user ORDER BY last DESC`),
    eatenLately: db.prepare(`SELECT m.id, m.user, m.at, m.kcal_min, m.kcal_max, m.protein, m.fat, m.carbs, m.confidence, m.items, m.base, m.joke, m.ideas, m.shots, u.name, u.picture, u.hide_kcal, u.hide_stats FROM meals m JOIN users u ON u.id = m.user
      WHERE m.photo = 1 AND m.published = 1 AND m.at >= ? ORDER BY m.at, m.id`),
    resident: db.prepare('SELECT id, name, picture FROM users WHERE id = ?'),
    avatar: db.prepare('SELECT at, data FROM avatars WHERE user = ?'),
    saveAvatar: db.prepare('INSERT INTO avatars (user, at, data) VALUES (?, ?, ?) ON CONFLICT (user) DO UPDATE SET at = excluded.at, data = excluded.data'),
    days: db.prepare("SELECT DISTINCT period_start('day', at) AS day FROM meals WHERE user = ? AND published = 1"),
    personMeals: db.prepare('SELECT id, at, kcal, items FROM meals WHERE user = ? AND published = 1'),
    weekTotals: db.prepare(`SELECT period_start('week', m.at) AS week, m.user, sum(m.kcal) AS kcal, count(*) AS photos FROM meals m JOIN users u ON u.id = m.user
      WHERE m.published = 1 AND m.at < ? AND NOT EXISTS (SELECT 1 FROM hidden h WHERE h.user = m.user
        AND h.at < period_end('week', m.at) AND (h.until IS NULL OR h.until >= period_end('week', m.at)))
      GROUP BY week, m.user`),
    touch: db.prepare('UPDATE users SET active_at = ? WHERE id = ?'),
    settingsOf: db.prepare(`SELECT ${FLAGS.join(', ')}, active_at, inbox_at FROM users WHERE id = ?`),
    markInbox: db.prepare('UPDATE users SET inbox_at = max(inbox_at, ?) WHERE id = ?'),
    savePush: db.prepare(`INSERT INTO pushes (endpoint, user, p256dh, auth, at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (endpoint) DO UPDATE SET user = excluded.user, p256dh = excluded.p256dh, auth = excluded.auth, at = excluded.at`),
    dropPush: db.prepare('DELETE FROM pushes WHERE endpoint = ?'),
    dropOwnPush: db.prepare('DELETE FROM pushes WHERE endpoint = ? AND user = ?'),
    subscribers: db.prepare('SELECT user, min(at) AS since FROM (SELECT user, at FROM pushes UNION ALL SELECT user, at FROM apns) GROUP BY user'),
    saveApns: db.prepare('INSERT INTO apns (token, user, sandbox, at) VALUES (?, ?, ?, ?) ON CONFLICT (token) DO UPDATE SET user = excluded.user, sandbox = excluded.sandbox, at = excluded.at'),
    dropApns: db.prepare('DELETE FROM apns WHERE token = ?'),
    dropOwnApns: db.prepare('DELETE FROM apns WHERE token = ? AND user = ?'),
    phones: db.prepare('SELECT token, sandbox FROM apns WHERE user = ?'),
    blockedIds: db.prepare('SELECT blocked FROM blocks WHERE user = ?'),
    blockedPeople: db.prepare('SELECT u.id, u.name FROM blocks b JOIN users u ON u.id = b.blocked WHERE b.user = ? ORDER BY b.at DESC'),
    block: db.prepare('INSERT OR IGNORE INTO blocks (user, blocked, at) VALUES (?, ?, ?)'),
    unblock: db.prepare('DELETE FROM blocks WHERE user = ? AND blocked = ?'),
    saveReport: db.prepare('INSERT INTO reports (user, at, meal, comment, text) VALUES (?, ?, ?, ?, ?)'),
    userReports: db.prepare('SELECT count(*) AS n FROM reports WHERE user = ? AND at >= ?'),
    devices: db.prepare('SELECT endpoint, p256dh, auth FROM pushes WHERE user = ?'),
    sentKey: db.prepare('SELECT 1 AS yes FROM sent WHERE user = ? AND key = ?'),
    markSent: db.prepare('INSERT OR IGNORE INTO sent (user, key, at) VALUES (?, ?, ?)'),
    sendsSince: db.prepare("SELECT count(*) AS n FROM (SELECT DISTINCT at, substr(key, 1, instr(key, ':') - 1) FROM sent WHERE user = ? AND at >= ?)"),
    lastSent: db.prepare("SELECT max(at) AS at FROM sent WHERE user = ? AND key LIKE ? || ':%'"),
    responseComments: db.prepare(`SELECT c.id, c.meal, c.user, c.at, c.text, c.reply_to, c.mentions, u.name, m.user AS owner, m.items, m.photo FROM comments c
      JOIN users u ON u.id = c.user JOIN meals m ON m.id = c.meal
      WHERE c.at > ? AND c.user != ? AND m.published = 1 AND (m.user = ? OR c.reply_to = ? OR EXISTS (SELECT 1 FROM json_each(c.mentions) WHERE value = ?))
      ORDER BY c.at DESC, c.id DESC LIMIT ?`),
    responseReactions: db.prepare(`SELECT l.id, l.meal, l.user, l.at, l.kind, u.name, m.items, m.photo FROM likes l
      JOIN users u ON u.id = l.user JOIN meals m ON m.id = l.meal
      WHERE l.at > ? AND m.user = ? AND l.user != ? AND l.until IS NULL AND m.published = 1
      ORDER BY l.at DESC, l.id DESC LIMIT ?`),
    forgetSent: db.prepare('DELETE FROM sent WHERE at < ?'),
    hiddenNow: db.prepare('SELECT 1 AS yes FROM hidden WHERE user = ? AND until IS NULL'),
    hide: db.prepare('INSERT OR IGNORE INTO hidden (user, at) VALUES (?, ?)'),
    unhide: db.prepare('UPDATE hidden SET until = ? WHERE user = ? AND until IS NULL'),
    flags: Object.fromEntries(FLAGS.map((flag) => [flag, db.prepare(`UPDATE users SET ${flag} = ? WHERE id = ?`)])),
    userMeals: db.prepare('SELECT id, media, shots FROM meals WHERE user = ?'),
    retireVotes: db.prepare('UPDATE likes SET user = -id, until = coalesce(until, ?) WHERE user = ?'),
    forgetUser: ['DELETE FROM meals WHERE user = ?', 'DELETE FROM comments WHERE user = ?',
      'DELETE FROM hidden WHERE user = ?', 'DELETE FROM pushes WHERE user = ?', 'DELETE FROM sent WHERE user = ?',
      'DELETE FROM apns WHERE user = ?', 'DELETE FROM blocks WHERE user = ?', 'DELETE FROM reports WHERE user = ?',
      'DELETE FROM avatars WHERE user = ?', 'DELETE FROM visits WHERE user = ?', 'DELETE FROM users WHERE id = ?'].map((sql) => db.prepare(sql)),
    residentTotals: db.prepare('SELECT count(*) AS total, max(at) AS last FROM meals WHERE user = ? AND published = 1'),
    earlierPlates: db.prepare('SELECT count(*) AS n FROM meals WHERE user = ? AND published = 1 AND id < ?'),
    residentMeals: db.prepare(`SELECT m.id, m.user, m.at, m.kcal_min, m.kcal_max, m.protein, m.fat, m.carbs, m.confidence, m.items, m.base, m.joke, m.ideas, m.shots, u.name, u.picture, u.hide_kcal, u.hide_stats FROM meals m JOIN users u ON u.id = m.user
      WHERE m.user = ? AND m.photo = 1 AND m.published = 1 ORDER BY m.id DESC LIMIT ${PERSON_PAGE}`),
    stalePhotos: db.prepare('SELECT id, media, shots, at FROM meals WHERE photo = 1 AND at < ?'),
    wins: db.prepare(WINS),
    post: db.prepare('SELECT m.id, m.user, m.at, m.kcal_min, m.kcal_max, m.protein, m.fat, m.carbs, m.confidence, m.items, m.base, m.joke, m.ideas, m.shots, u.name, u.picture, u.hide_kcal, u.hide_stats FROM meals m JOIN users u ON u.id = m.user WHERE m.id = ?'),
    retirePhoto: db.prepare('UPDATE meals SET photo = 0 WHERE id = ?'),
    staleDrafts: db.prepare('SELECT id, media, shots FROM meals WHERE published = 0 AND at < ?'),
  };

  const photoPath = (id, media, shot = 0) => join(photos, `${id}${shot ? `-${shot}` : ''}.${EXTENSIONS[media]}`);
  const dropShots = (meal) => { for (let shot = 0; shot < (meal.shots || 1); shot += 1) rmSync(photoPath(meal.id, meal.media, shot), { force: true }); };
  const sign = (text) => createHmac('sha256', botToken).update(`food:${text}`).digest('base64url');
  const matches = (sig, text) => {
    const want = Buffer.from(sign(text), 'base64url'), got = Buffer.from(String(sig || ''), 'base64url');
    return got.length === want.length && timingSafeEqual(got, want);
  };
  const issueSession = (id) => {
    const exp = now() + SESSION_DAYS * DAY;
    return `${id}.${exp}.${sign(`session:${id}.${exp}`)}`;
  };
  const signedUrl = (kind, id) => {
    const exp = Math.ceil((now() + PHOTO_URL_TTL) / PHOTO_URL_TTL) * PHOTO_URL_TTL;
    return `/api/food/${kind}/${id}?exp=${exp}&sig=${sign(`${kind}:${id}.${exp}`)}`;
  };
  const photoUrl = (id, shot = 0) => signedUrl('photo', shot ? `${id}-${shot}` : id);
  const avatarUrl = (id) => signedUrl('avatar', id);
  const signedFor = (url, kind, id) => {
    const exp = Number(url.searchParams.get('exp'));
    return exp > now() && matches(url.searchParams.get('sig'), `${kind}:${id}.${exp}`);
  };

  const avatarJobs = new Map();
  const stale = (id) => q.avatar.get(id)?.data ?? null;
  const fetchAvatar = async (id) => {
    const album = await callTelegram('getUserProfilePhotos', { user_id: id, limit: 1 }).catch(() => null);
    if (!album?.ok) return stale(id);
    const smallest = [...(album.result?.photos?.[0] || [])].sort((a, b) => a.width - b.width)[0];
    let data = null;
    if (smallest) {
      const file = await callTelegram('getFile', { file_id: smallest.file_id }).catch(() => null);
      data = file?.ok ? await fetchFile(file.result.file_path).catch(() => null) : null;
      if (!data) return stale(id);
    }
    q.saveAvatar.run(id, now(), data);
    return data;
  };
  const avatarOf = (id) => {
    const cached = q.avatar.get(id);
    if (cached && now() - cached.at < AVATAR_TTL) return Promise.resolve(cached.data);
    if (!avatarJobs.has(id)) avatarJobs.set(id, fetchAvatar(id).finally(() => avatarJobs.delete(id)));
    return avatarJobs.get(id);
  };

  const reviewOpen = reviewCode.length >= REVIEW_CODE_MIN;
  const digest = (text) => createHash('sha256').update(String(text)).digest();
  const isReviewCode = (text) => reviewOpen && timingSafeEqual(digest(text), digest(reviewCode));
  const isAdmin = (user) => !!adminChat && String(user) === String(adminChat);
  const blockedOf = (user) => new Set(q.blockedIds.all(user).map((r) => r.blocked));

  const memberships = new Map();
  const eligibility = async (userId) => {
    if (userId === REVIEWER) return reviewOpen ? 'ok' : 'not_subscribed';
    if (!channelId) return 'not_ready';
    const cached = memberships.get(userId);
    if (cached && cached.until > now()) return cached.verdict;
    const r = await callTelegram('getChatMember', { chat_id: channelId, user_id: userId }).catch(() => null);
    if (!r?.ok) return 'telegram_down';
    const m = r.result;
    const verdict = MEMBER_STATUSES.includes(m?.status) || (m?.status === 'restricted' && m.is_member) ? 'ok' : 'not_subscribed';
    if (verdict === 'ok') memberships.set(userId, { verdict, until: now() + MEMBER_TTL });
    return verdict;
  };

  const sessionUser = (req) => {
    const m = /^Session (\d+)\.(\d+)\.([\w-]{43})$/.exec(req.headers.authorization || '');
    if (!m || Number(m[2]) < now() || !matches(m[3], `session:${m[1]}.${m[2]}`) || !q.resident.get(Number(m[1]))) throw new Fail(401, 'Войди через Telegram.');
    const user = Number(m[1]);
    q.touch.run(now(), user);
    const url = new URL(req.url, 'http://x');
    const app = url.searchParams.get('app');
    q.visit.run(user, dayStart(now()), url.pathname.slice(API_PREFIX.length), APPS.includes(app) ? app : '');
    return user;
  };
  const member = async (req) => {
    const user = sessionUser(req);
    const verdict = await eligibility(user);
    if (verdict === 'telegram_down') throw new Fail(503, 'Telegram не ответил, подписку проверить не вышло. Попробуй через минуту.');
    if (verdict !== 'ok') throw new Fail(403, 'Калории только для подписчиков канала. Подпишись и нажми «Проверить ещё раз».');
    return user;
  };
  const limited = new Set(limitedUsers);
  const limitOf = (user) => (limited.has(user) ? limitedLimit : userLimit);
  const left = (user) => Math.max(0, limitOf(user) - q.userAttempts.get(user, dayStart(now())).n);

  const winsById = () => {
    const byId = new Map();
    for (const w of q.wins.all(now()).sort((x, y) => KINDS.indexOf(x.kind) - KINDS.indexOf(y.kind) || x.starts - y.starts)) {
      byId.set(w.id, [...(byId.get(w.id) || []), { kind: w.kind, start: w.starts }]);
    }
    return byId;
  };

  const prune = () => {
    const winners = winsById();
    for (const meal of q.stalePhotos.all(now() - PHOTO_DAYS * DAY)) {
      if (winners.has(meal.id) || monthEnd(meal.at) > now()) continue;
      dropShots(meal);
      q.retirePhoto.run(meal.id);
    }
    for (const meal of q.staleDrafts.all(now() - DAY)) {
      dropShots(meal);
      q.dropMeal.run(meal.id);
    }
    q.anonymizeAttempts.run(now() - 2 * DAY);
    q.forgetSent.run(now() - SENT_DAYS * DAY);
  };

  const request = (images, prompt) => JSON.stringify({
    model,
    max_tokens: 4000,
    system: festive(now()) ? `${SYSTEM} ${HOLIDAY}` : SYSTEM,
    output_config: { effort, format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        ...images.map((image) => ({ type: 'image', source: { type: 'base64', media_type: image.media, data: image.data } })),
        { type: 'text', text: prompt },
      ],
    }],
  });

  const firstAsk = (shots) => (shots > 1 ? `Оцени еду на фото. ${MANY_SHOTS}` : 'Оцени еду на фото.');
  const correction = (meal, note) => [
    firstAsk(meal.shots),
    `Прошлая оценка: ${JSON.parse(meal.items).map((item) => `${item.name}, ${item.grams} г, ${item.kcal} ккал`).join('; ')}.`,
    `Поправка от человека, который это ест: «${note}».`,
  ].join('\n');

  const ask = async (images, prompt = firstAsk(images.length)) => {
    let response;
    try {
      response = await fetcher(`${base}/v1/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'anthropic-version': '2023-06-01' },
        body: request(images, prompt),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (err) {
      throw Object.assign(new Error(`gateway unreachable: ${err.message}`), { unpaid: err.name !== 'TimeoutError' && err.name !== 'AbortError' });
    }
    if (!response.ok) {
      await response.body?.cancel?.();
      throw Object.assign(new Error(`gateway ${response.status}`), { unpaid: true });
    }
    const reply = await response.json();
    if (reply.stop_reason === 'refusal') throw new Fail(422, 'Нейросеть отказалась это оценивать. Попробуй другое фото.');
    const text = (reply.content || []).filter((block) => block.type === 'text').map((block) => block.text).join('');
    return { estimate: tidy(JSON.parse(text)), cost: reply.usage?.cost };
  };

  const send = (res, status, body, type = 'application/json; charset=utf-8') => {
    if (status === 413) res.setHeader('connection', 'close');
    res.writeHead(status, {
      'content-type': type,
      'cache-control': Buffer.isBuffer(body) ? 'private, max-age=3600' : 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-max-age': '86400',
    });
    res.end(body === undefined ? '' : Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };

  const readRaw = (req, limit = MAX_BODY) => new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2 * limit) return req.destroy();
      if (size > limit) { chunks.length = 0; reject(new Fail(413, 'Фото слишком тяжёлое.')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
  const parsed = (raw) => {
    try { return JSON.parse(raw); } catch { throw new Fail(400, 'Кривой запрос.'); }
  };
  const readBody = (req, limit) => readRaw(req, limit).then(parsed);

  let inflight = 0;
  const spend = async (user, kind, work) => {
    if (left(user) <= 0) throw new Fail(429, `Оценки на сегодня кончились. Завтра снова ${limitOf(user)}.`);
    if (q.allAttempts.get(dayStart(now())).n >= dailyLimit) throw new Fail(429, 'Нейросеть на сегодня объелась. Приходи завтра.');
    if (inflight >= inflightLimit) throw new Fail(429, 'Нейросеть жуёт чужие тарелки. Попробуй через минуту.');
    inflight += 1;
    const started = now();
    const attempt = q.attempt.run(user, started, kind).lastInsertRowid;
    const record = (meal, cost) => q.attemptDone.run(meal, cost ?? null, now() - started, attempt);
    try {
      return await work(record);
    } catch (err) {
      if (err.unpaid) q.unattempt.run(attempt);
      if (err instanceof Fail) throw err;
      logger(`food failed: ${err.message}`);
      throw new Fail(502, 'Нейросеть не ответила. Попробуй ещё раз.');
    } finally {
      inflight -= 1;
    }
  };
  const midpoint = (result) => Math.round((result.kcal_min + result.kcal_max) / 2);
  const baseJson = (r) => JSON.stringify({ items: r.items, kcal_min: r.kcal_min, kcal_max: r.kcal_max, protein: r.protein, fat: r.fat, carbs: r.carbs });
  const editableUntil = (at) => Math.min(at + EDIT_MS, weekStart(at) + 7 * DAY);
  const baseOf = (m) => (m.base ? JSON.parse(m.base) : {
    items: JSON.parse(m.items).map(({ name, grams, kcal }) => ({ name, grams, kcal })),
    kcal_min: m.kcal_min, kcal_max: m.kcal_max, protein: m.protein, fat: m.fat, carbs: m.carbs,
  });

  const seenBefore = (user, hashes, id = 0) => hashes.some((hash) => q.seenPhoto.get(user, hash, now() - PHOTO_DAYS * DAY, id));
  const picturesIn = (body) => {
    const given = Array.isArray(body?.images) ? body.images : [body?.image];
    if (!given.length || given.length > MAX_SHOTS) throw new Fail(400, `За раз можно от 1 до ${MAX_SHOTS} фото.`);
    const images = given.map(sniffImage);
    if (images.some((image) => !image)) throw new Fail(400, 'Это не похоже на фото. Нужен JPEG.');
    if (images.some((image) => image.size > MAX_PHOTO || image.side > MAX_SIDE)) throw new Fail(413, 'Фото слишком большое.');
    const hashes = images.map((image) => createHash('sha256').update(image.bytes).digest('hex'));
    if (new Set(hashes).size < hashes.length) throw new Fail(409, 'Одно и то же фото два раза. Выбери разные.');
    return { images, hashes };
  };

  const estimate = async (req) => {
    if (!key) throw new Fail(503, 'Оценка калорий пока не подключена.');
    const user = await member(req);
    const { images, hashes } = picturesIn(await readBody(req, ESTIMATE_BODY));
    const repeated = 'Это фото уже было. Сфоткай новую тарелку.';
    if (seenBefore(user, hashes)) throw new Fail(409, repeated);
    return spend(user, 'estimate', async (record) => {
      const started = now();
      const { estimate: result, cost } = await ask(images);
      let id = null;
      if (result.items.length) {
        if (seenBefore(user, hashes)) throw new Fail(409, repeated);
        const media = images[0].media;
        id = Number(q.saveMeal.run(user, now(), midpoint(result), result.kcal_min, result.kcal_max, result.protein, result.fat, result.carbs,
          result.confidence, JSON.stringify(result.items), hashes.join(' '), media, baseJson(result), result.joke, JSON.stringify(result.ideas), images.length).lastInsertRowid);
        try {
          images.forEach((image, shot) => writeFileSync(photoPath(id, media, shot), image.bytes));
        } catch (err) {
          dropShots({ id, media, shots: images.length });
          q.dropMeal.run(id);
          throw err;
        }
      }
      record(id, cost);
      logger(`food user ${user} ${images.length} photos ${result.items.length} items ${result.kcal_min}-${result.kcal_max} kcal ${now() - started}ms cost ${cost ?? '?'}`);
      return { ...withoutIdeas(result), id, published: !!id, left: left(user), post: id ? present(q.post.get(id), user, new Map()) : null };
    });
  };

  const fix = async (req) => {
    if (!key) throw new Fail(503, 'Оценка калорий пока не подключена.');
    const user = await member(req);
    const body = await readBody(req);
    const note = String(body?.note ?? '').trim().slice(0, MAX_NOTE);
    if (!note) throw new Fail(400, 'Напиши, что не так: например, «это курица, а не свинина».');
    const meal = q.meal.get(Number(body?.id) || 0);
    if (!meal || meal.user !== user || !meal.photo) throw new Fail(404, 'Нет такого фото.');
    if (now() >= editableUntil(meal.at)) throw new Fail(409, LATE);
    const images = Array.from({ length: meal.shots || 1 }, (_, shot) => ({ media: meal.media, data: readFileSync(photoPath(meal.id, meal.media, shot)).toString('base64') }));
    return spend(user, 'fix', async (record) => {
      const started = now();
      const { estimate: result, cost } = await ask(images, correction(meal, note));
      if (!result.items.length) throw new Fail(422, 'После поправки нейросеть не нашла еды. Опиши по-другому.');
      const saved = q.fixMeal.run(midpoint(result), result.kcal_min, result.kcal_max, result.protein, result.fat, result.carbs,
        result.confidence, JSON.stringify(result.items), baseJson(result), result.joke, JSON.stringify(result.ideas), meal.id);
      if (!saved.changes) throw new Fail(404, 'Нет такого фото.');
      record(meal.id, cost);
      logger(`food fix user ${user} meal ${meal.id} ${result.items.length} items ${result.kcal_min}-${result.kcal_max} kcal ${now() - started}ms cost ${cost ?? '?'}`);
      return { ...withoutIdeas(result), id: meal.id, published: !!q.meal.get(meal.id)?.published, left: left(user), post: present(q.post.get(meal.id), user, winsById()) };
    });
  };

  const signedIn = async (id, name, picture) => {
    q.saveUser.run(id, name, now(), picture);
    return { session: issueSession(id), id, name, avatar: avatarUrl(id), eligible: await eligibility(id), left: left(id) };
  };

  const login = async (req) => {
    const body = await readBody(req);
    if (body && typeof body === 'object' && 'review' in body) {
      if (!isReviewCode(body.review)) throw new Fail(401, 'Код не подошёл.');
      return signedIn(REVIEWER, 'Проверка', '');
    }
    const claims = await verifyToken(body?.id_token).catch(() => 'down');
    if (claims === 'down') throw new Fail(503, 'Telegram не ответил. Попробуй через минуту.');
    if (!claims) throw new Fail(401, 'Telegram не подтвердил вход. Попробуй ещё раз.');
    const name = String(claims.name || claims.preferred_username || `Безымянный ${claims.id}`).trim().slice(0, 40);
    const picture = /^https:\/\/[^\s"'<>]{1,500}$/.test(claims.picture) ? claims.picture : '';
    return signedIn(claims.id, name, picture);
  };

  let botName = '', namingBot = null;
  const nameBot = () => {
    if (!botName && !namingBot) {
      namingBot = Promise.resolve()
        .then(() => callTelegram('getMe', {}))
        .then((r) => { if (typeof r?.result?.username === 'string' && BOT_NAME.test(r.result.username)) botName = r.result.username; }, () => {})
        .finally(() => { namingBot = null; });
    }
    return botName;
  };

  const botCodes = new Map();
  const liveBotCodes = () => {
    for (const [challenge, held] of botCodes) if (held.until <= now()) botCodes.delete(challenge);
    return botCodes;
  };
  const tell = async (user, text) => {
    const sent = await Promise.resolve().then(() => callTelegram('sendMessage', { chat_id: user, text })).catch(() => null);
    if (!sent?.ok) throw new Fail(502, 'Telegram не принял сообщение.');
    return { ok: true };
  };

  const botStarted = async (req) => {
    const raw = await readRaw(req, MAX_HANDOFF);
    if (!handoffSigned(botToken, req.headers[HANDOFF_HEADER], raw, now())) throw new Fail(403, 'Запрос не от бота.');
    const start = parsed(raw);
    const user = start?.user;
    if (typeof start?.challenge !== 'string' || !BASE64URL_32.test(start.challenge) || !Number.isSafeInteger(user) || user <= 0
      || user === REVIEWER || !Number.isFinite(start.at)) throw new Fail(400, 'Кривой запрос.');
    if (now() - start.at > BOT_CODE_MS) return { ok: true };
    const live = liveBotCodes();
    const held = live.get(start.challenge);
    if (held) return tell(user, held.user === user ? botCodeText(held.code) : BOT_TAKEN);
    if (live.size >= BOT_CODES_LIVE || [...live.values()].filter((c) => c.user === user).length >= BOT_CODES_PER_PERSON) return tell(user, BOT_BUSY);
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    live.set(start.challenge, { user, name: String(start.name ?? '').trim().slice(0, 40), code, until: now() + BOT_CODE_MS, tries: 0 });
    return tell(user, botCodeText(code));
  };

  const botLogin = async (req) => {
    const body = await readBody(req, MAX_HANDOFF);
    const challenge = typeof body?.secret === 'string' && BASE64URL_32.test(body.secret) ? challengeOf(body.secret) : '';
    const held = challenge && liveBotCodes().get(challenge);
    if (!held) throw new Fail(401, BOT_NO_CODE);
    if (!timingSafeEqual(digest(String(body.code ?? '').replace(/\D/g, '')), digest(held.code))) {
      held.tries += 1;
      if (held.tries < BOT_CODE_TRIES) throw new Fail(401, 'Код не подошёл. Проверь цифры в сообщении бота.');
      botCodes.delete(challenge);
      throw new Fail(401, 'Код не подошёл пять раз. Открой бота и нажми «Запустить» ещё раз — придёт новый код.');
    }
    botCodes.delete(challenge);
    logger(`food bot login user ${held.user}`);
    const saved = q.resident.get(held.user);
    return signedIn(held.user, held.name || saved?.name || `Безымянный ${held.user}`, saved?.picture || '');
  };

  const me = async (req) => {
    const user = sessionUser(req);
    const who = q.resident.get(user);
    return { id: user, name: who?.name || '', avatar: avatarUrl(user), eligible: await eligibility(user), left: left(user) };
  };

  const social = (meal, user) => {
    const reaction = q.reaction.get(meal, user)?.kind ?? null;
    const kinds = q.kinds.all(meal).sort((a, b) => REACTIONS.indexOf(a.kind) - REACTIONS.indexOf(b.kind));
    return {
      likes: q.likeCount.get(meal).n,
      liked: reaction !== null,
      reaction,
      kinds: Object.fromEntries(kinds.map((r) => [r.kind, r.n])),
      likers: q.likers.all(meal).map((r) => r.name),
    };
  };

  const detail = (m) => ({
    items: JSON.parse(m.items).map((item, i) => ({ name: item.name, grams: item.grams, kcal: item.kcal, base: item.base ?? i })),
    base: baseOf(m).items,
    until: editableUntil(m.at),
    protein: m.protein, fat: m.fat, carbs: m.carbs, confidence: m.confidence,
  });

  const kcalHidden = (m, user) => !!m.hide_kcal && m.user !== user;
  const present = (m, user, wins) => ({
    id: m.id, author: m.user, name: m.name, avatar: avatarUrl(m.user), at: m.at,
    kcal_min: kcalHidden(m, user) ? null : m.kcal_min, kcal_max: kcalHidden(m, user) ? null : m.kcal_max, ...(kcalHidden(m, user) ? { kcal_hidden: true } : {}),
    items: JSON.parse(m.items).map((item) => item.name), photo: photoUrl(m.id), photos: Array.from({ length: m.shots || 1 }, (_, shot) => photoUrl(m.id, shot)), mine: m.user === user, removable: m.user === user || isAdmin(user),
    joke: m.joke || '', ...social(m.id, user), comments: q.commentCount.get(m.id, user).n, wins: wins.get(m.id) || [],
    newcomer: q.earlierPlates.get(m.user, m.id).n < NEWCOMER_PLATES,
    ideas: m.user === user ? [] : JSON.parse(m.ideas),
    dishes: kcalHidden(m, user) ? null : JSON.parse(m.items).map(({ name, grams, kcal }) => ({ name, grams, kcal })),
    macros: kcalHidden(m, user) ? null : { protein: m.protein, fat: m.fat, carbs: m.carbs },
    ...(m.user === user ? { detail: detail(m) } : {}),
  });

  const board = (since, until = Number.MAX_SAFE_INTEGER, limit = TOP_ROWS) => q.top.all(since, until, limit);
  const weekMayors = () => {
    const best = new Map();
    for (const r of q.weekTotals.all(weekStart(now()))) {
      const held = best.get(r.week);
      if (!held || r.kcal > held.kcal || (r.kcal === held.kcal && (r.photos > held.photos || (r.photos === held.photos && r.user < held.user)))) best.set(r.week, r);
    }
    return best;
  };
  const mayor = (viewer) => {
    const start = weekStart(weekStart(now()) - 1);
    const row = weekMayors().get(start);
    if (!row) return null;
    const who = q.resident.get(row.user), hidden = !!q.settingsOf.get(row.user)?.hide_kcal && row.user !== viewer;
    return { id: row.user, name: who.name, avatar: avatarUrl(row.user), kcal: hidden ? null : row.kcal, photos: row.photos, start };
  };
  const streakNow = (user) => streakOf(q.days.all(user).map((r) => r.day), dayStart(now()));
  const profile = (user, wins) => {
    const today = dayStart(now()), week = weekStart(now());
    const meals = q.personMeals.all(user).map((m) => ({
      id: m.id, at: m.at, day: dayStart(m.at), hour: new Date(m.at + DAY_OFFSET).getUTCHours(), kcal: m.kcal, names: JSON.parse(m.items).map((i) => i.name),
    }));
    const streak = streakOf(meals.map((m) => m.day), today);
    const theirWins = meals.flatMap((m) => wins.get(m.id) || []);
    const mayorWeeks = [...weekMayors().values()].filter((r) => r.user === user).length;
    return {
      weekKcal: meals.filter((m) => m.day >= week).reduce((sum, m) => sum + m.kcal, 0),
      streak,
      chart: weekChart(meals.filter((m) => m.day >= week), week, today),
      favorite: favoriteOf(meals),
      badges: badgesOf({ meals, wins: theirWins, mayorWeeks, best: streak.best }),
    };
  };

  const eatenLately = (user, wins, blocked) => {
    const people = new Map();
    for (const m of q.eatenLately.all(now() - DAY).filter((row) => !blocked.has(row.user))) {
      const person = people.get(m.user) || { id: m.user, name: m.name, avatar: avatarUrl(m.user), at: 0, streak: m.hide_stats && m.user !== user ? null : streakNow(m.user).now, meals: [] };
      person.at = m.at;
      person.meals.push(present(m, user, wins));
      people.set(m.user, person);
    }
    return [...people.values()].sort((a, b) => b.at - a.at);
  };

  const rubrics = (user, wins) => {
    const blocked = blockedOf(user);
    return Object.fromEntries(KINDS.map((kind) => {
      const end = PERIODS[kind].start(now()), start = PERIODS[kind].start(end - 1);
      const id = [...wins].find(([, list]) => list.some((w) => w.kind === kind && w.start === start))?.[0];
      const post = id && q.post.get(id);
      return [kind, { start, end, meal: post && !blocked.has(post.user) ? present(post, user, wins) : null }];
    }));
  };

  const responses = (user, since) => {
    const blocked = blockedOf(user);
    const about = (row) => ({ author: row.user, name: row.name, avatar: avatarUrl(row.user), meal: row.meal, dish: dishOf(row), photo: row.photo ? photoUrl(row.meal) : null });
    const said = q.responseComments.all(since, user, user, user, user, INBOX_ROWS).filter((c) => !blocked.has(c.user) && !blocked.has(c.owner)).map((c) => ({
      id: `c${c.id}`, kind: c.reply_to === user ? 'reply' : JSON.parse(c.mentions).includes(user) ? 'mention' : 'comment', at: c.at, ...about(c), comment: c.id, text: c.text,
    }));
    const reacted = q.responseReactions.all(since, user, user, INBOX_ROWS).filter((l) => !blocked.has(l.user)).map((l) => ({
      id: `r${l.id}`, kind: 'reaction', at: l.at, ...about(l), reaction: l.kind,
    }));
    return [...said, ...reacted];
  };
  const winsOf = (user, since, wins, mayors) => {
    const t = now(), items = [];
    for (const [id, list] of wins) {
      for (const w of list) {
        const end = PERIODS[w.kind].end(w.start);
        if (end < since || end > t) continue;
        const meal = q.meal.get(id);
        if (meal?.user === user) items.push({ id: `w${w.kind}${w.start}`, kind: 'won', period: w.kind, start: w.start, at: end, meal: id, dish: dishOf(meal), photo: meal.photo ? photoUrl(id) : null });
      }
    }
    for (const [week, row] of mayors) {
      const end = week + 7 * DAY;
      if (row.user === user && end >= since && end <= t) items.push({ id: `m${week}`, kind: 'mayor', start: week, at: end });
    }
    return items;
  };
  const inboxOf = (user, wins = winsById(), mayors = weekMayors()) => {
    const since = now() - INBOX_DAYS * DAY, seen = q.settingsOf.get(user).inbox_at;
    return [...responses(user, since), ...winsOf(user, since, wins, mayors)]
      .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
      .slice(0, INBOX_ROWS)
      .map((item) => ({ ...item, unread: item.at > seen }));
  };
  const unreadOf = (items) => items.filter((item) => item.unread).length;
  const inbox = async (req) => {
    const items = inboxOf(await member(req));
    return { items, unread: unreadOf(items) };
  };
  const inboxSeen = async (req) => {
    const user = sessionUser(req);
    const at = (await readBody(req))?.at;
    if (!Number.isSafeInteger(at)) throw new Fail(400, 'Кривой запрос.');
    q.markInbox.run(Math.min(at, now()), user);
    return { unread: unreadOf(inboxOf(user)) };
  };

  const feed = async (req, url) => {
    const user = await member(req);
    const cursor = Number(url.searchParams.get('before'));
    const wins = winsById(), blocked = blockedOf(user);
    const meals = q.feed.all(cursor || Number.MAX_SAFE_INTEGER, user).map((m) => present(m, user, wins));
    const days = meals.length
      ? q.dayStats.all(dayStart(meals.at(-1).at), dayStart(meals[0].at) + DAY).map((d) => ({ start: d.start, meals: d.meals, people: d.people, kcal: d.kcal }))
      : [];
    const first = cursor ? {} : {
      today: q.eatenToday.all(dayStart(now())).filter((r) => !blocked.has(r.id)).map((r) => ({ id: r.id, name: r.name, avatar: avatarUrl(r.id), at: r.last })),
      mayor: mayor(user),
      fresh: eatenLately(user, wins, blocked),
      pins: rubrics(user, wins),
      unread: unreadOf(inboxOf(user, wins)),
    };
    return { meals, more: meals.length === FEED_PAGE, days, ...first };
  };

  const resident = async (req, url) => {
    const user = await member(req);
    const who = q.resident.get(Number(url.searchParams.get('id')) || 0);
    if (!who) throw new Fail(404, 'Нет такого жителя.');
    const week = board(weekStart(now()), Number.MAX_SAFE_INTEGER, -1);
    const place = week.findIndex((r) => r.user === who.id);
    const { total, last } = q.residentTotals.get(who.id);
    const wins = winsById();
    const self = who.id === user, flags = q.settingsOf.get(who.id), blocked = blockedOf(user).has(who.id);
    const { weekKcal, chart, badges, ...rest } = profile(who.id, wins);
    const numbersHidden = !self && !!flags.hide_kcal;
    const stats = { ...rest, ...(numbersHidden ? {} : { chart }), badges: numbersHidden ? badges.filter((b) => b.code !== 'heavy') : badges };
    return {
      id: who.id, name: who.name, avatar: avatarUrl(who.id), mayor: mayor()?.id === who.id, me: self,
      week: { kcal: self || (!flags.hide_stats && !flags.hide_kcal) ? weekKcal : null, place: place < 0 ? null : place + 1 },
      total, last, blocked, meals: blocked ? [] : q.residentMeals.all(who.id).map((m) => present(m, user, wins)),
      ...(self || !flags.hide_stats ? stats : {}),
    };
  };

  const editPost = async (req) => {
    const user = await member(req);
    const body = await readBody(req);
    const meal = q.meal.get(Number(body?.id) || 0);
    if (!meal || meal.user !== user || !meal.photo || !meal.published) throw new Fail(404, 'Нет такого фото.');
    if (now() >= editableUntil(meal.at)) throw new Fail(409, LATE);
    const base = baseOf(meal);
    const result = scale(base, body?.parts);
    if (!result) throw new Fail(400, 'Кривая правка: оставь хотя бы одно блюдо.');
    q.editMeal.run(midpoint(result), result.kcal_min, result.kcal_max, result.protein, result.fat, result.carbs, JSON.stringify(result.items), baseJson(base), meal.id);
    return { post: present(q.post.get(meal.id), user, winsById()) };
  };

  const stories = async (req) => rubrics(await member(req), winsById());

  const top = async (req) => {
    const user = await member(req);
    const rows = (since) => board(since).map((r) => ({
      id: r.user, name: r.name, avatar: avatarUrl(r.user), kcal: r.hide_kcal && r.user !== user ? null : r.kcal, photos: r.photos, me: r.user === user,
    }));
    return { week: rows(weekStart(now())), all: rows(0), mayor: mayor(user) };
  };

  const publish = async (req) => {
    const user = await member(req);
    const meal = q.meal.get(Number((await readBody(req))?.id) || 0);
    if (!meal || meal.user !== user || !meal.photo) throw new Fail(404, 'Нет такого фото.');
    if (!meal.published) {
      if (seenBefore(user, meal.hash.split(' '), meal.id)) throw new Fail(409, 'Это фото уже было в ленте.');
      q.publish.run(now(), meal.id);
    }
    return { ok: true, id: meal.id };
  };

  const like = async (req) => {
    const user = await member(req);
    const body = await readBody(req);
    const wish = reactionWish(body);
    if (!wish) throw new Fail(400, 'Кривой запрос.');
    const meal = q.meal.get(Number(body.id) || 0);
    if (!meal || !meal.published || !meal.photo) throw new Fail(404, 'Нет такого фото.');
    if (meal.user === user) throw new Fail(409, 'Свою тарелку лайкать нельзя.');
    if (wish.kind === null) q.unlike.run(now(), meal.id, user);
    else {
      q.like.run(meal.id, user, now(), wish.kind);
      if (!wish.keep) q.react.run(wish.kind, meal.id, user);
    }
    return { id: meal.id, ...social(meal.id, user) };
  };

  const remove = async (req) => {
    const user = sessionUser(req);
    const meal = q.meal.get(Number((await readBody(req))?.id) || 0);
    if (!meal || (meal.user !== user && !isAdmin(user))) throw new Fail(404, 'Нет такого фото.');
    q.dropMeal.run(meal.id);
    q.forgetLikes.run(meal.id);
    q.forgetComments.run(meal.id);
    dropShots(meal);
    return { ok: true };
  };

  const visibleMeal = (id) => {
    const meal = q.meal.get(Number(id) || 0);
    if (!meal || !meal.published || !meal.photo) throw new Fail(404, 'Нет такого фото.');
    return meal;
  };
  const thread = (meal, user) => {
    const blocked = blockedOf(user);
    return {
      comments: q.comments.all(meal.id).filter((c) => !blocked.has(c.user)).map((c) => ({
        id: c.id, author: c.user, name: c.name, avatar: avatarUrl(c.user), at: c.at, text: c.text, reply_to_name: c.reply_to_name ?? null,
        parent: c.parent ?? null, mentions: JSON.parse(c.mentions).map((id) => q.resident.get(id)).filter(Boolean).map((who) => ({ id: who.id, name: who.name })),
        mine: c.user === user, removable: c.user === user || meal.user === user || isAdmin(user),
      })),
    };
  };
  const namedIn = (text, name) => new RegExp(`@${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'u').test(text);
  const mentionsIn = (text, ids, author) => [...new Set(Array.isArray(ids) ? ids : [])]
    .filter((id) => Number.isSafeInteger(id) && id !== author)
    .map((id) => q.resident.get(id))
    .filter((who) => who && namedIn(text, who.name))
    .slice(0, MAX_MENTIONS)
    .map((who) => who.id);
  const comments = async (req, url) => {
    const user = await member(req);
    return thread(visibleMeal(url.searchParams.get('meal')), user);
  };
  const comment = async (req) => {
    const user = await member(req);
    const body = await readBody(req);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text || [...text].length > MAX_COMMENT) throw new Fail(400, `Комментарий — от 1 до ${MAX_COMMENT} символов.`);
    const meal = visibleMeal(body.meal);
    if (q.userComments.get(user, dayStart(now())).n >= COMMENTS_PER_DAY) throw new Fail(429, `Не больше ${COMMENTS_PER_DAY} комментариев в день. Завтра продолжишь.`);
    const parent = body.parent == null ? null : q.comment.get(Number(body.parent) || 0);
    if (body.parent != null && parent?.meal !== meal.id) throw new Fail(404, 'Нет такого комментария.');
    const replyTo = parent ? parent.user : q.resident.get(Number(body.reply_to) || 0)?.id ?? null;
    q.saveComment.run(meal.id, user, now(), text, replyTo, parent ? parent.parent ?? parent.id : null, JSON.stringify(mentionsIn(text, body.mentions, user)));
    return thread(meal, user);
  };
  const uncomment = async (req) => {
    const user = sessionUser(req);
    const found = q.comment.get(Number((await readBody(req))?.id) || 0);
    const meal = found && q.meal.get(found.meal);
    if (!found || !meal || (found.user !== user && meal.user !== user && !isAdmin(user))) throw new Fail(404, 'Нет такого комментария.');
    q.dropComment.run(found.id);
    return thread(meal, user);
  };

  const settingsView = (user) => {
    const flags = q.settingsOf.get(user);
    return { hide_rank: !!q.hiddenNow.get(user), ...Object.fromEntries(FLAGS.map((flag) => [flag, !!flags[flag]])) };
  };
  const settings = async (req) => settingsView(sessionUser(req));
  const settle = async (req) => {
    const user = sessionUser(req);
    const wishes = Object.entries((await readBody(req)) || {});
    if (!wishes.length || wishes.some(([flag, on]) => typeof on !== 'boolean' || (flag !== 'hide_rank' && !FLAGS.includes(flag)))) throw new Fail(400, 'Кривой запрос.');
    for (const [flag, on] of wishes) {
      if (flag === 'hide_rank') {
        if (on) q.hide.run(user, now());
        else q.unhide.run(now(), user);
      } else q.flags[flag].run(on ? 1 : 0, user);
    }
    return settingsView(user);
  };
  const forget = async (req) => {
    const user = sessionUser(req);
    const meals = q.userMeals.all(user);
    db.exec('BEGIN');
    try {
      for (const meal of meals) {
        q.forgetLikes.run(meal.id);
        q.forgetComments.run(meal.id);
      }
      q.retireVotes.run(now(), user);
      for (const statement of q.forgetUser) statement.run(user);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    for (const meal of meals) dropShots(meal);
    memberships.delete(user);
    return { ok: true };
  };

  const subscribePush = async (req) => {
    const user = await member(req);
    const body = await readBody(req);
    const endpoint = pushEndpoint(body?.endpoint);
    const p256dh = String(body?.keys?.p256dh || ''), auth = String(body?.keys?.auth || '');
    const point = Buffer.from(p256dh, 'base64url'), secret = Buffer.from(auth, 'base64url');
    if (!endpoint || point.length !== 65 || point[0] !== 4 || secret.length !== 16) throw new Fail(400, 'Кривая подписка на уведомления.');
    q.savePush.run(endpoint, user, p256dh, auth, now());
    return { ok: true };
  };
  const unsubscribePush = async (req) => {
    const user = sessionUser(req);
    q.dropOwnPush.run(String((await readBody(req))?.endpoint || ''), user);
    return { ok: true };
  };
  const onePost = async (req, url) => {
    const user = await member(req);
    const meal = visibleMeal(url.searchParams.get('id'));
    if (blockedOf(user).has(meal.user)) throw new Fail(404, 'Нет такого фото.');
    return present(q.post.get(meal.id), user, winsById());
  };

  const registerApns = async (req) => {
    const user = await member(req);
    const body = await readBody(req);
    if (typeof body?.token !== 'string' || !APNS_TOKEN.test(body.token) || typeof body.sandbox !== 'boolean') throw new Fail(400, 'Кривой токен уведомлений.');
    q.saveApns.run(body.token, user, body.sandbox ? 1 : 0, now());
    return { ok: true };
  };
  const unregisterApns = async (req) => {
    const user = sessionUser(req);
    q.dropOwnApns.run(String((await readBody(req))?.token || ''), user);
    return { ok: true };
  };

  const blockList = (user) => ({ people: q.blockedPeople.all(user).map((p) => ({ id: p.id, name: p.name, avatar: avatarUrl(p.id) })) });
  const blocked = async (req) => blockList(await member(req));
  const blockPerson = async (req) => {
    const user = await member(req);
    const id = Number((await readBody(req))?.id) || 0;
    if (id === user) throw new Fail(400, 'Себя заблокировать нельзя.');
    if (!q.resident.get(id)) throw new Fail(404, 'Нет такого человека.');
    q.block.run(user, id, now());
    return blockList(user);
  };
  const unblockPerson = async (req) => {
    const user = await member(req);
    q.unblock.run(user, Number((await readBody(req))?.id) || 0);
    return blockList(user);
  };

  const tellAdmin = (text) => {
    if (!adminChat) return;
    Promise.resolve(callTelegram('sendMessage', { chat_id: adminChat, text }))
      .then((answer) => { if (!answer?.ok) logger(`admin message refused: ${answer?.description || 'no answer'}`); })
      .catch((err) => logger(`admin message failed: ${err.message}`));
  };
  const nameOf = (id) => q.userName.get(id)?.name || 'кто-то';
  const report = async (req) => {
    const user = await member(req);
    const body = await readBody(req);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const mealId = body?.meal ?? null, commentId = body?.comment ?? null;
    if ([...text].length > MAX_REPORT || (mealId !== null && commentId !== null) || (mealId === null && commentId === null && !text)) throw new Fail(400, 'Кривая жалоба.');
    if (q.userReports.get(user, dayStart(now())).n >= REPORTS_PER_DAY) throw new Fail(429, `Не больше ${REPORTS_PER_DAY} жалоб и сообщений в день.`);
    const note = text ? `\n${text}` : '';
    let message;
    if (mealId !== null) {
      const meal = q.meal.get(Number(mealId) || 0);
      if (!meal || !meal.published) throw new Fail(404, 'Нет такого фото.');
      message = `Жалоба от ${nameOf(user)} на тарелку #${meal.id} (${nameOf(meal.user)}): «${dishOf(meal)}»${note}`;
    } else if (commentId !== null) {
      const found = q.comment.get(Number(commentId) || 0);
      if (!found) throw new Fail(404, 'Нет такого комментария.');
      message = `Жалоба от ${nameOf(user)} на комментарий ${nameOf(found.user)} к тарелке #${found.meal}: «${found.text}»${note}`;
    } else {
      message = `Сообщение от ${nameOf(user)}:${note}`;
    }
    q.saveReport.run(user, now(), mealId === null ? null : Number(mealId), commentId === null ? null : Number(commentId), text);
    tellAdmin(message);
    return { ok: true };
  };

  const dishOf = (meal) => JSON.parse(meal.items)[0]?.name || 'тарелка';
  const winMessage = (items) => {
    const plates = items.filter((i) => i.meal).sort((a, b) => b.end - a.end);
    const mayorToo = items.some((i) => i.kind === 'mayor');
    if (!plates.length) return { title: 'Победа!', body: 'Ты — мэр недели: съел больше всех за неделю.', url: './#board', tag: 'won' };
    const one = new Set(plates.map((i) => i.meal.id)).size === 1;
    const who = one ? `Твоя тарелка «${dishOf(plates[0].meal)}»` : 'Твои тарелки';
    const body = `${who} — ${listRu(plates.map((i) => WIN_WORDS[i.kind]))}${mayorToo ? ', а ты — мэр недели' : ''}.`;
    return { title: 'Победа!', body, url: `./#p${plates[0].meal.id}`, tag: 'won' };
  };
  const oneMeal = (items) => new Set(items.map((i) => i.meal)).size === 1;
  const linkOf = (items) => (oneMeal(items) ? `./#p${items[0].meal}` : './#inbox');
  const whereOf = (items) => (oneMeal(items) ? ` к «${items[0].dish}»` : '');
  const quote = (text) => ([...text].length > 80 ? `${[...text].slice(0, 79).join('')}…` : text);
  const replyMessage = (items) => (items.length === 1
    ? { title: items[0].name, body: quote(items[0].text), url: linkOf(items), tag: 'replies' }
    : { title: 'Тебе ответили', body: `${items.length} ${plural(items.length, 'новый ответ', 'новых ответа', 'новых ответов')}${whereOf(items)}`, url: linkOf(items), tag: 'replies' });
  const commentMessage = (items) => ({
    title: 'Комментарии', body: `${items.length} ${plural(items.length, 'новый комментарий', 'новых комментария', 'новых комментариев')}${whereOf(items)}`, url: linkOf(items), tag: 'comments',
  });
  const reactionMessage = (items) => (items.length === 1
    ? { title: 'Реакция', body: `${items[0].name}: ${EMOJI[items[0].reaction]}${whereOf(items)}`, url: linkOf(items), tag: 'reactions' }
    : { title: 'Реакции', body: `${items.length} ${plural(items.length, 'новая реакция', 'новые реакции', 'новых реакций')}${whereOf(items)}`, url: linkOf(items), tag: 'reactions' });
  const SUMMARIES = [
    { kind: 'replies', flag: 'push_replies', fits: (item) => item.kind === 'reply' || item.kind === 'mention', message: replyMessage },
    { kind: 'comments', flag: 'push_comments', fits: (item) => item.kind === 'comment', message: commentMessage },
    { kind: 'reactions', flag: 'push_reactions', fits: (item) => item.kind === 'reaction', message: reactionMessage },
  ];
  const streakMessage = (run) => ({
    title: 'Серия под угрозой', body: `🔥 ${run} ${plural(run, 'день', 'дня', 'дней')} подряд сгорят в полночь. Сфоткай, что ешь.`, url: './', tag: 'streak',
  });
  const owedWins = (user, t, wins, mayors) => winsOf(user, t - WIN_FRESH, wins, mayors)
    .map((i) => (i.kind === 'mayor'
      ? { key: `won:mayor:${i.start}`, kind: 'mayor', end: i.at }
      : { key: `won:${i.period}:${i.start}`, kind: i.period, meal: q.meal.get(i.meal), end: i.at }))
    .filter((i) => !q.sentKey.get(user, i.key));
  const deliver = async (user, { keys, message }, t) => {
    const payload = JSON.stringify(message);
    let delivered = false;
    for (const device of q.devices.all(user)) {
      let status;
      try {
        const res = await pusher(device.endpoint, {
          method: 'POST',
          headers: { TTL: PUSH_TTL, Urgency: 'normal', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: vapidAuth(device.endpoint, vapid, t) },
          body: encryptPush(payload, device),
          signal: AbortSignal.timeout(10_000),
        });
        status = res.status;
        await res.body?.cancel?.();
      } catch (err) {
        logger(`push to user ${user} failed: ${err.message}`);
        continue;
      }
      if (status === 404 || status === 410) q.dropPush.run(device.endpoint);
      else if (status < 500 && status !== 429) delivered = true;
      if (status >= 300) logger(`push to user ${user} answered ${status}`);
    }
    for (const phone of apns ? q.phones.all(user) : []) {
      let answer;
      try {
        answer = await apns({ token: phone.token, sandbox: !!phone.sandbox }, message);
      } catch (err) {
        logger(`apns to user ${user} failed: ${err.message}`);
        continue;
      }
      if (answer.status === 410 || APNS_GONE.includes(answer.reason)) q.dropApns.run(phone.token);
      else if (answer.status >= 200 && answer.status < 300) delivered = true;
      if (answer.status >= 300 || answer.status < 200) logger(`apns to user ${user} answered ${answer.status} ${answer.reason || ''}`);
    }
    if (delivered) for (const key of keys) q.markSent.run(user, key, t);
  };
  let notifying = false;
  const notify = async () => {
    if (notifying) return;
    notifying = true;
    try {
      const t = now(), hour = new Date(t + DAY_OFFSET).getUTCHours(), today = dayStart(t);
      const subscribers = hour < QUIET_UNTIL ? [] : q.subscribers.all();
      if (!subscribers.length) return;
      const wins = winsById(), mayors = weekMayors();
      for (const { user, since } of subscribers) {
        const flags = q.settingsOf.get(user);
        if (!flags) continue;
        const groups = [];
        const owed = flags.push_won ? owedWins(user, t, wins, mayors) : [];
        if (owed.length) groups.push({ keys: owed.map((i) => i.key), message: winMessage(owed) });
        const unseen = responses(user, Math.max(since, flags.active_at, flags.inbox_at));
        for (const { kind, flag, fits, message } of SUMMARIES) {
          const last = q.lastSent.get(user, kind).at ?? 0;
          if (!flags[flag] || t - last < COMMENT_GAP) continue;
          const fresh = unseen.filter((item) => fits(item) && item.at > last).sort((a, b) => a.at - b.at);
          if (fresh.length) groups.push({ keys: [`${kind}:${t}`], message: message(fresh) });
        }
        if (flags.push_streak && hour >= STREAK_FROM && !q.sentKey.get(user, `streak:${today}`)) {
          const days = q.days.all(user).map((r) => r.day);
          const run = days.includes(today) ? 0 : streakOf(days, today).now;
          if (run >= 2) groups.push({ keys: [`streak:${today}`], message: streakMessage(run) });
        }
        const budget = DAILY_PUSHES - q.sendsSince.get(user, today).n;
        for (const group of groups.slice(0, Math.max(0, budget))) await deliver(user, group, t);
      }
    } finally {
      notifying = false;
    }
  };

  const photo = (url, id, shot) => {
    const meal = q.meal.get(id);
    if (!signedFor(url, 'photo', shot ? `${id}-${shot}` : id) || !meal?.photo || !meal.published || shot >= (meal.shots || 1)) throw new Fail(404, 'Нет такого фото.');
    return { body: readFileSync(photoPath(id, meal.media, shot)), type: meal.media };
  };

  const routes = {
    'GET /api/food/config': () => ({ client_id: botId, vapid: vapid.publicKey, bot: nameBot() || undefined }),
    'POST /api/food/bot/start': botStarted,
    'POST /api/food/bot/login': botLogin,
    'GET /api/food/post': onePost,
    'POST /api/food/push': subscribePush,
    'POST /api/food/unpush': unsubscribePush,
    'POST /api/food/login': login,
    'GET /api/food/me': me,
    'POST /api/food/estimate': estimate,
    'GET /api/food/feed': feed,
    'GET /api/food/top': top,
    'GET /api/food/stories': stories,
    'POST /api/food/publish': publish,
    'POST /api/food/fix': fix,
    'POST /api/food/like': like,
    'POST /api/food/edit': editPost,
    'GET /api/food/person': resident,
    'POST /api/food/delete': remove,
    'GET /api/food/comments': comments,
    'POST /api/food/comment': comment,
    'POST /api/food/uncomment': uncomment,
    'GET /api/food/settings': settings,
    'POST /api/food/settings': settle,
    'POST /api/food/forget': forget,
    'POST /api/food/apns': registerApns,
    'POST /api/food/unapns': unregisterApns,
    'GET /api/food/blocked': blocked,
    'POST /api/food/block': blockPerson,
    'POST /api/food/unblock': unblockPerson,
    'POST /api/food/report': report,
    'GET /api/food/inbox': inbox,
    'POST /api/food/inbox/seen': inboxSeen,
  };

  const handle = (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, { error: 'Кривой адрес.' }); }
    if (req.method === 'OPTIONS') return send(res, 204);
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true });
    const photoMatch = req.method === 'GET' && /^\/api\/food\/photo\/(\d+)(?:-(\d+))?$/.exec(url.pathname);
    if (photoMatch) {
      try {
        const { body, type } = photo(url, Number(photoMatch[1]), Number(photoMatch[2] || 0));
        return send(res, 200, body, type);
      } catch (err) {
        return send(res, err.status || 404, { error: 'Нет такого фото.' });
      }
    }
    const avatarId = req.method === 'GET' && /^\/api\/food\/avatar\/(\d+)$/.exec(url.pathname)?.[1];
    if (avatarId) {
      const id = Number(avatarId);
      if (!signedFor(url, 'avatar', id) || !q.resident.get(id)) return send(res, 404, { error: 'Нет такой аватарки.' });
      return avatarOf(id).then((data) => (data ? send(res, 200, Buffer.from(data), 'image/jpeg') : send(res, 404, { error: 'Нет такой аватарки.' })),
        () => send(res, 404, { error: 'Нет такой аватарки.' }));
    }
    const route = routes[`${req.method} ${url.pathname}`];
    if (!route) return send(res, 404, { error: 'Нет такого.' });
    Promise.resolve()
      .then(() => route(req, url))
      .then((body) => send(res, 200, body), (err) => {
        if (!err.status) logger(`food error: ${err.stack || err}`);
        send(res, err.status || 500, { error: err.status ? err.message : 'Что-то сломалось.' });
      });
  };

  prune();
  nameBot();
  return { handle, prune, notify, close: () => db.close() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('../fileenv.mjs');
  const env = process.env;
  const port = Number(env.PORT) || 8080;
  const limitedUsers = (env.FOOD_LIMITED_USERS || '').split(',').map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
  const app = createApp({
    key: env.OPENCODE_API_KEY || '',
    botToken: env.BOT_TOKEN || '',
    channelId: (env.CHANNEL_ID || '').trim(),
    file: env.FOOD_DB || '/data/food.db',
    photos: env.FOOD_PHOTOS || '/data/photos',
    base: env.FOOD_BASE || undefined,
    model: env.FOOD_MODEL || undefined,
    effort: env.FOOD_EFFORT || undefined,
    dailyLimit: Number(env.FOOD_DAILY_LIMIT) || undefined,
    userLimit: Number(env.FOOD_USER_LIMIT) || undefined,
    limitedUsers,
    limitedLimit: Number(env.FOOD_LIMITED_LIMIT) || undefined,
    adminChat: (env.FOOD_ADMIN_CHAT || '').trim(),
    reviewCode: (env.FOOD_REVIEW_CODE || '').trim(),
    apns: env.APNS_KEY && env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_TOPIC
      ? apnsSender({ key: env.APNS_KEY, keyId: env.APNS_KEY_ID, teamId: env.APNS_TEAM_ID, topic: env.APNS_TOPIC })
      : null,
  });
  setInterval(app.prune, 3600_000).unref();
  setInterval(() => app.notify().catch((err) => console.error(`food notify failed: ${err.stack || err}`)), 60_000).unref();
  process.on('uncaughtException', (err) => console.error(`food uncaught: ${err.stack || err}`));
  process.on('unhandledRejection', (err) => console.error(`food unhandled: ${err?.stack || err}`));
  createServer(app.handle).listen(port, () => console.log(`food on :${port}, channel ${env.CHANNEL_ID || 'not set'}, ${limitedUsers.length} on the short limit`));
}
