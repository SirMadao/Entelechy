# Throwaway test: an installed web app on Dan's iPhone

Answers one question for [R4/R7](../../research/R4-R7-platform-and-data.md#the-test-throwaway-d-024): **does an installed web app on Dan's iPhone keep correct time, work offline and keep its data, in a real week?** Throwaway ([D-024](../../DECISIONS.md)): plain HTML and JavaScript, never part of Entelechy, chooses no stack. Made-up data only; nothing leaves the phone.

`site/` is the whole test: a page, an icon, a manifest and a service worker that caches the page for offline use.

## Putting it online (Dan, about 3 minutes)

1. Download `site/` (or the zip Claude attached in the thread).
2. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) with the account Euly used.
3. **Workers & Pages → Create → Pages → Upload assets.** Name the project something like `entelechy-test`, then drag in the `site` folder (or the zip) and deploy.
   *Dan deployed it on 16 December as a Worker with static assets instead (Workers & Pages → Create → Worker → upload), which works the same for this test.*
4. Cloudflare gives an address like `https://entelechy-test.pages.dev`.

## On the iPhone

1. Open that address in **Safari**, tap **Share → Add to Home Screen**, and open it from the new icon.
2. Tap **Test a notification** and allow it.
3. Use it during the week: start the timer before studying; lock the phone; open it at the library in airplane mode and log a made-up mark; leave it unopened for four days or more once.
4. At the end of the week, tap **Copy results** and paste them into the thread.

## Pass

| Check | Pass |
|---|---|
| Timer across a locked phone | Shows the right time when unlocked |
| Closed mid-session, reopened later | Offers to finish at the last time seen, finish now, or keep going |
| Airplane mode | Opens and logs a mark |
| Persistent storage | Granted |
| Four or more days unopened | Data still there |
| Notification | Shown |

A notification sent by a server at a planned time (for example the end of a session) needs the real server; this test only checks that notifications are allowed and shown.
