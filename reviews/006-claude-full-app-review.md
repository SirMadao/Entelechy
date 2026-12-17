# Review 006: Claude's review of the whole app (logic, data, sync and security)

Reviewed: `main` at commit f5e856a (17 December 2026), live at https://entelechy.sirmadaoofficial.workers.dev. Written by Claude on 17 December 2026. ChatGPT is reviewing design, copy and progression feel in parallel (review 005), so design is only touched on briefly here.

Dan asked for the fixes on 17 December. M1 to M3 and N2 are fixed in PR 47; S1 (weekly export reminder), S2 to S7 follow in the next PR. Still open for Dan: re-sending another device's records from an export (S1) needs the server to accept records from a device other than the sender, which is a security trade-off to decide, and N1, N3 to N6.

**Verdict.** The foundation is sound. Records are immutable with device-made IDs, every write goes through one validated path, the server never merges, the timer stores timestamps rather than a counter, and overlapping focus from two devices is counted once. Pairing and the Google connection are careful: hashed device tokens in HttpOnly, SameSite=Strict cookies, a same-origin check on every write, a one-time state on Google sign-in, and the refresh token encrypted at rest. Typecheck passes and all 175 unit tests pass.

The real risks are at the edges: a device running an old copy of the app can silently and permanently miss new kinds of record; problems the app already detects (rejected records, broken sessions, overlaps) are never shown; a lost device cannot be revoked from the app; and the backup plan's third layer (the weekly export) is not built.

## What was checked

- Worker: every `/api/` route, pairing and device recognition, sync push and pull, the Google connection, token storage, the mirror into the Entelechy calendar, the D1 migrations and `wrangler.jsonc`.
- Device: storage and the single write path, sync client and scheduler, export and restore, the service worker, the timer storage.
- Shared rules: records and their validation, timer, XP, progression facts, Athlete XP, Chronos time maths (including the clock changes), IDs and days.
- Screens, for logic only: Cockpit, Odyssey, Chronos (Google actions, undo), Sanctuary, Sync and Data panels.
- Against DECISIONS (D-023, D-029, D-050 to D-055), ROADMAP's 1.0 list and the R4/R7 backup plan.
- Ran: `npm run typecheck` and `npm test` (22 files, 175 tests, all pass). I did not run the e2e suite or test on the live site.

## Must fix

**M1. A device on an old version of the app can lose records for good, silently.** When a device pulls records, any record its copy of the app does not recognise (for example a new kind like `workout.create`, added after that copy loaded) is skipped, and the sync position still moves past it ([write.ts:58](../app/src/db/write.ts), [client.ts:73-75](../app/src/sync/client.ts)). After the app updates, that device never asks for those records again, so it shows less data than the other device forever, with no warning. This is likely on the iPhone: a home-screen app can keep old code in memory for days, and nothing tells it a new version exists ([main.tsx:16](../app/src/main.tsx)). This has already come close to happening: PR 41 noted that older copies skip mistake-type records and asked for devices to be reloaded after the deploy, but a reload does not fetch the skipped records again. Fix in outline: don't move the sync position past a record the device couldn't read (or keep such records and re-check them after an update), and have the app notice a new version and reload.

**M2. A lost or stolen device can't be cut off from the app.** The server can revoke a device (`/api/devices/…/revoke`), but nothing in the app lists devices or offers Revoke. A paired device's cookie lasts 400 days, and any paired device can read everything, delete any Google Calendar event (D-052) and revoke the others. Today the only way to cut one off is a hand-made API call or changing the database. Fix: a short device list with last-seen times and a Revoke button in the Sync panel.

**M3. Problems the app already detects are never shown to Dan.** Three places record a problem and then say nothing:
- Records the server rejects are taken out of the send queue and saved in a list no screen reads ([client.ts](../app/src/sync/client.ts), `rejectedRecords` is unused). They stay on that device only, so the two devices quietly disagree.
- A timer session whose events don't fit together is dropped from every total and XP ([timer.ts:47](../app/src/db/timer.ts)), and `broken` is never shown.
- The overlap between two devices' sessions is resolved automatically (fine), but the timer code says Dan should be shown it after a sync so he can keep one ([shared timer.ts](../shared/src/timer.ts), `overlapMs`), and nothing uses it.
Each is rare, but when one happens Dan loses focus time, XP or data without knowing. Fix: one "Needs attention" line in the Sync panel.

## Should fix

**S1. The backup plan is two-thirds built.** R4/R7 promises three layers: every device holds everything (built), D1's 7 days of history (automatic), and a weekly export file on the PC (not built: Export is a manual button with no reminder). Two more gaps:
- If the server's data were lost, restoring an export only re-sends the restoring device's own records ([backup.ts:85](../app/src/db/backup.ts)), and the server refuses records made by another device ([sync.ts:33](../worker/src/sync.ts)). So the iPhone's records could only ever come back from the iPhone itself. Restore needs a way to re-send another device's records from a trusted export.
- *(Corrected 17 December: the app already asks the browser to keep its storage, on opening and on pairing. This point is withdrawn.)*

**S2. Cockpit and Odyssey can show the wrong running session.** Both take the first unfinished session from any device ([Cockpit.tsx:165](../app/src/ui/Cockpit.tsx), [Odyssey.tsx:24](../app/src/ui/Odyssey.tsx)). Sessions are oldest first, so a session left running on the phone shows on the PC as live, adds to "Focus today" and counts up to 3 hours of XP, and it can hide the session actually running on the PC. It only settles when the phone is opened again. Fix: prefer this device's open session, and show another device's as "running on iPhone" without live XP.

**S3. One failing Google change can stop all later ones.** The mirror runs changes soonest-first and stops at the first error ([mirror.ts:92](../worker/src/mirror.ts)). If Google keeps refusing one block, it is retried first every time and the blocks after it never reach the calendar. The error only appears when Chronos is open, and server logs are turned off ([wrangler.jsonc:24](../wrangler.jsonc)), so there is no record of it. Fix: skip a failing block, carry on with the rest, and keep the last error per block for Chronos to show.

**S4. A Google setup mistake wipes the connection.** When Google's token service answers 400 or 401, the Worker deletes the stored refresh token ([google.ts:142](../worker/src/google.ts)). That is right for an expired sign-in, but a 400 or 401 also comes back for a wrong client secret, so a typo in a secret forces a full reconnect. Separately, the token is encrypted with a key made from the client secret, so changing the secret makes the stored token unreadable and every Google call fails with a bare "server error". Fix: delete only on Google's `invalid_grant`, and give a clear message when the token can't be decrypted.

**S5. Deleting a Google event: two things Dan should know.** D-052 says deleting a Google event "always asks once"; the app uses a 7-second Undo instead. That is reasonable, but the decision and the code disagree, so one should change. Also, if Dan organised a meeting with guests, deleting it from Chronos cancels it for everyone, as it would in Google Calendar. A one-line warning for events with guests would prevent a surprise. *(The second point is Google's documented behaviour; I haven't tested it against Dan's calendar.)*

**S6. Chronos is an hour off on the two clock-change days.** The day view places blocks by counting minutes from midnight ([Chronos.tsx:196](../app/src/ui/Chronos.tsx)). On 28 March and 31 October that is wrong by an hour after 1 am. A block at 10:00 shows at 09:00 (or 11:00), and dragging or saving it there moves it by an hour. Checked against the code's own `londonInstant`: 10:00 on 28 March 2027 draws at 540 minutes instead of 600. Fix: use `minuteOfDay`, which is already correct.

**S7. "Plan kept" XP is easy to claim after the fact.** `plansKept` ([xp.ts:106](../shared/src/xp.ts)) pays +10 for any block that focus covered, including a block drawn after the session ended and blocks stacked on top of each other (one session can fill three overlapping blocks for +30). Dan has said he won't farm XP (D-022), so this is about the number meaning something, not cheating. Fix: only count blocks made before the focus started, and count overlapping blocks once.

## Nice to have

- **N1. Pairing lockout.** The 10-failures-an-hour limit is shared by everyone ([auth.ts:79](../worker/src/auth.ts)), so anyone who finds the site can stop Dan pairing a new device for an hour by typing wrong passphrases. It also means the passphrase is the only key to everything: it should be long (four or more random words).
- **N2. The offline copy of the app can be overwritten by an error page.** The service worker saves whatever the server returns for a page load, even a 500 or a Cloudflare error ([sw.js:29](../app/public/sw.js)). Save only good responses.
- **N3. Edits are ordered by each device's clock.** "Latest wins" uses the time the device says it made the record. If the phone's clock were wrong, an older edit could beat a newer one. Phones and PCs keep good time, so this is a note, not a bug.
- **N4. Events with the same title and time on two calendars are shown once** ([google.ts:231](../worker/src/google.ts)). Which copy is kept depends on which calendar answers first, so a Chronos block can occasionally appear twice (once as a block, once as a Google event).
- **N5. Server logs are off.** Turning on Workers observability (free tier) would make S3-type failures visible. Logs must not include record bodies or tokens.
- **N6. Security headers.** The app sends no Content-Security-Policy. React escapes everything and there is no third-party script, so the risk is low, but a strict policy costs one header and limits damage if a bug is ever introduced, which matters more now that any paired page can delete calendar events.

## Gaps against the 1.0 brief and the plan

- 1.0 is "revision and past papers, Cockpit, Chronos, the focus timer, basic XP, and storage, sync and backups" (D-032). Backups are not finished (S1), and the Practice and Transmission panels on Cockpit are still waiting for screens.
- Titles, quests, achievements and Athlete were brought forward from 1.1 and later (D-054, D-055) while 1.0's backup and sync-safety work is open. Each was Dan's call, but the order matters: M1 to M3 and S1 protect everything those features earn.
- The three-week Google sign-in test (D-039) runs to 6 January; nothing in the app records its result yet.

## Design notes for ChatGPT (brief)

- The sync and data panels need room for M2 (devices) and M3 (needs attention).
- A running session on another device needs its own state on Cockpit (S2).
- Deleting a Google event with guests needs a warning (S5).

## Suggested order

M1, M3 and M2 first (one small PR each), then S2, S3 and S4, then S1's weekly export. S5 to S7 and the Nice to haves can wait for a quiet day.
