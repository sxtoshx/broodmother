---
title: "On iPhone, copy touch coordinates at touchstart instead of keeping the Touch object"
author: Alexey
date: 2026-12-21
branch: main
cost: { minutes: 22, tokens: 92292 }
id: l-0979f688
scope: repo
status: active
src: agent
touches:
  - index.html
  - js/photos.js
  - js/sections.js
---

## Decided
Gesture code stores plain numbers from the first touch ({clientX, clientY}), never the Touch object itself. The main-page photo lightbox kept `e.touches[0]` and compared it with `changedTouches[0]` on touchend. iPhone WebKit updates that object as the finger moves, so the stored "start" ended up next to the end point: only a fast flick (a big jump between the last touchmove and touchend) passed the 50px threshold. Users reported it as "photos only swipe if you swipe hard". Reported 2026-12-21, fixed in ec4cc00.

## Watch out
Playwright's synthetic touches go through no native gesture handling, so it cannot reproduce this. The check that caught it modelled a live touch object: one plain object passed as `touches[0]` and mutated between dispatched touchmove events. The old code failed that check and the fix passed. A real iPhone is still the final check.

In the code: js/photos.js, the lightbox touchstart/touchend handlers. js/sections.js already destructures `{clientX, clientY}` and is fine.
