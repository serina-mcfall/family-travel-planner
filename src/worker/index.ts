import { buildMapTacks, type StoredPlace, type StoredTack } from '../shared/mapTacks'
import type { Profile } from '../shared/types'
import { deleteDream, insertDream, listDreams, setWentOn, updateDream } from './dreams'
import { searchPlaces } from './geocode'
import { accessKeys, isOwner } from './identity'
import { planWithChatStyle } from './ai/chatStyle'
import { planWithClaude } from './ai/claude'
import {
  deleteTack,
  insertTack,
  listPlaces,
  listTacks,
  pastTripTravellers,
  rememberPlace,
  updateTack,
} from './mapData'
import { handlePlan } from './planRoute'
import { readProfiles, writeProfiles } from './profiles'
import { deleteTrip, getTrip, insertTrip, listTrips, updateSavings } from './trips'
import {
  isRecord,
  validateProfiles,
  validateSavedTrip,
  validateSavings,
  validateDream,
  validatePlaceFix,
  validateSearch,
  validateTack,
  validateWentOn,
} from './validate'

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
// "/api/tacks/k_1a2b3c4d" → "k_1a2b3c4d".
const TACK_PATH = /^\/api\/tacks\/([A-Za-z0-9_-]+)$/

const MAP_FAILED = "Couldn't load your map. Please reload the page."
const MAP_CHANGE_FAILED = "Couldn't save that change to your map. Please try again."
const TACK_NOT_FOUND = "That tack isn't here any more."
const SEARCH_FAILED = "Couldn't search for places right now. Please try again."
// Places looked up per map visit, so the map always loads quickly.
const MAX_LOOKUPS = 5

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
      const result = await handlePlan(
        await readJson(request),
        await readProfiles(env.FAMILY),
        await isOwner(request, env, accessKeys),
        env.ANTHROPIC_API_KEY,
        { claude: planWithClaude, chatStyle: planWithChatStyle, log: console.error },
      )
      return Response.json(result.body, { status: result.status })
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

    if (
      url.pathname === '/api/map' ||
      url.pathname === '/api/places' ||
      url.pathname === '/api/places/search' ||
      url.pathname === '/api/tacks' ||
      TACK_PATH.test(url.pathname)
    ) {
      try {
        return await handleMap(request, env, url)
      } catch (error) {
        console.error(`Map failed: ${error instanceof Error ? error.message : 'unknown error'}`)
        const message = route === 'GET /api/map' ? MAP_FAILED : MAP_CHANGE_FAILED
        return Response.json({ error: message }, { status: 500 })
      }
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  },
}

// Today's date in New Zealand, where the family is. The Worker's clock is UTC,
// which is a day behind for part of every day.
function nzToday(): string {
  // The en-CA format is YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date())
}

// One own tack in the shape the map shows, with names from Family.
function ownMapTack(tack: StoredTack, profiles: Profile[]) {
  return buildMapTacks({
    trips: [],
    tripTravellers: {},
    dreams: [],
    tacks: [tack],
    places: [],
    profiles,
    today: nzToday(),
  }).tacks[0]
}

// The map, the place search, own tacks and "Wrong spot?".
async function handleMap(request: Request, env: Env, url: URL): Promise<Response> {
  const route = `${request.method} ${url.pathname}`
  const tackNotFound = () => Response.json({ error: TACK_NOT_FOUND }, { status: 404 })

  if (route === 'GET /api/map') {
    const today = nzToday()
    const [trips, tripTravellers, dreams, tacks, places, profiles] = await Promise.all([
      listTrips(env.DB),
      pastTripTravellers(env.DB, today),
      listDreams(env.DB),
      listTacks(env.DB),
      listPlaces(env.DB),
      readProfiles(env.FAMILY),
    ])
    const build = (known: StoredPlace[]) =>
      buildMapTacks({ trips, tripTravellers, dreams, tacks, places: known, profiles, today })
    let map = build(places)

    // Look up a few names not on the map yet, remembering the best match.
    // Anything left over, or not found, stays unplaced until the next visit.
    const names = [...new Set(map.unplaced.map((item) => item.name.trim()))].slice(0, MAX_LOOKUPS)
    if (names.length > 0) {
      const found = await Promise.all(names.map((name) => searchPlaces(name)))
      for (const [index, result] of found.entries()) {
        if (!result.ok || result.places.length === 0) continue
        await rememberPlace(env.DB, names[index], result.places[0], false)
      }
      map = build(await listPlaces(env.DB))
    }
    return Response.json(map)
  }

  if (route === 'GET /api/places/search') {
    const query = validateSearch(url.searchParams.get('q'))
    if (!query.ok) return Response.json({ errors: query.errors }, { status: 400 })
    const result = await searchPlaces(query.value)
    return result.ok
      ? Response.json({ places: result.places })
      : Response.json({ error: SEARCH_FAILED }, { status: 502 })
  }

  // "Wrong spot?": a person chooses where a trip or dream name really is.
  if (route === 'PUT /api/places') {
    const result = validatePlaceFix(await readJson(request))
    if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 })
    await rememberPlace(env.DB, result.value.name, result.value.place, true)
    return Response.json({ place: result.value.place })
  }

  if (route === 'POST /api/tacks') {
    const result = validateTack(await readJson(request), nzToday())
    if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 })
    const tack = await insertTack(env.DB, result.value)
    return Response.json(
      { tack: ownMapTack(tack, await readProfiles(env.FAMILY)) },
      { status: 201 },
    )
  }

  const id = TACK_PATH.exec(url.pathname)?.[1]

  if (id && request.method === 'PUT') {
    const result = validateTack(await readJson(request), nzToday())
    if (!result.ok) return Response.json({ errors: result.errors }, { status: 400 })
    const tack = await updateTack(env.DB, id, result.value)
    return tack
      ? Response.json({ tack: ownMapTack(tack, await readProfiles(env.FAMILY)) })
      : tackNotFound()
  }

  if (id && request.method === 'DELETE') {
    return (await deleteTack(env.DB, id)) ? new Response(null, { status: 204 }) : tackNotFound()
  }

  return Response.json({ error: 'Not found' }, { status: 404 })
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
