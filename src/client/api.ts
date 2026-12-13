import type { Itinerary } from '../shared/itinerary'
import type { Profile, TripRequest } from '../shared/types'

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
