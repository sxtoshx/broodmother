import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../tools/food-server/server.mjs';

const PORT = Number(process.env.PORT) || 8790;
const PLATES = process.argv[2];
const REVIEW_CODE = '7351-2026-0412-8890';
const MEMBERS = new Set([101, 202, 303, 505, 606, 707]);
const DISHES = [
  { items: [{ name: 'Пельмени со сметаной', grams: 300, kcal: 690 }], kcal_min: 600, kcal_max: 780, protein: 28, fat: 34, carbs: 62, confidence: 'высокая', joke: 'Пельмени в одиночку — это уже не ужин, это заявление.' },
  { items: [{ name: 'Шаурма', grams: 350, kcal: 720 }, { name: 'Кола', grams: 330, kcal: 140 }], kcal_min: 760, kcal_max: 960, protein: 30, fat: 36, carbs: 90, confidence: 'средняя', joke: 'Шаурма с колой: диетолог закрыл вкладку.' },
  { items: [{ name: 'Гречка с курицей', grams: 320, kcal: 450 }], kcal_min: 380, kcal_max: 520, protein: 38, fat: 10, carbs: 48, confidence: 'высокая', joke: 'Гречка с курицей: скучно, зато пресс где-то рядом.' },
  { items: [{ name: 'Бургер', grams: 280, kcal: 650 }, { name: 'Картошка фри', grams: 150, kcal: 460 }], kcal_min: 980, kcal_max: 1250, protein: 32, fat: 58, carbs: 110, confidence: 'средняя', joke: 'Бургер с фри — классика выходного дня во вторник.' },
];

let turn = 0;
const fetcher = async () => {
  const dish = DISHES[turn++ % DISHES.length];
  return { ok: true, status: 200, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(dish) }], usage: { cost: 0 } }) };
};
const told = [];
const telegram = async (method, body) => {
  if (method === 'getChatMember') return { ok: true, result: { status: MEMBERS.has(body.user_id) ? 'member' : 'left' } };
  if (method === 'sendMessage') { told.push(body.text); console.log(`admin: ${body.text}`); return { ok: true }; }
  return { ok: true, result: { photos: [] } };
};
const verify = async (token) => {
  const match = /^dev:(\d+):(.+)$/.exec(String(token || ''));
  return match ? { id: Number(match[1]), name: match[2] } : null;
};

const clock = { shift: 0 };
const dir = mkdtempSync(join(tmpdir(), 'kal-e2e-'));
const app = createApp({
  key: 'e2e', botToken: '7000000001:e2e-secret', channelId: '-100', file: join(dir, 'food.db'), photos: join(dir, 'photos'),
  verify, telegram, fetcher, reviewCode: REVIEW_CODE, adminChat: '1', now: () => Date.now() + clock.shift, logger: () => {},
  pusher: async () => ({ ok: true, status: 201, body: null }), apns: async () => ({ status: 200 }),
});

const server = createServer((req, res) => {
  if (req.url === '/e2e/told') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(told));
  }
  app.handle(req, res);
});
await new Promise((done) => server.listen(PORT, '127.0.0.1', done));

const base = `http://127.0.0.1:${PORT}/api/food`;
const call = async (path, session, body) => {
  const res = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(session ? { authorization: `Session ${session}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} ${res.status} ${data.error}`);
  return data;
};
const login = async (id, name) => (await call('/login', null, { id_token: `dev:${id}:${name}` })).session;
const plates = PLATES ? readdirSync(PLATES).filter((f) => f.endsWith('.jpg')).sort().map((f) => readFileSync(join(PLATES, f))) : [];
let plate = 0;
const picture = () => `data:image/jpeg;base64,${plates[plate++ % plates.length].toString('base64')}`;
const post = async (session) => (await call('/estimate', session, { image: picture() })).id;
const album = async (session, count) => (await call('/estimate', session, { images: Array.from({ length: count }, picture) })).id;

const ann = await login(101, 'Аня'), bob = await login(202, 'Боб'), eve = await login(303, 'Ева');
await login(404, 'Дима');
await login(505, 'Гоша');
await login(606, 'Лиза');
const day = 24 * 3600_000;
if (plates.length >= 9) {
  clock.shift = -day;
  const yesterday = [await post(ann), await post(bob)];
  await call('/like', eve, { id: yesterday[0], kind: 'fire' });
  clock.shift = -3 * 3600_000;
  const a1 = await post(ann);
  const b1 = await post(bob);
  clock.shift = -3600_000;
  const a2 = await post(ann);
  const b2 = await post(bob);
  clock.shift = 0;
  await call('/like', eve, { id: a1, kind: 'heart' });
  await call('/like', bob, { id: a1, kind: 'lol' });
  await call('/like', ann, { id: b1, kind: 'drool' });
  const root = (await call('/comment', bob, { meal: a2, text: 'Опять пельмени? Мэр не одобряет.' })).comments.at(-1);
  await call('/comment', eve, { meal: a2, text: 'Выглядит вкусно', reply_to: null });
  await call('/comment', eve, { meal: a2, text: '@Боб а мне нравится', parent: root.id, mentions: [202] });
  await call('/comment', bob, { meal: b1, text: '@Аня попробуй, это лучше пельменей', mentions: [101] });
  const b3 = await album(bob, 3);
  console.log(JSON.stringify({ ann: [a1, a2], bob: [b1, b2, b3], yesterday }));
}
console.log(`e2e food server on ${base}, review code ${REVIEW_CODE}, data in ${dir}`);
