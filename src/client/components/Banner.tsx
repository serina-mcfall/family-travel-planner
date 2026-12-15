import type { ReactNode } from 'react'
import { Doodle } from './Doodle'
import styles from './Banner.module.css'

// The sunset header. Its heading is the screen's h2, which App focuses
// when you switch screens (so it needs an id and tabIndex -1).
export function Banner({
  headingId,
  title,
  subtitle,
}: {
  headingId: string
  title: string
  subtitle?: ReactNode
}) {
  return (
    <header className={styles.banner}>
      <div className={styles.bands} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className={styles.text}>
        <h2 id={headingId} tabIndex={-1} className={styles.title}>
          {title} <Doodle name="sparkles" size={26} />
        </h2>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>

      <div className={styles.flightPath} aria-hidden="true">
        <Doodle name="plane" size={28} />
        <span className={styles.dashes} />
        <Doodle name="heart" size={20} />
      </div>
      <Doodle name="butterfly" size={30} tilt={12} className={styles.butterfly} />
      <Doodle name="cloud" size={42} className={styles.cloud} />
      <Doodle name="sun" size={36} className={styles.sun} />
    </header>
  )
}
