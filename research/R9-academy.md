# R9: Academy, past papers and weak topics

Status: **approved in outline**: topics are specification codes ([D-040](../DECISIONS.md)); ranking rules approved provisionally ([D-041](../DECISIONS.md)). Waiting on Dan's timing test · Written by Claude, 15 December 2026 · Part of [R9 in the research plan](../RESEARCH_PLAN.md#r9-academy-past-papers-and-weak-topics)

Academy is the most valuable feature of the first release ([review 003](../reviews/003-chatgpt-research-readiness.md)). Its job is to answer "which topics should I revise?" from evidence, not from how long ago a topic was last touched, which is what made Euly's list stale and unhelpful ("Circles · overdue by 669 days", [PROJECT_BRIEF.md §5](../PROJECT_BRIEF.md#5-lessons-from-euly)). This document covers what R9 asks for: the topic list for AQA Maths, a data specification, a ranking that can be checked by hand, the rules it must follow, worked examples, the timing test and how the Sheet import fits.

Nothing here chooses a tech stack ([D-003](../DECISIONS.md)). The prototypes in [`prototypes/r9-academy/`](../prototypes/r9-academy/) are throwaway ([D-024](../DECISIONS.md)): one checks the worked examples, the other times real logging.

## Recommendation in brief

1. **Topics are the specification's own content codes.** AQA A-level Maths (7357) has 88 of them, from A1 (proof) to S1 (moments), in 19 sections. Dan maps each question part to one code (or two). Section totals (for example "H Integration") are shown alongside, because they gather evidence faster. *(Dan to confirm, Q66.)*
2. **The ranking orders topics by "marks at stake": how many marks a full set of papers is likely to cost Dan on that topic.** It multiplies the share of marks Dan loses on the topic by how many marks the topic is usually worth. This is what the brief asks for: a topic with 22 marks lost out of 40 outranks one with 2 lost out of 4, and a topic that is often examined outranks a rare one with the same loss rate.
3. **Evidence is weighted, openly.** Timed papers count most, recent papers count more (a paper from two months ago counts half), repeats count less and can never outweigh a fresh paper, and a part shared between two topics counts a little less for each. Every weight is a single number Dan can see and change. *(Dan to approve, Q67.)*
4. **Three labels, as decided** ([D-033](../DECISIONS.md)): weak, strong, or not enough evidence. Strong topics leave the "revise first" list. Untested topics are listed separately with a suggestion to try a few questions.
5. **Logging is keyboard-first and mostly done once per paper.** Setting up a paper means typing one short line per part ("3b 4 H5"); a part with no topic reuses the previous part's topic in the same question. Entering marks for a mapped paper is one number and Enter per part. Whether this meets the targets (under 10 minutes to set up, under 2 to enter marks) is measured by Dan on one real paper with the [timing page](../prototypes/r9-academy/), not assumed.

## The topic list

From the [AQA 7357 specification](https://filestore.aqa.org.uk/resources/mathematics/specifications/AQA-7357-SP-2017.PDF) and its [online subject content pages](https://www.aqa.org.uk/subjects/mathematics/a-level/mathematics-7357/specification), read 15 December 2026. Every paper is 2 hours and 100 marks.

| Section | Codes | Paper 1 | Paper 2 | Paper 3 |
|---|---|:-:|:-:|:-:|
| A Proof | A1 | ✓ | ✓ | ✓ |
| B Algebra and functions | B1 to B11 | ✓ | ✓ | ✓ |
| C Coordinate geometry | C1 to C4 | ✓ | ✓ | ✓ |
| D Sequences and series | D1 to D6 | ✓ | ✓ | ✓ |
| E Trigonometry | E1 to E9 | ✓ | ✓ | ✓ |
| F Exponentials and logarithms | F1 to F7 | ✓ | ✓ | ✓ |
| G Differentiation | G1 to G6 | ✓ | ✓ | ✓ |
| H Integration | H1 to H8 | ✓ | ✓ | ✓ |
| I Numerical methods | I1 to I4 | ✓ | ✓ | ✓ |
| J Vectors | J1 to J5 | | ✓ | |
| K Statistical sampling | K1 | | | ✓ |
| L Data presentation and interpretation | L1 to L4 | | | ✓ |
| M Probability | M1 to M3 | | | ✓ |
| N Statistical distributions | N1 to N3 | | | ✓ |
| O Statistical hypothesis testing | O1 to O3 | | | ✓ |
| P Quantities and units in mechanics | P1 | | ✓ | |
| Q Kinematics | Q1 to Q5 | | ✓ | |
| R Forces and Newton's laws | R1 to R6 | | ✓ | |
| S Moments | S1 | | ✓ | |

The full list of 88 codes with short titles (paraphrased, not AQA's wording) is in [`topics-aqa-7357.js`](../prototypes/r9-academy/topics-aqa-7357.js). Further Maths (Edexcel) and Computer Science (OCR) follow in the order set by [D-022](../DECISIONS.md), using the same structure.

**Why the codes and not something coarser or finer.** The codes are the exam board's own list ([D-019](../DECISIONS.md)), they are what Dan revises against, and each one is narrow enough to act on ("H5 integration by substitution and by parts", not "integration"). The cost is that evidence per code builds slowly: a full set of three papers has roughly 300 marks over 88 codes, so a typical code sees a few marks per set (a guess, to be checked on real papers). That is why "not enough evidence" matters and why section totals are shown too. Sub-bullets inside a code would be too fine for any evidence to build up.

## Data specification

Concepts, not database tables ([ROADMAP.md](../ROADMAP.md)). Planned, done and proven are kept apart ([PROJECT_BRIEF.md §12](../PROJECT_BRIEF.md#12-design-principles)): a paper's mapping is reference data, an attempt is evidence.

| Concept | Holds | Notes |
|---|---|---|
| **Subject** | Name, exam board, specification code (for example AQA 7357), exam dates | Exam dates drive Cockpit's countdowns |
| **Topic** | Code, short title, section | From the specification. Fixed list per subject; Dan does not invent topics |
| **Component** | For example Paper 1, Paper 2, Paper 3, and which sections each can examine | Used to offer only possible topics when mapping, and to work out marks per set |
| **Paper** | Board, component, series (for example June 2022) or source (for example a practice set), its parts | Identity is what detects repeats ([D-028](../DECISIONS.md)): the same paper logged again is a repeat |
| **Question part** | Label (1a, 3bii), marks available, one or two topics | The **mapping** belongs to the paper, so it is done once and reused on re-sits ([D-019](../DECISIONS.md)). A corrected mapping changes every attempt's figures, which is intended |
| **Attempt** | Paper, date sat (or "unknown" for old papers), how it was sat (timed, untimed, with help, [D-025](../DECISIONS.md)), when logged | Repeat number is worked out, not typed. Date defaults to today and can be edited |
| **Part result** | Attempt, part, marks scored or **skipped**; optional mistake type | Skipped is not 0 ([D-033](../DECISIONS.md)). Mistake types are shown but do not affect the ranking in 1.0 |
| **Revision record** | Topic, date revised (from the Sheet import and later ticks) | Not evidence of strength. Used only to note "revised since your last paper on it" |
| **Change log** | Every edit or deletion of a paper, part or attempt: what, when, old and new values | Lets XP reversals ([D-029](../DECISIONS.md)) and figures be traced. Records are corrected, never silently overwritten |

A paper is **fully logged** (and earns the fixed XP award, [D-018](../DECISIONS.md)) when every part has a topic and every part has a mark or a deliberate "skipped" and the whole paper was attempted ([D-033](../DECISIONS.md): the award is for a whole paper). The award amount belongs to R6.

## The ranking

Every step is plain arithmetic, so any figure can be checked with a calculator. The prototype [`ranking.js`](../prototypes/r9-academy/ranking.js) implements exactly this and [`examples.test.js`](../prototypes/r9-academy/examples.test.js) checks the worked examples below.

**1. Weight each attempt.** Weight = condition × recency × repeat.

| Factor | Value (provisional) | Why |
|---|---|---|
| Condition | Timed 1.0 · untimed 0.7 · with help 0.4 · unknown 0.7 | Timed, unaided papers are the best evidence of exam performance ([D-025](../DECISIONS.md)) |
| Recency | 0.5 ^ (days since sat ÷ 60): today 1, two months ago 0.5, four months ago 0.25 | Dan improves; old results should fade, but not vanish |
| Repeat | First sitting 1 · first repeat 0.5 · second 0.25 · and so on | Repeats count less ([D-028](../DECISIONS.md)). All repeats of a paper together count less than one fresh sitting on the same day under the same conditions, however many there are |
| Unknown date | Counts as 120 days old (0.25) | Old papers with no date are old; they should not look recent |

**2. Share out each part's marks.** A part with one topic gives that topic all its marks. A part with two topics gives each topic half the marks available and half the marks scored, so marks are conserved: an 8-mark part scoring 4 gives each topic 2 lost out of 4 ([D-028](../DECISIONS.md)). Each half also counts 0.8 as evidence, and figures that include shared parts are labelled as estimates. Skipped parts are left out entirely; a part scored 0 counts as all marks lost ([D-033](../DECISIONS.md)).

**3. Add up per topic.** Weighted marks available A and weighted marks lost L, using the weights above. Raw (unweighted) totals are kept for display, because "lost 22 of 40" is what Dan reads.

**4. Enough evidence?** A topic needs at least 5 weighted marks available, from at least 2 different papers. Otherwise it is "not enough evidence" ([D-033](../DECISIONS.md)), however bad or good its figures look. One bad question cannot make a topic weak.

**5. Adjusted share lost.** (L + 5 × Dan's average) ÷ (A + 5), where Dan's average is the weighted share lost across all topics. In words: every topic starts as if it already had 5 marks at Dan's usual rate, so a topic with little evidence is pulled towards average and a topic with lots of evidence speaks for itself.

**6. Marks per set.** For each component, the topic's average marks per paper across the distinct papers logged; added across components. This is a property of the papers, not of Dan, so repeats and conditions do not affect it. It is only as good as the number of papers logged, and it improves as more are.

**7. Marks at stake** = adjusted share lost × marks per set. Topics are ordered by this, highest first.

**8. Labels.** Weak: adjusted share lost 35% or more. Strong: 15% or less (it moves to a separate "strong" list). In between: no label. These thresholds are provisional and should be set against Dan's real results once about ten papers are logged.

**9. Revised since.** If Dan has revised a topic since the last paper that tested it, the topic keeps its place but says "revised since your last paper on it: try a few questions to confirm". Revising is not evidence of improvement; a result is.

What Cockpit would show, for example: *"H5 Integration by substitution and by parts: lost 22 of 40 marks (55%) over 4 papers; worth about 10 marks a set, so about 5.3 marks at stake."* Nexus may explain this sentence later, but never changes the numbers ([R5](R5-nexus.md)).

### Worked examples

All are made-up data on 15 January 2027, checked by `node examples.test.js`.

**Example 1: the brief's case.** Four Paper 1s, all timed and sat today, so every weight is 1. Each paper has a 10-mark H5 part and a 10-mark C2 part; two papers also have a 4-mark B10 part; one has a 4-mark E2 part.

| Topic | Lost / available | Papers | Adjusted share | Marks per set | At stake | Result |
|---|---|---|---|---|---|---|
| H5 | 22 / 40 | 4 | (22 + 5 × 0.370) ÷ 45 = 0.530 | 40 ÷ 4 = 10 | 5.30 | **1st, weak** |
| B10 | 6 / 8 | 2 | (6 + 1.85) ÷ 13 = 0.604 | 8 ÷ 4 = 2 | 1.21 | **2nd, weak** |
| C2 | 4 / 40 | 4 | (4 + 1.85) ÷ 45 = 0.130 | 10 | | **Strong** |
| E2 | 2 / 4 | 1 | | | | **Not enough evidence** (one paper) |

Dan's average is 34 lost of 92 = 0.370. B10 has the worst rate but is worth few marks, so H5 comes first. E2 has the same 50% as H5 but only one question, so it is not called weak.

**Example 2: a shared part.** An 8-mark part tagged H5 and E6, scored 4. Each topic gets 2 lost of 4 (raw), and 1.6 lost of 3.2 as weighted evidence (× 0.8). Both are marked as estimates.

**Example 3: repeats.** One paper sat 60 days ago, again 30 days ago, and twice today, all timed. Weights: 1 × 0.5 × 1 = **0.5**; 1 × 0.707 × 0.5 = **0.354**; 1 × 1 × 0.25 = **0.25**; 1 × 1 × 0.125 = **0.125**. The three repeats together (0.73) still count less than a fresh paper sat today (1).

**Example 4: skipped versus zero.** Two 6-mark G4 parts: one scored 0, one skipped. G4 shows 6 lost out of 6: the skipped part is left out.

**Example 5: an old paper with no date or conditions.** 0.7 (unknown conditions) × 0.25 (unknown date) = **0.175**.

### What would make this ranking wrong

- **Too little evidence early on.** With a handful of papers, most codes will be "not enough evidence". That is honest, and section totals give an earlier signal, but the first weeks will feel thin. Logging old papers (which count, [D-019](../DECISIONS.md)) is the fastest fix.
- **Lost marks are not always the topic's fault.** An integration question lost to an algebra slip counts against integration. The optional mistake type ([D-025](../DECISIONS.md)) records this; if slips turn out to dominate, a later version could count "slip" marks less. Not in 1.0.
- **The constants are judgement.** The 60-day half-life, the condition weights and the label thresholds are starting points. They should be checked against Dan's real papers: if the top of the list does not match where Dan knows marks were lost, change the constants, not the method.
- **Marks per set from few papers.** If only Paper 1s have been logged, statistics and mechanics topics have no "marks per set" yet and cannot rank. Cockpit should say which components have no papers logged.

## The timing test

D-033 set a budget of up to 10 minutes to set up a new paper by hand, to be timed on one real AQA paper before it is relied on; [VISION.md](../VISION.md#how-we-will-know-it-is-working) sets under 2 minutes to enter marks for a mapped paper. The [timing page](../prototypes/r9-academy/) measures both:

1. Pick a real AQA paper Dan has sat (or is about to sit) and its mark scheme.
2. **Setup (timed from the first keystroke):** type the paper's name, then one line per part: label, marks, topic. For example `1a 3 b6`, then `1b 2` (same topic as 1a), `3 8 H5+E6`, or words instead of a code (`7c 4 integration parts` suggests H5; Tab accepts it).
3. **Marks (timed separately):** one number and Enter per part; `s` for a part skipped.
4. Copy the result into the Entelechy thread. It contains the times, the mapping and the marks (no personal data beyond the marks themselves).

What the result decides: if setup is well under 10 minutes, mapping by hand is fine for 1.0 ([D-032](../DECISIONS.md)). If it is over, the options are mapping at question level instead of part level, or bringing Nexus's mapping drafts forward from 1.1. The prototype is not the real interface; R8 and design decide how Academy looks.

## How the Sheet import fits

The Sheet holds Euly-era revision records ([D-018](../DECISIONS.md)), downloaded as CSV ([R3a](R3a-google-calendar-connection.md#the-one-off-sheet-import)). The import matches each Sheet topic name to a specification code (suggested by the same search the timing page uses, confirmed by Dan) and brings in **last revised dates** as revision records. Those dates are not evidence of strength and do not change the ranking (step 9). If the Sheet also holds past paper scores per topic without per-part marks, they cannot be split into parts honestly; they would be kept as notes, not evidence. Claude needs to see the Sheet's columns (Dan's CSV, never committed) to finish this part.

## Questions for Dan

- ✅ **Q66 (P1).** → Yes ([D-040](../DECISIONS.md)). Should topics be the exam board's own codes (88 for AQA Maths, such as "H5 integration by substitution and by parts"), with section totals shown alongside? *Recommend yes: they are what you revise against, and the section totals give a quicker signal while evidence builds up.*
- ✅ **Q67 (P1).** → Yes, provisionally ([D-041](../DECISIONS.md)). Do the ranking rules make sense: order by marks at stake; timed papers count most; a paper from two months ago counts half; repeats count less; weak at 35% or more lost, strong at 15% or less? *Recommend approving them as provisional, then checking them against your first ten real papers and adjusting the numbers if the list doesn't match what you know.*
- **Timing test (no question, needs you).** When you next do an AQA paper, set it up and enter your marks on the timing page, then paste the result here. Part of [D-033](../DECISIONS.md).

## Sources

- AQA, [A-level Mathematics 7357 specification](https://filestore.aqa.org.uk/resources/mathematics/specifications/AQA-7357-SP-2017.PDF) (assessment structure and content codes) and the [online subject content pages](https://www.aqa.org.uk/subjects/mathematics/a-level/mathematics-7357/specification), read 15 December 2026
- Entelechy decisions D-014, D-018, D-019, D-025, D-028, D-033 and [review 003](../reviews/003-chatgpt-research-readiness.md), which set the rules this ranking follows
