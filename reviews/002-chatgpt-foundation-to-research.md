# Review 002: ChatGPT on the whole foundation

Reviewer: ChatGPT, 15 December 2026, read from the repository directly and pasted into the project chat by Dan · Triage: Claude, the same day

**Verdict:** approved to begin technical research; not yet approved for a tech stack or production code. Score 8.3/10, up from 6.1. Of review 001's 27 concerns, ChatGPT counts 15 resolved, 11 partly resolved and 1 open (Q35, character attributes). Its main worry has moved from too much ambition to "convincing analytics and progression built on unreliable data".

ChatGPT accepted Claude's pushback on review 001, with two partial points: old papers need editable dates (agreed, now in [PROJECT_BRIEF.md §6](../PROJECT_BRIEF.md#6-first-release)), and a full progression system with corrections and sync is not cheap even if basic XP is (agreed, hence Q60).

## Fixed in this pull request

| Finding | Change |
|---|---|
| **R5 contradicts itself (critical):** "Nexus Core can read everything Dan can" | Replaced with three allowlisted levels: the app, Nexus Core, and what may go to an AI provider ([R5](../research/R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device)). Calendar titles no longer go to the provider by default (Q58). |
| **The £2 cap is a requirement, not proven** | R5 now lists what research must prove: counting across both devices, no overshoot, failed requests, where the key lives, and real-paper costs. |
| **Documentation drift** | Brief §3 goals, §8 Sheets import, §9 Nexus status; Q17; R3 and R5 status; R6 XP sources; roadmap MVP now includes progression. |
| **Cockpit clutter** | Brief §6: quote and practice lists stay simple lists; the Nexus briefing says only what Cockpit does not already show; design must check for clutter. |
| **XP stacking and corrections** | R6 requirements: stacking is deliberate and sized so timer XP dominates; the XP ledger is never edited, corrections add reversing entries; one timer at a time across devices; worked examples required. |
| **Research order and narrower R3** | Seven-step research order added to [RESEARCH_PLAN.md](../RESEARCH_PLAN.md); R3 limited to Google Calendar and the Sheets import, with other integrations after the first release. |

## Claude's view on its recommendations

- **1.0 / 1.1 build order: agree, as an order only.** Storage, sync and backups belong in 1.0 because everything else depends on them. One cost: until 1.1, papers are mapped to topics by hand. Asked as Q60.
- **Stacking:** ChatGPT is right that it must be deliberate, and Claude thinks all four rewards should stand. Each rewards a different behaviour, and with no competition there is no economy to protect. The real risk is accidental inflation (duplicates, a timer on both devices), which the ledger rules address.
- **Research priorities:** agreed as written. Google sign-in comes first because Euly's hourly sign-in is what killed quick adding.
- **Multi-topic questions:** agreed this is Academy's biggest data risk. D-019 already reduces it, because marks are logged per part and most parts test one topic. Q55 handles the rest.

## New questions (Q55 to Q60)

In [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md#round-6-15-december-2026-from-chatgpts-review-002), each with Claude's recommendation: multi-topic parts, repeat attempts, reversing XP and titles after corrections, calendar privacy for Nexus, timer pauses, and the 1.0 / 1.1 build order.
