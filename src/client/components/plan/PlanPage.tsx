import { useEffect, useState } from 'react'
import { sumCosts } from '../../../shared/costs'
import type { Itinerary } from '../../../shared/itinerary'
import type { Profile, TripRequest } from '../../../shared/types'
import { requestPlan } from '../../api'
import { formatDateRange } from '../../format'
import { Banner } from '../Banner'
import { DayCard } from './DayCard'
import { HowItWorks } from './HowItWorks'
import { PlaneLoader } from './PlaneLoader'
import { SaveTrip } from './SaveTrip'
import { TipsNote } from './TipsNote'
import { TotalNote } from './TotalNote'
import { TripForm, type PlanDraft } from './TripForm'
import styles from './Plan.module.css'

// One status value instead of several true/false flags that could disagree.
type Status = 'idle' | 'planning' | 'done' | 'error'

export function PlanPage({
  profiles,
  announce,
  draft,
}: {
  profiles: Profile[]
  announce: (message: string) => void
  draft: PlanDraft | null
}) {
  const [status, setStatus] = useState<Status>('idle')
  const [itinerary, setItinerary] = useState<Itinerary | null>(null)
  const [plannedTrip, setPlannedTrip] = useState<TripRequest | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  // Counts finished plans, so each new plan gets a fresh Save button.
  const [planNumber, setPlanNumber] = useState(0)

  // When a plan arrives, move focus to its title once React has drawn it.
  useEffect(() => {
    if (status === 'done') document.getElementById('itinerary-title')?.focus()
  }, [status])

  async function handleSubmit(trip: TripRequest) {
    setStatus('planning')
    setErrors({})
    setMessage('')
    setItinerary(null)
    announce('Planning your trip. This usually takes under a minute.')

    const result = await requestPlan(trip)
    if (result.ok) {
      setItinerary(result.itinerary)
      setPlannedTrip(trip)
      setPlanNumber((n) => n + 1)
      setStatus('done')
      announce('Your plan is ready.')
    } else if (result.errors) {
      setErrors(result.errors)
      setStatus('error')
      announce('Please fix the highlighted details.')
    } else {
      const text = result.message ?? "Couldn't create a plan this time, please try again."
      setMessage(text)
      setStatus('error')
      announce(text)
    }
  }

  // Derived values: worked out from state on each render, never stored.
  const totals = itinerary ? sumCosts(itinerary) : null
  const travellerCount = plannedTrip?.travellerIds.length ?? 0
  const bannerTitle = status === 'done' && plannedTrip ? plannedTrip.destination : 'Plan a trip'
  const bannerSubtitle =
    status === 'done' && plannedTrip
      ? `${formatDateRange(plannedTrip.startDate, plannedTrip.endDate)} · ${travellerCount} ${travellerCount === 1 ? 'traveller' : 'travellers'}`
      : undefined

  return (
    <section aria-labelledby="plan-heading">
      <Banner headingId="plan-heading" title={bannerTitle} subtitle={bannerSubtitle} />

      <div className={styles.page}>
        <div className={`${styles.top} no-print`}>
          {profiles.length === 0 ? (
            <p className={styles.noFamily}>
              Add your family first, so plans can suit everyone. <a href="#family">Go to Family</a>
            </p>
          ) : (
            <TripForm
              profiles={profiles}
              onSubmit={handleSubmit}
              errors={errors}
              busy={status === 'planning'}
              draft={draft}
            />
          )}
          <HowItWorks />
        </div>

        {status === 'planning' && <PlaneLoader />}

        {message && (
          <p className="field-error" role="alert">
            {message}
          </p>
        )}

        {status === 'done' && itinerary && totals && (
          <div className={styles.results}>
            <h3 id="itinerary-title" tabIndex={-1} className={styles.itineraryTitle}>
              {itinerary.title}
            </h3>
            <p className={styles.summary}>{itinerary.summary}</p>
            {plannedTrip && (
              <SaveTrip
                key={planNumber}
                trip={plannedTrip}
                itinerary={itinerary}
                announce={announce}
              />
            )}

            <div className={styles.resultsGrid}>
              <div className={styles.days}>
                {itinerary.days.map((day, index) => (
                  <DayCard
                    destination={plannedTrip?.destination ?? ''}
                    key={`${index}-${day.date}`}
                    day={day}
                    total={totals.dayTotals[index] ?? 0}
                  />
                ))}
              </div>
              <div className={styles.side}>
                <TotalNote total={totals.tripTotal} />
                <TipsNote tips={itinerary.tips} />
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
