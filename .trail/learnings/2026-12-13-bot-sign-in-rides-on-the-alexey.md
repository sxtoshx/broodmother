---
title: "КАЛории bot sign-in rides on the vote server's polling loop with a browser-held challenge"
author: Alexey
date: 2026-12-13
branch: main
cost: { minutes: 7, tokens: 19863 }
id: l-b5ba67fd
scope: repo
status: active
src: agent
touches:
  - AGENTS.md
  - kal/app.css
  - kal/app.js
  - kal/index.html
  - tools/bot-login.mjs
  - tools/bot-login.test.mjs
  - tools/food-server/Dockerfile
  - tools/food-server/server.mjs
  - tools/food-server/test.mjs
  - tools/vote-server/Dockerfile
---

## Decided
- The bot's only update receiver is the `getUpdates` loop in the vote server. The fallback login adds one branch there (`/start kal_<challenge>`) instead of a webhook or a second poller, because either would cut the vote off from its updates.
- Vote and food are separate services, so vote forwards the Start to food with an HMAC keyed from the bot token both already hold (domain `kal-handoff:`, 60 s freshness). No new secret, same precedent as food sessions and VAPID keys.
- The challenge is made in the browser: a random secret stays in the tab, only its SHA-256 goes into the tg:// link. Food stores nothing until a real Telegram user presses Start, so no unauthenticated endpoint creates state and no shared cap can lock everyone out. Limits sit where an identity exists: 3 live codes per Telegram user, 5 tries, 5 minutes, one-time.
- Food sends the code itself, so it never travels back through vote.
## Tried and ruled out
- A second bot with its own webhook and a server-issued challenge store with one shared cap (a1abaed, reverted in 68ba0c6): the owner's spec forbids a second receiver, and the shared cap was a lockout.
## Watch out
- Vote forwards only when `FOOD_API` is set; without it a login Start gets the election reply.
In the code: `tools/bot-login.mjs`, `tools/vote-server/server.mjs` (`forwardBotStart`), `tools/food-server/server.mjs` (`botStarted`, `botLogin`), `kal/app.js` (`BotLogin`).
