import { Doodle } from '../Doodle'
import styles from './Plan.module.css'

// Shown while the AI plans. The words carry the meaning; the plane drifts
// only when the person's settings allow motion (see Plan.module.css).
// Screen readers hear the separate "Planning your trip" announcement.
export function PlaneLoader() {
  return (
    <div className={styles.loader}>
      <div className={styles.flight} aria-hidden="true">
        <span className={styles.path} />
        <span className={styles.plane}>
          <Doodle name="plane" size={26} />
        </span>
      </div>
      <p className={styles.loaderText}>Packing your bags… this usually takes under a minute.</p>
    </div>
  )
}
