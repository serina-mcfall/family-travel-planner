import { useEffect, useId, useState, type FormEvent } from 'react'
import { savingsPlan } from '../../../shared/savings'
import { localToday } from '../../../shared/timing'
import type { SavedTrip, TripSavings } from '../../../shared/types'
import { saveSavings } from '../../api'
import { formatDollars, formatMoney } from '../../format'
import notes from '../notes.module.css'
import { Jar } from './Jar'
import styles from './Trips.module.css'

type Field = keyof TripSavings
type Errors = Partial<Record<Field | 'form', string>>

const WHOLE_DOLLARS = 'Please enter a whole number of dollars, like 250.'

// The boxes, in the order they appear (and the order focus checks them).
const COSTS: { field: Field; label: string }[] = [
  { field: 'travel', label: 'Getting there and back' },
  { field: 'accommodation', label: 'Accommodation' },
  { field: 'spending', label: 'Spending money' },
]
const FIELDS: Field[] = ['travel', 'accommodation', 'spending', 'saved']

// What a box's text is worth. Blank is 0; "1,200" and "$250" are fine.
// null means it isn't a whole number of dollars from 0 to 1,000,000.
function toDollars(text: string): number | null {
  const cleaned = text.replace(/[\s,$]/g, '')
  if (cleaned === '') return 0
  if (!/^\d+$/.test(cleaned)) return null
  const value = Number(cleaned)
  return value <= 1_000_000 ? value : null
}

// "Saving for this trip": the extra costs, what's saved so far, the jar,
// and how much to put aside each week, fortnight and month.
export function SavingsNote({
  trip,
  tripTotal,
  announce,
}: {
  trip: SavedTrip
  tripTotal: number
  announce: (message: string) => void
}) {
  const baseId = useId()
  const idFor = (field: Field) => `${baseId}-${field}`
  const headingId = `${baseId}-heading`

  // The boxes keep their text, so the jar and figures follow every key press.
  const [texts, setTexts] = useState<Record<Field, string>>(() => {
    const start = {} as Record<Field, string>
    for (const field of FIELDS) {
      start[field] = trip.savings[field] === 0 ? '' : String(trip.savings[field])
    }
    return start
  })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  // "Saved ✓" shows beside the button until a box changes again.
  const [saved, setSaved] = useState(false)

  // After errors are drawn, focus the first box with a problem.
  useEffect(() => {
    const first = FIELDS.find((field) => errors[field])
    if (first) document.getElementById(`${baseId}-${first}`)?.focus()
  }, [errors, baseId])

  // Anything not yet a whole number counts as 0 until it's fixed.
  const amount = (field: Field) => toDollars(texts[field]) ?? 0
  const plan = savingsPlan({
    tripTotal,
    travel: amount('travel'),
    accommodation: amount('accommodation'),
    spending: amount('spending'),
    saved: amount('saved'),
    startDate: trip.startDate,
    today: localToday(),
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setSaved(false)

    // Check here for quick, friendly messages; the Worker checks again.
    const found: Errors = {}
    const values = {} as TripSavings
    for (const field of FIELDS) {
      const value = toDollars(texts[field])
      if (value === null) found[field] = WHOLE_DOLLARS
      else values[field] = value
    }
    setErrors(found)
    if (Object.keys(found).length > 0) return // the effect above moves focus

    setSaving(true) // stops a double press saving twice
    const result = await saveSavings(trip.id, values)
    setSaving(false)

    if (result.ok) {
      setSaved(true)
      announce('Savings plan saved.')
    } else if (result.errors) {
      setErrors(result.errors)
      if (result.errors.form) announce(result.errors.form)
    } else {
      setErrors({ form: result.message })
      announce(result.message ?? '')
    }
  }

  function box(field: Field, label: string) {
    const errorId = `${idFor(field)}-error`
    return (
      <div className={styles.savingsField} key={field}>
        <label htmlFor={idFor(field)}>{label}</label>
        <div className={styles.dollarBox}>
          {/* The "$" is a picture of the unit, not part of the label. */}
          <span aria-hidden="true">$</span>
          <input
            id={idFor(field)}
            inputMode="numeric"
            autoComplete="off"
            value={texts[field]}
            onChange={(event) => {
              setTexts({ ...texts, [field]: event.target.value })
              setSaved(false)
            }}
            aria-invalid={errors[field] ? true : undefined}
            aria-describedby={errors[field] ? errorId : undefined}
          />
        </div>
        {errors[field] && (
          <p id={errorId} className="field-error">
            {errors[field]}
          </p>
        )}
      </div>
    )
  }

  const tags = [
    plan.perWeek !== null && `${formatDollars(plan.perWeek)} a week`,
    plan.perFortnight !== null && `${formatDollars(plan.perFortnight)} a fortnight`,
    plan.perMonth !== null && `${formatDollars(plan.perMonth)} a month`,
  ].filter((tag): tag is string => Boolean(tag))
  const tagColours = [notes.tagYellow, notes.tagGreen, notes.tagPink]

  return (
    <form
      className={`${notes.note} ${notes.tape} ${styles.savings} no-print`}
      aria-labelledby={headingId}
      onSubmit={handleSubmit}
      noValidate
    >
      <h4 id={headingId} className={notes.handHeading}>
        Saving for this trip
      </h4>

      <div className={styles.savingsLayout}>
        <div>
          <p className={styles.savingsLine}>
            Trip total from the plan: <strong>{formatMoney(tripTotal)}</strong>
          </p>
          {COSTS.map(({ field, label }) => box(field, label))}
          <p className={styles.savingsLine}>
            Goal: <strong>{formatDollars(plan.goal)}</strong>
          </p>
          {box('saved', 'Already saved')}
        </div>

        <div className={styles.progress}>
          <Jar percent={plan.percent} />
          <p className={styles.savingsLine}>
            {formatDollars(amount('saved'))} of {formatDollars(plan.goal)} saved ({plan.percent}%)
          </p>
          {plan.done ? (
            <p className={styles.savingsDone}>
              You've saved enough for this trip!<span aria-hidden="true"> 🎉</span>
            </p>
          ) : (
            <>
              <p className={styles.savingsLine}>
                Still to save: <strong>{formatDollars(plan.left)}</strong>
              </p>
              {tags.length > 0 && (
                <ul className={notes.tags}>
                  {tags.map((tag, index) => (
                    <li key={tag} className={`${notes.tag} ${tagColours[index]}`}>
                      {tag}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>

      <div className={styles.savingsSave}>
        {/* aria-disabled (not `disabled`) keeps focus on the button while it saves. */}
        <button type="submit" className="button-primary" aria-disabled={saving}>
          {saving ? 'Saving…' : 'Save savings plan'}
        </button>
        {saved && (
          <p className={styles.savedNote}>
            Saved<span aria-hidden="true"> ✓</span>
          </p>
        )}
        {errors.form && <p className="field-error">{errors.form}</p>}
      </div>
    </form>
  )
}
