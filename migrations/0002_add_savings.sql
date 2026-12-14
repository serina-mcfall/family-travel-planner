-- Savings for each trip, in whole NZ dollars. Existing trips start at 0.
ALTER TABLE trips ADD COLUMN travel_cost        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN accommodation_cost INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN spending_cost      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN already_saved      INTEGER NOT NULL DEFAULT 0;
