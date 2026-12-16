# Entelechy

**Entelechy — The art of becoming.**

Entelechy is a personal operating system designed to turn Dan's potential into reality. It brings productivity, life management, independent learning, academic tracking, athletic development, health analytics, personal interests and RPG-inspired progression into one connected application.

It is the successor to [Euly](https://github.com/SirMadao/Euly). Euly is a reference for concepts worth keeping, not a codebase to copy.

*Entelechy* (Aristotle's *entelécheia*) is the condition of a thing whose potential has become fully real. The app exists to help that happen, one recorded day at a time.

## Status

**From research into building.** The tech stack is approved ([D-048](DECISIONS.md)); the 1.0 foundation (rules, storage, sync, timer, export) is built first, while the remaining research and screen designs finish. See [ROADMAP.md](ROADMAP.md).

The first release is built in two steps ([D-032](DECISIONS.md)). **1.0:** revision and past paper tracking, Cockpit (today at a glance), Chronos (a quick way to add things to Google Calendar), a focus timer, basic XP, and storage, sync and backups. **1.1:** titles, quests and Nexus's AI features. See [DECISIONS.md](DECISIONS.md).

## Development

The stack is set out in [D-048](DECISIONS.md) and [research/R4b-tech-stack.md](research/R4b-tech-stack.md).

| Folder | What lives there |
|---|---|
| `shared/` | The rules (timer, days, IDs; later ranking and XP), plain TypeScript with tests in `shared/test/` |
| `app/` | The installable web app (React + Vite) |
| `worker/` | The Cloudflare Worker: serves the app and, under `/api/`, sync and the Google connection |
| `prototypes/` | Throwaway research tests, never part of the app ([D-024](DECISIONS.md)) |

Needs Node 22. `npm ci`, then:

- `npm run dev`: the app on a local address
- `npm test`: the rules' tests
- `npm run check`: type checks, tests and a production build (what CI runs on every PR)
- `npm run preview`: the built app served by the Worker locally
- `npm run e2e`: whole flows in a browser against the Worker and a local database (after `npm run build`)

Merges to `main` deploy to Cloudflare once the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets exist.

## Documents

| File | Purpose |
|---|---|
| [VISION.md](VISION.md) | What Entelechy is and why it exists |
| [PROJECT_BRIEF.md](PROJECT_BRIEF.md) | The comprehensive project brief |
| [AGENTS.md](AGENTS.md) | Shared instructions for every AI assistant on the project |
| [CLAUDE.md](CLAUDE.md) | Claude's specific responsibilities |
| [ROADMAP.md](ROADMAP.md) | Development phases and progress |
| [DECISIONS.md](DECISIONS.md) | Approved decisions and their reasoning |
| [RESEARCH_PLAN.md](RESEARCH_PLAN.md) | Research assignments and objectives |
| [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) | Unresolved questions and problems |
| [research/](research/) | Research write-ups, one per assignment |
| [prototypes/](prototypes/) | Throwaway research prototypes, each answering one question ([D-024](DECISIONS.md)); never part of the app |
| [reviews/](reviews/) | Independent reviews of the plan (for example by ChatGPT) and Claude's triage of each |

This repository is the single source of truth. If something was agreed in a chat but is not written here, it has not been agreed.

## Team

- **Dan**: owner, product lead and final decision-maker. Dan merges every pull request.
- **Claude**: technical research, architecture, feasibility and (later) implementation.
- **ChatGPT**: product and design research, reviews and design specifications.

See [AGENTS.md](AGENTS.md) for how the three work together.
