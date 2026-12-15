import { useEffect, useState } from 'react'
import type { Profile } from '../../../shared/types'
import { saveProfiles } from '../../api'
import { Banner } from '../Banner'
import { Doodle } from '../Doodle'
import { DeleteDialog } from '../DeleteDialog'
import { NoteCard } from './NoteCard'
import { ProfileForm } from './ProfileForm'
import styles from './Family.module.css'

export function FamilyPage({
  profiles,
  onSaved,
  announce,
}: {
  profiles: Profile[]
  onSaved: (profiles: Profile[]) => void
  announce: (message: string) => void
}) {
  const [editing, setEditing] = useState<Profile | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Profile | null>(null)
  const [pageError, setPageError] = useState('')

  // Focus can only move to an element after React has drawn it. Asking for
  // focus is a piece of state, so every request causes a redraw, then the
  // effect moves focus. A new object each time means repeats still count.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const focusOn = (id: string) => setFocusRequest({ id })
  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  // Saves the whole list. Returns a message to show, or null when saved.
  async function save(next: Profile[]): Promise<string | null> {
    try {
      const result = await saveProfiles(next)
      if (!result.ok) return result.errors.profiles ?? "Couldn't save. Please check the details."
      onSaved(result.profiles)
      return null
    } catch {
      return "Couldn't save. Please try again."
    }
  }

  async function handleSubmit(person: Profile): Promise<string | null> {
    const wasEditing = editing !== null
    const next = wasEditing
      ? profiles.map((p) => (p.id === person.id ? person : p))
      : [...profiles, person]

    const problem = await save(next)
    if (problem) return problem

    setEditing(null)
    announce(`Saved ${person.name}.`)
    // After an edit, return to that person; after an add, stay ready for the next.
    focusOn(wasEditing ? `edit-${person.id}` : 'profile-name')
    return null
  }

  function startEditing(person: Profile) {
    setEditing(person)
    focusOn('profile-name')
  }

  function cancelEditing() {
    if (editing) focusOn(`edit-${editing.id}`)
    setEditing(null)
  }

  function startAdding() {
    setEditing(null)
    focusOn('profile-name')
  }

  function cancelDelete() {
    if (pendingDelete) focusOn(`delete-${pendingDelete.id}`)
    setPendingDelete(null)
  }

  async function confirmDelete() {
    const person = pendingDelete
    if (!person) return
    setPendingDelete(null)

    const problem = await save(profiles.filter((p) => p.id !== person.id))
    if (problem) {
      setPageError(`Couldn't delete ${person.name}. Please try again.`)
      focusOn(`delete-${person.id}`)
      return
    }
    setPageError('')
    if (editing?.id === person.id) setEditing(null)
    announce(`Deleted ${person.name}.`)
    focusOn('family-heading')
  }

  return (
    <section aria-labelledby="family-heading">
      <Banner headingId="family-heading" title="Family" subtitle="Who's coming?" />

      <div className={styles.page}>
        <p className={styles.hint}>
          Add everyone who might travel. Every plan uses these details.
        </p>

        {pageError && (
          <p className="field-error" role="alert">
            {pageError}
          </p>
        )}

        <ul className={styles.grid}>
          {profiles.map((person) => (
            <NoteCard
              key={person.id}
              person={person}
              onEdit={startEditing}
              onDelete={setPendingDelete}
            />
          ))}
          <li className={styles.addNote}>
            <button
              type="button"
              className={styles.addButton}
              onClick={startAdding}
            >
              + Add someone <Doodle name="heart" size={16} />
            </button>
          </li>
        </ul>

        {/* A new key when the person changes makes React start the form fresh. */}
        <ProfileForm
          key={editing?.id ?? 'new'}
          editing={editing}
          onSubmit={handleSubmit}
          onCancel={cancelEditing}
        />

        <DeleteDialog
          message={pendingDelete ? `Delete ${pendingDelete.name}? This can't be undone.` : null}
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      </div>
    </section>
  )
}
