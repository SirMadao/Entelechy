-- Two-way sync between Academy's revision ticks and Dan's revision Sheet (D-064).

-- What Google allowed at sign-in. NULL: signed in before Sheets was asked for, so calendar only.
ALTER TABLE google_auth ADD COLUMN scopes TEXT;
-- The screen that asked for the sign-in, to go back to.
ALTER TABLE google_states ADD COLUMN back TEXT;

CREATE TABLE google_sheet (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  spreadsheet_id  TEXT NOT NULL,
  title           TEXT NOT NULL,
  linked_at       INTEGER NOT NULL,
  state           TEXT NOT NULL DEFAULT '{}',  -- JSON: what the last pass saw on each row (shared/src/academy/sheet-sync.ts)
  started_at      INTEGER NOT NULL DEFAULT 0,  -- last pass begun
  busy_until      INTEGER NOT NULL DEFAULT 0,  -- one pass at a time; a pass that dies lets go by itself
  last_ok         INTEGER,
  problem         TEXT,                        -- why the last pass failed, shown in Academy
  skipped         TEXT NOT NULL DEFAULT '[]'   -- JSON: rows that match no topic or have no plain date
);
