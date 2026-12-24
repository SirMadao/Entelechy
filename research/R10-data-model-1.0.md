# R10: The 1.0 data model

Status: approved ([D-050](../DECISIONS.md)) · Author: Claude · 16 December 2026

This sets out what Entelechy 1.0 stores, so that Academy, Chronos and Cockpit can be built. It turns the concepts already agreed ([R9's data specification](R9-academy.md#data-specification), [D-018](../DECISIONS.md), [D-029](../DECISIONS.md), [D-049](../DECISIONS.md)) into the **records** the foundation already syncs ([D-048](../DECISIONS.md)). Concepts, not database tables.

## The one rule: record what happened, work out the rest

Every change is a small record that is never edited or deleted ([foundation](../shared/src/records.ts)). That gives three kinds of thing:

| Kind | Examples | How changes work |
|---|---|---|
| **Events** (things that happened) | Timer events, a paper's marks, a revision tick | Only added. A correction is a new record. |
| **Editable things** | An activity, a paper's mapping, a practice item, a quote, a setting | A `create` record, then `edit` records. Each field takes its **latest** value (by time, then ID). A `delete` record hides the thing but keeps its history. The records themselves are the change log R9 asked for. |
| **Worked out, never stored** | Focus totals, XP, levels, paper totals, the weak-topic ranking, "fully logged" | Calculated from the records each time. A corrected mark or trimmed session changes XP automatically, which is what D-029's "corrections reverse XP" needs. |

Two devices editing the same field while offline: the later edit wins and the earlier one stays in the history (R4/R7).

## What 1.0 stores

### Built into the app (not records)

- **Subjects** (Dan's three, [D-022](../DECISIONS.md)): name, board, specification code, components, and the topic list from the specification ([D-040](../DECISIONS.md)). They ship with the app as code, like [topics-aqa-7357.js](../prototypes/r9-academy/topics-aqa-7357.js), because Dan doesn't invent topics. AQA Maths comes first, then Edexcel Further Maths and OCR Computer Science, in the order of [D-022](../DECISIONS.md).
- **Exam dates** come with each subject and can be overridden by a setting.

### Records

| Record kinds | About (`ref`) | Holds | Used by |
|---|---|---|---|
| `timer.event` *(built)* | a session | start, pause, resume, finish, with time. The start also carries the planned length, **activity**, and optionally a **subject and topic** | Sanctuary, Cockpit, XP |
| `timer.trim`, `timer.confirm`, `timer.discard` *(built)* | a session | Corrections and the 3-hour check | Same |
| `activity.create` / `.edit` / `.delete` *(built)* | an activity | Name, colour, kind (revision, past paper, practice or other), default length | Sanctuary's pickers, Chronos's tiles (Revision, Past paper, Chess, Piano, Gym in the design) |
| `paper.create` / `.edit` | a paper | Subject, component, series or source ("June 2023"), and its parts: label, marks available, one or two topic codes. An edit replaces the parts list as a whole, which is how a mapping is corrected. | Academy. The mapping belongs to the paper, so a re-sit reuses it ([D-027](../DECISIONS.md)). |
| `attempt.create` / `.delete` | an attempt | Paper, how it was sat (timed, untimed or with help, [D-025](../DECISIONS.md)), date sat (or unknown) | Academy, the ranking ([D-041](../DECISIONS.md)), the paper award |
| `attempt.marks` | an attempt | Marks for one or more parts, each a score or **skipped** ([D-033](../DECISIONS.md)), with an optional mistake type (slip, method, knowledge or time; null clears it). The latest value per part wins. | Same |
| `revision.tick` / `revision.delete` *(built)* | a topic | Subject, topic and date revised: ticked on the Academy overview, or from the one-off Sheet import (a subject tab as CSV; one tick per topic on its latest date) ([D-018](../DECISIONS.md)). A delete undoes one tick. | Academy's coverage, topic filters and Revise next ([D-051](../DECISIONS.md)) |
| `redo.done` / `redo.delete` *(built)* | a redo | A past-paper question tried again: the attempt, the part, right, wrong or left out, and the day ([D-096](../DECISIONS.md)). A delete undoes one. | Academy's Redo panel and Cockpit's count |
| `exam.set` *(built)* | an exam paper | Subject, component, day (or none) and AM/PM. The latest per paper wins over the built-in dates. | Academy's exam papers and countdowns |
| `block.create` / `.edit` / `.delete` *(built)* | a Chronos block | Activity, subject, start, end, and the calendar event ID chosen in advance (R3a) | Chronos, Cockpit's schedule, the "plan kept" bonus |
| `practice.create` / `.edit` / `.delete` *(built)* | a practice item | Chess or piano, what to practise, minutes ([D-022](../DECISIONS.md)) | Cockpit's Practice panel |
| `source.set` / `.place` / `.delete` *(built)* | a book or article | Title, author, link, chapter count and folder; then Dan's chapter and whether it is finished, recorded separately so a place saved on the phone never undoes an edit on the PC ([D-078](../DECISIONS.md)) | Athena |
| `entry.set` / `.delete` *(built)* | a note, character or quote | Text, title or credit, and optionally a source, chapter, folder, quote section and favourite. The latest version wins whole | Athena, Cockpit's Transmission |
| `folder.set` / `.delete`, `section.set` / `.delete` *(built)* | a folder or quote section | Name, and an emoji for a section. Ten sections are built in | Athena |
| `reading.set` *(built)* | a timer session | Which source and chapter the session was for | Athena's reading time |
| `quote.create` / `.delete` *(older)* | a quote | Text and author ([D-020](../DECISIONS.md)). Still read as Athena quotes; new ones are `entry.set` | Athena, Cockpit |
| `setting.set` | a setting name | A value: daily and weekly focus goals (off by default, [D-049](../DECISIONS.md)) | Cockpit, Sanctuary |

**Titles** (1.1) are the one exception to "worked out": a score title, once earned, is never taken away ([D-029](../DECISIONS.md)), so earning one is recorded as a `title.award` event. That comes with R6b.

## Consequences worth knowing

1. **Cockpit's schedule in 1.0.** Until Entelechy can read Google Calendar directly (after the sign-in test, 6 January), Cockpit's "Today's schedule" shows the blocks you placed in Chronos, not your whole calendar. After that it shows both.
2. **Chronos blocks are recorded even with the draft link.** Pressing "Open in Google Calendar" saves the block in Entelechy too, so Cockpit and the "plan kept" bonus work. Entelechy can't tell whether you pressed Save in Google; once it writes directly, it can.
3. **Nothing is ever really deleted from history.** Deleting a paper hides it and removes it from every figure, but the records stay, so a mistake can be undone. Export includes everything.
4. **XP can't drift.** XP is worked out from sessions and papers every time, so it always matches them, after corrections and on both devices.

## Question for Dan

**Q73.** Does this cover what 1.0 needs to store? It covers subjects and topics built in; activities, papers, attempts and marks; Chronos blocks; practice items; your quotes; and goal settings. XP and totals are always worked out, never stored. *Recommend yes. It is what R9 and the V1 design already need, and nothing more.*
