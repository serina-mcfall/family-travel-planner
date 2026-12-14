import { useEffect, useRef, useState } from 'react'
import type { Profile } from '../shared/types'
import { getProfiles } from './api'
import { Banner } from './components/Banner'
import { LiveRegion } from './components/LiveRegion'
import { Sidebar } from './components/Sidebar'
import { useHashScreen } from './useHashScreen'
import styles from './App.module.css'

export function App() {
  const screen = useHashScreen()

  // Shared state lives here because both screens need it ("lifting state up").
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [message, setMessage] = useState('')

  // Load the family once, when the app first appears.
  useEffect(() => {
    getProfiles()
      .then(setProfiles)
      .catch(() => setMessage("Couldn't load your family. Please reload the page."))
  }, [])

  // When the screen changes, move focus to its heading. Not on first load:
  // focus should only move when someone asked to change screen. Comparing
  // with the previous screen (not a "first run" flag) stays correct even
  // when React's StrictMode runs effects twice in development.
  const previousScreen = useRef(screen)
  useEffect(() => {
    if (previousScreen.current === screen) return
    previousScreen.current = screen
    document.getElementById(`${screen}-heading`)?.focus()
  }, [screen])

  return (
    <div className={styles.layout}>
      <Sidebar current={screen} />

      <main className={styles.main}>
        {screen === 'plan' ? (
          <section aria-labelledby="plan-heading">
            <Banner headingId="plan-heading" title="Plan a trip" />
            <p className={styles.placeholder}>
              The trip form arrives in Task 4. ({profiles.length} people saved.)
            </p>
          </section>
        ) : (
          <section aria-labelledby="family-heading">
            <Banner headingId="family-heading" title="Who's coming?" />
            <p className={styles.placeholder}>
              The family notes arrive in Task 3. ({profiles.length} people saved.)
            </p>
          </section>
        )}
      </main>

      <LiveRegion message={message} />
    </div>
  )
}
