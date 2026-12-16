import type { Screen } from '../useHashScreen'
import { Doodle } from './Doodle'
import { Signpost } from './Signpost'
import styles from './Sidebar.module.css'

// The site's header (a "banner" landmark): its name and main navigation,
// drawn down the left as a sidebar.
export function Sidebar({ current }: { current: Screen }) {
  return (
    <header className={`${styles.sidebar} no-print`}>
      <h1 className={styles.title}>
        Family travel planner <Doodle name="heart" size={16} className={styles.heart} />
      </h1>

      <nav aria-label="Main">
        <ul className={styles.signs}>
          <li>
            <Signpost href="#plan" label="Plan a trip" current={current === 'plan'} />
          </li>
          <li>
            <Signpost href="#family" label="Family" current={current === 'family'} />
          </li>
          <li>
            <Signpost href="#trips" label="Saved trips" current={current === 'trips'} />
          </li>
          <li>
            <Signpost href="#dreams" label="Dream places" current={current === 'dreams'} />
          </li>
          <li>
            <Signpost href="#map" label="Our map" current={current === 'map'} />
          </li>
        </ul>
      </nav>

      <div className={styles.post} aria-hidden="true" />

      <p className={styles.tagline}>
        <Doodle name="map" size={18} />
        <span>explore</span>
        <span>dream</span>
        <span>discover</span>
      </p>

      <div className={styles.doodles}>
        <Doodle name="butterfly" size={26} tilt={-15} className={styles.pink} />
        <Doodle name="sparkles" size={18} className={styles.gold} />
        <Doodle name="flower" size={22} className={styles.purple} />
        <Doodle name="star" size={14} tilt={12} className={styles.gold} />
      </div>
    </header>
  )
}
