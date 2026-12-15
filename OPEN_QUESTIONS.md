# Open questions

Unresolved questions and problems. When one is answered, move the answer into [DECISIONS.md](DECISIONS.md) (if it is a decision) or the relevant document, then mark it resolved here with a link.

Priority: **P0** blocks the brief · **P1** blocks research · **P2** can wait. ✅ resolved · ◐ partly answered · ⏸ deferred

## Round 2 (15 December 2026): the questions that matter most now

- **Q29 (P0).** Revision tracking: keep the Google Sheet as the source, as Euly's Academy did, or move revision records fully into Entelechy? [R2a](research/R2a-productivity-and-academic-apps.md) recommends retrieval practice scheduled by FSRS, which is much easier if the records live in Entelechy.
- **Q30 (P0).** Cockpit: which information must it show? Euly's Cockpit had the focus timer, today's totals, level, calendar, revision priorities, Forge suggestions and quick capture. What stays, what goes, and what is missing?
- **Q31 (P0).** Chronos: what stopped you using it in Euly? What would "add things easier" look like: typing a sentence, a one-tap quick add, dragging on a week view, or Nexus suggesting blocks for you to accept?
- **Q32 (P0).** Where does XP come from in the first release? In Euly it came from Sanctuary focus time, and the focus timer is not in the core three ([D-006](DECISIONS.md)). Options: put the focus timer in the first release; award XP for completed revision and calendar blocks; or launch progression after the core.
- **Q37 (P1).** Review the [Nexus proposal](research/R5-nexus.md) and answer its five questions: journal access, the monthly cap, who holds the AI account and card, Nexus's voice, and notifications.

## Identity and scope

- ✅ **Q1 (P0).** Who is Entelechy for? → Dan, mainly ([D-005](DECISIONS.md)).
- ✅ **Q2 (P0).** Is the assistant still called Nexus? → Yes ([D-009](DECISIONS.md)).
- ◐ **Q3 (P0).** What were Euly's biggest failures? Why start again rather than evolve Euly? Which modules were used? → Module-by-module use is recorded in [PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly). Still open: why start again rather than evolve Euly, and where Euly failed most: capture, planning or review ([R2a](research/R2a-productivity-and-academic-apps.md) Q7).
- ✅ **Q4 (P0).** The three things the first release must do brilliantly → revision tracking, Cockpit and Chronos ([D-006](DECISIONS.md)).
- ◐ **Q5 (P1).** Which areas are core and which can wait a year? → The core is set by D-006. Still open: what follows straight after (see Q34).
- **Q6 (P1).** What does "evolving alongside me throughout my life" mean in practice? Should Entelechy plan for university, career and adult life now, or design for the next two years and migrate later?
- **Q33 (P1).** What did you like about Ascension? What was wrong with Athena's format, and why didn't you like Forge?
- **Q34 (P1).** You used Mission Control and Sanctuary regularly, but they are not in the core three. Should they be in the first release or follow straight after it?

## Daily use

- **Q7 (P0).** Walk through an ideal day with Entelechy: morning, school, training, evening. When and where (PC or phone) is it opened, and for what?
- ✅ **Q8 (P1).** How much manual entry will Dan tolerate per day? → 5 to 10 minutes, "it really depends" ([PROJECT_BRIEF.md §11](PROJECT_BRIEF.md#11-constraints)).
- **Q9 (P1).** Which tools does Dan use today that Entelechy must replace, and which must it merely connect to?

## Platforms and integrations

- ✅ **Q10 (P0).** Which devices? → iPhone and Windows PC ([D-007](DECISIONS.md)).
- ✅ **Q11 (P1).** Apple Health now or later? → Later ([D-008](DECISIONS.md)).
- **Q12 (P1).** Beyond Google Calendar, Apple Health and Chess.com, which integrations matter? (Strava, Spotify, Lichess, GitHub, Anki, Duolingo, banking, school systems, Google Sheets…)
- ✅ **Q13 (P1).** Should Entelechy write to Google Calendar? → Yes: Chronos must make adding things easier ([D-006](DECISIONS.md)).
- **Q36 (P1).** Is a yearly cost such as Apple's Developer Program (about £79 a year) acceptable if a native iPhone app turns out to be the best option? On its own it is more than the £5 a month ceiling ([D-010](DECISIONS.md)).

## Nexus

- ◐ **Q14 (P1).** What should Nexus do day to day? → Proposed in [research/R5-nexus.md](research/R5-nexus.md), awaiting Dan's review (Q37).
- ◐ **Q15 (P1).** What must Nexus never see or send to an AI provider? → Proposed in [research/R5-nexus.md](research/R5-nexus.md), awaiting Dan's review (Q37).
- ✅ **Q16 (P1).** Monthly AI budget → £0, up to £5 if reasonable ([D-010](DECISIONS.md)).

## Progression

- **Q17 (P1).** Which Euly progression rules stay: the daily XP cap, the level curve, "XP measures effort, mastery needs evidence", no streak multipliers?
- ✅ **Q18 (P1).** How game-like? → XP, titles and quests, maybe one more element; no inventory or combat ([D-011](DECISIONS.md)).
- ⏸ **Q19 (P2).** Should health and fitness earn XP? → Deferred with health data ([D-008](DECISIONS.md)). So is R2a's idea of sleep and training changing daily capacity (R2a Q5).
- **Q35 (P1).** What could the "something else" in progression be: attributes and ranks like Ascension, achievements, an avatar, levels for each skill, or something different?

## Data, privacy and money

- **Q20 (P1).** Where should data live: only on Dan's devices, in a cloud Dan controls, or with a hosted provider? How important is offline use?
- ✅ **Q21 (P1).** Overall running-cost budget → £0 a month, up to £5 if reasonable ([D-010](DECISIONS.md)). Yearly costs are Q36.
- **Q22 (P2).** Should Euly's data be migrated into Entelechy?

## Design

- **Q23 (P1).** Which visual direction: keep Euly's futuristic cockpit, go calmer and more minimal, lean into the classical "Entelechy" theme (Greek, philosophical), or something else? Any reference apps or images?
- **Q24 (P2).** Does Entelechy need a logo and brand before design work starts?

## Process

- **Q25 (P1).** Do the proposed roles in [AGENTS.md](AGENTS.md) fit? How does ChatGPT's work reach the repository (Dan pastes it in, or ChatGPT opens pull requests)?
- **Q26 (P1).** What timeline is realistic around school and exams? Is there a target date for a first usable version?
- **Q27 (P2).** Should the Euly repository be archived once Entelechy is under way?
- **Q28 (P1).** Should this repository be public or private? Private keeps plans, routines and school details out of public view. Public makes it a visible portfolio, as Euly is. Personal data is never committed either way ([AGENTS.md](AGENTS.md)).

## From R2a: productivity and academic apps

Raised in [research/R2a-productivity-and-academic-apps.md](research/R2a-productivity-and-academic-apps.md) §7. R2a's Q5 is deferred under Q19 and its Q7 is part of Q3.

- **Q38 (P1).** What is the academic context right now: A-levels (which year and subjects), exam dates, university plans? This shapes how revision tracking models courses and exams.
- **Q39 (P1).** Do you use Anki? If so, should Entelechy replace it or sync with it?
- **Q40 (P1).** How much should planning be automated: (a) Dan places everything and Nexus warns; (b) Nexus proposes and Dan approves; (c) Nexus schedules automatically and Dan overrides. R2a and the [Nexus proposal](research/R5-nexus.md) both recommend (b).
- **Q41 (P1).** Which daily ritual will you actually do: a short morning plan, an evening shutdown, or neither? It has to fit the 5 to 10 minutes a day of input.
- **Q42 (P2).** Is phone and app blocking in scope? Real blocking on iPhone needs a native app with Screen Time permissions.
