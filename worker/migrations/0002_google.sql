-- Direct Google Calendar connection (D-052). One Google account: Dan's.

CREATE TABLE google_auth (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  refresh_enc   TEXT NOT NULL,   -- refresh token, AES-GCM encrypted with a key derived from the client secret
  account       TEXT,            -- the primary calendar's ID (Dan's Google address), shown in the app
  calendar_id   TEXT,            -- the "Entelechy" calendar Chronos writes to, once made
  connected_at  INTEGER NOT NULL
);

CREATE TABLE google_states (
  state       TEXT PRIMARY KEY,  -- one-time value tying Google's reply to a paired device's request
  device_id   TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
