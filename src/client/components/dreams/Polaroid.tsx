import type { Dream } from '../../../shared/types'
import { formatMonthYear } from '../../format'
import notes from '../notes.module.css'
import { Separator } from '../Separator'
import { PICTURE_INFO } from './pictures'
import styles from './Dreams.module.css'

const TAG_COLOURS = [notes.tagPink, notes.tagBlue, notes.tagYellow, notes.tagGreen]

// One dream place as a taped polaroid. Each button's name ends with the
// place (hidden visually), so a screen reader hears which dream it's for.
export function Polaroid({
  dream,
  names,
  onPlan,
  onWent,
  onEdit,
  onDelete,
  onMoveBack,
  problem,
}: {
  dream: Dream
  names: string[]
  problem?: string // a failed tick, move back or delete, shown by its buttons
  onPlan: (dream: Dream) => void
  onWent: (dream: Dream) => void
  onEdit: (dream: Dream) => void
  onDelete: (dream: Dream) => void
  onMoveBack: (dream: Dream) => void
}) {
  const place = <span className="visually-hidden">: {dream.place}</span>
  const buttonId = (action: string) => `dream-${dream.id}-${action}`

  return (
    <li className={`${notes.note} ${notes.tape} ${styles.polaroid}`}>
      {/* Decorative: the place and words below say what it is. */}
      <img src={PICTURE_INFO[dream.picture].src} alt="" className={styles.photo} />

      <h4 className={styles.place}>{dream.place}</h4>

      {dream.wentOn && (
        <p className={styles.stamp}>
          We went!
          <Separator />
          {formatMonthYear(dream.wentOn)}
        </p>
      )}

      {dream.why && <p className={styles.why}>{dream.why}</p>}

      {names.length > 0 && (
        <p className={styles.dreamers}>
          <span className="visually-hidden">Dreaming of it: </span>
          {names.map((name, index) => (
            <span key={`${index}-${name}`} className={`${notes.tag} ${TAG_COLOURS[index % 4]}`}>
              {name}
              {index < names.length - 1 && <span className="visually-hidden">, </span>}
            </span>
          ))}
        </p>
      )}

      <div className={styles.actions}>
        {dream.wentOn ? (
          <button type="button" id={buttonId('back')} onClick={() => onMoveBack(dream)}>
            Move back to dreams{place}
          </button>
        ) : (
          <>
            <button
              type="button"
              id={buttonId('plan')}
              className="button-primary"
              onClick={() => onPlan(dream)}
            >
              Plan this trip{place}
            </button>
            <button type="button" id={buttonId('went')} onClick={() => onWent(dream)}>
              We went!<span aria-hidden="true"> ✓</span>
              {place}
            </button>
            <button type="button" id={buttonId('edit')} onClick={() => onEdit(dream)}>
              Edit{place}
            </button>
          </>
        )}
        <button
          type="button"
          id={buttonId('delete')}
          className="button-quiet-danger"
          onClick={() => onDelete(dream)}
        >
          Delete{place}
        </button>
      </div>
      {problem && <p className="field-error">{problem}</p>}
    </li>
  )
}
