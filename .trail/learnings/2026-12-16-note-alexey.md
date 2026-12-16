---
title: "КАЛории напоминают про выключенные уведомления одной карточкой в колокольчике, а не в ленте"
author: Alexey
date: 2026-12-16
branch: main
cost: { minutes: 16, tokens: 142371 }
id: l-2f4848dd
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-12-16-kal-push-nudge-design.md
  - kal/app.js
  - kal/app.css
  - AGENTS.md
  - tools/food-server/server.mjs
  - tools/food-server/test.mjs
---

## Decided
The owner picked a card at the top of the «Уведомления» screen. People who open the bell are exactly the ones who just got something that could have been a push. No strip in the feed, no dot on the bell, no toast. ✕ hides it on that device for good; switching pushes off in Settings counts as the same "no". Devices where the system already denied permission get no card, because the browser will not ask again.

## Tried and ruled out
- A strip in the feed under the stories: everyone would see it, but it takes feed space and would shift the grid when it appears after the async push check.
- A one-off toast after posting a plate: the moment fits, but the toast is gone in seconds.

## Watch out
Reading the push state at sign-in must not re-send the subscription. The server's `savePush` upsert overwrites `at`, and `min(at)` per user is the horizon from which pushes are counted, so a re-send on every app open would move it. Only Settings re-sends.

In the code: kal/app.js `checkPush()` (reads the state and returns the subscription), `syncPush` (called from `openSettings` only), `PushNudge`, `hideNudge`, localStorage key `kalPushNudge`; tools/food-server/server.mjs `savePush`, `subscribers`.
