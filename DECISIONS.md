# Decisions

Approved decisions and their reasoning. Only Dan approves a decision. Newest first. To reverse one, add a new entry that supersedes it rather than editing the old one.

**Superseded provisions.** Old entries are never rewritten. Where a later decision overrides part of one, the old entry's status line says so, and this list collects them, so nothing overridden comes back by accident ([review 003](reviews/003-chatgpt-research-readiness.md)):

| Old provision | Overridden by |
|---|---|
| D-019 consequence: a guard for old papers, such as a daily cap | [D-023](#d-023-no-daily-xp-cap): no daily XP cap |
| D-018 consequence: "R6 sets the amounts, caps…" | D-023: no caps; R6 sets amounts and title thresholds only |
| D-006: "the first release does three things"; whether the timer joins | [D-012](#d-012-the-focus-timer-is-in-the-first-release), D-014, D-018 and D-032: five features plus progression, built as 1.0 then 1.1 |
| D-011 and D-012 consequences: XP sources open (Q32) | [D-018](#d-018-xp-sources-and-revision-data) |
| D-013 consequence: where revision data lives (Q29) | D-018: moved into Entelechy with a one-off import |
| D-013: Entelechy has no spaced-repetition scheduler of its own | [D-096](#d-096-academy-brings-lost-marks-back-to-redo-and-shows-the-standard-a-paper-reached): it schedules past-paper questions that lost marks; Anki still does the flashcards |
| D-016 and D-020 consequences: top three open (Q44) | [D-022](#d-022-past-paper-order-nexuss-voice-and-account-and-no-top-three): dropped |
| D-022 (4): no "Today's top three" on Cockpit | [D-065](#d-065-chronos-gets-daily-and-weekly-to-do-lists): Cockpit shows the next three to-dos from the daily list; nothing has to be ranked or picked |
| D-082 (5): chess ratings are logged by hand | [D-085](#d-085-the-chess-skill-gets-a-free-notebook-a-roadmap-and-games-read-from-chesscom-and-lichess): read from Chess.com and Lichess; logging by hand still works |
| D-063: the ordered rotation and the Hybrid stretch presets | [D-070](#d-070-athletes-routines-and-sessions-are-fitted-to-dans-week): sessions pinned to weekdays; one recommended morning and night routine |
| D-070: session contents and the 7:35 / 14:45 stretch routines | [D-073](#d-073-new-stretch-routines-a-workout-for-every-training-day-and-sunday-recovery): rewritten sessions, 10 and 15 minute routines, Sunday recovery |
| D-017 and D-021 consequences: cap, account and voice open (Q37) | D-021 and D-022 |
| D-014 consequence: Nexus drafts mappings in the first release | [D-032](#d-032-the-first-release-is-built-in-two-steps): AI drafting arrives in 1.1; mapping is by hand in 1.0 |
| D-043: Aether "kept restrained", no constant glows | [D-045](#d-045-aether-goes-more-futuristic-closer-to-eulys-cockpit): more futuristic, JARVIS-like HUD, as in Euly's Cockpit |
| D-003: no code of any kind before a stack is approved | [D-024](#d-024-throwaway-prototypes-are-allowed-during-research): throwaway prototypes allowed; [D-048](#d-048-the-tech-stack): stack approved, building starts |
| D-038: Entelechy never changes or deletes Dan's other events; scopes `calendar.events.readonly` + `calendar.app.created` | [D-052](#d-052-google-calendar-connects-now-with-full-calendar-access): full calendar access; new blocks still go to the Entelechy calendar |
| D-039: Chronos uses Google drafts until the test ends (6 January) | D-052: direct connection built now; the test still runs and shows whether re-sign-in is ever needed |
| D-050: score titles are stored once earned | [D-054](#d-054-titles-weekly-quests-and-achievements): every title is worked out from records as the best result ever, which gives the same guarantee |
| D-035: the repository is private | [D-079](#d-079-the-repository-is-public-again): public since 23 December |
| D-018: weekly quests are suggested by Nexus | D-054: Entelechy suggests them from Dan's own figures until Nexus can |
| D-047: test hosted on Cloudflare Pages | Dan hosted it as a Cloudflare Worker with static assets (16 December); same test |
| D-022 (3): Nexus talks like an ARPG guide | Dan, 18 December: a JARVIS-like butler who calls him "sir" in replies and "Daniel" in greetings ([D-057](#d-057-nexuss-first-build-voice-commands-that-log-and-plan-with-dan-confirming-every-record)) |
| D-057 (3) and D-017/R5: the language layer uses Claude Haiku 5.5 | [D-059](#d-059-nexus-uses-claude-sonnet-55): Claude Sonnet 5.5, for quality |
| D-057 (5): the context list (activities, blocks, exams, revise next, exercise and test names) | [D-061](#d-061-nexus-can-see-past-paper-scores-sanctuary-sessions-and-athlete-bests): adds past-paper scores, Sanctuary sessions, test bests and last sets |
| D-030 and D-061: Google Calendar events are never sent to the AI provider | [D-062](#d-062-nexus-can-see-google-calendar-event-titles-and-times): titles and times for today and the next three days, read by the Worker |
| D-057: Nexus only adds blocks for activities that already exist | [D-067](#d-067-nexus-reads-photos-of-schedules-into-chronos): a confirmed schedule photo can also add new activities |
| D-018 (2): revision moves out of the Sheet with a one-off import, after which the Sheet is not needed | [D-064](#d-064-academy-and-the-revision-sheet-sync-both-ways): the Sheet stays in use and syncs both ways |
| D-008 and R4/R7: Apple Health needs a native iPhone app, and waits | [D-084](#d-084-sleep-steps-and-resting-heart-rate-come-from-an-iphone-shortcut): an iPhone Shortcut sends it |
| D-081 (3): Sanctuary's own row for the subject or practice, and "one activity for each subject" turned down | [D-089](#d-089-each-subject-is-an-activity-in-one-list): subjects are activities, in one list with the rest |
| D-061: the list of what the AI provider may see | [D-083](#d-083-nexus-answers-study-and-skills-questions-and-follows-a-conversation): adds focus minutes by subject, Skills steps, chess ratings and the last few turns |
| D-057: Dan confirms every record Nexus makes | [D-090](#d-090-nexus-does-everyday-actions-at-once-when-asked-aloud): to-dos, the focus timer and the sleep button happen at once, and can be undone |
| R5: voice and quick capture are "later, not in the first release" | [D-057](#d-057-nexuss-first-build-voice-commands-that-log-and-plan-with-dan-confirming-every-record): voice commands that log and plan, with "Hey Nexus" |

Template:

```

## D-101: The AI can open screens too
Date: 2026-12-24 · Status: decided · Source: Dan (Nexus "said he cant open screens")
Decision: an ask too loosely worded for the device goes to the AI as before, which now has one tool to open or close a screen, or start a stretch or today's workout. It only names the screen. The device finds it and opens it, exactly as when Dan says it plainly ([D-097](#d-097-nexus-opens-and-closes-things-and-listens-without-taking-over-the-screen)).

Consequences: this is the only tool that acts without Dan confirming, because opening a screen saves nothing. The AI is told the names of Entelechy's screens, never the titles of Dan's notes, books or papers.

## D-100: Nexus changes plans and to-dos, takes notes and says how Dan is doing
Date: 2026-12-24 · Status: the ask is Dan's; the details are Claude's and open to change · Source: Dan ("give nexus more power")
Decision:
1. **Plans:** "move chess to six", "push everything back half an hour", "cancel my maths", "start my next block". Only Dan's own Chronos blocks change, never Google's own events. A block that lands on another one is moved, and Nexus says so.
2. **To-dos and notes:** "move eggs to tomorrow", "rename eggs to milk", "take eggs off my list", "take a note: ...". A note goes into Athena.
3. **Progress:** level and XP, quests (and taking one), what is left on this week's revision plan, and questions to redo.
4. **All of it is read on the device** and never sent to the AI. A note's words are never read out, so Athena stays as private as before.

Consequences: a change saves at once, says what it did, and "undo that" takes it back for five minutes. When a name fits more than one thing Nexus asks which. "Cancel tomorrow" and "push it forward" are left alone, because they could mean too much or two opposite things.

## D-099: The Windows helper switches Vivaldi workspaces by voice
Date: 2026-12-24 · Status: the ask is Dan's; installing it on the PC waits for Dan's yes · Source: Dan ("would it be able to open workspaces in vivaldi?")
Options: a link type that Entelechy calls (any website could call it too, and Edge asks each time), a Workspace Rule in Vivaldi for each workspace (a lot of setting up), or the helper from [D-060](#d-060-a-small-windows-helper-brings-entelechy-to-the-front-on-hey-nexus) hearing it itself.
Decision: **the helper hears it itself.** "Hey Nexus, open my reading workspace" brings Vivaldi forward and picks the workspace in Vivaldi's own Quick Commands; "close the workspace" goes back to the tabs outside any workspace.

Consequences: nothing on the web can trigger it. It only types names from a list kept on the PC, never in this repo, and stops if another window comes to the front. It needs one run of the helper file. Vivaldi's F2 and Ctrl+Shift+1 shortcuts must be left as they are. Entelechy hears the same words when it is in front, so it waits a few seconds for Vivaldi to come forward and says nothing if it does, or that the helper isn't running if it doesn't. It has not been tried on a real PC yet.

## D-098: Nexus changes the revision Sheet and marks past papers by voice
Date: 2026-12-24 · Status: the ask is Dan's; the details are Claude's and open to change · Source: Dan ("I want it to be able to like add stuff to like the sheets in academy. past papers")
Decision:
1. **The Sheet:** "rate integration by parts a four", "add a note to vectors saying ...", "tick off proof on the sheet". Each saves at once to Google Sheets the way Academy's Sheet view does, and "undo that" takes it back. A note is added after what is there, never over it.
2. **Past papers:** "log maths paper 1 June 2023" logs the sitting, opens the paper and takes the marks as Dan says them: "question 1, four marks", "3a full marks", "skip 4". It says the running total, and the grade standard at the end ([D-096](#d-096-academy-brings-lost-marks-back-to-redo-and-shows-the-standard-a-paper-reached)).
3. **A paper that isn't in Academy opens ready to add,** with its subject, paper and series filled in. A total on its own isn't stored, because Academy works out weak topics from marks by question.
4. **All of it is read on the device.** The topic, the note and the marks as spoken are never sent to the AI.

Consequences: these save without a "confirm" step, unlike most records Nexus proposes, because each is one tap in Academy and can be undone. A mark can be corrected but not unentered, which was already so.

## D-097: Nexus opens and closes things, and listens without taking over the screen
Date: 2026-12-24 · Status: the asks are Dan's; the details are Claude's and open to change · Source: Dan ("i want it to be able to open and close things", "start like morning stretch and night and workout", "make nexus be able to listen to me without the screen")
Decision:
1. **Anything with a name can be opened by voice:** screens, tabs, panels, a subject, a skill's plan or notebook, a day in Chronos, and Dan's own books, notes, papers and projects. "Close it" goes back to where Dan was. Opening is only what a tap on a link does, so it can never change a record.
2. **"Start my morning stretch", "night stretch" and "my workout" start the routine in Athlete.** The workout is the one planned for that day; on a rest day the week is shown.
3. **"Hey Nexus" shows a small sign over the current screen, not the full screen.** The full screen opens when Dan asks for it, taps the sign, or has something to confirm or read.
4. **"Hey Nexus" keeps listening behind other windows on a computer,** for as long as the browser allows, still only on the device. Only one open copy of Entelechy listens at a time, so nothing is done twice.
5. **All of it is read on the device.** Names of books, notes and pages are never sent to the AI and never read out; Nexus says "There it is, sir."

What would make it wrong: the browser stopping the microphone behind other windows, which could not be tested away from Dan's PC. Then the Windows helper ([D-060](#d-060-a-small-windows-helper-brings-entelechy-to-the-front-on-hey-nexus)) stays the way in.
Consequences: Academy, Athlete and Chronos now have addresses for their tabs. The words are in `shared/src/nexus/places.ts`.

## D-000: Title
Date: YYYY-MM-DD · Status: approved | superseded by D-xxx
Decision: what was decided.
Options considered: A, B, C.
Reasoning: why.
Consequences: what this commits us to.
```

---

## D-096: Academy brings lost marks back to redo, and shows the standard a paper reached
Date: 2026-12-24 · Status: the ask is Dan's ("research if anything good would be good to add then add it only if it'll help me and I don't already have it"); the choice and details are Claude's and open to change
Decision:
1. **Redo.** Past-paper questions that lost marks come back on the Academy overview a week after the paper, then three weeks after Dan gets one right. Right twice and it is done; wrong and it returns in a week. Dan answers "Got it", "Not yet" or "Leave out", with Undo. Careless slips, skipped parts and papers with no date are left out. A question is ready three days before its exam and goes when the exam comes. Cockpit shows how many are due.
2. **The standard a paper reached.** A fully marked June 2022 to 2026 paper shows the grade its mark matched on the board's own figures for that paper, and the marks to the next grade. Boards call single-paper figures notional, so the app says "A standard", not "grade A", and says when a paper was untimed or sat with help.
3. **Neither changes anything else:** no XP, no effect on the paper's marks or the topic ranking ([D-041](#d-041-the-weak-topic-ranking-rules-provisionally)), and nothing sent to Nexus's AI.
Options considered: Redo (chosen); a flashcard deck (Anki does it, [D-013](#d-013-revision-in-entelechy-is-tracking-only-anki-and-past-papers-do-the-revising)); a predicted final grade (too few papers to be honest); more modules (Dan has 5 to 10 minutes a day).
Reasoning: Academy recorded where marks went but never brought the question back. Spacing is the best supported part: a [2025 review of maths learning](https://doi.org/10.1007/s10648-025-10035-1) found a small to medium gain (g = 0.28 across 27 studies, 0.24 within courses). The same review found the evidence for testing over restudying in maths inconclusive, so the gain should not be oversold. The one and three week gaps are Claude's judgement, not taken from a study.
What would make it wrong: a list too long to face. It shows five at a time and Dan can leave any out.
Consequences: narrows D-013's "no spaced-repetition scheduler of its own": Entelechy now schedules past-paper questions, and nothing else. Two new record kinds, `redo.done` and `redo.delete`. Boundaries need adding by hand each August. Sources: [AQA](https://www.aqa.org.uk/files/paCVKfw5La60f7r6i5pOHf/63cb28a7468d750e12f2f8859cba85fbf62213d3.pdf), [Pearson](https://qualifications.pearson.com/content/dam/pdf/Support/Grade-boundaries/A-level/grade-boundaries-june-2026-notional-component-gce.pdf) and [OCR](https://www.ocr.org.uk/Images/760861-as-and-a-level-grade-boundaries-june-2026.pdf), and the same documents for 2022 to 2025.

## D-095: Academy shows the revision plan and uses the ticks it already has
Date: 2026-12-24 · Status: built overnight at Claude's suggestion after Dan asked for more to be done; open to change · Source: Dan ("Wait I want u to do more")
Decision:
1. **A Revision plan panel at the top of Academy** shows one week at a time: topics and papers by subject, with the days they are planned for.
2. **The plan loads from a file and is kept as synced records**, like the weekly routine (D-068). It is Dan's own data, so it is never written in this repository.
3. **No second set of ticks.** Ticking an item ticks its topics in Academy (D-018), and a tick made anywhere else in that week or later counts. A past paper is done when a sitting is logged that week, or when Dan ticks it. Only items with no topics, such as coursework, have a tick of their own.
4. **On track means 80% of the topics due so far are ticked.** Only weeks already over count, and each topic counts once. The 80% is Claude's and provisional.
5. **Missed topics wait in a closed list** and are not pushed into the week, so a bad week doesn't pile up.

What would make it wrong: Dan revising without ticking, which would show them behind when they are not.
Consequences: "Revise next" (D-051) is unchanged and stays the guide to what is weakest. No XP comes from the plan, because ticks never earn any.

## D-094: Nexus follows a conversation on the device
Date: 2026-12-23 · Status: the ask is Dan's; the details are Claude's and open to change · Source: Dan ("how about we improve like the overall flow of nexus?"), after most short replies in sample conversations were found to go to the AI
Decision:
1. **Short replies are understood on the device,** at once and free: "and eggs" after a to-do, "the first one" after "Which one, sir?", "say that again", "no thanks", and anything said after "okay", "and" or "so".
2. **A proposal still waiting can be changed by voice:** sets, reps, weight, time, length or day. The corrected one takes the old one's place, and nothing is saved until Dan confirms it.
3. **Nexus says back what it is about to save** ("Four sets of 15 push-ups, ready to confirm, sir."), so a misheard number can be caught by ear.
4. **"Yes" and "no" reach the newest proposal still waiting,** even if Dan asked something else in between. If the AI has just asked a question, they answer that instead.
5. **"Thanks" and "okay" end the conversation.**
6. **A weekday in something already done is the last one:** "log 20 push-ups on Tuesday" used to be saved as today.

What would make it wrong: a short reply taken for the wrong thing. Each needs the whole phrase to fit; anything else still goes to the AI.
Consequences: fewer requests to the AI, so the £2 cap lasts longer. To-dos, the timer and sleep are still never sent to it.

## D-093: Nexus keeps listening through a conversation, and puts itself away
Date: 2026-12-23 · Status: the ask is Dan's; the details are Claude's and open to change · Source: Dan ("how about we improve like the overall flow of nexus?", "yh doesnet hear after it finishes speaking")
Decision:
1. **One microphone for the whole conversation.** Where "Hey Nexus" is on, its on-device microphone stays open while Nexus thinks and speaks, and takes the reply. Before, it was closed and a second one opened after every reply. Elsewhere, Nexus opens the microphone after it speaks and reopens it if the browser closes it early, for 20 seconds.
2. **Dan can cut in.** "Stop", "Hey Nexus" or a tap on the core stops Nexus talking, and it listens.
3. **Nexus closes itself** after 20 quiet seconds or "that's all", unless something on screen still needs Dan, such as a record to confirm.
4. **Less waiting.** A phrase counts as finished after 1.5 seconds without a new word, or half a second for answers such as "yes". If the AI has said nothing after 1.5 seconds, Nexus says "One moment, sir."
5. **Corrections work.** What Nexus has just proposed is sent with the next question to the AI, so "make it four sets" makes sense. To-dos, the timer and sleep are still not sent.
6. **Repeated lines are kept on the device** (the last 200 short ones), so they play at once and cost no credits.

What would make it wrong: Nexus could hear itself through the speakers. Words that match the line it is saying are ignored, but this has only been checked with a stand-in microphone.
Consequences: the microphone is on while Nexus speaks, on devices where "Hey Nexus" is on. That sound still stays on the device.

## D-092: Recorded talks get feedback, and strengths and weaknesses are counted
Date: 2026-12-23 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan ("yh feedback of speaking", "I want it to show what i did well what i could improve on and what my strengths and weaknesses r")
Decision:
1. **Skills > Public speaking records a talk** of up to 10 minutes, or takes a recording Dan already has. He scores it himself before seeing any feedback.
2. **ElevenLabs' Scribe v2 turns it into text**, told to keep fillers. The recording is not stored by Entelechy's server and stays on the device that made it.
3. **Pace, fillers and pauses are counted by Entelechy** from the timed words, against the roadmap's targets (120 to 160 words a minute, under 5 fillers a minute). The limits for pauses are Claude's.
4. **Claude Sonnet 5.5 judges the opening, structure, clarity, story and ending** from the transcript, within Nexus's £2 a month (D-021). Each point quotes Dan's words; a quote he didn't say is dropped. It can't hear him, so it says nothing about his voice.
5. **Strengths and weaknesses** are worked out from the marks of the last six talks, once an area has been marked in three. The AI is not asked for them.
6. **The transcript and feedback are ordinary records:** synced and in the export. Nexus does not read them.
7. **10,000 voice credits a month are kept back** for Nexus's voice (D-091): a talk that could take the month below that is not transcribed. The most it could use is shown first, counted at the highest rate seen (330 credits a minute).
8. **A radar shows all eight areas** from the first talk with feedback (Dan, 2026-12-23: "maybe make like this for public speaking", with a picture of the football radar). It is the same scope as Athlete's, over the last six talks, with the six before as a dashed line. It says Weak, OK or Strong rather than a score out of 100, because three marks can't support one. An area never marked is left empty.

Options considered: transcribing on the device (free and private, but Whisper [tends to leave fillers out](https://arxiv.org/html/2408.16589v1), which defeats the purpose, and the version trained to keep them is too big for a phone); sending the sound itself to an AI (would judge tone, but needs another provider); counting only (free of AI, but can't say whether a talk made sense).
Cost: ElevenLabs lists the API at [$0.20 an hour](https://elevenlabs.io/pricing/api). Its own app charged 69 credits for a 12.5 second test on 23 December, which would be about 1,650 credits for 5 minutes. Which rate the key is charged is not known until the first real recording. Claude's part is estimated at 1p to 3p a talk.
What would make it wrong: missed ums. In that test, made with a computer voice, 5 of 6 were kept.
Consequences: what Dan says in a talk reaches ElevenLabs, which may keep it in the account's history, and Anthropic.

## D-091: Nexus speaks with a paid ElevenLabs voice, and falls back to the free one
Date: 2026-12-23 · Status: the service, plan and voice are Dan's choice; the details are Claude's and open to change · Source: Dan ("i want more natural voices like a human is speaking", "yh ill pay 1 dollar for first month", "bought it i like this")
Decision:
1. **ElevenLabs Starter** ($1 for the first month, then $6) speaks Nexus's replies, briefings and the weekly review. The voice is "Jarvis" from its Voice Library.
2. **No copies of actors.** ElevenLabs only lets people share a [verified clone of their own voice](https://elevenlabs.io/docs/help-center/product/voices/voice-cloning/can-i-create-a-professional-voice-clone-of-someone-elses-voice), so this is its uploader's own voice in that style.
3. **The key is a Worker secret** (`ELEVENLABS_API_KEY`) and never reaches a device or this repository. Only paired devices can ask for speech.
4. **Only the words to be spoken are sent.** What Dan says is not, and nor are his records.
5. **Made to last:** the cheapest model (Flash v2.5), and lines already paid for are kept in D1 (up to 40 MB, two months unused) so repeats are free. Settings shows the credits left.
6. **The free voice takes over** when the credits run out, or a line fails or takes over 3 seconds. Picking a free voice in Settings turns the paid one off on that device.

Options considered: the browser's voices (free, but not natural enough for Dan); open voices run by Entelechy (needs a computer that is always on, or a large download on each device); ElevenLabs' George and Daniel (they [stop on 31 December 2026](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices)).
What would make it wrong: the voice may carry a credit multiplier set by its owner, which would use the month up faster. Checked against a stand-in only, so the first real lines need listening to.
Consequences: names, times and to-dos in Nexus's replies reach ElevenLabs, which may keep them in the account's history.

## D-090: Nexus does everyday actions at once when asked aloud
Date: 2026-12-23 · Status: built on Dan's request ("let nexus do more by voice"); the details are Claude's and open to change
Decision:
1. **Done at once, with no Confirm button:** adding, ticking and reading to-dos; starting, pausing, resuming and stopping the focus timer; the sleep button. Each does only what one tap in the app does.
2. **"Undo that"** takes the last one back for five minutes. A stopped session and a finished sleep can't be reopened this way.
3. **"Yes"** confirms a proposal on screen and "no" drops it. Everything else Nexus logs or plans still waits for that (D-057).
4. **Read on the device only.** Core acts when it understands every word. The AI can't do these, and to-dos, the running timer and sleep are not sent to it.
5. **When unsure, Nexus asks or refuses:** two to-dos that fit, a session running for over three hours, or a sleep button left on for over 14 hours.

Options considered: a Confirm button for these too (needs a hand, which defeats speaking); letting the AI do them (costs money, and a misread would act).
What would make it wrong: speech recognition mishearing a to-do. Nexus says back what it did, and "undo that" removes it.
Consequences: "remind me to..." makes a to-do, and Nexus says it won't sound an alarm.

## D-089: Each subject is an activity, in one list
Date: 2026-12-23 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan ("theres repeats of FM - further maths M - maths [and] CS is [comp] science", "even repeats of piano", "just move everything here into [activities]")
Decision:
1. **Sanctuary has one list, Subjects and activities.** The "Working on" row is gone. Maths, Further Maths and Computer Science sit in the list beside Chess, Piano and the rest, in Chronos too.
2. **An activity Dan named FM, M or CS (or another usual name) is that subject.** Its sessions, blocks and routine slots are read as the subject everywhere, and the short name leaves the pickers. Nothing recorded is rewritten or deleted.
3. **Past paper still takes a subject:** tap both. A subject can still change while the timer runs, or later in the session log, and that correction wins.
4. **Subjects can't be renamed or deleted,** because Academy's topics and papers depend on them.

Options considered: renaming and deleting Dan's own activities (loses the link to time already logged); rewriting old records (a changed block looks as if it was planned late, so it could stop counting as a plan kept).
Consequences: time under a short name now counts as revision in that subject, whatever kind the old activity was. Google Calendar titles of those blocks change to the full name.

## D-088: Notebook pages are edited where they are read, and hold pictures
Date: 2026-12-23 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan ("let me edit pages without like clicking edit like in obsidian let me also like be able to paste images", "for all like skills", "maybe u should add images aswelll in the roadmap")
Decision:
1. **No Edit button.** Click anywhere on a page in any skill's notebook and type. Formatting stays visible, and a mark such as `**` shows only while the caret is in it. Pages are still plain Markdown, so nothing Dan wrote changes.
2. **The editor is CodeMirror 6** (MIT, the one Obsidian uses). It is a library inside React, not a new framework, and loads only when a page is opened (95 KB compressed).
3. **Pictures are pasted, dropped or chosen from a file.** Each is shrunk to about 1 MB at most, saved on the device first, then copied to the server's own D1 table for Dan's other devices. Only paired devices can fetch them. They are included in the export file. Practice photos and recordings still stay on their device.
4. **A link to a position on Lichess's analysis board draws that board** on the page, so the chess roadmap has pictures without any files.

Options considered: a text box beside a preview (still two views); an editor written here (typing on phones is hard to get right); a rich-text editor such as TipTap (it stores its own format, so pages would stop being plain text). For pictures: keeping them on one device (Dan uses a PC and an iPhone); Cloudflare R2 (a new service that needs Dan to turn it on).
What would make this wrong: D1's free database stops at 500 MB ([limits](https://developers.cloudflare.com/d1/platform/limits/), read 23 December 2026). Pictures stop at 300 MB, roughly 600 or more, so records always have room. Past that, R2 is the next step.
Consequences: a deleted picture leaves the page but stays on the server, as records do. Tables are edited as text with `|` between cells.

## D-087: Every skill has a notebook, and Philosophy is the fifth skill
Date: 2026-12-23 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan ("research … and build a public speaking roadmap", "I also want you to build a philosopgy roadmap aswell in skills im interested in it")
Decision:
1. **The notebook of [D-085](#d-085-the-chess-skill-gets-a-free-notebook-a-roadmap-and-games-read-from-chesscom-and-lichess) is in every skill.** Each has its own sections, and its links stay within it. Dan's own notes come in as `.md` files on his device, never through this repository.
2. **Public speaking and Philosophy each offer a researched roadmap,** added with one button and Dan's to change, as with chess.
3. **Philosophy is a skill like the rest:** a 12-step starter plan, practice on the shared timer (30 minutes), and its time in XP, Sanctuary and Observatory. It is a new built-in activity. If Dan already has one of that name, his is used.
4. **Added 23 December: piano and electronics have roadmaps too** (Dan: "roadmap for piano and electronics"), built around what Dan already learns from: Adult Piano Adventures with Piano Marvel, and Paul McWhorter's Arduino tutorials with a kit. Both notebooks gain a Roadmap section. The electronics starter plan now follows the lessons, so the plan and the roadmap agree. Stages, tests and the choice of core lessons are Claude's.

Options considered: one notebook shared by all skills (page names would clash, and each skill's pages would be harder to find); letting Dan make skills of his own (each skill has its own picture, page and plan, so this needs its own design).
Consequences: `notebook.section` and `notebook.page` records name their skill, and one without is chess.

## D-086: Dan logs sleep with a button
Date: 2026-12-23 · Status: approved in outline (Dan: "i dont have a sleep tracker we can just build one in entelechy where i click when i sleep and click when im awake"); the details are Claude's and open to change
Decision:
1. **Cockpit has a Sleep row.** One tap on "Going to sleep", one on "I'm awake". Either tap can be on either device, once both have synced.
2. **Forgotten taps can be put right.** Any sleep can be added, corrected or deleted. After 14 hours asleep, Cockpit asks when Dan woke instead of counting the time.
3. **Logged sleep fills the 168-hour week and a weekly chart in Observatory's Body screen.** It replaces any iPhone sleep for the same night.
4. **The iPhone Shortcut sends steps only.** D-084's sleep and heart rate need something Dan wears. The Worker still accepts them.
5. **Sleep earns no XP, and Nexus doesn't see it** (Q19, Q89).

Options considered: the iPhone's own Sleep schedule ("in bed" times only, and another thing to set up); a sleep activity on the focus timer (it would count as focus, and trip the three-hour check).
What would make this wrong: a tap records when Dan lies down, not when he falls asleep, so totals run a little long.

## D-085: The chess skill gets a free notebook, a roadmap, and games read from Chess.com and Lichess
Date: 2026-12-23 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan ("chess sync. also I want the chess like skill to be like structured kinda like this … where i can make notes on openings etc like in obsidian and like also begging mid and end games", "i want freedom", "there were like these roadmaps I wnt you to research and create the best one", with screenshots of Euly)
Decision:
1. **A notebook inside the chess skill.** It starts with Roadmap, Openings, Middlegames, Endgames, Tactics and patterns, Repertoire and Game reviews. Dan can add, rename, move and delete sections. A page needs no title or section and saves by itself.
2. **Pages link with `[[double brackets]]`,** as in Obsidian. A link to a page that doesn't exist makes it, each page lists what links to it, and renaming a page updates its links. Headings, bold, lists, tick boxes, tables and highlights are plain Markdown text, and `.md` files can be added.
3. **The researched roadmap is an offer.** One button adds its pages. After that they are Dan's own, and an app update never changes them. A page name Dan already uses is left alone.
4. **Games and ratings are read automatically** once Dan types a username in the app: when Skills opens, at most every 30 minutes, or on request. This replaces logging ratings by hand (D-082, point 5), which still works.
5. **The device asks the sites directly.** Both have public, read-only addresses, so there is no password or key. The username is a private synced record, never in this repository. The first read covers 90 days, up to 300 games.
6. **A game has one identity made from its address,** so two devices never store it twice. Dan's edits win over what the site says, and a deleted game stays deleted.

Options considered: reading games through the Worker (more to run, no gain); fixed fields for each opening (Dan asked for freedom); a separate Obsidian vault (not searchable or linked to games here).
What would make it wrong: either site blocking requests from other web pages, which could not be tried from the build machine.
Consequences: new record kinds `game.import`, `chess.account`, `notebook.section` and `notebook.page` in shared/src/skills.ts. Puzzles are still logged by hand, and variants such as Chess960 are left out. Deleting a section keeps its pages.

## D-084: Sleep, steps and resting heart rate come from an iPhone Shortcut
Date: 2026-12-23 · Status: built on Dan's request ("health"); the details are Claude's and open to change · Source: Dan, from a list that described it as an iPhone Shortcut filling in the 168-hour week
Decision:
1. **A Shortcut Dan builds once reads Apple Health and posts it to the Worker.** It costs nothing and needs no app of our own.
2. **It runs when Dan opens a chosen app,** not at a set time. Apple closes health data ten minutes after the iPhone locks ([Platform Security](https://support.apple.com/guide/security/sec88be9900f/web)), so a timed run often finds nothing. Each run sends the last few days again, so a missed one is caught up.
3. **The Shortcut has its own key.** It can add health samples and do nothing else. Only its hash is stored. Dan makes, replaces or turns it off in Device and data.
4. **One record per day for each of sleep, steps and resting heart rate.** Sleep keeps its stages when a watch records them. Resting heart rate is used because it gives one meaningful figure a day; raw readings run to hundreds.
5. **The 168-hour week shows sleep.** Timed sessions win where they overlap. A night where the iPhone only knows Dan was in bed is shown as "In bed", not as sleep.
6. **Nexus does not see health data,** and it earns no XP (Q19).

Options considered: a native iPhone app (about £79 a year, Q36); a paid export app (another company handles the data); importing Apple's full export by hand (large, and stale at once).
What would make this wrong: Apple changing Shortcuts, or the Shortcut failing quietly. The panel shows when the iPhone was last heard from.
Consequences: Health data is stored on Dan's Worker and paired devices, and is in his export, like every other record. Screens beyond the 168-hour week wait for their design. Not yet tried on a real iPhone.

## D-083: Nexus answers study and Skills questions, and follows a conversation
Date: 2026-12-23 · Status: built on Dan's request ("smarter nexus"); the details are Claude's and open to change
Decision:
1. **Study time on the device.** "How much maths did I do this week?", "what did I study yesterday?" and "am I studying more than last week?" are answered from the same figures as Observatory's graphs (D-081). Study and practice are given apart. "Maths" also mentions Further Maths, and time with no subject set. A comparison with last week stops at the same moment last week.
2. **Skills on the device.** How a skill is going, its step, what to practise next and the latest chess rating.
3. **Follow-ups.** "And last week?", "what about chess?" and "and tomorrow?" change one thing about the last question. This lasts five minutes and is kept in memory only.
4. **What the AI provider may now see (adds to D-061):** focus minutes by subject, each skill's step with its goal and test, the latest chess ratings, and up to three earlier turns of the same conversation. Commands Core handled, such as saving a quote, are never among those turns.
5. **Still private from Nexus's AI:** Skills session notes, pieces, projects, talks, game mistakes and any chess notebook; everything in Athena (D-078); health.

Options considered: sending every question to the AI (costs money and can get sums wrong); device only (odd phrasings would get "I can't see that").
What would make it wrong: Core misreading a question. It answers only when it understands every word, and otherwise passes it on.
Consequences: workouts and stretches are left out of timer answers, because most are logged without the timer.

## D-082: Skills holds practice for piano, chess, electronics and public speaking
Date: 2026-12-23 · Status: built on Dan's request ("i reallly like the designs"); the details are Claude's and open to change · Source: ChatGPT's Skills pictures and specification, sent by Dan
Decision:
1. **Skills is a module in the Development group.** Home shows each skill's level, tests passed, this week's practice and one next task. Each skill has its own page, a plan and a practice timer.
2. **Plans are the tracks of [D-072](#d-072-chronos-shows-a-week-by-week-skill-plan).** A plan from Dan's routine file shows here. A skill without one offers a 12-step starter plan, which Dan's own plan of the same name replaces. The label says "Step", not "Week", because a retried step takes more than a week.
3. **Practice is an ordinary focus session.** It uses the shared timer, so it counts in XP, Sanctuary and Observatory. A `skill.session` record adds the skill, the step and a note for next time. Electronics and Public speaking are new built-in activities.
4. **Finishing never means passing.** A test is logged on its own. A retry is kept and the step stays open. Passing earns no extra XP.
5. **Chess ratings are logged by hand,** and each platform and time control is charted apart (Q87).
6. **Recordings and photos stay on the device** they were made on (Q88), and the screen says so. Everything else syncs and is in the export.

Options considered: a second timer inside Skills (two totals that disagree); syncing audio and photos (the free database is not built for files, and the recordings are private); 12 fixed weeks (wrong after the first retry).
What would make it wrong: Dan logging nothing after practice, or expecting a recording made on the iPhone to be on the PC.
Consequences: this is Forge's successor. New record kinds are listed in shared/src/skills.ts. An older copy of the app keeps records it can't read until it updates.

## D-081: Observatory gets study graphs, and Sanctuary records the subject
Date: 2026-12-23 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan ("i want graphs for how much i srtuided like this . want a heatmap aswell . and also 168 hour thin like that", with four screenshots of Euly's charts)
Decision:
1. **A Graphs screen in Observatory:** a year of days, each day's sessions, where the focus went, the 168-hour week and hours by month. The year also opens the Overview.
2. **They draw from the first session.** The minimums in [D-076](#d-076-observatory-shows-patterns-with-their-evidence-and-takes-in-the-weekly-review) stay for its claims; a graph of recorded time claims nothing.
3. **Sanctuary offers the subject or practice**, one tap and optional. Practice (chess, piano or any practice activity) is the session's activity, as before. For a school subject, a new `timer.subject` record holds it, so it can change while the timer runs or later, in the session log. Without one, the Chronos block at that time still decides.
4. **A day runs from 04:00 to 04:00** here, as in Sanctuary.
5. **Sleep is not shown.** Entelechy doesn't record it, so those hours count as untracked, and the panel says so.

Options considered: the subject on the timer's start event (could not be corrected later); one activity for each subject, as in Euly (loses revision against past papers).
Consequences: gym, stretches and reading are timed but are not focus; they appear only in the 168-hour week. Sleep would need its own record and decision.

## D-080: Athena gets a writing desk, drawn covers, a star map and quotes on stage
Date: 2026-12-23 · Status: built on Dan's request; Dan asked for points 1 to 3, the rest is Claude's and open to change · Source: Dan, after using Athena ("I feel like we can make athena better and look cooler", "the title should be more distinct", "delete quote and detail section", "make quotes cooler"), with a picture of Euly's quotes as inspiration
Decision:
1. **Notes is a desk.** The list is on the left and the open note is on the right, ready to write in. A phone shows one at a time. Titles are large, and lines stop at a comfortable width. It shows no quotes: Dan wants those only in Cockpit and on the Quotes page. Notes not linked to a book or article are grouped as "Other notes".
2. **The Quote and Details buttons are gone from notes.** A small ⋯ menu holds the book, chapter, folder, type and delete.
3. **Quotes have a colour for each section.** One quote is on stage in large type and can be shuffled. The rest are cards with the author first and quick buttons. Cockpit's quote stays random (D-078).
4. **Covers are drawn, not fetched.** Each book and article gets its own artwork and colour, worked out from its ID, so nothing is sent to another site.
5. **Home has a star map.** A star is a book, the dots round it are what Dan has written, and a line joins books in the same folder. It is drawn as a small galaxy. It sweeps into place when Home opens, leans towards the mouse, and a new book or note flies in. Dan asked for it to move and look cooler; it still rests on a still screen, because endless movement made the app lag (D-071).
6. **Every picker has a visible label,** and Quick Add can make a new book or article on the spot.
Options considered: a preview beside the list that opens a separate page (one more click to write); real covers from Open Library (still open, Q85).
What would make it wrong: the star map being pretty but never used, or the desk feeling cramped with long lists.
Consequences: nothing about stored data changed. The covers do not move and the star map comes to rest, in line with the rule on endless animations (D-071).

## D-079: The repository is public again
Date: 2026-12-23 · Status: approved (Dan made it public and chose "Stay public as it is") · Supersedes D-035
Decision: The repository is public.
Options considered: private again once waiting updates were live; public with Dan's timetable removed from the current files; public as it is.
Reasoning: The private repository's checks and deploys stopped when GitHub refused to start them over billing. Checks on standard runners are free for public repositories.
Consequences: Anyone can read the plans, times and full history here. No keys turned up in a pattern search of the history on 23 December. The rule against committing personal data, exports, keys or tokens matters more now; Dan's own routine file and photos stay out.

## D-078: Athena is a free-form library for notes, characters, articles and quotes
Date: 2026-12-22 · Status: built on Dan's request; Dan set points 1, 5 and 6, the rest is Claude's and open to change · Source: Dan ("I just want to make notes on books analyze characters and notes on substack articles. I want to have freedom with it"), ChatGPT's specification and mock-ups · Research: [R13](research/R13-athena.md)
Decision:
1. **Four things to write or save:** notes, characters, quotes, and the books and articles they come from. Nothing needs a book, a folder or a title first.
2. **One place each, joined by links.** An entry can point to a source and a chapter. Folders are optional and one level deep. A source's folder also covers its entries, unless an entry has its own.
3. **Reading time uses the Sanctuary timer** with a built-in "Reading" activity. It earns the usual focus XP. Saving books, notes or quotes earns none.
4. **Deleting a book keeps the writing about it.**
5. **Cockpit's quote is random** each time Cockpit opens, with no preview. It comes from Athena, which replaces the separate quote list (D-020).
6. **Nexus can save a quote** once Dan confirms it.
7. **Nexus cannot read Athena.** Notes, characters and quotes are never sent to the AI, unless Dan decides otherwise (Q84).
8. **Goodreads and MyAnimeList keep the backlog.** Athena holds what Dan is reading and writing about.
Options considered: a fixed form for every book (more consistent, but Dan asked for freedom); folders inside folders (more places to lose things); a separate reading timer (two kinds of focus time to keep in step).
Trade-offs: notes are plain text and covers are coloured tiles for now (Q85, Q86). Chapters are numbered straight through, so a book that restarts in each part has to be counted on.
What would make it wrong: Dan writing long pieces that need headings and formatting, or most notes ending up unfiled and hard to find.
Consequences: old saved quotes still appear. `quote.create` is read but no longer written.

## D-077: Nexus's briefing includes the weekly routine once a day is copied
Date: 2026-12-22 · Status: built on Dan's request (item 6 of the list Dan agreed on 22 December); the details below are Claude's choices for Dan to change
Decision:
1. **What it says.** The morning briefing names that day's training by its session, lessons, and practice such as piano, then counts the study sessions. The two daily stretches are left out because they never change. Lessons also show up in "what's next?", the 10-minute heads-up and the evening look at tomorrow.
2. **When the routine counts.** Only on a day Dan has copied it to: at least half of that weekday's activity slots are on the Chronos plan at their own times. The template alone is never read out.
3. **Lessons** are the plain slots with "lesson" in their name. One is dropped when anything else is planned at that time.
4. Everything is worked out on the device. Nothing new is sent to the AI provider.
Options considered: a start date in the panel (needs setting again after every holiday); a list of term dates (someone has to keep it right); copying the day as the signal (chosen, no upkeep).
What would make it wrong: copying a full week in half-term would announce its lessons, and a lesson slot without "lesson" in its name is not mentioned.
Consequences: before a week is copied, the briefing sounds as it did.

## D-076: Observatory shows patterns with their evidence, and takes in the weekly review
Date: 2026-12-22 · Status: built from ChatGPT's design and spec, which Dan sent; the details marked below are Claude's choices for Dan to change · Source: Dan in the project chat, with ChatGPT's "Observatory-PC-iPhone" pictures and spec (not kept in this repository)
Decision:
1. **One module, five screens.** Overview, Study, Focus, Body and Weekly review, in a new Intelligence group. The separate Weekly review page moves inside it with all its panels; its old address still works.
2. **Evidence first.** Every finding shows its period, its sample and one next step. It says what went together, never what caused what, and a busy time of day is never called good concentration.
3. **Minimums before a claim.** Two papers for a score line, three for a topic ranking, five logged days for a time of day, and four study days each with and without training. Below that it shows what is known and what is missing.
4. **Suggestions are only drafts.** Next week's plan offers up to three blocks. They open as drafts in Chronos, and nothing is planned until Dan saves it there.
5. Nothing is stored: `shared/src/observatory.ts` works everything out from existing records.

Claude's choices, where the spec left room or differed from an earlier rule: a sitting with skipped questions still counts when at least half the marks were attempted, with the skipped parts left out (D-033); daily focus counts a session on the day it started, as on Cockpit, and only the heatmap splits at midnight; this week's plan counts only up to now; days before the first Athlete log are not called days without training, and today is left out of that comparison until it is over; easy runs and intervals count as runs, and foam rolling as a stretch; suggestions go in a block already planned, then a matching slot in the weekly routine (D-068), then a free gap. Google events are not checked until Chronos shows the day. The weekly review follows the same rule as the other screens: activities of the kind "other", such as Gym and stretches, are timed but not counted as focus.
Options considered: a second review page beside the first (two answers to the same question); an AI-written summary (costs money, and can state things the records do not show).
What would make it wrong: the timer does not record a subject, so revision by subject depends on Chronos blocks. If most time shows as unassigned, Sanctuary should ask for the subject.
Consequences: Observatory arrives before the date in [PROJECT_BRIEF.md](PROJECT_BRIEF.md). New modules can add a finding with its own minimum.

## D-075: The focus timer alerts when time is up, even on a locked iPhone
Date: 2026-12-22 · Status: built on Dan's request; the details are Claude's and open to change · Source: item 4 of the build list Dan agreed in the project chat
Decision:
1. **What rings.** A planned session reaching its length, and a Pomodoro round and its break ending. A stopwatch never rings. Pauses are left out, and a planned session still runs on until Dan finishes it.
2. **How.** Three soft bells and a notification, each with its own switch under the timer, kept per device. Entelechy asks for notification permission the first time a planned session is started.
3. **Only the device running the timer** is alerted.
4. **A sleeping app** cannot ring by itself, so the device also tells the Worker the time. A cron run each minute waits for the exact second and sends a Web Push. The push is empty: the device's own service worker supplies the words, so the activity never leaves the device. The Worker only calls Apple's, Google's, Microsoft's and Mozilla's push services.

Options considered: alerts only while the app is awake (simple, but silent on a locked iPhone); a cron with D1 (used); Durable Object alarms (exact without waiting, but a new storage product to run); a paid push service (cost, and another company told when Dan studies).
Reasoning: stays inside the approved stack ([D-048](#d-048-the-tech-stack)) and the free tier: 1,440 short cron runs a day. The signing key is made by the Worker and kept in D1, so Dan has nothing to set up.
Consequences: on an iPhone, notifications need the Home Screen app, and a pause made offline cannot cancel a push already planned. The iPhone's silent switch may mute the bells but not the notification. Nexus's own notifications ([D-017](#d-017-nexus-never-reads-the-journal-may-send-notifications-and-may-use-a-small-paid-model)) can later use the same route.

## D-074: Nexus reads Dan's planner pages, To Do list included
Date: 2026-12-22 · Status: built on Dan's request; the details below are Claude's choices for Dan to change · Source: Dan ("Here is what I would upload to nexus you can probably train nexus to read it", with six photos, which are not kept in this repository)
Decision:
1. **Instructions, not training.** The model is told how Dan's planner is laid out: one dated page a day, day/month dates, his time ranges and shorthand, crossings-out, and the facing page that is often half in shot.
2. **To-dos come too.** Unticked items go on that day's list in Chronos (D-065). Ticked ones are left out. Crossed ones are offered and marked, because what Dan's cross means is not confirmed. An old page's list is never added, since unfinished to-dos would land on today.
3. **Entries and to-dos link up.** An entry named like one of that day's to-dos becomes a block for that to-do instead of a new activity.
4. **Past pages are kept.** Entries with a written date that is over are shown and marked rather than left out. This changes D-067.
5. **Missing end times.** An entry with only a start time runs until the next entry, or its usual length if that is shorter.
6. Today's priorities are ignored, because the top three was dropped (D-022).
Options considered: fine-tuning a model (not offered for this model, and six pages is far too few); sending example pages with every photo (likely more accurate, but each adds about 1p to every photo and sends old personal pages again and again).
What would make it wrong: the model misreading Dan's handwriting. The instructions were written from the six pages but have not been run on the live model.
Consequences: a full page takes longer to read, so the Worker waits up to three minutes and does not retry, which would be charged twice.

## D-071: The current look stays, with a robotic layer of motion on top
Date: 2026-12-22 · Status: approved (Dan, on seeing the pictures: "yh it can go live")

Decision:
1. **The V1 HUD look stays.** A full redraw was shown to Dan the same day and turned down: "I like the old one better but I like how clean this design looks". Only movement, small machine details and shared finishes are added, all in `app/src/styles/machine.css`.
2. **What moves.** The dial has a turning spiral at its centre (Dan asked for it in place of the first version's iris blades, 2026-12-22) and a gold hand for the seconds. The level badge, Sanctuary dial and Odyssey emblem have clamps that turn, settle and hold. Two doors open between modules, then panels lock into place.
3. **One finish.** Page titles use the same lettering in every module, and tabs share one style.
4. **Smooth by rule.** Movement uses transform and opacity only, nothing flickers or steps, and everything rests off screen, in the background and under Nexus. Screens also come to rest: only the Cockpit dial, the Odyssey emblem and a running timer keep moving, because one small endless effect makes the whole window redraw (Dan, the same evening: "animations r kinda laggy"). A device that drops frames on two module changes in a row gets a lighter mode until the app is reopened. Reduce Motion still turns it all off.

Options considered: the full redraw (cleaner, but no longer the app Dan likes); leaving the look alone and only speeding it up (does not answer "more futuristic and robotic").

Consequences: extends [D-049](#d-049-the-v1-design-handoff-is-the-screen-reference). New screens keep the V1 panels and get this layer without extra work.

## D-073: New stretch routines, a workout for every training day, and Sunday recovery
Date: 2026-12-22 · Status: approved (Dan: "make stretch night and morning 15 mins each … u can make it 10 … Wipe out all the workouts and make some for each day. I want to build muscle get stronger prevent injuries … knees hips adductors"; "I also want like a recovery routine … sunday. I have foam rollers and resistance bands") · Source: Dan in the project chat; details are Claude's recommendation from [R11](research/R11-hybrid-athlete.md)
Decision: Morning stretch 10:00 (mostly moving, short 30 s holds) and night stretch 15:00 (longer holds), both whole-body and keeping the best of Dan's own lists; routines saved before 23:00 on 22 December are cleared again. The sessions are rewritten for muscle, strength and injury prevention at home with bands: Mon Football armour (hamstrings, groin, hips, shins), Tue Upper body A, Wed Speed and power, Thu Legs (strength, knees and hips), Fri Upper body B with groin and core, Sat easy run, Sun football then a 25-minute foam roller and mobility recovery at 16:00. Days and times are unchanged from [D-070](#d-070-athletes-routines-and-sessions-are-fitted-to-dans-week) except the new Sunday slot, which is in the weekly routine.
Reasoning: about 10 hard sets per muscle a week builds muscle; each muscle group is trained twice; Nordics and Copenhagens twice a week; legs-hard days stay apart from speed and Sunday football. A longer morning stretch would cut into 06:05 training, and long holds suit the evening.
Consequences: Supersedes D-070's session contents and stretch routines. Past logs, streaks and XP are untouched. A football day can now carry a session (recovery).

## D-072: Chronos shows a week-by-week skill plan
Date: 2026-12-22 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan sent a 12-week piano, electronics and chess plan written with ChatGPT
Decision: A Skill plan panel under the weekly routine shows one card per track with this step's goal, exact practice, resource and test. Dan presses "I passed the test" himself. A step that is not passed stays; after a pass, the next step opens on the following Monday. Each track moves on its own. One light week (mocks) can be moved to any week of the plan or removed, and its step is optional. The plan loads in the same file as the routine.
Options considered: follow the calendar strictly, so week 5 shows in week 5 whatever happened; move on only when a test is passed (used); add the steps as to-dos.
Reasoning: Dan's plan says to carry work forward and never double up. Following the calendar would skip work he has not learnt; to-dos would pile up.
Consequences: New records `track.set` (a whole track, latest wins) and `track.result`. A plan can finish later than its last week, which matters near exams: from the end of March the hobbies should shrink. Passing earns no XP yet ([Q82](OPEN_QUESTIONS.md)). Extends [D-068](#d-068-chronos-keeps-a-weekly-routine-as-a-template).

## D-070: Athlete's routines and sessions are fitted to Dan's week
Date: 2026-12-22 · Status: approved (Dan: "delete all the stretches and workouts in athlete rn. Then add the ones u reccomend and like what day i should do them") · Source: Dan in the project chat; details are Claude's recommendation from [R11](research/R11-hybrid-athlete.md)
Decision: One recommended whole-body morning routine (7:35, moving) and one whole-body night routine (14:45, slow holds, including quads, at Dan's ask) replace the Original, Athlete and Hybrid presets and the starter routines; routines saved before 19:00 on 22 December 2026 are ignored. Sessions are pinned to Dan's own routine: Mon injury prevention, Tue upper body, Wed speed (all 06:05, 20 min), Thu Strength A and Fri Strength B (06:05–07:00, 50 min), Sat easy run after work, Sun football; Monday football at 15:45 stays. Exam weeks: Mon prevention, Thu minimum dose, Sat easy run. Two new sessions (Football armour, Upper body); speed trimmed to 20 min; intervals moved to the holidays.
Reasoning: Dan asked for one set of recommendations with days. His routine gives 20 minutes on Monday to Wednesday and about 55 on Thursday and Friday. Two football sessions already supply the hard running, so legs-hard and legs-easy days alternate, speed follows two legs-easy days, and Saturday stays easy before Sunday football. The slots match the weekly routine panel in Chronos (D-068).
Consequences: Supersedes D-063's rotation and Hybrid presets. Past logs, streaks and XP are untouched. Dan can still edit either routine; "Recommended" reloads it. Speed is only blocked after legs-hard sessions (strength, speed, intervals, minimum dose, matches), not after upper body or prevention.

## D-069: The revision Sheet can be edited inside Academy
Date: 2026-12-22 · Status: built on Dan's request ("so you can change like google sheets on entelechy aswell") · Source: project chat
Decision: Academy gets a Sheet view: Dan's revision Sheet as a table, one subject at a time, with Last Reviewed, Difficulty, # of Reviews and Notes editable. Days and progress are worked out. A ✓ on each row sets today's date and adds 1 review. Topics, Refs and the Sheet's layout are changed in Google Sheets only.
Options considered: A, a table of our own that saves each cell to the Sheet; B, Google's own editor embedded in a frame (Google does not offer one that takes edits this way, and it would not match the app); C, moving difficulty and notes into Entelechy records (works offline, but makes two copies of data that only the Sheet needs).
Reasoning: The Sheet stays the only home for difficulty and notes, so nothing has to be merged. An edit carries what was on screen, and the Worker refuses it if that cell has changed in the Sheet since.
Consequences: Widens D-064: "Entelechy writes no other cell" now applies to the automatic sync only; Dan's own edits also reach Difficulty and Notes. Clearing a date here counts as a correction and takes back the ticks it made. Editing needs a connection; offline, the last copy is shown read-only. The table refreshes every minute while open.

## D-068: Chronos keeps a weekly routine as a template
Date: 2026-12-22 · Status: built on Dan's request; the details are Claude's and open to change · Source: Dan in the project chat ("a weekly routine section in like Chronos maybe where it has template of my routine")
Decision: Under the day view, Chronos has a Weekly routine panel with one list of slots per weekday. A slot is either a guide (meals, travel, lessons, sleep) or names an activity. One button copies a day, another the rest of the week, onto the real plan as ordinary blocks, which go to Google Calendar as usual. Slots that have passed, or that overlap an existing block or a Google event, are left out, and the whole copy can be undone. The routine loads from a file, so Dan's week never enters the repository.
Options considered: a template Dan copies when he wants (used); blocks that repeat for ever; repeating Google events.
Reasoning: copying keeps odd weeks and holidays free of blocks to delete, and planned blocks stay the only thing that counts for "plan kept" XP. The week itself follows [R12](research/R12-weekly-routine.md).
Consequences: New record `template.day` (a whole weekday, latest wins). Devices must have this version before they can read it. Editing the template does not change blocks already copied. Whether it should fill by itself is [Q81](OPEN_QUESTIONS.md).

## D-067: Nexus reads photos of schedules into Chronos
Date: 2026-12-22 · Status: built on Dan's request; the details below are Claude's choices for Dan to change · Source: Dan ("is it possible for nexus to have a camera function and then I can take like a picture of my schedule and it puts it in chronos")
Decision:
1. **A photo button in Nexus.** On the iPhone it offers the camera or the photo library; on the PC it takes a file or a pasted screenshot.
2. **Dan checks before anything is saved.** Every entry read is a row whose name, day and times can be corrected or dropped. Guesses, missing days and clashes with Chronos or Google are marked. One press adds them all, and one press undoes them.
3. **New names become new activities.** This widens D-057, where Nexus could only add blocks for existing activities. It happens only as part of a confirmed photo. A row already in Chronos is skipped, so the same photo twice adds nothing.
4. **What is sent.** The photo, today's date and Chronos's activity names go to Anthropic. The photo is redrawn on the device first, which removes its hidden location and time, and Entelechy does not keep it. The language layer switch and the £2 cap (D-021) apply.
Options considered: reading text on the device (free and private, but it returns loose words, and a timetable's meaning is in its grid) or the same AI model Nexus already uses (understands the grid, costs a few pence a photo). Saving straight to Chronos was rejected because one misread digit would put a wrong shift in the calendar.
What would make it wrong: poor accuracy on Dan's real timetable or handwriting, which has not been tried yet.
Consequences: a photo can show other people's names, such as on a staff rota, and those are sent too; cropping first avoids it. Weekdays without dates go on their next date only. Repeating a timetable every week is not built.

## D-066: Nexus answers faster and speaks first
Date: 2026-12-22 · Status: built on Dan's request; the timings and defaults below are Claude's choices for Dan to change · Source: Dan (20 December: make Nexus more Jarvis-like, with faster replies, proactive briefings such as "Good morning, you've got Maths at 1:40", and sharper butler wit)
Decision:
1. **Answers on the device.** Core now answers common questions itself (today, tomorrow and the next few days, what's next, next exam, what to revise, the time, thanks, "that's all"), using Dan's records and his Google events. These are free and use none of the £2 cap.
2. **AI replies are streamed.** Nexus speaks each sentence as it is written instead of waiting for the whole answer. The model no longer thinks before a command reply (`between_tools`), and the fixed part of the prompt is cached. Google events are fetched when Nexus opens and kept for a minute in the Worker's memory.
3. **Briefings.** While Entelechy is open, Nexus gives the day once (first opening between 05:00 and 17:00), a heads-up ten minutes before something starts, and a look at tomorrow (20:00 to 22:30). Nothing is said when there is nothing to report. No AI is used.
4. **Voice.** The prompt asks for deadpan understatement, at most one aside after the answer, and none when Dan sounds stressed, hurt or rushed.
Options considered: for speed, a smaller model (Dan chose Sonnet for quality, D-059) or these changes on the same model. For briefings, AI-written text (more varied, but it costs money, needs a connection and adds a wait) or lines worked out on the device.
Reasoning: most of what Dan asks by voice is about his day, which the device already knows.
What would make it wrong: turning thinking off could make the model worse at requests with several parts. If so, remove the `thinking` line in worker/src/nexus.ts.
Consequences: Heads-ups are separate from the two nudges a day (R5, D-017), because they report Dan's own plans rather than suggest anything. Each device chooses Read aloud, Show only or Off. The default is aloud where "Hey Nexus" is on and silent elsewhere. A web app cannot speak while it is closed, so briefings need Entelechy open and on screen. The cap now counts cached tokens, and a reply cut off part-way is counted at the most it could have cost.

## D-065: Chronos gets daily and weekly to-do lists
Date: 2026-12-22 · Status: built on Dan's request; the XP amounts are provisional, picked by Claude while Dan was away ([Q79](OPEN_QUESTIONS.md)) · Source: Dan asked for daily and weekly to-dos in Chronos on 18 December and gave the go-ahead for 22 December; the details are Claude's proposal from the same day
Decision: Chronos has a list for each day and one for each week, in tabs beside the activities. A to-do is dragged onto the day view, or planned with a button (touch screens cannot drag), and becomes a 30-minute block with the to-do's own title, which goes to Google Calendar like any other block. Unfinished daily to-dos show on today, marked "carried". Weekly lists start fresh on Monday; whatever was left is offered to carry or drop. Cockpit shows the next three to-dos and both counts. Ticking one earns 5 XP, for the first five a day; unticking or deleting takes it back ([D-029](#d-029-corrections-reverse-xp-titles-for-scores-are-never-taken-away)).
Options considered: XP of 5 each up to five a day (used); none; 10 each up to five a day. Rollover by writing a new record each day, or worked out on screen (used: no records to clash between devices).
Reasoning: at most 25 XP a day keeps focus the main source ([D-026](#d-026-xp-keeps-rewarding-effort-the-core-must-be-useful-without-xp-or-nexus)), and the daily limit means splitting work into tiny to-dos gains little. The case against any XP is that a tick is not proof of effort.
Consequences: New records `todo.create`, `todo.edit`, `todo.tick` and `todo.delete`; blocks may carry `title` and `todoId`. Logic in shared/src/todos.ts, storage in app/src/db/todos.ts. A planned to-do's title is a block title, so Nexus's context includes it for today and tomorrow, as for any block; the lists themselves are not sent. Nexus cannot add or read to-dos yet.

## D-064: Academy and the revision Sheet sync both ways
Date: 2026-12-22 · Status: approved in principle by Dan (21 December, "yh for tmrw" to a live two-way sync); the rules below are Claude's and are open to change · Source: project chat
Decision: The Worker keeps Academy's revision ticks and Dan's revision Google Sheet in step.
1. A new "Last Reviewed" date in the Sheet ticks that row's topics on that day. A new tick in Entelechy sets "Last Reviewed" on the topic's rows and adds 1 to "# of Reviews", as Dan does by hand. Undoing the tick puts both cells back. Entelechy writes no other cell.
2. The later date wins. Clearing a cell removes no tick, future dates wait, and cells holding a formula or a note are left alone.
3. A date corrected to an earlier day takes back the ticks the wrong date made.
4. Changes are carried across, not states. A Sheet row can cover several topics and a topic several rows, so a date on one row is never copied to another row through a shared topic. Ticks from the old import are not sent back.
Options considered: A, the Worker syncs through the Google sign-in it already holds; B, an Apps Script inside the Sheet (no new Google permission, but a second codebase and a key kept in the Sheet); C, keep importing CSV files by hand.
Reasoning: Dan still records revision in the Sheet every day, so the one-off import was out of date within a week. A reuses the sign-in, encryption and background passes built for Chronos.
Consequences: Partly supersedes D-018 (2). Google sign-in now also asks for `auth/spreadsheets`, which covers every Sheet in the account; Google's narrower `drive.file` needs its file picker, so it is a later option. Entelechy only opens the Sheet Dan links. Chronos still works if that box is left unticked. A pass runs after ticks sync, when Academy opens, and about once a minute while a device is open, so the Sheet is not read while Entelechy is closed. The Sheets API is free, and its limit of 60 reads a minute is far above this. Rules: shared/src/academy/sheet-sync.ts; Worker: worker/src/sheet.ts.

## D-063: Athlete gets a hybrid training plan and hybrid stretch presets
Date: 2026-12-19 · Status: built on Dan's request; rotation and Hybrid presets superseded by [D-070](#d-070-athletes-routines-and-sessions-are-fitted-to-dans-week) · Session contents are Claude's recommendation from [R11](research/R11-hybrid-athlete.md) · Source: Dan ("research workout and stretch routines and implement them into entelechy? I need peak performance as a hybrid athlete / student")
Decision: Six home sessions (Strength A, Speed and power, Strength B, Engine intervals, Easy aerobic run, Minimum dose) in a weekly rotation (normal: five sessions plus football; exam weeks: two minimum-dose sessions and an easy run). The Workouts tab suggests the next undone session, never speed the day after a match or hard session, and fills the workout form with each exercise's sets, cue and a double-progression target from last numbers. Hybrid morning (dynamic, 8 min) and night (static, 12 min) stretch presets join Original and Athlete.
Reasoning: concurrent strength and endurance work is compatible when hard sessions are spread out; Nordics and Copenhagens are the best-evidenced injury prevention in football; speed needs fresh legs; static holds suit the evening. A rotation rather than fixed weekdays because Dan's football days are not known yet (Q78).
Consequences: shared/src/plans.ts; no new records (a workout's title links it to its session); XP unchanged (D-055). The plan mode (normal or exam weeks) is kept per device.

## D-062: Nexus can see Google Calendar event titles and times
Date: 2026-12-18 · Status: approved · Source: Dan ("i asked it what i have tmrw and work is on it but he said its clear", "can u make it see google claendar events")
Decision: When Dan asks Nexus something through the language layer, the Worker reads his Google Calendar for today and the next three days and adds each event's title and time to the prompt. Guests, places, descriptions and links are never read into it. Events Chronos added itself are left out, since Dan's blocks are already there. If Google is not connected or can't be read, the prompt says so, so Nexus never calls a day clear when it doesn't know.
Options considered: A, the Worker reads the events (the Google sign-in already lives there, and the device check stays as narrow as before); B, the device sends the events it has loaded (Chronos only loads one day, and it would widen what devices may send).
Reasoning: Work and other commitments live in Google Calendar, so without them "what have I got tomorrow" was answered wrongly. Titles can name other people ("Dinner with Sam"), which D-016 kept out; Dan asked for this, and only the title is sent.
Consequences: Supersedes D-030's "Google events are never sent" for language-layer commands. At most 40 events, titles clipped to 80 characters: a few hundred tokens, well under 0.1p a reply. Summaries and paper drafts still get no calendar data.

## D-061: Nexus can see past-paper scores, Sanctuary sessions and Athlete bests
Date: 2026-12-18 · Status: approved · Source: Dan ("can nexus like read everything in app", then "yes u can widen it"; "can it not see my jorunal" read as wanting the journal kept out)
Decision: The context sent with a language-layer command (D-057, R5 level 3) gains four short summaries: the 12 newest marked past-paper attempts (paper name, day, timed or not, score and mistake counts), finished Sanctuary sessions from the last 14 days (activity, day, start, minutes, overlaps counted once), the best and latest result of each sport test, and the last sets of the 15 most recent exercises. It is still an allowlist built field by field and re-checked by the Worker.
Options considered: A, these summaries; B, send every record (simplest, but leaks notes, opponents and body data, and costs far more); C, leave the context as it was.
Reasoning: Dan wants Nexus to answer questions about how he is doing. Summaries keep each reply cheap: at most about 1,000 extra input tokens, under 0.2p on Sonnet 5.5, so the £2 cap (D-059) still covers roughly the same number of requests.
Consequences: Still never sent: any journal, health or money record, recovery notes, result and match notes, opponents, quotes, tactics boards, practice items and Google Calendar events (D-016, D-030). The four new fields are optional on the Worker, so a cached older app keeps working. The D-057 privacy line is widened by this entry.

## D-060: A small Windows helper brings Entelechy to the front on "Hey Nexus"
Date: 2026-12-18 · Status: approved
Decision: An opt-in helper (`nexus-helper.cmd`, downloaded from Device settings and double-clicked once) runs hidden from Windows sign-in. It listens for "Hey/Yo Nexus" with Windows' own offline speech recogniser, restores and focuses the Entelechy Edge app window (launching it if closed), and presses Ctrl+Alt+N, which opens Nexus and listens.
Options considered: A, this helper; B, a Windows notification Dan clicks to bring the app forward (nothing to install, but no real pop, and the browser may stop listening once minimised).
Reasoning: Browsers never let a page raise its own window, and the in-app wake listener stops when the window is hidden, so only something on the PC can give a real pop. Audio stays on the PC, there is no API cost, and idle CPU is near zero.
Consequences: Windows only. The helper does nothing while Entelechy is already in front (the in-app Hey Nexus handles that). Ctrl+Alt+N opens Nexus everywhere. Removing it: run the installed copy with `uninstall`.

## D-059: Nexus uses Claude Sonnet 5.5
Date: 2026-12-18 · Status: approved · Source: Dan ("yh use sonnet."), plus "Yo Nexus" as a wake phrase ("always gonna say hey nexus or yoo nexus")
Decision: The language layer moves from Claude Haiku 5.5 to Claude Sonnet 5.5 (`claude-sonnet-5-5`, $2 in / $10 out per million tokens, no long-prompt price step). The £2 monthly cap, its server-side hold and the 100,000-token paper limit stay. "Yo", "Yoo" and "Yooo Nexus" wake Nexus as well as "Hey Nexus".
Options considered: keep Haiku (about 0.1p a command); Sonnet (about 1–2p a command); Opus (about 5p, would exhaust the cap quickly).
Reasoning: Dan wants Nexus to be really good and accepts the higher cost. Core commands still run on the device for free, so only unmatched commands, summaries and paper drafts are billed.
Consequences: About 20 times Haiku's price. At £2 the cap allows roughly 100–150 language-layer requests a month; a paper draft costs up to about 25p. When the cap is reached, Nexus falls back to Core until the month ends. Dan can raise the cap (it is a constant) if he hits it.

## D-058: Athlete quests, titles and achievements for football and tests
Date: 2026-12-18 · Status: approved to build; provisional with the rest of D-054 ([Q74](OPEN_QUESTIONS.md)) · Source: Dan ("you should like make quests and titles for like athlete section aswell")
Decision: Two weekly quests: Matchday (play N football matches, 15 XP each) and Test yourself (log test results on N days, 10 XP a day). Athlete titles: Athlete (50 workouts), Iron Body (200 workouts), Squad Player, First Teamer and Club Legend (10, 50 and 150 matches), Measured and Data-Driven Athlete (test results on 10 and 50 days). Achievements: First Whistle (first match), Ever Present (30 matches), Benchmark (first test result), Lab Rat (test results on 25 days).
Reasoning: they reuse the D-057 match and test events, so no new records are needed. Titles and achievements for personal bests or radar scores would need sport results inside progression; left for later.
Consequences: New quest kinds `match` and `test`, title group `athlete`, shown in Odyssey's titles list.

## D-057: Nexus's first build: voice commands that log and plan, with Dan confirming every record
Date: 2026-12-17 · Status: approved (Dan: "go on nexus first"; "I just wanna say like Hey nexus and then it pops up"); details are Claude's recommendation within D-017, D-021, D-022, D-027 and D-030 · Source: Dan in the project chat
Decision:
1. **What Nexus does now.** Turns what Dan says or types into proposed records, drafts new papers' topic mappings (D-027), writes a weekly review, and gives at most two gentle nudges a day. It can only propose six kinds of new record: a workout, a stretch, a Chronos block, a revision tick, a football match and a test result. It cannot edit or delete anything, award XP or accept quests. Dan confirms every record before it is saved, and XP comes only from the records, as if he had typed them.
2. **Two layers (R5).** Nexus Core understands short commands on the device ("log 3 sets of 15 push-ups", "morning stretch done", "put revision at 4pm tomorrow", "revised integration by parts") and writes the weekly review and nudges with no AI. Anything else goes to the language layer if it is on and under the cap.
3. **Model and account.** The language layer uses Claude Haiku 5.5 through Anthropic's API, on Dan's own account (D-022). The key is a Worker secret (`ANTHROPIC_API_KEY`) and never reaches a device. A command costs about 0.1p.
4. **The £2 cap is enforced on the server.** Each request holds its worst-case cost against the month before it is sent, in one atomic database statement, so two devices cannot overshoot; it is settled with the real cost afterwards. Pounds use a pessimistic exchange rate. Papers over 100,000 tokens are refused (Haiku's price step). Prepaid credit with auto-reload off is the final stop.
5. **Privacy (R5 level 3, D-030).** The context sent with a command is built field by field from an allowlist: Chronos activity names, Dan's own blocks today and tomorrow, exam dates, "Revise next" topic titles, exercise and test names, and the time. Recovery notes, match notes, quotes, boards and Google events are never read. The Worker checks the same shape and refuses anything extra. Every reply shows whether it was answered on the device or sent to Anthropic, and what it cost.
6. **Voice.** Speech is turned into text by the browser (on the device where it offers that, in recent Chrome and Edge) and replies are spoken by the device. Two ways to start: tap the mic, or say "Hey Nexus" while Entelechy is open. "Hey Nexus" listening only switches on where speech recognition runs on the device, because otherwise the browser's maker would hear everything said near it. Browsers stop the microphone when the app is in the background or the phone is locked, so on iPhone the hands-free way in is an iPhone Shortcut ("Hey Siri, Nexus"): Siri listens, then opens Entelechy with what Dan said, ready to confirm.
Options considered: a bigger model for everything (about £10 a month at heavy use, over the cap); a free API tier (terms change, R5 option C); recognising speech with a paid AI service (costs money, sends audio out); always-on "Hey Nexus" through the browser's online speech service (sends all nearby speech to Google or Apple).
Reasoning: Dan wants a JARVIS-like assistant that logs and organises by voice. Confirm-before-save keeps R5's rule that Nexus suggests and Dan decides, and keeps XP honest. Haiku 5.5 keeps heavy use well under £2 (R5's estimate: about 50p at heavy use).
Consequences: Overrides R5's "later, not in the first release" for voice and quick capture. Voice amended by Dan on 18 December: Nexus speaks as a composed, JARVIS-like butler, calls him "sir" in replies and "Daniel" in greetings, replacing D-022's ARPG guide. Dan creates an Anthropic API account, buys a small amount of prepaid credit with auto-reload off, and adds the key as a Worker secret. The screens (mic button, confirm sheet, "Hey Nexus" switch, weekly review, mapping draft button) are ChatGPT's. Real costs are measured once Dan uses it (R5's open item).

## D-057: Football matches and test results earn XP
Date: 2026-12-18 · Status: approved · Source: Dan ("yes go on", to 30 XP a match and 10 a day of tests)
Decision: A logged football match earns 30 XP, up to two a day. A day with at least one entered test result (Workouts, Football or Athletics) earns 10 XP once. Results taken from the workout log earn nothing extra, since the workout already earned. Deleting a match or result takes its XP back ([D-029](#d-029-corrections-reverse-xp-titles-for-scores-are-never-taken-away)).
Options considered: 30 a match and 10 a test day (chosen); no XP for sport.
Reasoning: in line with D-055: a match is worth about a workout, and a once-a-day cap stops test logging being farmed.
Consequences: Athlete events gain the kinds "match" and "test" (`sportEvents` in shared/src/sport.ts), counted through `athleteGains`. Resolves the XP half of [Q75](OPEN_QUESTIONS.md).

## D-056: Athlete's Workouts, Football and Athletics sections, with a radar each
Date: 2026-12-17 · Status: approved to build; the tests, stats and scales are provisional ([Q75](OPEN_QUESTIONS.md)) · Source: Dan ("I want a football and then an athletics section and then like a radar of my stats in each section. with the tactics board I want red square opponents blue square teammates"; agreed the four-tab structure: Stretches, Workouts, Football, Athletics)
Decision: Athlete has four tabs. Stretches is D-055 as it is. Workouts, Football and Athletics each have tests (drills and measures Dan repeats), dated results, personal bests and a radar of five stats: Workouts Push, Pull, Legs, Core and Endurance; Football Passing, Shooting, Dribbling, Speed and Stamina; Athletics Sprint, Endurance, Jump, Agility and Strength.
1. **Tests.** About 30 starter tests ship with fixed IDs (for example 30 m sprint, shots on target out of 10, Yo-Yo IR1 distance, 100 m, long jump, max push-ups). Each has a stat, a unit, whether higher or lower is better, a floor that scores 0 and a target that scores 100. Dan can edit or hide a starter test and add his own. Results are only compared within the same test (a lesson from Euly).
2. **Radar.** A test's score is where its best result of the last 90 days sits between floor and target, from 0 to 100 in a straight line, clamped. A stat is the mean of its tests' scores. A stat with no recent result is empty, not zero. The radar can be worked out for any date, so the screen can overlay how Dan looked 90 days earlier.
3. **Workouts fill themselves.** A Workouts test can name an exercise; the best set of that exercise in each logged workout (D-055) counts as a result, so logging push-ups moves the Push stat with no extra typing.
4. **Football** also has a match log (opponent, score, minutes, goals, assists, position, Dan's own rating out of 10, a note) with season totals (1 August to 31 July), dated recovery notes (soreness and energy 1 to 5, a note; nothing is assumed on a day with no entry), and saved tactics boards (half or full pitch, goal at the top on a half pitch) where **teammates are blue squares and opponents red squares**, plus four starting formations.
Options considered: floor-to-target scoring (chosen: simple, honest, and Dan sets the standard); scoring against Dan's own best (shows form, not ability, and every stat sits near 100); published age-graded tables (exist for athletics events only, not football drills or home workouts).
Reasoning: one model covers all three sections, so the screens can share one radar and one test list. Starter floors and targets are guesses, so Dan can tune them without losing results, since scores are always worked out and never stored.
Consequences: New records `sporttest.set`, `result.create`, `result.edit`, `match.create`, `match.edit`, `board.set`, `recovery.create`, `recovery.edit` and `sport.delete`; logic in shared/src/sport.ts, storage in app/src/db/sport.ts. No XP yet for tests or matches ([Q75](OPEN_QUESTIONS.md)). A Stretches radar is optional and not built, since flexibility is hard to score from a routine. The screens are ChatGPT's to design.

## D-055: Athlete: stretch routines, home workouts and their XP
Date: 2026-12-17 · Status: approved · Source: Dan ("go on start"; card: "Stretch 10, workout 30")
Decision: Athlete holds Dan's morning and night stretch routines and a workout log. A routine is a list of moves, each with a time; Entelechy ships a starter routine for each and Dan can replace it (latest wins). Finishing or ticking off a routine is logged; a workout logs exercises with sets of reps, optionally a weight or a hold time (planks), and shows the last numbers for each exercise so Dan can beat them. Streaks run by day for stretches and by week for workouts, since home workouts are not daily. XP: each stretch routine earns 10 XP once a day; each workout earns 30 XP, up to two a day. A workout with no sets earns nothing. Deleting a log takes back what it earned ([D-029](#d-029-corrections-reverse-xp-titles-for-scores-are-never-taken-away)).
Options considered: stretch 10 and workout 30 (chosen); stretch 5 and workout 20; workouts by the minute like focus.
Reasoning: a 30-minute home workout earns about what 30 minutes of focus does, so the timer stays the main source without making exercise feel worthless; the daily limits stop logging being farmed. Week streaks for workouts avoid a compulsory daily target (PROJECT_BRIEF §10).
Consequences: New records `routine.set`, `stretch.done`, `workout.create`, `workout.edit` and `athlete.delete`; logic in shared/src/athlete.ts; Athlete events feed the D-054 quests and achievements. Morning stretch, Night stretch and Workout join Chronos's built-in activities. The screens are ChatGPT's to design.

## D-054: Titles, weekly quests and achievements
Date: 2026-12-17 · Status: approved to build; the lists and amounts are provisional ([Q74](OPEN_QUESTIONS.md)) · Source: Dan ("Yh lets go"; "add achievemnts. lets have alot of those 3"; "we dont go to the gym yet - maybe like add athelte ones like workout N times")
Decision: Progression beyond levels has three parts, all worked out from records like XP ([D-050](#d-050-the-10-data-model)), so deleting a mistaken record takes back whatever it earned ([D-029](#d-029-corrections-reverse-xp-titles-for-scores-are-never-taken-away)).
1. **Titles** Dan can wear under his level (he picks one; otherwise his highest level title shows). A level path (Initiate at level 1 up to Luminary at 30); focus hours (25 to 1,000); results per subject (Iron, Silver, Gold and Platinum for a best whole paper at 50, 70, 85 and 95%, timed or untimed, never "with help"); Flawless (full marks); Conqueror of a topic that went from weak to strong under the D-041 ranking, and Breaker and Ironclad for 3 and 10 of those. A lower score later never removes a title.
2. **Weekly quests.** Each week Entelechy suggests quests sized from Dan's last four weeks; Dan accepts up to three. Each pays a fixed reward once: deep work (5 XP an hour), show up on N days (10 a day), N papers (25 each), the top Revise next topic (30), papers in two subjects (40), N plans kept (5 each), a 90-minute unbroken session (20), mistake types on a paper (20), chess or piano minutes (about 20 an hour), and, once Athlete exists, workouts (10 each) and morning or night stretches (5 a day). Finishing all three adds a 25 XP "Full sweep". Progress counts only from acceptance to the end of the week (Monday 00:00 London); the target is fixed when accepted; missing or dropping a quest costs nothing. Revision ticks never count.
3. **Achievements**: about 40 dated, one-off milestones (focus, Academy, planning, progression, chess and piano, Athlete) that link to the record that earned them. They give no XP.
Options considered: titles and quests only (D-011); adding achievements (Dan asked); daily quests as well as weekly; achievements that give XP.
Reasoning: XP keeps measuring effort and results earn titles ([D-026](#d-026-xp-keeps-rewarding-effort-the-core-must-be-useful-without-xp-or-nexus)). Euly's progression review asked for quests that count distinct conditions and pay once per cycle; counting from acceptance stops a quest that is already done being accepted for free. Weekly only, with no penalty, avoids compulsory daily targets (PROJECT_BRIEF §10). A heavy week (10 hours of focus, three papers, a two-subject quest and a sweep) earns about 190 quest XP against about 750 from focus and papers, so the timer stays the main source.
Consequences: Logic in shared/src/progression (one `progression()` call); quest rewards count towards the Cockpit level. New records `quest.accept`, `quest.drop` and `title.wear`. The screens (quest board, titles, achievements, level-up and unlock motion) are ChatGPT's to design. Athlete quests and achievements start counting once Athlete records workouts and stretches. Nexus may suggest quests later but never grants XP.

## D-053: Basic XP rules (R6a)
Date: 2026-12-16 · Status: approved
Decision: 1.0's XP is: 1 XP per whole focused minute ([D-023](#d-023-no-daily-xp-cap), unchanged; sessions over 3 hours count once confirmed or trimmed); +50 XP for each fully logged paper (every part has a mark, so a paper with skipped parts earns none, [D-033](#d-033-untested-topics-skipped-questions-and-mapping-time)); +10 XP when focus covers at least 80% of a planned Chronos block ("plan kept"). Levels follow Euly's curve: going from level L to L+1 costs round(120 × L^1.35) XP, so level 2 is at 120 XP and level 3 at 426.
Options considered: as proposed; the same with levels at half the cost; deciding later and showing total XP only.
Reasoning: Euly's progression review checked this curve, and Dan liked how Euly felt. The paper award is about half the timer XP of a 90-minute paper, so logging papers is not worth farming. All XP is worked out from records ([D-050](#d-050-the-10-data-model)), so deleting a paper, session or block takes its XP back ([D-029](#d-029-corrections-reverse-xp-titles-for-scores-are-never-taken-away)).
Consequences: Built in shared/src/xp.ts and shown on the Cockpit. Revisit the curve after a few weeks of real use; any change is a new decision. Refined 17 December 2026 when Dan asked for review 006's fixes (S7): a block counts as planned only if its times were set no later than 15 minutes after it began, and overlapping kept blocks pay once.

## D-052: Google Calendar connects now, with full calendar access
Date: 2026-12-16 · Status: approved · Source: Dan ("thas too long can we not do it today"; card: "Any event in my calendar")
Decision: Chronos connects to Google Calendar directly now rather than after the sign-in test ends on 6 January. It shows Dan's events in the day view, adds blocks straight to the "Entelechy" calendar (D-038), and can delete any event in Dan's calendar. Scope: `https://www.googleapis.com/auth/calendar`.
Options considered: wait for the test (D-039); delete only Entelechy's own events (recommended, least access).
Reasoning: Dan wants the full workflow in Chronos today, including deleting events made elsewhere. Day 1 of the test already passed in Personal (production) mode, so the 7-day "Testing" expiry does not apply; the worst case if the test fails later is pressing Connect Google again.
Consequences: The refresh token is kept by the Worker in D1, encrypted with a key derived from the client secret; the client ID and secret are Worker secrets Dan sets (never in the repo). A bug could now delete any event, so deleting a Google event waits seven seconds with Undo before it happens (the original text said it would ask once; aligned with the build in review 006, S5), and says when it also cancels the event for guests. Removing a Chronos block also deletes the event added for it. Dan needs a "Web application" OAuth client with the Worker's callback address. The sign-in test continues in the background.

## D-051: "Revise next" ranks by marks lost first, then time
Date: 2026-12-16 · Status: approved · Source: Dan's choice on the "Revise next" card ("Marks lost first, then time")
Decision: Academy's "Revise next" list puts topics losing Dan marks in past papers first, ordered by the D-041 ranking (marks at stake). Topics with no past-paper evidence follow, ordered by time: never tested and never revised, then overdue, then the rest. Each line says why it is there.
Options considered: time since revised only, as in Euly.
Reasoning: Euly's priorities went stale because they knew only age. Past-paper marks show where marks are actually lost; time still covers topics no paper has tested yet (Dan: "if i've never done a paper with topic then like").
Consequences: Revision ticks (R10's revision.tick, and the one-off Sheet import) are needed for "overdue" and "never reviewed". Starting thresholds, provisional like D-041's constants: Recent = revised in the last 7 days; Stale = more than 14 days, or lost marks on a paper after the last revision; Overdue = more than 28 days.

## D-050: The 1.0 data model
Date: 2026-12-16 · Status: approved · Source: Dan's choice on Q73 ("Yes, build on it")
Decision: Entelechy 1.0 stores what [R10](research/R10-data-model-1.0.md) lists. Subjects and their topics are built into the app. Everything Dan does is a record that is never edited: timer events; activities; papers with their mapping; attempts and marks; revision ticks; Chronos blocks; practice items; quotes; and settings. Editable things take each field's latest value. XP, totals and the ranking are always worked out, never stored. Score titles (1.1) are the one exception, recorded once earned.
Options considered: storing totals and XP alongside the records.
Reasoning: Matches R9's concepts and the V1 design. Corrections reverse XP automatically (D-029), and the history doubles as the change log.
Consequences: Academy, Chronos and Cockpit are built on these records. Until Google Calendar can be read directly (after 6 January), Cockpit's schedule shows Chronos blocks only.

## D-049: The V1 design handoff is the screen reference
Date: 2026-12-16 · Status: approved · Source: Dan, sending the "Entelechy · V1 design handoff" (Cockpit, Academy, Chronos and Sanctuary on desktop and iPhone) to build the screens from
Decision: The screens for Cockpit, Academy, Chronos and Sanctuary follow [design/v1/](design/v1/), with its fonts, colours, buttons and motion. The handoff's data and behaviour are made up; where they differ from an earlier decision, the decision wins, as listed in [design/v1/README.md](design/v1/README.md#build-notes-where-the-handoff-meets-earlier-decisions).
Options considered: building only from the Cockpit mock-ups ([D-046](#d-046-the-cockpit-design-is-approved)).
Reasoning: It covers all four 1.0 modules on both devices in the approved look.
Consequences: Chronos uses Google Calendar's draft link until the sign-in test ends (6 January), then writes directly ([D-038](#d-038-chronos-writes-to-its-own-entelechy-calendar)). Sanctuary's countdown is a planned length on top of count-up sessions. The first-time mapping screen in Academy still needs a design. Goal settings (daily and weekly focus) are new and default to off.

## D-048: The tech stack
Date: 2026-12-16 · Status: approved · Source: Dan's choice on Q72 ("Approve as proposed")
Decision: Entelechy is built with TypeScript throughout. The screens use React with Vite, styled with plain CSS design tokens taken from the approved Cockpit design. Each device stores its data in IndexedDB through Dexie. Sync is our own small outbox protocol. One Cloudflare Worker serves the app, the sync and the Google connection, with a D1 database. Rules are tested with Vitest and whole flows with Playwright, and GitHub Actions runs the tests and deploys ([R4b](research/R4b-tech-stack.md)).
Options considered: Svelte 5 or no framework for the screens; SQLite in the browser (OPFS, as in Euly) for storage; a ready-made sync engine (Livestore, Zero, PowerSync); Cloudflare Pages plus a separate Worker.
Reasoning: £0 a month. React is the most reliably written and reviewed by two AIs. IndexedDB avoids the leader-window and file-swap machinery where Euly's serious storage bugs were. Entelechy's data is mostly added, not edited, so a small sync we control is enough. One Worker on one address allows a safe HttpOnly, same-site cookie. None of the open tests (iPhone, Google sign-in, timing, progression) can change these choices.
Consequences: Building may start, rules first: the shared rules (timer, ranking, XP), then storage, sync and the timer, then export and a restore test, before feature screens. Feature screens still wait for the 1.0 data model and screen designs (roadmap Phases 2 and 3). Throwaway prototypes stay separate from the app ([D-024](#d-024-throwaway-prototypes-are-allowed-during-research)).

## D-047: Run a one-week iPhone test of the installed web app
Date: 2026-12-16 · Status: approved · Source: Dan's answer (Q71): "yh", started on 16 December
Decision: Claude prepares the throwaway test in [prototypes/r4-iphone-pwa/](prototypes/r4-iphone-pwa/); Dan hosts it on a free Cloudflare Pages site on Dan's account, adds it to the iPhone's Home Screen and uses it for a week.
Reasoning: Checks the iPhone half of [D-044](#d-044-entelechy-is-one-installable-web-app-local-first-on-pc-and-iphone) before anything depends on it: time after locking, offline use, persistent storage, notifications ([R4/R7](research/R4-R7-platform-and-data.md#the-test-throwaway-d-024)).
Consequences: Made-up data only. If storage is lost or the timer is wrong, D-044's fallback (a native iPhone app, [Q36](OPEN_QUESTIONS.md)) is reconsidered.

## D-046: The Cockpit design is approved
Date: 2026-12-15 · Status: approved · Source: Dan, sending ChatGPT's final desktop and iPhone mock-ups to be saved as the approved designs
Decision: Cockpit follows the mock-ups in [design/cockpit/](design/cockpit/): the JARVIS-style Aether look ([D-045](#d-045-aether-goes-more-futuristic-closer-to-eulys-cockpit)) with an Orbitron-style display font; outlined "hologram" numbers only on the clock, exam countdown and focus today; solid digits for XP, level and the focus timer; a top navigation of Cockpit, Academy, Chronos, Sanctuary and Practice, with everything else (including Mission Control, not in 1.0) under Modules; and short motion for earning XP and levelling up. The iPhone version leads with the briefing, clock, timer, today's schedule and a route into Academy.
Options considered: the three directions in [R8](research/R2b-R8-chatgpt-product-and-design.md#5-r8--visual-identity-directions); Aether kept restrained ([D-043](#d-043-visual-direction-is-aether-kept-restrained)); the more futuristic version.
Reasoning: Dan's choice. It keeps the Euly Cockpit Dan really liked ([D-016](#d-016-cockpit-starts-from-eulys-cockpit-without-quick-capture)) and its approved panels.
Consequences: Building follows the notes in [design/cockpit/README.md](design/cockpit/README.md): the Academy panel uses the approved ranking and specification codes ([D-040](#d-040-topics-are-the-exam-boards-specification-codes), [D-041](#d-041-the-weak-topic-ranking-rules-provisionally)); motion can be paused and respects reduced-motion settings; text meets WCAG AA contrast.

## D-045: Aether goes more futuristic, closer to Euly's Cockpit
Date: 2026-12-15 · Status: approved, refines D-043 · Source: Dan, with a screenshot of Euly's Cockpit: "want it more futuristic and jarvis like this"
Decision: Aether leans further towards a JARVIS-style heads-up display, like Euly's Cockpit: glowing cyan on blue-black, corner-bracket panels, a reactor-ring clock, monospace labels and numbers, and a gold accent for progression.
Reasoning: Dan really liked Euly's Cockpit ([D-016](#d-016-cockpit-starts-from-eulys-cockpit-without-quick-capture)) and wants that feel kept, not toned down.
Consequences: D-043's "no constant glows" restraint is relaxed. What stays from it: legibility first ([PROJECT_BRIEF.md §12](PROJECT_BRIEF.md#12-design-principles)), a "pause motion" switch as Euly had, motion off under reduced-motion settings, contrast to WCAG AA, and design must check that Cockpit does not become cluttered ([review 002](reviews/002-chatgpt-foundation-to-research.md)).

## D-044: Entelechy is one installable web app, local-first, on PC and iPhone
Date: 2026-12-15 · Status: approved · Source: Dan's choice on Q70
Decision: Entelechy is built as one installable web app (installed from Edge on the PC, added to the Home Screen on the iPhone). Each device keeps a full copy of Dan's data and works offline; changes sync through a small free server, the same one that holds the Google connection ([R4/R7](research/R4-R7-platform-and-data.md)).
Options considered: installable web app on both; native iPhone app plus the web app on the PC; native apps on both; an ordinary website.
Reasoning: Meets every 1.0 need at £0 a month with one codebase. The only loss on iPhone is a live Lock Screen countdown; the timer itself is stored as timestamps and stays correct.
Consequences: This is the kind of platform, not the stack: the framework, language and database still need Dan's explicit approval ([D-003](#d-003-research-and-planning-before-implementation)). A native iPhone app is reconsidered when health data arrives ([Q36](OPEN_QUESTIONS.md)). The iPhone behaviour is tested before it is relied on ([Q71](OPEN_QUESTIONS.md)).

## D-043: Visual direction is Aether, kept restrained
Date: 2026-12-15 · Status: approved · Source: Dan's choice on Q68
Decision: ChatGPT develops the **Aether** direction (scientific and futuristic, blue-black instrument surfaces, restrained cyan, Space Grotesk, Inter and IBM Plex Mono) with Obsidian's restraint: hierarchy through space rather than boxes, no constant glows or faux spaceship controls ([R8 §5](research/R2b-R8-chatgpt-product-and-design.md#5-r8--visual-identity-directions)).
Options considered: Aether; Obsidian (minimal graphite); Eudaimonia (warm, classical); deciding after seeing all three.
Reasoning: Closest to the Euly Cockpit Dan really liked ([D-016](#d-016-cockpit-starts-from-eulys-cockpit-without-quick-capture)), without its clutter.
Consequences: R8 continues with mood boards and a Figma Cockpit in Aether, with light and dark themes. Side-by-side mock-ups of the other two are optional, for confirmation only.

## D-042: No Emergent trial
Date: 2026-12-15 · Status: approved · Source: Dan's answer (Q69): "nah we wont try it"
Decision: Entelechy does not trial Emergent or another AI app builder. Interaction prototypes use Figma; throwaway research prototypes stay with Claude under [D-024](#d-024-throwaway-prototypes-are-allowed-during-research).
Options considered: a free-tier trial with made-up data ([ChatGPT's R2/R8 §6](research/R2b-R8-chatgpt-product-and-design.md)); no trial.
Reasoning: R9's timing page already tests mark entry at no cost, and Figma covers visual comparison ([review 004](reviews/004-claude-on-chatgpt-r2-r8.md)).

## D-041: The weak-topic ranking rules, provisionally
Date: 2026-12-15 · Status: approved, constants provisional · Source: Dan's answer (Q67)
Decision: Academy ranks topics by **marks at stake** (adjusted share of marks lost × marks the topic is worth in a full set of papers), as set out in [R9](research/R9-academy.md#the-ranking). Timed papers count most (timed 1, untimed 0.7, with help 0.4); a paper from 60 days ago counts half; the nth repeat of a paper counts 0.5^n; a part with two topics counts 0.8 for each; a topic needs 5 weighted marks from 2 papers before it is labelled; weak at 35% or more lost, strong at 15% or less.
Options considered: ranking by days since review (Euly); by share lost alone; by marks lost alone; by marks at stake.
Reasoning: Marks at stake combines how badly and how often, as the brief requires (22 lost of 40 outranks 2 of 4), and every number can be checked by hand.
Consequences: The constants are checked against Dan's first ten real papers and adjusted if the list does not match where Dan knows marks were lost. Changing a constant is a new decision; the method stays.

## D-040: Topics are the exam board's specification codes
Date: 2026-12-15 · Status: approved · Source: Dan's answer (Q66)
Decision: Academy's topics are the specification's own content codes (88 for AQA A-level Maths 7357, such as "H5 integration by substitution and by parts"), with section totals shown alongside.
Options considered: specification codes; coarser groups such as sections; the sub-points inside each code.
Reasoning: They are what Dan revises against and refine D-019. Section totals give a quicker signal while evidence builds up; sub-points would be too fine for evidence to accumulate.
Consequences: Each subject needs its code list; Edexcel Further Maths and OCR Computer Science follow in the order of D-022.

## D-039: Run a three-week Google sign-in test
Date: 2026-12-15 · Status: approved; no longer blocks Chronos (D-052) · Source: Dan's answer (Q65)
Decision: Claude runs the throwaway test in [prototypes/r3-google-signin/](prototypes/r3-google-signin/): Dan creates a Personal-mode Google sign-in, signs in once on the PC, and runs a check on days 1, 8 and 22.
Reasoning: Proves the hourly sign-in problem is solved before Chronos depends on it ([R3a](research/R3a-google-calendar-connection.md)).
Consequences: The test runs in the background and blocks nothing else; other research continues meanwhile. If Personal mode is unavailable or a refresh fails, R3a's fallback is examined before Chronos is designed further.

## D-038: Chronos writes to its own "Entelechy" calendar
Date: 2026-12-15 · Status: approved, scopes widened by D-052 · Source: Dan's answer (Q64)
Decision: Chronos adds its blocks to a separate "Entelechy" calendar that Entelechy creates inside Dan's Google Calendar, not to the main calendar.
Options considered: a separate calendar (scopes `calendar.events.readonly` + `calendar.app.created`); the main calendar (`calendar.events.owned`); full access (`calendar.events`).
Reasoning: The blocks still show in Google Calendar in their own colour, and Entelechy can never change or delete Dan's other events, even through a bug ([R3a](research/R3a-google-calendar-connection.md#permissions-scopes)).
Consequences: Entelechy reads every calendar but writes only its own. The titles that may reach Nexus's AI provider under [D-030](#d-030-nexuss-ai-provider-sees-calendar-times-and-categories-not-event-names) are exactly the events in this calendar.

## D-037: The project brief is approved as v1.0
Date: 2026-12-15 · Status: approved · Source: Dan: "brief approved"
Decision: [PROJECT_BRIEF.md](PROJECT_BRIEF.md) is approved as v1.0, covering decisions up to D-036. Phase 0 is complete.
Consequences: The brief changes only when a new decision does. No more full reviews of the founding documents unless a major decision changes ([review 003](reviews/003-chatgpt-research-readiness.md)); the next reviews look at research findings, starting with R9 and the architecture options.

## D-036: Research owners
Date: 2026-12-15 · Status: approved · Source: Dan's answer to review 003's Phase 0 items
Decision: Claude owns the technical research (R1 with Dan, R3, R4, R5, R7, R9). ChatGPT owns products and design (R2, R6 challenged by Claude, R8 with Dan). Dan does the timing tests (R9) and answers the retrospective questions.
Consequences: The owners in [RESEARCH_PLAN.md](RESEARCH_PLAN.md) are confirmed.

## D-035: The repository becomes private
Date: 2026-12-15 · Status: approved · Source: Dan's answer (Q28) · superseded by D-079
Decision: SirMadao/Entelechy is made private. Dan changes the setting on GitHub, since Claude's sessions cannot.
Reasoning: The documents describe Dan's exams, routines and study habits.
Consequences: ChatGPT can only read the repository directly if it is given GitHub access; otherwise Dan pastes documents in. Personal data is still never committed ([AGENTS.md](AGENTS.md)).

## D-034: The PC is the main device; the iPhone is for the library
Date: 2026-12-15 · Status: approved, refines D-007 · Source: Dan's answer (Q7)
Decision: Dan opens Entelechy mainly on the Windows PC. The iPhone is used when Dan is at the library.
Consequences: Design starts from the PC. The iPhone must still do what is needed away from the desk, most likely the timer, logging marks and seeing today. Offline use and the timer on a locked iPhone stay in research (R4), because a library may have poor signal.

## D-033: Untested topics, skipped questions and mapping time
Date: 2026-12-15 · Status: approved · Source: Dan's round 7 answers (Q61 to Q63)
Decision:
1. Topics are labelled weak, strong or not enough evidence. Untested topics are never shown as strong and are listed with a suggestion to try a few questions.
2. Skipped question parts are left out of the ranking; a part attempted and scored 0 counts as 0. The fixed logging award is only for a whole paper; timer XP still counts.
3. Setting up a new paper by hand in 1.0 may take up to 10 minutes. This is timed on one real AQA paper during R9 before it is relied on.
Reasoning: From [review 003](reviews/003-chatgpt-research-readiness.md). No evidence is not the same as strength, and a skipped question is not a wrong answer.
Consequences: R9 builds these rules into the ranking and the timing tests.

## D-032: The first release is built in two steps
Date: 2026-12-15 · Status: approved · Source: Dan's round 6 answer (Q60)
Decision: The first release is built in this order. **1.0:** revision and past paper tracking, Cockpit, Chronos, the focus timer, basic XP, and storage, sync and backups. **1.1:** titles, quests and Nexus's AI features (including drafting topic mappings).
Reasoning: Recommended in [review 002](reviews/002-chatgpt-foundation-to-research.md). Everything depends on reliable records, and a full progression system with corrections and sync is not cheap.
Consequences: This is a build order only; nothing approved is removed. Until 1.1, Dan maps papers to topics by hand from the specification's topic list.

## D-031: Timer sessions can be paused; only unpaused time counts
Date: 2026-12-15 · Status: approved · Source: Dan's round 6 answer (Q59)
Decision: The focus timer has a pause button. Only unpaused time counts as focus time and earns XP. A session can be trimmed afterwards. Nothing tries to detect breaks automatically.
Consequences: Together with the 3-hour check ([D-023](DECISIONS.md)), this keeps timer minutes meaning deep work ([D-026](DECISIONS.md)).

## D-030: Nexus's AI provider sees calendar times and categories, not event names
Date: 2026-12-15 · Status: approved · Source: Dan's round 6 answer (Q58)
Decision: When Nexus sends calendar data to its AI provider, it sends only each event's time, length and an activity category (for example "revision" or "football"), plus the titles of blocks Dan placed from Chronos's activity list. Other event titles stay on Dan's devices.
Reasoning: Event titles can contain medical details, other people's names or private plans ([review 002](reviews/002-chatgpt-foundation-to-research.md)).
Consequences: Fixes level 3 of the allowlist in [R5](research/R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device).

## D-029: Corrections reverse XP; titles for scores are never taken away
Date: 2026-12-15 · Status: approved · Source: Dan's round 6 answer (Q57)
Decision: When Dan corrects a mistake (a duplicated paper, a session logged twice, a deleted record), the XP and any titles that came from it are reversed. A title earned for a result is never taken away because a later result is lower.
Consequences: XP is a ledger that is never edited; corrections add reversing entries, so every number can be traced ([R6](RESEARCH_PLAN.md#r6-progression-system-design)).

## D-028: Multi-topic parts split lost marks equally; repeats count less
Date: 2026-12-15 · Status: approved · Source: Dan's round 6 answers (Q55, Q56)
Decision:
1. Most question parts get one topic. A part can have up to two, and its lost marks are split equally between them, counting slightly less as evidence. Checking the mark scheme is optional.
2. A repeat of a paper Dan has already sat is recognised automatically, recorded as a repeat, and given less weight in the weak-topic ranking. It still earns timer XP.
Reasoning: Topic attribution is Academy's biggest data risk ([review 002](reviews/002-chatgpt-foundation-to-research.md)). A repeat shows improvement on familiar questions, not independent mastery.
Consequences: The exact weights are set when the ranking is designed and checked against Dan's real papers.

## D-027: Nexus drafts each paper's topic mapping; Dan checks it once
Date: 2026-12-15 · Status: approved · Source: Dan's round 5 answer (Q51)
Decision: When a new past paper is added, Nexus drafts which topic each question part tests. Dan checks and corrects the draft once, taking a few minutes, and the mapping is saved with the paper for any re-sit.
Reasoning: Mapping questions to topics is Academy's biggest job. Doing it once per paper, with a draft to check, keeps logging marks under 2 minutes.
Consequences: Without the AI layer (over the £2 cap, or offline), Dan maps the paper by hand from the specification's topic list ([D-019](DECISIONS.md)). Only the public paper is sent to the AI provider ([R5](research/R5-nexus.md)).

## D-026: XP keeps rewarding effort; the core must be useful without XP or Nexus
Date: 2026-12-15 · Status: approved · Source: Dan's round 5 answers (Q53, Q54)
Decision:
1. XP stays based mainly on timer minutes, so it rewards effort. Results (past paper scores, weak topics improving) earn titles, not XP.
2. Dan would use Entelechy without XP and Nexus, so the first release's tracking, Cockpit, Chronos and timer must stand on their own.
Options considered: shifting XP towards past paper results; keeping XP for effort.
Reasoning: Paying XP for scores would tempt generous marking, and results already have titles. Dan: "when the timer's on I do deep work", so timer minutes are focused time in practice. Dan's yes to Q53 means progression and Nexus enhance a useful core rather than prop up a weak one.
Consequences: R6 keeps the approved XP sources ([D-018](DECISIONS.md)). If design time runs short, progression and Nexus are cut before the core features. Dan also said Dan would not quit Entelechy (Q52); the friction limits in [PROJECT_BRIEF.md §11](PROJECT_BRIEF.md#11-constraints) and the speed targets in [VISION.md](VISION.md#how-we-will-know-it-is-working) stand anyway.

## D-025: Each past paper records how it was sat; mistake type is optional
Date: 2026-12-15 · Status: approved · Source: Dan's round 5 answer (Q50)
Decision: Each logged paper records how it was sat: timed, untimed, or with help. Each question part can optionally record a mistake type (for example slip, wrong method, didn't know the topic).
Reasoning: A paper done with help or without time pressure is weaker evidence of what Dan can do in the exam. Mistake types help explain lost marks, but making them required would slow logging.
Consequences: The weak-topic ranking counts timed, unaided papers most. Logging still has to meet the target of under 2 minutes for a paper whose topics are already mapped.

## D-024: Throwaway prototypes are allowed during research
Date: 2026-12-15 · Status: approved, amends D-003 · Source: Dan's round 5 answer (Q49)
Decision: During research Claude may build small throwaway prototypes, each answering one research question (for example, does a timer keep time with the iPhone locked; does Google stay signed in for weeks).
Reasoning: Some questions can't be settled by reading documentation ([review 001](reviews/001-chatgpt-vision-and-decisions.md)).
Consequences: Prototypes never become the real app, and building one does not choose a tech stack: that still needs Dan's explicit approval ([D-003](DECISIONS.md)). Each prototype's result is written up in the research it answers.

## D-023: No daily XP cap
Date: 2026-12-15 · Status: approved · Source: Dan's answer in the project chat
Decision: XP has no daily cap. Focus time earns 1 XP a minute however long the day, and logged past papers earn their award whenever they are logged.
Options considered: Euly's curve (full rate for 4 hours, half rate for the next 4, then nothing); counting old papers under a daily cap; no cap.
Reasoning: Dan: "I'm not logging old past papers and not revising 10 hours." The cap would rarely bite, and it makes XP harder to explain.
Consequences: This drops Euly's daily cap and the bulk-import guard proposed under D-019. The remaining risk is a timer left running by mistake. That is handled by asking Dan to confirm or trim any session over 3 hours before it earns XP, as Euly's progression review recommended. It is a check, not a cap.

## D-022: Past paper order, Nexus's voice and account, and no top three
Date: 2026-12-15 · Status: approved · Source: Dan's round 4 answers
Decision:
1. Past paper subjects are added in this order: Maths (AQA); Further Maths Core Pure 1 and 2 (Edexcel); Further Mechanics 1 and 2 (Edexcel); Computer Science (OCR).
2. Dan holds the AI account and pays for Nexus with Dan's own card.
3. Nexus talks like an ARPG guide.
4. "Today's top three" is dropped from Cockpit.
5. A simple chess and piano practice list in the first release feeds Cockpit's Forge suggestions.
Consequences: Topic lists from the specification are needed first for AQA Maths. Nexus's guide voice must still follow its rules: no nagging and no made-up facts ([R5](research/R5-nexus.md)).

## D-021: Nexus's monthly AI cap is £2
Date: 2026-12-15 · Status: approved · Source: Dan's round 3 answers
Decision: Nexus's language layer stops at £2 a month and falls back to Core. The £5 ceiling in D-010 still applies to everything.
Consequences: Still open: who holds the AI account and card, and Nexus's voice ([Q37](OPEN_QUESTIONS.md)).

## D-020: Cockpit keeps Transmission and Forge suggestions
Date: 2026-12-15 · Status: approved · Source: Dan's round 3 answers
Decision: Transmission stays on Cockpit and shows a quote from Dan's own quote list kept in Entelechy. Forge practice suggestions also stay.
Consequences: Forge is not in the first release, so its suggestions need some source of practice items: either a light practice list (for example chess and piano drills) or part of Forge moving into the first release ([Q47](OPEN_QUESTIONS.md)). "Today's top three" is still open (Q44).

## D-019: Past papers are logged per part, use the exam board's topics, and old papers count
Date: 2026-12-15 · Status: approved; the old-paper guard in its consequences is superseded by D-023 · Source: Dan's round 3 answers
Decision:
1. Marks are logged per question part (1a, 1b…), because parts can test different topics.
2. Topic lists come from each exam board's specification.
3. Papers sat before Entelechy count towards the weak-topic ranking and also earn XP ("yes old papers still count, with exp", read as XP).
Reasoning: Dan's answers.
Consequences: This overrides "papers sat before Entelechy earn no XP" in the XP recommendation. To stop a one-evening bulk import from inflating levels, R6 should add a guard, such as counting old papers on the day they are logged under a daily cap ([Q48](OPEN_QUESTIONS.md)).

## D-018: XP sources and revision data
Date: 2026-12-15 · Status: approved · Source: Dan's round 3 answers
Decision:
1. XP comes from the sources recommended in [PROJECT_BRIEF.md §10](PROJECT_BRIEF.md#10-progression): focus timer minutes (main source), fully logged past papers, a "plan kept" bonus when a timer session fills a planned Chronos block, and weekly quests. Ticks earn nothing; scores and improvement earn titles.
2. Revision records move from the Google Sheet into Entelechy, with a one-off import.
Consequences: R6 sets the amounts, caps and title thresholds. The Sheet is read once and then no longer needed.

## D-017: Nexus never reads the journal, may send notifications, and may use a small paid model
Date: 2026-12-15 · Status: approved · Source: Dan's round 2 answers in the project chat
Decision:
1. Nexus never reads Dan's journal, either on the device or through an AI provider.
2. Nexus may send notifications.
3. Nexus runs as a free Core plus a small pay-as-you-go AI model, at about 50p a month expected (options A + B in [research/R5-nexus.md](research/R5-nexus.md)).
Reasoning: Dan: "Nexus should not read my journal. It can send notifications." Dan accepted the estimated cost of about 50p a month.
Consequences: The rest of the Nexus proposal still awaits Dan's review: the monthly cap, who holds the AI account, and Nexus's voice ([Q37](OPEN_QUESTIONS.md)). Notifications on an iPhone affect the platform choice ([R4](RESEARCH_PLAN.md#r4-platform-and-architecture-options)).

## D-016: Cockpit starts from Euly's Cockpit, without quick capture
Date: 2026-12-15 · Status: approved · Source: Dan's round 2 answers in the project chat
Decision: Euly's Cockpit is the starting design for Entelechy's Cockpit. Quick capture is dropped.
Reasoning: Dan really liked Euly's Cockpit and never used its quick capture.
Consequences: Panels that rely on modules outside the first release need a choice each (Forge suggestions, Mission Control's top three, the Transmission quote from Athena). The proposal is in [PROJECT_BRIEF.md §6](PROJECT_BRIEF.md#6-first-release) ([Q44](OPEN_QUESTIONS.md)). Nexus's quick capture moves out of the first release.

## D-015: Chronos is a faster way to add things to Google Calendar
Date: 2026-12-15 · Status: approved · Source: Dan's round 2 answers in the project chat
Decision: Chronos is not a second calendar. It shows Dan's regular activities as blocks. Dan drags a block onto a time, or types the time, and Chronos adds the event to Google Calendar.
Options considered: a week planner like Euly's Chronos; a quick way to add events to Google Calendar.
Reasoning: Dan didn't use Euly's Chronos because Google Calendar already shows the schedule. What Dan wants is an easier way to add things to it.
Consequences: Google Calendar stays the place to look at the schedule, and Cockpit shows today. Chronos needs a Google connection that lasts. Euly asked Dan to sign in to Google about once an hour, which would make quick adding pointless ([R3](RESEARCH_PLAN.md#r3-integration-feasibility)). Revision blocks suggested from weak topics can appear among the activities.

## D-014: Past paper tracking is in the first release
Date: 2026-12-15 · Status: approved · Source: Dan's round 2 answers in the project chat
Decision: For each past paper, Dan records every question's topic, the marks available and the marks scored. Entelechy uses this to rank Dan's weakest topics.
Reasoning: Dan asked for it. Practice testing is one of the most effective ways to revise ([R2a §3](research/R2a-productivity-and-academic-apps.md#3-what-the-learning-science-says)), and marks per question are the best evidence of which topics are weak.
Consequences: Revision priorities come mainly from past paper results, not only from days since review. Each subject needs its topic list inside Entelechy. Logging a paper has to fit the 5 to 10 minutes a day, so Nexus can draft the question-to-topic mapping from the paper for Dan to confirm ([R5](research/R5-nexus.md)).

## D-013: Revision in Entelechy is tracking only; Anki and past papers do the revising
Date: 2026-12-15 · Status: approved · Source: Dan's round 2 answers in the project chat
Decision: Entelechy tracks revision. Dan revises with Anki and past papers. Entelechy has no flashcards or spaced-repetition scheduler of its own and does not replace Anki.
Options considered: replace Anki (R2a's FSRS proposal); sync with Anki; track only.
Reasoning: Dan: "Revision in Entelechy is only tracking as I will be using Anki and past papers."
Consequences: R2a's flashcard and FSRS proposals are out of scope for now ([Q39](OPEN_QUESTIONS.md) resolved). Reading review counts from Anki is a possible later integration. Where the tracking data lives (the Google Sheet or Entelechy) is [Q29](OPEN_QUESTIONS.md).

## D-012: The focus timer is in the first release
Date: 2026-12-15 · Status: approved · Source: Dan's round 2 answers in the project chat
Decision: A focus timer, the successor to Euly's Sanctuary, is part of the first release alongside the features in D-006.
Reasoning: Dan: "Timer in version one." The timer is also the most honest source of XP ([PROJECT_BRIEF.md §10](PROJECT_BRIEF.md#10-progression)).
Consequences: The first release is now revision and past paper tracking, Cockpit, Chronos and the focus timer. Whether Mission Control joins it is still open ([Q34](OPEN_QUESTIONS.md)).

## D-011: Progression is XP, titles and quests, with no inventory or combat
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Entelechy has RPG-style progression built on XP, titles and quests, possibly with one more element. There is no inventory system and no combat or enemies.
Options considered: subtle progress bars only; a full RPG character sheet; XP, titles and quests without inventory or combat.
Reasoning: Dan wants "a full RPG system but only like XP and titles and quests and maybe something else", without an inventory or fighting enemies. Dan liked Ascension (attribute ranks) in Euly.
Consequences: R6 designs XP, titles and quests first and considers Ascension-style attributes as the possible extra ([Q35](OPEN_QUESTIONS.md)). Where XP comes from in the first release is still open ([Q32](OPEN_QUESTIONS.md)).

## D-010: Running costs: £0 a month, up to £5 if justified
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: The target for AI and hosting is £0 a month. Up to £5 a month is acceptable if the cost is reasonable.
Options considered: £0, £5 or £20 a month.
Reasoning: Dan's answer.
Consequences: Paid hosting tiers and expensive AI models are out. Nexus must work at £0 and use paid AI only within a cap (see [R5](research/R5-nexus.md)). Yearly costs such as Apple's Developer Program (about £79 a year, more than £5 a month on its own) need a separate yes ([Q36](OPEN_QUESTIONS.md)).

## D-009: The assistant keeps the name Nexus
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: The built-in assistant is still called Nexus after the rename to Entelechy.
Consequences: Claude proposes what Nexus does and never sees in [research/R5-nexus.md](research/R5-nexus.md).

## D-008: Health data waits until after the first release
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Apple Health and other health data are not part of the first release.
Options considered: include Apple Health from the start (which needs a native iPhone app); defer it.
Reasoning: Dan: "health can wait." Reading Apple Health needs a native iPhone app, which adds cost and work before the core is proven.
Consequences: The platform choice (R4) does not have to support HealthKit for the first release. Sleep and health features (Euly's Rhythm) move to a later phase, and so does the question of health XP ([Q19](OPEN_QUESTIONS.md)).

## D-007: iPhone and Windows PC are the primary devices
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Entelechy must work well on an iPhone and a Windows PC. Other devices are not required.
Consequences: R4 compares platform options against these two devices.

## D-006: The first release does three things well
Date: 2026-12-15 · Status: approved, extended by D-012, D-014, D-018 and D-032 · Source: Dan's answers in the project chat
Decision: The first release focuses on:
1. **Revision tracking**: topics, reviews, difficulty, exams, and what to revise next.
2. **Cockpit**: a dashboard that shows the day's information at a glance.
3. **Chronos**: shows the Google Calendar schedule and makes it easier to add things to it.
Options considered: a broad first release covering many Euly modules; a narrow core.
Reasoning: Dan's answer to "if the first version could do only three things brilliantly". A narrow core avoids repeating Euly's sprawl.
Consequences: Google Calendar needs read and write access in the first release. Other modules wait until the core works; whether the focus timer (Sanctuary) and Mission Control join the first release is open ([Q32](OPEN_QUESTIONS.md), [Q34](OPEN_QUESTIONS.md)).

## D-005: Entelechy is built for Dan
Date: 2026-12-15 · Status: approved · Source: Dan's answers in the project chat
Decision: Entelechy is designed for one person, Dan. Accounts for other people, sharing and social features are out of scope.
Options considered: personal only; personal now and shareable later; a product for others.
Reasoning: Dan: "It's for me mainly." Designing for one user keeps the architecture, privacy and cost simple.
Consequences: No multi-user features. "Mainly" leaves a door open: offering Entelechy to anyone else later would need a new decision and extra privacy and security work (R7).

## D-004: The repository is the single source of truth
Date: 2026-12-15 · Status: approved
Decision: All plans, decisions, research and open questions live in this repository's documents. Chat agreements count only once written here.
Reasoning: Three collaborators (Dan, Claude, ChatGPT) work in separate conversations. A shared written record stops drift and repeated debates.
Consequences: Every assistant reads and updates these documents as part of its work.

## D-003: Research and planning before implementation
Date: 2026-12-14 · Status: approved, amended by D-024 (throwaway prototypes) · Source: founding
Decision: No tech stack is chosen and no application code is written until research and product definition are complete and Dan explicitly approves a stack.
Reasoning: Euly grew quickly and accumulated complexity. Entelechy should be designed deliberately.
Consequences: Phases 1 to 3 of the [roadmap](ROADMAP.md) are research, product and design work.

## D-002: Entelechy succeeds Euly as a fresh start
Date: 2026-12-14 · Status: approved
Decision: Entelechy is a new application. Euly is a reference for concepts and lessons, not a codebase to copy.
Reasoning: Entelechy aims to fundamentally improve usability, functionality, intelligence, design and gamification, which a rewrite allows more freely.
Consequences: Any reuse of Euly code needs its own decision.

## D-001: Name the project Entelechy
Date: 2026-12-15 · Status: approved
Decision: The project is called **Entelechy**, with the tagline "Entelechy — The art of becoming." It replaces the earlier working name Cortexus ("Architect your evolution").
Reasoning: Entelechy (Aristotle's *entelécheia*) means the full realisation of potential, which is the purpose of the app.
Consequences: The repository is renamed from Cortexus to Entelechy.
