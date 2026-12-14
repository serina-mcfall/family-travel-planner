import { sumCosts } from '../../../shared/costs'
import { localToday, tripTiming } from '../../../shared/timing'
import type { SavedTrip } from '../../../shared/types'
import { DayCard } from '../plan/DayCard'
import { PrintButton } from '../PrintButton'
import { TipsNote } from '../plan/TipsNote'
import { TotalNote } from '../plan/TotalNote'
import plan from '../plan/Plan.module.css'
import { SavingsNote } from './SavingsNote'
import styles from './Trips.module.css'

// One saved trip, opened. Reuses the same day cards and sticky notes as
// the Plan screen, so a saved trip looks exactly as it did when planned.
export function TripView({
  trip,
  onDelete,
  announce,
}: {
  trip: SavedTrip
  onDelete: () => void
  announce: (message: string) => void
}) {
  const { dayTotals, tripTotal } = sumCosts(trip.itinerary)
  // Saving only makes sense before the trip starts.
  const timing = tripTiming(trip.startDate, trip.endDate, localToday())
  const canSave = timing.group === 'upcoming' && timing.label !== 'now'

  return (
    <div className={styles.page}>
      <p className={`${styles.topRow} no-print`}>
        <a href="#trips" className={styles.backLink}>
          ← All trips
        </a>
        <PrintButton />
      </p>

      <h3 className={plan.itineraryTitle}>{trip.itinerary.title}</h3>
      <p className={plan.summary}>{trip.itinerary.summary}</p>

      {canSave && (
        // A new key for each trip starts the note fresh from that trip's amounts.
        <SavingsNote key={trip.id} trip={trip} tripTotal={tripTotal} announce={announce} />
      )}

      <div className={plan.resultsGrid}>
        <div className={plan.days}>
          {trip.itinerary.days.map((day, index) => (
            <DayCard
              key={`${index}-${day.date}`}
              day={day}
              total={dayTotals[index] ?? 0}
              destination={trip.destination}
            />
          ))}
        </div>
        <div className={plan.side}>
          <TotalNote total={tripTotal} />
          <TipsNote tips={trip.itinerary.tips} />
        </div>
      </div>

      <p className={`${styles.deleteRow} no-print`}>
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
