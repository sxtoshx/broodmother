import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const [dir = 'api', bot = '9137000000'] = process.argv.slice(2);
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (claims) => {
  const head = b64({ alg: 'RS256', kid: 'e2e', typ: 'JWT' });
  const body = b64({ iss: 'https://oauth.telegram.org', aud: bot, exp: Math.floor(Date.now() / 1000) + 86400, ...claims });
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
};
const run = Date.now() % 1000000;
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/jwks.json`, JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'e2e', alg: 'RS256' }] }));
writeFileSync(`${dir}/tg-fixture.json`, JSON.stringify({
  fresh: token({ id: run * 10 + 1, name: `Тгшник ${run % 1000}` }),
  linker: token({ id: run * 10 + 2, name: 'Привязчик' }),
}));
console.log(`fixture in ${dir}/, bot ${bot}`);
