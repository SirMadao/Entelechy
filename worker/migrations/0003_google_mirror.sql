-- Chronos blocks copied to Google Calendar by the Worker (D-052). One row per
-- block that has an event; `sig` is the title and times last sent, so a pass
-- only calls Google for blocks that changed.

CREATE TABLE google_mirror (
  block_id     TEXT PRIMARY KEY,
  calendar_id  TEXT NOT NULL,
  event_id     TEXT NOT NULL,
  sig          TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);
