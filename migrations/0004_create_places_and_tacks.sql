-- Where a place name is on the map. Looked up once, then remembered.
CREATE TABLE places (
  name_key     TEXT PRIMARY KEY,   -- the place name, trimmed, lower-cased, single-spaced
  label        TEXT NOT NULL,      -- e.g. 'Wellington, New Zealand'
  lat          REAL NOT NULL,
  lon          REAL NOT NULL,
  country      TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT '',  -- ISO 3166-1 alpha-2, e.g. 'NZ'
  chosen       INTEGER NOT NULL DEFAULT 0, -- 1 when a person picked it via "Wrong spot?"
  updated_at   TEXT NOT NULL
);

-- Places added by hand on the map.
CREATE TABLE tacks (
  id           TEXT PRIMARY KEY,   -- 'k_' + 8 characters
  label        TEXT NOT NULL,
  lat          REAL NOT NULL,
  lon          REAL NOT NULL,
  country      TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT '',
  went_month   TEXT,               -- 'YYYY-MM', or NULL if not given
  who          TEXT NOT NULL DEFAULT '[]', -- JSON array of Family ids
  created_at   TEXT NOT NULL
);
