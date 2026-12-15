import { useState } from 'react'
import type { Itinerary } from '../../../shared/itinerary'
import type { TripRequest } from '../../../shared/types'
import { saveTrip } from '../../api'
import { Doodle } from '../Doodle'
import { PrintButton } from '../PrintButton'
import styles from './Plan.module.css'

type Status = 'idle' | 'saving' | 'saved' | 'error'

// "Save this trip" under a finished plan. PlanPage gives it a new `key`
// for each plan, so React starts it fresh (back to "Save this trip").
export function SaveTrip({
  trip,
  itinerary,
  announce,
}: {
  trip: TripRequest
  itinerary: Itinerary
  announce: (message: string) => void
}) {
  const [status, setStatus] = useState<Status>('idle')
  const [savedId, setSavedId] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  // While saving and once saved, the button can't be used again, so a
  // double tap can't save twice. aria-disabled (not `disabled`) keeps
  // keyboard focus on the button, so its new label is heard right there.
  const busy = status === 'saving' || status === 'saved'

  async function handleClick() {
    if (busy) return
    setStatus('saving')
    setMessage('')
    const result = await saveTrip(trip, itinerary)
    if (result.ok) {
      setSavedId(result.id)
      setStatus('saved')
      announce('Saved to your trips.')
    } else {
      setMessage(result.message)
      setStatus('error')
      announce(result.message)
    }
  }

  const label =
    status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : 'Save this trip'

  return (
    <div className={`${styles.saveRow} no-print`}>
      <button
        type="button"
        className={`button-primary ${styles.saveButton}`}
        aria-disabled={busy}
        onClick={handleClick}
      >
        {status !== 'saved' && <Doodle name="heart" size={18} />}
        {label}
        {status === 'saved' && <span aria-hidden="true"> ✓</span>}
      </button>

      <PrintButton />

      {status === 'saved' && savedId && (
        <a href={`#trips/${savedId}`} className={styles.saveLink}>
          Open in Saved trips
        </a>
      )}

      {message && (
        <p className="field-error" role="alert">
          {message}
        </p>
      )}
    </div>
  )
}
