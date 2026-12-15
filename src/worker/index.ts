import Anthropic from '@anthropic-ai/sdk'
import { deleteDream, insertDream, listDreams, setWentOn, updateDream } from './dreams'
import { accessKeys, isOwner } from './identity'
import { generateItinerary } from './plan'
import { readProfiles, writeProfiles } from './profiles'
import { deleteTrip, getTrip, insertTrip, listTrips, updateSavings } from './trips'
import {
  isRecord,
  validateProfiles,
  validateSavedTrip,
  validateSavings,
  validateDream,
  validateTripRequest,
  validateWentOn,
} from './validate'

const PLAN_FAILED = "Couldn't create a plan this time, please try again."
const TRIPS_FAILED = "Couldn't reach your saved trips. Please try again."
const TRIP_NOT_FOUND = "That trip isn't here any more."
const DREAMS_FAILED = "Couldn't reach your dream places. Please try again."
const DREAM_NOT_FOUND = "That dream isn't here any more."

// "/api/trips/t_9c2e41ab" → "t_9c2e41ab". Only letters, digits, _ and -.
const TRIP_PATH = /^\/api\/trips\/([A-Za-z0-9_-]+)$/
// "/api/trips/t_9c2e41ab/savings" → "t_9c2e41ab".
const SAVINGS_PATH = /^\/api\/trips\/([A-Za-z0-9_-]+)\/savings$/
// "/api/dreams/d_1a2b3c4d" and "/api/dreams/d_1a2b3c4d/went" → "d_1a2b3c4d".
const DREAM_PATH = /^\/api\/dreams\/([A-Za-z0-9_-]+)$/
const WENT_PATH = /^\/api\/dreams\/([A-Za-z0-9_-]+)\/went$/

interface Env {
  FAMILY: KVNamespace
  DB: D1Database
  ANTHROPIC_API_KEY: string
  OWNER_EMAIL?: string
  ACCESS_AUD?: string
  DEV_TREAT_AS_OWNER?: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const route = `${request.method} ${url.pathname}`

    if (route === 'GET /api/health') {
      return Response.json({ ok: true })
    }

    // Tells the Plan screen whether this person may use the family Claude key.
    if (route === 'GET /api/me') {
      return Response.json({ canUseFamilyKey: await isOwner(request, env, accessKeys) })
    }

    if (route === 'GET /api/profiles') {
      const profiles = await readProfiles(env.FAMILY)
      return Response.json({ profiles })
    }

    if (route === 'PUT /api/profiles') {
      const body = await readJson(request)
      const result = validateProfiles(isRecord(body) ? body.profiles : undefined)
      if (!result.ok) {
        return Response.json({ errors: result.errors }, { status: 400 })
      }
      await writeProfiles(env.FAMILY, result.value)
      return Response.json({ profiles: result.value })
    }

    if (route === 'POST /api/plan') {
      const profiles = await readProfiles(env.FAMILY)
      const result = validateTripRequest(
        await readJson(request),
        profiles.map((person) => person.id),
      )
      if (!result.ok) {
        return Response.json({ errors: result.errors }, { status: 400 })
      }

      const trip = result.value
      const travellers = profiles.filter((person) => trip.travellerIds.includes(person.id))
      try {
        const itinerary = await generateItinerary(env.ANTHROPIC_API_KEY, trip, travellers)
        return Response.json({ itinerary })
      } catch (error) {
        // Log a short description only: never the key or the full request.
        if (error instanceof Anthropic.APIError) {
          console.error(`Plan failed: Claude API error ${error.status ?? 'no status'}`)
        } else {
          console.error(`Plan failed: ${error instanceof Error ? error.message : 'unknown error'}`)
        }
        return Response.json({ error: PLAN_FAILED }, { status: 502 })
      }
    }

    if (
      url.pathname === '/api/trips' ||
      TRIP_PATH.test(url.pathname) ||
      SAVINGS_PATH.test(url.pathname)
    ) {
      try {
        return await handleTrips(request, env, url.pathname)
      } catch (error) {
        console.error(`Trips failed: ${error instanceof Error ? error.message : 'unknown error'}`)
        return Response.json({ error: TRIPS_FAILED }, { status: 500 })
      }
    }

    if (
      url.pathname === '/api/dreams' ||
      DREAM_PATH.test(url.pathname) ||
      WENT_PATH.test(url.pathname)
    ) {
      try {
        return await handleDreams(request, env, url.pathname)
      } catch (error) {
        console.error(`Dreams failed: ${error instanceof Error ? error.message : 'unknown error'}`)
        return Response.json({ error: DREAMS_FAILED }, { status: 500 })
      }
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  },
}

// Save, list, open and delete saved trips.
async function handleTrips(request: Request, env: Env, path: string): Promise<Response> {
  // The savings planner's amounts for one trip.
  const savingsId = SAVINGS_PATH.exec(path)?.[1]
  if (savingsId && request.method === 'PUT') {
    const result = validateSavings(await readJson(request))
    if (!result.ok) {
      return Response.json({ errors: result.errors }, { status: 400 })
    }
    return (await updateSavings(env.DB, savingsId, result.value))
      ? Response.json({ savings: result.value })
      : Response.json({ error: TRIP_NOT_FOUND }, { status: 404 })
  }
  if (savingsId) {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }

  const id = TRIP_PATH.exec(path)?.[1]

  if (!id && request.method === 'GET') {
    return Response.json({ trips: await listTrips(env.DB) })
  }

  if (!id && request.method === 'POST') {
    const profiles = await readProfiles(env.FAMILY)
    const result = validateSavedTrip(await readJson(request), profiles)
    if (!result.ok) {
      return Response.json({ errors: result.errors }, { status: 400 })
    }
    const { trip, itinerary } = result.value
    // Copy names now, in the order chosen, so the trip keeps them for good.
    const travellers = trip.travellerIds.flatMap((travellerId) => {
      const person = profiles.find((p) => p.id === travellerId)
      return person ? [{ id: person.id, name: person.name }] : []
    })
    const newId = await insertTrip(env.DB, trip, itinerary, travellers)
    return Response.json({ id: newId }, { status: 201 })
  }

  if (id && request.method === 'GET') {
    const trip = await getTrip(env.DB, id)
    return trip
      ? Response.json({ trip })
      : Response.json({ error: TRIP_NOT_FOUND }, { status: 404 })
  }

  if (id && request.method === 'DELETE') {
    return (await deleteTrip(env.DB, id))
      ? new Response(null, { status: 204 })
      : Response.json({ error: TRIP_NOT_FOUND }, { status: 404 })
  }

  return Response.json({ error: 'Not found' }, { status: 404 })
}

// List, add, edit, tick off, move back and delete dream places.
async function handleDreams(request: Request, env: Env, path: string): Promise<Response> {
  const notFound = () => Response.json({ error: DREAM_NOT_FOUND }, { status: 404 })

  // "We went!" (a date) or "Move back to dreams" (null).
  const wentId = WENT_PATH.exec(path)?.[1]
  if (wentId) {
    if (request.method !== 'PUT') return Response.json({ error: 'Not found' }, { status: 404 })
    const result = validateWentOn(await readJson(request))
    if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 })
    const dream = await setWentOn(env.DB, wentId, result.value)
    return dream ? Response.json({ dream }) : notFound()
  }

  const id = DREAM_PATH.exec(path)?.[1]

  if (!id && request.method === 'GET') {
    return Response.json({ dreams: await listDreams(env.DB) })
  }

  if (!id && request.method === 'POST') {
    const result = validateDream(await readJson(request))
    if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 })
    return Response.json({ dream: await insertDream(env.DB, result.value) }, { status: 201 })
  }

  if (id && request.method === 'PUT') {
    const result = validateDream(await readJson(request))
    if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 })
    const dream = await updateDream(env.DB, id, result.value)
    return dream ? Response.json({ dream }) : notFound()
  }

  if (id && request.method === 'DELETE') {
    return (await deleteDream(env.DB, id)) ? new Response(null, { status: 204 }) : notFound()
  }

  return Response.json({ error: 'Not found' }, { status: 404 })
}

// A body that isn't valid JSON becomes undefined, so validation rejects it
// with a 400 instead of the Worker crashing.
async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}
