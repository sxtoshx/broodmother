import { randomBytes, timingSafeEqual } from 'node:crypto';

const TTL = 5 * 60_000;
const LIMIT = 500;
const ID = /^[A-Za-z0-9_-]{22}$/;

const equal = (value, expected) => typeof value === 'string' &&
  value.length === expected.length &&
  Buffer.byteLength(value) === expected.length &&
  timingSafeEqual(Buffer.from(value), Buffer.from(expected));

export function desktopLogin({ username, webhookSecret, sendMessage, now = Date.now }) {
  const enabled = /^[A-Za-z0-9_]{5,32}$/.test(username) &&
    /^[A-Za-z0-9_-]{32,256}$/.test(webhookSecret) && typeof sendMessage === 'function';
  const attempts = new Map();

  function prune() {
    for (const [id, row] of attempts) if (row.exp <= now()) attempts.delete(id);
  }

  function begin() {
    prune();
    if (!enabled || attempts.size >= LIMIT) return null;
    const id = randomBytes(16).toString('base64url');
    const proof = randomBytes(32).toString('base64url');
    attempts.set(id, { proof, exp: now() + TTL, tries: 0 });
    return { id, proof, link: 'tg://resolve?domain=' + username + '&start=kal_' + id };
  }

  async function onUpdate({ message } = {}) {
    const m = typeof message?.text === 'string' && /^\/start(?:@([A-Za-z0-9_]+))? kal_([A-Za-z0-9_-]{22})$/.exec(message.text);
    const user = message?.from;
    if (!m || (m[1] && m[1].toLowerCase() !== username.toLowerCase()) ||
        message?.chat?.type !== 'private' || user?.is_bot !== false ||
        !Number.isSafeInteger(user.id) || user.id <= 0 || message.chat.id !== user.id) return;
    const row = attempts.get(m[2]);
    if (!row || row.exp <= now()) return;
    if (row.user && row.user.id !== user.id) return;
    if (row.sending || row.delivered) return;
    row.user = { id: user.id, name: [user.first_name, user.last_name].filter(x => typeof x === 'string').join(' ').trim().slice(0, 40) };
    row.code ||= randomBytes(4).toString('hex').toUpperCase();
    row.sending = true;
    try {
      const response = await sendMessage({
        chat_id: user.id,
        text: 'Код входа в КАЛории: ' + row.code +
          '\nВведи его только в той вкладке broodmother.ru, где ты сам начал вход. Никому не пересылай. Код действует до 5 минут.',
      });
      if (!response?.ok) throw new Error('Telegram message failed');
      row.delivered = true;
    } finally {
      row.sending = false;
    }
  }

  function finish({ id, proof, code } = {}) {
    if (typeof id !== 'string' || !ID.test(id)) return null;
    const row = attempts.get(id);
    if (!row || row.exp <= now() || !equal(proof, row.proof)) return null;
    if (!row.delivered || !equal(code, row.code)) {
      if (++row.tries >= 5) attempts.delete(id);
      return null;
    }
    attempts.delete(id);
    return row.user;
  }

  return { enabled, begin, finish, onUpdate, prune, authorized: value => enabled && equal(value, webhookSecret) };
}
