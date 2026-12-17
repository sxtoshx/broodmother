# AGENTS.md: broodmother.ru

broodmother.ru is a Dota 2 fan site for a group of friends from Добрянка that grew into a small web of games and apps.
It is static HTML/CSS/JS on GitHub Pages (`CNAME`), with no build step and no npm dependencies on the site.
A push to `main` is a live deploy within about a minute.
Dynamic parts use Supabase (photos, music) and three small Node servers in `tools/` (vote, ДВИЖ, КАЛории). КАЛории is a PWA only; its native iPhone app is archived (see «КАЛории for iPhone (archived)»).

Read `README.md` first: it has the owner-facing overview and the 5 code rules, restated below. Parts of it are stale; see "Known drift" at the end.

Find code with `rg`. Some checkouts also have a local, uncommitted `graft/` symbol index (regenerable with `graft build`): use `graft/INDEX.md` or the `graft` CLI if present.

## Map

```
browser ──► GitHub Pages: index.html, js/, css/, dvizh/, kal/, guess/, img/, music/, sfx/, fonts/
   │
   ├─ main page Фото / Музыка ──► Supabase (Auth, RLS, Storage, Realtime)   js/photos.js, js/music-library.js
   ├─ main page Выборы ─────────► https://broodmother.nouten.ru/api/rename/* ─► tools/vote-server  (SQLite)
   ├─ dvizh/ (ДВИЖ) ────────────► https://broodmother.nouten.ru/api/dvizh/*  ─► tools/dvizh-server (SQLite)
   ├─ kal/ (КАЛории) ───────────► https://broodmother.nouten.ru/api/food/*   ─► tools/food-server  (SQLite + photo files,
   │                                                                             Claude via the OpenCode gateway)
   └─ guess/ (Угадай героя) ────► static JSON only, no server
all three servers: Telegram login id_token ─► tools/telegram-login.mjs (one shared verifier)
bot updates: tools/vote-server getUpdates loop ─► /start kal_… ─► signed handoff ─► tools/food-server (tools/bot-login.mjs)
```

| Path | What it is |
|---|---|
| `index.html` | Main page in one big file: inline `<style>`, all markup (hero panels, sections), inline effect scripts, then deferred `js/` modules |
| `js/sections.js` | Opens `#menu .menu-btn[data-view]` sections as overlay sheets with their own hash |
| `js/web.js` | The "паутина" layout of the main page (`html.web`) |
| `js/loud.js` | Deck of 55 loud button styles, `window.loudBtn` |
| `js/motion-preferences.js`, `css/motion.css` | Shared transitions (`window.BroodMotion`), also loaded by `dvizh/` and `guess/` |
| `js/site-motion.js`, `css/site-motion.css`, `js/menu-silk.js` | Main-page section and menu motion (`window.SiteMotion`) |
| `js/warp.js` | СДВГ water-drop / warp effect (SVG `feDisplacementMap` on `<html>`), `window.BMWarp.drop()/warp()` for testing |
| `js/photos.js` | Photo gallery and admin login (Supabase); exposes `window.BroodMedia` |
| `js/music.js`, `js/music-library.js` | Player (`window.BMusic`), bass-reactive effects, admin MP3 upload through `BroodMedia` |
| `js/vote.js` | Rename election UI (GSAP, lazy) |
| `js/gta.js` | GTA VI: three.js open-world game, lazy ES module; `js/three.min.js`, `js/dobryanka.json` |
| `js/gsap/`, `js/three.min.js`, `js/phaser.min.js` | Vendored libraries. Never replace them with CDN or npm |
| `dvizh/` | ДВИЖ: daily PWA game. `app.js` (DOM UI), `fight.js` (Phaser fight), `games.js`, `rules.js` (shared with server), `sw.js` |
| `kal/` | КАЛории: food-photo social PWA. `app.js` (Preact 11 + htm), `app.css`, `vendor/preact.js` |
| `kal2-src/`, `kal2/` | КАЛории v2: the same app rewritten in Ionic React, same server. Source in `kal2-src/`, built output committed in `kal2/` (served at `/kal2/`) |
| `guess/` | Угадай героя: four daily modes. `game.js`, pure logic in `core.mjs`, `results.mjs`, `share.mjs`, data JSON, `DATA.md` |
| `supabase/` | `setup.sql` (tables, RLS, storage), `music.sql`. Run in the Supabase SQL editor by the project owner |
| `tools/*-server/` | Node servers (Node 24 in Docker, `node:sqlite`, no deps) with a `Dockerfile` that builds from the repo root |
| `tools/telegram-login.mjs`, `tools/fileenv.mjs` | Shared by all servers: id_token verifier; `NAME_FILE` env vars turned into `NAME` |
| `tools/bot-login.mjs` | Shared by vote and food: the КАЛории bot sign-in handoff (Start payload, HMAC from the bot token) |
| `tools/premid/` | PreMiD Discord-status activity (`presence.ts`, `metadata.json`, `build.sh` → `broodmother.zip`) |
| `tools/*.py` | Asset generators: `icons.py` (pixel icon atlas), `sfx.py` (8-bit sounds via ffmpeg), `banner.py`, `dobryanka.py` (OSM town for GTA) |
| `img/ music/ sfx/ fonts/` | Assets. `avatar.png` is the og:image; keep it as PNG |

The servers run in Docker on the owner's host, behind HTTPS at the API origin above. Deploying or migrating them, and any access to production data, needs the owner. If your change touches server code, `dvizh/rules.js` or `tools/telegram-login.mjs`, say clearly that a server deploy is needed.

## Main page (`index.html` + `js/`)

- **Head script** (first `<script>` in `<head>`):
  - sets `html.serious` from `localStorage.bmSerious` before first paint;
  - adds `web-pending`;
  - redirects any `#food…` hash to `kal/`.
- **Sections:**
  - A section is a `#menu .menu-btn[data-view="fooView"]` plus `<section class="view" id="fooView" hidden>`. `js/sections.js` derives the hash `#foo` and opens the section as a sheet with a back bar.
  - Current sections: `#heroes`, `#games`, `#music`, `#photos`, `#vote`. The vote button (`#renameVoteButton`) stays hidden until the countdown script in `index.html` reveals it on the election date.
  - ДВИЖ, Угадай героя, GTA VI and Рошан live inside `#gamesView`. КАЛории is a plain link to `kal/`.
- **Heroes:** `#heroesView` holds one `.hero-panel` per hero, then neutrals and «Слив патча». The hero name sits in `[data-hero-name]`, which PreMiD reads.
- **Web layout (`js/web.js`):**
  - Places the menu buttons around the hero and draws SVG threads. It adds `html.web` only when it finds a placement with no overlaps; otherwise the plain long page stays. Never in 1С mode.
  - It measures the edge chrome live (ticker, 1С chip, player, СДВГ, footer; see `chrome()`).
  - Node boxes have fixed sizes in CSS (`html.web:not(.serious) #menu .menu-btn {width;height}`) so the result doesn't depend on fonts and loud styles. Anything else laid out by measurement needs fixed boxes for the same reason.
  - After changing fixed controls, the hero or menu buttons, check in a browser at 390×650, 375×550, 844×340 (landscape) and desktop. On each: `html.web` is set, the document doesn't scroll, nothing overlaps.
- **СДВГ** (`#adhdBtn`, `body.adhd`, event `bm:adhd-change`): the main page's attention effects run only while it is on. That covers lightning, thunder, spiders, bursts, glitches, loud button styles and warp.
  - The FX button is gone. The main `<html>` has `data-fx-control="adhd"`, so `fx-muted` is never set there.
  - `html.fx-muted` and `bm:fx-change` still exist in code: sub-pages that load `js/motion-preferences.js` honour an old `bmFxMuted` value. New effects follow the existing guard: `document.documentElement.matches('.serious,.fx-muted')`, or `window.BroodMotion.enabled()`.
- **Loud buttons:**
  - Register a new button with `window.loudBtn(el)`, never with `Math.random()`. `js/loud.js` deals styles from a 55-card deck with no repeats.
  - A style is applied only while СДВГ is on, and never in 1С.
  - A new style is one entry in `NEW` in `js/loud.js`.
- **Lazy loading:** keep the main page light. Heavy things load only when opened:
  - GTA: `import('./js/gta.js?v=…')` on click, which pulls in three.js;
  - GSAP: `js/vote.js` loads `js/gsap/*` when the vote view starts, and not in 1С;
  - Supabase SDK: `js/photos.js` `connect()` loads it from jsDelivr;
  - hero videos: `preload="none"`.
  - Add no eager third-party scripts.
- **Global element CSS leaks:** `index.html` sets `ul{display:grid}`, `li{display:flex}` and, at ≤720px, `li{flex-direction:column}`. Scope element rules under your own container. The GTA dialog needed `#gta li{display:block}`.
- **GTA (`js/gta.js`):**
  - Before work on GTA VI: Добрянка, read the approved [MASTER_PLAN.md](MASTER_PLAN.md), [PROGRESS.md](docs/gta/PROGRESS.md) and [DECISIONS.md](docs/gta/DECISIONS.md). Follow the current plan in [docs/gta/stages/](docs/gta/stages/), starting with [stage 0](docs/gta/stages/00-baseline.md).
  - Plan only the current stage. Include scope, dependencies, changes, verifiable acceptance criteria, test methods and stop conditions.
  - Record significant decisions and their rationale in DECISIONS. Update PROGRESS with status, checks, blockers and remaining work. Close a stage only with evidence for its acceptance criteria.
  - An ES module with all state in closures and no globals. The site passes only `open({loot, saveLoot})` (Aegis and cheese from Рошан).
  - No emoji in game UI: use `ico(key)` in HTML and `drawIcon` on canvases.
  - Font: Monocraft.
  - `statusSnapshot()` writes `data-*` attributes on `dialog#gta`, and `tools/premid/presence.ts` reads exactly those, plus `#heroesView`, `#photosView` and `.hero-panel.active [data-hero-name]`. Renaming either side breaks the Discord status silently; after changing `presence.ts` or `metadata.json`, rebuild `tools/premid/broodmother.zip`.
- **Supabase:**
  - The URL and the publishable key in `js/photos.js` are public by design; RLS in `supabase/setup.sql` protects the data.
  - Never put a secret key in the repo.
  - Schema changes are SQL files someone with access to the Supabase project must run.

## 1С mode («1С:Добрянка», `html.serious`)

- A strict "казённый приказ" look: a white sheet, Times, numbered points, no decoration and no animation. `#odinBtn` toggles `localStorage.bmSerious` and reloads.
- The mode never changes while a page is open, so effects check it once at init and simply don't start.
- **Every new effect, sound, floating widget or loud style must stay off in 1С.**
  - Check `document.documentElement.classList.contains('serious')`.
  - Add any new fixed or decorative element to the big `html.serious … {display:none!important}` list in `index.html`.
  - Make sure the content still reads as part of the document.
- `html.serious *` kills all animations and transitions. Make sure nothing depends on `animationend`/`transitionend` firing.
- **Exempt: КАЛории and КАЛории v2** (the owner's decision). It has no 1С, FX, music or СДВГ, and does not load the shared motion files.
- ДВИЖ and Угадай героя have no 1С look either, but they load `js/motion-preferences.js` and `css/motion.css`. So 1С (or an old FX-off value) still switches off the shared transitions there.

## Cache-busting `?v=` tokens

- For a main-page release, advance the numeric `bm-release` meta in `index.html` (YYYYMMDDNN). Keep the individual asset tokens too.

GitHub Pages ignores the query string but serves `max-age=600`, and browsers keep old module copies. Change the token on every include whose file changed (README rule 4, extended):

- `index.html`: every `js/*.js` and `css/*.css` include carries `?v=`.
- `js/gta.js` reads `BUILD` from its own `?v=` and appends it to `img/gta-icons.png` and the Monocraft fonts. Change the token in `index.html`'s `import('./js/gta.js?v=…')` whenever `js/gta.js`, `js/dobryanka.json` or `img/gta-icons.png` changes. Any new unique value works.
- `dvizh/index.html` → `app.js?v=`. `dvizh/app.js` passes the same `V` to `rules.js`, `fight.js`, `games.js`, `js/phaser.min.js`, the icon atlas and the store banner, so one bump covers them all.
- `guess/index.html` → `game.js?v=` and `game.css?v=`. `guess/game.js` also imports `core.mjs`, `results.mjs` and `share.mjs` with their own `?v=`: bump those too.
- `kal/index.html` → `app.js?v=` and `app.css?v=`. `kal/vendor/preact.js` is vendored once and unversioned; if you ever replace it, add a token.
- `kal2/` needs no tokens: Vite puts a content hash in every asset name. Rebuild and commit the whole `kal2/` folder.
- `css/motion.css` and `js/motion-preferences.js` are included from `index.html`, `dvizh/index.html` and `guess/index.html` with separate tokens. Bump all three.

## ДВИЖ (`dvizh/`, `tools/dvizh-server/`)

- **API selection:** `dvizh/app.js` picks `http://localhost:8787/api/dvizh` on localhost and the production origin otherwise. Telegram login appears only on broodmother.ru and localhost.
- **Shared rules:**
  - `dvizh/rules.js` is the same module in the browser (`import('./rules.js?v=…')`) and on the server (`import * as R from '../../dvizh/rules.js'`, copied in by the Dockerfile).
  - Bump `VERSION` whenever fight scoring changes. A client with a stale version gets 409 `{reload:true}`.
  - A rules change needs a server deploy before the site push.
- **Anti-cheat:** the server issues seeds (the daily seed is an HMAC of the day) and replays the taps with the same judge. Never let a client send a score. `tooClean` flags inhumanly precise runs.
- **Ledger:**
  - The `events` table is the source of truth. Gold, authority, level, mastery, the weekly board, boss damage, голоса and every donat-store effect (`donatOf(rows, now)` in `rules.js`) are sums or folds over it.
  - Energy is the only stored value, kept in closed form as `(energy, energy_at)`.
  - Prefer a new event kind or a derived query over new mutable state.
- **Schema:** there is no migration framework. Add columns at startup behind a `pragma table_info` check (see the `tg_id` and `votes` columns). Production holds real players.
- **Store invariants** (each has a test):
  - no store kind carries `auth`;
  - голоса never move the weekly board;
  - the balance never goes negative;
  - loops lose money.
- **UI:**
  - Full `innerHTML` re-renders from state `S`. `S.boardX` keeps the map scroll across renders.
  - Map classes are `.map`/`#map`; never `.board`, which the leaderboard (`ol.board`) already uses.
  - Every block in `main` has a 3px border and a 4px hard shadow, and `main` has extra right padding to balance the shadows.
- **Icons:**
  - Hand-drawn 16×16 tiles in `tools/icons.py` `DRAWN`: 1px transparent margin, 3 tones, light from the top-left, no outline baked in. The black outline comes from CSS (`.gi`, `--stroke`).
  - Keys are lowercase letters only; `icons.py` reads the list from `js/gta.js`.
  - The `ICONS` lists in `js/gta.js` and `dvizh/app.js` must stay identical. After regenerating the atlas, bump both the gta token and `app.js?v=`.
  - Sprite frames (`FRAMES`, `flick()`) need contiguous keys in `ICONS`.
- **Service worker** (`dvizh/sw.js`, so far the only one on the site):
  - one `dvizh-shell` cache, one copy per path;
  - skips `/api/`;
  - navigations go to the network with `cache:'no-cache'`;
  - the cache answers if the network takes more than 4 s.
  - Cleanup touches only `dvizh-*` caches.
- **iOS:** `apple-mobile-web-app-status-bar-style` must stay `black`; `black-translucent` gave a short layout viewport in the installed app. iOS reads that meta only at Add to Home Screen. The map height uses `svh`, and `touch-action:manipulation` prevents double-tap zoom.

## КАЛории (`kal/`, `tools/food-server/`)

- **Standalone app with its own identity:**
  - fonts: Rubik Wet Paint for the logo, Wix Madefor for text;
  - dark ketchup/cheese palette;
  - Lucide icons as an inline sprite in `kal/index.html`.
  - No 1С, no main-site effects.
- **Stack:** Preact 11 + htm, vendored once into `kal/vendor/preact.js` (licences next to it). There is no build step, so don't add one and don't load from a CDN.
- **State:**
  - All render state is one `state` object.
  - `set(patch | fn)` replaces it and re-renders the whole `App`.
  - Non-render bookkeeping (timers, turn counters) lives in module-level `let`s.
- **Navigation is a stack of history layers:**
  - `state.layers` holds the kinds listed in `DIALOGS` (overlays) and `SCREENS` (sub-pages), each pushed with `history.pushState` as `#<kind>`. An open post is `#p<id>` instead, so the address bar holds its link; opening another post on top replaces that hash without a new history step.
  - Use `openLayer`, `swapLayer` and `closeLayer`. Back and Esc close exactly one step, via `popstate` → `popTo(depth)`.
  - Never call `dialog.close()` or `pushState` on your own. Any hash present on load is stripped.
- **`Modal`:**
  - Every overlay is a `<dialog>` opened with `showModal()`.
  - Closing plays a short exit animation (`EXIT_MS`, `.closing`) before `close()`.
  - A tap on the backdrop or the `cancel` event goes through `closeLayer`.
  - The toast renders inside the top dialog so it stays above it.
- **Server:**
  - Routes live under `/api/food/*` (`routes` in `createApp`). The session goes in the `Authorization: Session <token>` header.
  - Photos and avatars are served by HMAC-signed URLs, because `<img>` can't send that header.
  - Upload rules: JPEG only, at most 1 MB and 2048 px. Metadata is stripped, except the ICC profile. A repeated photo gets 409.
- **Derived social data, no stored winners:**
  - Likes and reactions are interval rows `likes(meal, user, at, until, kind)`.
  - «Блюдо дня/недели/месяца» counts the likes active at the end of the closed period, in one `WINS` query. Period bounds come from the JS `PERIODS`, registered in SQLite as `period_start`/`period_end`.
  - The mayor is the top kcal eater of last week.
  - Daily limits are counted from `attempts`.
  - Gram edits rescale the first estimate (`meals.base`, `scale()`) without calling the model.
- **Newcomer and holiday:**
  - «новичок» marks a person's first 3 published plates; `present()` derives it from the plates that still exist.
  - The holiday twist runs every year from 14 December to 12 January (UTC+5) and switches itself off. Its pieces:
    - the client sets `html.festive` from the date: a hat on «КАЛ», snow in the top bar, «Последний ужин года» on 31 December;
    - the server adds `HOLIDAY` to the model prompt.
  - Both sides define `festive` with the same dates; change them together.
- **Post links and sharing:** a `#p<id>` link opens the plate on load, after login if needed (`pendingLink`; pushes use the same form). A link pasted into an already open tab arrives as a `popstate` without our state: the app strips it and opens it the same way. The share button in the reactions row calls `navigator.share({ url })` and falls back to copying the link («Ссылка скопирована»). Telegram previews stay the generic page: plates are for members only.
- **Plate screen:** no kcal range anywhere (`kcalText` is `~middle`). Everyone gets `dishes` (name, grams, kcal) and `macros` from `present()`, shown as three tiles and dish rows sorted by kcal with a share bar (only when there are 2+ dishes). From 5 dishes on, only the top 3 show, with «Ещё N блюд» to unfold; the post screen has no counted joke («≈ N мандаринов») any more (owner's decision); both are `null` when the author hides calories, and then only names show. Never omit them instead: the client merges each plate over its cached copy, so a missing key would leave old numbers on a friend's screen. `detail` stays the owner's edit data.
- **Comment ideas:** the estimate schema has `ideas`, three lines up to 60 characters written in the same paid call as the estimate (a fix rewrites them), stored in `meals.ideas`. They go to everyone but the author (the author's own `/estimate` and `/fix` answers drop them too); plates from before 2026-12-14 have none. The client shows them only in the comment window, under the field, while the text is just its start (empty or `@Name `) or that plus one idea; with ideas the placeholder is «Написать комментарий…». The model's `joke` is no longer shown on the plate (owner's decision): it only stands in as the single idea on plates that have no ideas.
- **Post viewer gestures:** a horizontal swipe on the photo only changes photos. It rubber-bands at the ends and never moves to another plate (owner's request, Apple's carousel convention). Don't bring back post-to-post swiping.
- **Short limit for abusers:** Telegram ids in `FOOD_LIMITED_USERS` (comma-separated, compose env only, never in git) get `FOOD_LIMITED_LIMIT` estimates a day (default 3, fixes included) instead of `FOOD_USER_LIMIT`. Swapping their model saves nothing: no image model on the OpenCode gateway is cheaper than Haiku 5.5.
- **Model calls cost real money:** `/estimate` and `/fix` each make one paid call. Never send them to production from tests or checks.
- **Layout shift:**
  - Draw what is known immediately.
  - Reserve space for data with ghosts the size of the final content (`Ghosts`, `GHOST_*`, `BLANK`).
  - Reveal photos in place.
  - Measure layout shift with an artificially slow network, in WebKit too.
- **iOS keyboard:**
  - Never reposition sheets with `visualViewport`. It was tried, it lagged, and the owner rejected it.
  - Text inputs live only in top-anchored dialogs (`.ask`: recount, comment, forget), so the keyboard can't cover them. The bottom sheet (`.sheet`, edit) has only buttons and steppers.
  - Inputs use 16px text so iOS doesn't zoom.
- **PWA and push:**
  - `kal/sw.js` only shows pushes and opens the app on a notification tap (posts `{open: '#p<id>'}` to an open window). It has no fetch handler and caches nothing.
  - Browser checks of `kal/` must create contexts with `serviceWorkers:'block'`: once the worker controls the page, Playwright routes stop seeing its API requests and they go to production.
  - Web Push is our own code in `tools/food-server/push.mjs` (RFC 8291 encryption, VAPID key derived from the bot token). The server decides pushes once a minute from current state and a `sent` log: five kinds (wins, replies and mentions, comments on my plates, reactions, streak), each with its own `push_*` setting, at most 3 a day, nothing 00:00–09:00 UTC+5. Replies, comments and reactions are summaries over the same `responses()` projection the notification centre reads.
  - On iPhone push works only in the app added to the Home Screen; the settings screen says so in Safari.
  - The only nudge is a «Уведомления выключены» card at the top of the inbox (owner's choice: nothing in the feed, no dot on the bell). It shows while this device can turn pushes on and they're off, or in iPhone Safari with the Home Screen hint. ✕ or switching pushes off in Settings hides it on this device for good (`kalPushNudge`). The push state is read at sign-in without re-sending the subscription; only Settings re-sends it, because `savePush` moves `at`, which is the push horizon.
  - `kal/index.html` uses the `black-translucent` status bar, unlike ДВИЖ; if iOS layout looks short in the installed app, check this first.
- **Live data:** the app polls the first `/feed` page every 20 s while visible and an open post's comments every 5 s. New plates never shift a scrolled grid; they wait behind the «N новых» pill.
- **Usage metrics (for the owner's reports, never shown in the app):**
  - Both apps add `app=v1-home|v1-tab|v2-home|v2-tab` to every API call (`tagged()` in `api()`): the version and whether it runs from the Home Screen. On today's iPhones an installed app sends Safari's User-Agent, so only the page itself knows.
  - It is a query parameter, not a header, so a client can ship before the server and old servers ignore it.
  - `sessionUser` writes `visits(user, day, what, app, n)`: one row per person, Perm day, route and app; repeats only raise `n`. `what` is the route after `/api/food/`. A route is fetched only while its screen is open, so a route row means the screen was opened, and `n` counts launches only for `me`. An unknown or missing tag is stored as `''`.
  - Plates, reactions and comments are not duplicated there: reports read them from their own tables.
  - `attempts` keeps every model call with `kind` (`estimate`/`fix`), `meal`, `cost` and `ms`. After 2 days `prune()` sets `user = 0` instead of deleting, so the daily limits still hold. An old call still points to its plate through `meal`, and so to the author while that plate exists. The link goes when the plate does.
  - «Удалить все мои данные» deletes the person's `visits`.
- **Comment branches and mentions:**
  - `comments.parent` is the branch root, flattened when the reply is written, so branches are two levels deep. `reply_to` stays a user id (the person answered); the web's old flat `reply_to` still works.
  - `comments.mentions` is a JSON list of user ids, kept only for real people whose `@Name` stands in the text. Clients send the ids picked from suggestions; never parse names out of text, they have spaces and repeat.
  - Clients show a reply whose parent is gone (deleted, blocked, forgotten) as a root in its own place.
- **Notification centre:** `GET /inbox` is a projection over comments, likes and `WINS` for the last 30 days (`responses()` + `winsOf()`), no stored notifications. Unread is `at > users.inbox_at`, one cursor moved by `POST /inbox/seen {at}` with the newest item the client showed. The first `/feed` page carries `unread`, so the 20 s poll drives the badge.
- **Plates of several photos:** `meals.shots` (1–4). Files are `<id>.jpg`, `<id>-1.jpg`…, signed as `photo:<id>-<n>`; `photo` stays the first and `photos` lists all. `meals.hash` holds the space-separated hashes so no photo repeats within 30 days. One model call sees all photos and costs one estimate.
- **Reactions are votes:** `likes.kind` holds the reaction; switching keeps the row and its time, so `WINS` never looks at the kind. The client field is `reaction` (`mine` already means "my plate").
- **Privacy settings:** «не участвовать в рейтингах» is stored as intervals (`hidden`), like likes, so past winners never change; «удалить все мои данные» keeps the person's votes on other plates under an anonymous negative user id.
- **Login:** both apps preload `/config` and Telegram's login script, so `Telegram.Login.auth` runs inside the tap gesture; iOS blocks the popup otherwise.
- **Bot sign-in (fallback for browsers that can't reach oauth.telegram.org):**
  - The browser keeps a random secret and opens `tg://resolve?domain=<bot>&start=kal_<sha256(secret)>`. Nothing is stored until a real Telegram user presses Start.
  - The bot's only update receiver is the `getUpdates` loop in `tools/vote-server`. Never set a webhook or start a second poller for this bot: that breaks the vote. Vote forwards the Start to `POST /api/food/bot/start`, signed with an HMAC derived from the shared bot token (`tools/bot-login.mjs`).
  - Food keeps codes in memory: 6 digits, 5 minutes after Start, 5 tries, one-time, at most 3 live per person. `POST /api/food/bot/login {secret, code}` returns the same response as `/login`, so the subscription check is unchanged. The browser never names a Telegram id.
  - `/config` shows the button only when food knows the bot username (`getMe`). Vote forwards only when its `FOOD_API` env is set.

## КАЛории v2 (`kal2-src/`, `kal2/`)

- **What it is (owner, 2026-12-16):** a separate frontend for the same food server, rewritten in Ionic React 9 + React 19 + react-router 7 + TypeScript, at `broodmother.ru/kal2/`. v1 in `kal/` stays live and unchanged; they share the origin, so the session (`bmFoodSession`), `kalSeen` and `kalPushNudge` carry over.
- **The one npm build on the site** (owner's choice of Ionic). Source and `package.json` live in `kal2-src/`; `npm run build` type-checks and writes `kal2/`, which is committed because Pages builds nothing. `kal2-src/node_modules/` is ignored by `kal2-src/.gitignore`. Never edit `kal2/` by hand.
- **Onboarding (owner's choice, from the Ionic skill):** three Swiper slides over a looping background video (`public/onboarding.mp4`/`.webm`, made with ffmpeg) in a full-screen `IonModal` shown while `kalOnboarded` is unset, once per device; «Как тут всё устроено» in settings shows it again. It is an overlay, not a route, so links and the current page stay underneath. The slides and Swiper are a lazy chunk. The skill's paywall, ads, i18n and Capacitor are not used (owner).
- **Look:** «Ночной ларёк», chosen by the owner from three: tokens in `kal2-src/src/theme/tokens.css`, everything else reads them. Same fonts as v1 from `/fonts/`, Ionic iOS mode on every platform.
- **Logic:** `data.ts`, `auth.ts` and `push.ts` are ports of `kal/app.js` and keep its rules (see КАЛории above): turn counters, optimistic reactions, the edit outbox flushed with `keepalive` on `pagehide`, undo toasts that delete on expiry, the «N новых» pill, the inbox cursor, the bot sign-in. One store (`store.ts`, `useSyncExternalStore`), `set(patch)` like v1.
- **Navigation:** `IonReactHashRouter` (Pages has no SPA fallback). Tabs `#/feed`, `#/top`, `#/inbox`, `#/me`; plates and people are pages inside the current tab (`<tab>/p/:id`, `<tab>/u/:id`), settings is `#/me/settings`. Overlays (edit, recount, comment, forget, stories) are `IonModal`s in `state.sheets`; opening one pushes a same-URL history entry, so Back closes exactly one sheet (Ionic's router ignores a POP to the same URL). Navigate after closing sheets only through `closeSheetsThen`.
- **Links:** the server's push URLs and v1 share links (`#p<id>`, `#board`, `#inbox`) are turned into routes on load, on a pasted hash and on the worker's `{open}` message. Share links stay `…/kal2/#p<id>`.
- **PWA:** own manifest (`id` `/kal2/`) and a copy of v1's push-only worker in `kal2-src/public/`. Someone with both v1 and v2 on the Home Screen has two subscriptions and gets each push twice; fixing that needs the server.
- **Ionic pitfalls found here:**
  - Seen in Playwright WebKit, cause unknown: with two `ion-button`s in one `ion-buttons` of the plate toolbar, the second sometimes never hydrated (invisible, no click). It depended on the navigation path. Workaround in place: one button per toolbar side, the own-plate actions sit behind one «•••» action sheet. After toolbar changes, check in WebKit that every `ion-*` element has the `hydrated` class.
  - No `collapse="condense"` large titles. Ionic's large-title transition copies `innerText` into a cloned `ion-title` it looks up in the outlet; inside the tabs outlet the clone can be missing, the transition throws in commit, a plain-text title clone and the leaving page (with its footer) stay on screen, and navigation breaks. Toolbars are solid (no `translucent`, no `backdrop-filter`) for the same reason and for frame time on iPhone.
  - Gestures: Ionic's swipe-back is on only in the Home Screen app (`display-mode: standalone`). In a Safari tab the browser's own edge swipe already goes back, so Ionic would navigate twice; there `navAnimation` makes back transitions instant and keeps the iOS slide for forward.
  - Polls and loads hang off `useLiveView`/`useViewInterval` (view enter/leave), not mount: tab pages stay mounted.
  - Scroll lives in `IonContent`; sticky elements inside it use `top: 0` (WebKit and Chrome already subtract the content's top padding).
  - `[ion-refresher] Make sure you use slot="fixed"` in the console is harmless: Ionic logs it before React sets `slot`, and the gesture still attaches.

## КАЛории for iPhone (archived)

- **Decision (owner, 2026-12-13):** КАЛории stays a PWA. The native SwiftUI app was finished and tested, then archived. Publishing it through the App Store or TestFlight would put the owner's legal name on the listing, require an EU trader status (public contact details), and bring Apple's agreements and reviews. Don't propose app stores, TestFlight or a native app again unless the owner asks.
- **Restore:** `git checkout kalorii-ios-archive -- ios`. The tag holds the app, its tests, the e2e server and the TestFlight scripts; `ios/README.md` there has the setup.
- **Left on the server, unused by the web:** `/block`, `/unblock`, `/blocked`, `/report`, `/apns`, `/unapns` (`apns.mjs`) and the reviewer login `/login {review}`. They are tested and do nothing without the app; remove them only on purpose.

## Угадай героя (`guess/`)

- Static: `heroes.json`, `traits.json` and `puzzles.json`, with sources and rules in `guess/DATA.md`. Pure logic lives in `core.mjs`, `results.mjs` and `share.mjs`, which have tests.
- All four modes reset at 00:00 UTC+5.
- The rotation is fixed. A new hero is guessable at once but enters the answer rotation from its `answerFrom` day, so a day's puzzle never changes mid-day.

## Servers (`tools/`)

- **Common ground:**
  - plain Node, `node:http` + `node:sqlite`, no npm;
  - `PORT` defaults to 8080.
  - `food-server` and `dvizh-server` throw `Fail(status, message)` with a Russian message for the user.
  - Both export a `createApp({...})` with injectable dependencies: clock (`now`), DB file, JWKS or verifier, and, for food, Telegram and model fetchers. Tests drive it on port 0.
- **Shared verifier `tools/telegram-login.mjs`:**
  - The only place that checks Telegram id_tokens (RS256 against JWKS, `iss`, `aud` = bot id, `exp`, integer `id`). Telegram sends `id` as a string.
  - Never copy it into a server; import it.
  - A change affects all three servers and needs all three redeployed. Tests: `tools/telegram-login.test.mjs`.
- **Schema:** there are no migration files. Changes are additive at startup (`pragma table_info` checks in dvizh, `addColumn()` in food) and must keep existing rows valid.
- **Dockerfiles** build from the repo root and `COPY` each shared file explicitly. A new shared import needs a new `COPY` line.
- **`tools/vote-server`:**
  - The «Новое название репа» rename election. Bracket logic is in `rename-election.mjs`, the schedule in `tools/vote-server/README.md`.
  - It refuses to start without its schedule and bot env.
  - It owns the bot's `getUpdates` loop and forwards `/start kal_…` to КАЛории (see КАЛории «Bot sign-in»); `tools/vote-server/server.test.mjs` runs the real process against a fake Telegram.
  - Never send test proposals or votes to production.
- **Privacy invariants to keep:**
  - ДВИЖ never sends Telegram ids to clients and exposes only `tg: boolean`.
  - КАЛории uses the Telegram id as its user id, so it does appear in API responses, sessions and signed URLs. Keep it out of the visible UI.
  - ДВИЖ rejects names that look like phone numbers (`validName`).
  - The ДВИЖ chronicle shows only coarse times («утром», «днём»).
  - Food photos lose their metadata.

## Run and test

- **Static site:** `python3 -m http.server 8000`, then open `http://localhost:8000`. `ERR_CONNECTION_RESET` on assets from this server is noise.
- **All unit tests:** `node --disable-warning=ExperimentalWarning --test 'tools/**/*test.mjs'`. That covers food (with `push` and `apns`), dvizh, telegram-login, rename-election and the three guess suites.
  - `node --test tools/` does not work.
  - Production runs Node 24; Node 22 with `node:sqlite` also passes locally.
- **A single suite:** e.g. `node --test tools/food-server/test.mjs`, `tools/dvizh-server/test.mjs` or `tools/hero-guess.test.mjs`.
- **ДВИЖ API locally:** `DVIZH_DB=<tmp>/dvizh.db DVIZH_SECRET=dev PORT=8787 node --disable-warning=ExperimentalWarning tools/dvizh-server/server.mjs`. The page on `localhost:8000/dvizh/` then uses it automatically.
- **ДВИЖ e2e:**
  - `tools/dvizh-server/e2e-*.js` are `async (page) => {…}` functions for Playwright's run-code tool, run against `:8000` (static) and `:8787` (API).
  - `e2e-pwa.js` needs `api/probe.json` in the repo root while it runs.
  - `e2e-telegram.js` needs `node tools/dvizh-server/tg-fixture.mjs` (writes `api/`), with the server started with `TG_BOT_ID=9137000000 TG_JWKS_URL=http://localhost:8000/api/jwks.json`.
  - Delete `api/` afterwards and never commit it.
- **КАЛории v2 locally:** `cd kal2-src && npm ci && npm run build`, serve the repo root (`python3 -m http.server 8000`) and open `http://localhost:8000/kal2/`. API checks are the same as v1 below: a local `createApp` with fakes, Playwright routes for `https://broodmother.nouten.ru/api/food/**`, `serviceWorkers:'block'`. The fonts load from `/fonts/`, so `vite dev` from `kal2-src/` shows fallback fonts.
- **КАЛории locally:**
  - `kal/app.js` has no localhost switch.
  - Run a food server through `createApp` with fake `verify`, `telegram` and `fetcher`, the way `tools/food-server/test.mjs` does.
  - Get a session from `POST /api/food/login` with `{id_token}` that your fake `verify` accepts, and put it in `localStorage` under `SESSION_KEY` (`bmFoodSession`) with an init script.
  - In Playwright, route `https://broodmother.nouten.ru/api/food/**` to the local server and abort `oauth.telegram.org`.
  - Draw a unique canvas image per upload (duplicates get 409).
- **Browser checks:**
  - Use Playwright.
  - Measure phone widths only in a fresh `browser.newContext({isMobile:true, hasTouch:true})`. A resized desktop page keeps a 15px scrollbar and `(pointer:coarse)` doesn't match.
  - Use WebKit (`npx playwright` WebKit) for iOS behaviour; a real iPhone still differs.
  - Contexts that inject hooks into ДВИЖ need `serviceWorkers:'block'`.
  - Keep scratch scripts and screenshots out of git; `.playwright-mcp/` is the usual spot.
- **GTA without a debug hook in the shipped code:**
  - `page.route('**/js/gta.js*')`, `route.fetch()`, then string-insert `window.__g = {…}` before the `return { show(s) {` block and `route.fulfill`.
  - Teleport onto road nodes; ground height is `groundY`, not 0.
  - Playwright never grants pointer lock: set `locked` through the hook.
- **Syntax checks:** `node --check file.js` misses duplicate declarations in module code. Check ES modules as a `.mjs` copy.
- **Cannot be tested locally:**
  - a real Telegram login, beyond the popup opening;
  - login from an installed iPhone PWA;
  - the Fullscreen API (every automation tool denies it);
  - real model estimates (they cost money);
  - the vote server end to end;
  - anything about production data.
  - Say so in your report instead of claiming it works.

## Code conventions (enforced by the owner)

- **No comments in code.** Names explain. The only exception is one line for a side effect the code cannot state: a value that breaks something elsewhere if changed, an ordering that must hold, or a workaround for an external bug. Old files still have header comments; don't add new ones, and strip any you add.
- **No frameworks and no build on the main site.** Plain HTML, CSS and JS, with libraries vendored into the repo. КАЛории's vendored Preact is one exception, only inside `kal/`; КАЛории v2's npm build is the other, only inside `kal2-src/` → `kal2/`.
- **Prefer derived state over stored state:**
  - one query over the existing ledger rather than a new table or cache;
  - closed-form values (energy, edits from `base`);
  - winners computed rather than saved.
- **README rules, binding:**
  1. **Animations must not depend on the OS "reduce motion" setting.** Don't wrap effects in `@media (prefers-reduced-motion)` and don't check `matchMedia('(prefers-reduced-motion…)')`. The site must behave the same either way; the site's own switches are 1С and СДВГ.
     - КАЛории manages its own reduced-motion behaviour in `kal/app.css` and `kal/app.js`.
     - Don't add more checks, and don't rip them out unasked.
  2. A new button gets its style through `window.loudBtn(el)`, not `Math.random()`.
  3. A new button style is one entry in `NEW` in `js/loud.js`.
  4. Changed a file in `js/`, `music/`, `dvizh/` (or any versioned include)? Bump its `?v=`; see the cache-busting section.
  5. **Don't break the design.** New things follow the existing style of their part.
- **Visual identity per part:**
  - **Main page:** dark background, purple/pink gothic, Georgia headings, cards with a soft border.
  - **1С:** the official-document look.
  - **GTA and ДВИЖ:** Monocraft pixel font, square corners, 3px black borders, 4px hard shadows, the hand-drawn icon atlas, no emoji.
  - **КАЛории:** its own app identity.
  - Ask the owner for visual direction; offer a few options rather than picking one.
- **Assets:**
  - WebP for images. Hero photos are cropped square to 720×720 at `cwebp -q 78`; icons use `cwebp -q 80 -alpha_q 80`.
  - Videos are VP9 with alpha at 720px.
  - GitHub Pages paths are case-sensitive.
- **Commits:**
  - Short lowercase Russian messages in the form `область: что изменилось`, e.g. `калории: пересчёт в отдельном окне сверху`, `движ: без шапки «на главную»`, `главная: паутина без прокрутки`.
  - No `Co-Authored-By` or "Generated with" trailers.
  - Stage `index.html` together with every `img/`/`sfx/` file it references.
  - Never stage `graft/`, `.gitignore`, `.ignore`, `.playwright-mcp/`, `docs/superpowers/` or `api/`.
- **Pushing:**
  - Other people and agents push to `main` concurrently, some through the GitHub web UI. `git fetch` before editing and again before pushing, then rebase.
  - Syntax-check changed JS before any push: a push is a production deploy.

## Content rules (anything user-facing)

- UI text is Russian, in plain words; avoid anglicisms where a Russian word exists.
- **No war or politics:** no war or "СВО" jokes, no politicians, no Z-symbolism, no ethnic slurs.
- **No real surnames** of people on the site; use nicknames. Ask the owner before naming anyone.
- Nothing about private people's sex lives, health, phone numbers or whereabouts.
- **Humour register:**
  - deadpan in-world parody: Добрянка, «Триада», МВД Добрянки, fake official statements, meme numbers (228, 1337, 322);
  - mat is fine;
  - original Dota announcer lines.
  - Never explain a joke or add disclaimers («это прикол»). The safety comes from the mechanics.
  - Ask the owner before a new kind of joke.
- **The fake ДВИЖ donat store:**
  - never add input fields of any kind;
  - receipts charge in-world things, never real money.
  - `e2e-donat.js` fails if disclaimer text comes back.

## Pitfalls

- **Client/server coupling:** a client change that needs a server change is only half done. Note the server deploy, and for ДВИЖ put the server first.
- **`dvizh/rules.js` imports:** it is imported by the server, so keep it free of DOM and browser globals.
- **Layout and measurement:** never measure layout or test breakpoints in a resized desktop context (see browser checks). Recheck the web layout at the four frames after touching edge controls; they move often.
- **Cookie banner:** it appears 3 s after load on clean storage (outside 1С). Wait about 3.5 s before judging what it covers.
- **`@media (pointer:coarse)` order:** these blocks must come after the base rules they override, or the base rules win.
- **Fullscreen:**
  - Never call `document.documentElement.requestFullscreen()` while a modal `<dialog>` is open. In Chrome and Safari the root goes into the top layer above the dialog and hides it.
  - iPhone Safari has no element Fullscreen API at all.
- **WebKit:**
  - The СДВГ warp filter runs at about 22 fps in WebKit and is invisible in Firefox.
  - iOS reads PWA metas only when the app is added to the Home Screen. Testing a meta change means removing and re-adding the app, which also clears its storage.
- **GTA:**
  - Setting `heat` directly without `lastKill = now` makes the wanted level decay before police arrive.
  - Dijkstra over the road graph needs `Float64Array` distances.
- **GTA audio:** engine, siren and rain loops are crossfade-baked at decode (`seamless()`), because MP3 padding clicks.
- **Sounds:** `kenney.nl` blocks curl. Make new 8-bit sounds with `tools/sfx.py`.
- **КАЛории:**
  - Don't keep one `<dialog>` per item or rebuild dialogs on every render. `App` renders one permanent `Modal` per dialog kind, and only their content changes.
  - Story progress is a CSS animation that pauses while the page is hidden (`visibilitychange`). Don't drive it from JS timers.
- **Live data:** production DBs hold the friends' real accounts, posts and votes. Never point e2e or load tests at production unless the owner asked for it and will clean up.

## Hard limits

- **No secrets** in the repo. Supabase publishable keys and the public API origin are fine; secret keys, bot tokens and model keys are not. Servers get those from env at deploy time, which is the owner's job.
- **No infrastructure details** in public files: hosts, IPs, server paths, deploy commands.
- **No personal data**: no emails, no Telegram ids, no quotes from the friends' chat.

## Known drift (README vs code, as of this file)

- README says buttons get a new random style on every load. They now do only while СДВГ is on.
- README describes an FX button. It was removed; СДВГ owns the main page's effects.
- README says 14 hero pages; `#heroesView` now has 15 `.hero-panel`s (Бекс и Богг was added).
- README's repo-structure block predates `kal/`, `js/web.js`, `js/sections.js`, the motion files and `css/`.
