import { useEffect, useRef, useState } from 'react'
import type { Profile } from '../shared/types'
import { getProfiles } from './api'
import { DreamsPage } from './components/dreams/DreamsPage'
import { FamilyPage } from './components/family/FamilyPage'
import { PlanPage } from './components/plan/PlanPage'
import { LiveRegion } from './components/LiveRegion'
import { Sidebar } from './components/Sidebar'
import { TripsPage } from './components/trips/TripsPage'
import { useHashRoute } from './useHashScreen'
import styles from './App.module.css'

export function App() {
  const { screen, tripId } = useHashRoute()

  // Shared state lives here because both screens need it ("lifting state up").
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [message, setMessage] = useState('')

  // Clearing first means the same message ("Saved Mia.") is announced again
  // if it happens twice in a row.
  function announce(text: string) {
    setMessage('')
    setTimeout(() => setMessage(text), 50)
  }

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

      {/* Every screen stays drawn and the others are hidden, so a finished
          plan (which cost money) and ticked travellers survive a visit elsewhere. */}
      <main className={styles.main}>
        <div hidden={screen !== 'plan'}>
          <PlanPage profiles={profiles} announce={announce} />
        </div>
        <div hidden={screen !== 'family'}>
          <FamilyPage profiles={profiles} onSaved={setProfiles} announce={announce} />
        </div>
        <div hidden={screen !== 'trips'}>
          <TripsPage active={screen === 'trips'} tripId={tripId} announce={announce} />
        </div>
        <div hidden={screen !== 'dreams'}>
          <DreamsPage
            active={screen === 'dreams'}
            profiles={profiles}
            announce={announce}
            onPlan={() => {}} // Task 6 starts a plan from a dream
          />
        </div>
      </main>

      <LiveRegion message={message} />
    </div>
  )
}
