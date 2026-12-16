import { useEffect, useState } from 'react'
import type { MapTack, UnplacedName } from '../../../shared/types'
import { getMap } from '../../api'
import { Banner } from '../Banner'
import { tackKey, whenText } from './tackText'
import { WorldMap } from './WorldMap'
import styles from './Map.module.css'

const LOAD_FAILED = "Couldn't load your map. Please reload the page."
const NO_TACKS = "No tacks yet. Add a place you've been, or they'll appear here after your trips."

type Loaded =
  | { state: 'loading' }
  | { state: 'ready'; tacks: MapTack[]; unplaced: UnplacedName[] }
  | { state: 'error' }

// Tacks grouped by country, countries A to Z, places A to Z within each.
function byCountry(tacks: MapTack[]): [string, MapTack[]][] {
  const groups = new Map<string, MapTack[]>()
  for (const tack of tacks) {
    const country = tack.country || 'Somewhere else'
    groups.set(country, [...(groups.get(country) ?? []), tack])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([country, items]) => [country, items.sort((a, b) => a.name.localeCompare(b.name))])
}

// The details a tack's note and its list entry share: where, when, who and its link.
function TackDetails({ tack }: { tack: MapTack }) {
  const when = whenText(tack.wentMonth)
  const place = <span className="visually-hidden">: {tack.name}</span>
  return (
    <>
      {tack.label !== tack.name && <p className={styles.label}>{tack.label}</p>}
      {when && <p className={styles.detail}>{when}</p>}
      {tack.names.length > 0 && (
        <p className={styles.detail}>
          <span className="visually-hidden">Who went: </span>
          {tack.names.join(', ')}
        </p>
      )}
      {tack.kind === 'trip' && (
        <a href={`#trips/${tack.id}`} className={styles.link}>
          Open the trip{place}
        </a>
      )}
      {tack.kind === 'dream' && (
        <a href="#dreams" className={styles.link}>
          See the dream{place}
        </a>
      )}
    </>
  )
}

// The Our map screen: the painted map with a tack for everywhere the family
// has been, and the same places as a list. Loads fresh each time it's shown.
export function MapPage({ active }: { active: boolean; announce: (message: string) => void }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [showRequest, setShowRequest] = useState<{ key: string; count: number } | null>(null)

  useEffect(() => {
    if (!active) return
    let current = true // ignore a slow answer that arrives after we've moved on
    getMap()
      .then((map) => current && setLoaded({ state: 'ready', ...map }))
      .catch(() => current && setLoaded({ state: 'error' }))
    return () => {
      current = false
    }
  }, [active])

  // Closing the screen closes any open note, so it doesn't reopen unasked.
  useEffect(() => {
    if (!active) setOpenKey(null)
  }, [active])

  function showOnMap(tack: MapTack) {
    setShowRequest((previous) => ({ key: tackKey(tack), count: (previous?.count ?? 0) + 1 }))
  }

  const tacks = loaded.state === 'ready' ? loaded.tacks : []
  const unplaced = loaded.state === 'ready' ? loaded.unplaced : []

  return (
    <section aria-labelledby="map-heading">
      <Banner headingId="map-heading" title="Our map" />
      <div className={styles.page}>
        {loaded.state === 'loading' && <p>Finding your places…</p>}
        {loaded.state === 'error' && <p className={styles.notice}>{LOAD_FAILED}</p>}

        {/* Only drawn while the screen shows: Leaflet needs to measure the space. */}
        {active && loaded.state === 'ready' && (
          <>
            <WorldMap
              tacks={tacks}
              openKey={openKey}
              onOpenChange={setOpenKey}
              showRequest={showRequest}
              renderNote={(tack) => (
                <div className={styles.note}>
                  <h3 tabIndex={-1} className={styles.noteHeading}>
                    {tack.name}
                  </h3>
                  <TackDetails tack={tack} />
                </div>
              )}
            />
            <p className={styles.credit}>
              Place search by <a href="https://open-meteo.com/">Open-Meteo</a>.
            </p>
          </>
        )}

        {loaded.state === 'ready' && (
          <section aria-labelledby="map-places-heading" className={styles.places}>
            <h3 id="map-places-heading" tabIndex={-1} className={styles.placesHeading}>
              Places we've been
            </h3>

            {tacks.length === 0 && unplaced.length === 0 && (
              <p className={styles.notice}>{NO_TACKS}</p>
            )}

            {unplaced.length > 0 && (
              <ul className={styles.unplaced}>
                {unplaced.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>Not on the map yet: ‘{item.name}’.</li>
                ))}
              </ul>
            )}

            {byCountry(tacks).map(([country, items]) => (
              <div key={country} className={styles.country}>
                <h4 className={styles.countryHeading}>{country}</h4>
                <ul className={styles.placeList}>
                  {items.map((tack) => (
                    <li key={tackKey(tack)} className={styles.place}>
                      <p className={styles.placeName}>{tack.name}</p>
                      <TackDetails tack={tack} />
                      <button type="button" onClick={() => showOnMap(tack)}>
                        Show on map<span className="visually-hidden">: {tack.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </section>
  )
}
