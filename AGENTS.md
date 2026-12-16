# AGENTS.md

Shared instructions for every AI assistant working on Entelechy (Claude, ChatGPT and any other). Assistant-specific files such as [CLAUDE.md](CLAUDE.md) add to these rules and never override them.

## The project

- Entelechy is Dan's personal operating system and the successor to Euly. Read [README.md](README.md), [VISION.md](VISION.md) and [PROJECT_BRIEF.md](PROJECT_BRIEF.md) before starting work.
- The built-in assistant is **Nexus**.
- The tech stack is approved ([D-048](DECISIONS.md#d-048-the-tech-stack)): TypeScript, React + Vite, IndexedDB (Dexie), our own sync, and one Cloudflare Worker with D1. Do not add a framework, database or paid service outside it without a new decision. Research continues alongside building; feature screens wait for the 1.0 data model and screen designs.

## Source of truth

- This repository is the single source of truth. A decision only counts once it is in [DECISIONS.md](DECISIONS.md).
- Before proposing something, check DECISIONS.md so you do not reopen a settled question without new evidence.
- Unresolved questions go in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md). Research tasks go in [RESEARCH_PLAN.md](RESEARCH_PLAN.md). Phase progress goes in [ROADMAP.md](ROADMAP.md).
- Keep documents current. If your work changes a fact in one of them, update it in the same pull request.

## How decisions are made

1. Research the question and cite sources (links, versions, dates).
2. Present at least two options with trade-offs and a recommendation.
3. Challenge the recommendation: what would make it wrong?
4. Dan decides. Record the decision in DECISIONS.md with the date, options considered and reasoning.

Never commit Dan to a decision on Dan's behalf.

## Working rules

- One topic per branch and per pull request. Dan reviews and merges every pull request.
- Write in British English, in plain, direct prose.
- Prefer evidence over opinion. Say when something is a guess.
- Never commit personal data, exports, API keys, tokens or secrets.
- Euly is a reference for ideas and lessons. Do not copy its code without a decision to do so.

## Roles

| Assistant | Main responsibilities |
|---|---|
| Claude | Technical research, architecture, feasibility studies, integrations, security and privacy; later, implementation. See [CLAUDE.md](CLAUDE.md). |
| ChatGPT | Product research, UX and visual design specifications, reviews of progression, modules and copy. |
| Both | Challenge each other's work. A review that finds nothing should say what was checked. |

These roles are a starting point; Dan can reassign work at any time. *(to confirm in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md))*
