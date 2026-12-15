# Decisions

Approved decisions and their reasoning. Only Dan approves a decision. Newest first. To reverse one, add a new entry that supersedes it rather than editing the old one.

Template:

```
## D-000: Title
Date: YYYY-MM-DD · Status: approved | superseded by D-xxx
Decision: what was decided.
Options considered: A, B, C.
Reasoning: why.
Consequences: what this commits us to.
```

---

## D-011: Progression is XP, titles and quests, with no inventory or combat
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Entelechy has RPG-style progression built on XP, titles and quests, possibly with one more element. There is no inventory system and no combat or enemies.
Options considered: subtle progress bars only; a full RPG character sheet; XP, titles and quests without inventory or combat.
Reasoning: Dan wants "a full RPG system but only like XP and titles and quests and maybe something else", without an inventory or fighting enemies. Dan liked Ascension (attribute ranks) in Euly.
Consequences: R6 designs XP, titles and quests first and considers Ascension-style attributes as the possible extra ([Q35](OPEN_QUESTIONS.md)). Where XP comes from in the first release is still open ([Q32](OPEN_QUESTIONS.md)).

## D-010: Running costs: £0 a month, up to £5 if justified
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: The target for AI and hosting is £0 a month. Up to £5 a month is acceptable if the cost is reasonable.
Options considered: £0, £5 or £20 a month.
Reasoning: Dan's answer.
Consequences: Paid hosting tiers and expensive AI models are out. Nexus must work at £0 and use paid AI only within a cap (see [R5](research/R5-nexus.md)). Yearly costs such as Apple's Developer Program (about £79 a year, more than £5 a month on its own) need a separate yes ([Q36](OPEN_QUESTIONS.md)).

## D-009: The assistant keeps the name Nexus
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: The built-in assistant is still called Nexus after the rename to Entelechy.
Consequences: Claude proposes what Nexus does and never sees in [research/R5-nexus.md](research/R5-nexus.md).

## D-008: Health data waits until after the first release
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Apple Health and other health data are not part of the first release.
Options considered: include Apple Health from the start (which needs a native iPhone app); defer it.
Reasoning: Dan: "health can wait." Reading Apple Health needs a native iPhone app, which adds cost and work before the core is proven.
Consequences: The platform choice (R4) does not have to support HealthKit for the first release. Sleep and health features (Euly's Rhythm) move to a later phase, and so does the question of health XP ([Q19](OPEN_QUESTIONS.md)).

## D-007: iPhone and Windows PC are the primary devices
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Entelechy must work well on an iPhone and a Windows PC. Other devices are not required.
Consequences: R4 compares platform options against these two devices.

## D-006: The first release does three things well
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: The first release focuses on:
1. **Revision tracking**: topics, reviews, difficulty, exams, and what to revise next.
2. **Cockpit**: a dashboard that shows the day's information at a glance.
3. **Chronos**: shows the Google Calendar schedule and makes it easier to add things to it.
Options considered: a broad first release covering many Euly modules; a narrow core.
Reasoning: Dan's answer to "if the first version could do only three things brilliantly". A narrow core avoids repeating Euly's sprawl.
Consequences: Google Calendar needs read and write access in the first release. Other modules wait until the core works; whether the focus timer (Sanctuary) and Mission Control join the first release is open ([Q32](OPEN_QUESTIONS.md), [Q34](OPEN_QUESTIONS.md)).

## D-005: Entelechy is built for Dan
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Entelechy is designed for one person, Dan. Accounts for other people, sharing and social features are out of scope.
Options considered: personal only; personal now and shareable later; a product for others.
Reasoning: Dan: "It's for me mainly." Designing for one user keeps the architecture, privacy and cost simple.
Consequences: No multi-user features. "Mainly" leaves a door open: offering Entelechy to anyone else later would need a new decision and extra privacy and security work (R7).

## D-004: The repository is the single source of truth
Date: 2026-12-15 · Status: approved
Decision: All plans, decisions, research and open questions live in this repository's documents. Chat agreements count only once written here.
Reasoning: Three collaborators (Dan, Claude, ChatGPT) work in separate conversations. A shared written record stops drift and repeated debates.
Consequences: Every assistant reads and updates these documents as part of its work.

## D-003: Research and planning before implementation
Date: 2026-12-14 · Status: approved
Decision: No tech stack is chosen and no application code is written until research and product definition are complete and Dan explicitly approves a stack.
Reasoning: Euly grew quickly and accumulated complexity. Entelechy should be designed deliberately.
Consequences: Phases 1 to 3 of the [roadmap](ROADMAP.md) are research, product and design work.

## D-002: Entelechy succeeds Euly as a fresh start
Date: 2026-12-14 · Status: approved
Decision: Entelechy is a new application. Euly is a reference for concepts and lessons, not a codebase to copy.
Reasoning: Entelechy aims to fundamentally improve usability, functionality, intelligence, design and gamification, which a rewrite allows more freely.
Consequences: Any reuse of Euly code needs its own decision.

## D-001: Name the project Entelechy
Date: 2026-12-15 · Status: approved
Decision: The project is called **Entelechy**, with the tagline "Entelechy — The art of becoming." It replaces the earlier working name Cortexus ("Architect your evolution").
Reasoning: Entelechy (Aristotle's *entelécheia*) means the full realisation of potential, which is the purpose of the app.
Consequences: The repository is renamed from Cortexus to Entelechy.
