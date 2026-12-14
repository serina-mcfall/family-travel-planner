import { useEffect, useState, type FormEvent } from 'react'
import {
  PICTURES,
  type Dream,
  type DreamInput,
  type Picture,
  type Profile,
} from '../../../shared/types'
import notes from '../notes.module.css'
import { PICTURE_INFO } from './pictures'
import styles from './Dreams.module.css'

type Field = 'place' | 'why' | 'picture' | 'dreamerIds'
type Errors = Partial<Record<Field | 'form', string>>

// The order focus checks for the first problem.
const FIELD_ORDER: Field[] = ['place', 'why', 'picture', 'dreamerIds']

// Add a dream, or edit one. DreamsPage gives this a `key` that changes for
// each dream (and after each add), so React starts the form fresh.
// onSave resolves null when saved, field errors, or a message for the form.
export function DreamForm({
  profiles,
  editing,
  onSave,
  onCancel,
}: {
  profiles: Profile[]
  editing: Dream | null
  onSave: (input: DreamInput) => Promise<Errors | string | null>
  onCancel: () => void
}) {
  const [place, setPlace] = useState(editing?.place ?? '')
  const [why, setWhy] = useState(editing?.why ?? '')
  const [picture, setPicture] = useState<Picture | null>(editing?.picture ?? null)
  const [ticked, setTicked] = useState<string[]>(editing?.dreamerIds ?? [])
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  // Only count ticks for people who are still in Family.
  const dreamerIds = ticked.filter((id) => profiles.some((p) => p.id === id))

  // After errors are drawn, focus the first problem. A radio or checkbox
  // group is focused through its first (or chosen) box.
  useEffect(() => {
    const first = FIELD_ORDER.find((field) => errors[field])
    const target =
      first === 'picture'
        ? `dream-picture-${PICTURES[0]}`
        : first === 'dreamerIds'
          ? profiles[0] && `dream-dreamer-${profiles[0].id}`
          : first && `dream-${first}`
    if (target) document.getElementById(target)?.focus()
    // profiles is read, not watched: only new errors should move focus.
  }, [errors])

  function toggle(id: string) {
    setTicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    // Quick, friendly checks here; the Worker checks everything again.
    const found: Errors = {}
    const trimmedPlace = place.trim()
    if (trimmedPlace === '') found.place = 'Please enter a place, like Queenstown.'
    else if (trimmedPlace.length > 80) found.place = 'Please keep the place to 80 characters or fewer.'
    if (why.trim().length > 200) found.why = 'Please keep this to 200 characters or fewer.'
    if (!picture) found.picture = 'Please choose a picture.'
    setErrors(found)
    if (Object.keys(found).length > 0 || !picture) return // the effect moves focus

    setSaving(true) // stops a double press saving twice
    const problem = await onSave({ place: trimmedPlace, why: why.trim(), picture, dreamerIds })
    setSaving(false)
    if (problem) setErrors(typeof problem === 'string' ? { form: problem } : problem)
  }

  // Links a field to its message, when there is one.
  function errorProps(field: Field) {
    return errors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `dream-${field}-error` }
      : {}
  }

  function errorText(field: Field | 'form') {
    return errors[field] ? (
      <p id={`dream-${field}-error`} className="field-error">
        {errors[field]}
      </p>
    ) : null
  }

  return (
    <form
      className={`${notes.note} ${notes.tape} ${styles.form}`}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="dream-form-heading"
    >
      <h3 id="dream-form-heading" className={notes.handHeading}>
        {editing ? `Edit ${editing.place}` : 'Add a dream'}
      </h3>

      <div className={styles.field}>
        <label htmlFor="dream-place">Place</label>
        <input
          id="dream-place"
          value={place}
          onChange={(event) => setPlace(event.target.value)}
          autoComplete="off"
          {...errorProps('place')}
        />
        {errorText('place')}
      </div>

      <div className={styles.field}>
        <label htmlFor="dream-why">
          Why we want to go <span className={styles.optional}>(optional)</span>
        </label>
        <textarea
          id="dream-why"
          rows={2}
          value={why}
          onChange={(event) => setWhy(event.target.value)}
          {...errorProps('why')}
        />
        {errorText('why')}
      </div>

      <fieldset className={styles.field}>
        <legend>Picture</legend>
        <div className={styles.pictures}>
          {PICTURES.map((name) => (
            <label key={name} className={styles.pictureChoice}>
              {/* Decorative: the word beside it names the picture. */}
              <img src={PICTURE_INFO[name].src} alt="" className={styles.thumb} />
              <span className={styles.pictureWord}>
                <input
                  type="radio"
                  name="dream-picture"
                  id={`dream-picture-${name}`}
                  value={name}
                  checked={picture === name}
                  onChange={() => setPicture(name)}
                  {...errorProps('picture')}
                />
                {PICTURE_INFO[name].label}
              </span>
            </label>
          ))}
        </div>
        {errorText('picture')}
      </fieldset>

      <fieldset className={styles.field}>
        <legend>
          Who's dreaming of it? <span className={styles.optional}>(optional)</span>
        </legend>
        {profiles.length === 0 ? (
          <p className={styles.hint}>
            Add people on the <a href="#family">Family screen</a> first.
          </p>
        ) : (
          <div className={styles.choices}>
            {profiles.map((person) => (
              <label key={person.id} className={styles.choice}>
                <input
                  type="checkbox"
                  id={`dream-dreamer-${person.id}`}
                  checked={dreamerIds.includes(person.id)}
                  onChange={() => toggle(person.id)}
                  {...errorProps('dreamerIds')}
                />
                {person.name}
              </label>
            ))}
          </div>
        )}
        {errorText('dreamerIds')}
      </fieldset>

      {errorText('form')}

      <div className={styles.formButtons}>
        {/* aria-disabled (not `disabled`) keeps focus on the button while it saves. */}
        <button type="submit" className="button-primary" aria-disabled={saving}>
          {saving ? 'Saving…' : 'Save dream'}
        </button>
        {editing && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
