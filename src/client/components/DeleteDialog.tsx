import { useEffect, useId, useRef } from 'react'
import notes from './notes.module.css'
import styles from './DeleteDialog.module.css'

// A native <dialog> opened with showModal(): the browser makes the rest of
// the page unreachable and handles Escape. useRef gives us the real element,
// because showModal() and close() are things React has no props for.
// Shared by Family ("Delete Grandma Jo?") and Saved trips ("Delete the Napier trip?").
export function DeleteDialog({
  message,
  onConfirm,
  onCancel,
}: {
  message: string | null // null means closed
  onConfirm: () => void
  onCancel: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // A unique id per dialog, so two of them on the page never share one.
  const textId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (message && !dialog.open) {
      dialog.showModal()
      // Cancel is the default, so a stray Enter can't delete anything.
      // (React's autoFocus prop wouldn't reach showModal(), so focus it here.)
      cancelRef.current?.focus()
    }
    if (!message && dialog.open) dialog.close()
  }, [message])

  return (
    <dialog
      ref={dialogRef}
      className={`${notes.note} ${notes.pin} ${styles.dialog}`}
      aria-labelledby={textId}
      // Escape: let React's state decide, instead of the browser closing it alone.
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <p id={textId} className={styles.text}>
        {message ?? ''}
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
