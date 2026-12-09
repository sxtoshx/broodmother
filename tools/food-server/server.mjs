import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const MAX_BODY = 3_000_000;
const MAX_ITEMS = 12;
const DAY_OFFSET = 5 * 3600_000;

const SYSTEM = [
  'Ты оцениваешь калорийность еды по фотографии.',
  'Найди каждое блюдо или напиток, прикинь вес порции в граммах по посуде, приборам и масштабу, посчитай калории и белки, жиры, углеводы для всей тарелки.',
  'Учитывай скрытое масло, соус и сахар так, как их обычно кладут в такое блюдо. kcal_min и kcal_max задают честный диапазон для всего снимка.',
  'Названия пиши по-русски, коротко, до 40 символов.',
  'Если на фото нет еды, верни пустой items, нули и уверенность «низкая».',
].join(' ');

const NUMBER = { type: 'number' };
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'kcal_min', 'kcal_max', 'protein', 'fat', 'carbs', 'confidence'],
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
  },
};

const SIGNATURES = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG'],
  ['image/webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
];

export const sniffImage = (dataUrl) => {
  const match = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof dataUrl === 'string' ? dataUrl : '');
  if (!match) return null;
  const bytes = Buffer.from(match[1], 'base64');
  const kind = SIGNATURES.find(([, test]) => bytes.length > 12 && test(bytes));
  return kind ? { media: kind[0], data: match[1] } : null;
};

const clamp = (value, max) => Math.round(Math.min(max, Math.max(0, Number(value) || 0)));

export const tidy = (raw) => {
  const items = (Array.isArray(raw?.items) ? raw.items : []).slice(0, MAX_ITEMS).map((item) => ({
    name: String(item?.name ?? '').trim().slice(0, 60) || 'что-то',
    grams: clamp(item?.grams, 3000),
    kcal: clamp(item?.kcal, 6000),
  }));
  const low = clamp(raw?.kcal_min, 20000), high = clamp(raw?.kcal_max, 20000);
  return {
    items,
    kcal_min: Math.min(low, high),
    kcal_max: Math.max(low, high),
    protein: clamp(raw?.protein, 2000),
    fat: clamp(raw?.fat, 2000),
    carbs: clamp(raw?.carbs, 2000),
    confidence: ['низкая', 'средняя', 'высокая'].includes(raw?.confidence) ? raw.confidence : 'низкая',
  };
};

class Fail extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createApp({
  key = '',
  base = 'https://opencode.ai/inference/anthropic',
  model = 'claude-opus-5-5',
  effort = 'low',
  dailyLimit = 300,
  addressLimit = 10,
  inflightLimit = 4,
  fetcher = fetch,
  now = Date.now,
  logger = console.log,
} = {}) {
  let day = '', total = 0, byAddress = new Map(), inflight = 0;

  const today = () => {
    const current = new Date(now() + DAY_OFFSET).toISOString().slice(0, 10);
    if (current !== day) { day = current; total = 0; byAddress = new Map(); }
  };
  const take = (address) => {
    today();
    const used = byAddress.get(address) || 0;
    if (used >= addressLimit) throw new Fail(429, `На сегодня хватит: не больше ${addressLimit} фото в день. Завтра посчитаем ещё.`);
    if (total >= dailyLimit) throw new Fail(429, 'Нейросеть на сегодня объелась. Приходи завтра.');
    byAddress.set(address, used + 1);
    total += 1;
    return addressLimit - used - 1;
  };
  const giveBack = (address) => {
    byAddress.set(address, Math.max(0, (byAddress.get(address) || 1) - 1));
    total = Math.max(0, total - 1);
  };

  const request = (image) => JSON.stringify({
    model,
    max_tokens: 4000,
    system: SYSTEM,
    output_config: { effort, format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: image.media, data: image.data } },
        { type: 'text', text: 'Оцени еду на фото.' },
      ],
    }],
  });

  const ask = async (image) => {
    let response;
    try {
      response = await fetcher(`${base}/v1/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'anthropic-version': '2023-06-01' },
        body: request(image),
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

  const send = (res, status, body) => {
    if (status === 413) {
      res.setHeader('connection', 'close');
      res.on('finish', () => res.req.destroy());
    }
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'POST, OPTIONS',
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
      if (size > MAX_BODY) { req.pause(); reject(new Fail(413, 'Фото слишком тяжёлое.')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Fail(400, 'Кривой запрос.')); }
    });
    req.on('error', reject);
  });

  const estimate = async (req) => {
    if (!key) throw new Fail(503, 'Оценка калорий пока не подключена.');
    const image = sniffImage((await readBody(req))?.image);
    if (!image) throw new Fail(400, 'Это не похоже на фото. Нужен JPEG, PNG или WebP.');
    if (inflight >= inflightLimit) throw new Fail(429, 'Нейросеть жуёт чужие тарелки. Попробуй через минуту.');
    const address = clientIp(req);
    const left = take(address);
    inflight += 1;
    const started = now();
    try {
      const { estimate: result, cost } = await ask(image);
      logger(`food ${result.items.length} items ${result.kcal_min}-${result.kcal_max} kcal ${now() - started}ms cost ${cost ?? '?'} left ${left}`);
      return { ...result, left };
    } catch (err) {
      if (err.unpaid) giveBack(address);
      if (err instanceof Fail) throw err;
      logger(`food failed: ${err.message}`);
      throw new Fail(502, 'Нейросеть не ответила. Попробуй ещё раз.');
    } finally {
      inflight -= 1;
    }
  };

  const handle = (req, res) => {
    let path;
    try { path = new URL(req.url, 'http://x').pathname; } catch { return send(res, 400, { error: 'Кривой адрес.' }); }
    if (req.method === 'OPTIONS') return send(res, 204);
    if (req.method === 'GET' && path === '/healthz') return send(res, 200, { ok: true });
    if (req.method !== 'POST' || path !== '/api/food/estimate') return send(res, 404, { error: 'Нет такого.' });
    estimate(req).then((body) => send(res, 200, body), (err) => send(res, err.status || 500, { error: err.status ? err.message : 'Что-то сломалось.' }));
  };

  return { handle };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('../fileenv.mjs');
  const env = process.env;
  const port = Number(env.PORT) || 8080;
  const app = createApp({
    key: env.OPENCODE_API_KEY || '',
    base: env.FOOD_BASE || undefined,
    model: env.FOOD_MODEL || undefined,
    effort: env.FOOD_EFFORT || undefined,
    dailyLimit: Number(env.FOOD_DAILY_LIMIT) || undefined,
    addressLimit: Number(env.FOOD_ADDRESS_LIMIT) || undefined,
  });
  process.on('uncaughtException', (err) => console.error(`food uncaught: ${err.stack || err}`));
  process.on('unhandledRejection', (err) => console.error(`food unhandled: ${err?.stack || err}`));
  createServer(app.handle).listen(port, () => console.log(`food on :${port}`));
}
