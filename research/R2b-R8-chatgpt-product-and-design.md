# Entelechy — R2 / R8 product and design research

*The Art of Becoming*  
Author: ChatGPT, product and design research lead  
Date: 15 December 2026  
Status: Research findings and proposals; awaiting Dan's approval. No production implementation or architecture decision is authorised by this document.

## 0. Scope and handoff

Based on the connected private repository's `RESEARCH_PLAN.md`, `PROJECT_BRIEF.md`, `DECISIONS.md` (through D-036), `VISION.md` and `research/R2a-productivity-and-academic-apps.md`. The three primary documents were retrieved from GitHub; public product documentation was checked for this handoff. The report consolidates the preceding R2/R8 response and adds an Emergent assessment. It is not a decision record.

D-032 defines 1.0 as revision and past-paper tracking, Cockpit, Chronos, the focus timer, basic XP, storage, sync and backups. 1.1 adds titles, quests and Nexus's AI features, including topic mapping. D-034 makes Windows PC the primary design canvas and iPhone the library companion. D-036 assigns R2, R6 and R8 to ChatGPT (R8 with Dan), R9 to Claude with Dan for timing tests. R2 is limited to the immediate workflows; the small XP comparison below is input to R6a, not an expansion into general RPG research.

**Core recommendation:** make the Academy → Chronos → Sanctuary → Academy → progression → Cockpit loop useful without AI or elaborate gamification. Every action should be faster than its current alternative.

## 1. R2 — Academy: past-paper and revision tracking

| Product | Documented pattern worth borrowing | What not to copy |
|---|---|---|
| [Save My Exams](https://www.savemyexams.com/learning-hub/sme-articles/how-to-use-strengths-and-weaknesses-tool/) | Topic-based performance feedback derived from exam-question practice; directs learners to areas requiring attention. | A full revision-content platform or opaque mastery labels. |
| [My Exams](https://questions.myexams.net/) | Individual past-paper questions, mark schemes, achieved-mark entry and last-revised dates. | Forcing Dan to work through every question inside the app merely to record an already completed paper. |
| [Topic Tracker](https://github.com/kdlegum/topic-classifier) | Open-source example of classifying GCSE/A-level papers against specifications and analysing topic results. | Unreviewed automatic attribution or assuming coverage and accuracy are adequate for Dan's boards. R9 must verify feasibility. |

Additional close comparator: [PastpaperTracker](https://www.pastpapertracker.com/) markets fast paper-mark entry and paper-level analytics. It is useful as a baseline for friction, but its public overview does not establish equivalent question-part analysis.

### Recommendation

Separate paper templates from attempts. In 1.0 create the reusable template once, using specification-derived topic lists; on subsequent attempts enter marks without reclassifying the questions. Start with AQA Maths and follow D-022's approved subject order. Keep Anki separate.

1. Select subject, series and paper; create a template only if missing.
2. Enter question parts, maximum marks and one or at most two specification topics.
3. Select attempt conditions (timed, untimed or with help); default the editable date to today.
4. Enter marks in a keyboard-friendly grid: Enter/Tab moves to the next part. Support mobile numeric input, optional mistake types and saving an unfinished draft as a proposed interaction.
5. Distinguish skipped parts from attempted zeroes; preview the attempted total and save. A fixed logging XP award requires a whole paper, per D-033.
6. Recalculate weak-topic evidence and expose the underlying attempts.

Illustrative entry grid (not actual examination data):

| Part | Topic | Available | Scored | Lost |
|---|---|---:|---:|---:|
| 1(a) | Differentiation | 4 | 3 | 1 |
| 1(b) | Stationary points | 5 | 5 | 0 |
| 2(a) | Integration | 6 | 2 | 4 |
| 2(b) | Trigonometry | 4 | 0 | 4 |
| 3 | Vectors | 7 | Not attempted | — |
| **Attempted total** | | **19** | **10** | **9** |

Illustrative weakness view:

| Topic | Marks lost / attempted available | Accuracy | Evidence |
|---|---:|---:|---|
| Integration | 22/40 | 45% | Weak |
| Trigonometry | 15/30 | 50% | Weak |
| Differentiation | 4/40 | 90% | Strong |
| Numerical methods | — | — | Insufficient evidence |

These labels are illustrative, not approved thresholds. Selecting a topic should show which question parts, dates and attempt conditions contributed to the assessment. Do not equate a score percentage with mastery. Split both available and lost marks for dual-topic parts, label the result estimated, and weight repeat attempts less; ensure numerous repeats cannot outweigh fresh evidence. Do not label untested topics strong. R9 owns the actual deterministic ranking and evidence rules.

**Usability tests:** mapped-paper mark entry under 2 minutes; new paper setup within 10 minutes, tested on a real AQA paper; locate weakest topics under 15 seconds. Measure the complete workflow, not merely mark entry after the mapping exists. Test input errors, skipped parts, repeats and corrections. These are targets, not measured results.

**Decisions:** D-013, D-014, D-019, D-022, D-025, D-028, D-032, D-033. AI drafting is 1.1 only.

## 2. R2 — Chronos: rapid Google Calendar event creation

| Product | Documented pattern worth borrowing | What not to copy |
|---|---|---|
| [Sunsama](https://help.sunsama.com/docs/getting-started/basics/timeboxing-the-basics/) | Drag a task to a time grid and create an event on a connected calendar. | Compulsory planning rituals or a second task system. Its mobile apps do not support dragging tasks onto the calendar, so mobile must have another route. |
| [Akiflow](https://product.akiflow.com/help/articles/3677363-time-blocking-101) | Keyboard Command Bar, typed scheduling and drag-based time blocking. | The universal inbox and task-management complexity. In Akiflow, internal planning and locking to an external calendar are distinct; Entelechy should make external write status explicit. |
| [Fantastical](https://flexibits.com/fantastical/help/adding-events-and-tasks) | Natural-language entry with an editable event preview. | Rebuilding a general-purpose calendar or relying on an AI parser. |

Baseline: [Google Calendar itself](https://support.google.com/calendar/answer/72143?hl=en-uk) creates an event by clicking a time, entering its title and saving. Chronos must demonstrably beat this for recurring activities.

### Recommendation

PC layout: left activity list (name, default duration, category; includes weak-topic revision suggestions), centre date/time placement surface showing enough Google Calendar availability to avoid collisions. Google Calendar stays the authoritative calendar and the place for full schedule management. No independent calendar or task database masquerading as a second schedule.

**Drag flow:** drag a reusable Further Maths block to 17:00, adjust duration if necessary and place it; a successful Google write is clearly acknowledged.

**Typed flow:** choose the activity and type `Tomorrow 17:00 90m`; preview the resolved date, start and end before pressing Enter. A narrow deterministic parser and ordinary date/time fields are sufficient; broad natural-language support is not required. On iPhone, prioritise tapping an activity and picking or typing the time; explore touch dragging without making it the sole route.

Handle overlap warnings without automatically rearranging other events. Show connection errors and pending/failed writes honestly. Any retry must avoid duplicate events. Optional undo is a design proposal and must be backed by a confirmed external deletion, not a misleading local visual change. Nexus suggestions require Dan's confirmation. Scheduling is not evidence of completing an activity and never awards XP by itself.

**Test:** create a standard block in under 15 seconds; compare with the same task in Google Calendar. Include repeated creation, failure, keyboard-only and mobile routes. R3/R4 must prove durable Google authentication and reliable writes.

**Decisions:** D-015, D-018, D-030, D-034. This does not alter Nexus's calendar privacy allowlist.

## 3. R2 — Sanctuary: focus timer

| Product | Documented pattern worth borrowing | What not to copy |
|---|---|---|
| [YPT](https://apps.apple.com/gb/app/ypt-study-timer-tracker/id1441909643) | Subject-based study tracking, daily time totals and study statistics. | Social competition and ranking people by study hours. |
| [Focus To-Do](https://apps.apple.com/gb/app/focus-to-do-focus-timer-tasks/id966057213) | Pause/resume, visible timer and configurable work/break intervals. | Requiring a task manager or rigid Pomodoro routine to start focusing. |
| [Toggl Track](https://support.toggl.com/en-us/article/creating-a-time-entry-wg8nug/) | Fast start, reusable entry details, editable session history. | Billing and business reporting; its standard Track workflow [does not have a pause button](https://support.toggl.com/en-us/article/does-toggl-have-a-pause-feature-14v5mtu/). |

### Recommendation

Start → Pause/Resume → Finish. Select a subject/activity (optionally a topic), start within 5 seconds, and keep the active session accessible across navigation. On PC: subject totals, large timer, controls and compact history. On iPhone: subject selector, timer and large controls, with history secondary.

Display unpaused focus time prominently. Example: 1h45 elapsed − 15m paused = 90 minutes of focus = 90 XP from the timer. Settle XP when the session is finished and valid; do not pay for pauses. Show provisional XP distinctly if displayed live. Allow retrospective trimming and reverse erroneous XP via ledger entries. Sessions over three hours need confirmation or trimming; this is not a daily cap. No automatic break detection.

R4 must test the locked iPhone, backgrounding, reopening, offline operation and synchronisation; competitor documentation is not evidence that our chosen platform can do these things. Connected devices should have only one active timer; disconnected overlaps need reconciliation and no minute may earn XP twice. R6a owns precise ledger semantics.

**Decisions:** D-012, D-023, D-029, D-031, D-034.

## 4. R6a input — Simple XP and levels

| Product | Documented pattern worth borrowing | What not to copy |
|---|---|---|
| [LifeUp: Gamify Tasks & Habits](https://play.google.com/store/apps/details?id=net.sarasarasa.lifeup) | Real-life actions earn experience and advance levels. | Shops, coins, inventory and configuring an economy before doing useful work. |
| [Duolingo](https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/) | Concise XP feedback for an action, legible progress indicators. | Competitive leaderboards, multipliers and incentives to maximise points rather than learning. |
| [Khan Academy](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery) | Academic proficiency based on demonstrated performance. | Conflating proficiency levels with Entelechy's accumulated effort-based character level. |

### Recommendation

1.0: overall level, lifetime XP, progress to next level, today's net XP and an inspectable XP history. Brief, non-interruptive feedback after legitimate work. No reward for simply opening the app. Keep the progression display separate from Academy's evidence.

Example ledger: +60 Maths focus, +30 Piano, +45 Computer Science, −15 correction = net 120 XP. This is an illustration of approved 1 XP/min and reversing entries, not a final level curve. Fixed complete-paper awards and plan-kept bonuses are approved sources with amounts left to R6a. Old papers qualify under D-019/D-023; do not revive the cap. Ticks and scores earn no XP; score-based titles and quests arrive in 1.1. R6a must cover duplicate imports, reversals, overlap, deliberate stacking and realistic year-long progression. R6b handles titles, quests and potential extra attributes; no inventory or combat.

**Decisions:** D-011, D-018, D-019, D-023, D-026, D-029, D-032, D-033.

## 5. R8 — Visual identity directions

Three alternative identities, not three separately implemented themes. Start from Euly's preferred Cockpit (D-016), retain the approved panels and improve their hierarchy. PC-first, mobile adapted to library workflows. A single direction should later yield both light and dark themes. References are design cues, not templates to copy.

| Role | A — Aether | B — Obsidian | C — Eudaimonia |
|---|---|---|---|
| Background | `#0B1018` | `#101113` | `#141210` |
| Panel | `#131C29` | `#191B20` | `#201D19` |
| Elevated | `#1A2636` | `#22252B` | `#2B2620` |
| Subtle border | `#223044` | `#292D35` | `#37312A` |
| Primary text | `#EDF3FA` | `#F0F1F4` | `#F3EDE3` |
| Secondary text | `#A5B3C4` | `#A7AAB5` | `#BDB2A4` |
| Primary accent | `#66D9EF` | `#A9A1FF` | `#E5BA75` |
| Secondary accent | `#A5A6F6` | `#78C8BE` | `#8FB7A5` |
| Progression gold / extra accent | `#E5BA75` | `#E5BA75` | `#ADA4E6` (additional accent; gold is primary) |
| Heading | Space Grotesk | Inter | Cormorant Garamond |
| Interface | Inter | Inter | Inter |
| Numbers/timer | IBM Plex Mono | IBM Plex Mono | IBM Plex Mono |

### A — Aether: scientific, futuristic, precise

Blue-black instrument-like surfaces, restrained cyan, thin lines, crisp numerical typography. Occasional orbital/neural motifs in branding or empty states, not behind content. [Linear's visual refresh](https://linear.app/now/behind-the-latest-design-refresh) is a useful reference for reducing interface competition; [Raycast's keyboard workflows](https://manual.raycast.com/keyboard-shortcuts) inform efficiency.

Cockpit: compact header with date/clock, three compact status metrics (focus today, level/XP, exam countdown); large schedule left, active timer and Academy priorities right; learning-day timeline spans the grid; weekly summary and chess/piano practice sit beneath; short Core briefing and Transmission occupy restrained supporting space. Avoid constant glows and faux spaceship controls. Closest to Euly; greatest risk is HUD clutter.

### B — Obsidian: minimal, premium, focused

Neutral graphite, muted violet and teal accents, hierarchy through whitespace rather than boxing every metric. Inter throughout most of the UI, monospace only where useful. References: Linear and Raycast. This concept is a name for a proposed design, not an integration with the Obsidian note-taking app.

Cockpit: generous header, one line of headline metrics, open two-column schedule/Academy workspace, quiet active timer and practice section, full-width daily timeline, weekly summary, compact briefing and quote. Keep navigation visually subdued. Risk: generic dark productivity appearance with insufficient identity.

### C — Eudaimonia: philosophical, aspirational, elegant

Warm charcoal, antique gold and sage; editorial accents and a subtle personal-chronicle feeling rather than a computer diagnostic console. Cormorant Garamond only for major headings or quotes; tables and controls remain sans-serif. Apple Fitness is a conceptual reference for communicating progress, not for adding health tracking in 1.0.

Cockpit: elegant date and tagline, gold progression/focus strip, two-column schedule and academic-development area, active timer and practice suggestions, daily timeline and weekly progress, Core briefing and Transmission as quiet concluding sections. Risk: too ceremonial for fast examination workflows.

### Recommended direction

**Aether with Obsidian's restraint.** Approximately 70% professional productivity software, 20% scientific/futuristic identity, 10% RPG-inspired accents — a creative guide, not a measurable requirement. Use philosophical language and warmer highlights selectively for brand/Transmission and future achievements. Dan must approve the direction before the final design system is established.

### Shared layout and accessibility proposals

| Property | Starting value |
|---|---|
| Desktop comparison canvas | 1440 × 900 CSS px |
| Compact desktop test | 1280 × 720 |
| Mobile test canvas | 390 × 844 |
| Desktop sidebar | Approx. 216 px |
| Spacing | 4 / 8 / 12 / 16 / 24 / 32 / 48 px |
| Panel padding | 16–24 px |
| Corner radius | 8–12 px |
| Body text | 14–16 px |
| Headings | 28–36 px for display |
| Timer | 56–72 px on wide desktop |
| Mobile touch targets | Aim for at least 44 × 44 CSS px |
| Interaction motion | 120–200 ms; respect reduced motion |
| Accessibility | WCAG 2.2 AA, keyboard navigation, visible focus, text labels and non-colour status cues |

Calculated contrast ratios for primary text, secondary text and primary accent against each main panel (WCAG relative luminance):

| Direction | Primary | Secondary | Accent |
|---|---:|---:|---:|
| Aether | 15.34:1 | 8.03:1 | 10.39:1 |
| Obsidian | 15.25:1 | 7.43:1 | 7.57:1 |
| Eudaimonia | 14.41:1 | 8.05:1 | 9.28:1 |

These pairs exceed 4.5:1. This does not establish compliance for buttons, chart colours, input borders, focus indicators, disabled states or light mode. Reference: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and [contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum).

### Cockpit content contract (all directions)

Primary: today's schedule, active session, weakest topics. Secondary: clock, focus today, level/XP and exam countdown. Supporting: learning day timeline and this-week statistics. Ambient: Transmission from Dan's own quote list, chess/piano suggestions from simple lists, and a short deterministic Nexus Core briefing that adds information rather than repeating the screen. No quick capture or today's top three. On mobile, prioritise today's schedule, timer and a route into Academy. Do not introduce health, journal content, AI chat or full Forge in 1.0.

## 6. Optional tooling assessment — Emergent

Emergent (emergent.sh) is an agentic web/mobile app builder that can generate and deploy working software from prompts. Its [FAQ](https://help.emergent.sh/faqs) documents prototyping, GitHub import and different builder modes. The [pricing page](https://emergent.sh/pricing) currently lists a free tier with 10 monthly credits and Standard at US$20/month on the annual option, listing private hosting and GitHub integration at Standard. Verify the account's actual credit allowance, visibility and export terms before using it. No subscription or repository permission has been authorised.

### Appropriate use in Entelechy

Treat Emergent as an optional rapid interaction-prototyping tool, not another principal engineer. Figma remains the primary design and approval environment under the project brief. Claude remains responsible for technical architecture and production code. The value of Emergent is testing how a workflow feels before investing engineering time, especially:

- Cockpit: compare the three visual directions with the same fictional data, then test compact desktop layout.
- Academy: prototype spreadsheet-like mark entry, skip vs zero, and mapping a new paper; time these tasks using fictional paper templates, then repeat the approved workflow test with real data locally under R9.
- Chronos: drag a fictional activity onto a mock grid or type a time; preview, simulated success and failure. No real Google authorisation or API write.
- Sanctuary: start, pause, resume, finish, correction and long-session confirmation using simulated local records. A browser mock does not prove locked-iPhone or cross-device timing feasibility.

### Guardrails and conflicts

D-003 forbids production code or stack selection before approval. D-024 permits throwaway feasibility prototypes (explicitly assigned to Claude); Dan should confirm whether using an external prototyping platform under the same rule is acceptable. Keep generated code disposable; do not merge it into Entelechy or treat its chosen stack as approved. If Claude uses the tool, define a single test question and record the results. Do not send real personal data, journal entries, examination records, Google credentials, API keys or private repository contents. Use synthetic fixtures and a standalone scratch project; do not assume free projects are private. D-035 makes repository privacy explicit. No deployment or permission expansion is required for a design trial.

The free tier may be sufficient for a small experiment but the paid tier is far above the application's £5/month recurring budget (D-010). Development-tool expenditure would be a separate decision if Dan wishes to fund it. Do not rely on Emergent for hosting, authentication, storage, Nexus, source control or the final production implementation. If free credits or privacy are unsuitable, use Figma interactive prototypes instead.

**Suggested trial:** one mocked Academy mark-entry flow, compare it with a simple Figma prototype using the same task and measure completion time/errors. Continue using Emergent only if it provides a clear advantage over the existing ChatGPT → Figma → Claude handoff. No need to introduce a fourth tool merely because it is available.

## 7. Decision conflicts and exclusions

| Imported idea | Governing decision / action |
|---|---|
| FSRS, new flashcards | D-013; keep Anki separate |
| Full calendar replacement | D-015; Google remains authoritative |
| Universal quick capture | D-016; dropped |
| Today's top three | D-022; dropped |
| Automatic paper mapping in 1.0 | D-032; manual first, AI in 1.1 |
| Daily caps and outcome XP | D-023 and D-026; no cap, effort XP, results titles |
| Inventory, combat and extra RPG mechanics | D-011/D-032; no inventory/combat; extra element is not approved |
| Titles and quests in 1.0 | D-032; defer to 1.1 |
| Automatic distraction detection | D-031; manual pause and trimming |
| Health-based planning | D-008; defer |
| AI-dependent core | D-010/D-021/D-026; core independent; AI cap £2 within £5 total |
| AI access to journal | D-017; prohibited |
| Public repository or private data in an external prototype | D-035 and repository privacy rules; do not share |
| Emergent-generated production code or paid hosting | D-003/D-010/D-024; no adoption without explicit approval |

Earlier R2a proposals involving a universal inbox, FSRS, health-informed planning, daily XP limits and broad automation are not current requirements. Do not revive them. R2's targeted comparison is now documented, but the old wider list of research candidates remains deferred.

## 8. Next steps and limitations

- Dan: choose a visual direction after comparing equivalent Cockpit concepts; approve any Emergent trial separately. The proposed choice is Aether with Obsidian's restraint.
- ChatGPT: R8 mood boards, Figma style exploration, light/dark tokens, responsive Cockpit exploration; R6a worked XP examples. No full final screens yet.
- Claude: R9 mapping and ranking, R3 Google authentication, R4/R7 timer feasibility, storage/sync/privacy/backups. Challenge these product proposals, particularly timer settlement, input speed and Chronos failure handling.
- Dan + Claude: test one real AQA paper setup and mapped-paper logging against the targets; record evidence rather than relying on estimates.

R2 targeted desk research and R6a comparator input delivered. R8 written directions delivered; mood boards, interactive Figma exploration and visual approval remain outstanding. No competitor was independently benchmarked hands-on. Product descriptions are based on linked public documentation; critiques and recommendations are our inferences, not verified usability findings. No original Euly screenshot was inspected for this assignment, no Figma or Emergent prototype was created, no stack was selected, and no GitHub files were changed. This is a proposed research handoff for Claude to review and place in `research/` if approved; it does not supersede DECISIONS.md.
