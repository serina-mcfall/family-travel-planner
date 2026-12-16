import type { Itinerary } from '../shared/itinerary'
import type {
  AiChoice,
  Dream,
  DreamInput,
  MapTack,
  PlaceMatch,
  Profile,
  SavedTrip,
  TripRequest,
  TripSavings,
  TackInput,
  TripSummary,
  UnplacedName,
} from '../shared/types'

// `import type` disappears when built, so Zod never ends up in the browser.

type Errors = Record<string, string>

const NETWORK_PROBLEM = "Couldn't reach the planner. Please check your connection."

export async function getProfiles(): Promise<Profile[]> {
  const response = await fetch('/api/profiles')
  if (!response.ok) {
    throw new Error(`Loading profiles failed (${response.status})`)
  }
  const body: { profiles: Profile[] } = await response.json()
  return body.profiles
}

// A 400 is an expected answer (the server explains what's wrong), so it is
// returned, not thrown. Anything else unexpected is thrown.
export async function saveProfiles(
  profiles: Profile[],
): Promise<{ ok: true; profiles: Profile[] } | { ok: false; errors: Errors }> {
  const response = await fetch('/api/profiles', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profiles }),
  })
  if (response.status === 400) {
    const body: { errors: Errors } = await response.json()
    return { ok: false, errors: body.errors }
  }
  if (!response.ok) {
    throw new Error(`Saving profiles failed (${response.status})`)
  }
  const body: { profiles: Profile[] } = await response.json()
  return { ok: true, profiles: body.profiles }
}

// Never throws: every outcome is something the Plan screen can show.
// `ai` is the person's own AI from this browser, or null to use the family
// key (which only the owner may do).
export async function requestPlan(
  trip: TripRequest,
  ai: AiChoice | null,
): Promise<{ ok: true; itinerary: Itinerary } | { ok: false; errors?: Errors; message?: string }> {
  let response: Response
  try {
    response = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ai ? { ...trip, ai } : trip),
    })
  } catch {
    return { ok: false, message: NETWORK_PROBLEM }
  }

  const body = await response.json().catch(() => ({}))
  if (response.ok && body.itinerary) {
    return { ok: true, itinerary: body.itinerary }
  }
  if (response.status === 400 && body.errors) {
    return { ok: false, errors: body.errors }
  }
  return { ok: false, message: body.error ?? "Couldn't create a plan this time, please try again." }
}

// ---------- Saved trips ----------

const SAVE_FAILED = "Couldn't save this trip. Please try again."

// Never throws: either the new trip's id, or a message to show.
export async function saveTrip(
  trip: TripRequest,
  itinerary: Itinerary,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  try {
    const response = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trip, itinerary }),
    })
    if (response.status === 201) {
      const body: { id: string } = await response.json()
      return { ok: true, id: body.id }
    }
    return { ok: false, message: SAVE_FAILED }
  } catch {
    return { ok: false, message: SAVE_FAILED }
  }
}

// Throws on failure, so the screen can show "Couldn't load your trips".
export async function getTrips(): Promise<TripSummary[]> {
  const response = await fetch('/api/trips')
  if (!response.ok) throw new Error(`Loading trips failed (${response.status})`)
  const body: { trips: TripSummary[] } = await response.json()
  return body.trips
}

// null means "no such trip" (404); any other failure throws.
export async function getTrip(id: string): Promise<SavedTrip | null> {
  const response = await fetch(`/api/trips/${encodeURIComponent(id)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Loading trip failed (${response.status})`)
  const body: { trip: SavedTrip } = await response.json()
  return body.trip
}

// true when deleted; false for any failure, so the screen can say so.
export async function deleteTrip(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' })
    return response.status === 204
  } catch {
    return false
  }
}

// ---------- Savings planner ----------

const SAVINGS_FAILED = "Couldn't save the savings plan. Please try again."

// Never throws: the saved amounts, errors to show beside the boxes, or a message.
export async function saveSavings(
  id: string,
  savings: TripSavings,
): Promise<
  { ok: true; savings: TripSavings } | { ok: false; errors?: Errors; message?: string }
> {
  try {
    const response = await fetch(`/api/trips/${encodeURIComponent(id)}/savings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(savings),
    })
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.savings) return { ok: true, savings: body.savings }
    if (response.status === 400 && body.errors) return { ok: false, errors: body.errors }
    return { ok: false, message: body.error ?? SAVINGS_FAILED }
  } catch {
    return { ok: false, message: SAVINGS_FAILED }
  }
}

// ---------- Dream places ----------

const DREAM_FAILED = "Couldn't save the dream. Please try again."

// Throws on failure, so the screen can show "Couldn't load your dream places".
export async function getDreams(): Promise<Dream[]> {
  const response = await fetch('/api/dreams')
  if (!response.ok) throw new Error(`Loading dreams failed (${response.status})`)
  const body: { dreams: Dream[] } = await response.json()
  return body.dreams
}

// Adds a dream (no id) or edits one (with id). Never throws.
export async function saveDream(
  input: DreamInput,
  id?: string,
): Promise<{ ok: true; dream: Dream } | { ok: false; errors?: Errors; message?: string }> {
  try {
    const response = await fetch(id ? `/api/dreams/${encodeURIComponent(id)}` : '/api/dreams', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.dream) return { ok: true, dream: body.dream }
    if (response.status === 400 && body.errors) return { ok: false, errors: body.errors }
    return { ok: false, message: body.error ?? DREAM_FAILED }
  } catch {
    return { ok: false, message: DREAM_FAILED }
  }
}

// Ticks a dream off (a date) or moves it back (null). Never throws.
export async function setWentOn(
  id: string,
  wentOn: string | null,
): Promise<{ ok: true; dream: Dream } | { ok: false; message: string }> {
  try {
    const response = await fetch(`/api/dreams/${encodeURIComponent(id)}/went`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wentOn }),
    })
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.dream) return { ok: true, dream: body.dream }
    return { ok: false, message: body.error ?? DREAM_FAILED }
  } catch {
    return { ok: false, message: DREAM_FAILED }
  }
}

// true when deleted; false for any failure, so the screen can say so.
export async function deleteDream(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/dreams/${encodeURIComponent(id)}`, { method: 'DELETE' })
    return response.status === 204
  } catch {
    return false
  }
}

// ---------- Bring your own AI ----------

// Whether this person may plan with the family Claude key. Any failure
// counts as "no", so the page asks for their own AI rather than guessing.
export async function getMe(): Promise<{ canUseFamilyKey: boolean }> {
  try {
    const response = await fetch('/api/me')
    if (!response.ok) return { canUseFamilyKey: false }
    const body: { canUseFamilyKey?: unknown } = await response.json()
    return { canUseFamilyKey: body.canUseFamilyKey === true }
  } catch {
    return { canUseFamilyKey: false }
  }
}

// ---------- Our map ----------

const SEARCH_FAILED = "Couldn't search for places right now. Please try again."
const TACK_FAILED = "Couldn't save the tack. Please try again."

// Throws on failure, so the screen can show "Couldn't load your map".
export async function getMap(): Promise<{ tacks: MapTack[]; unplaced: UnplacedName[] }> {
  const response = await fetch('/api/map')
  if (!response.ok) throw new Error(`Loading the map failed (${response.status})`)
  return response.json()
}

// Never throws: up to five places, or a message to show beside the box.
export async function searchPlaces(
  q: string,
): Promise<{ ok: true; places: PlaceMatch[] } | { ok: false; message: string }> {
  try {
    const response = await fetch(`/api/places/search?q=${encodeURIComponent(q)}`)
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.places) return { ok: true, places: body.places }
    return { ok: false, message: body.errors?.q ?? SEARCH_FAILED }
  } catch {
    return { ok: false, message: SEARCH_FAILED }
  }
}

// Adds a tack (no id) or edits one (with id). Never throws.
export async function saveTack(
  input: TackInput,
  id?: string,
): Promise<{ ok: true; tack: MapTack } | { ok: false; errors?: Errors; message?: string }> {
  try {
    const response = await fetch(id ? `/api/tacks/${encodeURIComponent(id)}` : '/api/tacks', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.tack) return { ok: true, tack: body.tack }
    if (response.status === 400 && body.errors) return { ok: false, errors: body.errors }
    return { ok: false, message: body.error ?? TACK_FAILED }
  } catch {
    return { ok: false, message: TACK_FAILED }
  }
}

// true when deleted; false for any failure, so the screen can say so.
export async function deleteTack(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/tacks/${encodeURIComponent(id)}`, { method: 'DELETE' })
    return response.status === 204
  } catch {
    return false
  }
}

// "Wrong spot?": remembers where a trip or dream name really is.
// true when saved; false for any failure.
export async function fixPlace(name: string, place: PlaceMatch): Promise<boolean> {
  try {
    const response = await fetch('/api/places', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, place }),
    })
    return response.ok
  } catch {
    return false
  }
}
