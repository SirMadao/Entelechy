-- Notifications for the focus timer, sent when the app itself is asleep (D-075).

-- The key pair push services know this server by. Made on first use.
CREATE TABLE push_key (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  private_jwk TEXT NOT NULL,
  public_key  TEXT NOT NULL    -- base64url, as the browser's push subscription wants it
);

-- When to wake each device. Times only: what the notification says stays on the device.
CREATE TABLE push_alerts (
  device_id TEXT NOT NULL,
  at        INTEGER NOT NULL,
  endpoint  TEXT NOT NULL,
  PRIMARY KEY (device_id, at)
);
