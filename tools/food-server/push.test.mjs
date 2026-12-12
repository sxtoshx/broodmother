import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { encryptPush, vapidAuth, vapidKeys } from './push.mjs';

const b64 = (text) => Buffer.from(text.replace(/\s+/g, ''), 'base64url');

test('encryption matches the worked example of RFC 8291', () => {
  const body = encryptPush(b64('V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24'), {
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  }, { salt: b64('DGv6ra1nlYgDCS1FRnbzlw'), localKey: b64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw') });
  const header = b64(`DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z 9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml
    mlMoZIIgDll6e3vCYLocInmYWAmS6Tlz AC8wEqKK6PBru3jl7A8`);
  const sealed = b64(`8pfeW0KbunFT06SuDKoJH9Ql87S1QUrd irN6GcG7sFz1y1sqLgVi1VhjVkHsUoEs
    bI_0LpXMuGvnzQ`);
  assert.equal(body.toString('base64url'), Buffer.concat([header, sealed]).toString('base64url'));
});

test('the VAPID header carries a token the public key verifies, aimed at the push service origin', () => {
  const keys = vapidKeys('9137358066:test-secret');
  const now = Date.parse('2026-12-12T00:00:00Z');
  const [, token, key] = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(vapidAuth('https://web.push.apple.com/QH/abc?x=1', keys, now));
  assert.equal(key, keys.publicKey);
  const [head, claims, signature] = token.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), { aud: 'https://web.push.apple.com', exp: now / 1000 + 12 * 3600, sub: 'https://broodmother.ru' });
  const point = Buffer.from(key, 'base64url');
  const publicKey = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
});

test('the bot token always gives the same push key, and another token another key', () => {
  assert.equal(vapidKeys('1:a').publicKey, vapidKeys('1:a').publicKey);
  assert.notEqual(vapidKeys('1:a').publicKey, vapidKeys('1:b').publicKey);
  assert.equal(Buffer.from(vapidKeys('1:a').publicKey, 'base64url').length, 65);
});
