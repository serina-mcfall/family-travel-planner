import { useEffect, useRef, useState } from 'react'
import type { Dream, Profile } from '../shared/types'
import type { Screen } from './useHashScreen'
import { getProfiles } from './api'
import { DreamsPage } from './components/dreams/DreamsPage'
import { FamilyPage } from './components/family/FamilyPage'
import { MapPage } from './components/map/MapPage'
import { PlanPage } from './components/plan/PlanPage'
import type { PlanDraft } from './components/plan/TripForm'
import { LiveRegion } from './components/LiveRegion'
import { Sidebar } from './components/Sidebar'
import { TripsPage } from './components/trips/TripsPage'
import { useHashRoute } from './useHashScreen'
import styles from './App.module.css'

// The browser tab's title for each screen, matching its signpost.
const SCREEN_TITLES: Record<Screen, string> = {
  plan: 'Plan a trip',
  family: 'Family',
  trips: 'Saved trips',
  dreams: 'Dream places',
  map: 'Our map',
}

export function App() {
  const { screen, tripId } = useHashRoute()

  // Shared state lives here because both screens need it ("lifting state up").
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [message, setMessage] = useState('')
  const [planDraft, setPlanDraft] = useState<PlanDraft | null>(null)
  const draftCount = useRef(0)
  // Where focus goes after the next screen change, instead of the heading.
  const focusAfterSwitch = useRef<string | null>(null)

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
  // "Plan this trip" asks for the start date instead. That's decided here,
  // not in TripForm: a child's effects run before its parent's, so the
  // heading would otherwise win.
  const previousScreen = useRef(screen)
  useEffect(() => {
    if (previousScreen.current === screen) return
    previousScreen.current = screen
    const asked = focusAfterSwitch.current
    focusAfterSwitch.current = null
    // Fall back to the heading if the asked-for field isn't there (no Family yet).
    const target =
      (asked && document.getElementById(asked)) || document.getElementById(`${screen}-heading`)
    target?.focus()
  }, [screen])

  // A dream becomes a plan: fill in where and who, then go to the Plan screen.
  function planFromDream(dream: Dream) {
    draftCount.current += 1
    setPlanDraft({
      destination: dream.place,
      travellerIds: dream.dreamerIds.filter((id) => profiles.some((p) => p.id === id)),
      key: draftCount.current,
    })
    focusAfterSwitch.current = 'trip-startDate'
    location.hash = '#plan'
    announce(`Planning ${dream.place}. Add your dates and budget.`)
  }

  // The tab title says which screen this is, so screen-reader users hear it
  // too (and it's easier to tell tabs apart).
  useEffect(() => {
    document.title = `${SCREEN_TITLES[screen]} – Family Travel Planner`
  }, [screen])

  return (
    <div className={styles.layout}>
      {/* The first thing a keyboard reaches. It moves focus to the current
          screen's heading without changing the address, so the place the
          person was in (like a saved trip) isn't lost. */}
      <a
        href="#main"
        className="skip-link no-print"
        onClick={(event) => {
          event.preventDefault()
          // The visible screen's main heading (an opened trip has its own).
          document.querySelector<HTMLElement>('main > div:not([hidden]) h2')?.focus()
        }}
      >
        Skip to main content
      </a>
      <Sidebar current={screen} />

      {/* Every screen stays drawn and the others are hidden, so a finished
          plan (which cost money) and ticked travellers survive a visit elsewhere. */}
      <main id="main" className={styles.main}>
        <div hidden={screen !== 'plan'}>
          <PlanPage profiles={profiles} announce={announce} draft={planDraft} />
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
            onPlan={planFromDream}
          />
        </div>
        <div hidden={screen !== 'map'}>
          <MapPage active={screen === 'map'} profiles={profiles} announce={announce} />
        </div>
      </main>

      <LiveRegion message={message} />
    </div>
  )
}
