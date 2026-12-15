import { useEffect, useRef, useState } from 'react'
import { localToday, tripTiming } from '../../../shared/timing'
import type { SavedTrip, TripSummary } from '../../../shared/types'
import { deleteTrip, getTrip, getTrips } from '../../api'
import { formatDateRange } from '../../format'
import { Banner } from '../Banner'
import { Separator } from '../Separator'
import { DeleteDialog } from '../DeleteDialog'
import { Postcard } from './Postcard'
import { TripView } from './TripView'
import styles from './Trips.module.css'

const LOAD_FAILED = "Couldn't load your trips. Please reload the page."

type Loaded<T> =
  | { state: 'loading' }
  | { state: 'ready'; data: T }
  | { state: 'missing' }
  | { state: 'error' }

interface PendingDelete {
  id: string
  destination: string
  from: 'list' | 'trip'
}

// The Saved trips screen: the postcard list at "#trips", or one trip at
// "#trips/<id>". It loads fresh data each time it's shown, so a trip just
// saved on the Plan screen is always there.
export function TripsPage({
  active,
  tripId,
  announce,
}: {
  active: boolean
  tripId: string | null
  announce: (message: string) => void
}) {
  const [list, setList] = useState<Loaded<TripSummary[]>>({ state: 'loading' })
  const [opened, setOpened] = useState<Loaded<SavedTrip>>({ state: 'loading' })
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [deleteError, setDeleteError] = useState('')
  // Focus moves after React has drawn the target (see FamilyPage for why it's state).
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const focusOn = (id: string) => setFocusRequest({ id })

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  // Leaving a trip for the list ("← All trips", Back, or after deleting it)
  // moves focus to the list's heading. Comparing with the previous address
  // stays correct even when StrictMode runs effects twice.
  const previousTripId = useRef(tripId)
  useEffect(() => {
    const wasOnTrip = previousTripId.current !== null
    previousTripId.current = tripId
    if (active && wasOnTrip && tripId === null) focusOn('trips-heading')
  }, [active, tripId])

  // Load the list or the trip whenever this screen is shown or the address changes.
  useEffect(() => {
    if (!active) return
    let current = true // ignore a slow answer that arrives after we've moved on
    setDeleteError('')

    if (tripId) {
      setOpened({ state: 'loading' })
      getTrip(tripId)
        .then((trip) => {
          if (!current) return
          setOpened(trip ? { state: 'ready', data: trip } : { state: 'missing' })
          focusOn('trip-heading')
        })
        .catch(() => current && setOpened({ state: 'error' }))
    } else {
      setList({ state: 'loading' })
      getTrips()
        .then((trips) => current && setList({ state: 'ready', data: trips }))
        .catch(() => current && setList({ state: 'error' }))
    }
    return () => {
      current = false
    }
  }, [active, tripId])

  function cancelDelete() {
    if (pendingDelete) {
      focusOn(pendingDelete.from === 'trip' ? 'delete-this-trip' : `delete-trip-${pendingDelete.id}`)
    }
    setPendingDelete(null)
  }

  async function confirmDelete() {
    const target = pendingDelete
    if (!target) return
    setPendingDelete(null)

    if (!(await deleteTrip(target.id))) {
      setDeleteError(`Couldn't delete the ${target.destination} trip. Please try again.`)
      focusOn(target.from === 'trip' ? 'delete-this-trip' : `delete-trip-${target.id}`)
      return
    }

    announce(`Deleted the ${target.destination} trip.`)
    if (target.from === 'trip') {
      // Back to the list. The address change reloads it, and the effect
      // above moves focus to its heading.
      location.hash = '#trips'
    } else {
      setList((previous) =>
        previous.state === 'ready'
          ? { state: 'ready', data: previous.data.filter((t) => t.id !== target.id) }
          : previous,
      )
      focusOn('trips-heading')
    }
  }

  const dialog = (
    <DeleteDialog
      message={
        pendingDelete ? `Delete the ${pendingDelete.destination} trip? This can't be undone.` : null
      }
      onConfirm={confirmDelete}
      onCancel={cancelDelete}
    />
  )

  const errorMessage = deleteError && (
    <p className="field-error" role="alert">
      {deleteError}
    </p>
  )

  // ---------- One trip ----------
  if (tripId) {
    const trip = opened.state === 'ready' ? opened.data : null
    const names = trip?.travellers.map((t) => t.name) ?? []
    const travellerText =
      names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

    return (
      <section aria-labelledby="trip-heading">
        <Banner
          headingId="trip-heading"
          title={trip ? trip.destination : 'Saved trip'}
          subtitle={
            trip ? (
              <>
                {formatDateRange(trip.startDate, trip.endDate)}
                <Separator />
                {travellerText}
              </>
            ) : undefined
          }
        />
        {opened.state === 'loading' && <p className={styles.page}>Opening your trip…</p>}
        {(opened.state === 'missing' || opened.state === 'error') && (
          <div className={styles.page}>
            <p className={styles.notice}>
              {opened.state === 'missing' ? "That trip isn't here any more." : LOAD_FAILED}{' '}
              <a href="#trips">← All trips</a>
            </p>
          </div>
        )}
        {trip && (
          <>
            {errorMessage && <div className={styles.page}>{errorMessage}</div>}
            <TripView
              trip={trip}
              announce={announce}
              onDelete={() =>
                setPendingDelete({ id: trip.id, destination: trip.destination, from: 'trip' })
              }
            />
          </>
        )}
        {dialog}
      </section>
    )
  }

  // ---------- The list ----------
  const today = localToday()
  const timed =
    list.state === 'ready'
      ? list.data.map((trip) => ({
          trip,
          timing: tripTiming(trip.startDate, trip.endDate, today),
        }))
      : []
  // The list arrives soonest-first: keep that for Coming up, reverse it for Memories.
  const upcoming = timed.filter((t) => t.timing.group === 'upcoming')
  const past = timed.filter((t) => t.timing.group === 'past').reverse()

  function group(title: string, id: string, items: typeof timed) {
    if (items.length === 0) return null
    return (
      <section aria-labelledby={id} className={styles.group}>
        <h3 id={id} className={styles.groupHeading}>
          {title}
        </h3>
        <ul className={styles.grid}>
          {items.map(({ trip, timing }) => (
            <Postcard
              key={trip.id}
              trip={trip}
              timing={timing}
              onDelete={(t) => setPendingDelete({ id: t.id, destination: t.destination, from: 'list' })}
            />
          ))}
        </ul>
      </section>
    )
  }

  return (
    <section aria-labelledby="trips-heading">
      <Banner headingId="trips-heading" title="Saved trips" />
      <div className={styles.page}>
        {list.state === 'loading' && <p>Finding your trips…</p>}
        {list.state === 'error' && <p className={styles.notice}>{LOAD_FAILED}</p>}
        {list.state === 'ready' && list.data.length === 0 && (
          <p className={styles.notice}>
            No saved trips yet. Plan one and press Save this trip. <a href="#plan">Plan a trip</a>
          </p>
        )}
        {errorMessage}
        {group('Coming up', 'coming-up-heading', upcoming)}
        {group('Memories', 'memories-heading', past)}
      </div>
      {dialog}
    </section>
  )
}
