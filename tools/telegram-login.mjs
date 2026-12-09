import { createPublicKey, verify } from 'node:crypto';

export const TELEGRAM_ISSUER = 'https://oauth.telegram.org';
export const TELEGRAM_JWKS_URL = `${TELEGRAM_ISSUER}/.well-known/jwks.json`;

const fetchJwks = (url) => () => fetch(url, { signal: AbortSignal.timeout(8000) }).then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
});
const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

export function telegramVerifier({ botId, jwks = fetchJwks(TELEGRAM_JWKS_URL), log = console.log }) {
  let keys = new Map(), fresh = 0, loading = null;
  const download = () => jwks().catch((err) => {
    log(`telegram keys download failed, retrying: ${err.cause?.code || err.message}`);
    return jwks();
  });
  const load = () => (loading ||= download()
    .then((set) => {
      if (!Array.isArray(set?.keys)) throw new Error('no keys in the response');
      keys = new Map(set.keys.filter((k) => k.kty === 'RSA').map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
      fresh = Date.now();
    })
    .catch((err) => {
      log(`telegram keys unavailable: ${err.cause?.code || err.message}`);
      throw err;
    })
    .finally(() => { loading = null; }));
  const keyFor = async (kid) => {
    if (loading) await loading;
    if (!keys.has(kid) && Date.now() - fresh > 60000) await load();
    return keys.get(kid);
  };
  const reject = (reason, header, claims) => {
    log(`telegram login rejected: ${reason} (alg ${header?.alg}, kid ${header?.kid}, claims ${Object.keys(claims || {}).join(',')})`);
    return null;
  };
  return async (token, now = Date.now()) => {
    const [head, body, sig] = String(token || '').split('.');
    if (!sig) return reject('not a jwt');
    let header, claims;
    try {
      header = part(head);
      claims = part(body);
    } catch {
      return reject('undecodable jwt');
    }
    if (!claims || typeof claims !== 'object') return reject('no claims', header);
    if (header?.alg !== 'RS256') return reject('alg', header, claims);
    const key = await keyFor(header.kid);
    if (!key) return reject('unknown kid', header, claims);
    if (!verify('sha256', Buffer.from(`${head}.${body}`), key, Buffer.from(sig, 'base64url'))) return reject('signature', header, claims);
    if (claims.iss !== TELEGRAM_ISSUER) return reject(`iss ${claims.iss}`, header, claims);
    if (![].concat(claims.aud).map(String).includes(String(botId))) return reject(`aud ${claims.aud}`, header, claims);
    if (!(claims.exp * 1000 > now)) return reject('expired', header, claims);
    const id = Number(claims.id);
    if (!Number.isSafeInteger(id) || id <= 0) return reject('no telegram id', header, claims);
    return { ...claims, id };
  };
}
