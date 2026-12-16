import { useEffect, useState } from 'react'

export type Screen = 'plan' | 'family' | 'trips' | 'dreams' | 'map'

export interface Route {
  screen: Screen
  tripId: string | null // set only for "#trips/<id>"
}

// Reads the address bar: "#family", "#trips", "#trips/t_9c2e41ab", "#dreams", "#map".
// Returns null for anything that isn't one of ours (like "#main").
function parseHash(hash: string): Route | null {
  const path = hash.replace(/^#/, '')
  if (path === '' || path === 'plan') return { screen: 'plan', tripId: null }
  if (path === 'family') return { screen: 'family', tripId: null }
  if (path === 'trips') return { screen: 'trips', tripId: null }
  if (path === 'dreams') return { screen: 'dreams', tripId: null }
  if (path === 'map') return { screen: 'map', tripId: null }
  const match = /^trips\/([A-Za-z0-9_-]+)$/.exec(path)
  if (match) return { screen: 'trips', tripId: match[1] }
  return null
}

// A custom hook: any component can ask "where are we?" and re-draws when
// the answer changes. Because the trip id is in the address, the browser's
// Back button and bookmarks just work.
export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(
    () => parseHash(location.hash) ?? { screen: 'plan', tripId: null },
  )

  useEffect(() => {
    function onHashChange() {
      // Only react to our own addresses, so other links (like #main) can't flip screens.
      const next = parseHash(location.hash)
      if (next) setRoute(next)
    }
    window.addEventListener('hashchange', onHashChange)
    // Cleanup: stop listening if the component ever goes away.
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return route
}
