import styles from './Sidebar.module.css'

// A real link drawn as a wooden signpost. aria-current tells screen
// readers which screen you're on; the lighter wood shows it visually.
export function Signpost({
  href,
  label,
  current,
}: {
  href: string
  label: string
  current: boolean
}) {
  return (
    <a
      href={href}
      className={current ? `${styles.sign} ${styles.current}` : styles.sign}
      aria-current={current ? 'page' : undefined}
    >
      {label}
    </a>
  )
}
