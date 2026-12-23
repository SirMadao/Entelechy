-- Nexus's paid voice (D-091). Lines already paid for are kept, so saying them again costs nothing.
CREATE TABLE voice_lines (
  id      TEXT PRIMARY KEY, -- hash of the voice, the model and the words
  audio   TEXT NOT NULL,    -- MP3, base64
  size    INTEGER NOT NULL, -- length of audio
  used_at INTEGER NOT NULL
);
CREATE INDEX voice_lines_used ON voice_lines (used_at, size); -- lets old lines be found without reading the audio

-- The month's credits, as ElevenLabs last gave them plus what has been spent since.
CREATE TABLE voice_credits (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  used         INTEGER NOT NULL,
  credit_limit INTEGER NOT NULL,
  resets_at    INTEGER,
  checked_at   INTEGER NOT NULL
);
