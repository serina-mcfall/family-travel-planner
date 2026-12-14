import { useEffect, useState, type FormEvent } from 'react'
import type { BudgetLevel, Profile, TripRequest } from '../../../shared/types'
import notes from '../notes.module.css'
import styles from './Plan.module.css'

const BUDGETS: { value: BudgetLevel; label: string }[] = [
  { value: 'budget', label: 'Budget: free and low-cost' },
  { value: 'mid', label: 'Mid: a typical family holiday' },
  { value: 'splurge', label: 'Splurge: special experiences' },
]

// Error keys in form order, so focus goes to the FIRST problem.
const FIELD_ORDER = ['destination', 'startDate', 'endDate', 'travellerIds', 'budgetLevel', 'notes']

// The element focus should move to for each error key.
function firstInputId(key: string, profiles: Profile[]): string | undefined {
  if (key === 'travellerIds') return profiles[0] ? `traveller-${profiles[0].id}` : undefined
  if (key === 'budgetLevel') return 'budget-budget'
  return `trip-${key}`
}

// A head start from a dream place. `key` goes up each time, so the same
// dream chosen twice still fills the form again.
export interface PlanDraft {
  destination: string
  travellerIds: string[]
  key: number
}

// The Worker checks everything; this form shows what it says, beside each field.
export function TripForm({
  profiles,
  onSubmit,
  errors,
  busy,
  draft,
}: {
  profiles: Profile[]
  onSubmit: (trip: TripRequest) => void
  errors: Record<string, string>
  busy: boolean
  draft: PlanDraft | null
}) {
  const [destination, setDestination] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [ticked, setTicked] = useState<string[]>([])
  const [budgetLevel, setBudgetLevel] = useState<BudgetLevel>('mid')
  const [notesText, setNotesText] = useState('')

  // A new draft fills in where and who; dates, budget and notes stay as they were.
  useEffect(() => {
    if (!draft) return
    setDestination(draft.destination)
    setTicked(draft.travellerIds)
  }, [draft])

  // Only count ticks for people who still exist, if the family changed.
  const travellerIds = ticked.filter((id) => profiles.some((p) => p.id === id))

  // After the Worker's errors are drawn, focus the first problem.
  useEffect(() => {
    const first = FIELD_ORDER.find((key) => errors[key])
    if (!first) return
    const id = firstInputId(first, profiles)
    if (id) document.getElementById(id)?.focus()
    // profiles is read, not watched: only new errors should move focus.
  }, [errors])

  function toggle(id: string) {
    setTicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trip: TripRequest = {
      destination: destination.trim(),
      startDate,
      endDate,
      travellerIds,
      budgetLevel,
    }
    if (notesText.trim()) trip.notes = notesText.trim()
    onSubmit(trip)
  }

  // Props that link a field to its error message, when there is one.
  function errorProps(key: string) {
    return errors[key]
      ? { 'aria-invalid': true as const, 'aria-describedby': `trip-${key}-error` }
      : {}
  }

  function errorText(key: string) {
    return errors[key] ? (
      <p id={`trip-${key}-error`} className="field-error">
        {errors[key]}
      </p>
    ) : null
  }

  // Anything without a field of its own (such as "form") shows at the top.
  const otherErrors = Object.keys(errors).filter((key) => !FIELD_ORDER.includes(key))

  return (
    <form
      className={`${notes.note} ${notes.tape} ${styles.form}`}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="trip-form-heading"
    >
      <h3 id="trip-form-heading" className={notes.handHeading}>
        Where shall we go?
      </h3>

      {otherErrors.length > 0 && (
        <p className="field-error" role="alert">
          {otherErrors.map((key) => errors[key]).join(' ')}
        </p>
      )}

      <div className={styles.field}>
        <label htmlFor="trip-destination">Where to?</label>
        <input
          id="trip-destination"
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          autoComplete="off"
          {...errorProps('destination')}
        />
        {errorText('destination')}
      </div>

      <div className={styles.dates}>
        <div className={styles.field}>
          <label htmlFor="trip-startDate">First day</label>
          <input
            id="trip-startDate"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            {...errorProps('startDate')}
          />
          {errorText('startDate')}
        </div>
        <div className={styles.field}>
          <label htmlFor="trip-endDate">Last day</label>
          <input
            id="trip-endDate"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            {...errorProps('endDate')}
          />
          {errorText('endDate')}
        </div>
      </div>
      <p className={styles.hint}>Up to 14 days.</p>

      <fieldset className={styles.field}>
        <legend>Who's coming?</legend>
        <div className={styles.choices}>
          {profiles.map((person) => (
            <label key={person.id} className={styles.choice}>
              <input
                type="checkbox"
                id={`traveller-${person.id}`}
                checked={travellerIds.includes(person.id)}
                onChange={() => toggle(person.id)}
                {...errorProps('travellerIds')}
              />
              {person.name}
            </label>
          ))}
        </div>
        {errorText('travellerIds')}
      </fieldset>

      <fieldset className={styles.field}>
        <legend>Budget</legend>
        <div className={styles.choices}>
          {BUDGETS.map((option) => (
            <label key={option.value} className={styles.choice}>
              <input
                type="radio"
                name="budgetLevel"
                id={`budget-${option.value}`}
                value={option.value}
                checked={budgetLevel === option.value}
                onChange={() => setBudgetLevel(option.value)}
                {...errorProps('budgetLevel')}
              />
              {option.label}
            </label>
          ))}
        </div>
        {errorText('budgetLevel')}
      </fieldset>

      <div className={styles.field}>
        <label htmlFor="trip-notes">
          Anything else? <span className={styles.optional}>(optional)</span>
        </label>
        <textarea
          id="trip-notes"
          rows={3}
          value={notesText}
          onChange={(event) => setNotesText(event.target.value)}
          {...errorProps('notes')}
        />
        {errorText('notes')}
      </div>

      <button type="submit" className="button-primary" disabled={busy}>
        Plan my trip
      </button>
    </form>
  )
}
