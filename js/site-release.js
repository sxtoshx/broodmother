(() => {
  const page = document.querySelector('meta[name="bm-release"]');
  if (!page) return;

  const interval = 60000;
  let checkedAt = -Infinity;
  let nextRelease = '';
  let retry;

  function refreshWhenIdle() {
    clearTimeout(retry);
    if (!nextRelease || document.hidden) return;
    if (document.querySelector('dialog[open]') ||
        document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) {
      retry = setTimeout(refreshWhenIdle, 3000);
      return;
    }

    const url = new URL(location.href);
    if (url.searchParams.get('bm-release') === nextRelease) return;
    url.searchParams.set('bm-release', nextRelease);
    location.replace(url.href);
  }

  async function check() {
    if (document.hidden) return;
    if (nextRelease) {
      refreshWhenIdle();
      return;
    }
    const now = Date.now();
    if (now - checkedAt < interval) return;
    checkedAt = now;

    try {
      const response = await fetch('./index.html', { cache: 'no-cache', redirect: 'error' });
      if (!response.ok) return;
      const html = await response.text();
      const head = html.split('</head>', 1)[0];
      const latest = head.match(/<meta name="bm-release" content="(\d{10})">/)?.[1];
      if (!latest || Number(latest) <= Number(page.content)) return;
      nextRelease = latest;
      refreshWhenIdle();
    } catch {}
  }

  addEventListener('pageshow', check);
  addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
  setInterval(check, interval);
  check();
})();
