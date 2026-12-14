-- Dream places: somewhere the family would love to go one day.
CREATE TABLE dreams (
  id         TEXT PRIMARY KEY,
  place      TEXT NOT NULL,
  why        TEXT NOT NULL DEFAULT '',
  picture    TEXT NOT NULL,
  dreamers   TEXT NOT NULL DEFAULT '[]',  -- JSON array of Family ids
  created_at TEXT NOT NULL,               -- ISO timestamp, set by the Worker
  went_on    TEXT                         -- 'YYYY-MM-DD', or NULL while still a dream
);
