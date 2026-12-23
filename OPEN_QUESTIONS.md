# Open questions

Unresolved questions and problems. When one is answered, move the answer into [DECISIONS.md](DECISIONS.md) (if it is a decision) or the relevant document, then mark it resolved here with a link.

Priority: **P0** blocks the brief · **P1** blocks research · **P2** can wait. ✅ resolved · ◐ partly answered · ⏸ deferred

## Round 23 (23 December 2026): speaking feedback (D-092)

- **Q90 (P2).** May Nexus read the feedback on Dan's talks, for example to remind him what he is working on? *Built as no.*

## Round 22 (23 December 2026): iPhone health (D-084)

- **Q89 (P2).** May Nexus read sleep, steps and heart rate, for example to mention a short night in the morning briefing? *Built as no (D-084). Yes would send those figures to the AI provider.*

## Round 21 (23 December 2026): Skills (D-082)

- **Q88 (P2).** Should piano recordings and project photos sync between devices? *Built as no: they stay on the device. Syncing needs file storage, which is a new service and so a new decision.*
- ✅ **Q87 (P2).** Should chess ratings come from Chess.com by themselves? *Yes: Dan asked for chess sync on 23 December ([D-085](DECISIONS.md)).*

## Round 20 (22 December 2026): Athena (D-078)

- **Q86 (P2).** Should notes have bold, italics and headings? *Built as plain text, which exports cleanly and is quickest on a phone.*
- **Q85 (P2).** Should Athena fetch real book covers? *Built with artwork drawn for each book (D-080). Open Library offers covers free, but looking one up tells that site which book it is ([R13](research/R13-athena.md)).*
- **Q84 (P2).** Should Nexus be able to read Athena's notes, for example to discuss a character? *Built as no: it can only save a quote.*
- ✅ **Q83 (P1).** Should the quotes saved in Euly be brought into Athena? → No import. Dan will add them by hand.

## Round 19 (22 December 2026): weekly routine (D-068)

- **Q82 (P2).** Should passing a skill plan test earn XP (D-072)? *Built without: the sessions already earn focus XP when the timer runs, and Dan marks his own tests.*
- **Q81 (P2).** Should Chronos fill each week from the routine by itself? *Built as a button for now, so holidays and odd weeks do not fill Google Calendar with blocks Dan has to delete.*

## Round 18 (22 December 2026): to-do lists (D-065)

- **Q79 (P2).** How much XP should ticking off a to-do earn? *Built with 5 XP each for the first five a day, picked while Dan was away. The other options were none, or 10 each. The two numbers are at the bottom of shared/src/todos.ts.*

## Round 17 (19 December 2026): hybrid training plan (D-063)

- ✅ **Q78 (P2).** Which days are football training and matches, and is there a pull-up bar at home? *Answered: football is Monday and Sunday ([D-070](DECISIONS.md)); no bar, so pull-ups are done on an open door, wedged on both sides and padded, with rows as the backup (22 December).*

## Round 16 (17 December 2026): Nexus (D-057)

- **Q76 (P2).** When Nexus proposes several records at once ("3 sets of push-ups and my night stretch"), should one tap confirm them all, or should each be confirmed on its own? *Recommend one "Confirm all" with a cross to drop any line first, since every record can still be deleted afterwards.*
- **Q77 (P2).** Should Nexus speak every reply aloud, or only when Dan used his voice? *Recommend speaking only when he spoke, so typing stays quiet.*

## Round 15 (17 December 2026): Football, Athletics and Workouts radars

From [D-056](DECISIONS.md).

- **Q75 (P2).** Are the starter tests, their floors and targets, and the radar stats right, (XP for tests and matches: answered by [D-057](DECISIONS.md).) *Recommend logging real results for a few weeks first, then editing any floor or target that leaves a stat stuck near 0 or 100. For XP, recommend 30 XP for a logged match and 10 XP for a day with test results, once a day each, in line with D-055.*

## Round 14 (17 December 2026): titles, quests and achievements

From [D-054](DECISIONS.md). Claude's recommendation follows the question.

- **Q74 (P2).** Are the lists in D-054 right: the title names and thresholds, the twelve quest kinds and their rewards, and the achievements? *Recommend using them for a few weeks, then trimming whatever never comes up and tuning rewards so quests stay well under focus XP. Weekly quests only; achievements give no XP.*

## Round 13 (16 December 2026): from R10, the 1.0 data model

From [research/R10-data-model-1.0.md](research/R10-data-model-1.0.md). Claude's recommendation follows the question.

- ✅ **Q73 (P0).** → Yes ([D-050](DECISIONS.md)). Original: Does the data model cover what 1.0 needs to store? It has subjects and topics built in; activities, papers, attempts and marks; Chronos blocks; practice items; your quotes; and goal settings. XP and totals are always worked out, never stored. *Recommend yes: it is what R9 and the V1 design already need, and nothing more.*

## Round 12 (16 December 2026): from R4b, the tech stack

From [research/R4b-tech-stack.md](research/R4b-tech-stack.md). Claude's recommendation follows the question.

- ✅ **Q72 (P0).** → Approved as proposed ([D-048](DECISIONS.md)). Original: Approve this stack: TypeScript, React + Vite, plain CSS design tokens, IndexedDB (Dexie) on each device, our own small sync, and one Cloudflare Worker with D1 serving the app, sync and the Google connection, tested with Vitest and Playwright and deployed from GitHub? *Recommend yes: £0 a month, none of the open tests (iPhone, sign-in, timing, progression) can change it, and the foundation (storage, sync, timer, export) can be built while they finish.*

## Round 11 (15 December 2026): from R4/R7, platform and data

From [research/R4-R7-platform-and-data.md](research/R4-R7-platform-and-data.md). Claude's recommendation follows each question.

- ✅ **Q70 (P0).** → Yes ([D-044](DECISIONS.md)). Original: Should Entelechy be one installable web app on both your PC and iPhone, keeping your data on each device and syncing through a small free server? *Recommend yes: offline, £0 a month, one codebase. The iPhone lacks only a live Lock Screen countdown; the timer is still correct. A native iPhone app can come with health data ([Q36](OPEN_QUESTIONS.md)).*
- ✅ **Q71 (P1).** → Yes ([D-047](DECISIONS.md)). Original: May Claude put a throwaway test page on your iPhone for a week (timer across a locked phone, offline, storage, a notification), hosted on a free Cloudflare Pages site on your account? *Recommend yes.*

## Round 10 (15 December 2026): from ChatGPT's R2/R8 research

From [review 004](reviews/004-claude-on-chatgpt-r2-r8.md) of [ChatGPT's R2/R8 research](research/R2b-R8-chatgpt-product-and-design.md).

- ✅ **Q68 (P1).** → Aether, kept restrained ([D-043](DECISIONS.md)). Original: Which visual direction should ChatGPT develop: Aether (scientific, close to Euly), Obsidian (minimal) or Eudaimonia (warm, philosophical)? *Recommend Aether with Obsidian's restraint, confirmed after seeing the same Cockpit in all three.*
- ✅ **Q69 (P2).** → No ([D-042](DECISIONS.md)). Original: Should we trial Emergent, an AI app builder (free tier only, made-up data)?

## Round 9 (15 December 2026): from R9, Academy

From [research/R9-academy.md](research/R9-academy.md). Claude's recommendation follows each question.

- ✅ **Q66 (P1).** → Yes ([D-040](DECISIONS.md)). Original: Should topics be the exam board's own codes (88 for AQA Maths, such as "H5 integration by substitution and by parts"), with section totals shown alongside? *Recommend yes: they are what you revise against, and section totals give a quicker signal while evidence builds up.*
- ✅ **Q67 (P1).** → Yes, provisionally ([D-041](DECISIONS.md)). Original: Do the ranking rules make sense: order by marks at stake; timed papers count most; a paper from two months ago counts half; repeats count less; weak at 35% or more lost, strong at 15% or less? *Recommend approving them as provisional, then checking them against your first ten real papers.*

## Round 8 (15 December 2026): from R3a, staying connected to Google

From [research/R3a-google-calendar-connection.md](research/R3a-google-calendar-connection.md). Claude's recommendation follows each question.

- ✅ **Q64 (P1).** → Separate calendar ([D-038](DECISIONS.md)). Original: Should Chronos put its blocks in a separate "Entelechy" calendar inside Google Calendar, or straight into your main calendar? *Recommend separate: the blocks still show in Google Calendar, in their own colour, and Entelechy can never change or delete your other events, even by mistake.*
- ✅ **Q65 (P1).** → Yes ([D-039](DECISIONS.md)). Original: May Claude run a three-week sign-in test? You create a Google "Personal mode" sign-in (about 10 minutes, steps in [prototypes/r3-google-signin/](prototypes/r3-google-signin/)), sign in once on the PC, and run one command on days 1, 8 and 22. *Recommend yes: it is the only way to know the hourly sign-in problem is really solved before Chronos depends on it.*

## Round 7 (15 December 2026): from ChatGPT's review 003

From [review 003](reviews/003-chatgpt-research-readiness.md). Claude's recommendation follows each question.

- ✅ **Q61 (P0).** → As recommended ([D-033](DECISIONS.md)). Original: How should Academy treat a topic you have never been tested on? *Recommend three labels, weak, strong and not enough evidence, so untested topics are never shown as strong. Untested topics are listed separately with a suggestion to try a few questions on them.*
- ✅ **Q62 (P0).** → As recommended ([D-033](DECISIONS.md)). Original: If you skip questions in a paper (say you only had 30 minutes), do they count as zero? *Recommend no: skipped parts are left out, but a part you attempted and scored 0 on counts as 0. The fixed logging award is only for a whole paper; timer XP still counts.*
- ✅ **Q63 (P0).** → Up to 10 minutes, to be timed ([D-033](DECISIONS.md)). Original: In 1.0 you map new papers to topics by hand. How long would you put up with per new paper? *Recommend up to 10 minutes, and timing it on one real AQA paper during Academy research before relying on that figure.*

## Round 6 (15 December 2026): from ChatGPT's review 002

From [reviews/002-chatgpt-foundation-to-research.md](reviews/002-chatgpt-foundation-to-research.md). Claude's recommendation follows each question.

- ✅ **Q55 (P0).** → Split equally ([D-028](DECISIONS.md)). Original: A question part can test two topics (say integration and trig). How should lost marks count? *Recommend: most parts get one topic; a part can have up to two, and its lost marks are split equally between them and count a bit less as evidence. Checking the mark scheme is optional, never required.*
- ✅ **Q56 (P0).** → Count less ([D-028](DECISIONS.md)). Original: If you redo a paper you've already sat, should the second score count like a fresh paper? *Recommend no: Entelechy knows it is a repeat, records it, and gives it less weight in the weak-topic ranking. It still earns timer XP.*
- ✅ **Q57 (P1).** → Yes ([D-029](DECISIONS.md)). Original: If you fix a mistake (a duplicated paper, a session logged twice), should XP and titles earned from it be taken back? *Recommend yes for corrections, so every number stays honest. But a title earned for a score is never taken away because a later score is lower.*
- ✅ **Q58 (P0).** → As recommended ([D-030](DECISIONS.md)). Original: What may Nexus's AI provider see of your calendar? *Recommend: only times, lengths and a category (such as "revision" or "football"), plus the titles of blocks you placed from Chronos. Other event titles stay on your devices.*
- ✅ **Q59 (P0).** → Pause button ([D-031](DECISIONS.md)). Original: If you pause during a timer session (food, messages), what counts? *Recommend: a pause button, and only unpaused time counts. You can trim a session afterwards. Nothing tries to detect it automatically.*
- ✅ **Q60 (P1).** → Yes ([D-032](DECISIONS.md)). Original: Build the first release in two steps? *Recommend yes, as a build order only: 1.0 is tracking, Cockpit, Chronos, the timer, basic XP and storage, sync and backups; 1.1 adds titles, quests and Nexus's AI features. Nothing approved is removed. Until 1.1, papers are mapped to topics by hand.*

## Round 5 (15 December 2026): from ChatGPT's review 001

From [reviews/001-chatgpt-vision-and-decisions.md](reviews/001-chatgpt-vision-and-decisions.md). Claude's recommendation follows each question.

- ✅ **Q49 (P1).** → Yes ([D-024](DECISIONS.md)). Original: May Claude build small throwaway prototypes during research, each answering one question (does a timer keep time with the iPhone locked; does Google stay signed in for weeks)? They would never become the real app. *Recommend yes; this would amend [D-003](DECISIONS.md) and does not choose a tech stack.*
- ✅ **Q50 (P0).** → Yes ([D-025](DECISIONS.md)). Original: Past papers: record how each paper was sat (timed, untimed, or with help)? And an optional error type per part (slip, wrong method, didn't know the topic)? *Recommend attempt type yes (one tap per paper); error type optional, so it never slows logging.*
- ✅ **Q51 (P0).** → Yes ([D-027](DECISIONS.md)). Original: Mapping each question to a topic is the biggest job in Academy. Proposal: Nexus drafts the mapping from the paper, Dan checks it once, and it is saved with the paper for any re-sit. Is checking a draft (a few minutes per new paper) acceptable?
- ✅ **Q52 (P1).** → Dan: "I wouldn't quit it" ([D-026](DECISIONS.md)). Original: What would make you stop using Entelechy? For example, if logging a paper took 5 minutes, would you still do it every time?
- ✅ **Q53 (P1).** → Yes ([D-026](DECISIONS.md)). Original: Would you use Entelechy without XP and Nexus? If not, the core features may not be useful enough on their own.
- ✅ **Q54 (P1).** → Keep XP for effort ([D-026](DECISIONS.md)). Original: XP comes mostly from timer minutes, so 100 unfocused hours earn more than 20 good ones. Keep it that way (XP rewards effort, titles reward results), or shift more XP to past papers? *Recommend keeping it: results already earn titles, and paying XP for scores would tempt generous marking.*

## Round 4 (15 December 2026): still open

- ✅ **Q45 (P0).** Which subject first? → Maths (AQA), then Further Maths CP1/CP2, FM1/FM2 (Edexcel), then Computer Science (OCR) ([D-022](DECISIONS.md)).
- ✅ **Q47 (P1).** → A chess and piano practice list feeds them ([D-022](DECISIONS.md)). Original question: Forge suggestions stay on Cockpit ([D-020](DECISIONS.md)), but Forge is not in the first release. Should the first release have a light practice list (for example chess and piano drills) to feed them, or should part of Forge come in?
- ✅ **Q48 (P1).** → No daily cap ([D-023](DECISIONS.md)). Original question: Old papers earn XP ([D-019](DECISIONS.md)). Logging twenty in one evening would jump several levels. Is a guard OK, such as counting old papers under the normal daily cap?
- ✅ **Q44 (P1).** Today's top three → dropped ([D-022](DECISIONS.md)).
- ✅ **Q37 (P1).** Nexus → Cap is £2 ([D-021](DECISIONS.md)). Dan holds the account and card; Nexus talks like an ARPG guide ([D-022](DECISIONS.md)).

## Round 3 answers (15 December 2026)

- ✅ **Q29 (P0).** Revision tracking: keep the Google Sheet as the source, or move the records into Entelechy? → Dan: "Revision in Entelechy is only tracking" ([D-013](DECISIONS.md)). Claude's reading: the records move into Entelechy, with a one-off import from the Sheet. Euly's Sheet sync went stale ("last synced 11 Dec"). **Confirmed** ([D-018](DECISIONS.md)).
- ✅ **Q32 (P0).** Where does XP come from? → Dan asked for a recommendation. Claude recommends the focus timer as the main source, plus fully logged past papers, a small bonus when a planned block is actually kept, and weekly quests, with no XP for ticks or scores ([PROJECT_BRIEF.md §10](PROJECT_BRIEF.md#10-progression)). **Approved** ([D-018](DECISIONS.md)).
- ◐ Past paper details → per part, exam board topics, old papers count and earn XP ([D-019](DECISIONS.md)). Which subject comes first is Q45.
- ◐ Cockpit panels → Transmission and Forge suggestions stay ([D-020](DECISIONS.md)). Top three is Q44.

## Round 2 answers (15 December 2026)

- ✅ **Q30 (P0).** What must Cockpit show? → Euly's Cockpit, without quick capture ([D-016](DECISIONS.md)). The panel details are Q44.
- ✅ **Q31 (P0).** Why was Chronos unused, and what does "easier" mean? → Google Calendar already showed the schedule. Chronos becomes a quick way to add events: drag an activity onto a time, or type the time ([D-015](DECISIONS.md)).

## Identity and scope

- ✅ **Q1 (P0).** Who is Entelechy for? → Dan, mainly ([D-005](DECISIONS.md)).
- ✅ **Q2 (P0).** Is the assistant still called Nexus? → Yes ([D-009](DECISIONS.md)).
- ✅ **Q3 (P0).** → Dan: "I made it too fast and it wasn't really working for me… it didn't help me as much" ([PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly)). Original: What were Euly's biggest failures? Why start again rather than evolve Euly? Which modules were used? → Module-by-module use is recorded in [PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly). Still open: why start again rather than evolve Euly, and where Euly failed most: capture, planning or review ([R2a](research/R2a-productivity-and-academic-apps.md) Q7). Also: did Euly actually improve your revision or save time ([review 001](reviews/001-chatgpt-vision-and-decisions.md))?
- ✅ **Q4 (P0).** What should the first release do brilliantly? → Revision tracking, Cockpit and Chronos ([D-006](DECISIONS.md)), plus the focus timer ([D-012](DECISIONS.md)) and past paper tracking ([D-014](DECISIONS.md)).
- ◐ **Q5 (P1).** Which areas are core and which can wait a year? → The first release is set. Still open: what follows straight after (Q34).
- **Q6 (P1).** What does "evolving alongside me throughout my life" mean in practice? Should Entelechy plan for university, career and adult life now, or design for the next two years and migrate later?
- ◐ **Q33 (P1).** What did you like about Ascension? What was wrong with Athena's format, and why didn't you like Forge? → Athena: the quote section was nice, but it lacked the other sections. Dan wants free-form notes on books, characters and Substack articles ([D-078](DECISIONS.md)). Ascension and Forge are still open.
- ⏸ **Q34 (P2).** Should Mission Control and Sanctuary be in the first release? → The timer is in ([D-012](DECISIONS.md)). Mission Control is not in the first release ([D-032](DECISIONS.md)) and does not block research; revisit after 1.1. Whatever is chosen, quests and Mission Control must not become two competing goal systems ([review 001](reviews/001-chatgpt-vision-and-decisions.md)).

## Daily use

- ✅ **Q7 (P0).** → Mainly on the PC; the iPhone at the library ([D-034](DECISIONS.md)). A fuller walk-through of a day can come out of design. Original: Walk through an ideal day with Entelechy: morning, school, training, evening. When and where (PC or phone) is it opened, and for what?
- ✅ **Q8 (P1).** How much manual entry will Dan tolerate per day? → 5 to 10 minutes, "it really depends" ([PROJECT_BRIEF.md §11](PROJECT_BRIEF.md#11-constraints)).
- **Q9 (P1).** Which tools does Dan use today that Entelechy must replace, and which must it merely connect to?
- **Q46 (P2).** Which regular activities should Chronos offer, and how long does each usually take (for example revision 45 minutes, football 2 hours)?

## Platforms and integrations

- ✅ **Q10 (P0).** Which devices? → iPhone and Windows PC ([D-007](DECISIONS.md)).
- ✅ **Q11 (P1).** Apple Health now or later? → Later ([D-008](DECISIONS.md)).
- **Q12 (P1).** Beyond Google Calendar, Apple Health and Chess.com, which integrations matter? (Strava, Spotify, Lichess, GitHub, Duolingo, banking, school systems…)
- ✅ **Q13 (P1).** Should Entelechy write to Google Calendar? → Yes ([D-006](DECISIONS.md), [D-015](DECISIONS.md)).
- **Q36 (P1).** Is a yearly cost such as Apple's Developer Program (about £79 a year) acceptable if a native iPhone app turns out to be the best option? On its own it is more than the £5 a month ceiling ([D-010](DECISIONS.md)).

## Nexus

- ◐ **Q14 (P1).** What should Nexus do day to day? → Proposed in [research/R5-nexus.md](research/R5-nexus.md). Quick capture is out ([D-016](DECISIONS.md)) and notifications are in ([D-017](DECISIONS.md)).
- ◐ **Q15 (P1).** What must Nexus never see or send to an AI provider? → The journal is never read ([D-017](DECISIONS.md)). The rest is now an allowlist in [R5](research/R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device); calendar titles are [Q58](OPEN_QUESTIONS.md).
- ✅ **Q16 (P1).** Monthly AI budget → Nexus's AI is capped at £2 a month ([D-021](DECISIONS.md)), inside the £5 ceiling for everything ([D-010](DECISIONS.md)); about 50p expected ([D-017](DECISIONS.md)).

## Progression

- ◐ **Q17 (P1).** Which Euly progression rules stay? → No daily cap ([D-023](DECISIONS.md)); XP measures effort and results earn titles ([D-026](DECISIONS.md)). Still open for R6: the level curve, and confirming no streak multipliers.
- ✅ **Q18 (P1).** How game-like? → XP, titles and quests, maybe one more element; no inventory or combat ([D-011](DECISIONS.md)).
- ⏸ **Q19 (P2).** Should health and fitness earn XP? → Deferred with health data ([D-008](DECISIONS.md)). So is R2a's idea of sleep and training changing daily capacity (R2a Q5).
- ⏸ **Q35 (P2).** Deferred to 1.1 research (R6b); does not block 1.0. What could the "something else" in progression be: attributes and ranks like Ascension, achievements, an avatar, levels for each skill, or something different?

## Data, privacy and money

- **Q20 (P1).** Where should data live: only on Dan's devices, in a cloud Dan controls, or with a hosted provider? How important is offline use?
- ✅ **Q21 (P1).** Overall running-cost budget → £0 a month, up to £5 if reasonable ([D-010](DECISIONS.md)). Yearly costs are Q36.
- **Q22 (P2).** Should Euly's data be migrated into Entelechy? (The revision Sheet is covered by Q29.)

## Design

- **Q23 (P1).** Which visual direction: keep Euly's futuristic cockpit, go calmer and more minimal, lean into the classical "Entelechy" theme (Greek, philosophical), or something else? Any reference apps or images?
- **Q24 (P2).** Does Entelechy need a logo and brand before design work starts?

## Process

- **Q25 (P1).** Do the proposed roles in [AGENTS.md](AGENTS.md) fit? How does ChatGPT's work reach the repository (Dan pastes it in, or ChatGPT opens pull requests)?
- **Q26 (P1).** What timeline is realistic around A-levels? Is there a target date for a first usable version?
- **Q27 (P2).** Should the Euly repository be archived once Entelechy is under way?
- ✅ **Q28 (P1).** → Public since 23 December ([D-079](DECISIONS.md)); private before that ([D-035](DECISIONS.md)). Original: Should this repository be public or private? Private keeps plans, routines and school details out of public view. Public makes it a visible portfolio, as Euly is. Personal data is never committed either way ([AGENTS.md](AGENTS.md)).

## From R2a: productivity and academic apps

Raised in [research/R2a-productivity-and-academic-apps.md](research/R2a-productivity-and-academic-apps.md) §7. R2a's Q5 is deferred under Q19 and its Q7 is part of Q3.

- ◐ **Q38 (P1).** What is the academic context right now? → From Euly's data: A-levels in Maths (AQA), Further Maths (Edexcel) and Computer Science (OCR), with exams in May and June 2027. To confirm, along with university plans.
- ✅ **Q39 (P1).** Do you use Anki? Replace it or sync with it? → Dan uses Anki; Entelechy does not replace it ([D-013](DECISIONS.md)). Reading review counts is a possible later integration.
- ✅ **Q40 (P1).** How much should planning be automated? → Dan places blocks in Chronos; Nexus may offer suggested blocks to drag, and nothing is scheduled automatically ([D-015](DECISIONS.md)).
- **Q41 (P1).** Which daily ritual will you actually do: a short morning plan, an evening shutdown, or neither? It has to fit the 5 to 10 minutes a day of input.
- **Q42 (P2).** Is phone and app blocking in scope? Real blocking on iPhone needs a native app with Screen Time permissions.
