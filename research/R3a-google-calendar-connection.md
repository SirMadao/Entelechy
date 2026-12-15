# R3a: Staying connected to Google Calendar

Status: **approved in outline**: separate Entelechy calendar ([D-038](../DECISIONS.md)), three-week test approved ([D-039](../DECISIONS.md)) · Written by Claude, 15 December 2026 · Part of [R3 in the research plan](../RESEARCH_PLAN.md#r3-integration-feasibility)

Chronos adds blocks to Google Calendar ([D-015](../DECISIONS.md)) and Cockpit shows today's events ([D-016](../DECISIONS.md)). Both are pointless if Google keeps asking Dan to sign in, which is what happened in Euly: about once an hour ([PROJECT_BRIEF.md §5](../PROJECT_BRIEF.md#5-lessons-from-euly)). This document explains why, compares ways to stay connected, recommends one, and proposes a three-week test that proves it before anything depends on it. It also covers the one-off import from the revision Sheet ([D-018](../DECISIONS.md)).

Nothing here chooses a tech stack ([D-003](../DECISIONS.md)). The recommendation works with any of the platform options R4 is likely to consider.

## Recommendation in brief

1. **Use Google's Personal mode.** The Google Cloud console can now create an OAuth client in *Personal mode*: it only works for the Google account that created it, needs no verification, shows no "unverified app" warning, and is not subject to the 7-day expiry that applies to apps left in Testing ([Google: manage app audience](https://support.google.com/cloud/answer/15549945), [when verification is not needed](https://support.google.com/cloud/answer/13464323)). That fits Entelechy, which is for Dan only ([D-005](../DECISIONS.md)), and removes the main obstacle the research plan expected.
2. **Keep the long-lived Google credential (the refresh token) on a small server, not in the browser.** Entelechy's devices talk to that server; the server talks to Google. Dan signs in to Google once, on the PC. The iPhone never signs in to Google at all: it is paired with the server once. A free Cloudflare Worker is enough (Euly already used one for its iCal proxy). This is option B below.
3. **Ask for the narrowest permissions:** read events on all calendars, and write only to a separate "Entelechy" calendar that Entelechy creates. Entelechy then cannot change or delete any of Dan's other events, even by a bug. Chronos blocks still appear in Google Calendar, in their own colour. *(Dan to decide, Q64.)*
4. **Prove it before relying on it.** A throwaway test ([D-024](../DECISIONS.md)) signs in once and checks on days 1, 8 and 22 that the connection still works, without Dan signing in again. *(Dan to approve, Q65.)*
5. **Import the revision Sheet as a CSV file**, not through the Sheets API. It is a one-off ([D-018](../DECISIONS.md)), so it needs no Google permission, no code that outlives the import, and nothing that can expire.

## Why Euly asked Dan to sign in every hour

Euly signed in to Google entirely in the browser, using Google Identity Services' *token model*. That model hands the web page an access token and nothing else. Access tokens are short-lived (in practice one hour), and the token model never issues a refresh token, so the only way to get a new access token is to ask Google again, which needs a click from Dan ([Google: how user authorisation works](https://developers.google.cn/identity/oauth2/web/guides/how-user-authz-works?hl=en)). Hence a sign-in prompt about once an hour.

The fix is the other model Google offers, the *code model*: the app receives a one-time code, swaps it for an access token **and a refresh token**, and uses the refresh token to get fresh access tokens silently for months. Google's guidance is that the refresh token is stored securely by a backend, because anything stored in a web page can be read by any script running on it ([same page](https://developers.google.cn/identity/oauth2/web/guides/how-user-authz-works?hl=en)).

## What can still end a Google connection

Even a refresh token can stop working. From [Google's OAuth 2.0 documentation](https://developers.google.com/identity/protocols/oauth2):

| Cause | Does it affect Entelechy? |
|---|---|
| The app's consent screen is External and in **Testing**: authorisations end after 7 days ([manage app audience](https://support.google.com/cloud/answer/15549945)) | **No, with Personal mode.** If Personal mode turned out not to be available for Dan's account, the fallback is External and *In production* without verification: one warning screen when signing in, no 7-day limit, and a 100-user lifetime cap that a one-person app never reaches. |
| Dan removes Entelechy's access in the Google account settings | Only if Dan does it |
| The refresh token is **not used for six months** | No: Cockpit uses it every day. Even after two weeks away ([PROJECT_BRIEF.md §11](../PROJECT_BRIEF.md#11-constraints)) it is fine. |
| Password change, but only for tokens with Gmail scopes | No: Entelechy asks for no Gmail access |
| More than 100 live refresh tokens for one account and one client: the oldest is silently revoked | No, if only the server holds a token (one token). It is a real risk for option C if each reinstall signs in again. |
| Time-based access chosen by the user at consent | Only if Dan picks a time limit on the consent screen |
| Undocumented security heuristics ([Nango's summary](https://www.nango.dev/blog/google-oauth-invalid-grant-token-has-been-expired-or-revoked)) | Rare, but must be handled: see "When the connection breaks" |

## Options

| | How it works | Sign-ins | Cost | Works with which R4 platform | Main catch |
|---|---|---|---|---|---|
| **A. Browser only** (Euly) | Token model in the page | About hourly | £0 | Any | The problem we are solving. **Rejected.** |
| **B. Small server holds the token** | Code model; refresh token encrypted on a small server; devices use the server | Once, on the PC; the iPhone is paired once | £0 on Cloudflare's free plan | Any: web app, PWA, native or desktop | One more moving part to host and secure |
| **C. Each device holds its own token** | Native or desktop app signs in with PKCE and keeps the refresh token in the Windows Credential Manager or the iPhone Keychain | Once per device | £0 on the PC; a native iPhone app needs Apple's Developer Program, about £79 a year ([Q36](../OPEN_QUESTIONS.md)) | Only native or desktop apps | Ties Google to the platform choice before R4 makes it; two credentials to look after |
| **D. Google Apps Script bridge** | A script in Dan's Google account runs as Dan and reads or writes the calendar; Entelechy calls it over the web with a shared secret | Once, when the script is authorised | £0; 5,000 events created a day for a personal account ([Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)) | Any | The script must be open to "anyone" and guarded only by the secret; each call goes through Google's script runtime (likely a second or more, to be measured); broad calendar access; harder to test |
| **E. Secret iCal address** (read only) | Google Calendar's private iCal link, read on a schedule | None | £0 | Any | Read only, so Chronos cannot write; the link exposes every event to anyone who has it ([Google](https://support.google.com/calendar/answer/37648?hl=en)). Euly's iCal proxy shows it works, but it is not a solution on its own. |

**Recommendation: B.** It is the only option that stays signed in, works on any platform R4 might choose, and keeps the Google credential off Dan's devices. Entelechy will very probably need a small server for syncing the PC and the iPhone anyway (R4), so the Google part adds little. C is the right answer only if R4 chooses native apps on both devices *and* no server at all, which seems unlikely given sync. D is a reasonable fallback if Dan wants no server, at the cost of a weaker secret and slower calls.

### What would make B wrong

- **Personal mode is not available for a personal Gmail account.** Google's pages say "the Google Account that created the app" and do not limit it to Workspace accounts, but they do not say so explicitly either. The test (Q65) answers this on day 1. Fallback: External, In production, unverified (see the table above), which is still far better than Euly.
- **Cloudflare's free plan changes.** The server part is small (a few hundred lines at most) and uses only standard web requests, so it can move to another free host or even run on Dan's PC. Data never lives only on the server ([PROJECT_BRIEF.md §11](../PROJECT_BRIEF.md#11-constraints)).
- **Google revokes tokens unpredictably.** Then reconnecting must be one click and nothing must be lost (below). If it happened more than about once a month, B would need rethinking; the test will show whether it happens at all.

## How option B would work

```
 PC browser / iPhone ──(paired device cookie)──▶ Entelechy server ──(refresh token)──▶ Google Calendar API
```

- **Signing in.** On the PC, Dan clicks "Connect Google" once. Google's consent screen lists the two permissions. The server swaps the code for tokens and keeps only the refresh token, encrypted.
- **Pairing a device.** Each device gets its own long-lived, server-set cookie (HttpOnly, Secure, SameSite=Strict) on Entelechy's own domain, after Dan confirms a short one-time code shown on a device that is already paired. A device can be revoked from the PC.
- **The iPhone keeps that cookie.** Safari's 7-day limit applies to storage written by scripts and to cookies set by scripts. Apple says cookies set by the server on the site's own domain keep their full expiry, and web apps added to the Home Screen count days by their own use, not Safari's ([WebKit, March 2020](https://webkit.org/?p=10218); [WebKit bug 237350](https://bugs.webkit.org/show_bug.cgi?id=237350)). So the pairing should survive weeks of not visiting the library. This must be part of the test if R4 picks a web app.
- **What the server does.** Only the calls Entelechy needs: list events in a time range, and create, move or delete events in the Entelechy calendar. It is not a general pass-through to Google, it logs no event titles, and the refresh token never leaves it.
- **Limits.** Cloudflare's free plan allows 100,000 requests a day ([Cloudflare pricing](https://developers.cloudflare.com/workers/platform/pricing/)); Entelechy needs perhaps a few hundred. The Calendar API allows 600 requests a minute per user and costs nothing at this scale ([Calendar API quotas](https://developers.google.com/workspace/calendar/api/guides/quotas)).

### Permissions (scopes)

Google now has narrow Calendar scopes ([Calendar API scopes](https://developers.google.com/calendar/api/auth)). The three sensible combinations:

| Choice | Scopes | What Entelechy could do | Risk if Entelechy has a bug or the server is compromised |
|---|---|---|---|
| **Separate Entelechy calendar** (recommended) | `calendar.events.readonly` + `calendar.app.created` | Read every calendar; create and change events only in a calendar it created | Can read Dan's events; can only damage its own calendar |
| Main calendar, own calendars only | `calendar.events.owned` | Read and write events on calendars Dan owns; not calendars shared with Dan | Could change or delete any of Dan's own events |
| Everything | `calendar.events` | Read and write events on every calendar | Could change or delete anything |

Google's consent screen may let Dan untick a permission ([granular permissions](https://developers.google.cn/identity/protocols/oauth2/resources/granular-permissions?hl=en)). Entelechy must check what was actually granted and say plainly which feature is off, rather than fail quietly.

A separate calendar also makes Chronos blocks easy to recognise, hide or remove all at once in Google Calendar, and it keeps D-030 simple: the titles that may reach Nexus's AI provider are exactly the events in the Entelechy calendar.

### When the connection breaks

- Cockpit shows "Google disconnected · Reconnect" (one click on the PC) instead of an empty calendar.
- Chronos keeps accepting blocks and queues them. Each block gets its own event ID when Dan places it; Google lets the app choose the ID ([events.insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)), so sending a queued block twice should not create a duplicate. Google warns it cannot guarantee to detect a reused ID at creation time, so the test checks what actually happens.
- Nothing about Google is needed for the timer, Academy or XP, so they carry on regardless ([D-026](../DECISIONS.md)).

## The test (throwaway, [D-024](../DECISIONS.md))

Question it answers: **does a Personal-mode connection on Dan's real Google account stay working for three weeks without signing in again, and do Chronos's writes behave as described?**

It is a small script in [`prototypes/r3-google-signin/`](../prototypes/r3-google-signin/) that runs on Dan's PC. It deliberately skips the server: the server only changes *where* the refresh token is kept, not whether Google honours it, so this is the cheapest way to answer the risky part. The README there lists Dan's steps (about 10 minutes once, then running one command on three days).

| Check | Pass |
|---|---|
| Personal mode can be created on Dan's account and the consent screen shows no "unverified" warning | Day 1 |
| A refresh works on day 8, after the 7-day Testing limit would have struck | Day 8 |
| A refresh still works on day 22, with no sign-in in between | Day 22 |
| Today's events can be counted (titles are never printed or stored) | Every check |
| Entelechy's own calendar is created; a test event is created, sent again with the same ID, and deleted | Every check; the second send must not create a second event |

If the test passes, B is a sound basis for Chronos and Cockpit. A second, optional test (the server plus the iPhone Home Screen cookie) waits until R4 has a front-runner, because it only matters if Entelechy is a web app on the iPhone.

## The one-off Sheet import

The revision Sheet is read once and then no longer needed ([D-018](../DECISIONS.md)). Using the Sheets API for that would add a sensitive permission and code that lives on for a single use. Instead, Dan downloads each tab as CSV (File → Download → Comma-separated values) and Entelechy's import screen reads the files. Matching the Sheet's topic names to the specification's topics belongs to [R9](../RESEARCH_PLAN.md#r9-academy-past-papers-and-weak-topics). The Sheet stays as it is, so nothing is lost if the import needs redoing. The CSV files are Dan's data and are never committed to this repository ([AGENTS.md](../AGENTS.md)).

## Questions for Dan

Both answered on 15 December 2026.

- ✅ **Q64.** → Separate calendar ([D-038](../DECISIONS.md)). Should Chronos put its blocks in a separate "Entelechy" calendar inside Google Calendar, or straight into your main calendar? *Recommend separate: the blocks still show in Google Calendar (in their own colour), and Entelechy can never change or delete your other events, even by mistake.*
- ✅ **Q65.** → Yes ([D-039](../DECISIONS.md)). May Claude run a three-week sign-in test? You would create a Google "Personal mode" sign-in for Entelechy (about 10 minutes, steps provided), sign in once on your PC, and run one command on day 8 and day 22. *Recommend yes: it is the only way to know the hourly sign-in problem is really solved before Chronos depends on it.*

## Sources

Read on 15 December 2026.

- Google Cloud Help, [Manage app audience](https://support.google.com/cloud/answer/15549945): Testing, In production and Personal mode; the 7-day expiry; the 100-user cap
- Google Cloud Help, [When is verification not needed](https://support.google.com/cloud/answer/13464323)
- Google Workspace, [Configure the Google Workspace MCP servers](https://developers.google.com/workspace/guides/configure-mcp-servers): Personal mode onboarding; "If you're prompted to sign in again about every hour, your … client isn't receiving or using a refresh token"
- Google Identity, [Using OAuth 2.0 to access Google APIs](https://developers.google.com/identity/protocols/oauth2): refresh token expiry and the 100-token limit per client
- Google Identity, [How user authorisation works](https://developers.google.cn/identity/oauth2/web/guides/how-user-authz-works?hl=en): token model and code model
- Google Identity, [Granular permissions](https://developers.google.cn/identity/protocols/oauth2/resources/granular-permissions?hl=en)
- Google Calendar API, [Scopes](https://developers.google.com/calendar/api/auth), [Quotas](https://developers.google.com/workspace/calendar/api/guides/quotas), [events.insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)
- Google Calendar Help, [Secret address in iCal format](https://support.google.com/calendar/answer/37648?hl=en)
- Apps Script, [Quotas for Google services](https://developers.google.com/apps-script/guides/services/quotas)
- Cloudflare, [Workers pricing and free plan limits](https://developers.cloudflare.com/workers/platform/pricing/)
- WebKit, [Full Third-Party Cookie Blocking and More](https://webkit.org/?p=10218) (7-day cap; Home Screen web apps) and [bug 237350](https://bugs.webkit.org/show_bug.cgi?id=237350) (server-set cookies keep their expiry)
- Nango, [Google OAuth invalid_grant explained](https://www.nango.dev/blog/google-oauth-invalid-grant-token-has-been-expired-or-revoked) (secondary source, for the list of revocation causes)
