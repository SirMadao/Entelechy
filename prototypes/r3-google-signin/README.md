# Throwaway test: does Google stay signed in?

Answers one question for [R3a](../../research/R3a-google-calendar-connection.md): **does a Personal-mode Google connection on Dan's account keep working for three weeks without signing in again?** It is a throwaway prototype ([D-024](../../DECISIONS.md)). It never becomes part of Entelechy and does not choose a tech stack. It is written in Python only because Python can run it with nothing else installed beyond Python itself.

## What it does

- `auth`: signs in once through Google in the browser and saves the long-lived refresh token in `~/.entelechy-r3-test/` (outside this repository).
- `check`: gets a fresh access token from the saved refresh token, counts today's events (titles are never printed or stored), creates a calendar called "Entelechy (sign-in test)" the first time, adds a 15-minute test event tomorrow at noon, sends the same event again to check it is not duplicated, and deletes it. It prints a short result and appends it to a log.
- `cleanup`: deletes the test calendar, revokes the access and deletes the saved token.

It asks Google for two permissions only: read events on your calendars, and manage calendars it creates itself.

## Dan's steps

About 10 minutes once, then one command on three days.

1. **Python.** If `python --version` in a terminal on the PC shows nothing, install Python 3 from python.org or the Microsoft Store.
2. **Create the sign-in.** Open [Personal mode onboarding](https://console.cloud.google.com/auth/overview/personal) in the Google Cloud console while signed in to **the Google account whose calendar Entelechy should use**. Create a new project in Personal mode. If asked for an application type, choose **Desktop app**. Enable the **Google Calendar API** for the project if the console does not do it for you.
   - If Personal mode is not offered for your account, tell Claude: that is the first result of the test.
   - If the console only offers a **Web application** client, add `http://127.0.0.1:8765/` as an authorised redirect URI.
3. **Download the client file** (the JSON with the client ID) into this folder as `client_secret.json`. It is listed in `.gitignore`; never commit it.
4. **Sign in:** `python signin_test.py auth --client client_secret.json`. Note whether Google shows an "unverified app" warning.
5. **Day 1:** `python signin_test.py check`
6. **Day 8** (after the 7-day limit that would apply in Testing mode): `python signin_test.py check`
7. **Day 22:** `python signin_test.py check`
8. Paste each result into the Entelechy thread. When finished: `python signin_test.py cleanup`.

Do not sign in again between checks: the point is to see whether the first sign-in lasts.

## Pass

Every check prints `"pass": true`. In particular `refresh_ok` is true on days 8 and 22, and `copies_after_repeat` is 1 (sending the same block twice does not make two events).
