# R2a: Productivity and academic apps, and the system Entelechy should build

Part of R2 (Comparable products). This file covers productivity, planning, focus, knowledge and academic/learning apps. Life-OS, habit, RPG and quantified-self products (Habitica, Exist.io, Whoop and so on) remain in the wider R2 assignment.

Status: draft for Dan to challenge. Nothing here is a decision. Proposals that should become decisions are listed at the end as candidates for `DECISIONS.md`, and open questions as candidates for `OPEN_QUESTIONS.md`.

Researched: 15 December 2026. Prices and features change quickly; re-check before relying on them.

---

## 1. Summary

No single app does what Dan wants. The market splits into specialists that each do one loop extremely well:

- **Capture** is solved by Todoist (natural language and now voice via Ramble) and Akiflow (one inbox for everything).
- **Planning the day** is solved by Sunsama (a guided morning ritual with a workload warning, and an evening shutdown).
- **Fitting work into time** is solved by Reclaim and Motion (automatic scheduling), with the catch that full automation feels opaque and rigid.
- **Focus** is solved by Forest, Opal and Focusmate (gamified timers, blocking, accountability).
- **Remembering** is solved by Anki with FSRS, and RemNote (notes that become flashcards, plus an exam-date scheduler).
- **Academic admin** is solved by Power Planner and MyStudyLife (timetable, assignments, grades, "what if" grade calculations).
- **Thinking and knowledge** is solved by Notion and Obsidian.

Every one of them stops at its own boundary. The task app does not know you have a mock exam on Friday; the flashcard app does not know you slept four hours; the planner does not know which topics you are weakest in. Dan currently has to be the integration layer, and that is the job Entelechy should take over.

**The proposal:** build Entelechy around one connected loop, **Aim → Capture → Plan → Do → Learn → Reflect → Grow**, where each stage borrows the best existing mechanism and every stage feeds the next. Nexus suggests and explains; Dan decides. Progression rewards the process (planning honestly, showing up, retrieving from memory) rather than raw volume.

---

## 2. Apps reviewed

### Productivity and planning

| App | Best at | Weaknesses | Worth borrowing |
|---|---|---|---|
| **Todoist** | Fast capture with natural-language dates; Ramble (Jan 2026) turns rambling speech into structured tasks with dates, priorities and durations, and accepts spoken corrections ("actually, make that Thursday"). Doist reports task-creation success rising from ~40% to ~62% after launch. | Tasks only; no time awareness, no learning, weak analytics. | Voice and natural-language capture that produces structured items, with live correction. |
| **TickTick** | All-in-one breadth: tasks, calendar views, habit tracker, Pomodoro, Eisenhower matrix, countdowns, focus and habit statistics. | Breadth without depth; modules sit side by side rather than informing each other. | Proof that tasks, habits and focus timing belong in one app. A countdown primitive for exams and events. |
| **Akiflow** | Universal inbox pulling from email, chat and project tools; keyboard command bar; manual time blocking with "replan undone tasks"; protected ritual slots. | About $19–34/month; manual re-planning on chaotic days. | One inbox for everything; a command bar; one-tap replanning of what slipped. |
| **Sunsama** | Guided daily planning: pull in tasks, estimate durations, drag onto the calendar, and get a warning when the estimate exceeds available hours. Evening shutdown carries unfinished work forward and prompts reflection. Weekly 3–5 objectives that daily plans align to. | $20–25/month, no free tier; you make every decision yourself. | **The ritual itself**, especially the overcommitment warning and the shutdown. This is the single most transferable idea in this review. |
| **Reclaim** (Dropbox since 2024) | Rule-based "habits" (e.g. lunch some time between 11:30 and 14:00) that move as the calendar fills; weekly focus-time goals; task splitting before deadlines; buffers; 12-week time analytics. | No native mobile app; complex settings; reporting says what happened but not what to change. | Flexible habits defined by windows, not fixed slots. Defending a weekly focus target. |
| **Motion** | Fully automatic scheduling that reshuffles everything when plans change; dependencies; Gantt. | $29–49/month plus AI-credit overages; no free plan; users call it rigid, opaque and overwhelming; no import, so heavy manual setup; reported trial-billing complaints. | A warning: **automation that the user cannot see into or override erodes trust**. Entelechy should propose a schedule, not impose one. |
| **Structured / Tiimo** | Visual timelines of the day; Tiimo is built for ADHD-friendly routines. | Shallow beyond the day view. | A calm, visual "today" that is pleasant to look at. |

### Focus

| App | Mechanism | Worth borrowing |
|---|---|---|
| **Forest** | A tree grows while you stay off your phone and withers if you leave. | Loss-aversion and a visible artefact of focus. Pairs naturally with RPG progression. |
| **Opal / Freedom / Cold Turkey** | Scheduled blocking with adjustable difficulty and anti-bypass. | Platform-level blocking is hard to build ourselves (Apple's Screen Time API is native-only). Feeds R3/R4. |
| **one sec** | A pause and stated intention before a distracting app opens. | Intention-setting at the start of each focus session. |
| **Focusmate** | Live body-doubling with a stranger. | Accountability; possibly later, not core. |
| **Rize / RescueTime** | Passive time tracking and context-switch alerts. | Automatic data instead of manual logging, in line with Dan's "automate data collection" goal. |

### Knowledge

| App | Best at | Weaknesses | Worth borrowing |
|---|---|---|---|
| **Notion** | Flexible databases, docs and now background AI agents (on mobile since Jan 2026), Notion Calendar and Mail, choice of AI model. | Blank-canvas problem: life-OS templates take hours to build and are abandoned when they break. Everything is manual entry. Online-first. | Databases with views; an agent that can act in the workspace. **Not** the "build it yourself" philosophy: Entelechy should be opinionated out of the box and customisable second. |
| **Obsidian** | Local Markdown files you own; backlinks and graph; Bases (database views over notes, since 2025); huge plugin ecosystem including FSRS. | Requires tinkering; mobile is secondary. | Data ownership and plain-text export (feeds R7). Links between notes, topics and cards. |
| **Readwise Reader / Zotero** | Reading, highlighting and citation management; a fast-growing set of AI plugins that chat with your library. | Separate silos from study and planning. | Highlights that can become flashcards; a reading list that is part of learning roadmaps. |

### Academic and learning

| App | Best at | Weaknesses | Worth borrowing |
|---|---|---|---|
| **Anki + FSRS** | The strongest open scheduler. FSRS fits a model to your own review history; you choose a desired retention (~0.90 is typical) and it schedules accordingly. Free on desktop. | Ugly, steep learning curve, isolated from everything else; manual card creation. | **FSRS itself** (open-source, so we can use it) and the idea of a single "desired retention" dial. |
| **RemNote** | Flashcards written inline in notes (`>>`), each linked back to its source; PDF highlights to cards; AI tutor; **exam scheduler** that compresses reviews to be ready by a date; FSRS 6 optional. $8–20/month. | Another walled garden. | Notes and cards as one object; the exam-date scheduler. |
| **Quizlet / Knowt / Brainscape** | AI card and quiz generation from PDFs, lectures and videos; large shared decks. | Simpler schedulers; AI cards tend to test definitions rather than understanding. | AI generation **only as a draft that Dan reviews**, because card quality matters more than scheduling precision. |
| **Power Planner / MyStudyLife** | Timetables (including rotating ones), assignments, exams, reminders, weighted grades, "what if" mode showing what you need on remaining work. Power Planner premium is a one-off ~$5. | Admin only; no link to revision or time. | Grade tracking with "what do I need to get an A?" maths. |
| **Khan Academy / Brilliant / Duolingo** | Mastery-based paths, short interactive lessons, streaks; AI tutors (Khanmigo) that guide rather than answer. | Fixed curricula you cannot bring your own material into. | Mastery levels per skill; Socratic tutoring as a Nexus mode for study. |

---

## 3. What the learning science says

The design should rest on evidence, not on what feels productive.

- A 2021 meta-analysis of the ten techniques reviewed by Dunlosky et al. (1,619 effects) found the largest benefits for **distributed practice (d = 0.85)** and **practice testing (d = 0.74)**, and the smallest for underlining and summarising (d = 0.44). Most studies measured short-term outcomes, so treat the exact numbers with care.
- Implication 1: the revision engine must schedule **retrieval over time**, not "re-read chapter 4".
- Implication 2: highlighting and summarising should not earn much XP. Retrieval sessions should.
- Implication 3: interleaving topics within a session was rated "moderate utility" by Dunlosky et al. (2013), with the strongest evidence in maths, so the scheduler should mix topics on purpose.
- AI-generated cards are a time-saver but a quality risk. The research commentary reviewed recommends editing them, especially in relational subjects such as maths.

---

## 4. Gaps no app fills (Entelechy's opportunity)

1. **Goals to minutes.** Sunsama links weekly objectives to days, but nothing links a life vision through term goals down to tonight's 45-minute session.
2. **Learning-aware planning.** No planner knows that topic X is weak, the exam is in 12 days, and FSRS says 40 cards are due, then plans time for it.
3. **Energy-aware planning.** No planner uses sleep, training load or recovery (Apple Health) to size the day. A heavy training day or a short night should shrink the capacity estimate.
4. **One reflection across life.** Shutdown rituals cover work tasks only. Nobody reflects on study, training, health and chess together.
5. **Honest gamification.** Habitica rewards ticking boxes; Forest rewards one behaviour. Nothing rewards the behaviours that the evidence says matter.
6. **Ownership.** Most tools are subscriptions holding your data. Stacking Sunsama, Motion, RemNote and Notion would cost roughly £60–100 a month.

---

## 5. The proposed system

### 5.1 The loop

```
   AIM ──► CAPTURE ──► PLAN ──► DO ──► LEARN ──► REFLECT ──► GROW
    ▲                                                          │
    └──────────────────────────────────────────────────────────┘
```

Each stage is a module surface, but all of them read and write the same underlying objects: **Aims, Items (tasks, events, habits), Sessions, Topics, Cards, Metrics and Entries.**

### 5.2 Stages

**AIM (direction).** A goal hierarchy with a fixed, small number of levels so it cannot sprawl:
- *Vision* (multi-year, per life area: academic, athletic, health, mind, interests)
- *Seasons* (a term, or roughly 12 weeks, with 3–5 objectives; borrowed from Sunsama's weekly objectives and the 12-week-year idea)
- *Projects and Pursuits* (finite projects, and open-ended skills such as chess or a language)
- *Items* (tasks, habits, sessions)

Every item should trace to an aim, or deliberately to "maintenance". This is what lets Nexus answer "am I spending time on what I said matters?"

**CAPTURE (one inbox).** Text, voice (Ramble-style: speak, get structured items, correct by voice), share-sheet and integrations (Calendar, school or university systems where reachable, email later). Nothing is filed at capture time; triage happens during planning.

**PLAN (the ritual).** A Sunsama-style morning plan and evening shutdown, made smarter:
- Pull from inbox, due items, FSRS due counts and today's habits.
- **Capacity check** that subtracts calendar events and adjusts for sleep and training load from Health data.
- Nexus **proposes** a schedule (Reclaim-style rules for habits and focus windows); Dan accepts, edits or rejects each block. No silent reshuffling (the Motion lesson).
- Weekly review: progress against Season objectives, what slipped, what to drop.

**DO (focus).** Focus sessions are first-class objects, not just timers:
- Start with an intention (one sec), optional strictness level (Opal), a visible growing artefact (Forest) that maps onto the RPG layer.
- End with a two-tap log: what was done, how focused it felt.
- Sessions attach to an item and a topic, so time spent automatically becomes study and skill data. This is the evolution of Euly's Sanctuary.

**LEARN (academy).** The evolution of Euly's Academy:
- *Courses* hold the timetable, assessments, weightings and grades, with "what do I need?" calculations (Power Planner).
- *Topics* per course with a **mastery level** derived from retrieval performance, not self-rating.
- *Cards* written inline in notes and linked to their topic and source (RemNote), scheduled by **FSRS** with one desired-retention dial and an **exam mode** that front-loads reviews before a date.
- *Revision planner* ranks topics by (weakness × exam weight × days remaining) and interleaves them into sessions. Euly's revision-ranking engine is the starting point (R1 should confirm it was sound).
- *Independent learning* uses the same structures for self-chosen pursuits (books, courses, chess openings), with Readwise-style highlights able to become cards.
- AI may draft cards and quizzes; Dan approves them.

**REFLECT (one journal across life).** Daily shutdown and weekly review produce short entries. Nexus summarises patterns ("your focus scores are 30% lower after nights under 6 hours"; "Physics revision has slipped three weeks running"). This is where Euly's Chronicle fits.

**GROW (progression).** XP and attributes are calculated from the other stages, never entered by hand. Proposed principles for R6 to test:
- Reward **process quality**: planning honestly (estimates close to actuals), completing retrieval sessions, keeping the shutdown habit, hitting Season objectives.
- Reward **outcomes** sparingly and fairly: grades, mastery gains, personal bests.
- Diminishing returns per day and per activity to stop farming; no XP for highlighting or for overtraining past recovery advice.
- Streaks that bend (a rest-day allowance) rather than break, so one bad day does not destroy motivation.

### 5.3 Nexus's role in this system

| Stage | Nexus does | Nexus must not |
|---|---|---|
| Capture | Parse speech and text into structured items | File things silently |
| Plan | Propose a day and week; explain each choice | Move commitments without consent |
| Learn | Draft cards and quizzes; tutor Socratically; explain weak topics | Do the work for Dan or give answers in tutor mode |
| Reflect | Spot patterns across modules; ask good questions | Moralise or nag |

### 5.4 Mapping to Euly

| Euly module | Role in this system |
|---|---|
| Mission Control / Cockpit | Today view and the Plan ritual |
| Sanctuary | Do (focus sessions) |
| Academy | Learn (courses, topics, cards, revision planner) |
| Forge / Athena | Pursuits and independent learning (R1 to confirm what each held) |
| Chronicle | Reflect |
| Odyssey | Grow |
| Athlete, Treasury | Other life areas that feed capacity and reflection |

---

## 6. Mistakes to avoid

1. **Blank-canvas customisation** (Notion). Ship strong defaults; let Dan customise afterwards.
2. **Opaque automation** (Motion). Always show why something was scheduled and let Dan override it.
3. **Manual-entry tax** (Euly lesson, Motion's lack of import). Automate data collection wherever an integration exists.
4. **Feature breadth without connection** (TickTick). A module only earns its place if it feeds the loop.
5. **Rewarding activity over learning** (most gamified apps). Tie XP to evidence-based behaviours.
6. **Unreviewed AI content.** Drafts, not decisions.

---

## 7. Questions for Dan

These are deliberately pointed. Answers should move into `OPEN_QUESTIONS.md` or `DECISIONS.md`.

1. **What is your academic context right now?** School (A-levels), university, or self-directed? This changes the Courses model (rotating timetables, UCAS predicted grades, university credit weightings).
2. **Do you want Entelechy to replace Anki, or sync with it?** Replacing gives one connected system; syncing keeps existing decks and the mature Anki ecosystem. (Feeds R3.)
3. **How much should the scheduler decide?** Options: (a) you place everything, Nexus warns; (b) Nexus proposes, you approve; (c) Nexus auto-schedules, you override. This review recommends (b).
4. **Which ritual will you actually do every day?** Sunsama users who stick with it do the morning plan. If a 5-minute morning plan is unrealistic, the whole Plan stage needs a lighter design.
5. **Should energy data (sleep, training) change your daily capacity automatically?** It is powerful, but only once Apple Health access is solved (R3/R4).
6. **Is phone and app blocking in scope?** Real blocking on iPhone needs a native app with Screen Time permissions, which constrains R4.
7. **Where did Euly fail you most: capture, planning, or review?** That stage should be designed and prototyped first.

---

## 8. Candidates for decisions (not yet decided)

- D-candidate: Entelechy's core is one connected loop (Aim → Capture → Plan → Do → Learn → Reflect → Grow) over shared objects.
- D-candidate: Scheduling is "Nexus proposes, Dan approves".
- D-candidate: Spaced repetition uses FSRS with a single desired-retention setting and an exam mode.
- D-candidate: XP rewards evidence-based process behaviours, with diminishing returns.
- D-candidate: AI-generated learning content is always a draft requiring approval.

---

## Sources

- Motion features, pricing and complaints: [Morgen, Motion review (2026)](https://www.morgen.so/blog-posts/motion-review) (written by a competitor)
- Akiflow vs Motion: [Morgen, Akiflow vs Motion](https://morgen.so/blog-posts/akiflow-vs-motion) (written by a competitor)
- Sunsama: [Asian Efficiency, Sunsama review (updated July 2026)](https://www.asianefficiency.com/schedule-management/sunsama-review/)
- Reclaim: [ZoomInfo, Reclaim.ai review 2026](https://pipeline.zoominfo.com/sales/reclaim-ai-review); [TechCrunch, Dropbox acquires Reclaim](https://techcrunch.com/2024/08/22/dropbox-acquires-index-ventures-backed-ai-scheduling-tool-reclaim-ai)
- Todoist Ramble: [TechCrunch, 21 January 2026](https://techcrunch.com/2026/01/21/todoists-app-now-lets-you-add-tasks-to-your-to-do-list-by-speaking-to-its-ai/)
- TickTick: [TickTick features](https://ticktick.com/features)
- Notion: [Notion release 3.2, January 2026](https://www.notion.com/en-gb/releases/2026-01-20)
- Obsidian: [Obsidian changelog v1.9.0 (Bases)](https://obsidian.md/changelog/2025-05-21-desktop-v1.9.0)
- Anki and FSRS: [iatroX, Anki FSRS settings 2026](https://iatrox.com/academy/study/anki-fsrs-settings-2026); [Anki deck options manual](https://docs.ankiweb.net/deck-options.html?highlight=fsrs)
- RemNote: [RemNote vs Anki](https://www.remnote.com/blog/remnote-vs-anki) (vendor's own blog)
- AI flashcard tools: [Best AI flashcard and study tools 2026](https://awesomeagents.ai/tools/best-ai-flashcard-study-tools-2026/)
- Student planners: [MyStudyLife, best study apps 2026](https://mystudylife.com/best-study-apps-for-students-2026/); [Power Planner, App Store](https://apps.apple.com/app/id1278178608)
- Focus apps: [IntelligentHQ, best focus apps 2026](https://www.intelligenthq.com/best-focus-apps-in-2026-block-distractions-and-protect-deep-work/)
- Learning science: [Donoghue & Hattie (2021), A meta-analysis of ten learning techniques, Frontiers in Education](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2021.581216/full)
