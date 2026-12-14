import type { Profile } from '../../../shared/types'
import { Doodle } from '../Doodle'
import notes from '../notes.module.css'
import styles from './Family.module.css'

// Each detail field gets its own highlighter colour.
const DETAILS = [
  { field: 'dietary', label: 'Dietary', colour: notes.tagYellow },
  { field: 'access', label: 'Access', colour: notes.tagBlue },
  { field: 'interests', label: 'Interests', colour: notes.tagGreen },
] as const

// "gluten-free, nut allergy" becomes two tags.
function splitTags(text: string | undefined): string[] {
  return (text ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

// One family member as a taped paper note. Buttons get ids so the page
// can return focus to them after an edit or a cancelled delete.
export function NoteCard({
  person,
  onEdit,
  onDelete,
}: {
  person: Profile
  onEdit: (person: Profile) => void
  onDelete: (person: Profile) => void
}) {
  return (
    <li className={`${notes.note} ${notes.tape} ${styles.card}`}>
      <h3 className={notes.handHeading}>
        {person.name} <Doodle name="flower" size={16} className={styles.flower} />
      </h3>
      <p className={styles.born}>born {person.birthYear}</p>

      {DETAILS.map(({ field, label, colour }) => {
        const tags = splitTags(person[field])
        if (tags.length === 0) return null
        return (
          <div key={field} className={styles.detail}>
            <span className="visually-hidden">{label}: </span>
            <ul className={notes.tags}>
              {tags.map((tag) => (
                <li key={tag} className={`${notes.tag} ${colour}`}>
                  {tag}
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      <div className={styles.actions}>
        <button type="button" id={`edit-${person.id}`} onClick={() => onEdit(person)}>
          Edit<span className="visually-hidden"> {person.name}</span>
        </button>
        <button
          type="button"
          id={`delete-${person.id}`}
          className="button-quiet-danger"
          onClick={() => onDelete(person)}
        >
          Delete<span className="visually-hidden"> {person.name}</span>
        </button>
      </div>
    </li>
  )
}
