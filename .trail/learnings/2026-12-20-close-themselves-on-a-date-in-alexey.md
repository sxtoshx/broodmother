---
title: "КАЛории close themselves on a date in the app, and the server must be stopped the same morning"
author: Alexey
date: 2026-12-20
branch: main
cost: { minutes: 32, tokens: 270974 }
id: l-1f8be1f2
scope: repo
status: active
src: agent
touches:
  - docs/superpowers/specs/2026-12-21-kal-last-call-design.md
  - kal/index.html
  - kal/privacy.html
  - kal/app.js
  - kal/app.css
---

## Decided
- The owner closes КАЛории because nobody posts. Instead of closing at once, there is a last call: a full-screen notice now, centred on «Последний ужин года», and a goodbye page that switches itself on at 13 January 2027 00:00 UTC+5. The owner wanted New Year's Eve to be the last chance to bring people back; cancelling is one commit.
- The closing moment is one absolute timestamp in the client. The notice texts and the switch both derive from it. No server change and no deploy.
- The notice is a history layer like every other window, rendered in every phase. Plate links wait until it is closed. Each of its three date variants is remembered per device together with the timestamp, so moving the date shows it again.
- Once closed, the page makes no API calls, loads no Telegram script, registers no service worker and unregisters its own scope's worker.
## Tried and ruled out
- Replacing kal/index.html by a commit on the closing day: someone must remember, and the date would live twice.
- A closing flag served by the server: needs a deploy, and the goodbye would depend on a server the owner wants to stop.
- A one-off "we're closing" push: needs a server change; every user reads the channel anyway, so the owner posts there.
## Watch out
- The server decides pushes from state every minute, so if it keeps running after the 13th it still sends the day winner (09:00), the streak reminder (20:00), the week winner and mayor (18 Jan) and the January winner (1 Feb). Stop the food container before 09:00 UTC+5 on 13 January.
- kal/privacy.html promises self-delete and «Написать автору» in Settings; both vanish with the app.
- `getRegistration()` without arguments matches this page's scope, so the goodbye never touches ДВИЖ's worker under /dvizh/.
In the code: `kal/app.js` (`CLOSES_AT`, `LAST_CALLS`, `openLastCall`, `openPendingLink`, `Farewell`, `start`, `closeForGood`, `tick`), `kal/app.css` (`.lastcall`, `.finale`, `.farewell`), `kal/last-supper.webp`.
