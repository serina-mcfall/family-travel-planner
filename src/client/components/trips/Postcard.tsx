import type { TripGroup } from '../../../shared/timing'
import type { TripSummary } from '../../../shared/types'
import { formatDateRange, formatMoney } from '../../format'
import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Trips.module.css'

// One saved trip as a postcard. The whole card is a single link, so it's
// a big target on a phone and one clear stop for screen readers. Delete is
// a separate button underneath, named after the trip.
export function Postcard({
  trip,
  timing,
  onDelete,
}: {
  trip: TripSummary
  timing: { group: TripGroup; label: string }
  onDelete: (trip: TripSummary) => void
}) {
  const travellers = `${trip.travellerCount} ${trip.travellerCount === 1 ? 'traveller' : 'travellers'}`

  return (
    <li className={`${notes.note} ${styles.postcard}`}>
      <a href={`#trips/${trip.id}`} className={styles.cardLink}>
        <span className={styles.stamp} aria-hidden="true">
          <Doodle name="plane" size={20} />
        </span>
        <span className={styles.destination}>{trip.destination}</span>
        <span className={styles.dates}>
          <span className="visually-hidden">, </span>
          {formatDateRange(trip.startDate, trip.endDate)}
        </span>
        <span className={styles.tags}>
          {timing.label && (
            <span className={`${notes.tag} ${notes.tagGreen}`}>
              <span className="visually-hidden">, </span>
              {timing.label}
            </span>
          )}
          <span className={`${notes.tag} ${notes.tagBlue}`}>
            <span className="visually-hidden">, </span>
            {travellers}
          </span>
        </span>
        <span className={styles.total}>
          <span className="visually-hidden">, </span>
          {trip.total === 0 ? 'All free' : `Total ${formatMoney(trip.total)}`}
        </span>
      </a>

      <button
        type="button"
        id={`delete-trip-${trip.id}`}
        className={`button-quiet-danger ${styles.deleteButton}`}
        onClick={() => onDelete(trip)}
      >
        Delete<span className="visually-hidden"> the {trip.destination} trip</span>
      </button>
    </li>
  )
}
