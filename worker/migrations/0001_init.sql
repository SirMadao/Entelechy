-- Entelechy server database (D1). Records are only ever added (D-029).

CREATE TABLE records (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT, -- the order this server received them; devices pull "after seq"
  id          TEXT NOT NULL UNIQUE,              -- made on the device; resending is harmless
  kind        TEXT NOT NULL,
  ref         TEXT NOT NULL,
  device_id   TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  body        TEXT NOT NULL,                     -- JSON
  received_at INTEGER NOT NULL
);
CREATE INDEX records_ref ON records (kind, ref);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY,                 -- the device's own ID
  name         TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,             -- SHA-256 of the cookie token; the token itself is never stored
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at   INTEGER
);

CREATE TABLE pair_failures (
  at INTEGER NOT NULL
);
