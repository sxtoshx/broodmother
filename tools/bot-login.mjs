import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const HANDOFF_HEADER = 'x-kal-handoff';
export const BASE64URL_32 = /^[A-Za-z0-9_-]{43}$/;
const START = /^\/start kal_([A-Za-z0-9_-]{43})$/;
const HANDOFF_FRESH_MS = 60_000;
const HANDOFF_TIMEOUT_MS = 10_000;
const FOOD_SILENT = 'КАЛории сейчас не отвечают. Попробуй войти чуть позже.';

export const challengeOf = (secret) => createHash('sha256').update(String(secret)).digest('base64url');

const mac = (botToken, stamp, raw) => createHmac('sha256', botToken).update(`kal-handoff:${stamp}.${raw}`).digest();

export const signHandoff = (botToken, raw, now) => `${now}.${mac(botToken, now, raw).toString('base64url')}`;

export function handoffSigned(botToken, header, raw, now) {
  const m = /^(\d{1,16})\.([A-Za-z0-9_-]{43})$/.exec(String(header || ''));
  if (!botToken || !m || Math.abs(now - Number(m[1])) > HANDOFF_FRESH_MS) return false;
  return timingSafeEqual(Buffer.from(m[2], 'base64url'), mac(botToken, m[1], raw));
}

export function botStartForwarder({ botToken, url, tg, post = fetch, now = Date.now, log = console.error }) {
  return (msg) => {
    const start = url && msg?.chat?.type === 'private' && !msg.forward_origin && msg.from?.is_bot === false
      && msg.chat.id === msg.from.id && START.exec(typeof msg.text === 'string' ? msg.text : '');
    if (!start) return false;
    const raw = JSON.stringify({
      challenge: start[1],
      user: msg.from.id,
      name: [msg.from.first_name, msg.from.last_name].filter((part) => typeof part === 'string').join(' '),
      at: msg.date * 1000,
    });
    Promise.resolve()
      .then(() => post(`${url}/bot/start`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [HANDOFF_HEADER]: signHandoff(botToken, raw, now()) },
        body: raw,
        signal: AbortSignal.timeout(HANDOFF_TIMEOUT_MS),
      }))
      .then((res) => { if (!res.ok) throw new Error(`food answered ${res.status}`); })
      .catch((err) => {
        log(`kal bot login handoff failed: ${err.message}`);
        return tg('sendMessage', { chat_id: msg.chat.id, text: FOOD_SILENT });
      })
      .catch(() => {});
    return true;
  };
}
