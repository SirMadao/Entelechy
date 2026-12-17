# R5: Nexus proposal

Status: **approved in outline** ([D-017](../DECISIONS.md), [D-021](../DECISIONS.md), [D-022](../DECISIONS.md), [D-027](../DECISIONS.md)). Calendar privacy set by [D-030](../DECISIONS.md). First build, with voice: [D-057](../DECISIONS.md). Open: measuring real costs · Written by Claude, 15 December 2026, updated the same day after Dan's answers and ChatGPT's reviews · Part of [R5 in the research plan](../RESEARCH_PLAN.md#r5-nexus-feasibility-and-cost)

Nexus is Entelechy's built-in assistant ([D-009](../DECISIONS.md)). This document proposes what Nexus should do in the first release, what it must never do or see, how it could run on a £0 to £5 a month budget ([D-010](../DECISIONS.md)), and what that would cost. Nothing here is decided until Dan approves it in [DECISIONS.md](../DECISIONS.md).

## Recommendation in brief

1. **Two layers.** *Nexus Core* is ordinary code: free, private, works offline and always on. An optional *language layer* uses an AI model for the parts that need language: reading what Dan types, answering open questions and writing briefings that read naturally. If the language layer is off, over budget or offline, Nexus still works in a plainer form.
2. **The first abilities match the first release** ([D-006](../DECISIONS.md), [D-012](../DECISIONS.md), [D-014](../DECISIONS.md)): a morning briefing, suggested revision blocks in Chronos, drafting past paper question topics, questions about Dan's own data, and a weekly review that suggests quests. Quick capture is out: Dan never used Euly's ([D-016](../DECISIONS.md)).
3. **Nexus suggests and Dan decides.** It never writes to the calendar, logs a record or starts a quest without a preview Dan confirms, and it can never award XP. This matches option (b) in [R2a](R2a-productivity-and-academic-apps.md), "Nexus proposes, Dan approves", and the lesson R2a draws from Motion: automation Dan cannot see into or override erodes trust.
4. **Nexus never reads the journal** ([D-017](../DECISIONS.md)), **and health data never leaves Dan's devices.** Only the minimum needed for each request is sent to an AI provider, and every reply says whether anything was sent.
5. **Cost:** with a small, cheap model (Claude Haiku 5.5 class), even heavy daily use comes to **about 50p a month**. A mid-size model for everything would be about £10 a month, which is over budget. Suggested default cap: **£2 a month**, with the £5 ceiling as the absolute limit.

## What Nexus does in the first release

| Ability | Example | Without the language layer | With it |
|---|---|---|---|
| **Morning briefing** on Cockpit, also as a notification ([D-017](../DECISIONS.md)) | "Three lessons, football at 18:00, two free hours after 16:00. Weakest topic: complex roots (lost 9 of 14 marks across your last 3 papers). Add a 45-minute block?" | A fixed-format summary built from calendar and revision data | Reads naturally and adapts to the day |
| **Suggested revision blocks** in Chronos ([D-015](../DECISIONS.md)) | The weakest topics from past papers appear in Chronos's activity list, ready to drag onto a free time | Yes: slot finding and topic ranking are ordinary code | Can take instructions such as "keep Sunday free" |
| **Past paper topics** ([D-014](../DECISIONS.md)) | Reads a past paper and drafts the topic for each question, so Dan only types the marks | No: Dan picks each topic from the list | Drafts the mapping for Dan to confirm. Exam papers are public documents, so sending them raises no privacy issue. |
| **Ask about my data** | "When did I last revise vectors?" "How many hours of Further Maths this month?" | A few preset questions | Open questions, answered from Entelechy's records with the records cited |
| **Weekly review** | Planned against done, neglected topics, exam countdowns, XP earned, and one to three suggested quests for next week | A fixed-format report | A written review and better quest suggestions |
| **Explain itself** | Every suggestion shows why, for example "28 days since review · difficulty 4 · exam in 41 days" | Yes | Yes |

Later, not in the first release: quick capture in free text (Dan never used Euly's quick capture), insights across health, sleep and training (when health arrives, [D-008](../DECISIONS.md)), chess and piano coaching, simple automations, and voice. In Euly, the name *Nexus* was planned for the automations hub (trigger, condition, action) and the assistant was called *Oracle*. Entelechy's Nexus can grow to cover simple automations too.

## What Nexus must never do

- **Change anything without a confirmed preview.** This covers calendar events, revision records and quests. Everything it does can be undone. Euly's Chronos already worked this way for calendar writes.
- **Award, remove or adjust XP, titles or progression rules.** Progression comes only from settled records. Nexus can suggest a quest; only Dan can accept it, and only completed conditions grant it. Otherwise the RPG turns into negotiating with a chatbot.
- **Delete data.**
- **Act outside Entelechy and Dan's Google Calendar.** No emails, messages or posts, and no contacting anyone.
- **Make things up.** If the data is not there, it says so. Answers about Dan's data cite the records they came from.
- **Nag or guilt-trip.** No streak pressure, no comparison with other people, and rest days are allowed. This carries Euly's progression principles forward.
- **Give medical, mental-health or diet advice** presented as professional. This matters once health data arrives.
- **Overspend.** When the monthly cap is reached, Nexus falls back to Core and says so.

## What Nexus may see, and what may leave the device

Three levels, each an **allowlist**: anything not listed is out ([review 002](../reviews/002-chatgpt-foundation-to-research.md)).

| Level | What it covers |
|---|---|
| **1. The app** | Everything Dan enters or connects. The journal and anything marked private live here and nowhere else. |
| **2. Nexus Core** (on Dan's devices, no AI provider) | Only: revision topics, review dates and exam dates; past paper marks, attempt types and mappings; focus sessions and totals; Chronos activities and the times of calendar events; XP, titles and quests; the quote and practice lists; the message Dan typed. **Not** the journal, anything marked private, health or finance data, sign-in tokens, or calendar attendees, descriptions and locations. |
| **3. May be sent to an AI provider** (language layer on, only what the request needs) | Only: revision topics, dates and past paper marks; past papers themselves (public documents); focus and XP totals and quest status; calendar events as **time, length and an activity category** (for example "revision" or "football"), with titles sent only for blocks Dan placed from Chronos's activity list ([D-030](../DECISIONS.md)), unless the activity or event is marked private, which always wins over where it came from ([review 003](../reviews/003-chatgpt-research-readiness.md)); the message Dan typed. |

Never at any level beyond 1: journal entries and Bushido reflections ([D-017](../DECISIONS.md)), anything Dan marks **private**, health and body data, money records, passwords and tokens, other people's details, precise location.

**How this is enforced** (from [review 001](../reviews/001-chatgpt-vision-and-decisions.md)). An instruction to an AI model is not enough. Nexus's data access, search, summaries, any embeddings and its tools can only reach level 2, by design, and only level 3 data can be put into a request to an AI provider. Tests should prove both boundaries, including for the journal and private records.

**Always visible:** every Nexus reply shows whether it was produced on the device or sent to a provider, and which provider. Euly's Oracle design had the same rule.

## How Nexus could run

| Option | Monthly cost | Privacy | Quality | Main catch |
|---|---|---|---|---|
| **A. Core only**, no AI model | £0 | Best: nothing leaves the device | Basic: templates and forms, no open questions | Typed calendar entries, past paper topic drafts and questions are much weaker |
| **B. Core + pay-as-you-go API**, small model such as Claude Haiku 5.5, hard cap | About 50p at heavy use (see below) | Good. Anthropic's API does not keep prompts or outputs by default for models like Haiku, and its commercial terms forbid training on customer content. Flagged content may be kept for up to 2 years. | Good for briefings, capture and questions | Needs internet, an API account and a payment card |
| **C. Core + a free API tier** such as Google's Gemini free tier | £0 | Mixed. Normally Google may use free-tier content to improve its products, and human reviewers may read it. In the UK, the December 2025 terms apply the paid-tier data terms to free use instead. | Good | Free limits and models change without notice. Google requires API users to be 18 or over. |
| **D. Core + on-device model** | £0 | Best | Weaker at multi-step reasoning | On iPhone this needs a native app on an Apple Intelligence iPhone running iOS 26 or later (Apple's Foundation Models framework, free to developers). On the PC it depends on the hardware. It hangs on the platform choice in [R4](../RESEARCH_PLAN.md#r4-platform-and-architecture-options). |

**Recommendation: A + B, built so the model can be swapped.** Core is the foundation and works on its own, so the £0 path always exists. The language layer sits behind a provider-neutral interface, so it can move to an on-device model (D) later if the platform allows, or to another provider. C is not recommended as the foundation, because a free tier can change or disappear.

A later add-on worth keeping in mind: Entelechy could also let Dan's existing Claude or ChatGPT app read its data through MCP (a standard way to connect assistants to apps). It costs nothing extra if Dan already pays for one, but that assistant lives outside Entelechy, so it is a complement to Nexus, not a replacement.

## Cost estimate

Prices from Anthropic's pricing page on 15 December 2026, in US dollars per million tokens:

| Model | Input | Output | Notes |
|---|---|---|---|
| Claude Haiku 5.5 | $0.10 | $0.50 | Prompts up to 100,000 tokens. Above that every rate is 5× higher, so each request should send only the data it needs, which the privacy rules require anyway. |
| Claude Sonnet 5.5 | $2.00 | $10.00 | No long-prompt tier |

A deliberately heavy month (30 days):

| Task | How often | Input tokens each | Output tokens each (including the model's thinking) |
|---|---|---|---|
| Morning briefing | 1 a day | 5,000 | 1,000 |
| Typed calendar entries ("football Thursday 6 to 8") | 5 a day | 2,000 | 300 |
| Questions and planning | 10 a day | 8,000 | 1,500 |
| Past paper topic drafts | 12 a month | 60,000 | 3,000 |
| Weekly review | about 4 a month | 30,000 | 3,000 |
| **Month total** | | **about 3.7 million** | **about 0.57 million** |

| Setup | Cost per month |
|---|---|
| Haiku 5.5 for everything | about $0.66, roughly **50p** |
| Haiku 5.5 daily, Sonnet 5.5 for the weekly review | about $1.02, **under £1** |
| Sonnet 5.5 for everything | about $13, roughly **£10**, which is over budget |

Send one past paper per request so that each stays under Haiku's 100,000-token price step. Typical use will probably be well below this. Prompt caching would cut the cost of repeated instructions further, but at these amounts it hardly matters. To make the cap hard, buy prepaid credit with automatic top-up switched off, and also keep a monthly counter inside Entelechy. Measure real usage once Nexus exists, because these figures are estimates.

**Still to prove** ([review 002](../reviews/002-chatgpt-foundation-to-research.md)): the £2 cap is a requirement, not yet a tested capability. Research must show how spending is counted when both devices use Nexus, that simultaneous requests cannot overshoot (the prepaid balance is the final stop), how failed requests count, and where the API key is kept (never on a device in plain text). The past paper cost should be measured on real AQA and Edexcel papers, not only estimated. Prices change, so check them again before building.

## Questions for Dan

1. ✅ **Journal.** Never read ([D-017](../DECISIONS.md)).
2. ✅ **Cap.** £2 a month ([D-021](../DECISIONS.md)).
3. ✅ **Account.** Dan, with Dan's own card ([D-022](../DECISIONS.md)).
4. ✅ **Voice.** An ARPG guide ([D-022](../DECISIONS.md)).
5. ✅ **Notifications.** Allowed ([D-017](../DECISIONS.md)). Suggested default: the morning briefing plus at most one or two optional nudges a day.

## Sources

- Anthropic, [Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (read 15 December 2026)
- Anthropic, [API and data retention](https://platform.claude.com/docs/en/build-with-claude/api-and-data-retention)
- Anthropic, [Commercial Terms of Service](https://www.anthropic.com/legal/commercial-terms)
- Google, [Gemini API Additional Terms of Service, 18 December 2025 version](https://ai.google.dev/gemini-api/terms-archive/terms_12_18_25). The current terms page could not be read automatically, so check it again before choosing option C.
- Apple, [Foundation Models framework announcement](https://www.apple.com/uk/newsroom/2025/09/apples-foundation-models-framework-unlocks-new-intelligent-app-experiences/)
- Euly: `design/visual-v3.md` (Oracle and Nexus rows) and `app/src/google/calendarWrite.ts` (calendar writes follow a confirmed preview; descriptions are never sent)
