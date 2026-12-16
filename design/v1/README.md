# V1 design handoff

The screen reference for Entelechy 1.0's four main modules, on desktop (1440 × 900) and iPhone (390 × 844). Dan sent it on 16 December 2026 ([D-049](../../DECISIONS.md)). It builds on the approved Cockpit ([D-046](../../DECISIONS.md), [design/cockpit/](../cockpit/)).

- [entelechy-v1.html](entelechy-v1.html): the interactive handoff. Open it in a browser and pick a module and Desktop or iPhone. It works offline: fonts and artwork are embedded, and nothing is fetched.
- Screenshots: [cockpit desktop](cockpit-desk.png) · [cockpit iPhone](cockpit-phone.png) · [academy desktop](academy-desk.png) · [academy iPhone](academy-phone.png) · [chronos desktop](chronos-desk.png) · [chronos iPhone](chronos-phone.png) · [sanctuary desktop](sanctuary-desk.png) · [sanctuary iPhone](sanctuary-phone.png)

The data is made up throughout, and the handoff says so: "exam mappings are illustrative", "XP rates are illustrative", and Chronos has "no live sync".

## Visual rules (from the handoff)

- **Fonts.** Orbitron Bold for headings and key figures, Inter for body text, and IBM Plex Mono for technical labels. All three are SIL Open Font License and are served by the app itself, not from Google Fonts.
- **Colours.**
  - Blue-black panels.
  - Cyan `#51DEFF`, the accent.
  - Gold `#FFC15A`, for XP and section labels.
  - Violet `#AF9BFF`, for weak topics and past papers.
- **Outlines and buttons.** Holographic outlined digits only on the largest figures. Primary actions have a cyan fill, a bright edge, a soft glow and corner brackets.
- **Motion.**
  - The title streak sweeps across in 5.2 s on desktop and 2.6 s on iPhone.
  - Reactor rings counter-rotate, and the level badge's rim rotates.
  - The timer fills in 600 ms. XP sweeps across 30 segments, with "+90 XP" floating up on a gain.
  - Level-up flashes gold.
  - All motion respects reduced-motion settings.
- **Cockpit build.** The Cockpit's background is a static picture with animated layers on top. In the real app, the content on top is rebuilt as accessible components.

## Build notes: where the handoff meets earlier decisions

The decisions in [DECISIONS.md](../../DECISIONS.md) win wherever the made-up demo behaviour differs. These are the places it matters:

| Module | In the handoff | What the build does |
|---|---|---|
| Academy | "Weakest topics" ranks one paper by raw marks lost (−7, −3…) | Ranks by marks at stake across all papers, with timed papers weighted, recency, repeats and "not enough evidence" ([D-041](../../DECISIONS.md), [D-033](../../DECISIONS.md)). Per paper, the marks-lost list shown is fine. |
| Academy | The table arrives already mapped (part → spec code → topic) | That is the re-sit case. A new paper needs mapping first, by typing topic words such as "2 5 integration by parts" (Dan's preference, [R9](../../research/R9-academy.md)). That step still needs a design. |
| Chronos | "Open in Google Calendar" opens a Google Calendar draft; the event saves only when Dan presses Save | [D-038](../../DECISIONS.md) has Chronos write straight into its own "Entelechy" calendar. The draft link needs no sign-in, so it is a good stopgap until the sign-in test finishes on 6 January; then Chronos switches to writing directly. |
| Sanctuary | Counts down a planned length ("17:54 · 32 of 50 min") | Sessions stay stored as count-up events ([D-031](../../DECISIONS.md)). The planned length is an extra optional field, and the countdown and its end-of-session notification are worked out from it. |
| Sanctuary | Subject and topic pickers | A session records what it was for. This needs a small activity list (subjects, topics and practice items): new data, defined with the 1.0 data model. |
| Cockpit, Sanctuary | "Focus today … of 3h", "This week … / 15h", "Daily goal 3h" | New goal settings. They are harmless but not decided; they default to off until Dan sets them. |
| Sanctuary | "+64 XP" for 32 minutes | XP is 1 per focused minute ([D-023](../../DECISIONS.md)). |
| Cockpit | Briefing text | Written by Nexus in 1.1. In 1.0 the briefing is a simple rule-based line, or hidden. |
