import type { Day } from '../../../shared/itinerary'
import { formatDate, formatMoney } from '../../format'
import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Plan.module.css'

// One day as a taped journal note. Everything from Claude is plain {text},
// which React always treats as text, never as HTML.
export function DayCard({ day, total }: { day: Day; total: number }) {
  return (
    <article className={`${notes.note} ${notes.tape} ${styles.day}`}>
      <h4 className={notes.handHeading}>
        {formatDate(day.date)} <Doodle name="heart" size={16} className={styles.heart} />
      </h4>
      <p className={styles.theme}>{day.theme}</p>

      <ol className={styles.activities}>
        {day.activities.map((activity, index) => (
          <li key={`${day.date}-${index}`} className={styles.activity}>
            <p className={styles.activityHeader}>
              <time dateTime={activity.time} className={styles.time}>
                {activity.time}
              </time>
              <strong>{activity.title}</strong>
              <span
                className={`${notes.tag} ${activity.estimatedCost === 0 ? notes.tagGreen : notes.tagYellow} ${styles.cost}`}
              >
                {formatMoney(activity.estimatedCost)}
              </span>
            </p>
            <p className={styles.description}>{activity.description}</p>
            {activity.familyNotes && (
              <p className={styles.familyNotes}>
                <strong>For your family: </strong>
                {activity.familyNotes}
              </p>
            )}
          </li>
        ))}
      </ol>

      <p className={styles.dayTotal}>Day total: {formatMoney(total)}</p>
    </article>
  )
}
