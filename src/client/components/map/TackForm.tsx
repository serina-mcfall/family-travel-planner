import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { MapTack, PlaceMatch, Profile, TackInput } from '../../../shared/types'
import { localToday } from '../../../shared/timing'
import { searchPlaces } from '../../api'
import notes from '../notes.module.css'
// The same fields, boxes and buttons as the Dream form.
import form from '../dreams/Dreams.module.css'
import { shortName } from './tackText'
import styles from './Map.module.css'

type Field = 'q' | 'place' | 'wentMonth' | 'whoIds'
export type TackErrors = Partial<Record<Field | 'form', string>>

const FIELD_ORDER: Field[] = ['q', 'place', 'wentMonth', 'whoIds']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const SEARCH_MESSAGE = 'Please type at least two letters of the place.'
const PLACE_MESSAGE = 'Please choose a place from the list.'
const MONTH_MESSAGE = 'Please choose a month and year that have happened.'

// What the form is for: a new tack, changing one, or choosing where a trip or
// dream really is ("Wrong spot?" and "Choose the place"). Choosing only needs the search.
export type TackFormMode =
  | { kind: 'add' }
  | { kind: 'edit'; tack: MapTack }
  | { kind: 'choose'; name: string }

// "July" + "2025" → "2025-07"; both empty → null; anything else → undefined (a problem).
function monthValue(month: string, year: string, today: string): string | null | undefined {
  if (month === '' && year.trim() === '') return null
  const value = `${year.trim()}-${month}`
  if (!/^\d{4}-\d{2}$/.test(value) || value < '1900-01' || value > today.slice(0, 7)) return undefined
  return value
}

// MapPage gives this a `key` that changes for each use, so it starts fresh.
// onSave and onChoose resolve null when done, or the problems to show.
export function TackForm({
  mode,
  profiles,
  onSave,
  onChoose,
  onCancel,
}: {
  mode: TackFormMode
  profiles: Profile[]
  onSave: (input: TackInput) => Promise<TackErrors | string | null>
  onChoose: (place: PlaceMatch) => Promise<string | null>
  onCancel: () => void
}) {
  const editing = mode.kind === 'edit' ? mode.tack : null
  const choosing = mode.kind === 'choose'
  const [q, setQ] = useState(editing?.name ?? (choosing ? mode.name : ''))
  // An edited tack starts with its own place already chosen.
  const [results, setResults] = useState<PlaceMatch[] | null>(
    editing
      ? [{ label: editing.label, lat: editing.lat, lon: editing.lon, country: editing.country, countryCode: editing.countryCode }]
      : null,
  )
  const [chosen, setChosen] = useState<number | null>(editing ? 0 : null)
  const [status, setStatus] = useState('')
  const [searching, setSearching] = useState(false)
  const [month, setMonth] = useState(editing?.wentMonth?.slice(5) ?? '')
  const [year, setYear] = useState(editing?.wentMonth?.slice(0, 4) ?? '')
  const [ticked, setTicked] = useState<string[]>(editing?.whoIds ?? [])
  const [errors, setErrors] = useState<TackErrors>({})
  const [saving, setSaving] = useState(false)

  const whoIds = ticked.filter((id) => profiles.some((p) => p.id === id))

  // After errors are drawn, focus the first problem.
  useEffect(() => {
    const first = FIELD_ORDER.find((field) => errors[field])
    const target =
      first === 'place'
        ? results && results.length > 0 ? 'tack-place-0' : 'tack-q'
        : first === 'wentMonth'
          ? 'tack-month'
          : first === 'whoIds'
            ? profiles[0] && `tack-who-${profiles[0].id}`
            : first && 'tack-q'
    if (target) document.getElementById(target)?.focus()
    // Only new errors should move focus.
  }, [errors])

  async function find() {
    if (searching) return
    const text = q.trim()
    if (text.length < 2 || text.length > 80) {
      setErrors({ q: SEARCH_MESSAGE })
      return
    }
    setErrors({})
    setSearching(true)
    setStatus('Searching…')
    const result = await searchPlaces(text)
    setSearching(false)
    if (!result.ok) {
      setStatus('')
      setErrors({ q: result.message })
      return
    }
    setResults(result.places)
    setChosen(null)
    setStatus(
      result.places.length === 0
        ? `No places found for ‘${text}’. Check the spelling, or try adding the country.`
        : `Found ${result.places.length === 1 ? 'one place' : `${result.places.length} places`}. Choose one below.`,
    )
  }

  // Enter in the search box searches, instead of saving the form.
  function searchOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    void find()
  }

  function toggle(id: string) {
    setTicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const place = chosen !== null ? results?.[chosen] : undefined

    // Quick, friendly checks here; the Worker checks everything again.
    const found: TackErrors = {}
    if (!place) found.place = PLACE_MESSAGE
    const wentMonth = monthValue(month, year, localToday())
    if (!choosing && wentMonth === undefined) found.wentMonth = MONTH_MESSAGE
    setErrors(found)
    if (!place || Object.keys(found).length > 0 || wentMonth === undefined) return

    setSaving(true) // stops a double press saving twice
    const problem = choosing
      ? await onChoose(place)
      : await onSave({ place, wentMonth, whoIds })
    setSaving(false)
    if (problem) setErrors(typeof problem === 'string' ? { form: problem } : problem)
  }

  function errorProps(field: Field) {
    return errors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `tack-${field}-error` }
      : {}
  }

  function errorText(field: Field | 'form') {
    return errors[field] ? (
      <p id={`tack-${field}-error`} className="field-error">
        {errors[field]}
      </p>
    ) : null
  }

  const heading = editing
    ? `Edit ${shortName(editing.name)}`
    : choosing
      ? `Choose the place for ${mode.name}`
      : 'Add a tack'

  return (
    <form
      className={`${notes.note} ${notes.tape} ${form.form}`}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="tack-form-heading"
    >
      <h3 id="tack-form-heading" className={notes.handHeading}>
        {heading}
      </h3>

      <div className={form.field}>
        <label htmlFor="tack-q">Where did you go?</label>
        <div className={styles.searchRow}>
          <input
            id="tack-q"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={searchOnEnter}
            autoComplete="off"
            {...errorProps('q')}
          />
          <button type="button" onClick={find} aria-disabled={searching}>
            Find
          </button>
        </div>
        {errorText('q')}
        {/* Read out as it changes: "Searching…", then what was found. */}
        <p role="status" className={styles.searchStatus}>
          {status}
        </p>
      </div>

      {results && results.length > 0 && (
        <fieldset className={form.field}>
          <legend>Choose the place</legend>
          <div className={styles.matches}>
            {results.map((match, index) => (
              <label key={`${match.label}-${index}`} className={form.choice}>
                <input
                  type="radio"
                  name="tack-place"
                  id={`tack-place-${index}`}
                  checked={chosen === index}
                  onChange={() => setChosen(index)}
                  {...errorProps('place')}
                />
                {match.label}
              </label>
            ))}
          </div>
          {errorText('place')}
        </fieldset>
      )}
      {!(results && results.length > 0) && errorText('place')}

      {!choosing && (
        <>
          <fieldset className={form.field}>
            <legend>
              When? <span className={form.optional}>(optional)</span>
            </legend>
            <div className={styles.when}>
              <div>
                <label htmlFor="tack-month">Month</label>
                <select
                  id="tack-month"
                  value={month}
                  onChange={(event) => setMonth(event.target.value)}
                  {...errorProps('wentMonth')}
                >
                  <option value="">Choose…</option>
                  {MONTHS.map((name, index) => (
                    <option key={name} value={String(index + 1).padStart(2, '0')}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tack-year">Year</label>
                <input
                  id="tack-year"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  className={styles.year}
                  {...errorProps('wentMonth')}
                />
              </div>
            </div>
            {errorText('wentMonth')}
          </fieldset>

          <fieldset className={form.field}>
            <legend>
              Who went? <span className={form.optional}>(optional)</span>
            </legend>
            {profiles.length === 0 ? (
              <p className={form.hint}>
                Add people on the <a href="#family">Family screen</a> first.
              </p>
            ) : (
              <div className={form.choices}>
                {profiles.map((person) => (
                  <label key={person.id} className={form.choice}>
                    <input
                      type="checkbox"
                      id={`tack-who-${person.id}`}
                      checked={whoIds.includes(person.id)}
                      onChange={() => toggle(person.id)}
                      {...errorProps('whoIds')}
                    />
                    {person.name}
                  </label>
                ))}
              </div>
            )}
            {errorText('whoIds')}
          </fieldset>
        </>
      )}

      {errorText('form')}

      <div className={form.formButtons}>
        {/* aria-disabled (not `disabled`) keeps focus on the button while it saves. */}
        <button type="submit" className="button-primary" aria-disabled={saving}>
          {saving ? 'Saving…' : choosing ? 'Use this place' : 'Save tack'}
        </button>
        {mode.kind !== 'add' && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
