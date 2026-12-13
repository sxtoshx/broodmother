import { connect } from 'node:http2';
import { createPrivateKey, sign } from 'node:crypto';

const APPLE = { production: 'https://api.push.apple.com', sandbox: 'https://api.sandbox.push.apple.com' };
const TOKEN_MS = 40 * 60_000;
const EXPIRY_SECONDS = 12 * 3600;
const TIMEOUT_MS = 10_000;

const json64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

export const apnsJwt = ({ key, keyId, teamId }, now) => {
  const unsigned = `${json64({ alg: 'ES256', kid: keyId })}.${json64({ iss: teamId, iat: Math.floor(now / 1000) })}`;
  const signature = sign('sha256', Buffer.from(unsigned), { key: createPrivateKey(key), dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${signature.toString('base64url')}`;
};

export const apnsPayload = ({ title, body, url, tag }) => JSON.stringify({
  aps: { alert: { title, body }, sound: 'default', 'thread-id': tag },
  url,
});

const post = (origin, headers, body, timeout) => new Promise((resolve, reject) => {
  const session = connect(origin);
  const done = (fn, value) => { session.destroy(); fn(value); };
  session.on('error', (err) => done(reject, err));
  session.setTimeout(timeout, () => done(reject, new Error('apns timeout')));
  const stream = session.request({ ':method': 'POST', ...headers });
  let status = 0;
  const chunks = [];
  stream.on('response', (answer) => { status = answer[':status']; });
  stream.on('data', (chunk) => chunks.push(chunk));
  stream.on('error', (err) => done(reject, err));
  stream.on('end', () => {
    let reason;
    try { reason = JSON.parse(Buffer.concat(chunks).toString() || '{}').reason; } catch { reason = undefined; }
    done(resolve, { status, reason });
  });
  stream.end(body);
});

export const apnsSender = ({ key, keyId, teamId, topic, origins = APPLE, now = Date.now, timeout = TIMEOUT_MS }) => {
  let token = '', issued = -Infinity;
  const bearer = () => {
    if (now() - issued >= TOKEN_MS) {
      const at = now();
      token = apnsJwt({ key, keyId, teamId }, at);
      issued = at;
    }
    return token;
  };
  return ({ token: device, sandbox }, message) => post(sandbox ? origins.sandbox : origins.production, {
    ':path': `/3/device/${device}`,
    authorization: `bearer ${bearer()}`,
    'apns-topic': topic,
    'apns-push-type': 'alert',
    'apns-priority': '10',
    'apns-expiration': String(Math.floor(now() / 1000) + EXPIRY_SECONDS),
    'apns-collapse-id': message.tag,
  }, apnsPayload(message), timeout);
};
