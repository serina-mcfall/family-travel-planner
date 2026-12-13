import { initFamily } from './family'
import { initPlan } from './plan'

// The two screens, keyed by their URL hash.
const SCREENS = ['plan', 'family'] as const
type ScreenName = (typeof SCREENS)[number]
const DEFAULT_SCREEN: ScreenName = 'plan'

function screenFromHash(): ScreenName {
  const name = location.hash.slice(1)
  return (SCREENS as readonly string[]).includes(name) ? (name as ScreenName) : DEFAULT_SCREEN
}

// Shows one screen, hides the other, and marks the matching nav link.
// moveFocus is false on first load: focus should only move when the person
// asked to change screen, not the moment the page opens.
function showScreen(moveFocus: boolean): void {
  const current = screenFromHash()

  for (const name of SCREENS) {
    const section = document.getElementById(name)
    if (section) section.hidden = name !== current
  }

  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a')) {
    if (link.hash === `#${current}`) {
      link.setAttribute('aria-current', 'page')
    } else {
      link.removeAttribute('aria-current')
    }
  }

  if (moveFocus) {
    document.getElementById(`${current}-heading`)?.focus()
  }
}

// Only react to screen names, so the "Skip to main content" link (#main)
// doesn't flip the page back to the default screen.
window.addEventListener('hashchange', () => {
  if ((SCREENS as readonly string[]).includes(location.hash.slice(1))) {
    showScreen(true)
  }
})
showScreen(false)

void initFamily()
void initPlan()
