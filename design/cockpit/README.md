# Cockpit design (approved)

Approved by Dan on 15 December 2026 ([D-046](../../DECISIONS.md)). Mock-ups by ChatGPT in the Aether direction, made more futuristic and JARVIS-like ([D-043](../../DECISIONS.md), [D-045](../../DECISIONS.md)).

| File | What |
|---|---|
| `cockpit-desktop.html` | Desktop Cockpit, 1440 × 900, with a motion preview (replay, +90 XP, level up). Open in a browser. |
| `cockpit-iphone.html` | iPhone Cockpit, 390 × 844 |
| `cockpit-desktop.png`, `cockpit-iphone.png` | Still frames of both, captured by Claude |

These are design references drawn on a canvas, not app code. All data in them is made up.

## Notes for building it (Claude, 15 December 2026)

- **Academy panel.** The mock-up lists weakest topics by name with a percentage. Under [D-040](../../DECISIONS.md) and [D-041](../../DECISIONS.md) the list is ordered by marks at stake, and each topic shows its specification code and title (for example "H5 Integration by substitution and by parts"). The percentage shown should be the share of marks lost, labelled as such, so a higher bar means weaker.
- **Labels.** Weak, strong and not enough evidence ([D-033](../../DECISIONS.md)) need a non-colour cue as well as colour.
- **Briefing.** In 1.0 the briefing is written by Nexus Core from fixed rules, and must not repeat what the panels already show ([PROJECT_BRIEF.md §6](../../PROJECT_BRIEF.md#6-first-release)).
- **Motion.** Keep the "pause motion" switch Euly had, and turn motion off when the system asks for reduced motion ([D-045](../../DECISIONS.md)).
