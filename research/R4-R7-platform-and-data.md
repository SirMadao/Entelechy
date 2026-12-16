# R4 + R7: Platform, sync, offline and data safety

Status: **platform chosen**: installable web app, local-first ([D-044](../DECISIONS.md)); one-week iPhone test approved ([D-047](../DECISIONS.md)), in [prototypes/r4-iphone-pwa/](../prototypes/r4-iphone-pwa/) · Written by Claude, 15 December 2026 · Part of [R4](../RESEARCH_PLAN.md#r4-platform-and-architecture-options) and [R7](../RESEARCH_PLAN.md#r7-privacy-security-and-data-ownership) in the research plan

This document compares the kinds of app Entelechy could be on Dan's Windows PC (the main device, [D-034](../DECISIONS.md)) and iPhone (the library, offline-prone), and proposes how data lives, syncs, stays private and is backed up. It names **kinds** of platform, not frameworks or languages: choosing the stack is a separate decision for Dan after this one ([D-003](../DECISIONS.md)). Health and on-device AI are not 1.0 needs ([D-008](../DECISIONS.md), [D-032](../DECISIONS.md)); they only have to stay possible.

## Recommendation in brief

1. **One installable web app** (a "PWA") on both devices: installed from Edge or Chrome on the PC and added to the Home Screen on the iPhone. One codebase, no app store, £0 a month. *(Dan to decide, Q70.)*
2. **Local-first:** each device keeps a full copy of Dan's data and works fully offline. A small free server (the same one that holds the Google connection, [R3a](R3a-google-calendar-connection.md)) passes changes between the devices and keeps a copy. If the server disappeared, both devices would still work and the data could be exported.
3. **The timer is a record of timestamps, not a ticking clock,** so it is correct however long the iPhone is locked. What a web app cannot do on iPhone is show a live countdown on the Lock Screen; it can still send a notification (iOS 16.4 or later, Home Screen apps only).
4. **Three layers of backup:** every device holds everything; the server keeps 7 days of history; and a weekly export file lands on Dan's PC. Restoring is rehearsed before 1.0, not assumed.
5. **A native iPhone app waits until health data does.** Apple Health has no web route, so the health phase will need one ([Q36](../OPEN_QUESTIONS.md), about £79 a year). A web app can later be wrapped as an iPhone app without starting again.
6. **Prove the iPhone part first.** A throwaway test page on Dan's iPhone for one week: timer across a locked phone, offline use at the library, a notification, and data still there after days unused. *(Dan to approve, Q71.)*

## The options

| | A. Installable web app on both (recommended) | B. Native iPhone app + web app on the PC | C. Native apps on both | D. Ordinary website, nothing installed |
|---|---|---|---|---|
| What Dan installs | "Install" in Edge on the PC; "Add to Home Screen" on the iPhone | An iPhone app, plus the web app on the PC | An iPhone app and a Windows app | Nothing: bookmarks |
| Codebases | One | Two (or one shared core with an iPhone shell) | Two, or one cross-platform framework | One |
| Recurring cost | £0 | About £79 a year for Apple's Developer Program ([Q36](../OPEN_QUESTIONS.md)); a free Apple account's builds stop working after 7 days ([Expo](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid)) | Same | £0 |
| Offline | Yes, both devices | Yes | Yes | Poor on iPhone: Safari deletes a website's stored data after 7 days of not visiting it ([WebKit](https://webkit.org/?p=10218)) |
| Timer after iPhone locks | Correct when reopened; notification at a set time possible; **no live Lock Screen countdown** | Correct; Lock Screen countdown (Live Activity) | Same as B | As A, but data loss risk |
| Notifications on iPhone | Yes, iOS 16.4+, Home Screen only ([WebKit](https://webkit.org/?p=13878)) | Yes | Yes | No |
| Keyboard-first on the PC | Yes | Yes | Yes | Yes |
| Health later (Apple Health) | Needs an iPhone wrapper or app then | Ready | Ready | No |
| Time to build | Shortest | Longer | Longest | Shortest |
| Main risk | Apple changes web app rules; storage eviction (mitigated below) | Twice the work before the core is proven | Most work; Windows native has little benefit | Data loss on iPhone |

**Why A.** It meets every 1.0 requirement at £0, and the PC (the main device) gets a full desktop-class app with keyboard shortcuts. The one thing a native iPhone app adds for 1.0 is the Lock Screen countdown, which is nice but not needed: the timer is correct either way. Native becomes worth its cost when health data arrives, and by then the core will be proven.

**What would make A wrong.**
- **Storage on the iPhone gets wiped.** Home Screen web apps get the same storage allowance as Safari, can ask to be made persistent, and count days by their own use, not Safari's ([WebKit storage policy, iOS 17+](https://webkit.org/?p=14403)). Apple has called deleting a Home Screen app's data a bug. Even so, the iPhone is never the only copy: the server and the PC hold everything, so a wipe costs a re-sync, not data. The test (Q71) checks it.
- **Dan finds the missing Lock Screen countdown matters.** Then B, with its yearly fee, is the answer, and the shared web core carries over.
- **Apple restricts web apps further.** The PC is unaffected, and B is the fallback.

## How data lives and syncs

**Every change is a small record with an ID made on the device** (for example "attempt 7f3… created", "session 91c… paused at 17:02"). Each device stores them locally and sends new ones to the server when it can; the server stores them and hands each device what it hasn't seen. Nothing is ever lost because of being offline: it waits.

Most of Entelechy's data is naturally conflict-free, because it is added rather than edited: attempts, part marks, timer sessions and XP ledger entries ([D-029](../DECISIONS.md)). The few things that are edited (a paper's mapping, an activity's default length, a correction) keep a change log ([R9](R9-academy.md#data-specification)); if both devices edited the same field while offline, the later edit wins and the earlier one stays visible in the log.

**Duplicates cannot happen by resending,** because each record's ID is made once, on the device. The same idea already prevents duplicate calendar events (R3a, proven on day 1 of the sign-in test).

**Two timers.** While both devices are online, starting a timer on one stops or hands over the other. Offline, they cannot know about each other, so overlapping sessions are shown to Dan on sync to keep one, and overlapping minutes never earn XP twice ([review 003](../reviews/003-chatgpt-research-readiness.md)).

**The timer** stores its start time and every pause and resume as timestamps. The display is worked out from them, so sleep, a locked phone or a closed tab cannot make it wrong. An unfinished session is settled the next time Entelechy opens ("Finish at the last time seen, or trim?"), and sessions over three hours are confirmed first ([D-023](../DECISIONS.md), [review 004](../reviews/004-claude-on-chatgpt-r2-r8.md)).

**The server** is a few hundred lines on Cloudflare's free plan: 100,000 requests a day and, for its database (D1), 5 GB and 100,000 rows written a day ([Cloudflare pricing](https://developers.cloudflare.com/workers/platform/pricing/)). Entelechy will use a tiny fraction. It is the same server as the Google connection, so there is one thing to host, not two. Euly already used Cloudflare, so Dan has an account.

## Privacy and security (R7)

| Data | Lives on | Reaches the server? | Reaches Nexus's AI provider? |
|---|---|---|---|
| Revision records, past papers, marks, mappings | Both devices | Yes, to sync | Only what [R5's allowlist](R5-nexus.md#what-nexus-may-see-and-what-may-leave-the-device) allows (1.1) |
| Timer sessions, XP ledger | Both devices | Yes | Totals only (1.1) |
| Calendar events | Google is the authority; devices keep today's and this week's copy | Passes through, not stored beyond what Cockpit needs | Times and categories only ([D-030](../DECISIONS.md)) |
| Google refresh token | **Server only**, encrypted | Yes | Never |
| Quote list, practice list | Both devices | Yes | No |
| Journal (later) | Devices; to the server only end-to-end encrypted | Only as unreadable ciphertext | Never ([D-017](../DECISIONS.md)) |
| Health (later) | iPhone, then devices | Decided with health | Never |

- **In transit and at rest.** All traffic is HTTPS. Cloudflare encrypts D1 at rest with AES-256, with keys Cloudflare holds ([D1 data security](https://developers.cloudflare.com/d1/reference/data-security/index.md)). That protects against a stolen disk, not against Cloudflare itself. That is acceptable for revision and timer data. Sensitive later data (journal, health, money) should be encrypted on the device with a key the server never sees.
- **Who can reach the server.** Only paired devices, each with its own long-lived cookie set by the server (R3a). Dan can list and revoke devices from the PC. There is no password to leak and no account for anyone else ([D-005](../DECISIONS.md)).
- **Authority for each kind of data** ([review 001](../reviews/001-chatgpt-vision-and-decisions.md)). Google Calendar for events, Entelechy for everything else. The Sheet stops being an authority after the one-off import ([D-018](../DECISIONS.md)).
- **Export.** One click gives a complete, readable file of everything (JSON, plus CSV for papers and sessions), so Dan can leave at any time ([PROJECT_BRIEF.md §3](../PROJECT_BRIEF.md#3-goals)).
- **The repository** never holds Dan's data, keys or tokens ([AGENTS.md](../AGENTS.md)).

## Backups

| Layer | What | Protects against |
|---|---|---|
| 1. Every device | A full copy on the PC and on the iPhone | The server failing or closing |
| 2. Server history | D1 keeps 7 days of point-in-time history on the free plan, automatically ([D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)) | A bad sync or bug corrupting data |
| 3. Weekly export | The PC saves the export file to a folder Dan chooses (for example one synced to OneDrive or Google Drive) | Everything above failing at once, and accidents older than 7 days |

**Restore is tested, not assumed** ([VISION.md](../VISION.md#how-we-will-know-it-is-working)): before 1.0, restore a weekly export into an empty install and check that every count matches. Then repeat it every term.

## The test (throwaway, [D-024](../DECISIONS.md))

Question: **does an installed web app on Dan's iPhone keep correct time, work offline and keep its data, in Dan's real week?**

A single test page, installed to the Home Screen, used for a week:

| Check | Pass |
|---|---|
| Start a timer, lock the phone 20 minutes, unlock | Shows 20 minutes, to the second |
| Close the app during a session, reopen hours later | Offers to finish or trim, and the timings are right |
| Airplane mode at the library: start, pause, log a fake mark | Everything works; it syncs when back online |
| A notification at a chosen time | Arrives with the phone locked |
| Persistent storage requested | Granted |
| Leave the app unopened for 4 or more days | Data still there |

It needs a free HTTPS address to install from. The simplest is a free Cloudflare Pages site on Dan's account. Dan would sign in once and deploy one folder, or let Claude do it through a Remote Control session on the PC. It uses made-up data only.

## Questions for Dan

- ✅ **Q70 (P0).** → Yes ([D-044](../DECISIONS.md)). Should Entelechy be one installable web app on both your PC and iPhone, keeping your data on each device and syncing through a small free server? *Recommend yes. It works offline, costs £0 a month, and needs one codebase instead of two. The one thing missing on the iPhone is a live countdown on the Lock Screen; the timer itself is still correct. A native iPhone app can come later with health data.*
- ✅ **Q71 (P1).** → Yes ([D-047](../DECISIONS.md)). May Claude put a throwaway test page on your iPhone for a week, to check the timer, offline use and storage? It needs a free Cloudflare Pages site on your account (the one Euly used). *Recommend yes. It's the iPhone half of "does this actually work", just as the sign-in test is for Google.*

## Sources

Read on 15 December 2026.

- WebKit, [Updates to storage policy](https://webkit.org/?p=14403) (Safari 17 / iOS 17: quotas, persistent storage, eviction)
- WebKit, [Full Third-Party Cookie Blocking and More](https://webkit.org/?p=10218) (7-day limit for websites; Home Screen apps count their own days)
- WebKit, [Web Push for Web Apps on iOS and iPadOS](https://webkit.org/?p=13878) and [Meet Declarative Web Push](https://webkit.org/?p=16535)
- Expo, [Apple Developer Program explained: free vs paid](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid) (secondary source: free provisioning lasts 7 days)
- Cloudflare, [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [D1 data security](https://developers.cloudflare.com/d1/reference/data-security/index.md)
