import { createCipheriv, createECDH, createHmac, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';

const ORDER = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551n;
const RECORD_SIZE = 4096;
const TOKEN_SECONDS = 12 * 3600;

const hkdf = (secret, salt, info, length) => Buffer.from(hkdfSync('sha256', secret, salt, info, length));
const json64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

const scalarFrom = (seed) => {
  const reduced = BigInt(`0x${seed.toString('hex')}`) % (ORDER - 1n) + 1n;
  return Buffer.from(reduced.toString(16).padStart(64, '0'), 'hex');
};

export const vapidKeys = (botToken) => {
  const ecdh = createECDH('prime256v1');
  const d = scalarFrom(createHmac('sha256', botToken).update('kal:vapid').digest());
  ecdh.setPrivateKey(d);
  const point = ecdh.getPublicKey();
  const privateKey = createPrivateKey({
    key: { kty: 'EC', crv: 'P-256', d: d.toString('base64url'), x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') },
    format: 'jwk',
  });
  return { publicKey: point.toString('base64url'), privateKey };
};

export const vapidAuth = (endpoint, keys, now, subject = 'https://broodmother.ru') => {
  const unsigned = `${json64({ typ: 'JWT', alg: 'ES256' })}.${json64({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_SECONDS, sub: subject })}`;
  const signature = sign('sha256', Buffer.from(unsigned), { key: keys.privateKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${unsigned}.${signature.toString('base64url')}, k=${keys.publicKey}`;
};

export const encryptPush = (payload, { p256dh, auth }, { salt = randomBytes(16), localKey } = {}) => {
  const receiver = Buffer.from(p256dh, 'base64url');
  const ecdh = createECDH('prime256v1');
  if (localKey) ecdh.setPrivateKey(localKey);
  else ecdh.generateKeys();
  const sender = ecdh.getPublicKey();
  const ikm = hkdf(ecdh.computeSecret(receiver), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), receiver, sender]), 32);
  const key = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(RECORD_SIZE);
  const cipher = createCipheriv('aes-128-gcm', key, nonce);
  const sealed = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  return Buffer.concat([salt, size, Buffer.from([sender.length]), sender, sealed]);
};
