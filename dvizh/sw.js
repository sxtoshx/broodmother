const CACHE = 'dvizh-shell';
const SLOW_MS = 4000;
const OFFLINE = '<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ДВИЖ</title><body style="margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#151518;color:#f2f2f5;font:16px monospace;text-align:center;padding:24px">Нет сети. Район подождёт — проверь интернет и обнови.</body></html>';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('dvizh-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

let writes = Promise.resolve();
const keep = (request, response) => (writes = writes.then(async () => {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const path = new URL(request.url).pathname;
  for (const old of await cache.keys()) if (new URL(old.url).pathname === path && old.url !== request.url) await cache.delete(old);
}).catch(() => {}));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const navigate = request.mode === 'navigate';
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: navigate });
    const network = (navigate
      ? fetch(request.url, { cache: 'no-cache', credentials: 'include' }).then((r) => (r.redirected ? Response.redirect(r.url, 302) : r))
      : fetch(request)).then((response) => {
      if (response.ok) event.waitUntil(keep(request, response.clone()));
      return response;
    });
    event.waitUntil(network.catch(() => {}));
    if (!cached) {
      return network.catch(() => {
        if (navigate) return new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
        throw new Error('offline');
      });
    }
    return Promise.race([
      network.catch(() => cached),
      new Promise((resolve) => setTimeout(() => resolve(cached), SLOW_MS)),
    ]);
  })());
});
