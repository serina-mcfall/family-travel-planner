import { sumCosts } from '../../../shared/costs'
import type { SavedTrip } from '../../../shared/types'
import { DayCard } from '../plan/DayCard'
import { TipsNote } from '../plan/TipsNote'
import { TotalNote } from '../plan/TotalNote'
import plan from '../plan/Plan.module.css'
import styles from './Trips.module.css'

// One saved trip, opened. Reuses the same day cards and sticky notes as
// the Plan screen, so a saved trip looks exactly as it did when planned.
export function TripView({ trip, onDelete }: { trip: SavedTrip; onDelete: () => void }) {
  const { dayTotals, tripTotal } = sumCosts(trip.itinerary)

  return (
    <div className={styles.page}>
      <p>
        <a href="#trips" className={styles.backLink}>
          ← All trips
        </a>
      </p>

      <h3 className={plan.itineraryTitle}>{trip.itinerary.title}</h3>
      <p className={plan.summary}>{trip.itinerary.summary}</p>

      <div className={plan.resultsGrid}>
        <div className={plan.days}>
          {trip.itinerary.days.map((day, index) => (
            <DayCard key={`${index}-${day.date}`} day={day} total={dayTotals[index] ?? 0} />
          ))}
        </div>
        <div className={plan.side}>
          <TotalNote total={tripTotal} />
          <TipsNote tips={trip.itinerary.tips} />
        </div>
      </div>

      <p className={styles.deleteRow}>
        <button
          type="button"
          id="delete-this-trip"
          className="button-quiet-danger"
          onClick={onDelete}
        >
          Delete this trip
        </button>
      </p>
    </div>
  )
}
