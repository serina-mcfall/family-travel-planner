import { useEffect, useState, type FormEvent } from 'react'
import type { Profile } from '../../../shared/types'
import notes from '../notes.module.css'
import styles from './Family.module.css'

type FieldErrors = { name?: string; birthYear?: string }

// Add or edit one person. FamilyPage gives this a `key` that changes
// when a different person is being edited, so React starts the form
// fresh from `editing` each time ("resetting state with a key").
export function ProfileForm({
  editing,
  onSubmit,
  onCancel,
}: {
  editing: Profile | null
  onSubmit: (person: Profile) => Promise<string | null>
  onCancel: () => void
}) {
  // Controlled inputs: React state is the single source of each field's value.
  const [name, setName] = useState(editing?.name ?? '')
  const [birthYear, setBirthYear] = useState(editing ? String(editing.birthYear) : '')
  const [dietary, setDietary] = useState(editing?.dietary ?? '')
  const [access, setAccess] = useState(editing?.access ?? '')
  const [interests, setInterests] = useState(editing?.interests ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  // After errors are drawn (so each field is already linked to its message),
  // move focus to the first problem. A new errors object each submit means
  // this runs again even if the same mistake is repeated.
  useEffect(() => {
    if (errors.name) document.getElementById('profile-name')?.focus()
    else if (errors.birthYear) document.getElementById('profile-birthYear')?.focus()
  }, [errors])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    // Check here for quick, friendly messages; the Worker checks again.
    const year = Number(birthYear.trim())
    const thisYear = new Date().getFullYear()
    const found: FieldErrors = {}
    if (name.trim() === '') found.name = 'Please enter a name.'
    if (!Number.isInteger(year) || year < 1900 || year > thisYear) {
      found.birthYear = `Please enter a year between 1900 and ${thisYear}, like 1985.`
    }
    setErrors(found)
    if (found.name || found.birthYear) return // the effect above moves focus

    const person: Profile = {
      id: editing?.id ?? `p_${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      birthYear: year,
    }
    if (dietary.trim()) person.dietary = dietary.trim()
    if (access.trim()) person.access = access.trim()
    if (interests.trim()) person.interests = interests.trim()

    setSaving(true) // stops a double click saving twice
    const problem = await onSubmit(person)
    setSaving(false)

    if (problem) {
      setFormError(problem)
    } else if (!editing) {
      // Adding: clear the form, ready for the next person.
      setName('')
      setBirthYear('')
      setDietary('')
      setAccess('')
      setInterests('')
    }
  }

  return (
    <form
      className={`${notes.note} ${styles.form}`}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="profile-form-heading"
    >
      <h3 id="profile-form-heading" className={notes.handHeading}>
        {editing ? `Edit ${editing.name}` : 'Add a person'}
      </h3>

      <div className={styles.field}>
        <label htmlFor="profile-name">Name</label>
        <input
          id="profile-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'profile-name-error' : undefined}
        />
        {errors.name && (
          <p id="profile-name-error" className="field-error">
            {errors.name}
          </p>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor="profile-birthYear">Birth year</label>
        <input
          id="profile-birthYear"
          inputMode="numeric"
          value={birthYear}
          onChange={(event) => setBirthYear(event.target.value)}
          autoComplete="off"
          aria-invalid={errors.birthYear ? true : undefined}
          aria-describedby={errors.birthYear ? 'profile-birthYear-error' : undefined}
        />
        {errors.birthYear && (
          <p id="profile-birthYear-error" className="field-error">
            {errors.birthYear}
          </p>
        )}
      </div>

      <div className={styles.field}>
        <label htmlFor="profile-dietary">
          Dietary needs <span className={styles.optional}>(optional, separate with commas)</span>
        </label>
        <input
          id="profile-dietary"
          value={dietary}
          onChange={(event) => setDietary(event.target.value)}
          autoComplete="off"
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="profile-access">
          Access needs <span className={styles.optional}>(optional)</span>
        </label>
        <input
          id="profile-access"
          value={access}
          onChange={(event) => setAccess(event.target.value)}
          autoComplete="off"
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="profile-interests">
          Interests <span className={styles.optional}>(optional, separate with commas)</span>
        </label>
        <input
          id="profile-interests"
          value={interests}
          onChange={(event) => setInterests(event.target.value)}
          autoComplete="off"
        />
      </div>

      {formError && (
        <p className="field-error" role="alert">
          {formError}
        </p>
      )}

      <div className={styles.actions}>
        <button type="submit" className="button-primary" disabled={saving}>
          {editing ? 'Save changes' : 'Add person'}
        </button>
        {editing && (
          <button type="button" onClick={onCancel}>
            Cancel editing
          </button>
        )}
      </div>
    </form>
  )
}
