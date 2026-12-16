import type { StoredPlace, StoredTack } from '../shared/mapTacks'
import { nameKey } from '../shared/places'
import type { PlaceMatch, TackInput, TravellerSnapshot } from '../shared/types'
import { tripTiming } from '../shared/timing'

// One row of the places table, exactly as D1 returns it.
interface PlaceRow {
  name_key: string
  label: string
  lat: number
  lon: number
  country: string
  country_code: string
}

// One row of the tacks table, exactly as D1 returns it.
interface TackRow {
  id: string
  label: string
  lat: number
  lon: number
  country: string
  country_code: string
  went_month: string | null
  who: string // JSON array of Family ids
}

const TACK_COLUMNS = 'id, label, lat, lon, country, country_code, went_month, who'

// Rows were written by insertTack or updateTack after validation, so their JSON is trusted.
function toTack(row: TackRow): StoredTack {
  return {
    id: row.id,
    place: {
      label: row.label,
      lat: row.lat,
      lon: row.lon,
      country: row.country,
      countryCode: row.country_code,
    },
    wentMonth: row.went_month,
    whoIds: JSON.parse(row.who) as string[],
  }
}

export async function listPlaces(db: D1Database): Promise<StoredPlace[]> {
  const { results } = await db
    .prepare('SELECT name_key, label, lat, lon, country, country_code FROM places')
    .all<PlaceRow>()
  return results.map((row) => ({
    nameKey: row.name_key,
    label: row.label,
    lat: row.lat,
    lon: row.lon,
    country: row.country,
    countryCode: row.country_code,
  }))
}

// Remembers where a name is. A place someone chose by hand ("Wrong spot?")
// is never replaced by an automatic lookup; a new hand choice replaces anything.
// Every value goes through .bind(), never into the SQL text.
export async function rememberPlace(
  db: D1Database,
  name: string,
  place: PlaceMatch,
  chosen: boolean,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO places (name_key, label, lat, lon, country, country_code, chosen, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(name_key) DO UPDATE SET
         label = excluded.label, lat = excluded.lat, lon = excluded.lon,
         country = excluded.country, country_code = excluded.country_code,
         chosen = excluded.chosen, updated_at = excluded.updated_at
       WHERE excluded.chosen = 1 OR places.chosen = 0`,
    )
    .bind(
      nameKey(name),
      place.label,
      place.lat,
      place.lon,
      place.country,
      place.countryCode,
      chosen ? 1 : 0,
      new Date().toISOString(),
    )
    .run()
}

// Oldest first, the order they were added.
export async function listTacks(db: D1Database): Promise<StoredTack[]> {
  const { results } = await db
    .prepare(`SELECT ${TACK_COLUMNS} FROM tacks ORDER BY created_at`)
    .all<TackRow>()
  return results.map(toTack)
}

export async function insertTack(db: D1Database, input: TackInput): Promise<StoredTack> {
  const tack: StoredTack = { id: `k_${crypto.randomUUID().slice(0, 8)}`, ...input }
  const { place } = input
  await db
    .prepare(
      `INSERT INTO tacks (id, label, lat, lon, country, country_code, went_month, who, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      tack.id,
      place.label,
      place.lat,
      place.lon,
      place.country,
      place.countryCode,
      input.wentMonth,
      JSON.stringify(input.whoIds),
      new Date().toISOString(),
    )
    .run()
  return tack
}

// null means there was no such tack.
export async function updateTack(
  db: D1Database,
  id: string,
  input: TackInput,
): Promise<StoredTack | null> {
  const { place } = input
  const result = await db
    .prepare(
      `UPDATE tacks SET label = ?, lat = ?, lon = ?, country = ?, country_code = ?,
       went_month = ?, who = ? WHERE id = ?`,
    )
    .bind(
      place.label,
      place.lat,
      place.lon,
      place.country,
      place.countryCode,
      input.wentMonth,
      JSON.stringify(input.whoIds),
      id,
    )
    .run()
  return result.meta.changes > 0 ? { id, ...input } : null
}

// true when deleted; false when there was no such tack.
export async function deleteTack(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM tacks WHERE id = ?').bind(id).run()
  return result.meta.changes > 0
}

// Who went on each past trip, by name, from the names saved with the trip.
export async function pastTripTravellers(
  db: D1Database,
  today: string,
): Promise<Record<string, string[]>> {
  const { results } = await db
    .prepare('SELECT id, start_date, end_date, travellers FROM trips')
    .all<{ id: string; start_date: string; end_date: string; travellers: string }>()
  const names: Record<string, string[]> = {}
  for (const row of results) {
    if (tripTiming(row.start_date, row.end_date, today).group !== 'past') continue
    // Written by insertTrip, so the JSON is trusted.
    names[row.id] = (JSON.parse(row.travellers) as TravellerSnapshot[]).map((t) => t.name)
  }
  return names
}
