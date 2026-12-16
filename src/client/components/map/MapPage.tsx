import { useEffect, useState } from 'react'
import type { MapTack, PlaceMatch, Profile, TackInput, UnplacedName } from '../../../shared/types'
import { deleteTack, fixPlace, getMap, saveTack } from '../../api'
import { Banner } from '../Banner'
import { DeleteDialog } from '../DeleteDialog'
import { TackForm, type TackFormMode } from './TackForm'
import { placeName, shortName, tackKey, whenText } from './tackText'
import { WorldMap } from './WorldMap'
import styles from './Map.module.css'

const LOAD_FAILED = "Couldn't load your map. Please reload the page."
const NO_TACKS = "No tacks yet. Add a place you've been, or they'll appear here after your trips."
const MOVE_FAILED = "Couldn't move the tack. Please try again."

type Loaded =
  | { state: 'loading' }
  | { state: 'ready'; tacks: MapTack[]; unplaced: UnplacedName[] }
  | { state: 'error' }

// A trip or dream name whose place is being chosen.
type Named = { kind: 'trip' | 'dream'; id: string; name: string }

// Where focus goes when the form is cancelled: back into a tack's note, or to a button.
type ReturnTo = { note: string } | { id: string } | null

// Tacks grouped by country, countries A to Z, places A to Z within each.
function byCountry(tacks: MapTack[]): [string, MapTack[]][] {
  const groups = new Map<string, MapTack[]>()
  for (const tack of tacks) {
    const country = tack.country || 'Somewhere else'
    groups.set(country, [...(groups.get(country) ?? []), tack])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([country, items]) => [
      country,
      items.sort((a, b) => placeName(a).localeCompare(placeName(b))),
    ])
}

// The details a tack's note and its list entry share: where, when, who and its link.
function TackDetails({ tack }: { tack: MapTack }) {
  const when = whenText(tack.wentMonth)
  const name = placeName(tack)
  const place = <span className="visually-hidden">: {name}</span>
  return (
    <>
      {tack.label !== name && <p className={styles.label}>{tack.label}</p>}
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

// The Our map screen: a form to add a tack, the painted map, and the same
// places as a list. Loads fresh each time it's shown.
export function MapPage({
  active,
  profiles,
  announce,
}: {
  active: boolean
  profiles: Profile[]
  announce: (message: string) => void
}) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [showRequest, setShowRequest] = useState<{ key: string; count: number } | null>(null)
  // What the form is doing. `count` goes up each time, so the form starts fresh (its `key`).
  const [form, setForm] = useState<{ mode: TackFormMode; target?: Named; count: number }>({
    mode: { kind: 'add' },
    count: 0,
  })
  const [returnTo, setReturnTo] = useState<ReturnTo>(null)
  const [pendingDelete, setPendingDelete] = useState<MapTack | null>(null)
  // A failed delete, shown beside that tack's buttons.
  const [problem, setProblem] = useState<{ key: string; message: string } | null>(null)
  // Focus moves after React has drawn the target (see FamilyPage for why it's state).
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const focusOn = (id: string) => setFocusRequest({ id })

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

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

  function openForm(mode: TackFormMode, from: ReturnTo, target?: Named) {
    setForm((previous) => ({ mode, target, count: previous.count + 1 }))
    setReturnTo(from)
    setOpenKey(null)
    setProblem(null)
    focusOn('tack-q')
  }

  function resetForm() {
    setForm((previous) => ({ mode: { kind: 'add' }, count: previous.count + 1 }))
    setReturnTo(null)
  }

  function cancelForm() {
    resetForm()
    if (returnTo && 'note' in returnTo) setOpenKey(returnTo.note)
    else if (returnTo) focusOn(returnTo.id)
  }

  // Called by the form. null means saved; anything else is shown in the form.
  async function handleSave(input: TackInput) {
    const editing = form.mode.kind === 'edit' ? form.mode.tack : null
    const result = await saveTack(input, editing?.id)
    if (!result.ok) {
      // Field problems move focus to the field; a general one is read out here.
      if (!result.errors && result.message) announce(result.message)
      return result.errors ?? result.message ?? null
    }
    const saved = result.tack
    setLoaded((previous) =>
      previous.state === 'ready'
        ? {
            ...previous,
            tacks: editing
              ? previous.tacks.map((t) => (tackKey(t) === tackKey(saved) ? saved : t))
              : [...previous.tacks, saved],
          }
        : previous,
    )
    const name = shortName(saved.name)
    announce(editing ? `Saved the ${name} tack.` : `Added ${name} to the map.`)
    resetForm()
    setOpenKey(tackKey(saved)) // the map opens its note and moves focus there
    return null
  }

  // "Wrong spot?" or "Choose the place": remember where the name really is,
  // then reload the map so its tack moves.
  async function handleChoose(place: PlaceMatch) {
    const failed = () => {
      announce(MOVE_FAILED)
      return MOVE_FAILED
    }
    const target = form.target
    if (!target || !(await fixPlace(target.name, place))) return failed()
    try {
      setLoaded({ state: 'ready', ...(await getMap()) })
    } catch {
      return failed()
    }
    announce(`Moved the ${target.name} tack.`)
    resetForm()
    setOpenKey(`${target.kind}-${target.id}`)
    return null
  }

  function cancelDelete() {
    if (pendingDelete) focusOn(openKey ? 'note-delete' : `list-${tackKey(pendingDelete)}-delete`)
    setPendingDelete(null)
  }

  async function confirmDelete() {
    const tack = pendingDelete
    if (!tack) return
    const key = tackKey(tack)
    const fromNote = openKey === key
    setPendingDelete(null)
    setProblem(null)
    if (!(await deleteTack(tack.id))) {
      const message = `Couldn't delete the ${shortName(tack.name)} tack. Please try again.`
      setProblem({ key, message })
      announce(message)
      focusOn(fromNote ? 'note-delete' : `list-${key}-delete`)
      return
    }
    setLoaded((previous) =>
      previous.state === 'ready'
        ? { ...previous, tacks: previous.tacks.filter((t) => tackKey(t) !== key) }
        : previous,
    )
    if (fromNote) setOpenKey(null)
    if (form.mode.kind === 'edit' && tackKey(form.mode.tack) === key) resetForm()
    announce(`Deleted the ${shortName(tack.name)} tack.`)
    focusOn('map-places-heading')
  }

  // Edit and Delete for own tacks; "Wrong spot?" for trips and dreams.
  // `where` keeps ids apart: the note's buttons and the list's are different buttons.
  function actions(tack: MapTack, where: 'note' | 'list') {
    const key = tackKey(tack)
    const id = (action: string) => (where === 'note' ? `note-${action}` : `list-${key}-${action}`)
    const from: ReturnTo = where === 'note' ? { note: key } : { id: id('edit') }
    const place = <span className="visually-hidden">: {placeName(tack)}</span>
    return (
      <>
        <div className={styles.actions}>
          {where === 'list' && (
            <button type="button" id={id('show')} onClick={() => showOnMap(tack)}>
              Show on map{place}
            </button>
          )}
          {tack.kind === 'own' ? (
            <>
              <button
                type="button"
                id={id('edit')}
                onClick={() => openForm({ kind: 'edit', tack }, from)}
              >
                Edit{place}
              </button>
              <button
                type="button"
                id={id('delete')}
                className="button-quiet-danger"
                onClick={() => setPendingDelete(tack)}
              >
                Delete{place}
              </button>
            </>
          ) : (
            <button
              type="button"
              id={id('fix')}
              onClick={() =>
                openForm({ kind: 'choose', name: tack.name }, where === 'note' ? from : { id: id('fix') }, {
                  kind: tack.kind as 'trip' | 'dream',
                  id: tack.id,
                  name: tack.name,
                })
              }
            >
              Wrong spot? Choose the place{place}
            </button>
          )}
        </div>
        {problem?.key === key && <p className={styles.problem}>{problem.message}</p>}
      </>
    )
  }

  const tacks = loaded.state === 'ready' ? loaded.tacks : []
  const unplaced = loaded.state === 'ready' ? loaded.unplaced : []

  return (
    <section aria-labelledby="map-heading">
      <Banner headingId="map-heading" title="Our map" />
      <div className={styles.page}>
        {loaded.state === 'loading' && <p>Finding your places…</p>}
        {loaded.state === 'error' && <p className={styles.notice}>{LOAD_FAILED}</p>}

        {loaded.state === 'ready' && (
          <TackForm
            key={form.count}
            mode={form.mode}
            profiles={profiles}
            onSave={handleSave}
            onChoose={handleChoose}
            onCancel={cancelForm}
          />
        )}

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
                    {placeName(tack)}
                  </h3>
                  <TackDetails tack={tack} />
                  {actions(tack, 'note')}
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
                {unplaced.map((item) => {
                  const buttonId = `unplaced-${item.kind}-${item.id}-choose`
                  return (
                    <li key={`${item.kind}-${item.id}`}>
                      Not on the map yet: ‘{item.name}’.
                      <button
                        type="button"
                        id={buttonId}
                        onClick={() =>
                          openForm({ kind: 'choose', name: item.name }, { id: buttonId }, item)
                        }
                      >
                        Choose the place<span className="visually-hidden">: {item.name}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            {byCountry(tacks).map(([country, items]) => (
              <div key={country} className={styles.country}>
                <h4 className={styles.countryHeading}>{country}</h4>
                <ul className={styles.placeList}>
                  {items.map((tack) => (
                    <li key={tackKey(tack)} className={styles.place}>
                      <p className={styles.placeName}>{placeName(tack)}</p>
                      <TackDetails tack={tack} />
                      {actions(tack, 'list')}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>

      <DeleteDialog
        message={
          pendingDelete
            ? `Delete the ${shortName(pendingDelete.name)} tack? This can't be undone.`
            : null
        }
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </section>
  )
}
