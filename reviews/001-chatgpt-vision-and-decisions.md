# Review 001: ChatGPT on VISION.md and DECISIONS.md

Reviewer: ChatGPT, 15 December 2026, pasted into the project chat by Dan · Triage: Claude, the same day

ChatGPT reviewed VISION.md and D-001 to D-011. It scored the foundation 6.1/10 and asked for five revisions before Phase 0 closes: settle the first release scope, define Academy properly, approve Nexus's privacy boundary, improve the success criteria, and limit research and customisation. Its central warning: the danger is not that Entelechy is impossible, but that it becomes too tiring to use.

ChatGPT saw an older version. D-012 to D-023 were written after it, so several points were already settled.

## Already covered by later decisions

| Point | Where it is settled |
|---|---|
| Nexus must never read the journal (rated critical) | [D-017](../DECISIONS.md). What was missing was how it is enforced; now added to [R5](../research/R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device). VISION no longer says Nexus reads everything. |
| First release scope contradiction (timer, XP sources) | Timer is in ([D-012](../DECISIONS.md)); XP sources approved ([D-018](../DECISIONS.md)); five features listed in [PROJECT_BRIEF.md §6](../PROJECT_BRIEF.md#6-first-release) |
| Academy too vague; needs question-level marks | Marks per question part, topics from the exam board's specification ([D-014](../DECISIONS.md), [D-019](../DECISIONS.md)). Two extra fields are new questions (Q50) |
| Weak topics must not be a plain average | §6 already weights recent papers and needs a minimum number of questions. Ranking by marks lost, not just percentage, is now added. |
| Keep Anki separate | [D-013](../DECISIONS.md) |
| Google Calendar is the authority; planned is not done | [D-015](../DECISIONS.md). A calendar block earns nothing by itself; only a timer session that fills it earns the "plan kept" bonus ([D-018](../DECISIONS.md)) |
| Nexus must never be needed for core features | Core is ordinary code and works at £0 ([R5](../research/R5-nexus.md)); the AI layer stops at £2 and falls back to Core ([D-021](../DECISIONS.md)) |
| Careful with attributes like "intelligence" | Still open as [Q35](../OPEN_QUESTIONS.md); the brief already lists XP, titles and quests first ([D-011](../DECISIONS.md)) |
| XP integrity | No XP for ticks or scores, Nexus never awards XP, sessions over 3 hours are confirmed or trimmed ([D-023](../DECISIONS.md), kept by Dan) |

## Agreed and changed in this pull request

- **VISION.md:** "every part" of development becomes "the parts worth tracking", judged by results outside the app. "Euly proved the concept" is softened to what Dan's use actually shows. "One data model" becomes "unified, not uniform": each area keeps the data that suits it and links to the others. "Automatic where possible" becomes "automatic where cheap and reliable", since past paper marks will always be typed. Customisation becomes "good defaults first". "Designed to last decades" becomes portability: export, readable formats, tested backups.
- **Success criteria:** rewritten to measure usefulness, not daily opens, plus provisional speed targets (start a timer under 5 seconds, enter a mapped paper's marks under 2 minutes, and so on).
- **Planned, done and proven are different things:** ChatGPT's five layers (intention, planning, activity, evidence, progression) added as a design principle in [PROJECT_BRIEF.md §12](../PROJECT_BRIEF.md#12-design-principles).
- **Nexus privacy enforcement:** the journal must be outside Nexus's reach in storage, search, summaries, tool calls and requests to AI providers.
- **Budget failure behaviour:** what happens if a free service starts charging, added to [PROJECT_BRIEF.md §11](../PROJECT_BRIEF.md#11-constraints).
- **New questions for Dan:** Q49 to Q54 in [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## Where Claude disagrees or narrows the point

- **"Uses Entelechy when it provides value" as a success measure.** It cannot be measured. The replacement criteria are concrete instead (every paper logged, nothing typed twice, still useful after two weeks away).
- **D-002, reuse of Euly code.** D-002 does not reject reuse; it says reuse needs its own decision. No change needed. Reuse will be judged on quality when a stack is chosen.
- **Error categories on every question part.** Useful evidence, but it adds a tap per part to the most expensive input in the app. Proposed as optional (Q50), not required.
- **Exam series and attempt date as separate fields.** The series is part of the paper's identity (for example "June 2024 Paper 1") and the date is recorded automatically, so neither costs Dan anything extra.
- **P0 to P2 table for the first release.** Mostly matches the brief. The difference: progression is part of the first release, not "P1", because the timer's XP is already approved and is cheap once the timer exists. Mission Control stays open under [Q34](../OPEN_QUESTIONS.md), now with the point that quests and Mission Control must not become two competing goal systems.
- **Offline use, sync, backup and data ownership as separate decisions now.** Agreed they matter, but they belong to the platform and privacy research ([R4](../RESEARCH_PLAN.md#r4-platform-and-architecture-options), [R7](../RESEARCH_PLAN.md#r7-privacy-security-and-data-ownership)) and [Q20](../OPEN_QUESTIONS.md), and cannot be decided before a platform is. They are added there as requirements.
