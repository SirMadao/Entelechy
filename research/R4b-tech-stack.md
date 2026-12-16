# R4b: Tech stack proposal

Status: approved by Dan as proposed ([D-048](../DECISIONS.md)), 16 December 2026 · Author: Claude · 16 December 2026

[D-044](../DECISIONS.md) settled the **kind** of app: one installable web app on the PC and iPhone. It keeps a full copy of the data on each device and syncs through one small free server, which also holds the Google connection ([R3a](R3a-google-calendar-connection.md)). This document proposes **what to build it with**. Nothing here is decided until Dan approves it ([D-003](../DECISIONS.md)).

## Recommendation in brief

| Layer | Recommended | Main alternative |
|---|---|---|
| Language | **TypeScript** everywhere (app, server and shared rules) | None worth it: the server and app share the ranking, XP and timer rules |
| Screens | **React** + Vite | Svelte 5 + Vite |
| Look | **Plain CSS with design tokens**, ported from the approved Cockpit mock-ups ([D-046](../DECISIONS.md)) | Tailwind (what Euly used) |
| Storage on each device | **IndexedDB through Dexie** | SQLite in the browser (what Euly used) |
| Sync | **Our own small sync**: each device sends new records and fetches what it hasn't seen | A ready-made sync engine (Livestore, Zero, PowerSync) |
| Server and hosting | **One Cloudflare Worker** that serves the app and the sync and Google API, with a **D1** database | Cloudflare Pages for the app plus a separate Worker |
| Offline and install | Service worker and web manifest (as in the [iPhone test](../prototypes/r4-iphone-pwa/)) | None |
| Tests | **Vitest** for rules, **Playwright** for whole flows, including Safari's engine | None |
| Deploys | GitHub Actions runs the tests, then deploys to Cloudflare | Dan deploys by hand |

**Cost: £0 a month.** Everything above is free and open source, or within Cloudflare's free plan.

## Is any research still missing?

Nothing that would change the stack. What is still open changes details on top of it:

| Still open | Could it change the stack? |
|---|---|
| iPhone test (D-047, results 23 December) | **No.** If storage were wiped, the server and the PC still hold everything (R4/R7). If the missing Lock Screen countdown mattered, the same web app is wrapped as an iPhone app later (Capacitor), with no rewrite. |
| Google sign-in test, days 8 and 22 (D-039) | **No.** It decides whether the Personal-mode sign-in holds. The code runs on the same Worker either way. |
| Progression rules (R6a, ChatGPT) | **No.** They are numbers inside the shared rules module. |
| Nexus AI (R5, 1.1) | **No.** It is a call from the Worker to an AI provider, kept within the £2 cap. |
| Timing test on a real AQA paper (R9) | **No.** It shapes the past-paper logging screen, not the tools. |

What **is** still missing before most features get built: the 1.0 data model and the key screens (Phases 2 and 3 of the [roadmap](../ROADMAP.md)). The first build step below doesn't need them, so approving the stack lets building start now.

## Choices and trade-offs

### Screens: React, Svelte or no framework

| | React (recommended) | Svelte 5 | No framework (plain TypeScript) |
|---|---|---|---|
| How much code | Medium | Least | Most for a dozen screens |
| How reliably Claude and ChatGPT write it | Best: the most widely used, so the most examples | Good, but Svelte 5 changed a lot, so older examples mislead | Good, but every screen re-solves the same problems |
| Libraries Entelechy needs (drag-and-drop for Chronos, accessible menus) | Most choice (for example dnd-kit) | Fewer, but enough | Hand-written |
| Euly | Euly used React 19 + Vite, so Dan has seen it work | New | The throwaway prototypes are plain, but they are single pages |
| Speed on the iPhone | Fine for one user's data | Slightly smaller and faster | Smallest |

**Why React:** two AIs write most of the code, so the deciding factor is how reliably they write it and how easily one can review the other. React is the safest choice on both counts. Svelte's real advantage is size, which doesn't matter at this scale.

### Storage on each device: IndexedDB (Dexie) or SQLite in the browser

Euly used SQLite compiled for the browser, stored in the browser's private file system (OPFS), and proved it on Dan's PC ([Euly ADR 0001](https://github.com/SirMadao/Euly/blob/main/docs/adr/0001-storage-go.md)). It works, but its reviews found that the serious bugs sat in the extra machinery it needs: one window owns the database, the others pass requests to it, and restoring swaps the whole file ([Euly security review](https://github.com/SirMadao/Euly/blob/main/docs/reviews/2026-12-security-review.md) H1 and H2, [modules review](https://github.com/SirMadao/Euly/blob/main/docs/reviews/2026-12-modules-review.md)).

| | IndexedDB through Dexie (recommended) | SQLite in the browser (OPFS) |
|---|---|---|
| Several windows or tabs open | Handled by the browser | Needs a "leader" window and a message channel (Euly's H2 bugs) |
| iPhone | Built into Safari. Dexie 4 works around the known Safari issues, and WebKit fixed the serious instability in March 2026 ([Dexie](https://dexie.org/docs/IndexedDB-on-Safari)) | Not yet proven on Dan's iPhone, and it needs a background worker |
| Queries | Simple lookups by key and index, which is all Entelechy needs. Ranking and XP run in TypeScript anyway | Full SQL |
| Restore | Write records in one transaction. There is no file to swap | Whole-file swap, the riskiest part of Euly |
| Size of Dan's data | Thousands of records a year, which is tiny for either | Same |

**Why IndexedDB:** it is the browser's own database on both devices, with no extra machinery to get wrong. SQL is the one thing given up, and Entelechy doesn't need it.

### Sync: our own, or a sync engine

Ready-made sync engines solve a harder problem than Entelechy's: many users editing the same data. Most also need a Postgres database or a paid service. Zero, PowerSync and Electric need Postgres. Livestore can run on Cloudflare with D1 but brings its own event model ([comparison, 2026](https://johnny-sh.pages.dev/blog/choosing-a-sync-engine-in-2026)). Triplit has been community-maintained since its team left in 2025.

Entelechy has one user, and almost all its data is **added, not edited**: attempts, part marks, timer events and XP entries ([R4/R7](R4-R7-platform-and-data.md#how-data-lives-and-syncs)). For that, sync works like this:

1. Each record gets an ID made once on the device, so resending never makes a duplicate. The calendar sign-in test already proved this works with Google.
2. Each device keeps an "outbox" of records not yet sent and sends them when online.
3. The server stores records and gives each device everything after the last position it saw.
4. The few edited things (a paper's topic mapping, settings) keep a change log. If both devices change the same field while offline, the later change wins and the earlier one stays visible.

That is a few hundred lines that we control, test and can read in full. It also leaves no outside service that could change its pricing.

### Server and hosting: one Worker

Dan already deployed the iPhone test as a **Worker with static assets**. Cloudflare describes Workers as having "a broader set of features" than Pages and publishes a guide for moving from Pages to Workers ([Cloudflare](https://developers.cloudflare.com/workers/static-assets/migrate-from-pages/)). Serving the app, the sync and the Google connection from **one Worker on one address** has three advantages:

- One thing to deploy and monitor.
- The device's sign-in cookie can be HttpOnly and same-site, which is the safest kind. Scripts can't read it, and Safari's 7-day limit on script-written storage doesn't apply to it.
- No cross-site requests to configure.

D1 is Cloudflare's SQLite database: 5 GB free, 7 days of automatic history, and encrypted at rest ([R4/R7](R4-R7-platform-and-data.md#backups)). Free-plan requests to the app's files cost nothing, and the sync and Google calls are a small fraction of the 100,000 requests a day.

**Lock-in:** the server code is ordinary TypeScript, and D1 is SQLite. Every device holds all the data, and one-click export is required (R7). Moving off Cloudflare would mean rewriting a small server, but no data would be lost.

### Dates and times

Times are stored as exact moments (UTC). A "day" is worked out in Dan's time zone, Europe/London, using the browser's built-in time-zone support. JavaScript's newer date API, Temporal, works in Chrome, Edge and Firefox, but **not yet in Safari** ([web-features](https://web-platform-dx.github.io/web-features-explorer/features/temporal)), so it isn't used. Euly's review found day boundaries and time zones were a source of XP bugs (H8, and its day-boundary section), so the rules module tests a day that crosses midnight and the clock changes.

## How it would be laid out

One repository, three folders:

- `shared/`: the rules, in plain TypeScript with no screens or storage: the timer settlement, the Academy ranking (ported from the [R9 prototype](../prototypes/r9-academy/), not copied blindly), XP and the record formats. Tests are written with each rule, and it has the most of them.
- `app/`: the screens, local storage, outbox, service worker and manifest.
- `worker/`: sync, the Google connection, device pairing and the D1 schema.

**Lessons from Euly built in from the start** (Dan: Euly was "made too fast"):

- **Rules before screens.** Timer, ranking and XP are finished and tested before any screen uses them.
- **One way to write data.** Every change goes through one module that writes the record and its outbox entry together.
- **Restore is tested before 1.0**, into an empty install, checking that every count matches (R7).
- **Small PRs, one topic each, reviewed** (AGENTS.md), with tests in CI on every PR.

## Suggested first build step (once approved)

The foundation, which doesn't depend on the screens still to be designed:

1. The project skeleton, CI and a deploy to a new Worker (replacing the test page once the iPhone test ends).
2. Local storage, the outbox and sync, with device pairing.
3. The timer rules and a bare timer screen, used for real on both devices.
4. Export, then the restore test.

Then the Cockpit shell from the approved design, and Academy past-paper logging once the timing test is in.

## Question for Dan

**Q72.** Approve this stack: TypeScript, React + Vite, plain CSS tokens, IndexedDB (Dexie), our own sync, and one Cloudflare Worker with D1, tested with Vitest and Playwright and deployed from GitHub? *Recommend yes. None of the open tests can change it, and it lets the foundation be built while they finish.*

## Sources

- Cloudflare, [Migrate from Pages to Workers](https://developers.cloudflare.com/workers/static-assets/migrate-from-pages/) and [compatibility matrix](https://developers.cloudflare.com/workers/static-assets/compatibility-matrix)
- Dexie, [IndexedDB on Safari](https://dexie.org/docs/IndexedDB-on-Safari)
- web-features, [Temporal support](https://web-platform-dx.github.io/web-features-explorer/features/temporal)
- [Choosing a sync engine for local-first in 2026](https://johnny-sh.pages.dev/blog/choosing-a-sync-engine-in-2026)
- Euly: [ADR 0001 storage](https://github.com/SirMadao/Euly/blob/main/docs/adr/0001-storage-go.md), [security review](https://github.com/SirMadao/Euly/blob/main/docs/reviews/2026-12-security-review.md), [modules review](https://github.com/SirMadao/Euly/blob/main/docs/reviews/2026-12-modules-review.md), `app/package.json` (React 19, Vite 8, TypeScript, Tailwind 4, SQLite WASM)
