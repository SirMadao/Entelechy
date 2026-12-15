"""Throwaway R3 test: does a Personal-mode Google connection stay working for weeks?

Not part of Entelechy. Python 3.9+ standard library only. See README.md.

  python signin_test.py auth  --client client_secret.json   # once, opens the browser
  python signin_test.py check                                  # day 1, day 8, day 22

The token and the log are kept outside the repository, in a folder in the user's
home directory. Event titles are never printed or stored.
"""

import argparse
import base64
import datetime as dt
import hashlib
import http.server
import json
import os
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser

SCOPES = [
    "https://www.googleapis.com/auth/calendar.events.readonly",
    "https://www.googleapis.com/auth/calendar.app.created",
]
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
API = "https://www.googleapis.com/calendar/v3"
STATE_DIR = os.path.join(os.path.expanduser("~"), ".entelechy-r3-test")
STATE_FILE = os.path.join(STATE_DIR, "state.json")
LOG_FILE = os.path.join(STATE_DIR, "log.jsonl")
TEST_CALENDAR_NAME = "Entelechy (sign-in test)"


def load_state():
    if not os.path.exists(STATE_FILE):
        sys.exit("No saved sign-in. Run: python signin_test.py auth --client client_secret.json")
    with open(STATE_FILE, encoding="utf-8") as f:
        return json.load(f)


def save_state(state):
    os.makedirs(STATE_DIR, exist_ok=True)
    with open(STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    try:
        os.chmod(STATE_FILE, 0o600)
    except OSError:
        pass


def log(entry):
    os.makedirs(STATE_DIR, exist_ok=True)
    entry = {"at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), **entry}
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")
    return entry


def post_form(url, fields):
    data = urllib.parse.urlencode(fields).encode()
    req = urllib.request.Request(url, data=data, method="POST")
    return call(req)


def call(req):
    """Return (status, parsed JSON or None)."""
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = resp.read()
            return resp.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        body = e.read()
        try:
            return e.code, json.loads(body)
        except ValueError:
            return e.code, {"raw": body.decode(errors="replace")[:300]}


def api(token, method, path, body=None, query=None):
    url = API + path + ("?" + urllib.parse.urlencode(query) if query else "")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + token)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    return call(req)


def read_client(path):
    with open(path, encoding="utf-8") as f:
        raw = json.load(f)
    kind = "installed" if "installed" in raw else "web" if "web" in raw else None
    if not kind:
        sys.exit("The client file should contain an 'installed' or 'web' section. Download it again from the console.")
    c = raw[kind]
    return {"client_id": c["client_id"], "client_secret": c.get("client_secret", ""), "kind": kind}


def cmd_auth(args):
    client = read_client(args.client)
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(48)).rstrip(b"=").decode()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(16)
    redirect = f"http://127.0.0.1:{args.port}/"
    result = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            result.update({k: v[0] for k, v in q.items()})
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write("Done. You can close this tab and go back to the terminal.".encode())

        def log_message(self, *a):
            pass

    server = http.server.HTTPServer(("127.0.0.1", args.port), Handler)
    url = AUTH_URL + "?" + urllib.parse.urlencode({
        "client_id": client["client_id"],
        "redirect_uri": redirect,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    })
    print("Opening Google sign-in in your browser. If it does not open, paste this link:\n" + url + "\n")
    webbrowser.open(url)
    while "code" not in result and "error" not in result:
        server.handle_request()
    server.server_close()

    if result.get("error"):
        print(json.dumps(log({"step": "auth", "ok": False, "error": result["error"]})))
        sys.exit(1)
    if result.get("state") != state:
        sys.exit("State mismatch: sign-in aborted.")

    status, tok = post_form(TOKEN_URL, {
        "code": result["code"],
        "client_id": client["client_id"],
        "client_secret": client["client_secret"],
        "redirect_uri": redirect,
        "grant_type": "authorization_code",
        "code_verifier": verifier,
    })
    if status != 200 or "refresh_token" not in (tok or {}):
        print(json.dumps(log({"step": "auth", "ok": False, "status": status, "error": (tok or {}).get("error")})))
        sys.exit(1)

    granted = sorted((tok.get("scope") or "").split())
    save_state({
        "client": client,
        "refresh_token": tok["refresh_token"],
        "signed_in_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "calendar_id": None,
    })
    missing = [s for s in SCOPES if s not in granted]
    print(json.dumps(log({"step": "auth", "ok": True, "client_type": client["kind"],
                          "granted_scopes": granted, "missing_scopes": missing}), indent=2))
    if missing:
        print("\nWarning: some permissions were not granted (unticked on the consent screen).")
    print("\nSigned in. Now run: python signin_test.py check")


def cmd_check(_args):
    st = load_state()
    started = dt.datetime.fromisoformat(st["signed_in_at"])
    days = (dt.datetime.now(dt.timezone.utc) - started).total_seconds() / 86400
    out = {"step": "check", "days_since_sign_in": round(days, 2)}

    status, tok = post_form(TOKEN_URL, {
        "client_id": st["client"]["client_id"],
        "client_secret": st["client"]["client_secret"],
        "refresh_token": st["refresh_token"],
        "grant_type": "refresh_token",
    })
    out["refresh_ok"] = status == 200
    if status != 200:
        out["refresh_error"] = (tok or {}).get("error")
        out["refresh_error_description"] = (tok or {}).get("error_description")
        print(json.dumps(log(out), indent=2))
        sys.exit(1)
    access = tok["access_token"]

    # 1. Read: count today's events on the primary calendar. Titles are never kept.
    now = dt.datetime.now().astimezone()
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    status, body = api(access, "GET", "/calendars/primary/events", query={
        "timeMin": start.isoformat(), "timeMax": (start + dt.timedelta(days=1)).isoformat(),
        "singleEvents": "true", "maxResults": "250", "fields": "items(id)",
    })
    out["read_status"] = status
    out["events_today"] = len((body or {}).get("items", [])) if status == 200 else None

    # 2. Entelechy's own calendar: create it once, then reuse it.
    cal_id = st.get("calendar_id")
    if cal_id:
        status, _ = api(access, "GET", f"/calendars/{urllib.parse.quote(cal_id)}")
        if status != 200:
            cal_id = None
    if not cal_id:
        status, body = api(access, "POST", "/calendars", body={"summary": TEST_CALENDAR_NAME})
        out["calendar_create_status"] = status
        if status == 200:
            cal_id = body["id"]
            st["calendar_id"] = cal_id
            save_state(st)
    out["own_calendar_ok"] = bool(cal_id)

    # 3. Write with a client-chosen ID, send the same ID again, then delete.
    if cal_id:
        cid = urllib.parse.quote(cal_id)
        event_id = uuid.uuid4().hex  # base32hex-safe: 0-9 and a-f only
        when = (now + dt.timedelta(days=1)).replace(hour=12, minute=0, second=0, microsecond=0)
        event = {
            "id": event_id,
            "summary": "Entelechy sign-in test (safe to delete)",
            "start": {"dateTime": when.isoformat()},
            "end": {"dateTime": (when + dt.timedelta(minutes=15)).isoformat()},
        }
        s1, _ = api(access, "POST", f"/calendars/{cid}/events", body=event)
        s2, b2 = api(access, "POST", f"/calendars/{cid}/events", body=event)
        status, body = api(access, "GET", f"/calendars/{cid}/events", query={
            "timeMin": when.isoformat(), "timeMax": (when + dt.timedelta(minutes=15)).isoformat(),
            "singleEvents": "true", "fields": "items(id)",
        })
        copies = len((body or {}).get("items", [])) if status == 200 else None
        s3, _ = api(access, "DELETE", f"/calendars/{cid}/events/{event_id}")
        out.update({
            "insert_status": s1,
            "repeat_insert_status": s2,
            "repeat_insert_error": ((b2 or {}).get("error") or {}).get("message") if s2 != 200 else None,
            "copies_after_repeat": copies,
            "delete_status": s3,
        })

    out["pass"] = bool(out["refresh_ok"] and out["read_status"] == 200 and out["own_calendar_ok"]
                       and out.get("insert_status") == 200 and out.get("copies_after_repeat") == 1
                       and out.get("delete_status") in (200, 204))
    print(json.dumps(log(out), indent=2))
    print("\nPaste the block above into the Entelechy thread.")


def cmd_cleanup(_args):
    st = load_state()
    status, tok = post_form(TOKEN_URL, {
        "client_id": st["client"]["client_id"], "client_secret": st["client"]["client_secret"],
        "refresh_token": st["refresh_token"], "grant_type": "refresh_token",
    })
    if status == 200 and st.get("calendar_id"):
        s, _ = api(tok["access_token"], "DELETE", f"/calendars/{urllib.parse.quote(st['calendar_id'])}")
        print("Test calendar deleted." if s in (200, 204) else f"Could not delete the test calendar ({s}).")
    req = urllib.request.Request("https://oauth2.googleapis.com/revoke",
                                 data=urllib.parse.urlencode({"token": st["refresh_token"]}).encode(), method="POST")
    s, _ = call(req)
    print("Google access revoked." if s == 200 else f"Revoke returned {s}; remove access at myaccount.google.com/permissions.")
    os.remove(STATE_FILE)
    print(f"Deleted {STATE_FILE}. The log is kept at {LOG_FILE}.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("auth", help="sign in once")
    a.add_argument("--client", required=True, help="client JSON downloaded from the Google Cloud console")
    a.add_argument("--port", type=int, default=8765)
    a.set_defaults(fn=cmd_auth)
    sub.add_parser("check", help="refresh, read, write, delete").set_defaults(fn=cmd_check)
    sub.add_parser("cleanup", help="delete the test calendar and revoke access").set_defaults(fn=cmd_cleanup)
    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
