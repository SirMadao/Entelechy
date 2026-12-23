-- The key Dan's iPhone Shortcut sends health samples with (D-084). It can only add samples, never read anything.
CREATE TABLE health_key (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  token_hash  TEXT NOT NULL,      -- SHA-256; the key itself is shown once and never stored
  created_at  INTEGER NOT NULL,
  last_at     INTEGER,            -- when the Shortcut last sent something
  last_note   TEXT                -- what arrived, as counts only: never a health value
);
