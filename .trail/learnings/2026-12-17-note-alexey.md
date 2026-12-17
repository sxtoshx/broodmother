---
title: "КАЛории узнают версию приложения и запуск с экрана «Домой» из пометки в адресе запроса, а не из логов"
author: Alexey
date: 2026-12-17
branch: main
cost: { minutes: 1, tokens: 1722 }
id: l-ee494bad
scope: repo
status: active
src: agent
touches:
  - kal/app.js
  - kal2-src/src/api.ts
  - tools/food-server/server.mjs
---

## Decided
Each КАЛории client tags every API call with `app=v1-home|v1-tab|v2-home|v2-tab`. The server keeps one row per person, Perm day, route and app in `visits`. Plates, reactions and comments stay in their own tables, so reports derive them instead of duplicating them. The owner reads usage through an HTML report on paste.la made on request; a weekly bot digest and an admin screen were not wanted.

## Tried and ruled out
- Reading installed-app use from the proxy log's User-Agent: a Home Screen app on a current iPhone sends Safari's exact User-Agent, so the log cannot tell them apart. Only the page knows, through `display-mode: standalone` or `navigator.standalone`.
- Telling v1 from v2 by Referer: the API is cross-origin, so the browser sends only the origin.
- A custom header for the tag: it needs the CORS allow-list. If the site shipped before the server, every request would fail its preflight. A query parameter is ignored by an old server, so either side can ship first.

## Watch out
- `n` means launches only for the `me` route. `feed` and `comments` are polled every 20 s and 5 s, so their counts measure time on screen, not visits.
- Model calls in `attempts` are anonymized (`user = 0`) after 2 days instead of deleted. Deleting them on «удалить мои данные» would reset that person's daily limit.

In the code: kal/app.js `tagged()`/`APP_TAG` in `api()`; kal2-src/src/api.ts `STANDALONE`, `tagged()`; tools/food-server/server.mjs `sessionUser` → `q.visit`, `APPS`, `spend(user, kind, work)` with `record`, `prune()` → `q.anonymizeAttempts`, `forgetUser` deletes `visits`.
