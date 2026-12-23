-- Pictures pasted into notebook pages (D-088). Added once and never changed, like records.
CREATE TABLE pictures (
  id          TEXT PRIMARY KEY, -- made on the device; resending is harmless
  data        TEXT NOT NULL,    -- a data address: data:image/webp;base64,...
  size        INTEGER NOT NULL, -- length of data, so the total is quick to add up
  received_at INTEGER NOT NULL
);
CREATE INDEX pictures_size ON pictures (size); -- the total is added up from this, without reading the pictures
