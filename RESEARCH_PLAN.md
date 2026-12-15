# Research plan

Each assignment has an owner, an objective, the questions it must answer and a deliverable. Owners are proposals until Dan confirms them. Findings are written up in `research/` (one file per assignment) and summarised here when done.

Status: ⬜ not started · 🔄 in progress · ✅ done

| ID | Assignment | Owner | Status |
|---|---|---|---|
| R1 | Euly retrospective | Claude + Dan | 🔄 |
| R2 | Comparable products | ChatGPT | 🔄 |
| R3 | Integration feasibility | Claude | ⬜ |
| R4 | Platform and architecture options | Claude | ⬜ |
| R5 | Nexus feasibility and cost | Claude | 🔄 |
| R6 | Progression system design | ChatGPT, challenged by Claude | ⬜ |
| R7 | Privacy, security and data ownership | Claude | ⬜ |
| R8 | Visual identity directions | ChatGPT + Dan | ⬜ |

**Research order** (proposed in [review 002](reviews/002-chatgpt-foundation-to-research.md), agreed by Claude). Each item needs evidence, often from a throwaway prototype ([D-024](DECISIONS.md)):

1. Google Calendar: stays signed in for weeks and creates events (R3).
2. PC and iPhone: records sync without loss or duplicates (R4).
3. iPhone focus timer: correct after locking, backgrounding and reopening (R4).
4. Academy: time Dan logging real past papers (R1, with Dan).
5. AI topic mapping: accuracy, correction time and real cost on real papers (R5).
6. Data protection: a backup restored, and Nexus's access boundaries tested (R7).
7. Progression: worked examples of reward stacking and corrections (R6).

Mission Control and extra progression elements do not block this research.

## R1: Euly retrospective

Objective: decide what Entelechy keeps, changes and drops from Euly.
Questions: Which Euly modules did Dan actually use, and how often? What was frustrating? Which engines (XP ledger, revision ranking, session allocation) were sound? What did manual entry cost?
Deliverable: keep / change / drop table for every Euly module and core concept.
Also from [review 001](reviews/001-chatgpt-vision-and-decisions.md): did Euly actually improve Dan's revision or save time, or was building it the enjoyable part? ([Q3](OPEN_QUESTIONS.md))
Progress: Dan's module-by-module use and two problems visible in Euly's Cockpit (hourly Google sign-in; stale, age-only revision priorities) are recorded in [PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly). Still needed: why each disliked module failed ([Q33](OPEN_QUESTIONS.md)) and what frustrated Dan most ([Q3](OPEN_QUESTIONS.md)).

## R2: Comparable products

Objective: learn from existing life-OS, habit, RPG and quantified-self products.
Candidates: Habitica, Notion life-OS templates, Exist.io, Gyroscope, Todoist, Sunsama, Reflect, Obsidian, Anki, Duolingo, Whoop, Oura, Bearable, Streaks, Finch.
Deliverable: what each does well and badly, and ideas worth borrowing.
Progress: productivity and academic apps are done in [research/R2a-productivity-and-academic-apps.md](research/R2a-productivity-and-academic-apps.md). Life-OS, habit, RPG and quantified-self products remain.

## R3: Integration feasibility

Objective: for each candidate integration, establish what data is reachable, how, and at what cost.
Questions: API availability and limits, authentication, read or write, background sync, data freshness, platform restrictions. Apple Health has no web API: what does reading it require (native iOS app, HealthKit, a Shortcuts bridge, a third-party export)?
Scope: Google Calendar and the one-off Google Sheets import now. Apple Health, Chess.com and Anki only in outline. Strava, Lichess, Spotify, GitHub, Duolingo and Open Banking wait until after the first release ([review 002](reviews/002-chatgpt-foundation-to-research.md)).
Deliverable: integration matrix with a feasibility rating and recommended approach for each.
Priority: Google Calendar read and write first; then the one-off Google Sheets import ([D-018](DECISIONS.md)).
Key question: **how does Entelechy stay signed in to Google?** Euly used browser-only Google sign-in, whose tokens last about an hour, so Dan was asked to sign in about once an hour. A lasting connection needs a refresh token, which in practice means a small server component (Euly already ran a free Cloudflare Worker for its iCal proxy) or a native app. Google also ends authorisations after 7 days while an app's consent screen is left in "Testing"; a personal app in production but unverified shows a warning screen and is limited to 100 users over its lifetime, which is fine for one person ([Google: manage app audience](https://support.google.com/cloud/answer/15549945)). Chronos ([D-015](DECISIONS.md)) depends on solving this.

## R4: Platform and architecture options

Objective: present viable platform and architecture options. No decision is made here.
Questions: Native, cross-platform or web/PWA? Local-first or cloud-first? Sync between PC and iPhone? Offline behaviour? Hosting cost? What did Euly's local-first SQLite/OPFS approach teach us? How do R3's constraints (especially Apple Health) narrow the choice?
Deliverable: two to four architecture options with trade-offs, costs and a recommendation.
Constraints so far: iPhone and Windows PC ([D-007](DECISIONS.md)); £0 a month, up to £5 ([D-010](DECISIONS.md)); no health data in the first release ([D-008](DECISIONS.md)), so HealthKit no longer forces a native app at the start. A native iPhone app means Apple's Developer Program at about £79 a year ([Q36](OPEN_QUESTIONS.md)). Nexus's on-device option depends on this choice. New since round 2: a lasting Google connection probably needs a small server component (R3), and Nexus notifications ([D-017](DECISIONS.md)) reach an iPhone from a web app only once it is added to the Home Screen (iOS 16.4 and later); a native app can always send them. Dragging blocks in Chronos must work by touch on the iPhone, with typing the time as the fallback ([D-015](DECISIONS.md)). From [review 001](reviews/001-chatgpt-vision-and-decisions.md), each option must say: which features work offline (at least the timer and logging marks should), how PC and iPhone records merge without loss or duplicates (for example a timer running on both), and what happens if a free service starts charging.

## R5: Nexus feasibility and cost

Objective: define what Nexus can do and what it would cost to run.
Questions: Which models? Hosted API or on-device? How does Nexus read Dan's data safely (tools, retrieval, summaries)? Monthly cost at expected use? What must Nexus never do?
Deliverable: Nexus capability list, architecture sketch and cost estimate.
Progress: [research/R5-nexus.md](research/R5-nexus.md) proposes abilities, rules on what Nexus never does or sees, four ways to run it and a cost estimate (about 50p a month at heavy use with a small model). Approved in outline ([D-017](DECISIONS.md), [D-021](DECISIONS.md), [D-022](DECISIONS.md), [D-027](DECISIONS.md)). Still to prove: the £2 cap enforced across devices, and mapping accuracy and cost on real papers.

## R6: Progression system design

Objective: design RPG progression that is motivating and honest.
Questions: XP sources and caps, levels, attributes, skill trees, quests, achievements, avatar. How do health and athletic data contribute without rewarding unhealthy behaviour? Start from Euly's progression review.
Deliverable: progression specification with worked examples and anti-farming rules.
Constraints: XP, titles and quests, maybe one more element; no inventory or combat ([D-011](DECISIONS.md)). XP sources are approved ([D-018](DECISIONS.md)), with no daily cap ([D-023](DECISIONS.md)) and XP for effort, titles for results ([D-026](DECISIONS.md)). R6 sets the amounts and title thresholds. Open: the extra element ([Q35](OPEN_QUESTIONS.md)).
Required from [review 002](reviews/002-chatgpt-foundation-to-research.md): stacking is deliberate. One timed paper can earn timer XP, the logging award, a plan-kept bonus and progress on a quest, because each rewards something different (doing, logging, planning, a weekly goal); amounts are sized so timer XP stays the main source. XP is a ledger of entries that are never edited: correcting or deleting a record adds a reversing entry ([Q57](OPEN_QUESTIONS.md)). Only one timer can run at a time across both devices. Worked examples must cover all of this.

## R7: Privacy, security and data ownership

Objective: set the requirements for handling sensitive data.
Questions: Where does each kind of data live? Encryption at rest and in transit? Which data may reach AI providers? Backup, export and deletion? UK GDPR considerations if the app is ever shared?
Deliverable: privacy and security requirements document.
Also required ([review 001](reviews/001-chatgpt-vision-and-decisions.md)): which source is the authority for each kind of imported data (Google Calendar for events), a backup that is tested by restoring it, and how the journal is kept out of Nexus's reach in storage, search and AI requests ([D-017](DECISIONS.md)).

## R8: Visual identity directions

Objective: give Dan two or three distinct visual directions for Entelechy.
Deliverable: mood boards and a Figma style exploration.
