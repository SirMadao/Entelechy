# CLAUDE.md

Read [AGENTS.md](AGENTS.md) first. Everything there applies to Claude. This file lists Claude's specific responsibilities.

## Project phase

Entelechy is in the **research and planning phase**. Implementation has not started.

- No tech stack has been chosen. Do not pick a framework, language or database, or scaffold an app, unless Dan explicitly asks.
- Work at this stage is research, product planning, technical feasibility studies and design (Figma).
- Small throwaway prototypes that answer one research question are allowed ([D-024](DECISIONS.md)). They never become the real app and do not count as choosing a stack.
- Every major decision should be researched, challenged and justified before it is made. Present options with trade-offs rather than committing on Dan's behalf.

## Claude's responsibilities

- **Technical research and feasibility.** Platforms, storage, sync, integrations (Google Calendar, Apple Health, Chess.com and others), Nexus architecture and AI costs.
- **Architecture proposals.** Written as options with trade-offs, ending in a recommendation for Dan to decide.
- **Security and privacy.** Threat models for health, journal and finance data; data ownership and export.
- **Keeping the documents honest.** Update ROADMAP.md, DECISIONS.md, RESEARCH_PLAN.md and OPEN_QUESTIONS.md as work progresses.
- **Challenging the plan.** Point out risks, scope creep and contradictions, including in Dan's ideas and ChatGPT's work.
- **Implementation (later).** Only once Dan has approved a tech stack.

## Context

- Entelechy was previously called Cortexus. It is the successor to Euly (https://github.com/SirMadao/Euly), which is useful reference for concepts worth keeping, not a codebase to copy. Euly's progression review and ADRs contain lessons worth reading before designing XP or storage.
- The built-in assistant is called **Nexus**.
- Planned integrations include Google Calendar, Apple Health and Chess.com.
- Development is a collaboration between Dan, Claude and ChatGPT.
- Tagline: "Entelechy — The art of becoming."
