import { useEffect, useState } from 'react'
import type { Dream, DreamInput, Profile } from '../../../shared/types'
import { localToday } from '../../../shared/timing'
import { deleteDream, getDreams, saveDream, setWentOn } from '../../api'
import { Banner } from '../Banner'
import { DeleteDialog } from '../DeleteDialog'
import { DreamForm } from './DreamForm'
import { Polaroid } from './Polaroid'
import styles from './Dreams.module.css'

const LOAD_FAILED = "Couldn't load your dream places. Please reload the page."

type Loaded = { state: 'loading' } | { state: 'ready'; dreams: Dream[] } | { state: 'error' }

// The Dream places screen: places the family would love to visit one day,
// then the ones that came true. Loads fresh each time it's shown.
export function DreamsPage({
  active,
  profiles,
  announce,
  onPlan,
}: {
  active: boolean
  profiles: Profile[]
  announce: (message: string) => void
  onPlan: (dream: Dream) => void
}) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [editing, setEditing] = useState<Dream | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Dream | null>(null)
  // A failed tick, move back or delete, shown beside that dream's buttons.
  const [problem, setProblem] = useState<{ id: string; message: string } | null>(null)
  // Stops a double press sending twice.
  const [busyId, setBusyId] = useState<string | null>(null)
  // Goes up after each add, so the form starts fresh (a new `key`).
  const [addCount, setAddCount] = useState(0)
  // Focus moves after React has drawn the target (see FamilyPage for why it's state).
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const focusOn = (id: string) => setFocusRequest({ id })

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  useEffect(() => {
    if (!active) return
    let current = true // ignore a slow answer that arrives after we've moved on
    getDreams()
      .then((dreams) => current && setLoaded({ state: 'ready', dreams }))
      .catch(() => current && setLoaded({ state: 'error' }))
    return () => {
      current = false
    }
  }, [active])

  // Names come from Family now, so anyone removed simply drops off.
  function namesFor(dream: Dream): string[] {
    return dream.dreamerIds.flatMap((id) => {
      const person = profiles.find((p) => p.id === id)
      return person ? [person.name] : []
    })
  }

  const dreams = loaded.state === 'ready' ? loaded.dreams : []
  // The list arrives newest first, which suits the dreams.
  const stillDreams = dreams.filter((d) => d.wentOn === null)
  // Dates as YYYY-MM-DD sort correctly as text; newest first.
  const cameTrue = dreams
    .filter((d) => d.wentOn !== null)
    .sort((a, b) => (b.wentOn ?? '').localeCompare(a.wentOn ?? ''))

  // Replaces one dream in the list, or adds it to the front.
  function keep(dream: Dream) {
    setLoaded((previous) => {
      if (previous.state !== 'ready') return previous
      const others = previous.dreams.filter((d) => d.id !== dream.id)
      const known = others.length < previous.dreams.length
      return {
        state: 'ready',
        dreams: known
          ? previous.dreams.map((d) => (d.id === dream.id ? dream : d))
          : [dream, ...others],
      }
    })
  }

  // Called by the form. null means saved; anything else is shown in the form.
  async function handleSave(input: DreamInput) {
    const result = await saveDream(input, editing?.id)
    if (!result.ok) return result.errors ?? result.message ?? null
    keep(result.dream)
    announce(`Saved the ${result.dream.place} dream.`)
    if (editing) {
      setEditing(null)
      focusOn(`dream-${editing.id}-edit`)
    } else {
      setAddCount((n) => n + 1)
      focusOn('dream-place')
    }
    return null
  }

  function startEditing(dream: Dream) {
    setEditing(dream)
    focusOn('dream-place')
  }

  function cancelEditing() {
    if (editing) focusOn(`dream-${editing.id}-edit`)
    setEditing(null)
  }

  // "We went!" (today's date here in New Zealand) or "Move back to dreams" (null).
  async function changeWentOn(dream: Dream, wentOn: string | null) {
    if (busyId) return
    setBusyId(dream.id)
    setProblem(null)
    const result = await setWentOn(dream.id, wentOn)
    setBusyId(null)
    if (!result.ok) {
      setProblem({ id: dream.id, message: result.message })
      announce(result.message)
      return
    }
    keep(result.dream)
    if (editing?.id === dream.id) setEditing(null)
    if (wentOn) {
      announce(`We went to ${dream.place}!`)
      focusOn(`dream-${dream.id}-back`)
    } else {
      announce(`Moved ${dream.place} back to dreams.`)
      focusOn(`dream-${dream.id}-went`)
    }
  }

  function cancelDelete() {
    if (pendingDelete) focusOn(`dream-${pendingDelete.id}-delete`)
    setPendingDelete(null)
  }

  async function confirmDelete() {
    const dream = pendingDelete
    if (!dream) return
    setPendingDelete(null)
    setProblem(null)
    if (!(await deleteDream(dream.id))) {
      const message = `Couldn't delete the ${dream.place} dream. Please try again.`
      setProblem({ id: dream.id, message })
      announce(message)
      focusOn(`dream-${dream.id}-delete`)
      return
    }
    setLoaded((previous) =>
      previous.state === 'ready'
        ? { state: 'ready', dreams: previous.dreams.filter((d) => d.id !== dream.id) }
        : previous,
    )
    if (editing?.id === dream.id) setEditing(null)
    announce(`Deleted the ${dream.place} dream.`)
    focusOn('dreams-heading')
  }

  function polaroids(items: Dream[]) {
    return (
      <ul className={styles.grid}>
        {items.map((dream) => (
          <Polaroid
            key={dream.id}
            dream={dream}
            names={namesFor(dream)}
            onPlan={onPlan}
            onWent={(d) => changeWentOn(d, localToday())}
            onEdit={startEditing}
            onDelete={setPendingDelete}
            onMoveBack={(d) => changeWentOn(d, null)}
            problem={problem?.id === dream.id ? problem.message : undefined}
          />
        ))}
      </ul>
    )
  }

  return (
    <section aria-labelledby="dreams-heading">
      <Banner headingId="dreams-heading" title="Dream places" />
      <div className={styles.page}>
        {loaded.state === 'loading' && <p>Finding your dream places…</p>}
        {loaded.state === 'error' && <p className={styles.notice}>{LOAD_FAILED}</p>}
        {loaded.state === 'ready' && (
          <DreamForm
            key={editing ? editing.id : `new-${addCount}`}
            profiles={profiles}
            editing={editing}
            onSave={handleSave}
            onCancel={cancelEditing}
          />
        )}

        {loaded.state === 'ready' && dreams.length === 0 && (
          <p className={styles.notice}>
            No dream places yet. Where would your family love to go one day?
          </p>
        )}

        {stillDreams.length > 0 && (
          <section aria-labelledby="dreams-someday-heading" className={styles.group}>
            <h3 id="dreams-someday-heading" className={styles.groupHeading}>
              One day…
            </h3>
            {polaroids(stillDreams)}
          </section>
        )}

        {cameTrue.length > 0 && (
          <section aria-labelledby="dreams-came-true-heading" className={styles.group}>
            <h3 id="dreams-came-true-heading" className={styles.groupHeading}>
              Dreams come true
            </h3>
            {polaroids(cameTrue)}
          </section>
        )}
      </div>

      <DeleteDialog
        message={
          pendingDelete ? `Delete the ${pendingDelete.place} dream? This can't be undone.` : null
        }
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </section>
  )
}
