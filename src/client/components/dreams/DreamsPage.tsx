import { useEffect, useState } from 'react'
import type { Dream, Profile } from '../../../shared/types'
import { getDreams } from '../../api'
import { Banner } from '../Banner'
import { Polaroid } from './Polaroid'
import styles from './Dreams.module.css'

const LOAD_FAILED = "Couldn't load your dream places. Please reload the page."

type Loaded = { state: 'loading' } | { state: 'ready'; dreams: Dream[] } | { state: 'error' }

// The Dream places screen: places the family would love to visit one day,
// then the ones that came true. Loads fresh each time it's shown.
export function DreamsPage({
  active,
  profiles,
  onPlan,
}: {
  active: boolean
  profiles: Profile[]
  announce: (message: string) => void // used from Task 5
  onPlan: (dream: Dream) => void
}) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })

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

  // Tasks 5 and 6 give these real jobs.
  const notYet = () => {}

  function polaroids(items: Dream[]) {
    return (
      <ul className={styles.grid}>
        {items.map((dream) => (
          <Polaroid
            key={dream.id}
            dream={dream}
            names={namesFor(dream)}
            onPlan={onPlan}
            onWent={notYet}
            onEdit={notYet}
            onDelete={notYet}
            onMoveBack={notYet}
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
    </section>
  )
}
