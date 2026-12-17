# Research plan

Each assignment has an owner, an objective, the questions it must answer and a deliverable. Owners are confirmed by Dan ([D-036](DECISIONS.md)). Findings are written up in `research/` (one file per assignment) and summarised here when done.

Status: ⬜ not started · 🔄 in progress · ✅ done

| ID | Assignment | Owner | Status |
|---|---|---|---|
| R1 | Euly retrospective | Claude + Dan | 🔄 |
| R2 | Comparable products | ChatGPT | 🔄 |
| R3 | Integration feasibility | Claude | 🔄 |
| R4 | Platform and architecture options | Claude | 🔄 |
| R5 | Nexus feasibility and cost | Claude | 🔄 |
| R6 | Progression system design | ChatGPT, challenged by Claude | ⬜ |
| R7 | Privacy, security and data ownership | Claude | 🔄 |
| R8 | Visual identity directions | ChatGPT + Dan | 🔄 |
| R9 | Academy: past papers and weak topics | Claude, with Dan for timing tests | 🔄 |

Owners confirmed ([D-036](DECISIONS.md)).

**Research order** (from reviews [002](reviews/002-chatgpt-foundation-to-research.md) and [review 003](reviews/003-chatgpt-research-readiness.md), agreed by Claude). Ordered by what 1.0 depends on; several run in parallel. Each needs evidence, often from a throwaway prototype ([D-024](DECISIONS.md)):

1. **R1, short.** Dan's answers to Q3, written up once. No long analysis of Euly.
2. **R9 Academy.** Topic list, mapping and logging times on real papers, and a weak-topic ranking that can be checked by hand.
3. **R3 Google.** Stays signed in for weeks, creates events, imports the Sheet once.
4. **R4 + R7 Platform and data.** PC and iPhone sync without loss or duplicates, offline use, a timer correct after the iPhone locks, backups actually restored.
5. **R6a Basic progression (1.0).** XP ledger, corrections, overlapping sessions, worked examples.
6. **R2, targeted.** Only academic, scheduling and focus-timer apps.
7. **R8 Visual identity.** Directions, not final screens.
8. **R5 + R6b (1.1).** Nexus's AI layer (cap enforcement, mapping accuracy and cost), titles, quests, and whether to add attributes.

**Deferred until after the first release:** health and quantified-self apps, habit systems, skill trees and avatars, multi-user and GDPR work, letting outside assistants read Entelechy through MCP, and detailed on-device AI research. Mission Control and extra progression elements do not block any of this.

## R1: Euly retrospective

Objective: decide what Entelechy keeps, changes and drops from Euly.
Questions: Which Euly modules did Dan actually use, and how often? What was frustrating? Which engines (XP ledger, revision ranking, session allocation) were sound? What did manual entry cost?
Deliverable: keep / change / drop table for every Euly module and core concept.
Also from [review 001](reviews/001-chatgpt-vision-and-decisions.md): did Euly actually improve Dan's revision or save time, or was building it the enjoyable part? ([Q3](OPEN_QUESTIONS.md))
Progress: Dan's module-by-module use and two problems visible in Euly's Cockpit (hourly Google sign-in; stale, age-only revision priorities) are recorded in [PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly). Dan's verdict (Q3): Euly was built too fast and didn't help enough. Still useful but optional: why Forge and Athena's format didn't work ([Q33](OPEN_QUESTIONS.md)).

## R2: Comparable products

Objective: learn from existing products. For now only academic, scheduling and focus-timer apps ([review 003](reviews/003-chatgpt-research-readiness.md)); life-OS, habit, RPG and quantified-self products wait.
Candidates: Habitica, Notion life-OS templates, Exist.io, Gyroscope, Todoist, Sunsama, Reflect, Obsidian, Anki, Duolingo, Whoop, Oura, Bearable, Streaks, Finch.
Deliverable: what each does well and badly, and ideas worth borrowing.
Progress: productivity and academic apps are done in [research/R2a-productivity-and-academic-apps.md](research/R2a-productivity-and-academic-apps.md). The targeted R2 pass (Academy, Chronos, focus timer, simple XP) is done in ChatGPT's [research/R2b-R8-chatgpt-product-and-design.md](research/R2b-R8-chatgpt-product-and-design.md), challenged in [review 004](reviews/004-claude-on-chatgpt-r2-r8.md). Life-OS, habit, RPG and quantified-self products remain.

## R3: Integration feasibility

Objective: for each candidate integration, establish what data is reachable, how, and at what cost.
Questions: API availability and limits, authentication, read or write, background sync, data freshness, platform restrictions. Apple Health has no web API: what does reading it require (native iOS app, HealthKit, a Shortcuts bridge, a third-party export)?
Scope: Google Calendar and the one-off Google Sheets import now. Apple Health, Chess.com and Anki only in outline. Strava, Lichess, Spotify, GitHub, Duolingo and Open Banking wait until after the first release ([review 002](reviews/002-chatgpt-foundation-to-research.md)).
Deliverable: integration matrix with a feasibility rating and recommended approach for each.
Priority: Google Calendar read and write first; then the one-off Google Sheets import ([D-018](DECISIONS.md)).
Key question: **how does Entelechy stay signed in to Google?** Euly used browser-only Google sign-in, whose tokens last about an hour, so Dan was asked to sign in about once an hour. A lasting connection needs a refresh token, which in practice means a small server component (Euly already ran a free Cloudflare Worker for its iCal proxy) or a native app. Google also ends authorisations after 7 days while an app's consent screen is left in "Testing"; a personal app in production but unverified shows a warning screen and is limited to 100 users over its lifetime, which is fine for one person ([Google: manage app audience](https://support.google.com/cloud/answer/15549945)). Chronos ([D-015](DECISIONS.md)) depends on solving this.
Progress: [research/R3a-google-calendar-connection.md](research/R3a-google-calendar-connection.md) explains Euly's hourly sign-in (browser-only token model, no refresh token) and recommends Google's Personal mode, which avoids both the 7-day Testing limit and the unverified-app warning, with the refresh token kept on a small server so any R4 platform works. Least-privilege scopes: read all events, write only to an Entelechy calendar ([D-038](DECISIONS.md)). A three-week throwaway sign-in test in [prototypes/r3-google-signin/](prototypes/r3-google-signin/) is approved ([D-039](DECISIONS.md)). Day 1 passed on 15 December 2026: Personal mode works on Dan's account, with no warning screen, and resending a block does not duplicate it. Days 8 and 22 follow. The Sheet import uses a CSV download, not the Sheets API.

## R4: Platform and architecture options

Objective: present viable platform and architecture options. No decision is made here.
Questions: Native, cross-platform or web/PWA? Local-first or cloud-first? Sync between PC and iPhone? Offline behaviour? Hosting cost? What did Euly's local-first SQLite/OPFS approach teach us? Health and on-device AI are not first-release needs ([D-008](DECISIONS.md), [D-032](DECISIONS.md)), so they must not drive the choice; it should only keep them possible later.
Deliverable: two to four architecture options with trade-offs, costs and a recommendation.
Constraints so far: iPhone and Windows PC ([D-007](DECISIONS.md)); £0 a month, up to £5 ([D-010](DECISIONS.md)); no health data in the first release ([D-008](DECISIONS.md)), so HealthKit no longer forces a native app at the start. A native iPhone app means Apple's Developer Program at about £79 a year ([Q36](OPEN_QUESTIONS.md)). Nexus's on-device option depends on this choice. New since round 2: a lasting Google connection probably needs a small server component (R3), and Nexus notifications ([D-017](DECISIONS.md)) reach an iPhone from a web app only once it is added to the Home Screen (iOS 16.4 and later); a native app can always send them. Dragging blocks in Chronos must work by touch on the iPhone, with typing the time as the fallback ([D-015](DECISIONS.md)). From [review 001](reviews/001-chatgpt-vision-and-decisions.md), each option must say: which features work offline (at least the timer and logging marks should), how PC and iPhone records merge without loss or duplicates (for example a timer running on both), and what happens if a free service starts charging.
Progress: [research/R4-R7-platform-and-data.md](research/R4-R7-platform-and-data.md) compares four kinds of platform and recommends one installable web app on both devices, local-first with sync through the same small free server as the Google connection; timer as timestamps; three backup layers with a rehearsed restore. Dan chose the installable web app ([D-044](DECISIONS.md)); a one-week iPhone test is approved ([D-047](DECISIONS.md), [prototypes/r4-iphone-pwa/](prototypes/r4-iphone-pwa/)). The test began on 16 December on a Cloudflare Worker; the first checks passed (Home Screen, persistent storage, offline, notifications). [research/R4b-tech-stack.md](research/R4b-tech-stack.md) proposes the stack for Dan to decide ([Q72](OPEN_QUESTIONS.md)).

## R5: Nexus feasibility and cost

Objective: define what Nexus can do and what it would cost to run.
Questions: Which models? Hosted API or on-device? How does Nexus read Dan's data safely (tools, retrieval, summaries)? Monthly cost at expected use? What must Nexus never do?
Deliverable: Nexus capability list, architecture sketch and cost estimate.
Progress: [research/R5-nexus.md](research/R5-nexus.md) proposes abilities, rules on what Nexus never does or sees, four ways to run it and a cost estimate (about 50p a month at heavy use with a small model). Approved in outline ([D-017](DECISIONS.md), [D-021](DECISIONS.md), [D-022](DECISIONS.md), [D-027](DECISIONS.md)). Still to prove: the £2 cap enforced across devices, and mapping accuracy and cost on real papers.

## R6: Progression system design

Objective: design RPG progression that is motivating and honest.
Questions: XP amounts, the level curve, title thresholds, quests, and (in R6b) whether attributes are worth adding. Start from Euly's progression review. Health, skill trees and avatars are out of scope for now.
Deliverable: progression specification with worked examples and anti-farming rules.
Constraints: XP, titles and quests, maybe one more element; no inventory or combat ([D-011](DECISIONS.md)). XP sources are approved ([D-018](DECISIONS.md)), with no daily cap ([D-023](DECISIONS.md)) and XP for effort, titles for results ([D-026](DECISIONS.md)). R6 sets the amounts and title thresholds. Open: the extra element ([Q35](OPEN_QUESTIONS.md)).
Required from [review 002](reviews/002-chatgpt-foundation-to-research.md): stacking is deliberate. One timed paper can earn timer XP, the logging award, a plan-kept bonus and progress on a quest, because each rewards something different (doing, logging, planning, a weekly goal); amounts are sized so timer XP stays the main source. XP is a ledger of entries that are never edited: correcting or deleting a record adds a reversing entry ([D-029](DECISIONS.md)). Only one timer runs at a time while the devices can see each other. Two devices offline cannot know about each other, so overlaps cannot always be prevented: on sync, overlapping sessions are shown to Dan to keep one, and overlapping minutes never earn XP twice ([review 003](reviews/003-chatgpt-research-readiness.md)). Worked examples must cover all of this.
Split: **R6a** (1.0) covers the XP ledger, levels, corrections and overlaps. **R6b** (1.1) covers titles, quests and any extra element.
Progress: R6a is built ([D-053](DECISIONS.md)). R6b's titles, weekly quests and achievements are built from Dan's go-ahead ([D-054](DECISIONS.md)), with the lists provisional ([Q74](OPEN_QUESTIONS.md)). Still open: whether to add Ascension-style attributes ([Q35](OPEN_QUESTIONS.md)).

## R7: Privacy, security and data ownership

Objective: set the requirements for handling sensitive data.
Questions: Where does each kind of data live? Encryption at rest and in transit? Which data may reach AI providers? Backup, export and deletion? UK GDPR considerations if the app is ever shared?
Deliverable: privacy and security requirements document.
Also required ([review 001](reviews/001-chatgpt-vision-and-decisions.md)): which source is the authority for each kind of imported data (Google Calendar for events), a backup that is tested by restoring it, and how the journal is kept out of Nexus's reach in storage, search and AI requests ([D-017](DECISIONS.md)).
Progress: data locations, encryption, device pairing, export and backups are in [research/R4-R7-platform-and-data.md](research/R4-R7-platform-and-data.md#privacy-and-security-r7).

## R8: Visual identity directions

Objective: give Dan two or three distinct visual directions for Entelechy.
Deliverable: mood boards and a Figma style exploration.
Progress: three written directions (Aether, Obsidian, Eudaimonia) with colours, type and Cockpit layouts in [research/R2b-R8-chatgpt-product-and-design.md §5](research/R2b-R8-chatgpt-product-and-design.md#5-r8--visual-identity-directions). Dan chose Aether ([D-043](DECISIONS.md)), pushed more futuristic and JARVIS-like, closer to Euly's Cockpit ([D-045](DECISIONS.md)). The Cockpit design is approved ([D-046](DECISIONS.md), [design/cockpit/](design/cockpit/)). Mood boards and the Figma exploration remain.

## R9: Academy: past papers and weak topics

Objective: make the weak-topic ranking trustworthy and logging fast. Added from [review 003](reviews/003-chatgpt-research-readiness.md): Academy is the most valuable feature and had no assignment of its own.
Deliverables:
- Topic lists from the specifications, starting with AQA Maths ([D-022](DECISIONS.md)).
- A data specification for papers, question parts, attempts (how sat, date, repeat or not) and corrections.
- A ranking that is deterministic, explainable and testable by hand. Nexus may explain it later but never invents it.
- Rules: marks are conserved when a part has two topics (available marks are split too, so an 8-mark part scoring 4 gives each topic 2 out of 4), and topic figures from split parts are shown as estimates ([D-028](DECISIONS.md)); repeats cannot outweigh fresh papers however many there are; skipped parts versus parts scored 0 ([Q62](OPEN_QUESTIONS.md)); topics with no evidence ([Q61](OPEN_QUESTIONS.md)); old papers with missing dates or conditions.
- Timed tests with Dan: setting up a new paper by hand ([Q63](OPEN_QUESTIONS.md)) and entering marks for a mapped one (target under 2 minutes, [VISION.md](VISION.md#how-we-will-know-it-is-working)).
- Worked examples on real papers, and how the Sheet import fits in ([D-018](DECISIONS.md)).

Progress: [research/R9-academy.md](research/R9-academy.md) proposes the AQA 7357 topic list (88 specification codes in 19 sections), a data specification, a deterministic ranking by "marks at stake" with every weight visible, worked examples checked by a throwaway script, and a timing page for Dan's test ([prototypes/r9-academy/](prototypes/r9-academy/)). Topics are specification codes ([D-040](DECISIONS.md)); ranking rules approved provisionally ([D-041](DECISIONS.md)). Waiting on: Dan's timing test on a real paper, and the Sheet's columns for the import. Then: worked examples on Dan's real papers, and Edexcel Further Maths topics.
