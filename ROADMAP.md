# Roadmap

Phases are roughly in order but can overlap. Dates are deliberately absent until Dan sets them (see [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)).

Legend: ✅ done · 🔄 in progress · ⬜ not started

## Phase 0: Establish the project ✅

- ✅ Choose the name: Entelechy (formerly Cortexus)
- ✅ Rename the repository to SirMadao/Entelechy
- ✅ Repository made private ([D-035](DECISIONS.md)), then public again on 23 December ([D-079](DECISIONS.md))
- ✅ Founding documents: README, VISION, PROJECT_BRIEF, AGENTS, CLAUDE, ROADMAP, DECISIONS, RESEARCH_PLAN, OPEN_QUESTIONS
- ✅ Dan answers the P0 questions: rounds 1 to 4 answered on 15 December 2026 (D-005 to D-023); round 5 (from review 001) answered as D-024 to D-027; round 6 (from review 002) answered as D-028 to D-032; round 7 answered as D-033. The remaining P1 and P2 questions are answered during research
- ✅ ChatGPT's review 001 of VISION and DECISIONS triaged ([reviews/001](reviews/001-chatgpt-vision-and-decisions.md))
- ✅ ChatGPT's review 002 triaged ([reviews/002](reviews/002-chatgpt-foundation-to-research.md)): approved to begin technical research
- ✅ ChatGPT's review 003 triaged ([reviews/003](reviews/003-chatgpt-research-readiness.md)): the last full foundation review; the next reviews look at research findings
- ✅ Euly retrospective answer ([Q3](OPEN_QUESTIONS.md)) and main device ([D-034](DECISIONS.md))
- ✅ Research owners confirmed ([D-036](DECISIONS.md))
- ✅ Brief approved as v1.0 ([D-037](DECISIONS.md))

## Phase 1: Research 🔄

Complete the assignments in [RESEARCH_PLAN.md](RESEARCH_PLAN.md):

- 🔄 Euly retrospective: what to keep, change and drop (Dan's module-by-module use recorded)
- 🔄 Comparable products review ([R2a](research/R2a-productivity-and-academic-apps.md) done: productivity and academic apps)
- 🔄 Integration feasibility (Google Calendar first; Apple Health later): [R3a](research/R3a-google-calendar-connection.md) proposes how Entelechy stays signed in to Google; three-week test ready
- 🔄 Platform and architecture options ([R4/R7](research/R4-R7-platform-and-data.md): installable web app chosen, [D-044](DECISIONS.md); stack still to choose)
- 🔄 Nexus feasibility and cost ([proposal](research/R5-nexus.md) approved in outline; cap enforcement built in [D-057](DECISIONS.md); real costs still to measure once Dan uses it)
- 🔄 Academy: past papers and weak topics ([R9](research/R9-academy.md): topic list, data specification and ranking proposed; timing test with Dan next)
- ⬜ Progression system design research
- 🔄 Privacy and security requirements ([R4/R7](research/R4-R7-platform-and-data.md#privacy-and-security-r7))

## Phase 2: Product definition ⬜

- ⬜ Final module list and information architecture
- ✅ Core data model (concepts, not tables): [R10](research/R10-data-model-1.0.md), [D-050](DECISIONS.md)
- ⬜ Progression system specification
- 🔄 First release scope (MVP) agreed: revision and past paper tracking, Cockpit, Chronos, the focus timer and progression (XP, titles, quests), with Nexus's first abilities ([D-006](DECISIONS.md), [D-012](DECISIONS.md) to [D-018](DECISIONS.md)). Build order 1.0 then 1.1 ([D-032](DECISIONS.md))

## Phase 3: Design ⬜

- ⬜ Visual identity and design system in Figma
- ✅ Key screens for the MVP: [V1 design handoff](design/v1/) for Cockpit, Academy, Chronos and Sanctuary ([D-049](DECISIONS.md)); first-time paper mapping built without a design of its own, in the same style (typed lines with topic suggestions)
- ⬜ Prototype tested by Dan on PC and phone

## Phase 4: Technical foundation 🔄

- ✅ Tech stack decision recorded in DECISIONS.md ([D-048](DECISIONS.md), [R4b](research/R4b-tech-stack.md))
- ⬜ Feasibility spikes for the riskiest parts
- 🔄 Repository scaffolding, CI and security checks (skeleton, CI, device storage, sync, pairing, a bare timer screen, export and a tested restore built; deployed to Dan's Cloudflare account from GitHub on 16 December 2026). Review 006 fixes (17 December): records a device can't read yet are kept rather than skipped, every device re-fetches once, the app reloads itself onto a new version, paired devices can be revoked from the Device page, and refused records, broken sessions and cross-device overlaps are shown under Needs attention

## Phase 5: MVP build 🔄

Built in two steps ([D-032](DECISIONS.md)). **1.0:** revision and past paper tracking, Cockpit, Chronos, the focus timer, basic XP, and storage, sync and backups. **1.1:** titles, quests and Nexus's AI features. Planned in detail in Phase 2.

- ✅ Sanctuary: the focus timer, to the V1 design, with a sound and notification when time is up ([D-075](DECISIONS.md))
- 🔄 Academy: mapping a paper by typing topic words, sittings (timed, untimed, with help), mark entry, paper total, marks lost per paper and weakest topics by the D-041 ranking. Mistake types (careless slip, wrong method, didn't know it, ran out of time) can be picked on any part that lost marks, and a Mistake types panel shows which kind costs the most marks ([D-025](DECISIONS.md), built 17 December; ChatGPT owns the final buttons). Revision dates sync both ways with Dan's Google Sheet ([D-064](DECISIONS.md), built 22 December, replacing the one-off CSV import; ChatGPT owns the final panel). The Sheet can also be edited as a table inside Academy ([D-069](DECISIONS.md)). The Academy overview (exam dates with countdowns, coverage, Revise next by [D-051](DECISIONS.md), topic filters including Recent, ticking a topic revised) was built 16 December. Edexcel Further Maths (Core Pure, Further Mechanics 1 and 2) and OCR Computer Science topic lists added 16 December. A Revision plan panel loads Dan's week-by-week plan from a file and shows what is done and missed, using the same ticks ([D-095](DECISIONS.md), built 24 December). Questions that lost marks come back to redo, and a full paper shows the standard it reached ([D-096](DECISIONS.md), 24 December)
- 🔄 Chronos: day view, activity tiles (Revision, Past paper, Chess, Piano, Gym), tap or drag to plan a block, blocks kept and synced; Dan's own activities (add and delete), a draft cleared with one tap, a day view that scrolls through all 24 hours, and a "Coming up" list of the next week's plans. With Google connected ([D-052](DECISIONS.md)), Chronos shows Dan's events and can move or delete any of them, and the Worker keeps the Entelechy calendar in line with Dan's blocks: adding, moving, renaming and deleting the real events, including blocks made offline or on another device once they sync. The Google draft link is gone; without a connection, blocks stay in Entelechy until Google is connected. Daily and weekly to-do lists ([D-065](DECISIONS.md)), added 22 December: drag or plan a to-do onto the day, carry-over, a Monday reset, a Cockpit panel and a little XP.
- 🔄 Weekly routine in Chronos: a template week copied onto real days ([D-068](DECISIONS.md)), loaded from a file. A skill plan under it shows each track's goal, practice and test for the week ([D-072](DECISIONS.md)).
- 🔄 Cockpit and basic XP ([D-053](DECISIONS.md)): laid out like Euly's Cockpit at Dan's request (16 December): Now, Level and Focus today; the learning day (plan and focus lanes); the active session bar; today's schedule beside Academy (exam countdown, weakest topics or Revise next); this week as day cards. The app has Euly's grouped left sidebar and a Pause motion switch. XP counts while a session runs, shows what was earned today and any XP waiting on the 3-hour check, and every gain is dated (shared/src/xp.ts `xpLedger`, `xpBetween`) for the level-up motion to use. The Practice list (chess, piano) and Dan's Transmission quotes are stored and synced, with today's practice and quote worked out in shared/src/practice.ts. Still to come: the Practice and Transmission panels and the screens to add items and quotes (ChatGPT, UI), and the XP gain and level-up motion itself.
- ✅ Weekly review (22 December, for Dan's Sunday 18:30 slot): now a screen of Observatory, also opened from Cockpit's This week. It shows the week's focus, topics and papers, workouts, streaks, and what slipped, all worked out in shared/src/review.ts from existing records. Dan does not want to tick off routine slots, so revision and practice blocks are checked against the timer (80%, as for "plan kept") and other blocks are left out.
- ✅ Observatory ([D-076](DECISIONS.md)), 22 December, to ChatGPT's design: the strongest patterns of the week with their evidence, marks lost by topic, paper scores, revision by subject, focus by day and time of day against the plan, training beside study, and next week's suggested blocks as Chronos drafts. Logic in shared/src/observatory.ts.
- ✅ Observatory graphs ([D-081](DECISIONS.md)), 23 December, asked for by Dan: a year heatmap, daily timelines, study insights with a session log, the 168-hour week and hours by month, from the first session on. Sanctuary can record the subject. Logic in shared/src/focus-graphs.ts.
- 🔄 Titles, weekly quests and achievements ([D-054](DECISIONS.md)), brought forward from 1.1 on 17 December: worked out from records in shared/src/progression, with quest XP counted in the level. Still to come: their screens (ChatGPT). Athlete now feeds its quests and achievements.
- 🔄 Athlete ([D-055](DECISIONS.md)), added 17 December: morning and night stretch routines (starter routines, editable, a timer per move), a log of home workouts (exercises, sets, reps, optional weight or hold time) with last numbers per exercise, day streaks for stretches and week streaks for workouts, and XP that counts in the level. Morning stretch, Night stretch and Workout are Chronos activities. Logic in shared/src/athlete.ts, storage in app/src/db/athlete.ts. Still to come: its screens and a Cockpit panel (ChatGPT).
- ✅ Hybrid training plan ([D-063](DECISIONS.md), [R11](research/R11-hybrid-athlete.md)), 19 December: a weekly rotation of six home sessions with targets from last numbers, an exam-weeks mode, and hybrid morning and night stretch presets.
- ✅ Routines and sessions fitted to Dan's week ([D-070](DECISIONS.md)), 22 December: one recommended morning and night routine, and each session pinned to a weekday in Dan's own routine (06:05 training, long Thursday and Friday mornings, Saturday run, Monday and Sunday football).
- ✅ New stretches and a workout for every day ([D-073](DECISIONS.md)), 22 December: 10 and 15 minute routines, sessions rebuilt for muscle, strength and injury prevention with bands, and Sunday recovery.
- 🔄 Athena ([D-078](DECISIONS.md), [R13](research/R13-athena.md)), 22 December: books, articles, notes, characters and quotes with sections, one Quick Add, reading time on the Sanctuary timer, and random quotes on Cockpit. Reworked on 23 December from Dan's feedback ([D-080](DECISIONS.md)): a writing desk, quotes on stage, drawn covers and a star map. Next: Dan's feedback
- 🔄 Skills ([D-082](DECISIONS.md)), 23 December, to ChatGPT's design: piano, chess, electronics, public speaking and philosophy, each with a notebook ([D-087](DECISIONS.md)) that is typed on directly and holds pictures ([D-088](DECISIONS.md)), a plan of tests, practice on the shared timer and its own log (bars and recordings, ratings and mistakes, projects and photos, talks and scores). Logic in shared/src/skills.ts. Every skill offers a researched roadmap. Chess also has games read from Chess.com and Lichess ([D-085](DECISIONS.md)), not yet tried against the real sites. Recorded talks get feedback, with strengths and weaknesses over time ([D-092](DECISIONS.md)), not yet tried with a real recording.
- 🔄 Workouts, Football and Athletics ([D-056](DECISIONS.md)), added 17 December: tests with personal bests and a five-stat radar per section (Workouts tests also fill from the workout log), a football match log with season totals, recovery notes and saved tactics boards (blue square teammates, red square opponents). Logic in shared/src/sport.ts, storage in app/src/db/sport.ts. Still to come: the screens (ChatGPT) and whether they earn XP (Q75).

## Phase 6 onward: Iterate ⬜

Further modules, integrations and Nexus abilities, in an order set by real use.
