import { useEffect, useState } from 'react'

export type Screen = 'plan' | 'family'

const SCREENS: readonly Screen[] = ['plan', 'family']

function isScreen(value: string): value is Screen {
  return (SCREENS as readonly string[]).includes(value)
}

// Which screen the address bar asks for. Anything unknown means "plan".
function screenFromHash(): Screen {
  const name = location.hash.slice(1)
  return isScreen(name) ? name : 'plan'
}

// A custom hook: any component can ask "which screen is showing?"
// and re-draws when the answer changes.
export function useHashScreen(): Screen {
  const [screen, setScreen] = useState<Screen>(screenFromHash)

  useEffect(() => {
    function onHashChange() {
      // Only react to screen names, so other links (like #main) can't flip screens.
      const name = location.hash.slice(1)
      if (isScreen(name)) setScreen(name)
    }
    window.addEventListener('hashchange', onHashChange)
    // Cleanup: stop listening if the component ever goes away.
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return screen
}
