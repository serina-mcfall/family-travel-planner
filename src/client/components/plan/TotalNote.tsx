import { formatMoney } from '../../format'
import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Plan.module.css'

// The trip total on a blue sticky note. Worked out by sumCosts, never by Claude.
export function TotalNote({ total }: { total: number }) {
  return (
    <aside
      className={`${notes.note} ${notes.blueNote} ${notes.tiltLeft} ${styles.total}`}
      aria-labelledby="total-heading"
    >
      <h4 id="total-heading" className={notes.handHeading}>
        Trip total <Doodle name="compass" size={16} />
      </h4>
      <p className={styles.totalAmount}>{formatMoney(total)}</p>
      <p className={styles.totalNote}>A rough guide for the whole group. Check before booking.</p>
    </aside>
  )
}
