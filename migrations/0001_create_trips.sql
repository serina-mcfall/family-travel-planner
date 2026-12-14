-- One row per saved trip. Totals are not stored: sumCosts works them out.
CREATE TABLE trips (
  id           TEXT PRIMARY KEY,   -- "t_" + 8 random characters
  destination  TEXT NOT NULL,
  start_date   TEXT NOT NULL,      -- YYYY-MM-DD
  end_date     TEXT NOT NULL,      -- YYYY-MM-DD
  budget_level TEXT NOT NULL,      -- budget | mid | splurge
  notes        TEXT,               -- optional, as entered when planning
  travellers   TEXT NOT NULL,      -- JSON: [{ "id": "p_…", "name": "Grandma Jo" }]
  itinerary    TEXT NOT NULL,      -- JSON: the Itinerary exactly as Claude returned it
  saved_at     TEXT NOT NULL       -- ISO timestamp
);

-- The list is always sorted by start date.
CREATE INDEX trips_by_start ON trips (start_date);
