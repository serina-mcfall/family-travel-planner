import { formatMoney } from '../../format'
import { useId } from 'react'
import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Plan.module.css'

// The trip total on a blue sticky note. Worked out by sumCosts, never by Claude.
export function TotalNote({ total }: { total: number }) {
  // Unique per note: the Plan screen and a saved trip can both be on the page.
  const headingId = useId()
  return (
    <aside
      className={`${notes.note} ${notes.blueNote} ${notes.tiltLeft} ${styles.total}`}
      aria-labelledby={headingId}
    >
      <h4 id={headingId} className={notes.handHeading}>
        Trip total <Doodle name="compass" size={16} />
      </h4>
      <p className={styles.totalAmount}>{formatMoney(total)}</p>
      <p className={styles.totalNote}>A rough guide for the whole group. Check before booking.</p>
    </aside>
  )
}
