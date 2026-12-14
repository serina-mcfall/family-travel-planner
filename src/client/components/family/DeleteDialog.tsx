import { useEffect, useRef } from 'react'
import type { Profile } from '../../../shared/types'
import notes from '../notes.module.css'
import styles from './Family.module.css'

// A native <dialog> opened with showModal(): the browser makes the rest of
// the page unreachable and handles Escape. useRef gives us the real element,
// because showModal() and close() are things React has no props for.
export function DeleteDialog({
  person,
  onConfirm,
  onCancel,
}: {
  person: Profile | null // null means closed
  onConfirm: () => void
  onCancel: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (person && !dialog.open) {
      dialog.showModal()
      // Cancel is the default, so a stray Enter can't delete anyone.
      // (React's autoFocus prop wouldn't reach showModal(), so focus it here.)
      cancelRef.current?.focus()
    }
    if (!person && dialog.open) dialog.close()
  }, [person])

  return (
    <dialog
      ref={dialogRef}
      className={`${notes.note} ${notes.pin} ${styles.dialog}`}
      aria-labelledby="delete-dialog-text"
      // Escape: let React's state decide, instead of the browser closing it alone.
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <p id="delete-dialog-text" className={styles.dialogText}>
        {person ? `Delete ${person.name}? This can't be undone.` : ''}
      </p>
      <div className={styles.actions}>
        <button type="button" className="button-danger" onClick={onConfirm}>
          Delete
        </button>
        <button type="button" onClick={onCancel} ref={cancelRef}>
          Cancel
        </button>
      </div>
    </dialog>
  )
}
