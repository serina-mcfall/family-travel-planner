import type { Itinerary } from '../shared/itinerary'
import type { Profile, SavedTrip, TripRequest, TripSavings, TripSummary } from '../shared/types'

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
export async function requestPlan(
  trip: TripRequest,
): Promise<{ ok: true; itinerary: Itinerary } | { ok: false; errors?: Errors; message?: string }> {
  let response: Response
  try {
    response = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trip),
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
