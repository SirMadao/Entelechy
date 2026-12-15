# Vision

## In one sentence

Entelechy is the one place where Dan plans, records and understands the parts of Dan's development that are worth tracking, to see who Dan is becoming and steer it deliberately.

It is judged by what it helps Dan achieve outside the app, not by how completely it records Dan's life. Recording development is not the same as developing, so anything that costs more to track than it gives back stays out.

## Why it exists

Personal development is scattered. Study lives in a spreadsheet, training in a notes app, sleep in Apple Health, chess on Chess.com, money in a banking app, goals in a notebook and reflections nowhere. Each tool answers a narrow question. None of them answers the questions that matter most:

- Am I actually improving, and at what?
- Where is my time going, and does it match what I say I care about?
- What should I do today to move towards what I want in five years?
- How do sleep, training, study and mood affect each other?

Euly suggested that a single personal operating system is worth building. Dan really used its Cockpit, Mission Control, Sanctuary (the focus timer), Academy, Odyssey and Observatory, and liked Ascension ([PROJECT_BRIEF.md §5](PROJECT_BRIEF.md#5-lessons-from-euly)). It did not prove the whole idea: Chronos and Cortex went unused, Forge and Athena did not land, and whether Euly actually improved Dan's revision has not been checked ([Q3](OPEN_QUESTIONS.md)). It also showed the cost of complexity, manual data entry, a Google sign-in that expired every hour and a fragmented interface. Entelechy starts again with those lessons.

## What Entelechy should be

1. **Unified, not uniform.** One application and one identity. Each area keeps the data that suits it (past papers have questions, parts and marks; focus sessions have start and end times), and areas link to each other instead of duplicating records. No single universal "activity" structure is forced on everything. Nothing is entered twice.
2. **Automatic where it is cheap and reliable.** Data arrives on its own where a service makes that easy, such as Google Calendar now, and Apple Health and Chess.com later. Some of the most valuable data, like past paper marks, will always be typed in, so manual entry must be fast and never duplicated.
3. **Honest.** Progress reflects real activity and real evidence. XP measures effort; mastery requires demonstration. No dark patterns, no streak guilt and no inflated numbers.
4. **Intelligent, within limits.** Nexus, the built-in assistant, reads across modules to explain patterns, suggest what to do next and answer questions about Dan's own data. It never reads the journal ([D-017](DECISIONS.md)), and that is enforced by how the app is built, not only by instructions to an AI model ([R5](research/R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device)). Every core feature works without Nexus's AI layer.
5. **Enjoyable.** RPG-inspired progression, a sophisticated visual identity and a fast, calm interface that Dan wants to open when there is something to do.
6. **Good defaults first.** Entelechy is built for one person, so it starts with well-chosen defaults: a designed Cockpit, fixed XP rules, editable subjects and topics, light and dark themes. Customisation (layouts, rule editors, custom modules) is added only when real use shows it is needed.
7. **Portable.** Built to be maintainable for the next year and able to evolve over decades, without trying to predict decades of needs. Longevity comes from Dan owning the data, exporting all of it in understandable formats, tested backups, documented systems and integrations that can be replaced.

## What Entelechy is not

- Not a social network or a product for other users. It is built for Dan ([D-005](DECISIONS.md)).
- Not a replacement for specialist tools that already do one job well. It connects to them.
- Not a collection of separate apps behind one login. If two modules never talk to each other, one of them probably does not belong.

## How we will know it is working

These are about usefulness, not engagement. Opening the app every day is not a goal in itself.

- Dan logs every past paper sat, and keeps doing so during exam season.
- Dan never types the same information into two places.
- For each area Entelechy supports, Dan can see whether Dan is improving, with enough evidence behind it to trust the answer.
- Dan can name decisions made differently because of something Entelechy showed (no fixed quota).
- After two weeks away, Entelechy is still useful straight away, with no backlog to clear.

Provisional speed targets, to be tested against Dan's real routine during design:

| Task | Target |
|---|---|
| Start a focus session | under 5 seconds |
| See today's commitments | under 5 seconds |
| Add a simple event to Google Calendar | under 15 seconds |
| See the weakest topics | under 15 seconds |
| Enter the marks for a paper whose topics are already mapped | under 2 minutes |
| Set up a new paper by hand (parts, marks available, topics) | to be timed on a real paper; proposed under 10 minutes ([Q63](OPEN_QUESTIONS.md)) |
| Restore from a backup | tested successfully before the first release |
