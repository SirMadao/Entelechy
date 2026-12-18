# Nexus: setup and screens (D-057)

Logic is built (shared/src/nexus, app/src/nexus, worker/src/nexus.ts). This page has the two things still needed: Dan's one-off setup, and the prompt for ChatGPT to build the screens.

## Dan's setup (about 10 minutes, once)

1. **Anthropic API account.** Sign up at console.anthropic.com (separate from a claude.ai subscription). Under Billing, buy the smallest prepaid credit and leave **auto-reload off**. That balance is the final stop if anything went wrong; Entelechy's own cap stops at £2 a month first.
2. **API key.** In the Console, create an API key. In Cloudflare, open the **entelechy** Worker → Settings → Variables and Secrets → Add → type *Secret*, name `ANTHROPIC_API_KEY`, paste the key. (Or `npx wrangler secret put ANTHROPIC_API_KEY`.) Never put it in a file or a chat.
3. **"Hey Siri, Nexus" on iPhone (optional).** Shortcuts app → New Shortcut, name it **Nexus**:
   - *Dictate Text* (language English (UK), stop listening: After Pause)
   - *URL Encode* the Dictated Text
   - *Open URLs*: `https://entelechy.sirmadaoofficial.workers.dev/#/nexus?said=` followed by the URL Encoded Text
   Then "Hey Siri, Nexus", say the command, and Entelechy opens with it ready to confirm.
4. **"Hey Nexus" on the PC.** In Chrome or Edge, switch it on in Nexus's settings. The first time, the browser downloads its on-device speech model so listening stays on the PC. It works while Entelechy is open.

## Prompt for ChatGPT (screens)

> You are building the Nexus screens for Entelechy (repo SirMadao/Entelechy, React + TypeScript, Aether design). Claude has built all the logic; do not change files under `shared/src/nexus`, `app/src/nexus` or `worker/`. Read `DECISIONS.md` D-057 and `design/nexus-handoff.md` first.
>
> Build:
> 1. **Nexus panel**, opened with a JARVIS-style animation (Dan asked for it: a glowing core or ring that expands and pulses while listening and while Nexus speaks, then settles; keep it under a second and respect `prefers-reduced-motion`). It opens from a mic button in the top bar on every screen, from `#/nexus`, and when "Hey Nexus" is heard. It has a text box, a large mic button (tap to talk: `listen()` from `app/src/nexus/speech.ts`, showing live words from `onHeard`), and the conversation. Send what Dan said or typed to `askNexus(db, said)` from `app/src/nexus/nexus.ts`.
> 2. **Reply and confirm sheet.** Show `answer.reply` (and speak it with `speak()` only if Dan used his voice). List each of `answer.actions` as a line using `describeAction(action, nexusWorld(records, now))`, each with a cross to drop it, then one **Confirm** button that calls `applyActions(db, kept)`. If `answer.choose` is set, show those as options to pick one. Show `answer.problems` in small muted text ("Couldn't use: …"). After saving, show "Saved" with an Undo that deletes the new records the normal way (workout/stretch: `athlete.delete`; block: `block.delete`; tick: `revision.delete`; match/result: `sport.delete`, using the returned refs).
> 3. **Source line on every reply** (required by R5): "On this device" when `answer.source.where === "device"`, otherwise "Sent to Anthropic · Claude Haiku 5.5 · 0.1p · £0.04 of £2 this month" from the source fields.
> 4. **Nexus settings** (in Settings): language layer on/off (`languageLayerOn`/`setLanguageLayer`), this month's spending from `nexusStatus()`, and a **"Hey Nexus"** switch. Before switching it on, call `listenPrivacy()`: "on-device" → start `listenForWakeWord()`; "can-download" → a button that calls `prepareOnDevice()` first; "browser-service" → explain it stays off on this browser and the mic button still works. On wake, open the panel; on command, send it to `askNexus`. Remember the switch per device in the app's settings and restart it when the app opens (from a tap if the browser asks).
> 5. **iPhone Shortcut hand-off.** On app start, `saidFromUrl(location.href)`; if it returns text, open the Nexus panel and ask with it, then clear `said` from the address.
> 6. **Weekly review** card on Cockpit on Sundays and Mondays: `loadWeekFacts(db)` then `weeklyReview(db, facts)`; show `written` if present, otherwise `lines`, with the source line.
> 7. **Nudges**: `loadNudges(db)` when Cockpit opens and every 15 minutes; show at most one at a time as a small dismissible toast, call `markNudgeShown(db, id)` when shown; if it has `command`, a button sends it to `askNexus`.
> 8. **Draft mapping button** on "Map a new paper": paste box or PDF picker → `draftMapping(subject, component, { text } | { pdf })` → put `rows` into the grid for Dan to check, show `problems` above it, and say "Check every row before saving."
>
> Keep everything plain and calm (Dan found Academy confusing at first). No streak or guilt wording. Use existing Aether components and tokens. Small PRs, with `npm run check` passing.
