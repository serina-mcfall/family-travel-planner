import { sumCosts } from '../shared/costs'
import type { Itinerary } from '../shared/itinerary'
import type {
  BudgetLevel,
  SavedTrip,
  TravellerSnapshot,
  TripRequest,
  TripSavings,
  TripSummary,
} from '../shared/types'

// One row of the trips table, exactly as D1 returns it.
interface TripRow {
  id: string
  destination: string
  start_date: string
  end_date: string
  budget_level: string
  notes: string | null
  travellers: string // JSON
  itinerary: string // JSON
  saved_at: string
  // Added by migration 0002; existing rows default to 0.
  travel_cost: number
  accommodation_cost: number
  spending_cost: number
  already_saved: number
}

// Rows were written by insertTrip, so their JSON is trusted here.
function toSavedTrip(row: TripRow): SavedTrip {
  const trip: SavedTrip = {
    id: row.id,
    destination: row.destination,
    startDate: row.start_date,
    endDate: row.end_date,
    budgetLevel: row.budget_level as BudgetLevel,
    travellers: JSON.parse(row.travellers) as TravellerSnapshot[],
    itinerary: JSON.parse(row.itinerary) as Itinerary,
    savedAt: row.saved_at,
    savings: {
      travel: row.travel_cost,
      accommodation: row.accommodation_cost,
      spending: row.spending_cost,
      saved: row.already_saved,
    },
  }
  if (row.notes) trip.notes = row.notes
  return trip
}

// Every value goes through .bind(), never into the SQL text, so nothing
// typed into the app can ever be run as a database command.
export async function insertTrip(
  db: D1Database,
  trip: TripRequest,
  itinerary: Itinerary,
  travellers: TravellerSnapshot[],
): Promise<string> {
  const id = `t_${crypto.randomUUID().slice(0, 8)}`
  await db
    .prepare(
      `INSERT INTO trips
         (id, destination, start_date, end_date, budget_level, notes, travellers, itinerary, saved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      trip.destination,
      trip.startDate,
      trip.endDate,
      trip.budgetLevel,
      trip.notes ?? null,
      JSON.stringify(travellers),
      JSON.stringify(itinerary),
      new Date().toISOString(),
    )
    .run()
  return id
}

// What the postcards need. Totals come from sumCosts, never from storage.
export async function listTrips(db: D1Database): Promise<TripSummary[]> {
  const { results } = await db
    .prepare('SELECT * FROM trips ORDER BY start_date, saved_at')
    .all<TripRow>()
  return results.map((row) => {
    const trip = toSavedTrip(row)
    return {
      id: trip.id,
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      travellerCount: trip.travellers.length,
      total: sumCosts(trip.itinerary).tripTotal,
      savedAt: trip.savedAt,
    }
  })
}

export async function getTrip(db: D1Database, id: string): Promise<SavedTrip | null> {
  const row = await db.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first<TripRow>()
  return row ? toSavedTrip(row) : null
}

// Returns false when there was no such trip.
export async function deleteTrip(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM trips WHERE id = ?').bind(id).run()
  return result.meta.changes > 0
}

// Saves the savings planner's four amounts for one trip.
// Returns false when there was no such trip.
export async function updateSavings(
  db: D1Database,
  id: string,
  savings: TripSavings,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE trips
         SET travel_cost = ?, accommodation_cost = ?, spending_cost = ?, already_saved = ?
       WHERE id = ?`,
    )
    .bind(savings.travel, savings.accommodation, savings.spending, savings.saved, id)
    .run()
  return result.meta.changes > 0
}
