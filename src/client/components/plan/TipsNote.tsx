import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Plan.module.css'

// Claude's tips on a pinned pink sticky note.
export function TipsNote({ tips }: { tips: string[] }) {
  if (tips.length === 0) return null
  return (
    <aside
      className={`${notes.note} ${notes.pin} ${notes.pinkNote} ${notes.tiltRight}`}
      aria-labelledby="tips-heading"
    >
      <h4 id="tips-heading" className={notes.handHeading}>
        Little tips <Doodle name="sparkles" size={16} />
      </h4>
      <ul className={styles.tips}>
        {/* Index in the key too, in case Claude ever repeats a tip. */}
        {tips.map((tip, index) => (
          <li key={`${index}-${tip}`}>{tip}</li>
        ))}
      </ul>
    </aside>
  )
}
