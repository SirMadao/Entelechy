# Project brief

Status: **draft v0.6, ready for Dan's approval as v1.0**, updated 15 December 2026 with Dan's answers up to D-032 and ChatGPT's reviews 001 to 003 ([review 003](reviews/003-chatgpt-research-readiness.md)). After v1.0, the brief changes only when a decision does. Items marked *(to confirm)* depend on [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md). The brief becomes v1.0 once the remaining P0 questions are answered.

## 1. Summary

Entelechy is a comprehensive, intelligent personal operating system that unifies productivity, life management, independent learning, academic tracking, athletic development, health analytics, personal interests and RPG-inspired progression in one application. It succeeds Euly.

The first release is deliberately narrow: **revision and past paper tracking, Cockpit, Chronos and a focus timer** ([D-006](DECISIONS.md), [D-012](DECISIONS.md), [D-014](DECISIONS.md)). Everything else is added once that core works well.

**Tagline:** Entelechy — The art of becoming.

## 2. Primary user

Dan, mainly ([D-005](DECISIONS.md)), using an **iPhone and a Windows PC** ([D-007](DECISIONS.md)). Dan is a footballer, chess player, pianist and self-directed learner. According to Euly's data, Dan is taking A-levels in Maths (AQA), Further Maths (Edexcel) and Computer Science (OCR), with exams between May and June 2027. *(to confirm, together with university plans: [Q38](OPEN_QUESTIONS.md))*

## 3. Goals

1. Give one place to plan, record and review the parts of Dan's development worth tracking, judged by results outside the app ([VISION.md](VISION.md)).
2. Collect data automatically where that is cheap and reliable; make the rest fast to enter, and never twice.
3. Turn reliable evidence into insight: weak topics, trends and recommendations. Core features work without Nexus's AI layer.
4. Make progress feel rewarding through honest RPG-style progression.
5. Be visually sophisticated, with good defaults before customisation.
6. Stay portable: exportable data, tested backups, replaceable integrations.

## 4. Non-goals

- Accounts for other people, sharing or social features ([D-005](DECISIONS.md)).
- Health data in the first release ([D-008](DECISIONS.md)).
- Inventory systems, combat or enemies ([D-011](DECISIONS.md)).
- Flashcards or a spaced-repetition scheduler of our own. Dan uses Anki ([D-013](DECISIONS.md)).
- A second calendar. Google Calendar stays the place to view the schedule ([D-015](DECISIONS.md)).
- Building our own versions of services that already exist (calendar, chess server, health sensors).
- Feature parity with Euly. Each Euly module has to earn its place again.

## 5. Lessons from Euly

Dan's own account of which Euly modules were used (15 December 2026). This is the main input to the [Euly retrospective (R1)](RESEARCH_PLAN.md#r1-euly-retrospective).

**Why Euly fell short**, in Dan's words: "I made it too fast and it wasn't really working for me… it didn't help me as much." The lesson for Entelechy is the one this plan already follows: build slowly, and judge each feature by whether it actually helps, not by how much it records.

| Euly module | What it did | Dan's use | Plan for Entelechy |
|---|---|---|---|
| Cockpit | Today's dashboard (see below) | Used and **really liked** | **First release**, starting from Euly's design ([D-016](DECISIONS.md)) |
| Chronos | Week planner showing Google Calendar plus suggested study blocks | Not used: Google Calendar already shows the schedule | **First release**, redefined as a quick way to add to Google Calendar ([D-015](DECISIONS.md)) |
| Academy | Subjects, topics and revision priorities, read from a Google Sheet | Used | **First release** as revision tracking plus past papers ([D-013](DECISIONS.md), [D-014](DECISIONS.md)) |
| Sanctuary | Focus timer and session history; the source of XP | Used | **First release** ([D-012](DECISIONS.md)) |
| Mission Control | Long-term goals turned into weekly and daily priorities | Used | Undecided ([Q34](OPEN_QUESTIONS.md)) |
| Odyssey | Levels, XP, quests and achievements | Used | Progression ([D-011](DECISIONS.md)) |
| Ascension | Attribute ranks showing the mix of recorded learning | Used and **liked** | Candidate extra for progression ([Q35](OPEN_QUESTIONS.md)) |
| Observatory | Charts of where time went and what changed | Used | Later; Nexus's weekly review covers part of it |
| Bushido | Principles, commitments and reflections | Used | Later |
| Athlete | Football tests, drills and matches | Used a little | Later |
| Forge | Skill studios with practice logs and evidence of mastery | Used but **disliked** | Later, rethought ([Q33](OPEN_QUESTIONS.md)) |
| Athena | Library of books, papers and videos with notes and quotes | Used, **disliked the format** | Later, redesigned ([Q33](OPEN_QUESTIONS.md)) |
| Inbox (quick capture) | Notes, tasks and ideas typed into Cockpit | **Never used** | Dropped ([D-016](DECISIONS.md)) |
| Cortex | Linked notes | **Never used** | Dropped for now |
| Rhythm | Sleep, wake times and routines | Never reached | Later, with health ([D-008](DECISIONS.md)) |
| Chronicle, Treasury and others | Journal, money | Not mentioned | To ask |

**What this suggests.** Dan used the modules that answer "what should I do now?" (Cockpit, Mission Control, Sanctuary, Academy) and the ones that show progress (Odyssey, Ascension, Observatory). Modules that duplicated another tool (Chronos and Google Calendar) or needed a lot of manual setup (Forge, Athena, Cortex, Inbox) went unused or disliked. Entelechy should start from the daily loop and earn the rest.

**Two problems visible in Dan's Cockpit screenshots (15 December 2026):**

1. **The calendar kept disconnecting.** "Google asks you to sign in about once an hour." Euly's browser-only Google sign-in gave tokens that lasted about an hour. Chronos cannot work like that ([R3](RESEARCH_PLAN.md#r3-integration-feasibility)).
2. **Revision priorities were stale and unhelpful.** The panel was "last synced 11 Dec" and ranked topics such as "Circles · overdue by 669 days" first. Ranking by days since review alone surfaces old topics, not weak ones. Past paper results fix this ([D-014](DECISIONS.md)).

## 6. First release

Five features, done well:

1. **Revision tracking** ([D-013](DECISIONS.md)). Subjects, exam papers and dates, topics, and when each topic was last revised. Tracking only: the revising happens in Anki and past papers. The records move from the Google Sheet into Entelechy with a one-off import ([D-018](DECISIONS.md)).
2. **Past paper tracker** ([D-014](DECISIONS.md), [D-019](DECISIONS.md)). For each paper: every question part's topic (from the exam board's specification), marks available and marks scored. Old papers can be logged too. Topics are ranked by marks lost as well as the share lost, so a topic with 22 marks lost over 40 outranks one with 2 lost over 4. Recent papers count more, and a topic needs a minimum number of questions before it is called weak, so one bad question does not mislead. The question-to-topic mapping belongs to the paper, so it is done once and reused if the paper is sat again. Each paper records how it was sat (timed, untimed, with help), and each part can optionally record a mistake type ([D-025](DECISIONS.md)); timed, unaided papers count most. The attempt date is filled in automatically but can be edited, for old papers. A part can have up to two topics, with lost marks split equally; repeats of a paper count less ([D-028](DECISIONS.md)). In 1.0 Dan maps a new paper by hand from the specification's topic list; from 1.1 Nexus drafts the mapping for Dan to check ([D-027](DECISIONS.md), [D-032](DECISIONS.md)). Setting up a new paper by hand is a real cost and is timed in research ([R9](RESEARCH_PLAN.md#r9-academy-past-papers-and-weak-topics), [Q63](OPEN_QUESTIONS.md)).
3. **Cockpit** ([D-016](DECISIONS.md)). Euly's Cockpit, adjusted:

   | Euly panel | Proposal |
   |---|---|
   | Now (clock), Level and XP, Focus today, Learning day timeline, Active session, This week | Keep |
   | Today's calendar | Keep, with a Google connection that stays signed in |
   | Academy revision priorities | Keep, re-ranked: weakest topics from past papers first, with exam countdowns |
   | Next actions: today's top three (from Mission Control) | Drop ([D-022](DECISIONS.md)) |
   | Transmission (a random quote from Athena) | Keep, using Dan's own quote list inside Entelechy ([D-020](DECISIONS.md)) |
   | Forge practice suggestions | Keep, fed by a simple chess and piano practice list ([D-020](DECISIONS.md), [D-022](DECISIONS.md)) |
   | Quick capture | Drop ([D-016](DECISIONS.md)) |
   | *New:* Nexus morning briefing | 1.0: a short briefing built by Nexus Core from fixed rules. 1.1: written by the AI layer. Either way it says only what Cockpit does not already show ([R5](research/R5-nexus.md)) |

   The quote list and practice list stay simple lists, not small versions of Athena and Forge. Design must check that Cockpit does not become cluttered again ([review 002](reviews/002-chatgpt-foundation-to-research.md)).

4. **Chronos** ([D-015](DECISIONS.md)). A list of Dan's regular activities (for example revision, football or piano), each with a usual length. Dan drags one onto a time, or types the time, and it is added to Google Calendar. Suggested revision blocks for weak topics appear in the same list.
5. **Focus timer** ([D-012](DECISIONS.md), [D-031](DECISIONS.md): pause button, only unpaused time counts). The successor to Euly's Sanctuary: time study and practice, tagged with a subject or topic. It is the main source of XP (§10).

In the loop proposed by [R2a](research/R2a-productivity-and-academic-apps.md) (Aim → Capture → Plan → Do → Learn → Reflect → Grow), the first release covers Plan (Cockpit and Chronos), Do (the timer) and part of Learn (revision and past paper tracking).

Alongside them: **Nexus's first abilities** (§9) and **progression** (§10). Build order: 1.0 is the five features, basic XP, and storage, sync and backups; 1.1 adds titles, quests and Nexus's AI features ([D-032](DECISIONS.md)).

## 7. Later

Not in the first release ([D-032](DECISIONS.md)); in an order set by real use: Mission Control ([Q34](OPEN_QUESTIONS.md)), extra progression elements such as attributes ([Q35](OPEN_QUESTIONS.md)), Observatory-style insights, Bushido, Athlete, skills (Forge's successor), library (Athena's successor), health and sleep (Apple Health), Chess.com, Anki review counts, journal, and finance.

## 8. Integrations

| Service | Data | When | Notes |
|---|---|---|---|
| Google Calendar | Events, schedule | **First release**, read and write | Must stay signed in, unlike Euly. Writes happen only when Dan places a block or confirms a suggestion. |
| Google Sheets | Revision tracker | One-off import in the first release ([D-018](DECISIONS.md)) | Read once, then no longer needed |
| Anki | Flashcard reviews | Later, optional | Dan keeps using Anki ([D-013](DECISIONS.md)). Review counts could be read on the PC. |
| Apple Health | Sleep, steps, workouts, heart rate | Later ([D-008](DECISIONS.md)) | No web API; needs a native iPhone app |
| Chess.com | Games, ratings, puzzles | Later | Public API, read only |
| Others | Strava, Spotify, Lichess, GitHub, Duolingo, Notion, banking (Open Banking) | Not researched until after the first release | See [RESEARCH_PLAN.md](RESEARCH_PLAN.md#r3-integration-feasibility) |

## 9. Nexus

The built-in assistant ([D-009](DECISIONS.md)). Claude's proposal is in [research/R5-nexus.md](research/R5-nexus.md). Approved: Nexus never reads the journal and may send notifications ([D-017](DECISIONS.md)); it runs as a free Core plus a small AI model, estimated at about 50p a month and capped at £2 ([D-021](DECISIONS.md)); Dan holds the account and card, and Nexus talks like an ARPG guide ([D-022](DECISIONS.md)). What Nexus may see and send is an allowlist in [R5](research/R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device). The briefing does not repeat what Cockpit already shows.

First abilities: a morning briefing (also as a notification), suggested revision blocks for weak topics in Chronos, drafting the topic for each past paper question, questions about Dan's own data, and a weekly review that suggests quests. Nexus suggests and Dan decides: it never changes anything without Dan's confirmation and never awards XP.

## 10. Progression

XP, titles and quests, perhaps with one more element; no inventory or combat ([D-011](DECISIONS.md)). Built on Euly's hard-won lessons:

- XP measures effort and comes from settled, verifiable activity.
- Mastery needs evidence against a stated criterion.
- No streak multipliers, guilt mechanics or compulsory daily targets.
- Every number can be traced back to the records that produced it.
- Nexus can suggest quests but never grants XP.

**XP sources** (approved, [D-018](DECISIONS.md)):

| Activity | XP | Why |
|---|---|---|
| Focus timer minutes | **Main source.** 1 XP a minute, no daily cap ([D-023](DECISIONS.md)). Sessions over 3 hours are confirmed or trimmed first. | Measured and hard to fake. Revising in Anki or sitting a past paper with the timer running earns XP here. |
| A past paper fully logged (every part's topic and marks) | A fixed award per paper, sized in R6 | Practice testing is the most valuable revision, and logging creates the weak-topic data. The award is for finishing and logging, not the score, so honest marking never costs XP. |
| A planned Chronos block that a timer session actually fills | A small "plan kept" bonus | Rewards planning honestly. It cannot be earned by ticking a box. |
| Weekly quests, suggested by Nexus and accepted by Dan | Fixed rewards | For example: two past papers this week, or an hour on the weakest topic |
| Ticking a topic as revised, or ticking a calendar block as done | None | Ticks are easy to farm and would count time the timer already credited |
| Past paper scores and topic improvement | No XP; they earn **titles** | Keeps marking honest. Improvement is celebrated, for example when a weak topic climbs above a threshold. |
| Papers sat before Entelechy | Yes, like new papers ([D-019](DECISIONS.md)), no cap ([D-023](DECISIONS.md)) | Dan's choice; they also count towards the weak-topic ranking |

Exact amounts and title thresholds belong to [R6](RESEARCH_PLAN.md#r6-progression-system-design). There are no caps ([D-023](DECISIONS.md)). Also open: the possible extra element ([Q35](OPEN_QUESTIONS.md)) and which other Euly rules stay ([Q17](OPEN_QUESTIONS.md)).

## 11. Constraints

- **Manual input:** 5 to 10 minutes a day at most, and it varies. Automation and very fast input are requirements, not extras. Logging a past paper is the biggest cost, so it must be quick.
- **Budget:** £0 a month for AI and hosting, up to £5 if reasonable ([D-010](DECISIONS.md)). Yearly costs such as Apple's Developer Program need a separate yes ([Q36](OPEN_QUESTIONS.md)).
- **Devices:** iPhone and Windows PC ([D-007](DECISIONS.md)).
- **Privacy:** journal, health and finance data are sensitive. Dan owns the data and can export all of it.
- **Time:** built alongside A-levels; the plan must survive exam periods.
- **Bad weeks:** Entelechy must still be useful after Dan ignores it for two weeks. Missed quests expire quietly, priorities recalculate from the evidence, and there is no backlog to clear.
- **When a free service changes:** the £5 ceiling covers everything that recurs (hosting, AI, backups, any domain). If a free service starts charging or closes, Entelechy keeps working on Dan's devices and the data can be exported, so moving away is possible. Nexus's AI layer is never needed for a core feature.

## 12. Design principles

- Calm, fast and legible first; spectacular second.
- A strong visual identity: Euly's "futuristic cockpit" style was the preferred default, and Dan really liked Euly's Cockpit.
- Keyboard-first on the PC, thumb-friendly on the iPhone.
- Every view answers a question Dan actually asks.
- **Planned, done and proven are kept apart** (from [review 001](reviews/001-chatgpt-vision-and-decisions.md)): an *intention* (an A* in Further Maths), a *plan* (revision tomorrow at 4), *activity* (a 90-minute timer session), *evidence* (64/75 on a paper) and *progression* (XP and titles). A planned block is not activity, and activity is not evidence. This is a way of thinking, not a database design.
- Good defaults before settings. Customisation waits until real use asks for it.
- Designs are produced in Figma before they are built.

## 13. Success measures

See [VISION.md](VISION.md#how-we-will-know-it-is-working).
