# Project brief

Status: **draft v0.2**, updated 15 December 2026 with Dan's first answers. Items marked *(to confirm)* depend on [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md). The brief becomes v1.0 once the remaining P0 questions are answered.

## 1. Summary

Entelechy is a comprehensive, intelligent personal operating system that unifies productivity, life management, independent learning, academic tracking, athletic development, health analytics, personal interests and RPG-inspired progression in one application. It succeeds Euly.

The first release is deliberately narrow: **revision tracking, Cockpit and Chronos** ([D-006](DECISIONS.md)). Everything else is added once that core works well.

**Tagline:** Entelechy — The art of becoming.

## 2. Primary user

Dan, mainly ([D-005](DECISIONS.md)): a UK sixth-form student (subjects include Further Maths), footballer, chess player, pianist and self-directed learner, using an **iPhone and a Windows PC** ([D-007](DECISIONS.md)). *(to confirm: current year, subjects, exam dates, university plans)*

## 3. Goals

1. Give one place to plan, record and review every area of Dan's life.
2. Collect data automatically wherever a reliable source exists.
3. Turn data into insight: trends, correlations and recommendations, mostly through Nexus.
4. Make progress feel rewarding through honest RPG-style progression.
5. Be visually sophisticated and highly customisable.
6. Last for years and evolve with Dan.

## 4. Non-goals

- Accounts for other people, sharing or social features ([D-005](DECISIONS.md)).
- Health data in the first release ([D-008](DECISIONS.md)).
- Inventory systems, combat or enemies ([D-011](DECISIONS.md)).
- Building our own versions of services that already exist (calendar, chess server, health sensors).
- Feature parity with Euly. Each Euly module has to earn its place again.

## 5. Lessons from Euly

Dan's own account of which Euly modules were used (15 December 2026). This is the first input to the [Euly retrospective (R1)](RESEARCH_PLAN.md#r1-euly-retrospective).

| Euly module | What it did | Dan's use | Proposed for Entelechy |
|---|---|---|---|
| Cockpit | Today's dashboard: timer, totals, level, calendar, revision priorities, quick capture | Used | **First release** ([D-006](DECISIONS.md)) |
| Chronos | Week planner: Google Calendar commitments plus suggested study blocks, written to the calendar after a confirmed preview | Not used, but wanted | **First release** ([D-006](DECISIONS.md)) |
| Academy | Subjects, topics and revision priorities, read from a Google Sheet | Used | **First release** as revision tracking ([D-006](DECISIONS.md)) |
| Mission Control | Long-term goals turned into weekly and daily priorities | Used | Undecided ([Q34](OPEN_QUESTIONS.md)) |
| Sanctuary | Focus timer and session history; the source of XP | Used | Undecided ([Q32](OPEN_QUESTIONS.md), [Q34](OPEN_QUESTIONS.md)) |
| Odyssey | Levels, XP, quests and achievements | Used | Progression ([D-011](DECISIONS.md)) |
| Ascension | Attribute ranks showing the mix of recorded learning | Used and **liked** | Candidate extra for progression ([Q35](OPEN_QUESTIONS.md)) |
| Observatory | Charts of where time went and what changed | Used | Later; Nexus's weekly review covers part of it |
| Bushido | Principles, commitments and reflections | Used | Later |
| Athlete | Football tests, drills and matches | Used a little | Later |
| Forge | Skill studios with practice logs and evidence of mastery | Used but **disliked** | Later, rethought ([Q33](OPEN_QUESTIONS.md)) |
| Athena | Library of books, papers and videos with notes | Used, **disliked the format** | Later, redesigned ([Q33](OPEN_QUESTIONS.md)) |
| Cortex | Linked notes | **Never used** | Dropped for now |
| Rhythm | Sleep, wake times and routines | Never reached | Later, with health ([D-008](DECISIONS.md)) |
| Chronicle, Treasury, Inbox and others | Journal, money, capture inbox | Not mentioned | To ask |

What this suggests: Dan used the modules that answer "what should I do now?" (Cockpit, Mission Control, Sanctuary, Academy) and the ones that show progress (Odyssey, Ascension, Observatory). Library and skill-studio modules that needed a lot of manual setup were used without enthusiasm, and notes were never used. Entelechy should start from the daily loop and earn the rest.

## 6. First release

Three features, done well ([D-006](DECISIONS.md)):

1. **Revision tracking.** Subjects, topics, last review, difficulty and exam dates, ranked into "what to revise next" with the reasons shown. Whether the Google Sheet stays the source is open ([Q29](OPEN_QUESTIONS.md)).
2. **Cockpit.** One screen for today: schedule, revision priorities, progress and quick capture, with Nexus's morning briefing. Exact contents: [Q30](OPEN_QUESTIONS.md).
3. **Chronos.** The Google Calendar schedule, with fast adding of events and revision blocks planned into free time. Calendar writes need Dan's confirmation. What "easier" means: [Q31](OPEN_QUESTIONS.md).

In the loop proposed by [R2a](research/R2a-productivity-and-academic-apps.md) (Aim → Capture → Plan → Do → Learn → Reflect → Grow), the first release covers Plan (Cockpit and Chronos) and part of Learn (revision tracking).

Alongside them: **Nexus's first abilities** (briefing, planning, quick capture, questions, weekly review; see §9) and **progression**, once its XP source is agreed ([Q32](OPEN_QUESTIONS.md)).

## 7. Later

In an order to be set by real use: Mission Control and the focus timer (unless they join the first release, [Q34](OPEN_QUESTIONS.md)), Observatory-style insights, Bushido, Athlete, skills (Forge's successor), library (Athena's successor), health and sleep (Apple Health), Chess.com, journal, and finance.

## 8. Integrations

| Service | Data | When | Notes |
|---|---|---|---|
| Google Calendar | Events, schedule | **First release**, read and write | Writes only after a confirmed preview |
| Google Sheets | Revision tracker | First release, if the Sheet stays the source ([Q29](OPEN_QUESTIONS.md)) | Euly's Academy read and wrote the Sheet |
| Apple Health | Sleep, steps, workouts, heart rate | Later ([D-008](DECISIONS.md)) | No web API; needs a native iPhone app |
| Chess.com | Games, ratings, puzzles | Later | Public API, read only |
| Others to evaluate | Strava, Spotify, Lichess, GitHub, Duolingo, Anki, Notion, banking (Open Banking) | Later | See [RESEARCH_PLAN.md](RESEARCH_PLAN.md) |

## 9. Nexus

The built-in assistant ([D-009](DECISIONS.md)). Claude's proposal is in [research/R5-nexus.md](research/R5-nexus.md) and awaits Dan's review ([Q37](OPEN_QUESTIONS.md)). In short:

- **Two layers.** Nexus Core is ordinary code: free, private and always available. An optional language layer uses a small AI model within a monthly cap.
- **First abilities:** morning briefing, planning revision into Google Calendar, quick capture, questions about Dan's own data, and a weekly review that suggests quests.
- **Nexus suggests and Dan decides.** It never changes anything without a confirmed preview and never awards XP.
- **Private writing, health data and other people's details are never sent to an AI provider.**
- **Cost:** about 50p a month at heavy use with a small model.

## 10. Progression

XP, titles and quests, perhaps with one more element; no inventory or combat ([D-011](DECISIONS.md)). Built on Euly's hard-won lessons:

- XP measures effort and comes from settled, verifiable activity.
- Mastery needs evidence against a stated criterion.
- No streak multipliers, guilt mechanics or compulsory daily targets.
- Every number can be traced back to the records that produced it.
- Nexus can suggest quests but never grants XP.

Open: where XP comes from in the first release ([Q32](OPEN_QUESTIONS.md)), the possible extra element ([Q35](OPEN_QUESTIONS.md)), and which Euly rules stay ([Q17](OPEN_QUESTIONS.md)).

## 11. Constraints

- **Manual input:** 5 to 10 minutes a day at most, and it varies. Automation and very fast capture are requirements, not extras.
- **Budget:** £0 a month for AI and hosting, up to £5 if reasonable ([D-010](DECISIONS.md)). Yearly costs such as Apple's Developer Program need a separate yes ([Q36](OPEN_QUESTIONS.md)).
- **Devices:** iPhone and Windows PC ([D-007](DECISIONS.md)).
- **Privacy:** journal, health and finance data are sensitive. Dan owns the data and can export all of it.
- **Time:** built alongside school; the plan must survive exam periods.

## 12. Design principles

- Calm, fast and legible first; spectacular second.
- A strong visual identity (Euly's "futuristic cockpit" style was the preferred default).
- Keyboard-first on the PC, thumb-friendly on the iPhone.
- Every view answers a question Dan actually asks.
- Designs are produced in Figma before they are built.

## 13. Success measures

See [VISION.md](VISION.md#how-we-will-know-it-is-working).
