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

## R1: Euly retrospective

Objective: decide what Entelechy keeps, changes and drops from Euly.
Questions: Which Euly modules did Dan actually use, and how often? What was frustrating? Which engines (XP ledger, revision ranking, session allocation) were sound? What did manual entry cost?
Deliverable: keep / change / drop table for every Euly module and core concept.
Progress: Dan's module-by-module use (15 December 2026) is recorded in [PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly). Still needed: why each disliked module failed ([Q33](OPEN_QUESTIONS.md)) and what frustrated Dan most ([Q3](OPEN_QUESTIONS.md)).

## R2: Comparable products

Objective: learn from existing life-OS, habit, RPG and quantified-self products.
Candidates: Habitica, Notion life-OS templates, Exist.io, Gyroscope, Todoist, Sunsama, Reflect, Obsidian, Anki, Duolingo, Whoop, Oura, Bearable, Streaks, Finch.
Deliverable: what each does well and badly, and ideas worth borrowing.
Progress: productivity and academic apps are done in [research/R2a-productivity-and-academic-apps.md](research/R2a-productivity-and-academic-apps.md). Life-OS, habit, RPG and quantified-self products remain.

## R3: Integration feasibility

Objective: for each candidate integration, establish what data is reachable, how, and at what cost.
Questions: API availability and limits, authentication, read or write, background sync, data freshness, platform restrictions. Apple Health has no web API: what does reading it require (native iOS app, HealthKit, a Shortcuts bridge, a third-party export)?
Scope: Google Calendar, Apple Health, Chess.com, then Google Sheets, Strava, Lichess, Spotify, GitHub, Anki, Duolingo, Open Banking, and whatever Dan adds.
Deliverable: integration matrix with a feasibility rating and recommended approach for each.
Priority after D-006 and D-008: Google Calendar read and write first; Google Sheets if revision stays in a Sheet ([Q29](OPEN_QUESTIONS.md)); Chess.com later; Apple Health deferred.

## R4: Platform and architecture options

Objective: present viable platform and architecture options. No decision is made here.
Questions: Native, cross-platform or web/PWA? Local-first or cloud-first? Sync between PC and iPhone? Offline behaviour? Hosting cost? What did Euly's local-first SQLite/OPFS approach teach us? How do R3's constraints (especially Apple Health) narrow the choice?
Deliverable: two to four architecture options with trade-offs, costs and a recommendation.
Constraints so far: iPhone and Windows PC ([D-007](DECISIONS.md)); £0 a month, up to £5 ([D-010](DECISIONS.md)); no health data in the first release ([D-008](DECISIONS.md)), so HealthKit no longer forces a native app at the start. A native iPhone app means Apple's Developer Program at about £79 a year ([Q36](OPEN_QUESTIONS.md)). Nexus's on-device option depends on this choice.

## R5: Nexus feasibility and cost

Objective: define what Nexus can do and what it would cost to run.
Questions: Which models? Hosted API or on-device? How does Nexus read Dan's data safely (tools, retrieval, summaries)? Monthly cost at expected use? What must Nexus never do?
Deliverable: Nexus capability list, architecture sketch and cost estimate.
Progress: [research/R5-nexus.md](research/R5-nexus.md) proposes abilities, rules on what Nexus never does or sees, four ways to run it and a cost estimate (about 50p a month at heavy use with a small model). Awaiting Dan's review ([Q37](OPEN_QUESTIONS.md)).

## R6: Progression system design

Objective: design RPG progression that is motivating and honest.
Questions: XP sources and caps, levels, attributes, skill trees, quests, achievements, avatar. How do health and athletic data contribute without rewarding unhealthy behaviour? Start from Euly's progression review.
Deliverable: progression specification with worked examples and anti-farming rules.
Constraints: XP, titles and quests, maybe one more element; no inventory or combat ([D-011](DECISIONS.md)). Open: the XP source for the first release ([Q32](OPEN_QUESTIONS.md)) and the extra element ([Q35](OPEN_QUESTIONS.md)).

## R7: Privacy, security and data ownership

Objective: set the requirements for handling sensitive data.
Questions: Where does each kind of data live? Encryption at rest and in transit? Which data may reach AI providers? Backup, export and deletion? UK GDPR considerations if the app is ever shared?
Deliverable: privacy and security requirements document.

## R8: Visual identity directions

Objective: give Dan two or three distinct visual directions for Entelechy.
Deliverable: mood boards and a Figma style exploration.
