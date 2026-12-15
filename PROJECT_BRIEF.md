# Project brief

Status: **draft v0.1**, written from the founding goal, the Cortexus notes and Euly's repository. Sections marked *(to confirm)* depend on answers in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

## 1. Summary

Entelechy is a comprehensive, intelligent personal operating system that unifies productivity, life management, independent learning, academic tracking, athletic development, health analytics, personal interests and RPG-inspired progression in one application. It succeeds Euly.

**Tagline:** Entelechy — The art of becoming.

## 2. Primary user

Dan: a UK sixth-form student (subjects include Further Maths), footballer, chess player, pianist and self-directed learner, working on a Windows PC and an iPhone. *(to confirm: current year, subjects, exam dates, university plans)*

## 3. Goals

1. Give one place to plan, record and review every area of Dan's life.
2. Collect data automatically wherever a reliable source exists.
3. Turn data into insight: trends, correlations and recommendations, mostly through Nexus.
4. Make progress feel rewarding through honest RPG-style progression.
5. Be visually sophisticated and highly customisable.
6. Last for years and evolve with Dan.

## 4. Non-goals (for the first release)

- Multi-user accounts, sharing or social features *(to confirm)*.
- Building our own versions of services that already exist (calendar, chess server, health sensors).
- Feature parity with every Euly module on day one.

## 5. Candidate modules

Names are working titles. Euly's equivalents are given for reference; keeping, merging or dropping each is an open decision.

| Area | What it covers | Euly equivalent |
|---|---|---|
| Today / Command centre | Daily priorities, schedule, quick capture, Nexus briefing | Cockpit, Mission Control |
| Focus | Timers, sessions and the time ledger | Sanctuary |
| Academy | School subjects, topics, revision, exams, grades | Academy |
| Learning / Skills | Independent learning, skill trees, evidence of mastery (piano, chess, programming…) | Forge |
| Library | Books, papers, notes, highlights, reading lists | Athena |
| Athlete | Football training, tests, matches, gym | Athlete |
| Health | Sleep, activity, heart rate, nutrition, recovery (Apple Health) | none |
| Goals | Long-term goals broken into milestones and weekly choices | Mission Control |
| Journal | Intentions, reflections, decisions, gratitude | Chronicle |
| Finance | Budget, subscriptions, savings goals | Treasury |
| Progression | Levels, XP, attributes, achievements, quests | Odyssey |
| Nexus | Assistant across all modules | none |

## 6. Integrations (planned)

| Service | Data | Notes |
|---|---|---|
| Google Calendar | Events, schedule | Two-way sync is a decision to make |
| Apple Health | Sleep, steps, workouts, heart rate | iOS only; no web API, so it shapes the platform choice |
| Chess.com | Games, ratings, puzzles | Public API, read only |
| Others to evaluate | Google Sheets (Euly's revision data), Strava, Spotify, Lichess, GitHub, Duolingo, Anki, Notion, banking (Open Banking) | See [RESEARCH_PLAN.md](RESEARCH_PLAN.md) |

## 7. Nexus

The built-in assistant. Expected abilities: daily and weekly briefings, natural-language questions over Dan's data ("How did my sleep affect my chess this month?"), quick capture ("log 40 minutes of piano"), planning help and pattern spotting. Key open questions: which model, where it runs, what data it may see, and cost. *(to confirm that the name Nexus is kept after the rename)*

## 8. Progression system

RPG-inspired, built on Euly's hard-won lessons:

- XP measures effort and comes from settled, verifiable activity.
- Mastery needs evidence against a stated criterion.
- No streak multipliers, guilt mechanics or compulsory daily targets.
- Every number can be traced back to the records that produced it.

To design: attributes or stats, skill trees, quests, achievements, titles, visual avatar or character, and how health and athletic data contribute.

## 9. Design principles

- Calm, fast and legible first; spectacular second.
- A strong visual identity (Euly's "futuristic cockpit" style was the preferred default).
- Keyboard-first on desktop, thumb-friendly on phone.
- Every view answers a question Dan actually asks.
- Designs are produced in Figma before they are built.

## 10. Constraints

- Privacy: health, journal and finance data are sensitive. Dan owns the data and can export all of it.
- Platforms: Windows PC and iPhone at minimum *(to confirm)*.
- Budget: *(to confirm: hosting, AI API costs, Apple Developer account)*.
- Time: built alongside school; the plan must survive exam periods.

## 11. Success measures

See [VISION.md](VISION.md#how-we-will-know-it-is-working).
