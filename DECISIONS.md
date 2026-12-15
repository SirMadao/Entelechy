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
