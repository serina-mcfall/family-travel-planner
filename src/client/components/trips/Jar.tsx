import { useId } from 'react'
import styles from './Trips.module.css'

// The jar's body, in SVG units. Coins fill it from the bottom.
const BODY = { x: 10, y: 24, width: 80, height: 100 }

// A glass savings jar that fills with golden coins to `percent`.
// Decorative only: the words beside it say the same thing.
export function Jar({ percent }: { percent: number }) {
  // SVG ids must be unique on the page; strip the punctuation React adds.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const level = Math.min(100, Math.max(0, percent))
  // How far the coins sit below full: 0 when full, the whole body when empty.
  const drop = ((100 - level) / 100) * BODY.height

  return (
    <svg
      className={styles.jar}
      viewBox="0 0 100 130"
      width="100"
      height="130"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={`${id}-inside`}>
          <rect {...BODY} rx="16" />
        </clipPath>
        {/* Rows of coins, every other row nudged sideways like a real pile. */}
        <pattern id={`${id}-coins`} width="16" height="12" patternUnits="userSpaceOnUse">
          <ellipse cx="4" cy="3" rx="6" ry="3.5" className={styles.coin} />
          <ellipse cx="12" cy="9" rx="6" ry="3.5" className={styles.coin} />
        </pattern>
      </defs>

      {/* Glass */}
      <rect {...BODY} rx="16" className={styles.jarGlass} />

      {/* Coins: a full jar of coins, moved down so only `level` shows. */}
      <g clipPath={`url(#${id}-inside)`}>
        <g className={styles.jarFill} style={{ transform: `translateY(${drop}px)` }}>
          <rect {...BODY} className={styles.coinBed} />
          <rect {...BODY} fill={`url(#${id}-coins)`} />
        </g>
      </g>

      {/* Outline, shine, neck and lid on top */}
      <rect {...BODY} rx="16" className={styles.jarOutline} />
      <path d="M22 40 V100" className={styles.jarShine} />
      <rect x="26" y="14" width="48" height="10" rx="2" className={styles.jarOutline} />
      <rect x="22" y="4" width="56" height="11" rx="3" className={styles.jarLid} />
    </svg>
  )
}
