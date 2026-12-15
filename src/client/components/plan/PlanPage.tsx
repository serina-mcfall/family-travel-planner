import { useEffect, useState } from 'react'
import { sumCosts } from '../../../shared/costs'
import type { Itinerary } from '../../../shared/itinerary'
import type { AiChoice, Profile, TripRequest } from '../../../shared/types'
import { loadAi } from '../../aiSettings'
import { getMe, requestPlan } from '../../api'
import { formatDateRange } from '../../format'
import { Banner } from '../Banner'
import { Separator } from '../Separator'
import { DayCard } from './DayCard'
import { HowItWorks } from './HowItWorks'
import { PlaneLoader } from './PlaneLoader'
import { SaveTrip } from './SaveTrip'
import { TipsNote } from './TipsNote'
import { TotalNote } from './TotalNote'
import { TripForm, type PlanDraft } from './TripForm'
import { YourAi } from './YourAi'
import styles from './Plan.module.css'

// Error keys that belong to the AI choice rather than the trip form.
const AI_FIELDS = ['ai', 'provider', 'model', 'apiKey']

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
  // Whose AI writes the plan: their own (saved in this browser) or, for the
  // owner only, the family Claude key.
  const [ai, setAi] = useState<AiChoice | null>(() => loadAi())
  const [canUseFamilyKey, setCanUseFamilyKey] = useState<boolean | null>(null)
  const [aiProblem, setAiProblem] = useState('')
  // Focus moves after React has drawn the target (see FamilyPage for why it's state).
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)

  useEffect(() => {
    getMe().then((me) => setCanUseFamilyKey(me.canUseFamilyKey))
  }, [])

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  // When a plan arrives, move focus to its title once React has drawn it.
  useEffect(() => {
    if (status === 'done') document.getElementById('itinerary-title')?.focus()
  }, [status])

  async function handleSubmit(trip: TripRequest) {
    setStatus('planning')
    setErrors({})
    setMessage('')
    setAiProblem('')
    setItinerary(null)
    announce('Planning your trip. This usually takes under a minute.')

    const result = await requestPlan(trip, ai)
    if (result.ok) {
      setItinerary(result.itinerary)
      setPlannedTrip(trip)
      setPlanNumber((n) => n + 1)
      setStatus('done')
      announce('Your plan is ready.')
    } else if (result.errors && AI_FIELDS.some((field) => result.errors?.[field])) {
      // A problem with the AI, not the trip: show it by the "Your AI" note.
      const text = result.errors.ai ?? 'Please check your AI under Change.'
      setAiProblem(text)
      setStatus('error')
      announce(text)
      setFocusRequest({ id: 'your-ai-button' })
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
      ? (
          <>
            {formatDateRange(plannedTrip.startDate, plannedTrip.endDate)}
            <Separator />
            {travellerCount} {travellerCount === 1 ? 'traveller' : 'travellers'}
          </>
        )
      : undefined

  return (
    <section aria-labelledby="plan-heading">
      <Banner headingId="plan-heading" title={bannerTitle} subtitle={bannerSubtitle} />

      <div className={styles.page}>
        <YourAi
          canUseFamilyKey={canUseFamilyKey}
          ai={ai}
          onChange={(next) => {
            setAi(next)
            setAiProblem('')
          }}
          announce={announce}
          problem={aiProblem}
        />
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
