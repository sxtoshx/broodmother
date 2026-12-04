const CACHE = 'dvizh-v1';
const OFFLINE = '<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ДВИЖ</title><body style="margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#151518;color:#f2f2f5;font:16px monospace;text-align:center;padding:24px">Нет сети. Район подождёт — проверь интернет и обнови.</body></html>';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    } catch {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') return new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      throw new Error('offline');
    }
  })());
});
