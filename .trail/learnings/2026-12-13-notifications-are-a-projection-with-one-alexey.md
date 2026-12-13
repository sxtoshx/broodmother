---
title: "КАЛории notifications are a projection with one read cursor, and replies, mentions and photo sets stay on the existing rows"
author: Alexey
date: 2026-12-13
branch: main
cost: { minutes: 1, tokens: 2149 }
id: l-6bdebd68
scope: repo
status: active
src: agent
touches:
  - tools/food-server/server.mjs
  - ios/Kalorii/Model/Model.swift
  - kal/app.js
---

## Decided
- The notification centre stores no notifications. `/inbox` projects comments, likes and wins over the last 30 days. Unread means `at > users.inbox_at`, and only `POST /inbox/seen {at}` moves that cursor, with the newest item the client showed. Pushes summarise the same `responses()` projection, so the bell and the pushes can't drift. The owner asked for parity: every inbox kind is also a push with its own `push_*` switch.
- Reply branches are two levels. `comments.parent` holds the root (flattened on write), and `reply_to` stays the replied person's user id, because old web clients and the old push query depend on it. A reply whose root is gone shows as a root.
- Mentions are user ids picked from suggestions, stored as JSON on the comment. The server keeps an id only if `@Name` stands in the text as a whole word. Names have spaces and repeat, so they are never parsed out of text.
- A plate of several photos is one meal row with `shots` 1–4 and one model call. Likes, comments, WINS and edit-by-base keep working unchanged, and `photo` stays the first photo for old clients. The owner picked swipeable photos over a collage.
- Apple Health writes only the person's own plates. Sync ids are `kal-<meal>-<type>` with a millisecond sync version, so a gram edit or fix replaces the sample, and delete or undo removes it. The app needs share access only, no read. `KAL_HEALTH` in the xcconfig shows the settings row; the free-team config turns it off, because Personal Teams may not get HealthKit.
## Tried and ruled out
- Gluing photos into one collage on the phone: fewer server changes, but no single photo can be viewed and the model sees smaller pictures. The owner chose the swiper.
## Watch out
- A blocked person's plate must stay out of the inbox even when someone else comments there: filter by plate owner as well as by author. Review caught this.
- XCUITest: `.accessibilityIdentifier` on a SwiftUI container that isn't an accessibility element spreads to every child and overrides theirs. Make the container `.accessibilityElement(children: .contain)`.
- XCUITest: after the app changes a TextField's text itself (inserting a mention), typing lands at the old cursor unless the app moves the selection (`TextSelection(insertionPoint:)`, iOS 18).
- Swift Testing exports `Comment`, so tests must write `Kalorii.Comment`.
- On the HealthKit permission sheet in the iOS 27 simulator, «Разрешить» is the upper half of the button cell and «Запретить» the lower. Uninstall the app to reset the answer.
- The Health permission sheet has one switch per type, and a save of several samples fails entirely if any type isn't allowed. Write only the allowed types (`Health.allowed`).
- To check what the app wrote to Health, query the simulator's `data/Library/Health/healthdb_secure.sqlite`. `external_sync_ids` holds the sid, version and deleted flag; `quantity_samples` holds the values.
In the code: `tools/food-server/server.mjs` (`responses`, `winsOf`, `inboxOf`, `SUMMARIES`, `mentionsIn`, `picturesIn`, `photoPath`), `ios/Kalorii/Model/Health.swift`, `ios/Kalorii/Model/Model.swift` (`Branch`, `Mentioning`), `kal/app.js`.
