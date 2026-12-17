# Review 007: one fix list from reviews 005 and 006

Written by Claude on 17 December 2026. This merges ChatGPT's design review (005, pasted into the project chat by Dan) with Claude's logic, data and security review ([006](006-claude-full-app-review.md)), plus Dan's request the same evening for a timer length he can type himself.

**Owners.** Claude owns logic, data, sync and security. ChatGPT owns UI, layout, copy and motion. Some design findings need logic first; those are marked **Claude → ChatGPT**: Claude provides the logic, then ChatGPT builds the screen.

## Done (17 December)

| Item | Where |
|---|---|
| Records a device can't read are kept, every device re-fetches once, the app reloads onto a new version (006 M1) | PR 47 |
| Paired devices with Revoke on the Device page (006 M2) | PR 47 |
| Needs attention: refused and held records, broken sessions, cross-device overlaps (006 M3) | PR 47 |
| Offline copy never replaced by an error page (006 N2) | PR 47 |
| Cockpit and Odyssey show this device's running session first (006 S2) | PR 48 |
| Google mirror carries on past a refused block; clearer Google sign-in errors (006 S3, S4) | PR 48 |
| Deleting a Google event you organised says it cancels it for guests (006 S5) | PR 48 |
| Chronos correct on clock-change days (006 S6) | PR 48 |
| "Plan kept" only for real plans; stacked blocks pay once (006 S7, D-053 refined) | PR 48 |
| Weekly export reminder on the PC (006 S1, part) | PR 48 |
| Typed timer lengths: `parsePlannedLength` in shared/src/timer.ts reads "45", "1h30", "1:30" (1 to 600 minutes) | PR 48 (logic only) |

## Must fix next

1. **Mark entry overflows on the phone** (005 Must 1). The mistake-type selectors overflow at 390px. **ChatGPT.**
2. **Show what the timer is tracking** (005 Must 2). The timer records an activity already (`activityId` on the start event, which Practice uses). **Claude → ChatGPT:** Sanctuary needs an activity picker above the dial that passes `activityId` to `startSession`, and Cockpit's "Choose an activity" should open it. No new logic is needed. ChatGPT builds the picker.
3. **Pick any timer length** (Dan, 17 December). **Claude → ChatGPT:** the logic is done (`parsePlannedLength`, and records accept 1 to 600 minutes). ChatGPT replaces the 25/50/90 dropdown with presets plus a typed length, and the saved length can be any value.
4. **Reveal the edited Chronos draft and say where it saves** (005 Must 3). **ChatGPT.**
5. **Tell local save apart from sync failure** (005 Must 4). **Claude → ChatGPT:** the sync status already separates offline, error and unpaired (`useSyncStatus`), and the outbox knows how many changes are waiting. Claude adds a "changes waiting to sync" count if ChatGPT wants it in the footer. ChatGPT writes the wording ("Saved on this device · Sync failed · Retry") and keeps toasts clear of Save.

## Should fix

6. **Re-sending another device's records from an export** (006 S1). This is a security trade-off for Dan to decide: the server only accepts records from the device that made them. Claude's recommendation is to allow it only on the Device page's Restore, for devices that were once paired. **Dan decides; Claude builds.**
7. **Revise next first, touch-friendly mapping, Skip and Save always in reach** (005 Should 1). **ChatGPT.**
8. **Filter titles and achievements, make automatic titles clear, put the quest action above Drop** (005 Should 2). **ChatGPT.** Earned and in-progress state already comes from `progression()`.
9. **Hide the Practice placeholder; show the current module in the phone menu** (005 Should 3). **ChatGPT.**
10. **One heading, numeral and button style across Academy and Chronos** (005 Should 4). **ChatGPT.**
11. **Style the new Needs attention and Paired devices panels** (PR 47 uses plain styles). **ChatGPT.**

## Nice to have

12. Motion only for state changes; respect the system's Reduce Motion (005). **ChatGPT.**
13. A recap for a finished learning window and the next planned activity on Cockpit (005). **ChatGPT**, with data from the existing plan list.
14. A simpler Device page (005). **ChatGPT.**
15. Pairing lockout and passphrase length, edit order by device clock, duplicate events across calendars, server logs, a Content-Security-Policy (006 N1, N3 to N6). **Claude**, when there's a quiet day.

## Prompt for ChatGPT

Paste this into ChatGPT:

```
Read reviews/007-combined-fix-list.md in github.com/SirMadao/Entelechy (main). It merges your review 005 with Claude's review 006. Claude has merged the logic fixes (PRs 47 and 48). Build the UI items marked ChatGPT or Claude → ChatGPT, in this order, as small PRs:

1. Mark entry on phones: no overflow at 390px, with the mistake-type reason on its own full-width row for parts that lost marks, plus a visible Skip and a sticky marked-count and Save row.
2. Sanctuary: an activity picker above the dial. Pass the chosen activity's id as activityId to startSession (app/src/db/timer.ts), keep its name visible while the session runs, and preselect it when coming from Practice. Make Cockpit's "Choose an activity" open this picker.
3. Sanctuary: let Dan type any length. Keep 25/50/90 as quick presets, add a typed length read with parsePlannedLength from shared/src/timer.ts (accepts "45", "1h30", "1:30"; 1 to 600 minutes; null means invalid), and show a saved custom length properly.
4. Chronos: when a time is typed, scroll the grid to the draft and outline it briefly, and say where the block will be saved before saving.
5. Sync status: say "Saved on this device · Sync failed · Retry" when that's true, and keep toasts clear of Save buttons. Statuses come from useSyncStatus in app/src/state.ts. Ask Claude if you need a count of changes waiting to sync.
6. Style the Needs attention panel (app/src/ui/AttentionPanel.tsx) and the Paired devices panel (app/src/ui/DevicesPanel.tsx). Don't change what they do.
7. Then the Should fix and Nice to have items marked ChatGPT in 007.

Rules: stay in the approved stack, don't change anything in shared/ or worker/, keep every existing test passing, and add e2e checks for new flows at both the desktop and iPhone sizes in playwright.config.ts. Write in British English.
```
