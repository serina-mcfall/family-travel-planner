import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Plan.module.css'

// A pinned note beside the trip form on wide screens: a quick guide for
// anyone using the planner for the first time.
export function HowItWorks() {
  return (
    <aside
      className={`${notes.note} ${notes.pin} ${notes.yellowNote} ${notes.tiltRight} ${styles.howItWorks}`}
      aria-labelledby="how-heading"
    >
      <h3 id="how-heading" className={notes.handHeading}>
        How it works <Doodle name="compass" size={18} />
      </h3>
      <ol className={styles.steps}>
        <li>Pick a place, your dates and who's coming.</li>
        <li>Your AI plans each day around everyone's needs. It takes about half a minute.</li>
        <li>Costs are a rough guide for the whole group, so check before you book.</li>
      </ol>
      <Doodle name="butterfly" size={26} tilt={-12} className={styles.howButterfly} />
    </aside>
  )
}
