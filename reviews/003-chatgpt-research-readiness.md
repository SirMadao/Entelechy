# Review 003: ChatGPT on readiness for research

Reviewer: ChatGPT, 15 December 2026, read from the repository and pasted into the project chat by Dan · Triage: Claude, the same day

**Verdict:** technically ready for research, and Phase 0 is nearly complete. ChatGPT accepts D-028 to D-032 and the two-step release. Its strongest recommendation is to **stop expanding the founding documents** after these fixes. There will be no more full foundation reviews unless a major decision changes, and the next review should look at research findings, starting with Academy's ranking method and the architecture options. Claude agrees.

## Fixed in this pull request

| Finding | Change |
|---|---|
| Drift: README, brief status, §6 briefing and mapping, §7 Mission Control, §10 caps, Q16, Q37, R4, R6, roadmap | All corrected. The brief is now v0.6, ready for Dan to approve as v1.0. The 1.0 briefing is built from fixed rules and the AI version comes in 1.1; AI mapping is labelled 1.1. |
| Superseded provisions in DECISIONS.md (for example D-019's cap) | Old entries left intact; status lines marked, plus a "superseded provisions" table at the top of the log |
| Q34 and Q35 could block research | Both deferred: Mission Control is outside D-032's scope; attributes move to R6b (1.1) |
| **Multi-topic maths (high):** available marks must be split too | R9 rule: marks are conserved (an 8-mark part scoring 4 gives each topic 2 out of 4), and split-topic figures are shown as estimates. Repeats can never outweigh fresh papers. |
| **One timer across offline devices (high)** | R6 no longer promises prevention. Overlaps found on sync are shown to Dan to keep one, and overlapping minutes never earn twice. |
| **Manual mapping is a 1.0 risk (high)** | Timed in R9 on a real paper; a proposed target is added to VISION; Q63 |
| **Calendar edge case (medium):** a Chronos activity can have a sensitive title | R5: "private" always beats where an event came from |
| **No Academy research** | New **R9: Academy: past papers and weak topics**, with ChatGPT's deliverables. The ranking must be deterministic and checkable by hand. |
| Research order and scope | Reordered by 1.0 dependencies (R1 short, R9, R3, R4 + R7, R6a, targeted R2, R8, then R5 + R6b for 1.1). R6 split into R6a and R6b. Health, habit apps, avatars, skill trees, multi-user work, MCP and on-device AI deferred. |

## Where Claude differs slightly

- **Research order.** ChatGPT puts the Euly retrospective first. Claude agrees only if it stays short: Dan's answers to Q3 in one sitting, not a study. Google sign-in (R3) runs in parallel with Academy, because it is the riskiest technical unknown.

## Still needed from Dan to close Phase 0

Q3 (Euly retrospective), Q7 (a typical day), Q28 (public or private), confirming research owners, Q61 to Q63, and approving the brief as v1.0.
