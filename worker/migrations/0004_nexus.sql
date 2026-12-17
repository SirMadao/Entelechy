-- Nexus's language layer spending (D-021, D-057), in micro-dollars (millionths of a US dollar).
-- `nexus_spend` is what each London month has cost. `nexus_holds` is the most each request in
-- flight could cost, held against the cap before it is sent so two devices cannot overshoot;
-- a hold is removed when its request ends, and ignored after ten minutes if a request never ends.

CREATE TABLE nexus_spend (
  month     TEXT PRIMARY KEY,         -- "2026-12"
  spent     INTEGER NOT NULL DEFAULT 0,
  requests  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE nexus_holds (
  id     TEXT PRIMARY KEY,
  month  TEXT NOT NULL,
  micro  INTEGER NOT NULL,
  at     INTEGER NOT NULL
);
